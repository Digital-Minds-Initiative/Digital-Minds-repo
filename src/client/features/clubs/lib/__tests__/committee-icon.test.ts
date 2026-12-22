import {
  CalendarDays,
  Code,
  Handshake,
  Megaphone,
  Palette,
  PenLine,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { committeeIcon } from '../committee-icon';

describe('committeeIcon', () => {
  it.each<[string, LucideIcon]>([
    ['لجنة البرمجة', Code],
    ['لجنة التطوير', Code],
    ['Web Development', Code],
    ['لجنة التصميم', Palette],
    ['لجنة الإعلام', Megaphone],
    ['لجنة الاعلام', Megaphone],
    ['لجنة الفعاليات', CalendarDays],
    ['لجنة المحتوى', PenLine],
    ['لجنة العلاقات العامة', Handshake],
  ])('%s gets the icon of what it does', (name, icon) => {
    expect(committeeIcon(name)).toBe(icon);
  });

  it('reads «تطوير» as programming only when the name is about nothing else', () => {
    expect(committeeIcon('لجنة تطوير المحتوى')).toBe(PenLine);
  });

  it.each(['test', 'لجنة المالية', ''])('gives «%s» the neutral icon', (name) => {
    expect(committeeIcon(name)).toBe(Users);
  });
});
