import { expect, it } from 'vitest';
import { ground } from '../three/workPath';
import { BLUEPRINT_BY_TARGET_ID, SEEDED_SAMPLE_HOUSES } from '@gingerbread/domain';
import { station, walkHome } from '../three/builderWalk';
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

it('continues from the last light, climbs down outside the wall and meets the other builder on foot', () => {
  const house = ground(SEEDED_SAMPLE_HOUSES[0]!.placedBricks.filter(p => p.targetId !== null));
  for (const side of [-1, 1]) {
    const from = { x: side * .7, y: 4.2, z: side * -5.2, yaw: side * -.62, bend: 0 };
    const route = walkHome(station(side, false, true, false), from, house);
    let last = homecomingPose(0, side, route);
    expect(last).toEqual(from);
    for (let tick = 1; tick <= 390; tick++) {
      const next = homecomingPose(tick / 60, side, route);
      const distance = Math.hypot(next.x - last.x, next.z - last.z, next.y - last.y);
      expect(distance).toBeLessThan(.8);
      if (Math.abs(next.z) < 4.15) expect(Math.abs(next.x)).toBeGreaterThan(4.5);
      last = next;
    }
    expect(last).toMatchObject({ y: 0, z: 4.8 });
    expect(homecomingPose(16, side, route)).toEqual(last);
  }
});
