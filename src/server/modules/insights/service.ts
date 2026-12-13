import 'server-only';

import {
  AuthzError,
  canManageClub,
  clubsScope,
  committeeMembershipsScope,
  committeesScope,
  membersScope,
  pointTransactionsScope,
  type Actor,
} from '@/server/authz';
import { NotFoundError } from '@/server/errors';
import {
  INSIGHTS_QUIET_DAYS,
  INSIGHTS_QUIET_LIST,
  INSIGHTS_WEEKS,
  type Insights,
} from '@/shared/contracts/insights';
import { addDays, dateToDateOnly, todayInAppTimeZone } from '@/shared/lib/dates';
import { weekStartOf } from '@/shared/lib/member-progress';

import {
  findActiveMembers,
  findClub,
  findCommitteeMembers,
  findLastActive,
  findLiveCommittees,
  findPointsSince,
} from './repository';

/*
 * Club insights (docs/adr/0039-club-insights.md): a read-only summary for the people who manage
 * the club. The club is read through the actor's scope first (404 outside it), then the role is
 * checked (403 `club_management_required` for a lead who can see the club but does not manage it);
 * every figure is then read through the same scopes the lists use.
 */
export async function getClubInsights(
  actor: Actor,
  clubId: string,
  now = new Date(),
): Promise<Insights> {
  const club = await findClub(clubsScope(actor), clubId);
  if (!club) throw new NotFoundError('Club');
  if (!canManageClub(actor, club.id)) throw new AuthzError('club_management_required');

  const today = todayInAppTimeZone(now);
  const thisWeek = weekStartOf(today);
  const firstWeek = addDays(thisWeek, -7 * (INSIGHTS_WEEKS - 1));
  const quietSince = addDays(today, -INSIGHTS_QUIET_DAYS);

  const [members, committees, committeeMembers, points, lastActive] = await Promise.all([
    findActiveMembers(membersScope(actor), club.id),
    findLiveCommittees(committeesScope(actor), club.id),
    findCommitteeMembers(committeeMembershipsScope(actor), club.id),
    findPointsSince(pointTransactionsScope(actor), club.id, firstWeek),
    findLastActive(pointTransactionsScope(actor), club.id),
  ]);

  const weekIndex = new Map(
    Array.from({ length: INSIGHTS_WEEKS }, (_, i) => [addDays(firstWeek, 7 * i), i] as const),
  );
  const weeks = [...weekIndex.keys()].map((startsOn) => ({
    startsOn,
    points: 0,
    people: new Set<string>(),
  }));
  const perCommittee = new Map(
    committees.map((committee) => [committee.id, { points: 0, people: new Set<string>() }]),
  );
  for (const row of points) {
    const index = weekIndex.get(weekStartOf(dateToDateOnly(row.workDate)));
    const week = index === undefined ? undefined : weeks[index];
    if (week) {
      week.points += row.amount;
      week.people.add(row.membershipId);
    }
    const entry = perCommittee.get(row.committeeId);
    if (entry) {
      entry.points += row.amount;
      entry.people.add(row.membershipId);
    }
  }

  const memberCounts = new Map<string, number>();
  for (const row of committeeMembers) {
    memberCounts.set(row.committeeId, (memberCounts.get(row.committeeId) ?? 0) + 1);
  }

  const joinedSince = now.getTime() - INSIGHTS_QUIET_DAYS * 86_400_000;
  const quietAll = members
    .map((member) => ({
      member,
      last: lastActive.get(member.id) ?? null,
    }))
    // Someone who joined inside the window has not had time to be quiet.
    .filter(
      ({ member, last }) =>
        member.createdAt.getTime() < joinedSince &&
        (last === null || dateToDateOnly(last) < quietSince),
    )
    .sort((a, b) => (a.last?.getTime() ?? 0) - (b.last?.getTime() ?? 0));

  return {
    club: { id: club.id, name: club.name },
    weeks: weeks.map((week) => ({
      startsOn: week.startsOn,
      points: week.points,
      activeMembers: week.people.size,
    })),
    committees: committees
      .map((committee) => ({
        id: committee.id,
        name: committee.name,
        points: perCommittee.get(committee.id)?.points ?? 0,
        activeMembers: perCommittee.get(committee.id)?.people.size ?? 0,
        members: memberCounts.get(committee.id) ?? 0,
      }))
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'ar')),
    members: {
      total: members.length,
      joinedLast30Days: members.filter((member) => member.createdAt.getTime() >= joinedSince)
        .length,
      quiet: quietAll.length,
    },
    quietMembers: quietAll.slice(0, INSIGHTS_QUIET_LIST).map(({ member, last }) => ({
      memberId: member.id,
      fullName: member.fullName,
      lastActiveOn: last === null ? null : dateToDateOnly(last),
    })),
  };
}
