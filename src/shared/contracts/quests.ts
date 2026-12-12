import { z } from 'zod';

import { collapseWhitespace } from '@/shared/lib/text';

import { awardableStickerSchema } from './cards';
import { defineEndpoint, idSchema, isoDateSchema, isoDateTimeSchema } from './core';

/*
 * Quests (docs/adr/0037-quests.md): a goal an officer sets for a club's members over a window of
 * work dates. Progress is derived from the points ledger, never stored; reaching the goal is
 * recorded once, awards the quest's sticker if it has one and tells the member.
 */

export const QUEST_METRICS = ['POINTS_EARNED', 'ACTIVITY_COUNT'] as const;
export const questMetricSchema = z.enum(QUEST_METRICS);
export type QuestMetric = z.infer<typeof questMetricSchema>;

export const QUEST_LIMITS = { title: 80, target: 100_000, perClub: 30 } as const;

const questFields = {
  title: z.string().transform(collapseWhitespace).pipe(z.string().min(1).max(QUEST_LIMITS.title)),
  metric: questMetricSchema,
  target: z.number().int().min(1).max(QUEST_LIMITS.target),
  startsOn: isoDateSchema,
  endsOn: isoDateSchema,
  /** A sticker given to everyone who reaches it; null for a quest with no sticker. */
  rewardKey: awardableStickerSchema.nullable(),
};

export const createQuestBodySchema = z
  .strictObject({ ...questFields, rewardKey: questFields.rewardKey.default(null) })
  .refine((value) => value.endsOn >= value.startsOn, {
    message: 'period_end_before_start',
    path: ['endsOn'],
  });
export type CreateQuestBody = z.infer<typeof createQuestBodySchema>;

/** A quest as the club's officers see it. */
export const questSchema = z.object({
  id: idSchema,
  clubId: idSchema,
  title: z.string(),
  metric: questMetricSchema,
  target: z.number().int(),
  startsOn: isoDateSchema,
  endsOn: isoDateSchema,
  rewardKey: awardableStickerSchema.nullable(),
  archived: z.boolean(),
  /** How many members have reached it. */
  completedCount: z.number().int().min(0),
  createdAt: isoDateTimeSchema,
});
export type Quest = z.infer<typeof questSchema>;

const clubParams = z.object({ clubId: idSchema });
const questParams = z.object({ questId: idSchema });

/** The club's quests, newest first. Archived ones only on request. Officers and full admins. */
export const listClubQuestsEndpoint = defineEndpoint({
  method: 'GET',
  path: '/api/v1/clubs/:clubId/quests',
  access: 'actor',
  params: clubParams,
  query: z.object({ includeArchived: z.stringbool().optional() }),
  response: z.object({ quests: z.array(questSchema) }),
});

/**
 * Sets a quest. Officers and full admins (403 `club_management_required` for anyone else who can
 * see the club); an archived club refuses (409 `club_archived`); a club keeps at most 30 live ones
 * (409 `quest_limit_reached`); a reward sticker must be one the club can give (422).
 */
export const createQuestEndpoint = defineEndpoint({
  method: 'POST',
  path: '/api/v1/clubs/:clubId/quests',
  access: 'actor',
  params: clubParams,
  body: createQuestBodySchema,
  response: questSchema,
});

/** Archives a quest or brings it back. What members already reached stays reached. */
export const updateQuestEndpoint = defineEndpoint({
  method: 'PATCH',
  path: '/api/v1/quests/:questId',
  access: 'actor',
  params: questParams,
  body: z.strictObject({ archived: z.boolean() }),
  response: questSchema,
});

/** A quest as the member who may take part sees it. */
export const myQuestSchema = z.object({
  id: idSchema,
  club: z.object({ id: idSchema, name: z.string() }),
  title: z.string(),
  metric: questMetricSchema,
  target: z.number().int(),
  /** Capped at the target for display. */
  progress: z.number().int().min(0),
  startsOn: isoDateSchema,
  endsOn: isoDateSchema,
  rewardKey: awardableStickerSchema.nullable(),
  status: z.enum(['UPCOMING', 'ACTIVE', 'COMPLETED', 'ENDED']),
  completedAt: isoDateTimeSchema.nullable(),
});
export type MyQuest = z.infer<typeof myQuestSchema>;

/** The quests of the clubs the caller belongs to, with how far they are in each. */
export const myQuestsEndpoint = defineEndpoint({
  method: 'GET',
  path: '/api/v1/me/quests',
  access: 'actor',
  response: z.object({ quests: z.array(myQuestSchema) }),
});
