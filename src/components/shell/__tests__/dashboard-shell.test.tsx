// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  createContext,
  startTransition,
  Suspense,
  use,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ApiClientModule from '@/client/lib/api-client';
import type { Me } from '@/shared/contracts/auth';
import { renderWithProviders } from '@tests/utils/render';

import { DashboardShell } from '../dashboard-shell';

/*
 * The address the way Next.js holds it: a navigation puts a promise in the router's state inside a
 * transition, and `usePathname` keeps the old page until the new one arrives. A newer navigation
 * replaces one still on its way. `land` is the page arriving.
 */
type Address = string | Promise<string>;
const AddressContext = createContext<Address>('');
const router = vi.hoisted(() => ({
  go: (_href: string) => {},
  back: (_href: string) => {},
  land: {} as Record<string, () => void>,
}));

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
    clubs: [
      { id: '0192d000-0000-7000-8000-00000000000a', name: 'نادي أ', slug: 'a', canManage: true },
    ],
    committees: [],
  },
};

vi.mock('@/client/lib/api-client', async (importOriginal) => {
  const original = await importOriginal<typeof ApiClientModule>();
  return {
    ...original,
    apiClient: {
      request: (endpoint: { path: string }) =>
        endpoint.path.endsWith('/me') ? Promise.resolve(ME) : new Promise(() => {}),
    },
  };
});
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
  usePathname: () => {
    const address = use(AddressContext);
    return typeof address === 'string' ? address : use(address);
  },
  // Like next/link: `onNavigate`, then the navigation, unless the click opens a new tab.
  Link: ({
    href = '',
    prefetch,
    onNavigate,
    ...props
  }: ComponentProps<'a'> & { prefetch?: boolean; onNavigate?: () => void }) => (
    <a
      href={href}
      data-prefetch={prefetch}
      {...props}
      onClick={(event) => {
        event.preventDefault();
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        onNavigate?.();
        router.go(href);
      }}
    />
  ),
}));

function Router({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<Address>('/dashboard');
  useEffect(() => {
    router.go = (href) => {
      const arrival = new Promise<string>((resolve) => {
        router.land[href] = () => resolve(href);
      });
      startTransition(() => setAddress(arrival));
    };
    router.back = (href) => startTransition(() => setAddress(href));
  }, []);
  return (
    <AddressContext value={address}>
      <Suspense>{children}</Suspense>
    </AddressContext>
  );
}

async function openShell() {
  renderWithProviders(
    <Router>
      <DashboardShell>
        <p>المحتوى</p>
      </DashboardShell>
    </Router>,
  );
  await screen.findByText('المحتوى');
}

const sidebar = () => within(document.getElementById('dashboard-sidebar') as HTMLElement);
const marked = (area: Pick<typeof screen, 'getAllByRole'>) =>
  area.getAllByRole('link', { current: 'page' }).map((link) => link.textContent);
/** Waits as `user.click` does not: the page being opened suspends inside the click. */
const click = (element: HTMLElement, init?: MouseEventInit) =>
  act(async () => void fireEvent.click(element, init));
const land = (href: string) => act(async () => router.land[href]?.());

// jsdom has no ResizeObserver (the tooltips) and no matchMedia (the theme toggle).
beforeAll(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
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
beforeEach(() => {
  router.land = {};
});

describe('DashboardShell — a click in the sidebar', () => {
  it('marks the clicked section, and only it, before its page arrives', async () => {
    await openShell();
    expect(marked(sidebar())).toEqual(['الرئيسية']);
    await click(sidebar().getByRole('link', { name: 'النقاط' }));
    expect(marked(sidebar())).toEqual(['النقاط']);
    await land('/dashboard/points');
    expect(marked(sidebar())).toEqual(['النقاط']);
  });

  it('follows the last click when a second one is made meanwhile', async () => {
    await openShell();
    await click(sidebar().getByRole('link', { name: 'النقاط' }));
    await click(sidebar().getByRole('link', { name: 'الأعضاء' }));
    expect(marked(sidebar())).toEqual(['الأعضاء']);
    await land('/dashboard/members');
    expect(marked(sidebar())).toEqual(['الأعضاء']);
  });

  it('fetches no page ahead while one is being opened, then goes on', async () => {
    await openShell();
    const ahead = () =>
      sidebar()
        .getAllByRole('link')
        .filter((link) => link.dataset['prefetch'] === 'true').length;
    const all = ahead();
    expect(all).toBeGreaterThan(1);
    await click(sidebar().getByRole('link', { name: 'النقاط' }));
    expect(ahead()).toBe(0);
    await land('/dashboard/points');
    expect(ahead()).toBe(all);
  });

  it('gives the address the last word when the back button takes over', async () => {
    await openShell();
    await click(sidebar().getByRole('link', { name: 'النقاط' }));
    await act(async () => router.back('/dashboard'));
    expect(marked(sidebar())).toEqual(['الرئيسية']);
  });

  it('marks nothing new for a click that opens a new tab', async () => {
    await openShell();
    await click(sidebar().getByRole('link', { name: 'النقاط' }), { ctrlKey: true });
    expect(marked(sidebar())).toEqual(['الرئيسية']);
  });
});

describe('DashboardShell — the phone menu', () => {
  async function openMenu() {
    await openShell();
    await click(screen.getByRole('button', { name: 'فتح القائمة' }));
    return within(await screen.findByRole('dialog'));
  }

  it('stays open with the tapped section marked until the page arrives', async () => {
    const menu = await openMenu();
    await click(menu.getByRole('link', { name: 'النقاط' }));
    expect(marked(menu)).toEqual(['النقاط']);
    await land('/dashboard/points');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes at once when the tapped section is the page already open', async () => {
    const menu = await openMenu();
    await click(menu.getByRole('link', { name: 'الرئيسية' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  // jsdom does not scroll: this only keeps the rule that stops the page moving on close.
  it('returns the focus to a header that takes off the page’s scroll padding', async () => {
    await openShell();
    expect(screen.getByRole('banner').className).toContain('**:-scroll-mt-24');
  });

  it('does not open again on returning to the page it was opened on', async () => {
    const menu = await openMenu();
    await click(menu.getByRole('link', { name: 'النقاط' }));
    await land('/dashboard/points');
    await act(async () => router.back('/dashboard'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
