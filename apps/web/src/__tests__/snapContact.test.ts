import { describe, expect, it } from 'vitest';
import { burstMs } from '../lib/bursts';
import { snapContact, snapGrainHeight } from '../three/snapContact';

describe('snap contact', () => {
  it.each([
    { base: { w: 4, d: 1 }, viewX: 0.6, viewZ: 1, studX: 1.5, studZ: 0, nx: 0, nz: 1 },
    { base: { w: 1, d: 4 }, viewX: -1, viewZ: -0.4, studX: 0, studZ: -1.5, nx: -1, nz: 0 },
    { base: undefined, viewX: 0, viewZ: -1, studX: 0, studZ: 0, nx: 0, nz: -1 },
  ])('places the effect at a facing stud with base $base', ({ base, viewX, viewZ, studX, studZ, nx, nz }) => {
    const { glint, grains } = snapContact(base, viewX, viewZ);
    const glintFromStud = (glint.x - studX) * nx + (glint.z - studZ) * nz;
    expect(glintFromStud).toBeGreaterThanOrEqual(0.5);
    expect(glintFromStud).toBeLessThan(0.55);
    expect((glint.x - studX) * nz - (glint.z - studZ) * nx).toBeCloseTo(0);

    expect(grains).toHaveLength(3);
    for (const grain of grains) {
      const fromStud = (grain.x - studX) * nx + (grain.z - studZ) * nz;
      expect(fromStud).toBeGreaterThan(0.33);
      expect(Math.hypot(grain.x - studX, grain.z - studZ)).toBeLessThan(0.44);
      expect(grain.vx * nx + grain.vz * nz).toBeGreaterThan(0);
    }
  });

  it('keeps the grains in a short hop above the contact plane', () => {
    const { grains } = snapContact(undefined, 0, 1);
    const duration = burstMs.snap / 1000;
    for (const grain of grains) {
      const start = snapGrainHeight(grain.y, grain.lift, 0);
      const mid = snapGrainHeight(grain.y, grain.lift, 0.1);
      const end = snapGrainHeight(grain.y, grain.lift, duration);
      expect(start).toBeCloseTo(grain.y);
      expect(mid - start).toBeGreaterThan(0);
      expect(mid - start).toBeLessThan(0.1);
      expect(end).toBeLessThan(start);
      expect(end).toBeGreaterThan(-0.12);
      expect(Math.hypot(grain.vx, grain.vz) * duration).toBeLessThan(0.45);
    }
  });
});
