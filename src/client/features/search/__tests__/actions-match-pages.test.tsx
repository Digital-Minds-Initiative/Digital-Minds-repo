// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { meQueryKey, useMe } from '@/client/features/auth';
import { ClubsScreen } from '@/client/features/clubs';
import { MembersPage } from '@/client/features/members';
import { PermissionsScreen } from '@/client/features/permissions';
import { PointsScreen } from '@/client/features/points';
import { QuestsManager } from '@/client/features/quests';
import { StickerStudio } from '@/client/features/wallet';
import type * as ApiClientModule from '@/client/lib/api-client';
import { getMockDb, resetMockDb } from '@/client/mocks/db';
import { server } from '@/client/mocks/node';
import type { Me } from '@/shared/contracts/auth';
import { renderWithProviders } from '@tests/utils/render';

import { searchActions, searchPages, type SearchActionKey } from '../lib/entries';

const actor = vi.hoisted(() => ({ email: '' }));
// MSW does not read `document.cookie` in Node, so the persona goes out as a Cookie header instead.
vi.mock('@/client/lib/api-client', async (importOriginal) => {
  const original = await importOriginal<typeof ApiClientModule>();
  return {
    ...original,
    apiClient: {
      request: (...args: Parameters<typeof original.apiClient.request>) =>
        original
          .createApiClient({ headers: { cookie: `dm-dev-actor=${actor.email}` } })
          .request(...args),
    },
  };
});
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
  usePathname: () => '/dashboard',
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

/** The button (or, for the last two kinds, the tab or section) each action leads to, by its text. */
const PAGES: Record<string, { page: ReactElement; actions: Record<string, SearchActionKey> }> = {
  members: {
    page: <MembersPage title="" description="" />,
    actions: {
      'إضافة عضو': 'addMember',
      'استيراد من ملف': 'importMembers',
      'تصدير Excel': 'exportMembers',
    },
  },
  points: {
    page: <PointsScreen title="" description="" />,
    actions: { 'رصد جماعي': 'bulkPoints', 'رصد على مستوى النادي': 'clubPoints' },
  },
  stickers: {
    page: <StickerStudio />,
    actions: { 'ملصق جديد': 'newSticker', 'رمز جديد': 'claimCodes' },
  },
  quests: { page: <QuestsManager />, actions: { 'مهمة جديدة': 'newQuest' } },
  clubs: {
    page: <ClubsScreen title="" description="" />,
    actions: { 'إضافة نادٍ': 'addClub', 'أنواع العضوية': 'membershipTypes' },
  },
  permissions: {
    page: <PermissionsScreen title="" description="" />,
    actions: {
      'تعيين مسؤول نادي': 'appointOfficer',
      'تعيين مسؤول لجنة': 'appointLead',
      'سجل التغييرات': 'rolesHistory',
    },
  },
};

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
  window.matchMedia ??= (query: string) =>
    ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
});
beforeEach(() => resetMockDb());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

/** The section also asks who is signed in, so `/me` is loaded even on a page that never does. */
function WithMe({ children }: { children: ReactNode }) {
  useMe();
  return children;
}

/** The actions of one page whose button this person really sees, once the page has settled. */
async function buttonsOn({ page, actions }: (typeof PAGES)[string]): Promise<{
  me: Me;
  seen: SearchActionKey[];
}> {
  const { queryClient } = renderWithProviders(<WithMe>{page}</WithMe>);
  await waitFor(() => {
    expect(queryClient.getQueryData(meQueryKey)).toBeDefined();
    expect(queryClient.isFetching()).toBe(0);
  });
  const me = queryClient.getQueryData<Me>(meQueryKey);
  if (!me) throw new Error('/me did not load');
  const seen = Object.entries(actions)
    .filter(([label]) =>
      screen.queryAllByText(label).some((node) => node.closest('button, [role="tab"]') !== null),
    )
    .map(([, key]) => key);
  cleanup();
  return { me, seen };
}

const EVERY_ACTION = Object.values(PAGES).flatMap(({ actions }) => Object.values(actions));
const EVERY_PAGE = [
  'dashboard',
  'profile',
  'members',
  'points',
  'stickers',
  'quests',
  'insights',
  'clubs',
  'permissions',
  'claim',
];
const LEAD_PAGES = ['dashboard', 'profile', 'members', 'points', 'stickers', 'clubs', 'claim'];
const LEAD_ACTIONS: SearchActionKey[] = [
  'addMember',
  'importMembers',
  'exportMembers',
  'bulkPoints',
  'newSticker',
  'claimCodes',
  'membershipTypes',
];

describe('search offers an action exactly when its button is on the page', () => {
  it.each([
    ['a full admin', 'demo-staff-01@uqu.edu.sa', EVERY_PAGE, EVERY_ACTION],
    [
      'a club officer',
      's000000001@st.uqu.edu.sa',
      EVERY_PAGE,
      EVERY_ACTION.filter((key) => key !== 'addClub' && key !== 'appointOfficer'),
    ],
    ['a committee lead', 's000000004@st.uqu.edu.sa', LEAD_PAGES, LEAD_ACTIONS],
  ])(
    '%s',
    async (_who, email, pages, actions) => {
      actor.email = email;
      const seen: SearchActionKey[] = [];
      let me: Me | undefined;
      for (const page of Object.values(PAGES)) {
        const result = await buttonsOn(page);
        me = result.me;
        seen.push(...result.seen);
      }
      if (!me) throw new Error('no page was rendered');
      // What the real pages draw, what search offers, and what this role is meant to have.
      expect(seen).toEqual(actions);
      expect(searchActions(me).map(({ action }) => action)).toEqual(seen);
      expect(searchPages(me).map(({ key }) => key)).toEqual(pages);
    },
    60_000,
  );

  it('a plain member: no action, and only the pages open to them', async () => {
    actor.email = 's000000011@st.uqu.edu.sa';
    const { queryClient } = renderWithProviders(<WithMe>{null}</WithMe>);
    await waitFor(() => expect(queryClient.getQueryData(meQueryKey)).toBeDefined());
    const me = queryClient.getQueryData<Me>(meQueryKey);
    if (!me) throw new Error('/me did not load');
    expect(me.access.canAccessDashboard).toBe(false);
    expect(searchActions(me)).toEqual([]);
    expect(searchPages(me).map(({ key }) => key)).toEqual(['dashboard', 'profile', 'claim']);
  });
});

describe('someone with a different role in each club', () => {
  it('leads in one club and runs another: every action has its button, once that club is picked', async () => {
    // عبدالرحمن is in both demo clubs; here he runs نادي طويق and leads لجنة البرمجة in the other.
    actor.email = 's000000007@st.uqu.edu.sa';
    const db = getMockDb();
    const user = [...db.users].find(({ uniEmail }) => uniEmail === actor.email);
    const run = db.clubs.find(({ name }) => name === 'نادي طويق');
    for (const membership of db.memberships.filter(({ userId }) => userId === user?.id)) {
      if (membership.clubId === run?.id) membership.role = 'CLUB_OFFICER';
      else for (const committee of membership.committees) committee.role = 'LEAD';
    }

    let me: Me | undefined;
    const missing: SearchActionKey[] = [];
    for (const page of Object.values(PAGES)) {
      const result = await buttonsOn(page);
      me = result.me;
      const offered = searchActions(me).map(({ action }) => action);
      missing.push(
        ...Object.values(page.actions).filter(
          (key) => offered.includes(key) !== result.seen.includes(key),
        ),
      );
    }
    // The points page opens on the committee he leads, where club-wide entry is not his…
    expect(missing).toEqual(['clubPoints']);

    // …and draws the button as soon as he picks a committee of the club he runs.
    renderWithProviders(<PointsScreen title="" description="" />);
    const pointer = userEvent.setup();
    await pointer.click(await screen.findByRole('combobox', { name: 'اللجنة' }));
    const list = await screen.findByRole('listbox');
    await pointer.click(within(list).getAllByRole('option', { name: /طويق/ })[0] ?? list);
    expect(await screen.findByRole('button', { name: 'رصد على مستوى النادي' })).toBeTruthy();
  });
});

describe('an action needs something to act on', () => {
  const CLUB = { id: '0192d000-0000-7000-8000-00000000000a', name: 'نادي أ', slug: 'a' };
  const admin = (clubs: Me['access']['clubs']): Me => ({
    user: {
      id: '0192d000-0000-7000-8000-0000000000e1',
      fullName: 'شخص',
      uniEmail: 'demo-staff-01@uqu.edu.sa',
      isFullAdmin: true,
    },
    memberships: [],
    access: { canAccessDashboard: true, canManageClubs: true, clubs, committees: [] },
  });
  const offered = (me: Me) => searchActions(me).map(({ action }) => action);

  it('a club without committees has no points to record and no lead to appoint', () => {
    const keys = offered(admin([{ ...CLUB, canManage: true }]));
    expect(keys).toEqual(expect.arrayContaining(['appointOfficer', 'newSticker', 'newQuest']));
    expect(keys).not.toContain('bulkPoints');
    expect(keys).not.toContain('clubPoints');
    expect(keys).not.toContain('appointLead');
  });

  it('with no club at all, an admin can only add one', () => {
    expect(offered(admin([]))).toEqual(['exportMembers', 'addClub']);
  });
});
