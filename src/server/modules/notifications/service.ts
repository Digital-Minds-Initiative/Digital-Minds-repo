import 'server-only';

import { ownNotificationsScope, type Actor } from '@/server/authz';
import { logger } from '@/server/logger';
import {
  NOTIFICATIONS_PAGE,
  type MarkNotificationsReadBody,
  type Notification,
  type NotificationKind,
} from '@/shared/contracts/notifications';

import {
  countUnread,
  findNotifications,
  findRecipients,
  insertNotifications,
  markRead,
  type NotificationRow,
} from './repository';

/*
 * In-app notifications (docs/adr/0037-notifications.md). A person reads and marks only their own,
 * through `ownNotificationsScope`, whatever roles they hold. Other modules write them with
 * `notifyMemberships`, after their own work is done: a notification tells people what happened, it
 * is never the reason something fails.
 */

function toNotification(row: NotificationRow): Notification {
  const params: Record<string, string | number> = {};
  if (typeof row.params === 'object' && row.params !== null && !Array.isArray(row.params)) {
    for (const [key, value] of Object.entries(row.params)) {
      if (typeof value === 'string' || typeof value === 'number') params[key] = value;
    }
  }
  return {
    id: row.id,
    kind: row.kind,
    params,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt === null ? null : row.readAt.toISOString(),
  };
}

export async function listMyNotifications(
  actor: Actor,
  limit: number = NOTIFICATIONS_PAGE.default,
): Promise<{ items: Notification[]; unreadCount: number }> {
  const scope = ownNotificationsScope(actor);
  const [rows, unreadCount] = await Promise.all([
    findNotifications(scope, limit),
    countUnread(scope),
  ]);
  return { items: rows.map(toNotification), unreadCount };
}

export async function markMyNotificationsRead(
  actor: Actor,
  body: MarkNotificationsReadBody,
  now = new Date(),
): Promise<{ unreadCount: number }> {
  const scope = ownNotificationsScope(actor);
  await markRead(scope, body.ids, now);
  return { unreadCount: await countUnread(scope) };
}

export interface MembershipNotice {
  membershipId: string;
  kind: NotificationKind;
  params: Record<string, string | number>;
}

/**
 * Tells the people behind some memberships something happened, naming their club. A removed
 * membership or a deleted account hears nothing. Best effort: a failure is logged without any
 * personal data and never reaches the caller, whose own write has already succeeded.
 */
export async function notifyMemberships(notices: readonly MembershipNotice[]): Promise<void> {
  if (notices.length === 0) return;
  try {
    const recipients = await findRecipients(notices.map((notice) => notice.membershipId));
    const byMembership = new Map(recipients.map((recipient) => [recipient.id, recipient]));
    await insertNotifications(
      notices.flatMap((notice) => {
        const recipient = byMembership.get(notice.membershipId);
        return recipient
          ? [
              {
                userId: recipient.userId,
                kind: notice.kind,
                params: { club: recipient.club.name, ...notice.params },
              },
            ]
          : [];
      }),
    );
  } catch (error) {
    logger.error('A notification could not be saved.', { error, count: notices.length });
  }
}
