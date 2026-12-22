import { describe, expect, it } from 'vitest';

import { normalizeForSearch } from '../arabic';
import { findMatches, foldWithMap } from '../arabic-match';

/** The pieces of the original text that would be highlighted. */
const marked = (text: string, query: string) =>
  findMatches(text, query).map(({ start, end }) => text.slice(start, end));

describe('foldWithMap', () => {
  it.each([
    'أحمد',
    'فاطمة الزهراء',
    'مُحَمَّد بن عبدالله',
    'محـــمد',
    '  نادي   الحاسبات  ',
    'ﻻعب الفريق',
    'ا\u0654حمد', // hamza typed as a separate mark
    'نادي ٢٠٢٦ و۱۲',
    'Sara AL-Qahtani',
    'تصدير Excel',
    'لجنة 🎯 الأهداف',
    'ﷺ',
    '',
    '   ',
  ])('folds «%s» exactly as search does', (text) => {
    const { folded, origins } = foldWithMap(text);
    expect(folded).toBe(normalizeForSearch(text));
    expect(origins).toHaveLength(folded.length);
  });
});

describe('findMatches — the letters to highlight in the original text', () => {
  it('marks the original letter whatever way it was typed', () => {
    expect(marked('أحمد إبراهيم', 'احمد')).toEqual(['أحمد']);
    expect(marked('أحمد إبراهيم', 'ابرا')).toEqual(['إبرا']);
    expect(marked('فاطمة علي', 'فاطمه')).toEqual(['فاطمة']);
    expect(marked('مصطفى', 'في')).toEqual(['فى']);
  });

  it('keeps diacritics and tatweel with the letters they belong to', () => {
    expect(marked('مُحَمَّد علي', 'محمد')).toEqual(['مُحَمَّد']);
    expect(marked('مُحَمَّد علي', 'علي')).toEqual(['علي']);
    expect(marked('محـــمد علي', 'محمد')).toEqual(['محـــمد']);
  });

  it('stays on the right letters after a character that folds to two', () => {
    expect(marked('ﻻعب الفريق', 'فريق')).toEqual(['فريق']);
    expect(marked('ﻻعب الفريق', 'لاعب')).toEqual(['ﻻعب']);
  });

  it('ignores extra spaces, in the text and in the query', () => {
    expect(marked('نادي   الحاسبات', ' نادي الحا ')).toEqual(['نادي   الحا']);
  });

  it('marks every occurrence, and Latin text in any case', () => {
    expect(marked('محمد أحمد محمد', 'محمد')).toEqual(['محمد', 'محمد']);
    expect(marked('تصدير Excel', 'excel')).toEqual(['Excel']);
  });

  it('marks each word when they are not next to each other', () => {
    expect(marked('عبدالرحمن فيصل القرشي', 'عبدالرحمن القرشي')).toEqual(['عبدالرحمن', 'القرشي']);
  });

  it('merges words that overlap', () => {
    expect(marked('محمد', 'مح محم')).toEqual(['محم']);
  });

  it('marks nothing without a match or a query', () => {
    expect(marked('أحمد', 'سارة')).toEqual([]);
    expect(marked('أحمد', '   ')).toEqual([]);
  });
});
