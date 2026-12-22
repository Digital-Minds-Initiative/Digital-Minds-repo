import { normalizeForSearch } from '@/shared/lib/arabic';

/** Whether a word of the text starts with `needle`, with or without its «ال». Both are folded. */
function startsAWord(text: string, needle: string): boolean {
  return text
    .split(' ')
    .some(
      (word) =>
        word.startsWith(needle) || (word.startsWith('ال') && word.startsWith(needle, 'ال'.length)),
    );
}

/**
 * How well an entry answers a query, lower first; null when it does not. Every word of the query
 * must be in the label or start a word of the keywords. A single letter only starts words of the
 * label: anywhere else it would match nearly everything.
 */
export function matchRank(
  query: string,
  label: string,
  keywords: readonly string[] = [],
): number | null {
  const needle = normalizeForSearch(query);
  if (needle === '') return null;
  const title = normalizeForSearch(label);
  if (needle.length === 1) return startsAWord(title, needle) ? 0 : null;

  if (title.startsWith(needle)) return 0;
  if (title.includes(needle)) return startsAWord(title, needle) ? 1 : 2;
  const synonyms = keywords.map(normalizeForSearch);
  const found = needle
    .split(' ')
    .every(
      (word) => title.includes(word) || synonyms.some((synonym) => startsAWord(synonym, word)),
    );
  return found ? 3 : null;
}

/** The items that answer the query, best first; equal ones keep their order. */
export function rankMatches<T>(items: readonly T[], rankOf: (item: T) => number | null): T[] {
  return items
    .flatMap((item) => {
      const rank = rankOf(item);
      return rank === null ? [] : [{ item, rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}
