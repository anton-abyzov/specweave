// Pure helpers for the Persi changelog generator: CHANGELOG.md bullets -> draft entries.
// Kept free of git and gh calls so they can be unit-tested.
import {createHash} from 'node:crypto';

const TITLE_MAX = 70;
const SUMMARY_MAX_WORDS = 35;

/** Bullets under "## Unreleased": [{text, line}] where line is the 1-based line of the "- ". */
export function parseUnreleased(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex(line => /^##\s+Unreleased\s*$/i.test(line));
  if (start === -1) return [];
  const bullets = [];
  let current = null;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^##\s/.test(line)) break;
    if (/^- /.test(line)) {
      current = {text: line.slice(2), line: i + 1};
      bullets.push(current);
    } else if (current && /^\s+\S/.test(line)) {
      current.text += `\n${line.trim()}`;
    } else if (!line.trim()) {
      current = null;
    }
  }
  return bullets.map(b => ({...b, text: b.text.trim()}));
}

/** Stable 12-character id of a bullet, independent of whitespace. */
export function bulletHash(text) {
  return createHash('sha256').update(text.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 12);
}

export function stripMarkdown(text) {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// Split after . ! or ? only when a space and a capital (or quote) follow, so "1.0.7",
// "docs/a.md" and "e.g. this" stay inside their sentence.
const sentences = text => text.split(/(?<=[.!?])\s+(?=[A-Z"“(])/).map(s => s.trim()).filter(Boolean);

function clipWords(text, max) {
  const words = text.split(/\s+/).filter(Boolean);
  return words.length <= max ? text : `${words.slice(0, max).join(' ').replace(/[,;:]$/, '')}…`;
}

function clipChars(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '')}…`;
}

/**
 * Draft title and summary from one bullet. The daily routine's agent rewrites both before
 * the approval card; needsEdit marks drafts that had to be clipped.
 */
export function draftText(bullet) {
  const lead = bullet.match(/^\*\*(.+?)\*\*\s*/);
  let title;
  let rest;
  if (lead) {
    title = stripMarkdown(lead[1]).replace(/[.:]$/, '');
    rest = stripMarkdown(bullet.slice(lead[0].length));
  } else {
    const plain = stripMarkdown(bullet);
    const first = sentences(plain)[0];
    title = first.split(/[:;]|, (?:so|because|which|and)\b/)[0].replace(/\.$/, '');
    rest = plain;
  }
  const clippedTitle = clipChars(title, TITLE_MAX);
  const summarySource = sentences(rest || stripMarkdown(bullet)).slice(0, 2).join(' ');
  const summary = clipWords(summarySource, SUMMARY_MAX_WORDS);
  return {title: clippedTitle, summary, needsEdit: clippedTitle !== title || summary !== summarySource};
}

const TAG_RULES = [
  ['models', /\b(model|models|GPT|Opus|Sonnet|Haiku|Fable|Gemini|Codex speed|track|tracks|Ultracode)\b/i],
  ['integrations', /\b(MCP|connector|connectors|Integrations)\b/i],
  ['machines', /\b(machine|machines|Mac mini|fleet)\b/i],
  ['mobile', /\b(iPhone|iOS|Android|Apple Watch|CarPlay)\b/],
  ['voice', /\b(voice|call|calls|speak)\b/i],
  ['browser', /\b(Chrome|browser)\b/i],
  ['google', /\b(Google|Gmail|Calendar|Drive)\b/],
  ['assistant', /\b(Persi|Percy|assistant|coordinator)\b/i],
  ['threads', /\b(thread|threads|composer)\b/i],
  ['reviews', /\b(review|reviews|reviewer)\b/i],
  ['settings', /\bSettings\b/],
  ['updates', /\b(update|updates|release|restart to update)\b/i],
];

export function guessTags(text) {
  const tags = TAG_RULES.filter(([, rule]) => rule.test(text)).map(([tag]) => tag);
  return (tags.length ? tags : ['app']).slice(0, 4);
}

export function guessKind(text) {
  const plain = stripMarkdown(text);
  if (/^(Fix(ed)?|Fixes)\b/i.test(plain) || /\b(no longer|now works again|stopped|was broken)\b/i.test(plain)) return 'fix';
  if (/\b(new|now (lists|shows|offers|has|can|asks|supports)|adds?|added)\b/i.test(plain)) return 'new';
  return 'improved';
}

export function guessPlatforms(text) {
  const out = [];
  // A desktop setting or a Mac-only switch names the desktop; a phone feature names the phone.
  const macOnly = /\b(macOS|on a Mac|Mac apps|Full Disk Access|iPhone Mirroring|System Settings)\b/.test(text);
  const desktop = /\b(Settings|desktop app|sidebar|Mac|Windows|Linux)\b/.test(text);
  if (macOnly) out.push('mac');
  else if (desktop) out.push('mac', 'windows', 'linux');
  if (/\b(iPhone|iOS|CarPlay)\b/.test(text)) out.push('ios');
  if (/\bAndroid app\b|\bon Android\b/.test(text)) out.push('android');
  if (/\bApple Watch\b/.test(text)) out.push('watch');
  return out.length ? [...new Set(out)] : ['mac', 'windows', 'linux'];
}

export function slugify(title, taken) {
  let base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (base.length > 60) base = base.slice(0, 61).replace(/-[^-]*$/, '');
  base ||= 'entry';
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  taken.add(slug);
  return slug;
}

/** "(#1061)" at the end of a merge subject. */
export function prFromSubject(subject) {
  const match = subject.match(/\(#(\d+)\)\s*$/);
  return match ? Number(match[1]) : null;
}

/** First promoted release (oldest publishedAt) among the tags that contain a commit. */
export function firstPromoted(containingTags, promoted) {
  const set = new Set(containingTags);
  return promoted.find(release => set.has(release.tagName)) ?? null;
}

/** Build one draft entry (front matter object and body) from a bullet and its release. */
export function buildDraft({bullet, commit, pr, release, taken}) {
  const {title, summary, needsEdit} = draftText(bullet.text);
  const data = {
    title,
    date: release.publishedAt.slice(0, 10),
    version: release.tagName.replace(/^v/, ''),
    kind: guessKind(bullet.text),
    tags: guessTags(bullet.text),
    platforms: guessPlatforms(bullet.text),
    summary,
    status: 'draft',
    source: {pr, commit: commit.slice(0, 12), hash: bulletHash(bullet.text)},
  };
  if (needsEdit) data.needsEdit = true;
  return {slug: slugify(title, taken), data, body: bullet.text};
}
