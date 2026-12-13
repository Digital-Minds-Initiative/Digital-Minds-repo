import 'server-only';

import { ownMembershipsScope, type Actor } from '@/server/authz';
import { getOwnPointActivity, getOwnPointFacts } from '@/server/modules/points';
import { HOME_RECENT_LIMIT, type HomeClub } from '@/shared/contracts/wallet';
import { addDays, todayInAppTimeZone } from '@/shared/lib/dates';
import {
  HOME_ACTIVITY_DAYS,
  levelForPoints,
  nextGoal,
  streakOf,
} from '@/shared/lib/member-progress';

import { findCardRows } from './repository';

/**
 * The member home: for each of the caller's own club memberships, the level, streak, next goal and
 * latest activity, all worked out from their own points (docs/adr/0036-phone-access-and-member-home.md). Like the
 * cards, it reads through the caller's own memberships and transactions only, so a plain member,
 * a lead and a full admin all get exactly their own.
 */
export async function getMyHome(actor: Actor, now = new Date()): Promise<{ clubs: HomeClub[] }> {
  const since = addDays(todayInAppTimeZone(now), -HOME_ACTIVITY_DAYS);
  const [rows, facts, activity] = await Promise.all([
    findCardRows(ownMembershipsScope(actor)),
    getOwnPointFacts(actor),
    getOwnPointActivity(actor, since),
  ]);

  return {
    clubs: rows.map((row) => {
      const fact = facts.get(row.id) ?? { balance: 0, transactions: 0 };
      const recent = activity.get(row.id) ?? [];
      const streak = streakOf(
        recent.filter((entry) => entry.amount > 0).map((entry) => entry.workDate),
        now,
      );
      return {
        membershipId: row.id,
        club: row.club,
        points: fact.balance,
        level: levelForPoints(fact.balance),
        streakWeeks: streak.weeks,
        activeThisWeek: streak.activeThisWeek,
        goal: nextGoal(fact.balance, fact.transactions),
        recent: recent.slice(0, HOME_RECENT_LIMIT),
      };
    }),
  };
}
