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

import { normalizeForSearch } from '@/shared/lib/arabic';

/**
 * Word stems, spelled the way `normalizeForSearch` leaves them (no hamza on the alef, ى as ي).
 * The first match wins, so programming comes last: «تطوير» also appears in names that are about
 * something else, such as «تطوير المحتوى».
 */
const ICONS: ReadonlyArray<{ icon: LucideIcon; stems: readonly string[] }> = [
  { icon: Handshake, stems: ['علاقات', 'public relations'] },
  { icon: Megaphone, stems: ['اعلام', 'media'] },
  { icon: Palette, stems: ['تصميم', 'مصمم', 'design'] },
  { icon: CalendarDays, stems: ['فعاليات', 'فعاليه', 'event'] },
  { icon: PenLine, stems: ['محتوي', 'content'] },
  { icon: Code, stems: ['برمج', 'تطوير', 'مطور', 'program', 'develop'] },
];

/** Decorative: committees have no icon of their own, so one is read from the committee's name. */
export function committeeIcon(name: string): LucideIcon {
  const text = normalizeForSearch(name);
  return ICONS.find(({ stems }) => stems.some((stem) => text.includes(stem)))?.icon ?? Users;
}
