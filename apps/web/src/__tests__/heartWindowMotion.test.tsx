import { createRoot, extend } from '@react-three/fiber';
import { act } from '@testing-library/react';
import * as THREE from 'three';
import { BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, getRotatedFootprint } from '@gingerbread/domain';
import { expect, it, vi } from 'vitest';
import { cozyAudio } from '../lib/audio';
import { pressDelay, type HeartFrame } from '../lib/useHeartPage';
import { BuilderTrack } from '../three/builderTrack';
import { builderAt, station } from '../three/builderWalk';
import { HeartWindow } from '../three/HeartWindow';
import { gridToWorldCenter } from '../three/coords';

vi.mock('three', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(import.meta.url)('three') as typeof THREE;
});
vi.mock('../lib/audio', () => ({
  cozyAudio: {
    playContact: vi.fn(() => 200), playWindowNote: vi.fn(), playWindowChord: vi.fn(), isMuted: () => true,
  },
}));
vi.mock('../three/Lanterns', () => ({ glowMap: null }));
vi.mock('../three/CarriedBrick', () => ({ soundPickup: vi.fn() }));
vi.mock('../three/BuilderName', () => ({ BuilderName: () => null }));
vi.mock('../three/StudParts', () => ({ StudBrick: () => null }));

extend(THREE);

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

it.each([
  { wide: true, partnerReady: true },
  { wide: true, partnerReady: false },
  { wide: false, partnerReady: true },
  { wide: false, partnerReady: false },
])('finishes a fast pickup on the shared approach when wide=$wide and partnerReady=$partnerReady', async ({
  wide, partnerReady,
}) => {
  const tracks = { A: new BuilderTrack(-1), B: new BuilderTrack(1) };
  for (const track of Object.values(tracks)) {
    track.moveTo(station(track.base.side, wide, false, false));
    const side = track.base.side;
    track.feet = builderAt({ position: new THREE.Vector3(side, 6.5, 2.5), yaw: -side * 2.16 }, track.base, 6);
  }
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
  let time = 1000;
  const now = vi.spyOn(performance, 'now').mockImplementation(() => time);
  const wall = vi.spyOn(Date, 'now').mockReturnValue(10000);
  const renderer = { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn() };
  const root = createRoot(document.createElement('canvas')).configure({
    gl: renderer as unknown as THREE.WebGLRenderer,
    size: { width: wide ? 1280 : 390, height: 800, top: 0, left: 0 },
    frameloop: 'never',
  });
  const savedAt = new Date(9520).toISOString();
  const frame: HeartFrame = {
    A: 'held', B: partnerReady ? 'ready' : 'held', joining: false, savedAt,
    lit: false, onLight: vi.fn(), onFinish: vi.fn(),
  };
  const hand = { current: null };
  const draw = (frame: HeartFrame) => root.render(<HeartWindow frame={frame} tracks={tracks} hand={hand}
    viewer="A" names={{ A: 'Mia', B: 'Noah' }} onCarry={vi.fn()} />);

  try {
    let store!: ReturnType<typeof root.render>;
    await act(async () => { store = draw(frame); });
    const state = store.getState();
    const step = (ms: number) => {
      time += ms;
      state.advance((time - 1000) / 1000, false);
      for (const track of Object.values(tracks)) track.sample(time, false);
    };
    const [left, right] = state.scene.children as [THREE.Group, THREE.Group];
    step(16);
    const pickup = left.position.clone();
    const small = left.scale.x;
    const feet = (track: BuilderTrack) => new THREE.Vector3(track.feet.x, track.feet.y, track.feet.z);
    const returning = feet(tracks.A);
    const partner = right.position.clone();

    await act(async () => { draw({ ...frame, A: 'ready', B: 'ready', joining: true }); });
    vi.mocked(cozyAudio.playContact).mockClear();
    step(16);
    expect.soft(left.position.distanceTo(pickup), 'first joint frame moved the loose half').toBeLessThan(.1);
    expect.soft(left.scale.x, 'first joint frame resized the loose half').toBeCloseTo(small, 2);
    expect.soft(feet(tracks.A).distanceTo(returning), 'first joint frame moved the returning builder').toBeLessThan(.1);
    expect.soft(right.position.distanceTo(partner), 'first joint frame moved the partner half').toBeLessThan(.1);

    const delay = pressDelay(savedAt, Date.now());
    for (let ms = 10; ms < delay; ms += 10) {
      const before = left.position.clone();
      const previousFeet = feet(tracks.A);
      step(10);
      expect.soft(left.position.distanceTo(before), `half at ${ms} ms`).toBeLessThan(1.45);
      expect.soft(feet(tracks.A).distanceTo(previousFeet), `builder at ${ms} ms`).toBeLessThan(1.45);
      expect.soft(clipsHouse(left, -1) || clipsHouse(right, 1), `eave clearance at ${ms} ms`).toBe(false);
      for (const track of Object.values(tracks)) {
        expect.soft(house.some(box => box.containsPoint(feet(track))), `boot clearance at ${ms} ms`).toBe(false);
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
      expect(half.position.toArray()).toEqual([i ? 1 : -1, 6.5, 3.5]);
      expect(half.rotation.y).toBeCloseTo(0);
      expect(half.rotation.z).toBeCloseTo(0);
    }
  } finally {
    act(() => root.unmount());
    now.mockRestore();
    wall.mockRestore();
    vi.unstubAllGlobals();
  }
});
