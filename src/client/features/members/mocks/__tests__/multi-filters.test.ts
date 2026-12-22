import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { ApiError, createApiClient } from '@/client/lib/api-client';
import { getMockDb } from '@/client/mocks/db';
import { server } from '@/client/mocks/node';
import { DEV_ACTOR_COOKIE } from '@/shared/contracts/auth';
import { listMembersEndpoint, type ListMembersQueryInput } from '@/shared/contracts/members';

/*
 * Several values in one filter on mocks, held to the server's rules (docs/adr/0020): OR inside a
 * filter, AND between filters, every committee checked, and points that follow one committee only.
 */

const as = (email: string) =>
  createApiClient({
    baseUrl: 'http://localhost:3000',
    headers: { cookie: `${DEV_ACTOR_COOKIE}=${encodeURIComponent(email)}` },
  });
/** README "Seeded accounts": سارة is an officer of the Computing club. */
const officer = as('s000000001@st.uqu.edu.sa');

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const admin = () => {
  const user = getMockDb().users.find((person) => person.isFullAdmin);
  if (!user) throw new Error('The demo dataset has no full admin.');
  return as(user.uniEmail);
};
const list = (client: ReturnType<typeof as>, query: ListMembersQueryInput) =>
  client.request(listMembersEndpoint, { query: { pageSize: 100, ...query } });
const refusal = async (request: Promise<unknown>) => {
  const error: unknown = await request.catch((caught: unknown) => caught);
  if (!(error instanceof ApiError)) throw new Error('The request was not refused.');
  return error;
};
const idsOf = (page: { items: Array<{ id: string }> }) => page.items.map((item) => item.id).sort();

/** The officer's club, two of its committees with members, and a committee of another club. */
async function world() {
  const all = await list(officer, {});
  const clubId = all.items[0]?.club.id ?? '';
  const [first, second] = [
    ...new Set(all.items.flatMap((member) => member.committees.map((c) => c.id))),
  ];
  const elsewhere = getMockDb().committees.find((committee) => committee.clubId !== clubId);
  if (!first || !second || !elsewhere) throw new Error('The demo dataset is too small.');
  return { all, clubId, first, second, elsewhere };
}

describe('several values in one filter on mocks', () => {
  it('ORs committees and ANDs them with the roles', async () => {
    const { all, first, second } = await world();
    const inEither = all.items.filter((m) =>
      m.committees.some((c) => c.id === first || c.id === second),
    );
    const both = await list(officer, { committeeId: [first, second] });
    expect(idsOf(both)).toEqual(idsOf({ items: inEither }));

    const leadsOrOfficers = await list(officer, {
      committeeId: [first, second],
      role: ['CLUB_OFFICER', 'COMMITTEE_LEAD'],
    });
    expect(leadsOrOfficers.total).toBeGreaterThan(0);
    expect(idsOf(leadsOrOfficers)).toEqual(
      idsOf({
        items: inEither.filter(
          (m) => m.role === 'CLUB_OFFICER' || m.committees.some((c) => c.role === 'LEAD'),
        ),
      }),
    );
  });

  it('ORs a recorded gender with none recorded', async () => {
    const { all } = await world();
    const page = await list(officer, { gender: ['FEMALE', 'UNSPECIFIED'] });
    expect(idsOf(page)).toEqual(
      idsOf({ items: all.items.filter((m) => m.profile.gender !== 'MALE') }),
    );
  });

  it('shows one committee’s points for one, and the usual total for several', async () => {
    const { all, first, second } = await world();
    const one = await list(officer, { committeeId: [first] });
    expect(one.pointsBasis.committee?.id).toBe(first);
    for (const member of one.items) {
      expect(member.points).toBe(member.committees.find((c) => c.id === first)?.points);
    }

    const both = await list(officer, { committeeId: [first, second], sort: 'points' });
    expect(both.pointsBasis.committee).toBeNull();
    const totals = new Map(all.items.map((member) => [member.id, member.points]));
    for (const member of both.items) expect(member.points).toBe(totals.get(member.id));
    const shown = both.items.map((member) => member.points);
    expect(shown).toEqual([...shown].sort((a, b) => b - a));
  });

  it('refuses the request when one of the committees is out of reach', async () => {
    const { first, elsewhere } = await world();
    const error = await refusal(list(officer, { committeeId: [first, elsewhere.id] }));
    expect(error.status).toBe(404);
  });

  it('takes committees of several clubs, unless a club was asked for', async () => {
    const { clubId, first, elsewhere } = await world();
    const page = await list(admin(), { committeeId: [first, elsewhere.id] });
    expect(new Set(page.items.map((member) => member.club.id)).size).toBe(2);
    const error = await refusal(list(admin(), { clubId, committeeId: [first, elsewhere.id] }));
    expect(error.details.issues?.[0]?.code).toBe('committee_not_in_club');
  });
});
