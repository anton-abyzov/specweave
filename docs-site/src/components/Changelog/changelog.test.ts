import {describe, expect, it} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {validateEntry, loadEntries} from '../../../plugins/changelog-pages/entries.js';
import {renderBody, plainText} from '../../../plugins/changelog-pages/markdown.js';
import plugin from '../../../plugins/changelog-pages/index.js';

const valid = () => ({
  title: 'Swap a model on every track and machine in one step',
  date: '2026-11-29',
  version: '1.1.0',
  kind: 'new',
  tags: ['models', 'settings'],
  platforms: ['mac', 'windows', 'linux'],
  summary: 'Replace a model in Settings moves every row to the new release and keeps Undo.',
  status: 'approved',
  source: {pr: 1061, commit: '83e5a15f6abc', hash: 'a1b2c3d4e5f6'},
});

describe('validateEntry', () => {
  it('accepts a complete entry', () => {
    expect(validateEntry('swap-a-model', valid(), 'Body.')).toEqual([]);
  });

  it('names every limit it enforces', () => {
    const data = {...valid(), title: 'x'.repeat(71), summary: Array(36).fill('word').join(' '), kind: 'feature', version: 'v1.1', tags: ['Models']};
    const errors = validateEntry('Bad_Slug', data, '').join('\n');
    for (const fragment of ['file name', 'title is 71 characters', 'summary is 36 words', 'kind must be', 'version must be', 'tags must be', 'body is required']) {
      expect(errors).toContain(fragment);
    }
  });

  it('allows an X card only on an approved entry with a real post URL', () => {
    const x = {url: 'https://x.com/persi/status/2130377920824877172', text: 'New in Persi', date: '2026-12-08'};
    expect(validateEntry('a', {...valid(), x}, 'Body.')).toEqual([]);
    expect(validateEntry('a', {...valid(), status: 'draft', x}, 'Body.').join()).toContain('only on an approved entry');
    expect(validateEntry('a', {...valid(), x: {...x, url: 'https://evil.example/status/1'}}, 'Body.').join()).toContain('x.url');
  });

  it('rejects images outside static/img/changelog and missing files', () => {
    expect(validateEntry('a', {...valid(), image: {src: 'https://cdn.example/a.png', alt: 'a'}}, 'B').join()).toContain('image.src');
    expect(validateEntry('a', {...valid(), image: {src: '/img/changelog/missing.png', alt: 'a'}}, 'B', {staticDir: os.tmpdir()}).join()).toContain('missing');
  });
});

describe('loadEntries', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'changelog-'));
  const write = (slug: string, data: Record<string, unknown>) => {
    const yaml = Object.entries(data).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
    fs.writeFileSync(path.join(dir, `${slug}.md`), `---\n${yaml}\n---\nBody of ${slug}.\n`);
  };

  it('returns approved entries newest first and skips drafts and dropped', () => {
    write('older', {...valid(), date: '2026-11-20', source: {...valid().source, hash: '111111111111'}});
    write('newer', {...valid(), date: '2026-12-01', source: {...valid().source, hash: '222222222222'}});
    write('waiting', {...valid(), status: 'draft', source: {...valid().source, hash: '333333333333'}});
    write('gone', {...valid(), status: 'dropped', source: {...valid().source, hash: '444444444444'}});
    expect(loadEntries(dir).map((e: {slug: string}) => e.slug)).toEqual(['newer', 'older']);
    expect(loadEntries(dir, {statuses: ['draft']}).map((e: {slug: string}) => e.slug)).toEqual(['waiting']);
  });

  it('fails with the file name when one entry is invalid or duplicates a bullet', () => {
    write('dupe', {...valid(), source: {...valid().source, hash: '111111111111'}});
    expect(() => loadEntries(dir)).toThrow(/older\.md: same source bullet as dupe\.md/);
  });
});

describe('renderBody', () => {
  it('renders the supported subset', () => {
    const html = renderBody('## What changed\n\n**Replace a model…** in `Settings > Models`.\n\n- one\n- [docs](/docs/x/)');
    expect(html).toContain('<h2>What changed</h2>');
    expect(html).toContain('<strong>Replace a model…</strong>');
    expect(html).toContain('<code>Settings &gt; Models</code>');
    expect(html).toContain('<ul><li>one</li><li><a href="/docs/x/">docs</a></li></ul>');
  });

  it('never emits raw HTML or unsafe links', () => {
    const html = renderBody('<script>alert(1)</script> [x](javascript:alert(1)) **<img src=x onerror=1>** [y](https://ok.example/a"b)');
    expect(html).not.toMatch(/<script|<img|javascript:|onerror="/);
    expect(html).toContain('&lt;script&gt;');
  });

  it('refuses protocol-relative links, keeps bold out of hrefs and escapes once', () => {
    expect(renderBody('[x](//evil.example/a)')).toBe('<p>x</p>');
    expect(renderBody('[a **b**](https://x.example/a**b**c)')).toBe('<p><a href="https://x.example/a**b**c" rel="noopener">a <strong>b</strong></a></p>');
    expect(renderBody("[it's](/docs/it/)")).toBe('<p><a href="/docs/it/">it&#39;s</a></p>');
  });

  it('gives plain text for descriptions', () => {
    expect(plainText('**Bold** and `code` with [a link](https://x.y)')).toBe('Bold and code with a link');
  });
});

describe('feed and grouping', () => {
  const view = (slug: string, date: string) => plugin.toView({slug, data: {...valid(), date}, body: 'Body & more.'});

  it('groups by Monday weeks, newest first', () => {
    expect(plugin.weekStart('2026-12-06')).toBe('2026-11-30');
    expect(plugin.weekStart('2026-11-30')).toBe('2026-11-30');
    const weeks = plugin.groupByWeek([view('b', '2026-12-08'), view('a', '2026-12-01'), view('c', '2026-11-25')]);
    expect(weeks.map((w: {start: string}) => w.start)).toEqual(['2026-12-07', '2026-11-30', '2026-11-23']);
  });

  it('writes RSS 2.0 items that match the entries', () => {
    const xml = plugin.buildFeed([view('swap-a-model', '2026-11-29')], 'https://spec-weave.com');
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain('<link>https://spec-weave.com/code/changelog/swap-a-model/</link>');
    expect(xml).toContain('<pubDate>Sun, 29 Nov 2026 12:00:00 GMT</pubDate>');
    expect(xml).toContain('<category>models</category>');
    expect(xml).toContain('(Persi 1.1.0)');
    expect(xml).toContain('atom:link href="https://spec-weave.com/code/changelog/rss.xml"');
  });
});
