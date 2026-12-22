// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PageTransition } from '@/components/patterns/page-transition';
import { onRouterTransitionStart } from '@/instrumentation-client';
import { renderWithProviders } from '@tests/utils/render';

import {
  PAGE_TRANSITION_FADE_MS,
  PAGE_TRANSITION_GIVE_UP_MS,
  PAGE_TRANSITION_MIN_MS,
  usePageTransition,
} from '../page-transition';

const url = vi.hoisted(() => ({ pathname: '/dashboard' }));
vi.mock('@/i18n/navigation', () => ({ usePathname: () => url.pathname }));

function ContentArea() {
  return <PageTransition phase={usePageTransition()} />;
}

/** The dashboard, open on one page. `arrive` puts another page on screen. */
function openDashboard(pathname = '/dashboard') {
  url.pathname = pathname;
  const { rerender, unmount } = renderWithProviders(<ContentArea />);
  return {
    unmount,
    arrive: (next: string) => {
      url.pathname = next;
      rerender(<ContentArea />);
    },
  };
}

function navigate(href: string): void {
  act(() => {
    onRouterTransitionStart(href);
  });
}
function wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}
const shown = () => screen.queryByText('صبر') !== null;
const fading = () =>
  document.querySelector('[data-slot="page-transition"]')?.classList.contains('opacity-0') ?? false;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the page transition screen — appearing', () => {
  it('shows as soon as another dashboard page is asked for, announced as a status', () => {
    openDashboard();
    expect(screen.getByRole('status').textContent).toBe('');
    navigate('/dashboard/points');
    expect(shown()).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('جارٍ تحميل الصفحة');
  });

  it('shows for back and forward, which give a full address', () => {
    openDashboard('/dashboard/points');
    navigate(`${window.location.origin}/dashboard/members?page=2`);
    expect(shown()).toBe(true);
  });

  it('does not show on the first load', () => {
    navigate('/dashboard');
    openDashboard();
    expect(shown()).toBe(false);
  });

  it.each([
    ['the page already open', '/dashboard/members'],
    ['the page already open, with its locale', '/ar/dashboard/members'],
    ['a filter, a search or another page of the list', '/dashboard/members?q=sara&page=2'],
    ['a query alone', '?q=sara'],
    ['a place in the page', '#main'],
    ['a page outside the dashboard', '/login'],
    ['another site', 'https://example.com/dashboard/points'],
  ])('does not show for %s', (_what, href) => {
    openDashboard('/dashboard/members');
    navigate(href);
    expect(shown()).toBe(false);
  });
});

describe('the page transition screen — disappearing', () => {
  it('stays its shortest time on a fast page, then fades out', () => {
    const { arrive } = openDashboard();
    navigate('/dashboard/points');
    arrive('/dashboard/points');
    wait(PAGE_TRANSITION_MIN_MS - 1);
    expect(shown()).toBe(true);
    expect(fading()).toBe(false);
    wait(1);
    expect(fading()).toBe(true);
    wait(PAGE_TRANSITION_FADE_MS);
    expect(shown()).toBe(false);
  });

  it('waits for a slow page, then goes at once', () => {
    const { arrive } = openDashboard();
    navigate('/dashboard/points');
    wait(5000);
    expect(shown()).toBe(true);
    expect(fading()).toBe(false);
    arrive('/dashboard/points');
    expect(fading()).toBe(true);
    wait(PAGE_TRANSITION_FADE_MS);
    expect(shown()).toBe(false);
  });

  it('gives the page back when the navigation never arrives', () => {
    openDashboard();
    navigate('/dashboard/points');
    wait(PAGE_TRANSITION_GIVE_UP_MS);
    wait(PAGE_TRANSITION_FADE_MS);
    expect(shown()).toBe(false);
  });

  it('ends when the navigation lands on a different page (a redirect)', () => {
    const { arrive } = openDashboard();
    navigate('/dashboard/points');
    arrive('/dashboard/profile');
    wait(PAGE_TRANSITION_MIN_MS);
    wait(PAGE_TRANSITION_FADE_MS);
    expect(shown()).toBe(false);
  });

  it('waits for the last of several quick clicks', () => {
    const { arrive } = openDashboard();
    navigate('/dashboard/points');
    navigate('/dashboard/clubs');
    navigate('/dashboard/members');
    wait(1000);
    // A page a later click replaced arrives late: not the one being waited for.
    arrive('/dashboard/points');
    wait(1000);
    expect(shown()).toBe(true);
    expect(fading()).toBe(false);
    arrive('/dashboard/members');
    wait(PAGE_TRANSITION_FADE_MS);
    expect(shown()).toBe(false);
  });

  it('ends when the person clicks back onto the page still open', () => {
    openDashboard('/dashboard/members');
    navigate('/dashboard/points');
    navigate('/dashboard/members');
    wait(PAGE_TRANSITION_MIN_MS);
    wait(PAGE_TRANSITION_FADE_MS);
    expect(shown()).toBe(false);
  });

  it('comes back in full when a new navigation starts while it fades', () => {
    const { arrive } = openDashboard();
    navigate('/dashboard/points');
    arrive('/dashboard/points');
    wait(PAGE_TRANSITION_MIN_MS);
    expect(fading()).toBe(true);
    navigate('/dashboard/clubs');
    wait(PAGE_TRANSITION_FADE_MS);
    expect(shown()).toBe(true);
    expect(fading()).toBe(false);
  });

  it('does not survive leaving the dashboard', () => {
    const { unmount } = openDashboard();
    navigate('/dashboard/points');
    unmount();
    openDashboard();
    expect(shown()).toBe(false);
  });
});

describe('the page transition screen — motion', () => {
  it('moves the diamond only where motion is welcome', () => {
    openDashboard();
    navigate('/dashboard/points');
    const cells = [...document.querySelectorAll('svg rect')];
    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) {
      expect(cell.getAttribute('class')).toBe('motion-safe:animate-cell-wave');
    }
  });
});
