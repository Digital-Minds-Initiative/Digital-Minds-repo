'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/client/lib/api-client';
import {
  createQuestEndpoint,
  listClubQuestsEndpoint,
  myQuestsEndpoint,
  updateQuestEndpoint,
  type CreateQuestBody,
} from '@/shared/contracts/quests';

const myQuestsQueryKey = ['me', 'quests'] as const;
const clubQuestsKey = (clubId: string | null, includeArchived: boolean) =>
  ['clubs', clubId, 'quests', includeArchived] as const;

/** The caller's quests with their progress. */
export function useMyQuests() {
  return useQuery({
    queryKey: myQuestsQueryKey,
    queryFn: ({ signal }) => apiClient.request(myQuestsEndpoint, {}, { signal }),
    staleTime: 60_000,
  });
}

export function useClubQuests(clubId: string | null, includeArchived: boolean) {
  return useQuery({
    queryKey: clubQuestsKey(clubId, includeArchived),
    enabled: clubId !== null,
    queryFn: ({ signal }) =>
      apiClient.request(
        listClubQuestsEndpoint,
        {
          params: { clubId: clubId ?? '' },
          query: includeArchived ? { includeArchived: 'true' } : {},
        },
        { signal },
      ),
  });
}

export function useQuestActions(clubId: string) {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['clubs', clubId, 'quests'] });
    void queryClient.invalidateQueries({ queryKey: myQuestsQueryKey });
  };
  const create = useMutation({
    mutationFn: (body: CreateQuestBody) =>
      apiClient.request(createQuestEndpoint, { params: { clubId }, body }),
    onSuccess: refresh,
  });
  const archive = useMutation({
    mutationFn: (input: { questId: string; archived: boolean }) =>
      apiClient.request(updateQuestEndpoint, {
        params: { questId: input.questId },
        body: { archived: input.archived },
      }),
    onSuccess: refresh,
  });
  return { create, archive };
}
