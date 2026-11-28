/**
 * Short names for folders and files.
 *
 * The rule: kebab-case, at most 5 words and at most 40 characters, cut at a
 * word boundary. A title longer than 5 words also drops filler words when at
 * least two other words remain; a shorter one keeps every word. A name someone typed keeps its words
 * and is only capped. Number prefixes (`1555-`), dates and keys sit outside
 * the cap.
 *
 * SpecWithCode applies the same rule to branches and report files
 * (packages/shared/src/shortName.ts); keep the two in step.
 */

export const SHORT_NAME_MAX_WORDS = 5;
export const SHORT_NAME_MAX_LENGTH = 40;

/** Function words a title can lose without losing what it is about. */
const FILLER_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'nor', 'but', 'of', 'to', 'for', 'in', 'on', 'at', 'by',
  'with', 'from', 'into', 'onto', 'as', 'via', 'per', 'than', 'then', 'so',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'do', 'does', 'did', 'has', 'have', 'had',
  'can', 'could', 'should', 'would', 'will', 'shall', 'may', 'might', 'must',
  'it', 'its', 'this', 'that', 'these', 'those', 'there', 'their', 'they', 'them',
  'we', 'our', 'you', 'your', 'he', 'she', 'his', 'her',
  'when', 'where', 'which', 'who', 'whom', 'whose', 'what', 'while', 'just', 'also',
]);

export interface ShortNameOptions {
  /**
   * `title` (default): a sentence; fillers are dropped and the result is kebab-case.
   * `name`: a kebab-case name someone chose; only the cap applies.
   */
  from?: 'title' | 'name';
  maxWords?: number;
  maxLength?: number;
}

/** Take whole words while both caps hold; a single overlong word is cut. */
function capWords(words: readonly string[], maxWords: number, maxLength: number): string {
  const kept: string[] = [];
  let length = 0;
  for (const word of words) {
    if (kept.length >= maxWords) break;
    const next = length + (kept.length > 0 ? 1 : 0) + word.length;
    if (next > maxLength) {
      if (kept.length === 0) kept.push(word.slice(0, maxLength));
      break;
    }
    kept.push(word);
    length = next;
  }
  return kept.join('-').replace(/-+$/g, '');
}

/**
 * A short name for `text`, or '' when nothing usable is left.
 *
 *   shortName('A waiting phone shows its approval code on every screen')
 *     → 'waiting-phone-shows-approval-code'
 *   shortName('card-answer-provenance', { from: 'name' }) → 'card-answer-provenance'
 */
export function shortName(text: string, options: ShortNameOptions = {}): string {
  const maxWords = options.maxWords ?? SHORT_NAME_MAX_WORDS;
  const maxLength = options.maxLength ?? SHORT_NAME_MAX_LENGTH;
  if (options.from === 'name') {
    // Kebab-case it first: `my_feature` and `Card-Answer` become `my-feature` and `card-answer`.
    const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    return capWords(words, maxWords, maxLength);
  }
  // A hyphenated compound ("sign-in", "person-only") is one token for the
  // filler test, and counts as its parts toward the word cap.
  const tokens = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .split(/\s+/)
    .map((token) => token.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''))
    .filter(Boolean);
  const parts = (list: readonly string[]) => list.flatMap((token) => token.split('-'));
  // A title that already fits keeps every word; fillers go only from a longer one.
  if (parts(tokens).length <= maxWords) return capWords(parts(tokens), maxWords, maxLength);
  const content = tokens.filter((token) => !FILLER_WORDS.has(token));
  const picked = content.length >= 2 ? content : tokens;
  return capWords(parts(picked), maxWords, maxLength);
}
