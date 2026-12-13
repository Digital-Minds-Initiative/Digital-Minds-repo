import { renderSVG } from 'uqr';

import type { MemberCard } from '@/shared/contracts/wallet';

/**
 * The member's cards, saved on their own phone so `public/offline.html` can show them when there is
 * no connection (docs/adr/0036-phone-access-and-member-home.md). Only what the card itself prints: name, club, role,
 * points, the member code and the QR. Never an email, phone or id. It is wiped at sign-out.
 */
const KEY = 'dm-offline-card';

export interface OfflineCard {
  fullName: string;
  club: string;
  role: string;
  points: number;
  memberCode: string;
  /** The QR, drawn once here so the static page needs no library. */
  qrSvg: string;
  savedAt: string;
}

export function toOfflineCards(cards: readonly MemberCard[], now: Date): OfflineCard[] {
  return cards.map((card) => ({
    fullName: card.fullName,
    club: card.club.name,
    role: card.role,
    points: card.points,
    memberCode: card.memberCode,
    qrSvg: renderSVG(card.qr, {
      ecc: 'M',
      border: 1,
      whiteColor: '#ffffff',
      blackColor: '#000000',
    }),
    savedAt: now.toISOString(),
  }));
}

export function saveOfflineCards(cards: readonly MemberCard[], now = new Date()): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(toOfflineCards(cards, now)));
  } catch {
    // Private mode or a full disk: the card just will not be there offline.
  }
}

export function clearOfflineCards(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
