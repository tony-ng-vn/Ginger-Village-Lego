import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { builderAt, delivery, liftPiece, station, walkHome } from '../three/builderWalk';

it('keeps the builder outside the wall when putting in a pane, looking at it from either side', () => {
  for (const z of [-3.5, 3.5]) {
    for (const side of [-1, 1]) {
      for (const rear of [true, false]) {
        const base = station(side, false, false, rear);
        const spot = new Vector3(side * 1.5, 3.22, z);
        const trip = delivery(base, liftPiece(base, 1100), spot);
        const feet = builderAt(trip.at(trip.duration), base);
        expect(Math.sign(z) * feet.z).toBeGreaterThan(4.3);
      }
    }
  }
});

it('holds the lift above the roof until it clears the eaves', () => {
  const base = station(-1, false, false, false);
  const roof = { x: -1, y: 6.1, z: 0, yaw: 2.1, bend: .7 };
  const home = walkHome(base, roof);
  for (let frame = 0; frame < 90; frame++) {
    const feet = home.at(frame * 16.67);
    if (feet.z < 4) expect(feet.y).toBeGreaterThanOrEqual(6);
  }
});

it('takes the back lights around the house, then returns by the same side', () => {
  for (const side of [-1, 1]) {
    const base = station(side, false, true, false);
    const spot = new Vector3(0, 5.22, -4.5);
    const trip = delivery(base, liftPiece(base, 1000), spot);
    const home = walkHome(base, builderAt(trip.at(trip.duration), base));
    for (let frame = 0; frame <= 60; frame++) {
      const load = trip.at(frame / 60 * trip.duration);
      const feet = home.at(frame / 60 * home.duration);
      if (Math.abs(load.position.z) < 4.2) expect(load.position.x * side).toBeGreaterThan(5);
      if (Math.abs(feet.z) < 4.2) expect(feet.x * side).toBeGreaterThan(5);
    }
  }
});
