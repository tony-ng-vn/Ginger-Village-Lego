import { expect, it } from 'vitest';
import { BLUEPRINT_BY_TARGET_ID } from '@gingerbread/domain';
import { homecomingPose, studToWorldCenter } from '../three/coords';

it('brings both builders through the gap between the canes and stops them at the door', () => {
  for (const side of [-1, 1]) {
    const cane = BLUEPRINT_BY_TARGET_ID[side < 0 ? 's4_cane_left' : 's4_cane_right']!;
    const [cx, , cz] = studToWorldCenter(cane.grid);
    let clearance = Infinity;
    for (let tick = 0; tick <= 360; tick++) {
      const { x, z } = homecomingPose(tick / 60, side);
      clearance = Math.min(clearance, Math.hypot(x - cx, z - cz));
    }
    expect(clearance).toBeGreaterThan(0.9);
    expect(homecomingPose(6, side).x).toBeCloseTo(side * 0.46);
    expect(homecomingPose(6, side).z).toBeCloseTo(4.8);
  }
});
