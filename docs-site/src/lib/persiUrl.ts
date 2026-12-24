/**
 * Persi's own site. Cloudflare sends the Persi pages of spec-weave.com here: the English ones since
 * the rename (11 December 2026), their copies under every locale since 24 December 2026.
 */
export const PERSI_URL = 'https://persi.dev';

/** Locales persi.dev serves in translation. This site's other locales (pt-BR, zh-CN) get its English pages. */
export const PERSI_LOCALES: readonly string[] = ['de', 'es', 'fr', 'ja', 'ko', 'ru'];

/**
 * spec-weave.com paths that Cloudflare 301-redirects to persi.dev, here in English. Each also
 * redirects under every locale: /de/code/ to persi.dev/de/, /pt-BR/code/ to persi.dev/.
 * /code/get/ and /code/changelog/ still serve here. /code/compare/conductor/ is a redirect page of
 * this site (docusaurus.config.ts), not a Cloudflare rule.
 * The sitemap ignorePatterns in docusaurus.config.ts come from redirectedCodeSitemapPatterns below.
 */
export const REDIRECTED_CODE_PATHS = [
  '/code/',
  '/code/download/',
  '/code/compare/',
  ...['bb', 'claude-code-desktop', 'codex-app', 'orca', 't3-code'].map((slug) => `/code/compare/${slug}/`),
] as const;

/**
 * The persi.dev URL for a redirected /code/... path (unprefixed, as links write it) in the given
 * locale, or null when the path still serves on spec-weave.com.
 */
export function persiUrlFor(to: string, locale = 'en'): string | null {
  const [path, hash] = to.split('#', 2);
  const withSlash = path.endsWith('/') ? path : `${path}/`;
  if (!(REDIRECTED_CODE_PATHS as readonly string[]).includes(withSlash)) return null;
  const prefix = PERSI_LOCALES.includes(locale) ? `/${locale}` : '';
  return `${PERSI_URL}${prefix}${withSlash.slice('/code'.length)}${hash ? `#${hash}` : ''}`;
}

/**
 * Where a link to a Persi page on spec-weave.com should point: the page Cloudflare redirects it to,
 * so no link lands on a redirect. That is the same locale on persi.dev where it has one, else English.
 */
export function persiHref(to: string, locale: string): string {
  return persiUrlFor(to, locale) ?? to;
}

/** Sitemap ignore globs for every redirected page: the English path and its copy under each locale. */
export function redirectedCodeSitemapPatterns(locales: readonly string[]): string[] {
  return [...REDIRECTED_CODE_PATHS, ...locales.flatMap((locale) => REDIRECTED_CODE_PATHS.map((path) => `/${locale}${path}`))];
}
