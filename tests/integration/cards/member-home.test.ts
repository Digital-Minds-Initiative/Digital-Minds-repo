import { beforeAll, describe, expect, it } from 'vitest';

import { type Actor } from '@/server/authz';
import { createPointTransaction } from '@/server/modules/points';
import { getMyHome } from '@/server/modules/wallet';
import { createPointTransactionBodySchema } from '@/shared/contracts/points';
import { addDays, todayInAppTimeZone } from '@/shared/lib/dates';
import { actorFor, buildScenario, type Scenario } from '@tests/factories/scenario';

/*
 * The member home (docs/adr/0036-phone-access-and-member-home.md): each person gets their own level, streak, goal
 * and latest points — worked out from their own ledger only, never from anyone else's.
 */
describe('the member home', () => {
  let s: Scenario;
  let leadA1: Actor;
  let memberA1: Actor;
  let memberA2: Actor;
  let plain: Actor;

  const entry = (amount: number, workDate: string, reason = 'تسليم مهمة') =>
    createPointTransactionBodySchema.parse({ amount, reason, workDate });
  const today = todayInAppTimeZone();
  // The shared scenario already gives some people points; what matters is what this file adds.
  let baselineA1 = 0;
  let baselineA2 = 0;

  beforeAll(async () => {
    s = await buildScenario();
    [leadA1, memberA1, memberA2, plain] = await Promise.all([
      actorFor(s.users.leadA1.id),
      actorFor(s.users.memberA1.id),
      actorFor(s.users.memberA2.id),
      actorFor(s.users.plain.id),
    ]);
    baselineA1 = (await getMyHome(memberA1)).clubs[0]?.points ?? 0;
    baselineA2 = (await getMyHome(memberA2)).clubs[0]?.points ?? 0;
    await createPointTransaction(
      leadA1,
      s.memberships.memberA1,
      s.committees.a1.id,
      entry(60, today, 'ورشة اليوم'),
    );
    await createPointTransaction(
      leadA1,
      s.memberships.memberA1,
      s.committees.a1.id,
      entry(45, addDays(today, -8), 'مشروع الأسبوع الماضي'),
    );
  });

  it('shows a member their own level, streak, goal and latest points', async () => {
    const { clubs } = await getMyHome(memberA1);
    expect(clubs).toHaveLength(1);
    const club = clubs[0];
    const points = baselineA1 + 105;
    expect(club).toMatchObject({
      membershipId: s.memberships.memberA1,
      points,
      level: { number: Math.floor(points / 100) + 1, into: points % 100, size: 100 },
      activeThisWeek: true,
    });
    // 60 points are this week's; the 45 eight days ago are in an earlier week.
    expect(club?.streakWeeks).toBeGreaterThanOrEqual(1);
    expect(club?.goal?.kind).toBe(points >= 300 ? 'thousand' : 'stamp');
    expect(club?.recent.map((entry) => entry.reason)).toEqual(
      expect.arrayContaining(['ورشة اليوم', 'مشروع الأسبوع الماضي']),
    );
  });

  it('starts a member with no points on their first goal, with no streak and no activity', async () => {
    const { clubs } = await getMyHome(plain);
    expect(clubs).toHaveLength(1);
    expect(clubs[0]).toMatchObject({
      points: 0,
      level: { number: 1, into: 0, size: 100 },
      streakWeeks: 0,
      activeThisWeek: false,
      goal: { kind: 'first', current: 0, target: 1 },
      recent: [],
    });
  });

  it("never carries somebody else's points: a person beside them sees none of it", async () => {
    const { clubs } = await getMyHome(memberA2);
    expect(clubs[0]?.points).toBe(baselineA2);
    expect(clubs[0]?.recent.map((entry) => entry.reason)).not.toContain('ورشة اليوم');
  });

  it('shows a lead their own home, not the points of the committee they run', async () => {
    const { clubs } = await getMyHome(leadA1);
    // They gave 105 points to someone else; none of it is theirs.
    expect(clubs.flatMap((club) => club.recent.map((entry) => entry.reason))).not.toContain(
      'ورشة اليوم',
    );
  });
});
