'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/client/lib/api-client';
import { myHomeEndpoint } from '@/shared/contracts/wallet';

const myHomeQueryKey = ['me', 'home'] as const;

/** How the signed-in person is doing in each club they belong to. */
export function useMyHome() {
  return useQuery({
    queryKey: myHomeQueryKey,
    queryFn: ({ signal }) => apiClient.request(myHomeEndpoint, {}, { signal }),
    staleTime: 60_000,
  });
}
