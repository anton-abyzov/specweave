/** Persi's own site. Since the rename (11 December 2026), Cloudflare sends the English Persi pages here. */
export const PERSI_URL = 'https://persi.dev';

/**
 * English spec-weave.com paths that Cloudflare 301-redirects to persi.dev. Translated copies
 * (/de/code/ ...) and /code/get/ and /code/changelog/ still serve here. /code/compare/conductor/ is a
 * redirect page of this site (docusaurus.config.ts), not a Cloudflare rule.
 * Keep in step with the sitemap ignorePatterns in docusaurus.config.ts.
 */
export const REDIRECTED_CODE_PATHS = [
  '/code/',
  '/code/download/',
  '/code/compare/',
  ...['bb', 'claude-code-desktop', 'codex-app', 'orca', 't3-code'].map((slug) => `/code/compare/${slug}/`),
] as const;

/** The persi.dev URL for a redirected /code/... path, or null when the path still serves on spec-weave.com. */
export function persiUrlFor(to: string): string | null {
  const [path, hash] = to.split('#', 2);
  const withSlash = path.endsWith('/') ? path : `${path}/`;
  if (!(REDIRECTED_CODE_PATHS as readonly string[]).includes(withSlash)) return null;
  return `${PERSI_URL}${withSlash.slice('/code'.length)}${hash ? `#${hash}` : ''}`;
}

/**
 * Where a link to a Persi page on spec-weave.com should point: persi.dev for English pages, so no
 * link lands on a redirect, and the translated /<locale>/code/ page (Link adds the prefix) otherwise.
 */
export function persiHref(to: string, locale: string): string {
  if (locale !== 'en') return to;
  return persiUrlFor(to) ?? to;
}
