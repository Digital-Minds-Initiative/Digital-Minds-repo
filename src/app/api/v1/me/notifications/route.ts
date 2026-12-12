import { defineRoute } from '@/server/http';
import { listMyNotifications } from '@/server/modules/notifications';
import { listNotificationsEndpoint } from '@/shared/contracts/notifications';

export const GET = defineRoute(listNotificationsEndpoint, ({ actor, query }) =>
  listMyNotifications(actor, query.limit),
);
