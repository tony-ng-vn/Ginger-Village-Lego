// @vitest-environment jsdom
import { testRoot } from './testRoot';
import { act } from '@testing-library/react';
import * as THREE from 'three';
import { BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, getRotatedFootprint } from '@gingerbread/domain';
import { expect, it, vi } from 'vitest';
import { cozyAudio } from '../lib/audio';
import { pressDelay, type HeartFrame } from '../lib/useHeartPage';
import type { PartnerGrip } from '../lib/usePartnerHand';
import { BuilderTrack } from '../three/builderTrack';
import { station } from '../three/builderWalk';
import { HeartWindow } from '../three/HeartWindow';
import type { Hand } from '../three/CarriedBrick';
import { gridToWorldCenter } from '../three/coords';

vi.mock('../lib/audio', () => ({
  cozyAudio: {
    playContact: vi.fn(() => 200), playWindowNote: vi.fn(), playWindowChord: vi.fn(), isMuted: () => true,
  },
}));
vi.mock('../three/Lanterns', () => ({ glowMap: null }));
vi.mock('../three/CarriedBrick', () => ({ soundPickup: vi.fn(), pickupX: () => 0 }));
vi.mock('../three/BuilderName', () => ({ BuilderName: () => null }));
vi.mock('../three/StudParts', () => ({ StudBrick: () => null }));

const house = CANONICAL_BLUEPRINT.slice(0, CANONICAL_BLUEPRINT.findIndex(part => part.brickKind === 'heart_left'))
  .map(part => {
    const footprint = BRICK_CATALOG_BY_KIND[part.brickKind].footprint;
    const { w, h, d } = getRotatedFootprint(footprint, part.requiredRotation);
    const center = new THREE.Vector3(...gridToWorldCenter(part.grid, footprint, part.requiredRotation));
    return new THREE.Box3().setFromCenterAndSize(center, new THREE.Vector3(w - .10, h - .10, d - .10));
  });

// Sample the solid brick and its lowest frame point, inside the rounded edges.
function clipsHouse(half: THREE.Group, side: number) {
  const points = [-.93, 0, .93].flatMap(x => [-.45, 0].flatMap(y => [-.43, 0, .43].map(z =>
    new THREE.Vector3(x, y, z))));
  points.push(new THREE.Vector3(-side, -1.38, .55));
  return points.some(point => {
    point.applyEuler(half.rotation).multiplyScalar(half.scale.x).add(half.position);
    return house.some(box => box.containsPoint(point));
  });
}

function heartScene(wide: boolean, still = false) {
  const tracks = { A: new BuilderTrack(-1), B: new BuilderTrack(1) };
  for (const track of Object.values(tracks)) {
    track.moveTo(station(track.base.side, wide, false, false));
    track.bricks = CANONICAL_BLUEPRINT.slice(0, house.length).map((t, i) => ({
      brickId: t.targetId, targetId: t.targetId, placedAtSeq: i + 1, placedBy: t.kit,
      brickKind: t.brickKind, colorVariant: t.defaultColorVariant, grid: t.grid,
      layer: t.layer, rotation: t.requiredRotation,
    }));
    const side = track.base.side;
    track.feet = { x: side * 1.5, y: 6, z: 4.5, yaw: -side * 2.16, bend: .4 };
  }
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: still }));
  let time = 1000;
  const now = vi.spyOn(performance, 'now').mockImplementation(() => time);
  const wall = vi.spyOn(Date, 'now').mockReturnValue(10000);
  const root = testRoot(wide ? 1280 : 390, 800, [0, 8, 18]);
  const hand: Hand = { current: null };
  const onCarry = vi.fn();
  let store: ReturnType<typeof root.render>;
  return {
    tracks, hand, onCarry,
    async draw(frame: HeartFrame, remote?: PartnerGrip) {
      await act(async () => {
        store = root.render(<HeartWindow frame={frame} tracks={tracks} hand={hand} remote={remote}
          viewer="A" names={{ A: 'Mia', B: 'Noah' }} onCarry={onCarry} />);
      });
      return store.getState().scene.children.filter(o => o.name === 'heart-half') as [THREE.Group, THREE.Group];
    },
    step(ms: number) {
      time += ms;
      store.getState().advance((time - 1000) / 1000, false);
      for (const track of Object.values(tracks)) track.sample(time, still);
    },
    close() {
      act(() => root.unmount());
      now.mockRestore();
      wall.mockRestore();
      vi.unstubAllGlobals();
    },
  };
}

function pickupFrame(partner: HeartFrame['B']): HeartFrame {
  return {
    A: 'held', B: partner, joining: false, savedAt: new Date(9520).toISOString(),
    lit: false, onLight: vi.fn(), onFinish: vi.fn(),
  };
}

it.each([true, false])('leaves room for two faces and a window between the builders on wide=%s', async wide => {
  const { tracks, draw, step, close } = heartScene(wide);
  try {
    const pieces = await draw(pickupFrame('held'));
    for (let i = 0; i < 130; i++) step(16);
    for (const [i, track] of Object.values(tracks).entries()) {
      const side = track.base.side;
      const feet = track.feet;
      expect((feet.x - pieces[i]!.position.x) * side).toBeGreaterThan(1.1);
      expect(Math.sin(feet.yaw) * side).toBeLessThan(-.65);
    }
  } finally {
    close();
  }
});

it.each([
  { wide: true, partnerReady: true },
  { wide: true, partnerReady: false },
  { wide: false, partnerReady: true },
  { wide: false, partnerReady: false },
])('finishes a fast pickup on the shared approach when wide=$wide and partnerReady=$partnerReady', async ({
  wide, partnerReady,
}) => {
  const { tracks, draw, step, close } = heartScene(wide);
  const frame = pickupFrame(partnerReady ? 'ready' : 'held');

  try {
    const [left, right] = await draw(frame);
    step(16);
    const pickup = left.position.clone();
    const small = left.scale.x;
    const feet = (track: BuilderTrack) => new THREE.Vector3(track.feet.x, track.feet.y, track.feet.z);
    const returning = feet(tracks.A);
    const partner = right.position.clone();

    await draw({ ...frame, A: 'ready', B: 'ready', joining: true });
    vi.mocked(cozyAudio.playContact).mockClear();
    step(16);
    expect.soft(left.position.distanceTo(pickup), 'first joint frame moved the loose half').toBeLessThan(.1);
    expect.soft(left.scale.x, 'first joint frame resized the loose half').toBeCloseTo(small, 2);
    expect.soft(feet(tracks.A).distanceTo(returning), 'first joint frame moved the returning builder').toBeLessThan(.1);
    expect.soft(right.position.distanceTo(partner), 'first joint frame moved the partner half').toBeLessThan(.1);

    const delay = pressDelay(frame.savedAt, Date.now(), false);
    for (let ms = 10; ms < delay; ms += 10) {
      const before = left.position.clone();
      const previousFeet = feet(tracks.A);
      step(10);
      expect.soft(left.position.distanceTo(before), `half at ${ms} ms`).toBeLessThan(1.45);
      expect.soft(feet(tracks.A).distanceTo(previousFeet), `builder at ${ms} ms`).toBeLessThan(1.45);
      expect.soft(clipsHouse(left, -1) || clipsHouse(right, 1), `eave clearance at ${ms} ms`).toBe(false);
      for (const track of Object.values(tracks)) {
        const boots = feet(track);
        expect.soft(house.some(box => box.containsPoint(boots)), `boot clearance at ${ms} ms`).toBe(false);
      }
    }
    expect(cozyAudio.playContact).not.toHaveBeenCalled();
    step(10);
    expect(cozyAudio.playContact).toHaveBeenCalledExactlyOnceWith('join', 4);
    for (const [i, half] of [left, right].entries()) {
      expect(half.position.toArray()).toEqual([(i ? 1 : -1) * 1.095, 6.68, 3.5]);
      expect(half.scale.x).toBe(1);
    }
    for (let ms = 0; ms < 200; ms += 10) step(10);
    for (const [i, half] of [left, right].entries()) {
      expect(half.position.distanceTo(new THREE.Vector3(i ? 1 : -1, 6.5, 3.5))).toBeLessThan(1e-8);
      expect(half.rotation.y).toBeCloseTo(0);
      expect(half.rotation.z).toBeCloseTo(0);
    }
  } finally {
    close();
  }
});

it.each(['local', 'partner'] as const)('keeps the %s half in hand when a quick drag aligns', async player => {
  const { tracks, hand, onCarry, draw, step, close } = heartScene(false);
  const frame = pickupFrame('held');
  const partner = player === 'partner';
  const remote: PartnerGrip = { grip: 'drag', points: { current: [[1.8, 7.8, 5.4]] } };
  if (!partner) hand.current = { x: 140, y: 220, bookTop: 660, dragged: true, aligned: false, releasedAt: null };

  try {
    const halves = await draw(frame, partner ? remote : undefined);
    const half = halves[partner ? 1 : 0];
    const track = tracks[partner ? 'B' : 'A'];
    step(16);
    const original = half.scale.x;
    if (!partner) expect(onCarry).toHaveBeenLastCalledWith({ grip: 'drag', points: [expect.any(Array)] });
    const before = half.position.clone();

    if (hand.current) hand.current.aligned = true;
    await draw(frame, partner ? { ...remote, grip: 'aligned' } : undefined);
    step(16);
    expect.soft(half.scale.x).toBeCloseTo(original);
    expect.soft(track.feet.y).toBeLessThanOrEqual(6);
    expect.soft(half.position.y).toBeGreaterThan(before.y - .25);
    if (!partner) expect(onCarry).toHaveBeenLastCalledWith({ grip: 'aligned', points: [] });
  } finally {
    close();
  }
});

it('restores a parked half and seats both on contact with reduced motion', async () => {
  const { draw, step, close } = heartScene(false, true);
  const frame = { ...pickupFrame('empty'), A: 'ready' } as const;

  try {
    const [saved] = await draw(frame);
    step(16);
    expect(saved.position.distanceTo(new THREE.Vector3(-1.35, 7.31, 4.37))).toBeLessThan(.001);
    expect(saved.scale.x).toBe(1);

    const [left, right] = await draw({ ...frame, B: 'ready', joining: true });
    vi.mocked(cozyAudio.playContact).mockClear();
    step(16);
    const delay = pressDelay(frame.savedAt, Date.now());
    step(delay - 1);
    expect(cozyAudio.playContact).not.toHaveBeenCalled();
    step(1);
    expect(cozyAudio.playContact).toHaveBeenCalledExactlyOnceWith('join', 4);
    expect(left.position.toArray()).toEqual([-1, 6.5, 3.5]);
    expect(right.position.toArray()).toEqual([1, 6.5, 3.5]);
  } finally {
    close();
  }
});

it('skips the climb delay when both builders are already holding the window up', async () => {
  const { draw, step, close } = heartScene(false);
  const frame = pickupFrame('held');
  try {
    await draw(frame);
    for (let i = 0; i < 135; i++) step(16);
    await draw({ ...frame, A: 'ready', B: 'ready', joining: true });
    vi.mocked(cozyAudio.playContact).mockClear();
    step(16);
    for (let ms = 0; ms < pressDelay(frame.savedAt, Date.now()); ms += 10) step(10);
    expect(cozyAudio.playContact).toHaveBeenCalledExactlyOnceWith('join', 4);
  } finally {
    close();
  }
});
