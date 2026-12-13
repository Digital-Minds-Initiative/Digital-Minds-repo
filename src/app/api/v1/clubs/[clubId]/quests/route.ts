import { defineRoute } from '@/server/http';
import { createClubQuest, listClubQuests } from '@/server/modules/quests';
import { createQuestEndpoint, listClubQuestsEndpoint } from '@/shared/contracts/quests';

export const GET = defineRoute(listClubQuestsEndpoint, ({ actor, params, query }) =>
  listClubQuests(actor, params.clubId, query.includeArchived),
);

export const POST = defineRoute(createQuestEndpoint, ({ actor, params, body }) =>
  createClubQuest(actor, params.clubId, body),
);
