// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import {
  createContext,
  startTransition,
  Suspense,
  use,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toSearchParams } from '@/shared/contracts/core';

import { useMembersQueryState } from '../use-members-query-state';

/*
 * The address the way Next.js holds it: a navigation puts a promise in the router's state inside a
 * transition, `useSearchParams` waits for it, and a newer navigation replaces one still on its way.
 */
type Address = string | Promise<string>;
const AddressContext = createContext<Address>('');
const router = vi.hoisted(() => ({
  navigate: (_address: string | Promise<string>) => {},
  /** The navigations the hook asked for, oldest first; `land` is the page arriving. */
  replaced: [] as Array<{ search: string; land: () => void }>,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => {
    const address = use(AddressContext);
    const search = typeof address === 'string' ? address : use(address);
    return useMemo(() => new URLSearchParams(search), [search]);
  },
}));
const appRouter = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/dashboard/members',
  useRouter: () => appRouter,
}));

function renderAt(initial: string) {
  function Router({ children }: { children: ReactNode }) {
    const [address, setAddress] = useState<Address>(initial);
    router.navigate = (next) => startTransition(() => setAddress(next));
    return (
      <AddressContext value={address}>
        <Suspense>{children}</Suspense>
      </AddressContext>
    );
  }
  const { result } = renderHook(() => useMembersQueryState(), { wrapper: Router });
  return {
    query: () => result.current.query,
    set: (patch: Parameters<typeof result.current.setQuery>[0]) =>
      act(async () => result.current.setQuery(patch)),
    /** The address changes from outside: back, forward, a link or a global-search result. */
    goTo: (search: string) => act(async () => router.navigate(search)),
    land: (index: number) => act(async () => router.replaced[index]?.land()),
  };
}

const A = '0192d000-0000-7000-8000-00000000000a';
const B = '0192d000-0000-7000-8000-00000000000b';

beforeEach(() => {
  router.replaced = [];
  appRouter.replace.mockImplementation(({ query }: { query: Record<string, unknown> }) => {
    const search = toSearchParams(query).toString();
    let land = () => {};
    const arrival = new Promise<string>((resolve) => {
      land = () => resolve(search);
    });
    router.replaced.push({ search, land });
    router.navigate(arrival);
  });
});

describe('useMembersQueryState — a choice shows before the address changes', () => {
  it('answers with the choice at once, and keeps it when the address lands', async () => {
    const page = renderAt('');
    await page.set({ role: ['MEMBER'] });
    expect(page.query().role).toEqual(['MEMBER']);
    await page.land(0);
    expect(page.query().role).toEqual(['MEMBER']);
    expect(router.replaced[0]?.search).toBe('role=MEMBER');
  });

  it('adds a second quick choice to the first instead of losing it', async () => {
    const page = renderAt('page=3');
    await page.set({ committeeId: [A] });
    await page.set({ committeeId: [...(page.query().committeeId ?? []), B] });
    await page.set({ role: ['COMMITTEE_LEAD'] });
    const last = router.replaced.at(-1)?.search;
    expect(last).toBe(`committeeId=${A}&committeeId=${B}&role=COMMITTEE_LEAD`);

    // An earlier navigation landing late changes nothing: the last one is the one waited for.
    await page.land(0);
    expect(page.query()).toMatchObject({ committeeId: [A, B], role: ['COMMITTEE_LEAD'] });
    await page.land(2);
    expect(page.query()).toMatchObject({
      committeeId: [A, B],
      role: ['COMMITTEE_LEAD'],
      page: 1,
    });
  });

  it('drops a cleared filter from the address', async () => {
    const page = renderAt('gender=MALE&gender=UNSPECIFIED');
    expect(page.query().gender).toEqual(['MALE', 'UNSPECIFIED']);
    await page.set({ gender: undefined });
    expect(page.query().gender).toBeUndefined();
    expect(router.replaced[0]?.search).toBe('');
  });
});

describe('useMembersQueryState — the address changes from outside', () => {
  it('follows back and forward after a choice has landed', async () => {
    const page = renderAt('role=MEMBER');
    await page.set({ role: ['MEMBER', 'CLUB_OFFICER'] });
    await page.land(0);
    await page.goTo('role=MEMBER');
    expect(page.query().role).toEqual(['MEMBER']);
    await page.goTo('role=MEMBER&role=CLUB_OFFICER');
    expect(page.query().role).toEqual(['MEMBER', 'CLUB_OFFICER']);
    await page.goTo('');
    expect(page.query().role).toBeUndefined();
  });

  it('follows a link with filters, including an old one with a single value', async () => {
    const page = renderAt('q=sara');
    await page.goTo(`committeeId=${A}&gender=FEMALE`);
    expect(page.query()).toMatchObject({ committeeId: [A], gender: ['FEMALE'] });
    expect(page.query().q).toBeUndefined();
  });

  it('lets a search result win over a choice whose navigation it replaced', async () => {
    const page = renderAt('');
    await page.set({ role: ['MEMBER'] });
    await page.goTo(`committeeId=${B}`);
    expect(page.query().committeeId).toEqual([B]);
    expect(page.query().role).toBeUndefined();
    // The abandoned navigation arriving late brings nothing back.
    await page.land(0);
    expect(page.query().committeeId).toEqual([B]);
    expect(page.query().role).toBeUndefined();
  });

  it('builds the next choice on the address, not on an older choice', async () => {
    const page = renderAt('');
    await page.set({ role: ['MEMBER'] });
    await page.land(0);
    await page.goTo(`committeeId=${A}`);
    await page.set({ gender: ['MALE'] });
    expect(router.replaced.at(-1)?.search).toBe(`committeeId=${A}&gender=MALE`);
  });
});
