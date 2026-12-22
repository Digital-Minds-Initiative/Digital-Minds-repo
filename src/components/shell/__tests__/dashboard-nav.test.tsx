// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { meQueryKey } from '@/client/features/auth';
import type * as ApiClientModule from '@/client/lib/api-client';
import type { Me } from '@/shared/contracts/auth';
import { renderWithProviders } from '@tests/utils/render';

import { DashboardNav } from '../dashboard-nav';

const api = vi.hoisted(() => ({ me: undefined as unknown }));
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
  usePathname: () => '/dashboard',
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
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

afterEach(() => {
  api.me = undefined;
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
