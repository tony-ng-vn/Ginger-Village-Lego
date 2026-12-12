// @vitest-environment jsdom
import { RoomClock } from '../lib/roomClock';
import { act, renderHook } from '@testing-library/react';
import { CANONICAL_BLUEPRINT, getBuildStep } from '@gingerbread/domain';
import { pressDelay, useHeartPage } from '../lib/useHeartPage';

const start = CANONICAL_BLUEPRINT.findIndex(t => t.brickKind === 'heart_left');
const before = CANONICAL_BLUEPRINT.slice(0, start);
const left = CANONICAL_BLUEPRINT[start]!;
const right = CANONICAL_BLUEPRINT[start + 1]!;
const updatedAt = '2026-12-11T00:00:00Z';
const both = [...before, left, right];

function usePage(pieces: typeof before, replay = false) {
  return useHeartPage(getBuildStep(pieces, 3), pieces, {
    viewerSlot: 'A', updatedAt, placedBricks: [],
  }, true, true, !replay, new RoomClock());
}

it.each([left, right])('waits for the other half after saving $brickKind, even with a stale cursor', first => {
  const { result, rerender } = renderHook(usePage, { initialProps: before });
  expect(result.current.frame).toMatchObject({ A: 'held', B: 'held', joining: false });
  rerender([...before, first]);
  expect(result.current.frame?.[first.kit]).toBe('ready');
  expect(result.current.lit).toBe(false);
  rerender(both);
  expect(result.current.frame?.joining).toBe(true);
  expect(result.current.lit).toBe(false);
  act(() => result.current.frame!.onLight());
  expect(result.current.lit).toBe(true);
  act(() => result.current.frame!.onFinish());
  rerender([...both]);
  expect(result.current.frame).toBeNull();
  expect(result.current.lit).toBe(true);
});

it('restores a parked half without needing a cursor, and never celebrates a completed save again', () => {
  const { result, rerender } = renderHook((pieces: typeof before) =>
    useHeartPage(getBuildStep(pieces, 3), pieces, {
      viewerSlot: 'B', updatedAt, placedBricks: [],
    }, false, false, true, new RoomClock()), { initialProps: both });
  expect(result.current.frame).toBeNull();
  expect(result.current.lit).toBe(true);
  rerender([...before, left]);
  expect(result.current.frame).toMatchObject({ A: 'ready', B: 'empty', joining: false });
  expect(result.current.lit).toBe(false);
  rerender(before.slice(0, -1));
  expect(result.current.frame).toBeNull();
});

it('leaves replay and earlier pages in control of the book', () => {
  const { result } = renderHook(() => usePage(before, true));
  expect(result.current.frame).toBeNull();
});

it('aligns the press across one polling interval and bounds delays from a skewed clock', () => {
  const saved = Date.UTC(2026, 11, 11);
  const early = saved + 35;
  const late = saved + 455;
  const instant = new Date(saved).toISOString();
  expect(early + pressDelay(instant, early)).toBe(late + pressDelay(instant, late));
  expect(pressDelay(instant, late)).toBeGreaterThanOrEqual(165);
  for (const skew of [60000, -60000]) {
    const delay = pressDelay(instant, saved + skew);
    expect(delay).toBeGreaterThanOrEqual(165);
    expect(delay).toBeLessThanOrEqual(680);
  }
});
