/** A changelog entry as the changelog-pages plugin passes it to the pages. */
export type ChangelogView = {
  slug: string;
  title: string;
  date: string;
  version: string;
  kind: 'new' | 'improved' | 'fix' | 'rollup';
  tags: string[];
  platforms: string[];
  summary: string;
  image: {src: string; alt: string} | null;
  docs: {label: string; href: string}[];
  pr: number | null;
  x: {url: string; text: string; author?: string; date: string} | null;
  /** Body HTML from plugins/changelog-pages/markdown.js: escaped, a fixed tag subset. */
  html: string;
};

export type ChangelogWeek = {start: string; entries: ChangelogView[]};

export const KIND_LABEL: Record<ChangelogView['kind'], string> = {new: 'New', improved: 'Improved', fix: 'Fix', rollup: 'Roundup'};
export const PLATFORM_LABEL: Record<string, string> = {mac: 'Mac', windows: 'Windows', linux: 'Linux', ios: 'iPhone', android: 'Android', watch: 'Apple Watch', web: 'Web'};
export const APP_REPO = 'https://github.com/anton-abyzov/specwithcode';
/** Unlisted until the public launch: see changelog/README.md. */
export const ROBOTS = 'noindex, follow';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "December 8, 2026" from YYYY-MM-DD, without timezone shifts. */
export function formatDate(date: string, withYear = true): string {
  const [y, m, d] = date.split('-').map(Number);
  return withYear ? `${MONTHS[m - 1]} ${d}, ${y}` : `${MONTHS[m - 1]} ${d}`;
}

export function tagLabel(tag: string): string {
  return tag.split('-').map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ');
}
