/**
 * What a member's progress is, worked out from their points, shared by the API, the browser mocks
 * and the home page so all three agree (docs/adr/0036-phone-access-and-member-home.md). Nothing here is stored: a
 * level, a streak and the next goal are always derived from the ledger, so they can never drift.
 */
import { addDays, todayInAppTimeZone } from './dates';
import { CARD_STAMPS_TOTAL, POINTS_PER_STAMP, stampsForPoints } from './member-card';
import { THOUSAND_POINTS } from './stickers';

/** One level for every this many active points. */
const POINTS_PER_LEVEL = 100;

/** How far back the home page looks for activity: twelve weeks. */
export const HOME_ACTIVITY_DAYS = 84;

export interface MemberLevel {
  /** 1 for anyone with fewer than 100 points. */
  number: number;
  /** Points already earned inside this level. */
  into: number;
  /** Points a level takes. */
  size: number;
}

export function levelForPoints(points: number): MemberLevel {
  const safe = Math.max(0, Math.trunc(points));
  return {
    number: Math.floor(safe / POINTS_PER_LEVEL) + 1,
    into: safe % POINTS_PER_LEVEL,
    size: POINTS_PER_LEVEL,
  };
}

/** The Sunday that starts the week (Saudi weeks run Sunday to Saturday) containing a calendar date. */
export function weekStartOf(isoDate: string): string {
  const weekday = new Date(`${isoDate}T00:00:00.000Z`).getUTCDay(); // 0 = Sunday
  return addDays(isoDate, -weekday);
}

export interface Streak {
  /** Consecutive weeks with at least one active transaction, ending this week or last week. */
  weeks: number;
  /** Whether this week already has one. */
  activeThisWeek: boolean;
}

/**
 * The attendance-style streak: weeks in a row with a transaction. The current week does not break
 * a streak while it is still going — someone who last earned last week keeps it until the week ends.
 */
export function streakOf(workDates: readonly string[], now: Date): Streak {
  const weeks = new Set(workDates.map(weekStartOf));
  const thisWeek = weekStartOf(todayInAppTimeZone(now));
  const activeThisWeek = weeks.has(thisWeek);
  let cursor = activeThisWeek ? thisWeek : addDays(thisWeek, -7);
  let count = 0;
  while (weeks.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -7);
  }
  return { weeks: count, activeThisWeek };
}

export type MemberGoal =
  | { kind: 'first'; current: 0; target: 1 }
  | { kind: 'stamp'; current: number; target: number }
  | { kind: 'thousand'; current: number; target: number };

/**
 * The next thing worth reaching: a first achievement, then each stamp on the card (one per 50
 * points), then the thousand-point sticker. `null` once there is nothing left to chase.
 */
export function nextGoal(points: number, transactions: number): MemberGoal | null {
  const safe = Math.max(0, points);
  if (transactions === 0) return { kind: 'first', current: 0, target: 1 };
  const stamps = stampsForPoints(safe);
  if (stamps < CARD_STAMPS_TOTAL) {
    return { kind: 'stamp', current: safe, target: (stamps + 1) * POINTS_PER_STAMP };
  }
  if (safe < THOUSAND_POINTS) return { kind: 'thousand', current: safe, target: THOUSAND_POINTS };
  return null;
}
