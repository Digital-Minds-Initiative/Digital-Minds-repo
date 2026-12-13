import 'server-only';

import type { NotificationScope } from '@/server/authz';
import { db, type TransactionClient } from '@/server/db/client';
import type { Prisma } from '@/server/db/generated/client';
import type { NotificationKind } from '@/shared/contracts/notifications';

const select = { id: true, kind: true, params: true, createdAt: true, readAt: true } as const;

export type NotificationRow = Prisma.NotificationGetPayload<{ select: typeof select }>;

/** The caller's latest notifications, newest first. */
export async function findNotifications(
  scope: NotificationScope,
  limit: number,
): Promise<NotificationRow[]> {
  return db.notification.findMany({
    where: scope,
    select,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
  });
}

export async function countUnread(scope: NotificationScope): Promise<number> {
  return db.notification.count({ where: { AND: [scope, { readAt: null }] } });
}

/** Marks the scope's unread notifications read — all of them, or only the ids that are in scope. */
export async function markRead(
  scope: NotificationScope,
  ids: readonly string[] | undefined,
  now: Date,
): Promise<number> {
  const { count } = await db.notification.updateMany({
    where: {
      AND: [scope, { readAt: null }, ...(ids === undefined ? [] : [{ id: { in: [...ids] } }])],
    },
    data: { readAt: now },
  });
  return count;
}

export interface NewNotification {
  userId: string;
  kind: NotificationKind;
  params: Record<string, string | number>;
}

/** Notifications are only ever created here, one row per person, never for a deleted account. */
export async function insertNotifications(rows: readonly NewNotification[]): Promise<number> {
  if (rows.length === 0) return 0;
  const { count } = await db.notification.createMany({
    data: rows.map((row) => ({ userId: row.userId, kind: row.kind, params: row.params })),
  });
  return count;
}

/** The people behind some memberships, with the club's name: who to tell and what to call the club. */
export async function findRecipients(membershipIds: readonly string[]) {
  return db.membership.findMany({
    where: { id: { in: [...membershipIds] }, removedAt: null, user: { deletedAt: null } },
    select: { id: true, userId: true, club: { select: { name: true } } },
  });
}

/** A person's notifications go with the person (docs/adr/0026-person-deletion.md). */
export async function deleteNotificationsOfUser(
  tx: TransactionClient,
  userId: string,
): Promise<number> {
  const { count } = await tx.notification.deleteMany({ where: { userId } });
  return count;
}
