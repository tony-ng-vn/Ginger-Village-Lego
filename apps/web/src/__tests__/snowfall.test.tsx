import { createRoot, extend, type RootState } from '@react-three/fiber';
import { act } from '@testing-library/react';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { Snowfall } from '../three/Snowfall';

extend(THREE);

it('animates one static point batch and stops updating it for reduced motion', async () => {
  const preference = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal('matchMedia', () => preference);
  const renderer = { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn() };
  const root = createRoot(document.createElement('canvas')).configure({
    gl: renderer as unknown as THREE.WebGLRenderer,
    size: { width: 800, height: 600, top: 0, left: 0 },
    frameloop: 'never',
  });

  try {
    let state!: RootState;
    await act(async () => {
      state = root.render(<Snowfall count={355} />).getState();
    });
    expect(state.scene.children).toHaveLength(1);
    const snow = state.scene.children[0] as THREE.Points;
    expect(snow.isPoints).toBe(true);
    const geometry = snow.geometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(position.count).toBe(355);
    expect(geometry.drawRange.count).toBe(60);
    expect(state.internal.subscribers).toHaveLength(0);

    const setReducedMotion = (matches: boolean) => act(() => {
      preference.matches = matches;
      preference.dispatchEvent(Object.assign(new Event('change'), { matches }));
    });
    setReducedMotion(false);
    expect(geometry.drawRange.count).toBe(355);
    const version = position.version;
    state.advance(.016, false, state);
    const material = snow.material;
    expect(material).toHaveProperty('uniforms.time.value', .016);
    expect(position.version).toBe(version);

    setReducedMotion(true);
    expect(snow.geometry).toBe(geometry);
    expect(geometry.drawRange.count).toBe(60);
    expect(state.internal.subscribers).toHaveLength(0);
    state.advance(.032, false, state);
    expect(material).toHaveProperty('uniforms.time.value', .016);
    expect(material).toHaveProperty('uniforms.glintEnabled.value', 0);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
