import { defineRoute } from '@/server/http';
import { archiveClubQuest } from '@/server/modules/quests';
import { updateQuestEndpoint } from '@/shared/contracts/quests';

export const PATCH = defineRoute(updateQuestEndpoint, ({ actor, params, body }) =>
  archiveClubQuest(actor, params.questId, body.archived),
);
