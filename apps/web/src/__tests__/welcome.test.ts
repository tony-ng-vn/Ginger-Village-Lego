import { expect, it } from 'vitest';
import { getVillageHousePlacement } from '../three/coords';
import { drift, gatePose, pawprint } from '../three/welcome';

it('follows the snowy tracks, lands outside the gate and leaves the steps clear', () => {
  const start = gatePose(0);
  expect(start.x).toBeCloseTo(pawprint(8).x);
  expect(start.z).toBeCloseTo(pawprint(8).z);
  const peak = gatePose(.16);
  expect(peak.y).toBeGreaterThan(.4);
  expect(gatePose(.32).y).toBeCloseTo(0);
  expect(gatePose(1.28).x).toBeCloseTo(pawprint(0).x);
  for (let i = 0; i < 200; i++) {
    const here = gatePose(i / 100);
    expect(here.y).toBeGreaterThanOrEqual(0);
    expect(here.z).toBeGreaterThan(10.35);
    const next = gatePose((i + 1) / 100);
    expect(Math.hypot(here.x - next.x, here.y - next.y, here.z - next.z)).toBeLessThan(.14);
  }
  const end = gatePose(3);
  expect(end.x).toBeGreaterThan(2.2);
  expect(end.y).toBe(0);
  expect(gatePose(10)).toEqual(end);
  expect(gatePose(0, true)).toEqual(end);
  expect(gatePose(.16, true).y).toBeGreaterThan(.4);
  expect(gatePose(3, true)).toEqual(end);
});

it('keeps the visitor and all nine prints out of snowbanks along the entire bend', () => {
  for (let i = 0; i < 400; i++) {
    const { position, yaw } = getVillageHousePlacement(i);
    for (let step = 0; step <= 8; step++) {
      const { x, z } = pawprint(step);
      const worldZ = position[2] + z * Math.cos(yaw) - x * Math.sin(yaw);
      // Include the next mesh row, since the height is interpolated between rows.
      if (drift(worldZ + 105 / 96) > 0) throw Error('Drift covers print ' + step + ' at house ' + i);
    }
  }
});
