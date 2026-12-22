// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ApiClientModule from '@/client/lib/api-client';
import { getMockDb, resetMockDb } from '@/client/mocks/db';
import { server } from '@/client/mocks/node';
import { listMembersQuerySchema, type ListMembersQuery } from '@/shared/contracts/members';
import { renderWithProviders } from '@tests/utils/render';

import { MembersToolbar } from '../members-toolbar';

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
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
  usePathname: () => '/dashboard/members',
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

/** Officer of نادي الحاسبات, the only club they see. */
const OFFICER = 's000000001@st.uqu.edu.sa';

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  // Radix measures its popper content; jsdom has no ResizeObserver or pointer capture.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
beforeEach(() => resetMockDb());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderToolbar(onChange: (patch: unknown) => void, input: Record<string, string> = {}) {
  actor.email = OFFICER;
  const club = [...getMockDb().clubs].find((candidate) => candidate.name === 'نادي الحاسبات');
  if (!club) throw new Error('demo club missing');
  renderWithProviders(
    <MembersToolbar
      query={listMembersQuerySchema.parse(input)}
      onChange={onChange}
      access={{
        canAccessDashboard: true,
        canManageClubs: false,
        clubs: [{ id: club.id, name: club.name, slug: club.slug, canManage: true }],
        committees: [],
      }}
    />,
  );
  return userEvent.setup();
}

describe('MembersToolbar — every filter the API offers', { timeout: 20_000 }, () => {
  it('filters by membership type once the club is known', async () => {
    const onChange = vi.fn();
    const user = renderToolbar(onChange);
    await user.click(await screen.findByRole('combobox', { name: 'نوع العضوية' }));
    await user.click(await screen.findByRole('option', { name: 'مستفيد' }));
    const [patch] = onChange.mock.calls.at(-1) ?? [];
    expect(patch).toEqual({ membershipTypeId: [expect.any(String)] });
  });

  it('filters by role', async () => {
    const onChange = vi.fn();
    const user = renderToolbar(onChange);
    await user.click(await screen.findByRole('combobox', { name: 'الصلاحية' }));
    await user.click(await screen.findByRole('option', { name: 'مسؤولو النادي' }));
    expect(onChange).toHaveBeenLastCalledWith({ role: 'CLUB_OFFICER' });
  });

  it('filters by whether the person has registered', async () => {
    const onChange = vi.fn();
    const user = renderToolbar(onChange);
    await user.click(await screen.findByRole('combobox', { name: 'التسجيل' }));
    await user.click(await screen.findByRole('option', { name: 'لم يسجّلوا بعد' }));
    expect(onChange).toHaveBeenLastCalledWith({ registered: false });
  });

  it('filters by gender, including members with none recorded', async () => {
    const onChange = vi.fn();
    const user = renderToolbar(onChange);
    const select = await screen.findByRole('combobox', { name: 'الجنس' });
    expect(select.textContent).toBe('الجنس: الكل');
    await user.click(select);
    for (const name of ['ذكر', 'أنثى', 'غير محدد']) {
      expect(await screen.findByRole('option', { name })).toBeTruthy();
    }
    await user.click(screen.getByRole('option', { name: 'غير محدد' }));
    expect(onChange).toHaveBeenLastCalledWith({ gender: 'UNSPECIFIED' });
  });
});

describe('MembersToolbar — a period already in the address', { timeout: 20_000 }, () => {
  it('clears it with the other filters', async () => {
    const onChange = vi.fn();
    const user = renderToolbar(onChange, { from: '2026-03-01', gender: 'FEMALE' });
    expect(screen.getByRole('combobox', { name: 'الجنس' }).textContent).toBe('أنثى');
    await user.click(screen.getByRole('button', { name: 'مسح عوامل التصفية' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: undefined, to: undefined, gender: undefined }),
    );
  });
});

describe('MembersToolbar — the search field and the address', { timeout: 20_000 }, () => {
  const pause = () => act(() => new Promise((resolve) => setTimeout(resolve, 450)));

  /** The page around the toolbar: `q` lives in the address, which can also change from outside. */
  function renderWithAddress(initial: string | undefined, { slow = false } = {}) {
    actor.email = OFFICER;
    const pushed: (string | undefined)[] = [];
    const address: { set: (q: string | undefined) => void; q: string | undefined } = {
      set: () => {},
      q: initial,
    };
    function Page() {
      const [q, setQ] = useState(initial);
      useEffect(() => {
        address.set = setQ;
        address.q = q;
      }, [q]);
      const onChange = useCallback((patch: Partial<ListMembersQuery>) => {
        pushed.push(patch.q);
        // A slow navigation: the address answers later, when the test says so.
        if (!slow) setQ(patch.q);
      }, []);
      return (
        <MembersToolbar
          query={listMembersQuerySchema.parse(q === undefined ? {} : { q })}
          onChange={onChange}
          access={undefined}
        />
      );
    }
    renderWithProviders(<Page />);
    return { address, pushed, user: userEvent.setup() };
  }
  const box = () => screen.getByRole<HTMLInputElement>('searchbox');

  it('follows the address when it changes from outside, and does not undo it', async () => {
    const { address, pushed } = renderWithAddress('أحمد');
    expect(box().value).toBe('أحمد');
    act(() => {
      address.set('سارة القحطاني');
    });
    expect(box().value).toBe('سارة القحطاني');
    await pause();
    expect(address.q).toBe('سارة القحطاني');
    expect(pushed).toEqual([]);

    act(() => {
      address.set(undefined);
    });
    expect(box().value).toBe('');
  });

  it('never overwrites what is being typed, even when an earlier part of it arrives late', async () => {
    const { address, pushed, user } = renderWithAddress(undefined, { slow: true });
    await user.type(box(), 'سار');
    await pause();
    expect(pushed).toEqual(['سار']);
    await user.type(box(), 'ة');
    act(() => {
      address.set('سار');
    });
    expect(box().value).toBe('سارة');
    await pause();
    expect(pushed.at(-1)).toBe('سارة');

    // Something else changes the address in the middle of typing: the typing stays.
    act(() => {
      address.set('سارة');
    });
    await user.type(box(), ' ا');
    act(() => {
      address.set('خالد');
    });
    expect(box().value).toBe('سارة ا');
  });
});
