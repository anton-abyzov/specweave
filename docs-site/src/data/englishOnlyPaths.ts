// Sections that are not translated. Every locale serves them in English, their
// canonical URL is the English page, and they stay out of translated sitemaps.
// Used by docusaurus.config.ts (sitemap) and src/theme/Layout (canonical).
export const ENGLISH_ONLY_SECTIONS = ['docs', 'blog', 'search', 'privacy', 'support', 'delete-account', 'jev', 'specwithcode'];

/** True for an unprefixed path such as "/docs/x/", "/tutorials/start-persi/" (the tutorials index is translated) or "/code/compare/orca/"; the Persi changelog is English-only too. */
export function isEnglishOnlyPath(path: string): boolean {
  const [first, second] = path.split('/').filter(Boolean);
  return ENGLISH_ONLY_SECTIONS.includes(first) || (first === 'tutorials' && Boolean(second)) || (first === 'code' && (second === 'compare' || second === 'changelog'));
}

/** Sitemap ignore globs for one translated locale. */
export function englishOnlySitemapPatterns(locale: string): string[] {
  return [
    ...ENGLISH_ONLY_SECTIONS.flatMap((s) => [`/${locale}/${s}`, `/${locale}/${s}/**`]),
    `/${locale}/tutorials/*`,
    `/${locale}/tutorials/*/**`,
    `/${locale}/code/compare/**`,
    `/${locale}/code/changelog`,
    `/${locale}/code/changelog/**`,
  ];
}
