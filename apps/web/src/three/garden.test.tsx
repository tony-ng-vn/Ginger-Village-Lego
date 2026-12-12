// @vitest-environment jsdom
import { testRoot } from '../__tests__/testRoot';
import { act } from '@testing-library/react';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Gumdrops } from './Gumdrops';
import { CandyCane } from './Confections';

it('keeps the same geometry budget for twenty matching gardens and preserves custom colors', async () => {
  const root = testRoot();
  const mint = '#28a277';
  const ruby = '#d9383a';
  let state!: ReturnType<typeof root.render>;
  const render = async (count: number, night = false, first = mint) => {
    await act(async () => {
      state = root.render(<>
        {Array.from({ length: count }, (_, i) => {
          const color = i ? mint : first;
          return (
            <group key={i} position={[i * 22, 0, 0]}>
              <CandyCane color={color} />
              <Gumdrops color={color} kind="gumdrop_garden_border" night={night} raycast={THREE.Mesh.prototype.raycast} />
            </group>
          );
        })}
      </>);
    });
    const rows = state.getState().scene.children.map(lot =>
      lot.getObjectsByProperty('type', 'Mesh').map(obj => (obj as THREE.Mesh).geometry));
    expect(rows).toHaveLength(count);
    return rows;
  };
  const colors = (row: THREE.BufferGeometry[]) => row.map(g => g.getAttribute('color').array.join(',')).join('/');
  try {
    const [garden] = await render(1);
    const budget = new Set(garden).size;
    expect(budget).toBeGreaterThan(0);
    const day = colors(garden!);
    const row = await render(20);
    expect(new Set(row.flat()).size).toBe(budget);
    const changed = await render(20, false, ruby);
    expect(colors(changed[0]!) === day).toBe(false);
    expect(colors(changed[1]!) === day).toBe(true);
    const night = await render(20, true);
    expect(colors(night[0]!) === day).toBe(false);
    expect(new Set(night.flat()).size).toBe(budget);
    expect(colors((await render(1))[0]!) === day).toBe(true);
  } finally {
    act(() => root.unmount());
  }
});
