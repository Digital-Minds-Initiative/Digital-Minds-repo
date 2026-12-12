import { findMockActor, getMockDb, must, type MockDb } from '@/client/mocks/db';
import { mockEndpoint, mockError } from '@/client/mocks/endpoint';
import { DEV_ACTOR_COOKIE } from '@/shared/contracts/auth';
import {
  createQuestEndpoint,
  listClubQuestsEndpoint,
  myQuestsEndpoint,
  QUEST_LIMITS,
  updateQuestEndpoint,
  type Quest,
} from '@/shared/contracts/quests';
import { todayInAppTimeZone } from '@/shared/lib/dates';

interface Store {
  quests: Quest[];
}

const stores = new WeakMap<MockDb, Store>();

function storeFor(db: MockDb): Store {
  let store = stores.get(db);
  if (!store) {
    store = { quests: [] };
    stores.set(db, store);
  }
  return store;
}

function actorOf(cookies: Record<string, string>) {
  const db = getMockDb();
  return { db, actor: findMockActor(db, cookies[DEV_ACTOR_COOKIE]) };
}

const notFound = (what: string) => mockError('NOT_FOUND', `${what} not found.`);

function manages(actor: NonNullable<ReturnType<typeof findMockActor>>, clubId: string) {
  return actor.user.isFullAdmin || actor.officerClubIds.includes(clubId);
}

function progressOf(db: MockDb, membershipId: string, quest: Quest): number {
  return db.transactions
    .filter(
      (tx) =>
        tx.membershipId === membershipId &&
        tx.status === 'ACTIVE' &&
        tx.amount > 0 &&
        tx.workDate >= quest.startsOn &&
        tx.workDate <= quest.endsOn,
    )
    .reduce((sum, tx) => sum + (quest.metric === 'POINTS_EARNED' ? tx.amount : 1), 0);
}

export const questsHandlers = [
  mockEndpoint(listClubQuestsEndpoint, ({ cookies, params, query }) => {
    const { db, actor } = actorOf(cookies);
    if (!actor) return mockError('UNAUTHENTICATED');
    if (!db.clubsById.has(params.clubId)) return notFound('Club');
    if (!manages(actor, params.clubId)) {
      return mockError('FORBIDDEN', 'Club management required.', {
        reason: 'club_management_required',
      });
    }
    return {
      quests: storeFor(db)
        .quests.filter(
          (quest) =>
            quest.clubId === params.clubId && (query.includeArchived === true || !quest.archived),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  }),

  mockEndpoint(createQuestEndpoint, ({ cookies, params, body }) => {
    const { db, actor } = actorOf(cookies);
    if (!actor) return mockError('UNAUTHENTICATED');
    const club = db.clubsById.get(params.clubId);
    if (!club) return notFound('Club');
    if (!manages(actor, club.id)) {
      return mockError('FORBIDDEN', 'Club management required.', {
        reason: 'club_management_required',
      });
    }
    if (club.archivedAt !== null) {
      return mockError('CONFLICT', 'The club is archived.', { reason: 'club_archived' });
    }
    const store = storeFor(db);
    if (
      store.quests.filter((q) => q.clubId === club.id && !q.archived).length >= QUEST_LIMITS.perClub
    ) {
      return mockError('CONFLICT', 'Too many quests.', { reason: 'quest_limit_reached' });
    }
    const quest: Quest = {
      id: crypto.randomUUID(),
      clubId: club.id,
      title: body.title,
      metric: body.metric,
      target: body.target,
      startsOn: body.startsOn,
      endsOn: body.endsOn,
      rewardKey: body.rewardKey,
      archived: false,
      completedCount: 0,
      createdAt: new Date().toISOString(),
    };
    store.quests.push(quest);
    return quest;
  }),

  mockEndpoint(updateQuestEndpoint, ({ cookies, params, body }) => {
    const { db, actor } = actorOf(cookies);
    if (!actor) return mockError('UNAUTHENTICATED');
    const quest = storeFor(db).quests.find((candidate) => candidate.id === params.questId);
    if (!quest || !manages(actor, quest.clubId)) return notFound('Quest');
    quest.archived = body.archived;
    return quest;
  }),

  mockEndpoint(myQuestsEndpoint, ({ cookies }) => {
    const { db, actor } = actorOf(cookies);
    if (!actor) return mockError('UNAUTHENTICATED');
    const today = todayInAppTimeZone();
    const own = db.memberships.filter(
      (membership) => membership.userId === actor.user.id && membership.removedAt === null,
    );
    return {
      quests: storeFor(db)
        .quests.filter((quest) => !quest.archived)
        .flatMap((quest) => {
          const membership = own.find((candidate) => candidate.clubId === quest.clubId);
          if (!membership) return [];
          const progress = Math.min(progressOf(db, membership.id, quest), quest.target);
          const done = progress >= quest.target;
          return [
            {
              id: quest.id,
              club: { id: quest.clubId, name: must(db.clubsById.get(quest.clubId), 'club').name },
              title: quest.title,
              metric: quest.metric,
              target: quest.target,
              progress,
              startsOn: quest.startsOn,
              endsOn: quest.endsOn,
              rewardKey: quest.rewardKey,
              status: done
                ? ('COMPLETED' as const)
                : quest.startsOn > today
                  ? ('UPCOMING' as const)
                  : quest.endsOn < today
                    ? ('ENDED' as const)
                    : ('ACTIVE' as const),
              completedAt: done ? new Date().toISOString() : null,
            },
          ];
        }),
    };
  }),
];
