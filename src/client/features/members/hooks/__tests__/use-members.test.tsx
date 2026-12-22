// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import { createQueryClient } from '@/client/lib/query-client';
import { listMembersQuerySchema, type MemberRoleFilter } from '@/shared/contracts/members';

import { useMembers } from '../use-members';

/** Each request waits until the test answers it, so answers can arrive in any order. */
const requests = vi.hoisted(
  () => [] as Array<{ roles: string; signal: AbortSignal; answer: () => void }>,
);
vi.mock('@/client/lib/api-client', () => ({
  apiClient: {
    request: (
      _endpoint: unknown,
      { query }: { query: { role?: string[] } },
      { signal }: { signal: AbortSignal },
    ) =>
      new Promise((resolve) => {
        const roles = query.role?.join('+') ?? 'all';
        requests.push({ roles, signal, answer: () => resolve({ shown: roles }) });
      }),
  },
}));

it('keeps the rows on screen until the last of several quick choices answers', async () => {
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const seen: unknown[] = [];
  const { result, rerender } = renderHook(
    ({ role }: { role?: MemberRoleFilter[] }) => {
      const members = useMembers(listMembersQuerySchema.parse({ role }));
      seen.push(members.data);
      return members;
    },
    { wrapper, initialProps: {} },
  );
  requests[0]?.answer();
  await waitFor(() => expect(result.current.data).toEqual({ shown: 'all' }));
  seen.length = 0;

  rerender({ role: ['CLUB_OFFICER'] });
  rerender({ role: ['CLUB_OFFICER', 'MEMBER'] });
  expect(result.current.isPending).toBe(false);
  expect(result.current.isFetching).toBe(true);
  expect(result.current.data).toEqual({ shown: 'all' });

  // The request for the abandoned choice is cancelled, and its late answer is never shown.
  expect(requests.map((request) => [request.roles, request.signal.aborted])).toEqual([
    ['all', false],
    ['CLUB_OFFICER', true],
    ['CLUB_OFFICER+MEMBER', false],
  ]);
  requests[1]?.answer();
  requests[2]?.answer();
  await waitFor(() => expect(result.current.data).toEqual({ shown: 'CLUB_OFFICER+MEMBER' }));
  expect(seen).not.toContainEqual({ shown: 'CLUB_OFFICER' });
  expect(seen).not.toContain(undefined);
});
