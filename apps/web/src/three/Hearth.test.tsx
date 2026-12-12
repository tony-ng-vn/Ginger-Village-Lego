// @vitest-environment jsdom
import { createRoot, extend } from '@react-three/fiber';
import { act } from '@testing-library/react';
import { BRICK_CATALOG_BY_KIND } from '@gingerbread/domain';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { Hearth } from './Hearth';

vi.mock('three', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(import.meta.url)('three') as typeof THREE;
});

extend(THREE);

async function atHearth(reducedMotion: boolean, run: (view: {
  render: (lit: boolean) => Promise<void>;
  fire: () => THREE.Object3D | undefined;
  frame: (seconds: number) => void;
}) => Promise<void>) {
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: reducedMotion }));
  const renderer = { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn() };
  const root = createRoot(document.createElement('canvas')).configure({
    gl: renderer as unknown as THREE.WebGLRenderer,
    size: { width: 390, height: 780, top: 0, left: 0 },
    frameloop: 'never',
  });
  const variant = BRICK_CATALOG_BY_KIND.hearth_fireplace.colorVariants[0]!;
  let store!: ReturnType<typeof root.render>;
  try {
    await run({
      render: lit => act(async () => {
        store = root.render(<Hearth {...{ variant, lit }} night={false} raycast={THREE.Mesh.prototype.raycast} />);
      }),
      fire: () => store.getState().scene.getObjectByName('hearth-fire'),
      frame: seconds => store.getState().advance(seconds, false),
    });
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
}

it('shows a full fire on the first paint when loaded lit', async () => {
  await atHearth(false, async ({ render, fire }) => {
    await render(true);
    expect(fire()?.scale.y).toBe(1);
  });
});

it('blooms from a small flame after ignition and goes out when unlit', async () => {
  await atHearth(false, async ({ render, fire, frame }) => {
    await render(false);
    expect(fire()).toBeUndefined();
    await render(true);
    expect(fire()!.scale.y).toBeGreaterThan(0);
    expect(fire()!.scale.y).toBeLessThan(.6);
    for (let i = 1; i <= 24; i++) frame(i / 60);
    expect(fire()!.scale.y).toBeGreaterThan(.9);
    await render(false);
    expect(fire()).toBeUndefined();
  });
});

it('lights a full, still fire when reduced motion is enabled', async () => {
  await atHearth(true, async ({ render, fire, frame }) => {
    await render(false);
    await render(true);
    expect(fire()?.scale.y).toBe(1);
    const pose = fire()!.scale.clone();
    const rotation = fire()!.rotation.clone();
    frame(.016);
    frame(.032);
    expect(fire()!.scale.equals(pose)).toBe(true);
    expect(fire()!.rotation.equals(rotation)).toBe(true);
  });
});
