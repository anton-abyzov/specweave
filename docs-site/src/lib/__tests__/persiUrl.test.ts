import {describe, it, expect} from 'vitest';
import {createMatcher} from '@docusaurus/utils';
import {persiHref, persiUrlFor, redirectedCodeSitemapPatterns, REDIRECTED_CODE_PATHS} from '../persiUrl';

describe('links to Persi pages', () => {
  it.each([
    ['/code', 'https://persi.dev/'],
    ['/code/', 'https://persi.dev/'],
    ['/code/#harnesses', 'https://persi.dev/#harnesses'],
    ['/code/download/', 'https://persi.dev/download/'],
    ['/code/compare/', 'https://persi.dev/compare/'],
    ['/code/compare/orca/', 'https://persi.dev/compare/orca/'],
  ])('sends English %s to %s, where Cloudflare redirects it', (to, url) => {
    expect(persiHref(to, 'en')).toBe(url);
  });

  it.each(['/code/get/', '/code/changelog/', '/code/compare/not-listed/', '/pricing', '/docs/overview/studio'])(
    'keeps %s, which Cloudflare does not redirect', (to) => {
      expect(persiUrlFor(to)).toBeNull();
      expect(persiHref(to, 'en')).toBe(to);
    });

  it.each([
    ['/code/', 'de', 'https://persi.dev/de/'],
    ['/code', 'ja', 'https://persi.dev/ja/'],
    ['/code/download/', 'ru', 'https://persi.dev/ru/download/'],
    ['/code/#skills', 'ko', 'https://persi.dev/ko/#skills'],
    ['/code/compare/orca/', 'fr', 'https://persi.dev/fr/compare/orca/'],
    ['/code/download/', 'es', 'https://persi.dev/es/download/'],
  ])('sends %s in %s to the same locale on persi.dev: %s', (to, locale, url) => {
    expect(persiHref(to, locale)).toBe(url);
  });

  it.each([
    ['/code/', 'pt-BR', 'https://persi.dev/'],
    ['/code/download/', 'zh-CN', 'https://persi.dev/download/'],
    ['/code/compare/bb/', 'pt-BR', 'https://persi.dev/compare/bb/'],
  ])('sends %s in %s, a locale persi.dev lacks, to its English page: %s', (to, locale, url) => {
    expect(persiHref(to, locale)).toBe(url);
  });

  it.each(['de', 'pt-BR'])('keeps pages that still serve here in %s', (locale) => {
    for (const to of ['/code/get/', '/code/changelog/', '/code/compare/conductor/', '/pricing', '/tutorials']) {
      expect(persiHref(to, locale)).toBe(to);
    }
  });

  it('keeps every redirected page out of the sitemaps, in English and under each locale', () => {
    const ignored = createMatcher(redirectedCodeSitemapPatterns(['de', 'pt-BR']));
    for (const path of ['/code/', '/code/download/', '/code/compare/orca/', '/de/code/', '/de/code/download/', '/pt-BR/code/', '/pt-BR/code/download/']) {
      expect(ignored(path)).toBe(true);
    }
    for (const path of ['/', '/de/', '/de/pricing/', '/de/tutorials/', '/code/get/', '/de/code/get/', '/pt-BR/code/changelog/', '/fr/code/']) {
      expect(ignored(path)).toBe(false);
    }
  });

  it('lists every redirected page with a trailing slash, as the sitemap writes it', () => {
    expect(REDIRECTED_CODE_PATHS.every((p) => p.startsWith('/code/') && p.endsWith('/'))).toBe(true);
  });
});
