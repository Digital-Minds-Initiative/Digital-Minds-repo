'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { apiClient } from '@/client/lib/api-client';
import { saveOfflineCards } from '@/client/lib/offline-card';
import { myCardsEndpoint } from '@/shared/contracts/wallet';

export const myCardsQueryKey = ['me', 'cards'] as const;

/** The signed-in person's own member cards, one per club they belong to. */
export function useMyCards() {
  const query = useQuery({
    queryKey: myCardsQueryKey,
    queryFn: ({ signal }) => apiClient.request(myCardsEndpoint, {}, { signal }),
    staleTime: 60_000,
  });
  // Keep a copy on the phone for the offline page (`public/offline.html`); wiped at sign-out.
  const cards = query.data?.cards;
  useEffect(() => {
    if (cards && cards.length > 0) saveOfflineCards(cards);
  }, [cards]);
  return query;
}
