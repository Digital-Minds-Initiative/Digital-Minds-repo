'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/client/lib/api-client';
import { clubInsightsEndpoint } from '@/shared/contracts/insights';

/** How a club is doing: for its officers and full admins. */
export function useClubInsights(clubId: string | null) {
  return useQuery({
    queryKey: ['clubs', clubId, 'insights'],
    enabled: clubId !== null,
    queryFn: ({ signal }) =>
      apiClient.request(clubInsightsEndpoint, { params: { clubId: clubId ?? '' } }, { signal }),
    staleTime: 60_000,
  });
}
