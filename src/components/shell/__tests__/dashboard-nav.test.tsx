// @vitest-environment jsdom
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { meQueryKey } from '@/client/features/auth';
import type * as ApiClientModule from '@/client/lib/api-client';
import type { Me } from '@/shared/contracts/auth';
import { renderWithProviders } from '@tests/utils/render';

import { DashboardNav } from '../dashboard-nav';

const api = vi.hoisted(() => ({ me: undefined as unknown }));
const route = vi.hoisted(() => ({ pathname: '/dashboard' }));
vi.mock('@/client/lib/api-client', async (importOriginal) => {
  const original = await importOriginal<typeof ApiClientModule>();
  return {
    ...original,
    // Pending for ever until a test sets who is signed in.
    apiClient: { request: () => (api.me ? Promise.resolve(api.me) : new Promise(() => {})) },
  };
});
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
  usePathname: () => route.pathname,
  Link: ({
    prefetch,
    onNavigate: _onNavigate,
    ...props
  }: ComponentProps<'a'> & { prefetch?: boolean; onNavigate?: () => void }) => (
    <a data-prefetch={prefetch} {...props} />
  ),
}));

const CLUB = { id: '0192d000-0000-7000-8000-00000000000a', name: 'نادي أ', slug: 'a' };
const COMMITTEE = { id: '0192d000-0000-7000-8000-0000000000a1', name: 'لجنة أ1' };

function person({
  isFullAdmin = false,
  canManage = false,
  leads = false,
}: { isFullAdmin?: boolean; canManage?: boolean; leads?: boolean } = {}): Me {
  const canAccessDashboard = isFullAdmin || canManage || leads;
  return {
    user: {
      id: '0192d000-0000-7000-8000-0000000000e1',
      fullName: 'شخص',
      uniEmail: 's000000099@st.uqu.edu.sa',
      isFullAdmin,
    },
    memberships: isFullAdmin
      ? []
      : [
          {
            club: CLUB,
            role: canManage ? 'CLUB_OFFICER' : 'MEMBER',
            membershipType: { id: '0192d000-0000-7000-8000-0000000000f1', name: 'عضو' },
            committees: [{ ...COMMITTEE, role: leads ? 'LEAD' : 'MEMBER' }],
          },
        ],
    access: {
      canAccessDashboard,
      canManageClubs: isFullAdmin,
      clubs: canAccessDashboard ? [{ ...CLUB, canManage: canManage || isFullAdmin }] : [],
      committees: canAccessDashboard ? [{ ...COMMITTEE, clubId: CLUB.id }] : [],
    },
  };
}

const EVERY_SECTION = [
  'الرئيسية',
  'الملف الشخصي',
  'الأعضاء',
  'النقاط',
  'استوديو الملصقات',
  'المهام',
  'نظرة على النادي',
  'الأندية واللجان',
  'الصلاحيات',
];

const listed = () => screen.getAllByRole('link').map((link) => link.textContent);

/** The group names in order, whether they are drawn as headings or only named (the rail). */
const groups = () =>
  screen
    .getAllByRole('list')
    .map((list) => {
      const heading = list.getAttribute('aria-labelledby');
      return heading
        ? document.getElementById(heading)?.textContent
        : list.getAttribute('aria-label');
    })
    .filter(Boolean);

const EVERY_GROUP = ['الأعضاء والنقاط', 'التحفيز', 'الإدارة'];

// jsdom has no ResizeObserver, which the tooltip measures itself with.
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterAll(() => vi.unstubAllGlobals());

afterEach(() => {
  api.me = undefined;
  route.pathname = '/dashboard';
});

describe('DashboardNav — only the sections a person can open', () => {
  it.each([
    ['a full admin', person({ isFullAdmin: true }), EVERY_SECTION],
    ['a club officer', person({ canManage: true }), EVERY_SECTION],
    [
      'a committee lead',
      person({ leads: true }),
      ['الرئيسية', 'الملف الشخصي', 'الأعضاء', 'النقاط', 'استوديو الملصقات', 'الأندية واللجان'],
    ],
    ['a member with no role', person(), ['الرئيسية', 'الملف الشخصي']],
  ])('%s', async (_who, me, expected) => {
    api.me = me;
    const { queryClient } = renderWithProviders(<DashboardNav />);
    await vi.waitFor(() => expect(queryClient.getQueryData(meQueryKey)).toEqual(me));
    await vi.waitFor(() => expect(listed()).toEqual(expected));
  });

  it('lists every section until /me has loaded', () => {
    renderWithProviders(<DashboardNav />);
    expect(listed()).toEqual(EVERY_SECTION);
  });
});

describe('DashboardNav — pages fetched ahead', () => {
  const ahead = () =>
    screen
      .getAllByRole('link')
      .filter((link) => link.dataset['prefetch'] === 'true')
      .map((link) => link.textContent);

  it('are none until /me says which ones the person can open, then exactly those', async () => {
    const { queryClient } = renderWithProviders(<DashboardNav />);
    expect(ahead()).toEqual([]);
    act(() => void queryClient.setQueryData(meQueryKey, person()));
    await vi.waitFor(() => expect(ahead()).toEqual(['الرئيسية', 'الملف الشخصي']));
  });
});

describe('DashboardNav — groups', () => {
  it('starts with the home page and the profile, without a heading', () => {
    renderWithProviders(<DashboardNav />);
    const [personal] = screen.getAllByRole('list');
    if (!personal) throw new Error('no list');
    expect(personal.getAttribute('aria-label')).toBeNull();
    expect(personal.getAttribute('aria-labelledby')).toBeNull();
    expect(
      within(personal)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['الرئيسية', 'الملف الشخصي']);
  });

  it.each([
    ['a club officer', person({ canManage: true }), EVERY_GROUP],
    ['a committee lead', person({ leads: true }), EVERY_GROUP],
    ['a member with no role', person(), []],
  ])('%s sees only headings that have something under them', async (_who, me, expected) => {
    api.me = me;
    renderWithProviders(<DashboardNav />);
    await vi.waitFor(() => expect(groups()).toEqual(expected));
    for (const list of screen.getAllByRole('list')) {
      expect(within(list).getAllByRole('link').length).toBeGreaterThan(0);
    }
  });

  it('puts each section under its own heading', () => {
    renderWithProviders(<DashboardNav />);
    const under = (name: string) =>
      within(screen.getByRole('list', { name }))
        .getAllByRole('link')
        .map((link) => link.textContent);
    expect(under('الأعضاء والنقاط')).toEqual(['الأعضاء', 'النقاط']);
    expect(under('التحفيز')).toEqual(['استوديو الملصقات', 'المهام']);
    expect(under('الإدارة')).toEqual(['نظرة على النادي', 'الأندية واللجان', 'الصلاحيات']);
  });
});

describe('DashboardNav — the current page', () => {
  it('is the only one marked', () => {
    route.pathname = '/dashboard/stickers';
    const { container } = renderWithProviders(<DashboardNav />);
    const current = screen.getByRole('link', { current: 'page' });
    expect(current.textContent).toBe('استوديو الملصقات');
    const markers = container.querySelectorAll('[data-slot="active-marker"]');
    expect(markers).toHaveLength(1);
    expect(current.contains(markers[0] ?? null)).toBe(true);
  });
});

describe('DashboardNav — the collapsed rail', () => {
  it('separates the groups with lines, and keeps every name for screen readers', () => {
    const { container } = renderWithProviders(<DashboardNav collapsed />);
    expect(container.querySelectorAll('[data-slot="nav-separator"]')).toHaveLength(3);
    expect(screen.queryByText('التحفيز')).toBeNull();
    expect(groups()).toEqual(EVERY_GROUP);
    expect(listed()).toEqual(EVERY_SECTION);
  });

  it('has no line for a group the person has nothing in', async () => {
    api.me = person();
    const { container } = renderWithProviders(<DashboardNav collapsed />);
    await vi.waitFor(() => expect(listed()).toEqual(['الرئيسية', 'الملف الشخصي']));
    expect(container.querySelector('[data-slot="nav-separator"]')).toBeNull();
  });

  it('shows the name of a page as a tooltip', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DashboardNav collapsed />);
    await user.tab();
    expect((await screen.findByRole('tooltip')).textContent).toBe('الرئيسية');
  });
});
