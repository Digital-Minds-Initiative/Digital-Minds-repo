import { z } from 'zod';

import { defineEndpoint, idSchema, isoDateSchema } from './core';

/*
 * What an officer wants to know about their club without opening a spreadsheet
 * (docs/adr/0038-club-insights.md): how the weeks went, which committees carry the work, who is
 * new and who has gone quiet. Read-only, built from the points ledger and the member list.
 */

export const INSIGHTS_WEEKS = 8;
export const INSIGHTS_QUIET_DAYS = 30;
export const INSIGHTS_QUIET_LIST = 20;

export const insightsSchema = z.object({
  club: z.object({ id: idSchema, name: z.string() }),
  /** The newest week last. A week runs Sunday to Saturday (Riyadh). */
  weeks: z.array(
    z.object({
      startsOn: isoDateSchema,
      /** Points given that week (positive transactions only). */
      points: z.number().int().min(0),
      /** People who were given points that week. */
      activeMembers: z.number().int().min(0),
    }),
  ),
  committees: z.array(
    z.object({
      id: idSchema,
      name: z.string(),
      points: z.number().int().min(0),
      activeMembers: z.number().int().min(0),
      members: z.number().int().min(0),
    }),
  ),
  members: z.object({
    total: z.number().int().min(0),
    joinedLast30Days: z.number().int().min(0),
    /** Active people with no points in the last 30 days. */
    quiet: z.number().int().min(0),
  }),
  /** Up to 20 of the quiet ones, longest quiet first. */
  quietMembers: z.array(
    z.object({
      memberId: idSchema,
      fullName: z.string().nullable(),
      /** The last work date with points, or null if they never had any. */
      lastActiveOn: isoDateSchema.nullable(),
    }),
  ),
});
export type Insights = z.infer<typeof insightsSchema>;

/** How a club is doing. Officers and full admins (403 `club_management_required` for a lead). */
export const clubInsightsEndpoint = defineEndpoint({
  method: 'GET',
  path: '/api/v1/clubs/:clubId/insights',
  access: 'actor',
  params: z.object({ clubId: idSchema }),
  response: insightsSchema,
});
