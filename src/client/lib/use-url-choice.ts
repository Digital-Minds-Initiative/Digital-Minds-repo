'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

/**
 * A choice that decides what a page shows (its club, its committee), kept in the address so the
 * back button returns to it. The page is already here, so only the address changes: Next.js picks
 * the new one up without asking the server. The value comes from the address and can be anything —
 * look it up in what the person may see.
 */
export function useUrlChoice(name: string): [string | null, (value: string) => void] {
  const value = useSearchParams().get(name);
  const choose = useCallback(
    (next: string) => {
      const params = new URLSearchParams(window.location.search);
      params.set(name, next);
      window.history.replaceState(null, '', `?${params.toString()}`);
    },
    [name],
  );
  return [value, choose];
}
