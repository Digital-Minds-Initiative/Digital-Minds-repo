// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useUrlChoice } from '../use-url-choice';

vi.mock('next/navigation', () => import('@tests/utils/address'));

describe('useUrlChoice', () => {
  it('starts from the address', () => {
    window.history.replaceState(null, '', '?clubId=a');
    expect(renderHook(() => useUrlChoice('clubId')).result.current[0]).toBe('a');
    expect(renderHook(() => useUrlChoice('committeeId')).result.current[0]).toBeNull();
  });

  it('writes the choice into the address, beside what is there, without a new history entry', () => {
    window.history.replaceState(null, '', '/dashboard/points?tab=x&clubId=a');
    const entries = window.history.length;
    const { result } = renderHook(() => useUrlChoice('clubId'));
    act(() => result.current[1]('b'));
    expect(result.current[0]).toBe('b');
    expect(window.location.pathname + window.location.search).toBe(
      '/dashboard/points?tab=x&clubId=b',
    );
    expect(window.history.length).toBe(entries);
  });
});
