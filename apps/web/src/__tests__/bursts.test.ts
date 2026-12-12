// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useBursts } from '../lib/bursts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('removes the doorbell ring without cutting off a second effect', () => {
  vi.useFakeTimers();
  const { result, unmount } = renderHook(useBursts);
  act(() => {
    result.current.addBurst({ kind: 'doorbell', position: [1, 0, 1] });
    result.current.addBurst({ kind: 'sparkle', position: [2, 0, 1] });
  });
  expect(result.current.bursts).toHaveLength(2);
  act(() => { vi.advanceTimersByTime(1151); });
  expect(result.current.bursts.map(b => b.kind)).toEqual(['sparkle']);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('skips the moving particles when reduced motion is enabled', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { result } = renderHook(useBursts);
  act(() => result.current.addBurst({ kind: 'doorbell', position: [0, 1, 0] }));
  expect(result.current.bursts).toHaveLength(0);
});
