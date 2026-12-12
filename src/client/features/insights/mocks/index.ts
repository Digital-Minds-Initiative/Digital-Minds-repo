import { findMockActor, getMockDb, must } from '@/client/mocks/db';
import { mockEndpoint, mockError } from '@/client/mocks/endpoint';
import { DEV_ACTOR_COOKIE } from '@/shared/contracts/auth';
import {
  clubInsightsEndpoint,
  INSIGHTS_QUIET_DAYS,
  INSIGHTS_QUIET_LIST,
  INSIGHTS_WEEKS,
} from '@/shared/contracts/insights';
import { addDays, todayInAppTimeZone } from '@/shared/lib/dates';
import { weekStartOf } from '@/shared/lib/member-progress';

export const insightsHandlers = [
  mockEndpoint(clubInsightsEndpoint, ({ cookies, params }) => {
    const db = getMockDb();
    const actor = findMockActor(db, cookies[DEV_ACTOR_COOKIE]);
    if (!actor) return mockError('UNAUTHENTICATED');
    const club = db.clubsById.get(params.clubId);
    if (!club) return mockError('NOT_FOUND', 'Club not found.');
    if (!actor.user.isFullAdmin && !actor.officerClubIds.includes(club.id)) {
      return mockError('FORBIDDEN', 'Club management required.', {
        reason: 'club_management_required',
      });
    }

    const today = todayInAppTimeZone();
    const firstWeek = addDays(weekStartOf(today), -7 * (INSIGHTS_WEEKS - 1));
    const quietSince = addDays(today, -INSIGHTS_QUIET_DAYS);
    const members = db.memberships.filter(
      (membership) => membership.clubId === club.id && membership.removedAt === null,
    );
    const positive = db.transactions.filter(
      (tx) => tx.clubId === club.id && tx.status === 'ACTIVE' && tx.amount > 0,
    );

    const weeks = Array.from({ length: INSIGHTS_WEEKS }, (_, i) => {
      const startsOn = addDays(firstWeek, 7 * i);
      const rows = positive.filter((tx) => weekStartOf(tx.workDate) === startsOn);
      return {
        startsOn,
        points: rows.reduce((sum, tx) => sum + tx.amount, 0),
        activeMembers: new Set(rows.map((tx) => tx.membershipId)).size,
      };
    });

    const committees = db.committees
      .filter((committee) => committee.clubId === club.id && committee.archivedAt === null)
      .map((committee) => {
        const rows = positive.filter(
          (tx) => tx.committeeId === committee.id && tx.workDate >= firstWeek,
        );
        return {
          id: committee.id,
          name: committee.name,
          points: rows.reduce((sum, tx) => sum + tx.amount, 0),
          activeMembers: new Set(rows.map((tx) => tx.membershipId)).size,
          members: members.filter((member) =>
            member.committees.some((entry) => entry.committeeId === committee.id && !entry.removed),
          ).length,
        };
      })
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'ar'));

    const joinedSince = addDays(today, -INSIGHTS_QUIET_DAYS);
    const quiet = members
      .map((member) => ({
        member,
        last:
          positive
            .filter((tx) => tx.membershipId === member.id)
            .map((tx) => tx.workDate)
            .sort()
            .at(-1) ?? null,
      }))
      .filter(
        ({ member, last }) =>
          member.joinedAt.slice(0, 10) < joinedSince && (last === null || last < quietSince),
      )
      .sort((a, b) => (a.last ?? '').localeCompare(b.last ?? ''));

    return {
      club: { id: club.id, name: club.name },
      weeks,
      committees,
      members: {
        total: members.length,
        joinedLast30Days: members.filter((member) => member.joinedAt.slice(0, 10) >= joinedSince)
          .length,
        quiet: quiet.length,
      },
      quietMembers: quiet.slice(0, INSIGHTS_QUIET_LIST).map(({ member, last }) => ({
        memberId: member.id,
        fullName: must(db.usersById.get(member.userId), 'user').fullName,
        lastActiveOn: last,
      })),
    };
  }),
];
