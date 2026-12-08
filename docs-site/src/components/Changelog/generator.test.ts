import {describe, expect, it} from 'vitest';
import {buildDraft, bulletHash, draftText, firstPromoted, guessKind, guessPlatforms, parseUnreleased, prFromSubject, slugify} from '../../../scripts/changelog/lib.mjs';
import {validateEntry} from '../../../plugins/changelog-pages/entries.js';

const CHANGELOG = `# Changelog

## Unreleased

- **Replace a model…** in Settings > Models swaps one model for another on every saved Daily, Complex and Review row in one step, for example GPT-6.1 Sol to GPT-6.2 Sol. It covers this machine's lists and every project list that overrides them.

- Native Codex sign-ins show the speed tiers each model offers in the thread options. GPT-6.2 Sol offers Ultrafast.
  Continued on a second line.

## 1.0.8 — Older

- Not unreleased.
`;

describe('parseUnreleased', () => {
  it('returns only Unreleased bullets with their first line, joining continuations', () => {
    const bullets = parseUnreleased(CHANGELOG);
    expect(bullets).toHaveLength(2);
    expect(bullets[0].line).toBe(5);
    expect(bullets[1].text).toContain('Ultrafast.\nContinued on a second line.');
  });

  it('hashes bullets independently of whitespace', () => {
    expect(bulletHash('a  b\nc')).toBe(bulletHash('a b c'));
    expect(bulletHash('a b c')).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe('drafting', () => {
  it('uses a bold lead as the title', () => {
    const {title, summary} = draftText(parseUnreleased(CHANGELOG)[0].text);
    expect(title).toBe('Replace a model…');
    expect(summary.split(/\s+/).length).toBeLessThanOrEqual(35);
  });

  it('clips long titles at a word and flags them', () => {
    const draft = draftText(`${'Very long words '.repeat(10)}end.`);
    expect(draft.title.length).toBeLessThanOrEqual(70);
    expect(draft.needsEdit).toBe(true);
  });

  it('guesses kind and platforms conservatively', () => {
    expect(guessKind('Restart no longer stops running work.')).toBe('fix');
    expect(guessKind('Settings now lists connectors.')).toBe('new');
    expect(guessPlatforms('Choosing a model on iPhone is one tap')).toEqual(['ios']);
    expect(guessPlatforms('In Settings')).toEqual(['mac', 'windows', 'linux']);
    expect(guessPlatforms('Settings > Integrations: Open Android Studio')).toEqual(['mac', 'windows', 'linux']);
    expect(guessPlatforms('Agents on a Mac can now be given Full Disk Access')).toEqual(['mac']);
    expect(guessPlatforms('through iPhone Mirroring on your iPhone')).toEqual(['mac', 'ios']);
  });

  it('finds the PR and the first promoted release', () => {
    expect(prFromSubject('1564: Replace a model on every track (#1061)')).toBe(1061);
    expect(prFromSubject('1712: no PR')).toBeNull();
    const promoted = [{tagName: 'v1.1.0', publishedAt: '2026-11-29T20:00:00Z'}, {tagName: 'v1.1.7', publishedAt: '2026-12-01T20:00:00Z'}];
    expect(firstPromoted(['v1.1.1-pre', 'v1.1.7', 'v1.1.0'], promoted)?.tagName).toBe('v1.1.0');
    expect(firstPromoted(['v1.1.62'], promoted)).toBeNull();
  });

  it('builds a draft that passes validation once approved', () => {
    const taken = new Set<string>();
    const draft = buildDraft({
      bullet: parseUnreleased(CHANGELOG)[0],
      commit: '83e5a15f6abcdef0123456789',
      pr: 1061,
      release: {tagName: 'v1.1.0', publishedAt: '2026-11-29T20:00:00Z'},
      taken,
    });
    expect(draft.data).toMatchObject({status: 'draft', version: '1.1.0', date: '2026-11-29', kind: 'improved'});
    expect(draft.slug).toBe('replace-a-model');
    expect(validateEntry(draft.slug, {...draft.data, status: 'approved'}, draft.body)).toEqual([]);
    expect(slugify('Replace a model…', taken)).toBe('replace-a-model-2');
  });
});

describe('sentence splitting', () => {
  it('keeps version numbers and file names inside a sentence', () => {
    const {title} = draftText('Chrome extension 1.0.7 opens its own pairing page. See docs/user/chrome.md for more.');
    expect(title).toBe('Chrome extension 1.0.7 opens its own pairing page');
  });
});
