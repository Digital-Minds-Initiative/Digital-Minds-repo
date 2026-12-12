// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import { clearOfflineCards, saveOfflineCards, toOfflineCards } from '@/client/lib/offline-card';
import type { MemberCard } from '@/shared/contracts/wallet';

const card = {
  membershipId: '0190a000-0000-7000-8000-000000000001',
  club: { id: '0190a000-0000-7000-8000-000000000002', name: 'نادي الحاسبات', slug: 'computing' },
  fullName: 'لمى الحربي',
  role: 'عضو فعال',
  memberCode: 'DM-ABCD1234',
  qr: 'https://example.test/c/token',
  points: 520,
} as unknown as MemberCard;

describe('the offline card snapshot', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps only what the card prints, with the QR drawn as SVG', () => {
    const [saved] = toOfflineCards([card], new Date('2026-12-11T10:00:00Z'));
    expect(saved).toMatchObject({
      fullName: 'لمى الحربي',
      club: 'نادي الحاسبات',
      role: 'عضو فعال',
      points: 520,
      memberCode: 'DM-ABCD1234',
      savedAt: '2026-12-11T10:00:00.000Z',
    });
    expect(saved?.qrSvg.startsWith('<svg')).toBe(true);
    // Nothing that identifies the person beyond the card: no id, email or phone.
    expect(Object.keys(saved ?? {}).sort()).toEqual(
      ['club', 'fullName', 'memberCode', 'points', 'qrSvg', 'role', 'savedAt'].sort(),
    );
  });

  it('saves for the static offline page and wipes at sign-out', () => {
    saveOfflineCards([card]);
    const raw = window.localStorage.getItem('dm-offline-card');
    expect(JSON.parse(raw ?? '[]')).toHaveLength(1);
    clearOfflineCards();
    expect(window.localStorage.getItem('dm-offline-card')).toBeNull();
  });
});
