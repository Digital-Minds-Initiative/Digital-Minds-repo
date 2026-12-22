import { useMemo, useSyncExternalStore } from 'react';
import { afterEach } from 'vitest';

/*
 * The address as Next.js gives it to a component test: `useSearchParams` follows the jsdom window,
 * `history.replaceState` included. Use it in place of the module, and each test starts without a query:
 *
 *   vi.mock('next/navigation', () => import('@tests/utils/address'));
 */

const listeners = new Set<() => void>();
const replaceState = window.history.replaceState.bind(window.history);
window.history.replaceState = (...args) => {
  replaceState(...args);
  for (const listener of listeners) listener();
};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSearchParams(): URLSearchParams {
  const search = useSyncExternalStore(subscribe, () => window.location.search);
  return useMemo(() => new URLSearchParams(search), [search]);
}

afterEach(() => replaceState(null, '', '/'));
