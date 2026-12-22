// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { meQueryKey } from '@/client/features/auth';
import type * as ApiClientModule from '@/client/lib/api-client';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import type { Me } from '@/shared/contracts/auth';
import { renderWithProviders } from '@tests/utils/render';

import { GlobalSearch } from '../global-search';

interface Call {
  path: string;
  query: { q?: string; pageSize?: number } | undefined;
}
const api = vi.hoisted(() => ({
  me: undefined as unknown,
  calls: [] as unknown[],
  members: (() => Promise.resolve(undefined)) as (q: string) => Promise<unknown>,
}));
const push = vi.hoisted(() => vi.fn());
const route = vi.hoisted(() => ({ pathname: '/dashboard' }));

vi.mock('@/client/lib/api-client', async (importOriginal) => {
  const original = await importOriginal<typeof ApiClientModule>();
  return {
    ...original,
    apiClient: {
      request: (endpoint: { path: string }, input?: { query?: Call['query'] }) => {
        if (endpoint.path.endsWith('/me')) {
          if (api.me instanceof Error) return Promise.reject(api.me);
          return api.me ? Promise.resolve(api.me) : new Promise(() => {});
        }
        api.calls.push({ path: endpoint.path, query: input?.query });
        return api.members(input?.query?.q ?? '');
      },
    },
  };
});
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push, back: vi.fn() }),
  usePathname: () => route.pathname,
  Link: ({
    href,
    onNavigate,
    prefetch: _prefetch,
    ...props
  }: ComponentProps<'a'> & {
    prefetch?: boolean;
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        // Like next/link: not for a click that opens a new tab.
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
          onNavigate?.({ preventDefault: () => {} });
        }
      }}
      {...props}
    />
  ),
}));

const CLUB = { id: '0192d000-0000-7000-8000-00000000000a', name: 'نادي الحاسبات', slug: 'a' };
const COMMITTEE = { id: '0192d000-0000-7000-8000-0000000000a1', name: 'لجنة البرمجة' };

function person(role: 'officer' | 'member'): Me {
  const officer = role === 'officer';
  return {
    user: {
      id: '0192d000-0000-7000-8000-0000000000e1',
      fullName: 'شخص',
      uniEmail: 's000000099@st.uqu.edu.sa',
      isFullAdmin: false,
    },
    memberships: [
      {
        club: CLUB,
        role: officer ? 'CLUB_OFFICER' : 'MEMBER',
        membershipType: { id: '0192d000-0000-7000-8000-0000000000f1', name: 'عضو' },
        committees: [{ ...COMMITTEE, role: 'MEMBER' }],
      },
    ],
    access: {
      canAccessDashboard: officer,
      canManageClubs: false,
      // A plain member's scope is empty; it is filled here to prove that search does not rely on it.
      clubs: [{ ...CLUB, canManage: officer }],
      committees: [{ ...COMMITTEE, clubId: CLUB.id }],
    },
  };
}

const EMAIL = 'private.person@example.com';
const page = (...names: string[]) => ({
  items: names.map((fullName, index) => ({
    id: `0192d000-0000-7000-8000-0000000001${String(index).padStart(2, '0')}`,
    user: { id: `u${index}`, fullName, uniEmail: EMAIL, isRegistered: true },
    club: CLUB,
  })),
  total: names.length,
});

const field = () => screen.getByRole('combobox', { name: 'البحث في لوحة التحكم' });
const options = () => screen.queryAllByRole('option').map((option) => option.textContent);
const activeText = () => {
  const id = field().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent : null;
};
const calls = () => api.calls as Call[];

/** Renders the search for someone whose `/me` has loaded. */
async function renderFor(role: 'officer' | 'member') {
  api.me = person(role);
  const { queryClient } = renderWithProviders(<GlobalSearch />);
  await waitFor(() => expect(queryClient.getQueryData(meQueryKey)).toBeDefined());
  return userEvent.setup();
}

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {};
});
beforeEach(() => {
  api.members = () => Promise.resolve(page());
});
afterEach(() => {
  api.me = undefined;
  api.calls = [];
  push.mockReset();
  route.pathname = '/dashboard';
  window.history.replaceState(null, '', '/');
});

describe('GlobalSearch — what each person can find', () => {
  it('offers nothing before /me has loaded, and asks the server nothing', async () => {
    renderWithProviders(<GlobalSearch />);
    await userEvent.type(field(), 'الأعضاء');
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(options()).toEqual([]);
    expect(screen.getByRole('status').textContent).toBe('جارٍ البحث…');
    expect(calls()).toEqual([]);
  });

  it('is not there when signed out', async () => {
    api.me = new Error('401');
    renderWithProviders(<GlobalSearch />);
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull(), { timeout: 8000 });
  });

  it('a plain member finds only their own pages, and no member request is sent', async () => {
    const user = await renderFor('member');
    await user.type(field(), 'ال');
    expect(options()).toEqual(['الرئيسية', 'الملف الشخصي', 'استلام ملصق']);
    for (const query of ['الأعضاء', 'إضافة عضو', 'نادي الحاسبات', 'لجنة البرمجة', 'الصلاحيات']) {
      await user.clear(field());
      await user.type(field(), query);
      expect(options()).toEqual([]);
    }
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(calls()).toEqual([]);
  });

  it('an officer finds pages, actions, clubs, committees and members, each with its link', async () => {
    api.members = () => Promise.resolve(page('لجين البرماوي'));
    const user = await renderFor('officer');
    const linkOf = async (name: string | RegExp) =>
      (await screen.findByRole('option', { name })).getAttribute('href');

    await user.type(field(), 'نادي');
    expect(await linkOf(/^نادي الحاسبات/)).toBe(`/dashboard/members?clubId=${CLUB.id}`);
    expect(await linkOf('نظرة على النادي')).toBe('/dashboard/insights');
    expect(await linkOf(/^رصد على مستوى النادي/)).toBe('/dashboard/points');

    await user.clear(field());
    await user.type(field(), 'برم');
    expect(await linkOf(/^لجنة البرمجة/)).toBe(`/dashboard/members?committeeId=${COMMITTEE.id}`);
    const link = await linkOf(/^لجين البرماوي/);
    expect(new URL(link ?? '', 'http://x').searchParams.get('q')).toBe('لجين البرماوي');
    expect(
      screen.getAllByRole('group').map((group) => group.getAttribute('aria-labelledby')),
    ).toHaveLength(2);
  });

  it('shows the club of a member, never the email', async () => {
    api.members = () => Promise.resolve(page('أحمد القرشي'));
    const user = await renderFor('officer');
    await user.type(field(), 'احمد');
    const option = await screen.findByRole('option', { name: /أحمد القرشي/ });
    expect(option.textContent).toBe('أحمد القرشينادي الحاسبات');
    expect(document.body.textContent).not.toContain(EMAIL);
    expect(within(option).getByText('أحمد').tagName).toBe('MARK');
  });
});

describe('GlobalSearch — members', () => {
  it('waits for two letters and for typing to pause, and asks for five', async () => {
    const user = await renderFor('officer');
    await user.type(field(), 'أ');
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(calls()).toEqual([]);

    await user.type(field(), 'حمد');
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]?.query).toMatchObject({ q: 'أحمد', pageSize: 5, status: 'active' });
  });

  it('never shows the answer to an earlier text', async () => {
    api.members = (q) =>
      q === 'سارة' ? Promise.resolve(page('سارة العتيبي')) : new Promise(() => {});
    const user = await renderFor('officer');
    await user.type(field(), 'سارة');
    await screen.findByRole('option', { name: /سارة العتيبي/ });
    await user.type(field(), ' م');
    expect(options()).toEqual([]);
    await waitFor(() => expect(calls()).toHaveLength(2));
    expect(options()).toEqual([]);
    await user.keyboard('{Enter}');
    expect(push).not.toHaveBeenCalled();
  });

  it('says when nothing is found', async () => {
    const user = await renderFor('officer');
    await user.type(field(), 'قثسفغ');
    expect(await screen.findByText('لا نتائج لـ «قثسفغ»')).toBeTruthy();
    expect(field().getAttribute('aria-expanded')).toBe('false');
  });

  it('says when it failed, keeps the other results, and tries again', async () => {
    const { ApiError } = await import('@/client/lib/api-client');
    api.members = () => Promise.reject(new ApiError(422, 'VALIDATION_FAILED', 'no'));
    const user = await renderFor('officer');
    await user.type(field(), 'النقاط');
    expect((await screen.findByRole('alert')).textContent).toBe('تعذّر البحث في الأعضاء.');
    expect(options()).toContain('النقاط');

    api.members = () => Promise.resolve(page('نقاط أحمد'));
    await user.click(screen.getByRole('button', { name: 'إعادة المحاولة' }));
    expect(await screen.findByRole('option', { name: /نقاط أحمد/ })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('GlobalSearch — keyboard and focus', () => {
  it('shows nothing until something is typed', async () => {
    const user = await renderFor('officer');
    await user.click(field());
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('moves with the arrows, wraps around, and opens with Enter', async () => {
    const user = await renderFor('officer');
    await user.type(field(), 'ملصق');
    const all = options();
    expect(all.length).toBeGreaterThan(2);
    expect(activeText()).toBe(all[0]);
    await user.keyboard('{ArrowDown}');
    expect(activeText()).toBe(all[1]);
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(activeText()).toBe(all.at(-1));
    expect(document.activeElement).toBe(field());

    const href = screen.getAllByRole('option').at(-1)?.getAttribute('href');
    await user.keyboard('{Enter}');
    expect(push).toHaveBeenCalledExactlyOnceWith(href);
    expect(field()).toHaveProperty('value', '');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('opens a result on the page already open by changing the address alone', async () => {
    route.pathname = '/dashboard/members';
    window.history.replaceState(null, '', '/dashboard/members?page=3');
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const entries = window.history.length;
    const user = await renderFor('officer');
    await user.type(field(), 'الحاسبات');
    await user.click(screen.getByRole('option', { name: 'نادي الحاسبات' }));
    expect(push).not.toHaveBeenCalled();
    expect(window.location.pathname + window.location.search).toBe(
      `/dashboard/members?clubId=${CLUB.id}`,
    );
    // An entry of its own, so the back button returns to the list as it was.
    expect(window.history.length).toBe(entries + 1);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(field()).toHaveProperty('value', '');
    scrollTo.mockRestore();
  });

  it('Esc closes the results, then empties the field', async () => {
    const user = await renderFor('officer');
    await user.type(field(), 'النقاط');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(field()).toHaveProperty('value', 'النقاط');
    await user.keyboard('{Escape}');
    expect(field()).toHaveProperty('value', '');
  });

  it('the clear button empties the field and keeps the focus in it', async () => {
    const user = await renderFor('officer');
    await user.type(field(), 'النقاط');
    await user.click(screen.getByRole('button', { name: 'مسح نص البحث' }));
    expect(field()).toHaveProperty('value', '');
    expect(document.activeElement).toBe(field());
  });

  it('closes when the focus leaves, and after a result is clicked', async () => {
    const user = await renderFor('officer');
    await user.type(field(), 'النقاط');
    await user.click(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();

    await user.click(field());
    await user.click(screen.getByRole('option', { name: 'النقاط' }));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(field()).toHaveProperty('value', '');
  });

  it.each([
    ['Ctrl K', { key: 'k', code: 'KeyK', ctrlKey: true }],
    ['⌘ K', { key: 'k', code: 'KeyK', metaKey: true }],
    ['Ctrl K with an Arabic layout', { key: 'ن', code: 'KeyK', ctrlKey: true }],
  ])('%s focuses the field', async (_name, keys) => {
    await renderFor('officer');
    // fireEvent returns false when the default was prevented.
    expect(fireEvent.keyDown(document.body, keys)).toBe(false);
    expect(document.activeElement).toBe(field());
  });

  it('leaves other keys alone, and stays behind an open dialog', async () => {
    await renderFor('officer');
    expect(fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK' })).toBe(true);
    // On a layout that has another letter on that key, the letter decides.
    expect(fireEvent.keyDown(document.body, { key: 't', code: 'KeyK', ctrlKey: true })).toBe(true);
    expect(document.activeElement).not.toBe(field());

    renderWithProviders(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>نافذة</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    expect(fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })).toBe(true);
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('on a phone the icon opens the search in a dialog, and closing returns to the icon', async () => {
    const user = await renderFor('officer');
    const icon = screen.getByRole('button', { name: 'فتح البحث' });
    await user.click(icon);
    const dialog = await screen.findByRole('dialog', { name: 'البحث في لوحة التحكم' });
    const input = within(dialog).getByRole('combobox');
    expect(document.activeElement).toBe(input);
    await user.type(input, 'النقاط');
    expect(within(dialog).getByRole('option', { name: 'النقاط' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(icon);
  });

  it('opening a result closes the dialog', async () => {
    const user = await renderFor('officer');
    await user.click(screen.getByRole('button', { name: 'فتح البحث' }));
    await user.type(within(await screen.findByRole('dialog')).getByRole('combobox'), 'النقاط');
    await user.keyboard('{Enter}');
    expect(push).toHaveBeenCalledExactlyOnceWith('/dashboard/points');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
