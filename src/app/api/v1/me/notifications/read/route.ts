import { defineRoute } from '@/server/http';
import { markMyNotificationsRead } from '@/server/modules/notifications';
import { markNotificationsReadEndpoint } from '@/shared/contracts/notifications';

export const POST = defineRoute(markNotificationsReadEndpoint, ({ actor, body }) =>
  markMyNotificationsRead(actor, body),
);
