import { beforeAll, describe, expect, it } from 'vitest';

import type { Actor } from '@/server/authz';
import { db } from '@/server/db/client';
import { awardSticker } from '@/server/modules/cards';
import { deletePerson } from '@/server/modules/deletions';
import { listMyNotifications, markMyNotificationsRead } from '@/server/modules/notifications';
import {
  addCommitteePointsBatch,
  cancelPointTransaction,
  createPointTransaction,
} from '@/server/modules/points';
import {
  createPointTransactionBodySchema,
  committeePointsBulkBodySchema,
} from '@/shared/contracts/points';
import { actorFor, buildScenario, today, type Scenario } from '@tests/factories/scenario';

/*
 * Notifications (ADR 0037): a member hears about what happens to their points and stickers, only
 * ever their own, and a person who is deleted takes theirs with them.
 */
describe('notifications', () => {
  let s: Scenario;
  let admin: Actor;
  let leadA1: Actor;
  let memberA1: Actor;
  let memberA2: Actor;

  const entry = (amount: number, reason = 'تسليم مهمة') =>
    createPointTransactionBodySchema.parse({ amount, reason, workDate: today() });

  beforeAll(async () => {
    s = await buildScenario();
    [admin, leadA1, memberA1, memberA2] = await Promise.all([
      actorFor(s.users.admin.id),
      actorFor(s.users.leadA1.id),
      actorFor(s.users.memberA1.id),
      actorFor(s.users.memberA2.id),
    ]);
  });

  it('tells a member about points added, deducted and cancelled — once each', async () => {
    const added = await createPointTransaction(
      leadA1,
      s.memberships.memberA1,
      s.committees.a1.id,
      entry(25, 'ورشة'),
    );
    await createPointTransaction(
      leadA1,
      s.memberships.memberA1,
      s.committees.a1.id,
      entry(-5, 'تأخر'),
    );
    await cancelPointTransaction(leadA1, added.id, { reason: 'خطأ في الإدخال' });
    // A second cancel is a no-op and says nothing more.
    await cancelPointTransaction(leadA1, added.id, { reason: 'خطأ في الإدخال' });

    const { items, unreadCount } = await listMyNotifications(memberA1);
    expect(unreadCount).toBe(items.length);
    expect(items.map((item) => item.kind)).toEqual(
      expect.arrayContaining(['POINTS_ADDED', 'POINTS_DEDUCTED', 'POINTS_CANCELLED']),
    );
    expect(items.filter((item) => item.kind === 'POINTS_CANCELLED')).toHaveLength(1);
    const addedNote = items.find((item) => item.kind === 'POINTS_ADDED');
    expect(addedNote?.params).toMatchObject({ amount: 25, reason: 'ورشة' });
    expect(typeof addedNote?.params.club).toBe('string');
  });

  it('tells each member of a bulk batch, and a sticker award', async () => {
    const before = (await listMyNotifications(memberA1)).items.length;
    await addCommitteePointsBatch(
      leadA1,
      s.committees.a1.id,
      committeePointsBulkBodySchema.parse({
        batchId: '0199c0e5-0000-7000-8000-0000000000a1',
        memberIds: [s.memberships.memberA1],
        amount: 10,
        reason: 'حضور',
        workDate: today(),
      }),
    );
    await awardSticker(admin, s.memberships.memberA1, 'star', 'مشاركة رائعة');
    const { items } = await listMyNotifications(memberA1);
    expect(items.length).toBe(before + 2);
    expect(items.map((item) => item.kind)).toEqual(
      expect.arrayContaining(['POINTS_ADDED', 'STICKER_AWARDED']),
    );
  });

  it('shows a person only their own, and marking read touches only their own', async () => {
    const mine = await listMyNotifications(memberA1);
    const theirs = await listMyNotifications(memberA2);
    expect(new Set(mine.items.map((i) => i.id)).size).toBe(mine.items.length);
    expect(mine.items.some((i) => theirs.items.some((t) => t.id === i.id))).toBe(false);
    // The lead's own feed carries nothing of what they gave to others.
    const leads = await listMyNotifications(leadA1);
    expect(leads.items.some((i) => mine.items.some((m) => m.id === i.id))).toBe(false);

    // Somebody else's ids do nothing.
    const result = await markMyNotificationsRead(memberA2, { ids: mine.items.map((i) => i.id) });
    expect(result.unreadCount).toBe(theirs.unreadCount);
    expect((await listMyNotifications(memberA1)).unreadCount).toBe(mine.unreadCount);

    // Their own ids, then all.
    const one = await markMyNotificationsRead(memberA1, {
      ids: mine.items.slice(0, 1).map((item) => item.id),
    });
    expect(one.unreadCount).toBe(mine.unreadCount - 1);
    const all = await markMyNotificationsRead(memberA1, {});
    expect(all.unreadCount).toBe(0);
  });

  it('is removed with the person', async () => {
    const userId = s.users.memberA1.id;
    expect(await db.notification.count({ where: { userId } })).toBeGreaterThan(0);
    await deletePerson(admin, s.memberships.memberA1, { uniEmail: s.users.memberA1.uniEmail });
    expect(await db.notification.count({ where: { userId } })).toBe(0);
  });
});
