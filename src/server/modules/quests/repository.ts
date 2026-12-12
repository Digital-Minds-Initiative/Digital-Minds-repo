import 'server-only';

import type {
  ClubScope,
  PointTransactionScope,
  QuestCompletionScope,
  QuestScope,
} from '@/server/authz';
import { db, type TransactionClient } from '@/server/db/client';
import type { Prisma } from '@/server/db/generated/client';
import type { QuestMetric } from '@/shared/contracts/quests';
import { dateOnlyToDate } from '@/shared/lib/dates';

const questSelect = {
  id: true,
  clubId: true,
  title: true,
  metric: true,
  target: true,
  startsOn: true,
  endsOn: true,
  rewardBadgeKey: true,
  archivedAt: true,
  createdById: true,
  createdAt: true,
  club: { select: { name: true } },
  _count: { select: { completions: true } },
} satisfies Prisma.QuestSelect;

export type QuestRow = Prisma.QuestGetPayload<{ select: typeof questSelect }>;

export interface QuestData {
  title: string;
  metric: QuestMetric;
  target: number;
  startsOn: string;
  endsOn: string;
  rewardBadgeKey: string | null;
}

export async function findClubForQuests(scope: ClubScope, clubId: string) {
  return db.club.findFirst({
    where: { AND: [scope, { id: clubId }] },
    select: { id: true, archivedAt: true },
  });
}

export async function findClubQuests(
  scope: QuestScope,
  clubId: string,
  includeArchived: boolean,
): Promise<QuestRow[]> {
  return db.quest.findMany({
    where: { AND: [scope, { clubId }, includeArchived ? {} : { archivedAt: null }] },
    select: questSelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
}

export async function findQuest(scope: QuestScope, questId: string): Promise<QuestRow | null> {
  return db.quest.findFirst({ where: { AND: [scope, { id: questId }] }, select: questSelect });
}

/**
 * Makes a quest in a club the scope reaches, unless the club already keeps its limit of live ones.
 * Counting and creating share a transaction, so two requests cannot both take the last place.
 */
export async function createQuest(
  scope: ClubScope,
  clubId: string,
  data: QuestData,
  createdById: string,
  limit: number,
): Promise<QuestRow | 'limit' | null> {
  return db.$transaction(async (tx) => {
    const club = await tx.club.findFirst({
      where: { AND: [scope, { id: clubId }] },
      select: { id: true },
    });
    if (!club) return null;
    const live = await tx.quest.count({ where: { clubId, archivedAt: null } });
    if (live >= limit) return 'limit' as const;
    return tx.quest.create({
      data: {
        clubId,
        title: data.title,
        metric: data.metric,
        target: data.target,
        startsOn: dateOnlyToDate(data.startsOn),
        endsOn: dateOnlyToDate(data.endsOn),
        rewardBadgeKey: data.rewardBadgeKey,
        createdById,
      },
      select: questSelect,
    });
  });
}

export async function setQuestArchived(
  scope: QuestScope,
  questId: string,
  archived: boolean,
  now: Date,
): Promise<number> {
  const { count } = await db.quest.updateMany({
    where: { AND: [scope, { id: questId }] },
    data: { archivedAt: archived ? now : null },
  });
  return count;
}

/** Live quests in a club, to apply the per-club limit when one is brought back. */
export async function countLiveQuests(clubId: string): Promise<number> {
  return db.quest.count({ where: { clubId, archivedAt: null } });
}

/** The quests of the clubs in scope that are not archived, with their club's name. */
export async function findQuestsForMember(scope: QuestScope): Promise<QuestRow[]> {
  return db.quest.findMany({
    where: { AND: [scope, { archivedAt: null, club: { archivedAt: null } }] },
    select: questSelect,
    orderBy: [{ endsOn: 'asc' }, { id: 'asc' }],
  });
}

/** Quests still running on `today` in some clubs: the ones a points write can complete. */
export async function findRunningQuests(clubIds: readonly string[], today: string) {
  return db.quest.findMany({
    where: {
      clubId: { in: [...clubIds] },
      archivedAt: null,
      startsOn: { lte: dateOnlyToDate(today) },
      endsOn: { gte: dateOnlyToDate(today) },
    },
    select: {
      id: true,
      clubId: true,
      title: true,
      metric: true,
      target: true,
      startsOn: true,
      endsOn: true,
      rewardBadgeKey: true,
      createdById: true,
    },
  });
}

/** Active memberships in clubs that take new things, with the club they belong to. */
export async function findMembershipClubs(membershipIds: readonly string[]) {
  return db.membership.findMany({
    where: {
      id: { in: [...membershipIds] },
      removedAt: null,
      club: { archivedAt: null },
      user: { deletedAt: null },
    },
    select: { id: true, clubId: true },
  });
}

/** Positive, active points on the memberships the scope names, with a work date in the window. */
export async function findProgressRows(
  scope: PointTransactionScope,
  window: { from: string; to: string },
) {
  const rows = await db.pointTransaction.findMany({
    where: {
      AND: [
        scope,
        {
          status: 'ACTIVE',
          amount: { gt: 0 },
          workDate: { gte: dateOnlyToDate(window.from), lte: dateOnlyToDate(window.to) },
        },
      ],
    },
    select: {
      amount: true,
      workDate: true,
      committeeMembership: { select: { membershipId: true } },
    },
  });
  return rows.map((row) => ({
    membershipId: row.committeeMembership.membershipId,
    amount: row.amount,
    workDate: row.workDate,
  }));
}

/** Records who reached what, once: a second try for the same pair writes nothing. Returns the new ones. */
export async function insertCompletions(
  rows: ReadonlyArray<{ questId: string; membershipId: string }>,
  now: Date,
): Promise<Array<{ questId: string; membershipId: string }>> {
  if (rows.length === 0) return [];
  return db.questCompletion.createManyAndReturn({
    data: rows.map((row) => ({ ...row, completedAt: now })),
    skipDuplicates: true,
    select: { questId: true, membershipId: true },
  });
}

export async function findCompletions(scope: QuestCompletionScope) {
  return db.questCompletion.findMany({
    where: scope,
    select: { questId: true, completedAt: true },
  });
}

/** A club delete takes its quests with it (docs/adr/0015-archiving.md amendment, ADR 0026). */
export async function deleteClubQuests(
  tx: TransactionClient,
  scope: ClubScope,
  clubId: string,
): Promise<number> {
  const quests = await tx.quest.findMany({
    where: { AND: [{ clubId }, { club: { AND: [scope] } }] },
    select: { id: true },
  });
  const ids = quests.map((quest) => quest.id);
  if (ids.length === 0) return 0;
  await tx.questCompletion.deleteMany({ where: { questId: { in: ids } } });
  const { count } = await tx.quest.deleteMany({ where: { id: { in: ids } } });
  return count;
}

/** A person delete clears what their memberships reached. Run it before the memberships go. */
export async function deletePersonQuestCompletions(
  tx: TransactionClient,
  userId: string,
): Promise<number> {
  const memberships = await tx.membership.findMany({ where: { userId }, select: { id: true } });
  const { count } = await tx.questCompletion.deleteMany({
    where: { membershipId: { in: memberships.map((membership) => membership.id) } },
  });
  return count;
}
