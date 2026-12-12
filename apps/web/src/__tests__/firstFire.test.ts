// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CANONICAL_BLUEPRINT } from '@gingerbread/domain';
import { cozyAudio } from '../lib/audio';
import { useFirstFire } from '../lib/useFirstFire';

const rug = {
  brickId: 'rug',
  targetId: CANONICAL_BLUEPRINT.find(target => target.brickKind === 'festive_rug')!.targetId,
};
const fireplace = {
  brickId: 'fire',
  targetId: CANONICAL_BLUEPRINT.find(target => target.brickKind === 'hearth_fireplace')!.targetId,
};
const arriving = { at: 120, delay: 0 };

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it.each([[rug, fireplace], [fireplace, rug]])('waits for both pieces when $brickId lands first', (one, two) => {
  vi.useFakeTimers();
  const sound = vi.spyOn(cozyAudio, 'playFirstFire').mockImplementation(() => {});
  const { result } = renderHook(() => useFirstFire([rug, fireplace], { rug: arriving, fire: arriving }, false));
  expect(result.current.lit).toBe(false);
  act(() => result.current.seat(one));
  expect(result.current.lit).toBe(false);
  expect(sound).not.toHaveBeenCalled();
  act(() => result.current.seat(two));
  expect(result.current.lit).toBe(true);
  expect(result.current.announce).toBe(true);
  act(() => result.current.seat(one));
  expect(sound).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(3500));
  expect(result.current.announce).toBe(false);
  expect(result.current.lit).toBe(true);
});

it('restores the coals silently and waits again after taking the rug back', () => {
  const sound = vi.spyOn(cozyAudio, 'playFirstFire').mockImplementation(() => {});
  const { result, rerender } = renderHook((pieces: typeof rug[]) => useFirstFire(pieces, {}, false),
    { initialProps: [rug, fireplace] });
  expect(result.current.lit).toBe(true);
  expect(result.current.announce).toBe(false);
  rerender([fireplace]);
  expect(result.current.lit).toBe(false);
  rerender([fireplace, rug]);
  expect(result.current.lit).toBe(true);
  expect(sound).not.toHaveBeenCalled();
});

it('keeps replay quiet and leaves older cottages alone', () => {
  const sound = vi.spyOn(cozyAudio, 'playFirstFire').mockImplementation(() => {});
  const classic = { brickId: 'old', targetId: 's1_hearth' };
  const { result, rerender } = renderHook((pieces: typeof rug[]) =>
    useFirstFire(pieces, { fire: arriving }, true), { initialProps: [classic] });
  expect(result.current.lit).toBe(true);
  rerender([fireplace, rug]);
  act(() => result.current.seat(fireplace));
  expect(result.current.lit).toBe(true);
  expect(result.current.announce).toBe(false);
  expect(sound).not.toHaveBeenCalled();
});
