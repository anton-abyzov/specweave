// Docusaurus plugin: the Persi changelog at /code/changelog/ and one page per entry,
// plus /code/changelog/rss.xml, all from the approved files in changelog/entries/.
// Until the public launch these pages are unlisted: noindex, out of the sitemap,
// the search index and the navigation (see changelog/README.md for the launch gate).
'use strict';

const fs = require('fs');
const path = require('path');
const {loadEntries} = require('./entries');
const {renderBody, plainText, escapeHtml} = require('./markdown');

const ENTRIES = 'changelog/entries';
const ROUTE = '/code/changelog';
const INDEX_COMPONENT = '@site/src/components/Changelog/ChangelogIndex.tsx';
const ENTRY_COMPONENT = '@site/src/components/Changelog/ChangelogEntry.tsx';
const FILTER_TAGS = 8;
const FEED_TITLE = "What's new in Persi";
const FEED_DESCRIPTION = 'Every change that reaches Persi (formerly SpecWithCode), in plain words, with the version that shipped it.';

/** Monday of the entry's week, as YYYY-MM-DD (UTC). */
function weekStart(date) {
  const day = new Date(`${date}T00:00:00Z`);
  const offset = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - offset);
  return day.toISOString().slice(0, 10);
}

function toView(entry) {
  const {data, slug, body} = entry;
  return {
    slug,
    title: data.title,
    date: data.date,
    version: data.version,
    kind: data.kind,
    tags: data.tags,
    platforms: data.platforms ?? [],
    summary: data.summary,
    image: data.image ?? null,
    docs: data.docs ?? [],
    pr: data.source.pr ?? null,
    x: data.x ?? null,
    html: renderBody(body),
  };
}

/** Group entries (newest first) by week, newest week first. */
function groupByWeek(views) {
  const weeks = [];
  for (const view of views) {
    const start = weekStart(view.date);
    let week = weeks.find(w => w.start === start);
    if (!week) weeks.push((week = {start, entries: []}));
    week.entries.push(view);
  }
  return weeks;
}

function rfc822(date) {
  return new Date(`${date}T12:00:00Z`).toUTCString();
}

/** RSS 2.0 from the same views the index renders, so page and feed cannot drift. */
function buildFeed(views, siteUrl) {
  const link = `${siteUrl}${ROUTE}/`;
  const items = views.map(view => {
    const url = `${siteUrl}${ROUTE}/${view.slug}/`;
    const description = `${view.summary} (Persi ${view.version})`;
    return [
      '    <item>',
      `      <title>${escapeHtml(view.title)}</title>`,
      `      <link>${url}</link>`,
      `      <guid isPermaLink="true">${url}</guid>`,
      `      <pubDate>${rfc822(view.date)}</pubDate>`,
      `      <description>${escapeHtml(description)}</description>`,
      ...[view.kind, ...view.tags].map(tag => `      <category>${escapeHtml(tag)}</category>`),
      '    </item>',
    ].join('\n');
  });
  const lastBuild = views[0] ? rfc822(views[0].date) : new Date(0).toUTCString();
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeHtml(FEED_TITLE)}</title>`,
    `    <link>${link}</link>`,
    `    <description>${escapeHtml(FEED_DESCRIPTION)}</description>`,
    '    <language>en</language>',
    `    <lastBuildDate>${lastBuild}</lastBuildDate>`,
    `    <atom:link href="${link}rss.xml" rel="self" type="application/rss+xml"/>`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

module.exports = function changelogPages(context) {
  const entriesDir = path.join(context.siteDir, ENTRIES);
  const staticDir = path.join(context.siteDir, 'static');
  const isDefaultLocale = context.i18n.currentLocale === context.i18n.defaultLocale;
  // Local previews can show drafts; production builds never do.
  const includeDrafts = process.env.CHANGELOG_INCLUDE_DRAFTS === '1';
  if (includeDrafts && process.env.CI) throw new Error('CHANGELOG_INCLUDE_DRAFTS is for local previews only; CI and deploy builds publish approved entries only');
  const statuses = includeDrafts ? ['approved', 'draft'] : ['approved'];

  return {
    name: 'changelog-pages',

    getPathsToWatch() {
      return [path.join(entriesDir, '*.md')];
    },

    async loadContent() {
      // Validate every file on every build, in every locale, so a bad entry fails CI early.
      const entries = loadEntries(entriesDir, {statuses, staticDir});
      return entries.map(toView);
    },

    async contentLoaded({content, actions}) {
      // Every locale gets the pages, in English, like /code/compare/: the language switcher
      // never leads to a 404, and src/theme/Layout canonicalizes them to the English URL
      // (englishOnlyPaths.ts). The feed is written once, for the default locale.
      const base = context.siteConfig.baseUrl.replace(/\/$/, '');
      const tags = [...content.flatMap(view => view.tags).reduce((counts, tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1), new Map())]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        // The filter row offers the most used topics only, so it stays one or two lines.
        .slice(0, FILTER_TAGS)
        .map(([tag]) => tag);
      actions.addRoute({
        path: `${base}${ROUTE}/`,
        component: INDEX_COMPONENT,
        exact: true,
        props: {weeks: groupByWeek(content), tags, feed: `${ROUTE}/rss.xml`},
      });
      content.forEach((view, i) => {
        actions.addRoute({
          path: `${base}${ROUTE}/${view.slug}/`,
          component: ENTRY_COMPONENT,
          exact: true,
          props: {
            entry: view,
            earlier: content.slice(i + 1, i + 6).map(({slug, title, date}) => ({slug, title, date})),
            feed: `${ROUTE}/rss.xml`,
          },
        });
      });
    },

    async postBuild({content, outDir}) {
      if (!isDefaultLocale) return;
      const dir = path.join(outDir, ROUTE.replace(/^\//, ''));
      fs.mkdirSync(dir, {recursive: true});
      fs.writeFileSync(path.join(dir, 'rss.xml'), buildFeed(content, context.siteConfig.url.replace(/\/$/, '')));
    },
  };
};

module.exports.weekStart = weekStart;
module.exports.groupByWeek = groupByWeek;
module.exports.buildFeed = buildFeed;
module.exports.toView = toView;
module.exports.plainText = plainText;
