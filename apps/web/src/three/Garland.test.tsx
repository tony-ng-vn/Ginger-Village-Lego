import { createRoot, extend } from '@react-three/fiber';
import { act } from '@testing-library/react';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import type { LastPress } from './builderGesture';
import { Garland } from './Lanterns';

// Use the same Three.js build as the test renderer.
vi.mock('three', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(import.meta.url)('three') as typeof THREE;
});

extend(THREE);

type Press = LastPress & { times?: Partial<Record<'A' | 'B', number>> };

const idle: Press = { slot: 'A', time: -Infinity };
const both: Press = { slot: 'B', time: 1200, times: { A: 1000, B: 1200 } };

async function atGarland(still: boolean, run: (frame: (
  press: Press, now: number, twinkle?: number,
) => number[][]) => void) {
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: still }));
  const now = vi.spyOn(performance, 'now');
  const renderer = { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn() };
  const root = createRoot(document.createElement('canvas')).configure({
    gl: renderer as unknown as THREE.WebGLRenderer,
    size: { width: 390, height: 780, top: 0, left: 0 },
    frameloop: 'never',
  });
  const press: Press = { ...idle };
  let store!: ReturnType<typeof root.render>;
  try {
    await act(async () => { store = root.render(<Garland press={press} />); });
    const state = store.getState();
    const points = state.scene.getObjectsByProperty('type', 'Points');
    expect(points).toHaveLength(1);
    const colors = (points[0] as THREE.Points).geometry.getAttribute('color');

    run((next, ms, twinkle = 0) => {
      press.slot = next.slot;
      press.time = next.time;
      press.times = next.times;
      now.mockReturnValue(ms);
      state.advance(twinkle, false);
      return Array.from({ length: colors.count }, (_, i) => [colors.getX(i), colors.getY(i), colors.getZ(i)]);
    });
  } finally {
    act(() => root.unmount());
    now.mockRestore();
    vi.unstubAllGlobals();
  }
}

it.each(['A', 'B'] as const)('keeps both sweeps moving when %s seats first', async (firstSlot) => {
  const first: Press = { slot: firstSlot, time: 1000 };
  const second: Press = { slot: firstSlot === 'A' ? 'B' : 'A', time: 1120 };
  const pair = { ...second, times: { [first.slot]: first.time, [second.slot]: second.time } };
  const firstBulb = firstSlot === 'A' ? 6 : 14;
  const secondBulb = firstSlot === 'A' ? 18 : 2;
  await atGarland(false, frame => {
    const together = frame(pair, 1180);
    const firstOnly = frame(first, 1180);
    const secondOnly = frame(second, 1180);
    expect(together[firstBulb]).toEqual(firstOnly[firstBulb]);
    expect(together[secondBulb]).toEqual(secondOnly[secondBulb]);
    expect(together[firstBulb]![0]).toBeGreaterThan(secondOnly[firstBulb]![0]!);
    expect(together[secondBulb]![0]).toBeGreaterThan(firstOnly[secondBulb]![0]!);
  });
});

it('uses a ruby and a teal tint around the warm white wave cores', async () => {
  await atGarland(false, frame => {
    const lights = frame({ slot: 'A', time: 1000, times: { A: 1000, B: 1000 } }, 1087);
    const ruby = lights[5]!;
    const teal = lights[15]!;
    expect(ruby[0]!).toBeGreaterThan(ruby[1]!);
    expect(teal[1]!).toBeGreaterThan(teal[0]!);
    for (const core of [lights[3]!, lights[17]!]) {
      expect(core[0]!).toBeGreaterThan(core[1]!);
      expect(core[1]!).toBeGreaterThan(core[2]!);
      expect(core[2]!).toBeGreaterThan(core[0]! * .5);
    }
  });
});

it('builds and fades one honey pulse where staggered sweeps cross', async () => {
  await atGarland(false, frame => {
    const meetingBulb = 13;
    const before = frame(both, 1390)[meetingBulb]!;
    const peak = frame(both, 1485);
    const honey = peak[meetingBulb]!;
    const fading = frame(both, 1590)[meetingBulb]!;
    const settled = frame(both, 1810);
    expect(honey[0]!).toBeGreaterThan(before[0]!);
    expect(honey[0]!).toBeGreaterThan(fading[0]!);
    expect(fading[0]!).toBeGreaterThan(settled[meetingBulb]![0]!);
    expect(honey[0]!).toBeGreaterThan(honey[1]!);
    expect(honey[1]!).toBeGreaterThan(honey[2]!);
    expect(honey[0]!).toBeGreaterThan(peak[10]![0]! + .2);
    expect(peak[0]).toEqual(settled[0]);
    expect(settled).toEqual(frame(idle, 1810));
  });
});

it('keeps the legacy single sweep and leaves it independent of an old press', async () => {
  await atGarland(false, frame => {
    const single: Press = { slot: 'B', time: 1500 };
    const sweep = frame(single, 1750);
    expect(sweep).not.toEqual(frame(idle, 1750));
    expect(frame({ ...single, times: { A: 1000 } }, 1750)).toEqual(sweep);
    expect(frame({ ...single, times: { B: 1500 } }, 1750)).toEqual(sweep);
    expect(frame(single, 1500)).toEqual(frame(idle, 1500));
    expect(frame(idle, 1750, .5)).not.toEqual(frame(idle, 1750));
  });
});

it('keeps warm lights steady through both presses under reduced motion', async () => {
  await atGarland(true, frame => {
    const ambient = frame(idle, 900);
    expect(ambient[0]![0]!).toBeGreaterThan(0);
    expect(ambient[0]![1]!).toBeGreaterThan(ambient[0]![0]! * .5);
    expect(frame(both, 1260, .25)).toEqual(ambient);
    expect(frame(both, 1485, .5)).toEqual(ambient);
  });
});
