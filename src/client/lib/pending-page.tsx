'use client';

import {
  createContext,
  startTransition,
  use,
  useCallback,
  useMemo,
  useOptimistic,
  type ReactNode,
} from 'react';

import { usePathname } from '@/i18n/navigation';

interface PendingPage {
  /** The page being opened, or the current one when nothing is on its way. */
  pathname: string;
  /**
   * Whether a page is on its way. Links stop fetching ahead meanwhile (`prefetch={!opening}`): a
   * click that catches its own link's prefetch half done would otherwise wait for all of it first.
   */
  opening: boolean;
  /**
   * Says which page is being opened. Call it in the event that starts the navigation: a Link's
   * `onNavigate` (which leaves out clicks that open a new tab), or right beside `router.push`.
   */
  markPending: (href: string) => void;
}

const PendingPageContext = createContext<PendingPage | null>(null);

/**
 * The address changes only when the next page arrives, so until then a click shows nothing. This
 * holds the page being opened, for the sidebar to mark at once. The mark lasts exactly as long as
 * the navigation: when it lands, or another one takes over, the address decides again.
 */
export function PendingPageProvider({ children }: { children: ReactNode }) {
  const current = usePathname();
  const [pathname, setPathname] = useOptimistic(current);
  const opening = pathname !== current;
  const markPending = useCallback(
    (href: string) => startTransition(() => setPathname(href.replace(/[?#].*$/, ''))),
    [setPathname],
  );
  const value = useMemo(
    () => ({ pathname, opening, markPending }),
    [pathname, opening, markPending],
  );
  return <PendingPageContext value={value}>{children}</PendingPageContext>;
}

const ignore = () => {};

/** Outside the provider nothing is ever on its way. */
export function usePendingPage(): PendingPage {
  const current = usePathname();
  return use(PendingPageContext) ?? { pathname: current, opening: false, markPending: ignore };
}
