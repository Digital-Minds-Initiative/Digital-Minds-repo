import 'server-only';

import {
  clubsScope,
  ownClubQuestsScope,
  ownQuestCompletionsScope,
  questProgressScope,
  questsScope,
  AuthzError,
  canManageClub,
  type Actor,
} from '@/server/authz';
import { clubArchived, ConflictError, NotFoundError, ValidationError } from '@/server/errors';
import { logger } from '@/server/logger';
import { awardQuestSticker, isGivableRewardSticker } from '@/server/modules/cards';
import { notifyMemberships } from '@/server/modules/notifications';
import {
  QUEST_LIMITS,
  type CreateQuestBody,
  type MyQuest,
  type Quest,
  type QuestMetric,
} from '@/shared/contracts/quests';
import { dateToDateOnly, todayInAppTimeZone } from '@/shared/lib/dates';
import type { StickerRef } from '@/shared/lib/stickers';

import {
  countLiveQuests,
  createQuest as insertQuest,
  findClubForQuests,
  findClubQuests,
  findCompletions,
  findMembershipClubs,
  findProgressRows,
  findQuest,
  findQuestsForMember,
  findRunningQuests,
  insertCompletions,
  setQuestArchived,
  type QuestRow,
} from './repository';

/*
 * Quests (docs/adr/0038-quests.md). Officers and full admins set them for a club; every active
 * member of the club takes part. Progress is read off the points ledger when it is asked for —
 * never stored — and reaching the goal is recorded once, for good.
 */

const managementRequired = () => new AuthzError('club_management_required');

function toQuest(row: QuestRow): Quest {
  return {
    id: row.id,
    clubId: row.clubId,
    title: row.title,
    metric: row.metric,
    target: row.target,
    startsOn: dateToDateOnly(row.startsOn),
    endsOn: dateToDateOnly(row.endsOn),
    rewardKey: (row.rewardBadgeKey as Quest['rewardKey']) ?? null,
    archived: row.archivedAt !== null,
    completedCount: row._count.completions,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listClubQuests(
  actor: Actor,
  clubId: string,
  includeArchived = false,
): Promise<{ quests: Quest[] }> {
  const club = await findClubForQuests(clubsScope(actor), clubId);
  if (!club) throw new NotFoundError('Club');
  if (!canManageClub(actor, club.id)) throw managementRequired();
  const rows = await findClubQuests(questsScope(actor), club.id, includeArchived);
  return { quests: rows.map(toQuest) };
}

export async function createClubQuest(
  actor: Actor,
  clubId: string,
  body: CreateQuestBody,
): Promise<Quest> {
  const club = await findClubForQuests(clubsScope(actor), clubId);
  if (!club) throw new NotFoundError('Club');
  if (!canManageClub(actor, club.id)) throw managementRequired();
  if (club.archivedAt !== null) throw clubArchived();
  if (
    body.rewardKey !== null &&
    !(await isGivableRewardSticker(club.id, body.rewardKey as StickerRef))
  ) {
    throw new ValidationError([
      {
        path: ['body', 'rewardKey'],
        code: 'reward_sticker_unavailable',
        message: 'The club cannot give this sticker.',
      },
    ]);
  }
  const created = await insertQuest(
    clubsScope(actor),
    club.id,
    {
      title: body.title,
      metric: body.metric,
      target: body.target,
      startsOn: body.startsOn,
      endsOn: body.endsOn,
      rewardBadgeKey: body.rewardKey,
    },
    actor.userId,
    QUEST_LIMITS.perClub,
  );
  if (created === null) throw new NotFoundError('Club');
  if (created === 'limit') throw limitReached();
  return toQuest(created);
}

function limitReached(): ConflictError {
  return new ConflictError(
    `A club keeps at most ${QUEST_LIMITS.perClub} live quests.`,
    'quest_limit_reached',
  );
}

export async function archiveClubQuest(
  actor: Actor,
  questId: string,
  archived: boolean,
  now = new Date(),
): Promise<Quest> {
  const scope = questsScope(actor);
  const row = await findQuest(scope, questId);
  if (!row) throw new NotFoundError('Quest');
  if (!canManageClub(actor, row.clubId)) throw managementRequired();
  const club = await findClubForQuests(clubsScope(actor), row.clubId);
  if (!club) throw new NotFoundError('Club');
  if (club.archivedAt !== null) throw clubArchived();
  if (
    !archived &&
    row.archivedAt !== null &&
    (await countLiveQuests(row.clubId)) >= QUEST_LIMITS.perClub
  ) {
    throw limitReached();
  }
  await setQuestArchived(scope, questId, archived, now);
  const updated = await findQuest(scope, questId);
  if (!updated) throw new NotFoundError('Quest');
  return toQuest(updated);
}

/** How far some points get toward a quest's goal. */
function measure(
  metric: QuestMetric,
  rows: ReadonlyArray<{ amount: number; workDate: Date }>,
  window: { startsOn: Date; endsOn: Date },
): number {
  let total = 0;
  for (const row of rows) {
    if (row.workDate < window.startsOn || row.workDate > window.endsOn) continue;
    total += metric === 'POINTS_EARNED' ? row.amount : 1;
  }
  return total;
}

/**
 * Looks at the quests running in these memberships' clubs and records those they have reached:
 * the sticker (if the quest has one) and a notification each. Called after points are written, and
 * when a member opens their quests. Best effort — it never fails the caller, whose own work is
 * done — and safe to repeat, since a reached quest is recorded once.
 */
export async function evaluateQuests(
  membershipIds: readonly string[],
  now = new Date(),
): Promise<void> {
  try {
    const memberships = await findMembershipClubs([...new Set(membershipIds)]);
    if (memberships.length === 0) return;
    const today = todayInAppTimeZone(now);
    const quests = await findRunningQuests([...new Set(memberships.map((m) => m.clubId))], today);
    if (quests.length === 0) return;

    const from = dateToDateOnly(new Date(Math.min(...quests.map((q) => q.startsOn.getTime()))));
    const to = dateToDateOnly(new Date(Math.max(...quests.map((q) => q.endsOn.getTime()))));
    const rows = await findProgressRows(questProgressScope(memberships.map((m) => m.id)), {
      from,
      to,
    });
    const byMembership = new Map<string, typeof rows>();
    for (const row of rows) {
      byMembership.set(row.membershipId, [...(byMembership.get(row.membershipId) ?? []), row]);
    }

    const reached = memberships.flatMap((membership) =>
      quests
        .filter((quest) => quest.clubId === membership.clubId)
        .filter(
          (quest) =>
            measure(quest.metric, byMembership.get(membership.id) ?? [], quest) >= quest.target,
        )
        .map((quest) => ({ quest, membership })),
    );
    const created = await insertCompletions(
      reached.map(({ quest, membership }) => ({ questId: quest.id, membershipId: membership.id })),
      now,
    );
    const isNew = new Set(created.map((row) => `${row.questId}:${row.membershipId}`));
    const fresh = reached.filter(({ quest, membership }) =>
      isNew.has(`${quest.id}:${membership.id}`),
    );

    for (const { quest, membership } of fresh) {
      if (quest.rewardBadgeKey !== null) {
        await awardQuestSticker(
          { membershipId: membership.id, clubId: membership.clubId },
          quest.rewardBadgeKey as StickerRef,
          quest.createdById,
          quest.title,
          now,
        );
      }
    }
    await notifyMemberships(
      fresh.map(({ quest, membership }) => ({
        membershipId: membership.id,
        kind: 'QUEST_COMPLETED' as const,
        params: { quest: quest.title },
      })),
    );
  } catch (error) {
    logger.error('Quests could not be evaluated.', { error, count: membershipIds.length });
  }
}

/**
 * The quests of the clubs the caller belongs to, with their progress. A quest the caller has
 * already reached by the ledger but that was never recorded (it was set after the points) is
 * recorded now, so what they see is what they have.
 */
export async function getMyQuests(actor: Actor, now = new Date()): Promise<{ quests: MyQuest[] }> {
  const rows = await findQuestsForMember(ownClubQuestsScope(actor));
  if (rows.length === 0) return { quests: [] };
  const own = new Map(actor.memberships.map((membership) => [membership.clubId, membership]));
  const membershipIds = actor.memberships.map((membership) => membership.membershipId);
  const today = todayInAppTimeZone(now);

  const from = dateToDateOnly(new Date(Math.min(...rows.map((row) => row.startsOn.getTime()))));
  const to = dateToDateOnly(new Date(Math.max(...rows.map((row) => row.endsOn.getTime()))));
  const points = await findProgressRows(questProgressScope(membershipIds), { from, to });

  const progressOf = (row: QuestRow): number => {
    const membership = own.get(row.clubId);
    if (!membership) return 0;
    return measure(
      row.metric,
      points.filter((point) => point.membershipId === membership.membershipId),
      row,
    );
  };

  let completions = await findCompletions(ownQuestCompletionsScope(actor));
  const done = new Set(completions.map((completion) => completion.questId));
  const unrecorded = rows.filter(
    (row) =>
      !done.has(row.id) &&
      dateToDateOnly(row.startsOn) <= today &&
      dateToDateOnly(row.endsOn) >= today &&
      progressOf(row) >= row.target,
  );
  if (unrecorded.length > 0) {
    await evaluateQuests(membershipIds, now);
    completions = await findCompletions(ownQuestCompletionsScope(actor));
  }
  const completedAt = new Map(
    completions.map((completion) => [completion.questId, completion.completedAt]),
  );

  return {
    quests: rows.map((row) => {
      const finished = completedAt.get(row.id) ?? null;
      const startsOn = dateToDateOnly(row.startsOn);
      const endsOn = dateToDateOnly(row.endsOn);
      return {
        id: row.id,
        club: { id: row.clubId, name: row.club.name },
        title: row.title,
        metric: row.metric,
        target: row.target,
        progress: finished !== null ? row.target : Math.min(progressOf(row), row.target),
        startsOn,
        endsOn,
        rewardKey: (row.rewardBadgeKey as MyQuest['rewardKey']) ?? null,
        status:
          finished !== null
            ? 'COMPLETED'
            : startsOn > today
              ? 'UPCOMING'
              : endsOn < today
                ? 'ENDED'
                : 'ACTIVE',
        completedAt: finished === null ? null : finished.toISOString(),
      };
    }),
  };
}
