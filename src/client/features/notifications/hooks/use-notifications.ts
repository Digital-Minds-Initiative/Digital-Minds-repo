'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/client/lib/api-client';
import {
  listNotificationsEndpoint,
  markNotificationsReadEndpoint,
  type MarkNotificationsReadBody,
} from '@/shared/contracts/notifications';

const notificationsQueryKey = ['me', 'notifications'] as const;

/** The person's latest notifications. Polled every 45 seconds so a new one shows without a reload. */
export function useNotifications() {
  return useQuery({
    queryKey: notificationsQueryKey,
    queryFn: ({ signal }) =>
      apiClient.request(listNotificationsEndpoint, { query: {} }, { signal }),
    staleTime: 30_000,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
  });
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MarkNotificationsReadBody) =>
      apiClient.request(markNotificationsReadEndpoint, { body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationsQueryKey }),
  });
}
