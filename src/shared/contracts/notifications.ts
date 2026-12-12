import { z } from 'zod';

import { defineEndpoint, idSchema, isoDateTimeSchema } from '@/shared/contracts/core';

/**
 * The person's own notifications (docs/adr/0036-notifications.md). A notification is a kind plus
 * the few facts its sentence needs; the words are the client's, so they can be translated.
 */
export const NOTIFICATION_KINDS = [
  'POINTS_ADDED',
  'POINTS_DEDUCTED',
  'POINTS_CANCELLED',
  'STICKER_AWARDED',
  'QUEST_COMPLETED',
] as const;
export const notificationKindSchema = z.enum(NOTIFICATION_KINDS);
export type NotificationKind = z.infer<typeof notificationKindSchema>;

/** Text and numbers only: the club's name, an amount, a reason, a sticker. Never a contact detail. */
export const notificationParamsSchema = z.record(z.string(), z.union([z.string(), z.number()]));

export const notificationSchema = z.object({
  id: idSchema,
  kind: notificationKindSchema,
  params: notificationParamsSchema,
  createdAt: isoDateTimeSchema,
  /** Null while the person has not seen it. */
  readAt: isoDateTimeSchema.nullable(),
});
export type Notification = z.infer<typeof notificationSchema>;

export const NOTIFICATIONS_PAGE = { default: 30, max: 100 } as const;

/** The latest notifications, newest first, and how many are still unread in all. */
export const listNotificationsEndpoint = defineEndpoint({
  method: 'GET',
  path: '/api/v1/me/notifications',
  access: 'actor',
  query: z.object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(NOTIFICATIONS_PAGE.max)
      .default(NOTIFICATIONS_PAGE.default),
  }),
  response: z.object({ items: z.array(notificationSchema), unreadCount: z.number().int().min(0) }),
});

/**
 * Marks some of the caller's notifications read, or all of them when no ids are sent. An id that is
 * not the caller's is ignored like one that does not exist: nothing about it changes.
 */
export const markNotificationsReadEndpoint = defineEndpoint({
  method: 'POST',
  path: '/api/v1/me/notifications/read',
  access: 'actor',
  body: z.strictObject({ ids: z.array(idSchema).min(1).max(100).optional() }),
  response: z.object({ unreadCount: z.number().int().min(0) }),
});
export type MarkNotificationsReadBody = z.infer<typeof markNotificationsReadEndpoint.body>;
