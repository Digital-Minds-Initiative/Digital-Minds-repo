import { defineRoute } from '@/server/http';
import { getClubInsights } from '@/server/modules/insights';
import { clubInsightsEndpoint } from '@/shared/contracts/insights';

export const GET = defineRoute(clubInsightsEndpoint, ({ actor, params }) =>
  getClubInsights(actor, params.clubId),
);
