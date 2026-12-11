import {describe, it, expect} from 'vitest';
import {persiHref, persiUrlFor, REDIRECTED_CODE_PATHS} from '../persiUrl';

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

  it.each(['/code/get/', '/code/changelog/', '/code/compare/conductor/', '/pricing', '/docs/overview/studio'])(
    'keeps %s, which still serves on spec-weave.com', (to) => {
      expect(persiUrlFor(to)).toBeNull();
      expect(persiHref(to, 'en')).toBe(to);
    });

  it('keeps translated pages on their own /code/ copy', () => {
    expect(persiHref('/code/download/', 'de')).toBe('/code/download/');
  });

  it('lists every redirected page with a trailing slash, as the sitemap writes it', () => {
    expect(REDIRECTED_CODE_PATHS.every((p) => p.startsWith('/code/') && p.endsWith('/'))).toBe(true);
  });
});
