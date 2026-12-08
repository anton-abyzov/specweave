#!/usr/bin/env node
// Draft Persi changelog entries from the app's CHANGELOG.md.
//
//   node scripts/changelog/draft-entries.mjs --repo <specwithcode checkout> [--ref origin/main]
//        [--since YYYY-MM-DD] [--limit N] [--fetch] [--check] [--gaps]
//
// One draft per Unreleased bullet whose commit is in a promoted (Latest, not pre-release)
// GitHub release; that release gives the entry's version and date. Bullets already captured
// (any status, including dropped) are skipped by their hash. --check writes nothing and exits
// 0 only when new drafts are waiting, for the daily routine's wake-up check.
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import matter from 'gray-matter';
import {buildDraft, bulletHash, firstPromoted, parseUnreleased, prFromSubject} from './lib.mjs';

const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const entriesDir = join(siteDir, 'changelog', 'entries');
const APP_REPO = 'anton-abyzov/specwithcode';

const args = process.argv.slice(2);
const flag = name => args.includes(`--${name}`);
const option = name => { const i = args.indexOf(`--${name}`); return i === -1 ? undefined : args[i + 1]; };
const repo = option('repo');
const ref = option('ref') ?? 'origin/main';
const since = option('since');
const limit = option('limit') ? Number(option('limit')) : Infinity;
if (!repo || !existsSync(join(repo, '.git'))) {
  console.error('Usage: draft-entries.mjs --repo <specwithcode checkout> [--ref origin/main] [--since YYYY-MM-DD] [--limit N] [--fetch] [--check]');
  process.exit(2);
}

const git = (...a) => execFileSync('git', ['-C', repo, ...a], {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
if (flag('fetch')) git('fetch', '--quiet', '--tags', 'origin');

const changelog = git('show', `${ref}:CHANGELOG.md`);
const bullets = parseUnreleased(changelog);

// Commit per line, from one blame of the same revision.
const lineCommit = new Map();
let cursor = null;
for (const line of git('blame', '--line-porcelain', ref, '--', 'CHANGELOG.md').split('\n')) {
  const head = line.match(/^([0-9a-f]{40}) \d+ (\d+)/);
  if (head) cursor = {commit: head[1], line: Number(head[2])};
  else if (line.startsWith('\t') && cursor) lineCommit.set(cursor.line, cursor.commit);
}

const releases = JSON.parse(execFileSync('gh', ['release', 'list', '-R', APP_REPO, '--limit', '400', '--json', 'tagName,isPrerelease,isDraft,publishedAt'], {encoding: 'utf8'}));
const promoted = releases.filter(r => !r.isPrerelease && !r.isDraft && r.publishedAt).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));

const captured = new Set();
const taken = new Set();
if (existsSync(entriesDir)) {
  for (const name of readdirSync(entriesDir).filter(n => n.endsWith('.md'))) {
    taken.add(name.replace(/\.md$/, ''));
    const {data} = matter(readFileSync(join(entriesDir, name), 'utf8'));
    if (data.source?.hash) captured.add(data.source.hash);
  }
}

const containing = new Map();
const tagsContaining = commit => {
  if (!containing.has(commit)) containing.set(commit, git('tag', '--contains', commit).split('\n').filter(Boolean));
  return containing.get(commit);
};
const subjects = new Map();
const subjectOf = commit => {
  if (!subjects.has(commit)) subjects.set(commit, git('log', '-1', '--format=%s', commit).trim());
  return subjects.get(commit);
};

const drafts = [];
let pending = 0;
for (const bullet of bullets) {
  if (drafts.length >= limit) break;
  if (captured.has(bulletHash(bullet.text))) continue;
  const commit = lineCommit.get(bullet.line);
  if (!commit) continue;
  const release = firstPromoted(tagsContaining(commit), promoted);
  if (!release) { pending++; continue; }
  if (since && release.publishedAt.slice(0, 10) < since) continue;
  drafts.push(buildDraft({bullet, commit, pr: prFromSubject(subjectOf(commit)), release, taken}));
}

// --gaps: merges in the newest Latest release that added no CHANGELOG.md bullet, so the routine
// can ask for one instead of letting a user-visible change go unannounced.
if (flag('gaps') && promoted.length >= 2) {
  const [previous, latest] = promoted.slice(-2);
  const all = git('log', '--first-parent', '--format=%H %s', `${previous.tagName}..${latest.tagName}`).split('\n').filter(Boolean);
  const touched = new Set(git('log', '--first-parent', '--format=%H', `${previous.tagName}..${latest.tagName}`, '--', 'CHANGELOG.md').split('\n').filter(Boolean));
  const gaps = all.filter(line => !touched.has(line.slice(0, 40)) && !/^\S+ (Release |Prepare |Merge |chore)/.test(line));
  console.log(`${gaps.length} merge(s) in ${latest.tagName} since ${previous.tagName} added no CHANGELOG.md bullet:`);
  for (const line of gaps) console.log(`  ${line.slice(0, 12)} ${line.slice(41)}`);
}

if (flag('check')) {
  console.log(`${drafts.length} new draft(s) waiting; ${pending} bullet(s) not yet in a Latest release.`);
  process.exit(drafts.length > 0 ? 0 : 1);
}

mkdirSync(entriesDir, {recursive: true});
for (const draft of drafts) {
  writeFileSync(join(entriesDir, `${draft.slug}.md`), matter.stringify(`${draft.body}\n`, draft.data));
}
console.log(`Wrote ${drafts.length} draft(s) to changelog/entries/; ${pending} bullet(s) wait for a Latest release.`);
for (const draft of drafts) console.log(`  ${draft.slug}  (${draft.data.version}${draft.data.needsEdit ? ', needs edit' : ''})`);
