import { normalizeForSearch } from './arabic';

/** A piece of the original text, as `text.slice(start, end)`. */
export interface TextRange {
  start: number;
  end: number;
}

/** A character with the marks written on it: «مُ» is one letter to a reader. */
const LETTERS = /\P{M}\p{M}*|\p{M}+/gu;

/**
 * The text as search sees it (the same result as `normalizeForSearch`), with where each of its
 * characters came from. Folding changes lengths — diacritics disappear, «ﻻ» becomes two letters —
 * so a position in the folded text says nothing about the original without this map.
 */
export function foldWithMap(text: string): { folded: string; origins: readonly TextRange[] } {
  let folded = '';
  const origins: TextRange[] = [];
  for (const match of text.matchAll(LETTERS)) {
    const letter = match[0];
    const blank = /\s/.test(letter.normalize('NFKC'));
    const piece = normalizeForSearch(letter) || (blank ? ' ' : '');
    // Runs of spaces count once, and leading ones not at all.
    if (piece === ' ' && (folded === '' || folded.endsWith(' '))) continue;
    folded += piece;
    const origin = { start: match.index, end: match.index + letter.length };
    for (let index = 0; index < piece.length; index++) origins.push(origin);
  }
  const trimmed = folded.trimEnd();
  return { folded: trimmed, origins: origins.slice(0, trimmed.length) };
}

function occurrences(folded: string, origins: readonly TextRange[], needle: string): TextRange[] {
  const ranges: TextRange[] = [];
  let from = folded.indexOf(needle);
  while (from !== -1) {
    const first = origins[from];
    const last = origins[from + needle.length - 1];
    if (first && last) ranges.push({ start: first.start, end: last.end });
    from = folded.indexOf(needle, from + needle.length);
  }
  return ranges;
}

/**
 * Where a search query appears in the original text, in order and without overlaps: the whole
 * query when the text has it, otherwise each of its words. Matches exactly as search does, so
 * «احمد» marks «أحمد» and «محمد» marks «مُحَمَّد» with its diacritics.
 */
export function findMatches(text: string, query: string): TextRange[] {
  const needle = normalizeForSearch(query);
  if (needle === '') return [];
  const { folded, origins } = foldWithMap(text);
  const whole = occurrences(folded, origins, needle);
  const found =
    whole.length > 0
      ? whole
      : needle.split(' ').flatMap((word) => occurrences(folded, origins, word));

  const merged: TextRange[] = [];
  for (const range of found.sort((a, b) => a.start - b.start)) {
    const previous = merged.at(-1);
    if (previous && range.start < previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}
