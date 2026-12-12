// @vitest-environment jsdom
import { useReducedMotion } from '../lib/useReducedMotion';
import { useRef } from 'react';
import { act } from '@testing-library/react';
import type { Group } from 'three';
import { expect, it, vi } from 'vitest';
import { testRoot } from './testRoot';
import { useRoofLift } from '../three/StudParts';

function Roof({ lifted }: { lifted: boolean }) {
  const group = useRef<Group>(null);
  const still = useReducedMotion();
  useRoofLift(group, lifted, still);
  return <group ref={group} />;
}

it('finishes a roof lift immediately when the visitor switches on reduced motion', async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', () => media);
  const root = testRoot();
  try {
    let store!: ReturnType<typeof root.render>;
    await act(async () => { store = root.render(<Roof lifted={false} />); });
    const state = store.getState();
    Object.assign(state.gl, { shadowMap: {} });
    const roof = state.scene.children[0]!;
    await act(async () => { root.render(<Roof lifted />); });
    state.advance(.016, false);
    expect(roof.position.y).toBeGreaterThan(0);
    expect(roof.visible).toBe(true);
    await act(async () => {
      media.matches = true;
      media.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
    });
    state.advance(.032, false);
    expect(roof.visible).toBe(false);
    await act(async () => { root.render(<Roof lifted={false} />); });
    state.advance(.048, false);
    expect(roof.visible).toBe(true);
    expect(roof.position.y).toBe(0);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
