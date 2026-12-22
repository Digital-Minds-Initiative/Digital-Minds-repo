import { describe, expect, it } from 'vitest';

import { matchRank, rankMatches } from '../match';

describe('matchRank', () => {
  it('finds a label however it is typed', () => {
    expect(matchRank('الاعضاء', 'الأعضاء')).toBe(0);
    expect(matchRank('اعضاء', 'الأعضاء')).toBe(1);
    expect(matchRank('اضافه عضو', 'إضافة عضو')).toBe(0);
    expect(matchRank('EXCEL', 'تصدير Excel')).toBe(1);
  });

  it('finds a page by a synonym, with or without «ال»', () => {
    expect(matchRank('احصائيات', 'نظرة على النادي', ['الإحصائيات'])).toBe(3);
    expect(matchRank('بطاقتي', 'الملف الشخصي', ['حسابي', ' بطاقتي'])).toBe(3);
    // The middle of a synonym is not a match.
    expect(matchRank('صائيات', 'نظرة على النادي', ['الإحصائيات'])).toBeNull();
  });

  it('needs every word of the query', () => {
    expect(matchRank('رصد نقاط', 'رصد جماعي', ['نقاط اللجنة'])).toBe(3);
    expect(matchRank('رصد أندية', 'رصد جماعي', ['نقاط اللجنة'])).toBeNull();
  });

  it('matches one letter only where a word of the label starts', () => {
    expect(matchRank('ن', 'النقاط')).toBe(0);
    expect(matchRank('ط', 'النقاط')).toBeNull();
    expect(matchRank('ك', 'النقاط', ['كود'])).toBeNull();
  });

  it('finds nothing for an empty query', () => {
    expect(matchRank('  ', 'النقاط')).toBeNull();
  });

  it('lists the closest first and keeps the order of equals', () => {
    const labels = ['نظرة على النادي', 'أنواع', 'النادي الأول', 'نادي ب'];
    expect(rankMatches(labels, (label) => matchRank('نادي', label))).toEqual([
      'نادي ب',
      'نظرة على النادي',
      'النادي الأول',
    ]);
  });
});
