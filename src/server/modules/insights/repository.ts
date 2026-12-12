import 'server-only';

import type {
  ClubScope,
  CommitteeMembershipScope,
  CommitteeScope,
  MemberScope,
  PointTransactionScope,
} from '@/server/authz';
import { db } from '@/server/db/client';
import { dateOnlyToDate } from '@/shared/lib/dates';

export async function findClub(scope: ClubScope, clubId: string) {
  return db.club.findFirst({
    where: { AND: [scope, { id: clubId }] },
    select: { id: true, name: true },
  });
}

/** Active members of the club with the name to show (null for a deleted person). */
export async function findActiveMembers(scope: MemberScope, clubId: string) {
  const rows = await db.membership.findMany({
    where: { AND: [scope, { clubId, removedAt: null, user: { deletedAt: null } }] },
    select: { id: true, createdAt: true, user: { select: { fullName: true } } },
  });
  return rows.map((row) => ({ id: row.id, createdAt: row.createdAt, fullName: row.user.fullName }));
}

export async function findLiveCommittees(scope: CommitteeScope, clubId: string) {
  return db.committee.findMany({
    where: { AND: [scope, { clubId, archivedAt: null }] },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
}

/** Active people per committee: each of the club's live committees, counted through the scope. */
export async function findCommitteeMembers(scope: CommitteeMembershipScope, clubId: string) {
  const rows = await db.committeeMembership.findMany({
    where: { AND: [scope, { clubId, removedAt: null, membership: { removedAt: null } }] },
    select: { committeeId: true, membershipId: true },
  });
  return rows;
}

/** Positive, active points of the club since a work date, one row each. */
export async function findPointsSince(scope: PointTransactionScope, clubId: string, since: string) {
  const rows = await db.pointTransaction.findMany({
    where: {
      AND: [
        scope,
        { clubId, status: 'ACTIVE', amount: { gt: 0 }, workDate: { gte: dateOnlyToDate(since) } },
      ],
    },
    select: {
      amount: true,
      workDate: true,
      committeeId: true,
      committeeMembership: { select: { membershipId: true } },
    },
  });
  return rows.map((row) => ({
    amount: row.amount,
    workDate: row.workDate,
    committeeId: row.committeeId,
    membershipId: row.committeeMembership.membershipId,
  }));
}

/** The latest work date with positive points for each of these members, ever. */
export async function findLastActive(scope: PointTransactionScope, clubId: string) {
  const rows = await db.pointTransaction.groupBy({
    by: ['committeeMembershipId'],
    where: { AND: [scope, { clubId, status: 'ACTIVE', amount: { gt: 0 } }] },
    _max: { workDate: true },
  });
  const owners = await db.committeeMembership.findMany({
    where: { id: { in: rows.map((row) => row.committeeMembershipId) } },
    select: { id: true, membershipId: true },
  });
  const owner = new Map(owners.map((entry) => [entry.id, entry.membershipId]));
  const latest = new Map<string, Date>();
  for (const row of rows) {
    const membershipId = owner.get(row.committeeMembershipId);
    const date = row._max.workDate;
    if (!membershipId || !date) continue;
    const seen = latest.get(membershipId);
    if (!seen || date > seen) latest.set(membershipId, date);
  }
  return latest;
}
