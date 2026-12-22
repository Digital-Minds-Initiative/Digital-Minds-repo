// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type * as ApiClientModule from '@/client/lib/api-client';
import type { Me } from '@/shared/contracts/auth';
import type { Insights } from '@/shared/contracts/insights';
import { renderWithProviders } from '@tests/utils/render';

import { ClubInsights } from '../club-insights';

const CLUB = { id: '0192d000-0000-7000-8000-00000000000a', name: 'نادي أ', slug: 'a' };

const ME: Me = {
  user: {
    id: '0192d000-0000-7000-8000-0000000000e1',
    fullName: 'شخص',
    uniEmail: 's000000099@st.uqu.edu.sa',
    isFullAdmin: true,
  },
  memberships: [],
  access: {
    canAccessDashboard: true,
    canManageClubs: true,
    clubs: [{ ...CLUB, canManage: true }],
    committees: [],
  },
};

const WEEKS: Insights['weeks'] = [
  { startsOn: '2026-11-15', points: 0, activeMembers: 0 },
  { startsOn: '2026-11-22', points: 333, activeMembers: 4 },
  { startsOn: '2026-11-29', points: 666, activeMembers: 9 },
];

const INSIGHTS: Insights = {
  club: { id: CLUB.id, name: CLUB.name },
  weeks: WEEKS,
  committees: [],
  members: { total: 25, joinedLast30Days: 4, quiet: 21 },
  quietMembers: [],
};

const asked = vi.hoisted(() => ({ clubs: [] as string[] }));
vi.mock('@/client/lib/api-client', async (importOriginal) => {
  const original = await importOriginal<typeof ApiClientModule>();
  return {
    ...original,
    apiClient: {
      request: (endpoint: { path: string }, input: { params?: { clubId: string } }) => {
        if (!endpoint.path.includes('insights')) return Promise.resolve(ME);
        if (input.params) asked.clubs.push(input.params.clubId);
        return Promise.resolve(INSIGHTS);
      },
    },
  };
});

vi.mock('next/navigation', () => import('@tests/utils/address'));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
  usePathname: () => '/dashboard/insights',
  Link: 'a',
}));

describe('ClubInsights — the club in the address', () => {
  it('is asked for only when it is one the person manages', async () => {
    window.history.replaceState(null, '', '?clubId=0192d000-0000-7000-8000-0000000000ff');
    renderWithProviders(<ClubInsights />);
    await screen.findByText('النقاط الممنوحة كل أسبوع');
    expect(asked.clubs).toEqual([CLUB.id]);
  });
});

describe('ClubInsights — the weekly bars', () => {
  it('draws each bar against the tallest, and keeps its date outside the bar area', async () => {
    const { container } = renderWithProviders(<ClubInsights />);
    await screen.findByText('النقاط الممنوحة كل أسبوع');
    const bars = [...container.querySelectorAll<HTMLElement>('[data-slot="week-bar"]')];
    expect(bars.map((bar) => bar.style.height)).toEqual(['0%', '50%', '100%']);
    // A date in the bars' own column is squeezed by the tallest bar, which then stands lower.
    for (const label of container.querySelectorAll('[data-slot="week-label"]')) {
      expect(label.parentElement?.tagName).toBe('LI');
    }
    for (const bar of bars) expect(bar.parentElement?.tagName).not.toBe('LI');
  });

  it('writes the periods with Western digits', async () => {
    renderWithProviders(<ClubInsights />);
    expect(await screen.findByText('انضموا خلال 30 يوماً')).toBeTruthy();
    expect(screen.getByText('بلا نقاط منذ 30 يوماً')).toBeTruthy();
    expect(screen.getByText('آخر 8 أسابيع، من الأحد إلى السبت.')).toBeTruthy();
  });
});
