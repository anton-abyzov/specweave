// Persi changelog entries: one Markdown file per entry under changelog/entries/.
// The build reads them through this module, so a malformed entry fails the build
// with its file name and reason instead of shipping a broken page or feed.
'use strict';

const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');

const KINDS = ['new', 'improved', 'fix', 'rollup'];
const STATUSES = ['draft', 'approved', 'dropped'];
const PLATFORMS = ['mac', 'windows', 'linux', 'ios', 'android', 'watch', 'web'];
const TITLE_MAX = 70;
const SUMMARY_MAX_WORDS = 35;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TAG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const X_URL = /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{5,25}$/;
const IMAGE = /^\/img\/changelog\/[a-z0-9][a-z0-9-]*\.(png|jpe?g|webp)$/;

const words = text => String(text).trim().split(/\s+/).filter(Boolean).length;
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const isHref = value => typeof value === 'string' && (/^https:\/\/[^\s"'<>]+$/.test(value) || /^\/(?!\/)[^\s"'<>]*$/.test(value));

/** Front matter dates parse as Date objects in YAML; keep them as YYYY-MM-DD strings. */
function normalizeDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  return typeof value === 'string' ? value : value == null ? value : String(value);
}

/**
 * Check one entry. Returns a list of problems; an empty list means the entry is valid.
 * @param {string} slug file name without .md
 * @param {Record<string, unknown>} data front matter
 * @param {string} body Markdown body
 * @param {{staticDir?: string}} [options]
 */
function validateEntry(slug, data, body, options = {}) {
  const errors = [];
  const need = (ok, message) => { if (!ok) errors.push(message); };
  need(SLUG.test(slug), `file name "${slug}" must be lowercase words joined by hyphens`);
  need(typeof data.title === 'string' && data.title.trim().length > 0, 'title is required');
  if (typeof data.title === 'string') need(data.title.length <= TITLE_MAX, `title is ${data.title.length} characters; the limit is ${TITLE_MAX}`);
  need(isDate(normalizeDate(data.date)), 'date must be YYYY-MM-DD');
  need(typeof data.version === 'string' && /^\d+\.\d+\.\d+$/.test(data.version), 'version must be a release version such as "1.1.63" (quoted)');
  need(KINDS.includes(data.kind), `kind must be one of ${KINDS.join(', ')}`);
  need(STATUSES.includes(data.status), `status must be one of ${STATUSES.join(', ')}`);
  need(typeof data.summary === 'string' && data.summary.trim().length > 0, 'summary is required');
  if (typeof data.summary === 'string') need(words(data.summary) <= SUMMARY_MAX_WORDS, `summary is ${words(data.summary)} words; the limit is ${SUMMARY_MAX_WORDS}`);
  need(Array.isArray(data.tags) && data.tags.length >= 1 && data.tags.length <= 5 && data.tags.every(t => typeof t === 'string' && TAG.test(t)), 'tags must be 1 to 5 lowercase hyphenated words');
  const platforms = data.platforms ?? [];
  need(Array.isArray(platforms) && platforms.every(p => PLATFORMS.includes(p)), `platforms must come from ${PLATFORMS.join(', ')}`);
  const source = data.source;
  need(source && typeof source === 'object', 'source is required (pr, commit, hash)');
  if (source && typeof source === 'object') {
    need(source.pr == null || (Number.isInteger(source.pr) && source.pr > 0), 'source.pr must be a pull request number or null');
    need(typeof source.commit === 'string' && /^[0-9a-f]{7,40}$/.test(source.commit), 'source.commit must be a commit hash');
    need(typeof source.hash === 'string' && /^[0-9a-f]{12}$/.test(source.hash), 'source.hash must be the 12-character bullet hash');
  }
  if (data.image != null) {
    const image = data.image;
    need(image && typeof image.src === 'string' && IMAGE.test(image.src), 'image.src must be /img/changelog/<name>.png|jpg|webp');
    need(image && typeof image.alt === 'string' && image.alt.trim().length > 0, 'image.alt is required');
    if (image && typeof image.src === 'string' && IMAGE.test(image.src) && options.staticDir) {
      need(fs.existsSync(path.join(options.staticDir, image.src)), `image ${image.src} is missing from static/`);
    }
  }
  if (data.docs != null) {
    need(Array.isArray(data.docs) && data.docs.every(d => d && typeof d.label === 'string' && d.label.trim() && isHref(d.href)), 'docs must be a list of {label, href} with https or site-relative links');
  }
  if (data.x != null) {
    const x = data.x;
    need(x && typeof x.url === 'string' && X_URL.test(x.url), 'x.url must be https://x.com/<handle>/status/<id>');
    need(x && typeof x.text === 'string' && x.text.trim().length > 0, 'x.text is required (the post as published)');
    need(x && isDate(normalizeDate(x.date)), 'x.date must be YYYY-MM-DD');
    // A post is embedded only after it is live and approved, so a draft entry never carries one.
    need(data.status === 'approved', 'x may be set only on an approved entry');
  }
  need(typeof body === 'string' && body.trim().length > 0, 'body is required');
  return errors;
}

/** Read one entry file into a plain object. */
function readEntry(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const {data, content} = matter(raw);
  const slug = path.basename(file, '.md');
  return {slug, data: {...data, date: normalizeDate(data.date), x: data.x ? {...data.x, date: normalizeDate(data.x.date)} : data.x}, body: content.trim()};
}

/**
 * Load every entry under dir. Throws one error listing every invalid file.
 * Returns entries with the given statuses, newest first.
 */
function loadEntries(dir, {statuses = ['approved'], staticDir} = {}) {
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter(name => name.endsWith('.md') && !name.startsWith('_')).sort();
  const problems = [];
  const entries = [];
  const hashes = new Map();
  for (const name of files) {
    const entry = readEntry(path.join(dir, name));
    const errors = validateEntry(entry.slug, entry.data, entry.body, {staticDir});
    const hash = entry.data.source?.hash;
    if (hash && hashes.has(hash)) errors.push(`same source bullet as ${hashes.get(hash)}`);
    if (hash) hashes.set(hash, name);
    if (errors.length) problems.push(`${name}: ${errors.join('; ')}`);
    else entries.push(entry);
  }
  if (problems.length) throw new Error(`Invalid changelog entries:\n${problems.join('\n')}`);
  return entries
    .filter(entry => statuses.includes(entry.data.status))
    .sort((a, b) => (a.data.date === b.data.date ? a.slug.localeCompare(b.slug) : a.data.date < b.data.date ? 1 : -1));
}

module.exports = {KINDS, STATUSES, PLATFORMS, TITLE_MAX, SUMMARY_MAX_WORDS, validateEntry, readEntry, loadEntries, normalizeDate, words};
