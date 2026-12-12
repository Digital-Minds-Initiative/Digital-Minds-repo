import { authHandlers } from '@/client/features/auth/mocks';
import { clubsHandlers } from '@/client/features/clubs/mocks';
import { insightsHandlers } from '@/client/features/insights/mocks';
import { membersHandlers } from '@/client/features/members/mocks';
import { notificationsHandlers } from '@/client/features/notifications/mocks';
import { permissionsHandlers } from '@/client/features/permissions/mocks';
import { pointsHandlers } from '@/client/features/points/mocks';
import { questsHandlers } from '@/client/features/quests/mocks';
import { systemHandlers } from '@/client/features/system/mocks';
import { walletHandlers } from '@/client/features/wallet/mocks';

/** Every module's MSW handlers. Add a module's `mocks/index.ts` handlers here. */
export const handlers = [
  ...systemHandlers,
  ...authHandlers,
  ...membersHandlers,
  ...pointsHandlers,
  ...clubsHandlers,
  ...permissionsHandlers,
  ...walletHandlers,
  ...notificationsHandlers,
  ...questsHandlers,
  ...insightsHandlers,
];
