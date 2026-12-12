// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useBuildView } from '../three/useBuildView';

it('keeps the current angle through a delivery and starts homecoming after the last pair', () => {
  const { result, rerender } = renderHook(({ section, rear, busy }) =>
    useBuildView(section, rear, busy), { initialProps: { section: 4, rear: true, busy: false } });
  rerender({ section: 5, rear: false, busy: true });
  expect(result.current).toEqual({ section: 4, rear: true });
  rerender({ section: 5, rear: false, busy: false });
  expect(result.current).toEqual({ section: 5, rear: false });
});

it('can follow the next pickup as soon as someone starts another page', () => {
  const { result, rerender } = renderHook(({ section, busy }) =>
    useBuildView(section, false, busy), { initialProps: { section: 2, busy: false } });
  rerender({ section: 3, busy: true });
  expect(result.current.section).toBe(2);
  rerender({ section: 3, busy: false });
  expect(result.current.section).toBe(3);
});
