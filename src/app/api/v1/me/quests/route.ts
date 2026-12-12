import { defineRoute } from '@/server/http';
import { getMyQuests } from '@/server/modules/quests';
import { myQuestsEndpoint } from '@/shared/contracts/quests';

export const GET = defineRoute(myQuestsEndpoint, ({ actor }) => getMyQuests(actor));
