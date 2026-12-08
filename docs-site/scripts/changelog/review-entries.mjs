#!/usr/bin/env node
// Review Persi changelog drafts. Only the daily approval card's answer runs approve or drop.
//
//   node scripts/changelog/review-entries.mjs list
//   node scripts/changelog/review-entries.mjs approve <slug…> | --all-drafts
//   node scripts/changelog/review-entries.mjs drop <slug…>
import {readdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import matter from 'gray-matter';

const require = createRequire(import.meta.url);
const {validateEntry, normalizeDate, words} = require('../../plugins/changelog-pages/entries.js');
const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const entriesDir = join(siteDir, 'changelog', 'entries');
const [command, ...rest] = process.argv.slice(2);

const read = slug => {
  const file = join(entriesDir, `${slug}.md`);
  if (!existsSync(file)) throw new Error(`No entry ${slug}`);
  const parsed = matter(readFileSync(file, 'utf8'));
  return {file, data: {...parsed.data, date: normalizeDate(parsed.data.date)}, body: parsed.content.trim()};
};
const all = () => (existsSync(entriesDir) ? readdirSync(entriesDir) : []).filter(n => n.endsWith('.md') && !n.startsWith('_')).map(n => n.replace(/\.md$/, '')).sort();

function setStatus(slugs, status) {
  const today = new Date().toISOString().slice(0, 10);
  for (const slug of slugs) {
    const entry = read(slug);
    if (entry.data.status !== 'draft') throw new Error(`${slug} is ${entry.data.status}, not a draft`);
    const data = {...entry.data, status};
    delete data.needsEdit;
    if (status === 'approved') data.approvedAt = today;
    const errors = validateEntry(slug, data, entry.body);
    if (errors.length) throw new Error(`${slug} cannot be ${status}: ${errors.join('; ')}`);
    writeFileSync(entry.file, matter.stringify(`${entry.body}\n`, data));
    console.log(`${status}: ${slug}`);
  }
}

if (command === 'list') {
  const drafts = all().map(slug => ({slug, ...read(slug)})).filter(e => e.data.status === 'draft');
  console.log(`${drafts.length} draft(s) awaiting approval`);
  for (const e of drafts) {
    const flags = [e.data.needsEdit ? 'needs edit' : '', ...validateEntry(e.slug, e.data, e.body)].filter(Boolean);
    console.log(`- ${e.slug} | ${e.data.version} | ${e.data.date} | ${e.data.title} | ${words(e.data.summary)} words${flags.length ? ` | ${flags.join('; ')}` : ''}`);
  }
} else if (command === 'approve' || command === 'drop') {
  const slugs = rest.includes('--all-drafts') ? all().filter(slug => read(slug).data.status === 'draft') : rest;
  if (!slugs.length) throw new Error(`Name the entries to ${command}`);
  setStatus(slugs, command === 'approve' ? 'approved' : 'dropped');
} else {
  console.error('Usage: review-entries.mjs list | approve <slug…> | approve --all-drafts | drop <slug…>');
  process.exit(2);
}
