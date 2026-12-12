import { beforeAll, describe, expect, it } from 'vitest';

import type { Actor } from '@/server/authz';
import { getClubInsights } from '@/server/modules/insights';
import { createPointTransaction } from '@/server/modules/points';
import { INSIGHTS_WEEKS } from '@/shared/contracts/insights';
import { createPointTransactionBodySchema } from '@/shared/contracts/points';
import { todayInAppTimeZone } from '@/shared/lib/dates';
import { weekStartOf } from '@/shared/lib/member-progress';
import { actorFor, buildScenario, today, type Scenario } from '@tests/factories/scenario';
import { expectForbidden, expectNotFound } from '@tests/utils/assertions';

/*
 * Club insights (ADR 0038): officers and full admins read how their club is doing; nobody else
 * does, and nothing of another club leaks in.
 */
describe('club insights', () => {
  let s: Scenario;
  let admin: Actor;
  let officerA: Actor;
  let officerB: Actor;
  let leadA1: Actor;
  let memberA1: Actor;

  beforeAll(async () => {
    s = await buildScenario();
    [admin, officerA, officerB, leadA1, memberA1] = await Promise.all([
      actorFor(s.users.admin.id),
      actorFor(s.users.officerA.id),
      actorFor(s.users.officerB.id),
      actorFor(s.users.leadA1.id),
      actorFor(s.users.memberA1.id),
    ]);
    await createPointTransaction(
      leadA1,
      s.memberships.memberA1,
      s.committees.a1.id,
      createPointTransactionBodySchema.parse({ amount: 40, reason: 'ورشة', workDate: today() }),
    );
  });

  it('gives an officer eight weeks, ending this week, with this week counted', async () => {
    const insights = await getClubInsights(officerA, s.clubA.id);
    expect(insights.club.id).toBe(s.clubA.id);
    expect(insights.weeks).toHaveLength(INSIGHTS_WEEKS);
    const last = insights.weeks.at(-1);
    expect(last?.startsOn).toBe(weekStartOf(todayInAppTimeZone()));
    expect(last?.points).toBeGreaterThanOrEqual(40);
    expect(last?.activeMembers).toBeGreaterThanOrEqual(1);
  });

  it('counts a committee through its own points', async () => {
    const { committees } = await getClubInsights(admin, s.clubA.id);
    const a1 = committees.find((committee) => committee.id === s.committees.a1.id);
    expect(a1?.points).toBeGreaterThanOrEqual(40);
    expect(committees.every((committee) => committee.id !== s.committees.b1.id)).toBe(true);
  });

  it('lists active members who joined long ago and have not been given points lately', async () => {
    const { members, quietMembers } = await getClubInsights(officerA, s.clubA.id);
    expect(members.total).toBeGreaterThan(0);
    // The scenario was just built, so nobody has had time to go quiet.
    expect(members.quiet).toBe(quietMembers.length);
    expect(quietMembers.length).toBeLessThanOrEqual(20);
  });

  it('refuses everyone else: a lead (403), a member and another club (404)', async () => {
    await expectForbidden(getClubInsights(leadA1, s.clubA.id), 'club_management_required');
    await expectNotFound(getClubInsights(memberA1, s.clubA.id));
    await expectNotFound(getClubInsights(officerB, s.clubA.id));
  });
});
