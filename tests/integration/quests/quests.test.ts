import { beforeAll, describe, expect, it } from 'vitest';

import type { Actor } from '@/server/authz';
import { db } from '@/server/db/client';
import { deletePerson } from '@/server/modules/deletions';
import { listMyNotifications } from '@/server/modules/notifications';
import { createPointTransaction } from '@/server/modules/points';
import {
  archiveClubQuest,
  createClubQuest,
  getMyQuests,
  listClubQuests,
} from '@/server/modules/quests';
import { createPointTransactionBodySchema } from '@/shared/contracts/points';
import { createQuestBodySchema } from '@/shared/contracts/quests';
import { addDays, todayInAppTimeZone } from '@/shared/lib/dates';
import { actorFor, buildScenario, today, type Scenario } from '@tests/factories/scenario';
import { expectConflict, expectForbidden, expectNotFound } from '@tests/utils/assertions';

/*
 * Quests (ADR 0038): officers set them for their club, members reach them through the points
 * ledger, and reaching one is recorded once, gives its sticker and tells the member.
 */
describe('quests', () => {
  let s: Scenario;
  let admin: Actor;
  let officerA: Actor;
  let officerB: Actor;
  let leadA1: Actor;
  let memberA1: Actor;
  let memberA2: Actor;

  const points = (amount: number, reason = 'مهمة') =>
    createPointTransactionBodySchema.parse({ amount, reason, workDate: today() });
  const quest = (input: Record<string, unknown> = {}) =>
    createQuestBodySchema.parse({
      title: 'خمسون نقطة هذا الشهر',
      metric: 'POINTS_EARNED',
      target: 50,
      startsOn: addDays(todayInAppTimeZone(), -3),
      endsOn: addDays(todayInAppTimeZone(), 20),
      rewardKey: 'kind',
      ...input,
    });

  beforeAll(async () => {
    s = await buildScenario();
    [admin, officerA, officerB, leadA1, memberA1, memberA2] = await Promise.all([
      actorFor(s.users.admin.id),
      actorFor(s.users.officerA.id),
      actorFor(s.users.officerB.id),
      actorFor(s.users.leadA1.id),
      actorFor(s.users.memberA1.id),
      actorFor(s.users.memberA2.id),
    ]);
  });

  describe('who may set them', () => {
    it('officers and full admins, for their club only', async () => {
      const made = await createClubQuest(officerA, s.clubA.id, quest({ title: 'هدف الأول' }));
      expect(made).toMatchObject({ clubId: s.clubA.id, completedCount: 0, archived: false });
      await expect(
        createClubQuest(admin, s.clubA.id, quest({ title: 'هدف المدير' })),
      ).resolves.toBeTruthy();
      // A club the officer cannot see is not there; a lead sees the club but may not set quests.
      await expectNotFound(createClubQuest(officerB, s.clubA.id, quest()));
      await expectForbidden(
        createClubQuest(leadA1, s.clubA.id, quest()),
        'club_management_required',
      );
      // A plain member does not reach the club's management at all.
      await expectNotFound(createClubQuest(memberA1, s.clubA.id, quest()));
      expect(await db.quest.count({ where: { clubId: s.clubA.id } })).toBe(2);
    });

    it('refuses a sticker the club cannot give', async () => {
      await expect(
        createClubQuest(
          officerA,
          s.clubA.id,
          quest({ rewardKey: 'custom:0199c0e5-0000-7000-8000-000000000001' }),
        ),
      ).rejects.toMatchObject({ name: 'ValidationError' });
    });

    it('lists them to officers only, and archives and restores', async () => {
      const { quests } = await listClubQuests(officerA, s.clubA.id);
      expect(quests.length).toBeGreaterThanOrEqual(2);
      await expectForbidden(listClubQuests(leadA1, s.clubA.id), 'club_management_required');
      await expectNotFound(listClubQuests(officerB, s.clubA.id));

      const id = quests.map((q) => q.id)[0] ?? '';
      await expectNotFound(archiveClubQuest(officerB, id, true));
      await expectNotFound(archiveClubQuest(leadA1, id, true));
      expect((await archiveClubQuest(officerA, id, true)).archived).toBe(true);
      expect((await listClubQuests(officerA, s.clubA.id)).quests.some((q) => q.id === id)).toBe(
        false,
      );
      expect((await archiveClubQuest(officerA, id, false)).archived).toBe(false);
    });

    it('keeps at most thirty live ones', async () => {
      await db.quest.deleteMany({ where: { clubId: s.clubA.id } });
      for (let i = 0; i < 30; i += 1)
        await createClubQuest(officerA, s.clubA.id, quest({ title: `هدف ${i}` }));
      await expectConflict(createClubQuest(officerA, s.clubA.id, quest()), 'quest_limit_reached');
      await db.quest.deleteMany({ where: { clubId: s.clubA.id } });
    });
  });

  describe('reaching one', () => {
    let questId: string;

    beforeAll(async () => {
      questId = (
        await createClubQuest(officerA, s.clubA.id, quest({ title: 'مئة نقطة', target: 60 }))
      ).id;
    });

    it('shows progress, then records completion once, gives the sticker and tells the member', async () => {
      const before = (await getMyQuests(memberA1)).quests.find((q) => q.id === questId);
      expect(before).toMatchObject({ status: 'ACTIVE', target: 60 });

      await createPointTransaction(leadA1, s.memberships.memberA1, s.committees.a1.id, points(30));
      const half = (await getMyQuests(memberA1)).quests.find((q) => q.id === questId);
      expect(half?.progress).toBeGreaterThanOrEqual(30);
      expect(half?.status).toBe('ACTIVE');

      await createPointTransaction(leadA1, s.memberships.memberA1, s.committees.a1.id, points(40));
      const done = (await getMyQuests(memberA1)).quests.find((q) => q.id === questId);
      expect(done).toMatchObject({ status: 'COMPLETED', progress: 60 });
      expect(done?.completedAt).not.toBeNull();

      // More points do not record it again, and the sticker is held once.
      await createPointTransaction(leadA1, s.memberships.memberA1, s.committees.a1.id, points(40));
      expect(await db.questCompletion.count({ where: { questId } })).toBe(1);
      expect(
        await db.badgeAward.count({
          where: { membershipId: s.memberships.memberA1, badgeKey: 'kind' },
        }),
      ).toBe(1);
      const { items } = await listMyNotifications(memberA1);
      expect(items.filter((n) => n.kind === 'QUEST_COMPLETED')).toHaveLength(1);
      expect(items.find((n) => n.kind === 'QUEST_COMPLETED')?.params.quest).toBe('مئة نقطة');
      expect(
        (await listClubQuests(officerA, s.clubA.id)).quests.find((q) => q.id === questId)
          ?.completedCount,
      ).toBe(1);
    });

    it('is not carried to somebody who has not reached it, or to another club', async () => {
      const other = (await getMyQuests(memberA2)).quests.find((q) => q.id === questId);
      expect(other?.status).toBe('ACTIVE');
      expect(
        await db.questCompletion.count({ where: { membershipId: s.memberships.memberA2 } }),
      ).toBe(0);
      expect((await getMyQuests(officerB)).quests.some((q) => q.id === questId)).toBe(false);
    });

    it('is recorded when a member opens a quest set after their points', async () => {
      const late = await createClubQuest(
        officerA,
        s.clubA.id,
        quest({ title: 'هدف متأخر', target: 10, rewardKey: null }),
      );
      const seen = (await getMyQuests(memberA1)).quests.find((q) => q.id === late.id);
      expect(seen?.status).toBe('COMPLETED');
    });

    it('does not count points outside the window or quests not yet running', async () => {
      const future = await createClubQuest(
        officerA,
        s.clubA.id,
        quest({
          title: 'قادم',
          startsOn: addDays(todayInAppTimeZone(), 5),
          endsOn: addDays(todayInAppTimeZone(), 9),
          target: 1,
        }),
      );
      const seen = (await getMyQuests(memberA1)).quests.find((q) => q.id === future.id);
      expect(seen).toMatchObject({ status: 'UPCOMING', progress: 0 });
    });

    it('is removed with the person', async () => {
      expect(
        await db.questCompletion.count({ where: { membershipId: s.memberships.memberA1 } }),
      ).toBeGreaterThan(0);
      await deletePerson(admin, s.memberships.memberA1, { uniEmail: s.users.memberA1.uniEmail });
      expect(
        await db.questCompletion.count({ where: { membershipId: s.memberships.memberA1 } }),
      ).toBe(0);
    });
  });
});
