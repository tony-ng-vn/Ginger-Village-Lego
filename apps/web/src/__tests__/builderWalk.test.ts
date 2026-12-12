import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { builderAt, delivery, liftHalf, liftPiece, station, walkHome, watchWindow } from '../three/builderWalk';

describe('working together', () => {
  it('leaves the next piece where it was tapped while its builder finishes walking back', () => {
    for (const wide of [false, true]) {
      for (const side of [-1, 1]) {
        const base = station(side, wide, false, false);
        const waiting = liftPiece(base, 0);
        for (const start of [
          { x: base.x - side, y: 0, z: base.z, yaw: base.yaw - side * .65, bend: 0 },
          { x: 2 * side, y: 5.6, z: 4.2, yaw: -side * 2, bend: .3 },
        ]) {
          const contact = liftPiece(base, 0, start);
          expect(contact.position.toArray()).toEqual(waiting.position.toArray());
          expect(contact.yaw).toBe(waiting.yaw);
          const feet = builderAt(contact, base);
          expect(feet).toEqual(start);
          const firstStep = builderAt(liftPiece(base, 16, start), base);
          expect(Math.hypot(firstStep.x - feet.x, firstStep.y - feet.y, firstStep.z - feet.z)).toBeLessThan(.2);
          expect(liftPiece(base, 1600, start)).toEqual(liftPiece(base, 1600));
        }
      }
    }
  });

  it('lifts the heart by its frame and clears the front corner before crossing the wall', () => {
    for (const wide of [false, true]) {
      for (const side of [-1, 1]) {
        const base = station(side, wide, false, false);
        const hover = new Vector3(side * 2.56, 7.99, 5.31);
        const start = { x: base.x, yaw: base.yaw, y: 0, bend: 0, z: base.z + 1 };
        const waiting = liftHalf(base, 0, hover, start);
        expect(waiting.position.x).toBeCloseTo(liftPiece(base, 0).position.x);
        expect(builderAt(waiting, base)).toEqual(start);
        for (let ms = 0; ms < 1300; ms += 16) {
          const half = liftHalf(base, ms, hover, start);
          expect(half.position.y).toBeGreaterThanOrEqual(1.39 * half.scale);
          if (half.position.z < 4.7) expect(half.position.x * side).toBeGreaterThan(5);
        }
        const raised = liftHalf(base, Infinity, hover, start);
        expect(raised.position.toArray()).toEqual(hover.toArray());
        expect(raised.scale).toBe(1);
      }
    }
  });

  it('lets go together, faces the other builder and lands outside the front wall', () => {
    for (const wide of [false, true]) {
      for (const side of [-1, 1]) {
        const base = station(side, wide, false, false);
        const joined = { position: new Vector3(side, 6.5, 3.5), yaw: -side * 1.98 };
        expect(watchWindow(base, joined, 100)).toEqual(builderAt(joined, base));
        const smiling = watchWindow(base, joined, 670);
        expect(smiling.y).toBeGreaterThan(5);
        expect(smiling.yaw * side).toBeLessThan(0);
        expect(Math.abs(smiling.yaw)).toBeLessThan(.95);
        for (let ms = 420; ms <= 1980; ms += 20) {
          const feet = watchWindow(base, joined, ms);
          expect(feet.x * side).toBeGreaterThan(2);
          expect(feet.z).toBeGreaterThan(4.6);
        }
        const landed = watchWindow(base, joined, 1980);
        expect(landed.x).toBeCloseTo(base.x);
        expect(landed.y).toBe(0);
      }
    }
  });

  it('bends for the piece, lifts before walking and waits clear of the first floor', () => {
    for (const side of [-1, 1]) {
      const base = station(side, false, false, false);
      const crouch = builderAt(liftPiece(base, 0), base);
      const up = builderAt(liftPiece(base, 260), base);
      const waiting = builderAt(liftPiece(base, 1350), base);
      expect(crouch.bend).toBeGreaterThan(.6);
      expect(up.bend).toBeLessThan(.1);
      expect(Math.abs(up.z - crouch.z)).toBeLessThan(.2);
      expect(crouch.z - waiting.z).toBeGreaterThan(1);
      expect(waiting.z).toBeGreaterThan(4.5);
      expect(waiting.x * side).toBeGreaterThan(1.7);
      expect(waiting.y).toBeCloseTo(0);
      expect(liftPiece(base, 3000)).toEqual(liftPiece(base, 1350));
    }
  });

  it('keeps the builders on their own sides at the rear and while carrying on a wide screen', () => {
    for (const wide of [true, false]) {
      for (const side of [-1, 1]) {
        const a = station(side, wide, false, false);
        const b = station(side, wide, false, true);
        for (const elapsed of [0, 100, 400, 810]) {
          const front = builderAt(liftPiece(a, elapsed), a);
          const back = builderAt(liftPiece(b, elapsed), b);
          expect(front.x * side).toBeGreaterThan(wide ? 5 : 1.5);
          expect(front.x + back.x).toBeCloseTo(0);
          expect(front.z + back.z).toBeCloseTo(0);
        }
      }
    }
  });

  it('takes the brick to the roof and returns without rewinding the grip or the clock', () => {
    const base = station(-1, false, false, false);
    const hand = liftPiece(base, 560);
    const hover = new Vector3(-1.5, 7.22, 3.5);
    const run = delivery(base, hand, hover);
    const start = run.at(0);
    expect(start.position.toArray()).toEqual(hand.position.toArray());
    hand.position.set(40, 50, 60);
    expect(run.at(0)).toEqual(start);
    const middle = run.at(run.duration * .6);
    expect(middle.position.y).toBeGreaterThan(start.position.y + 2);
    const end = run.at(run.duration);
    expect(end.position.distanceTo(hover)).toBeLessThan(.001);
    const feet = builderAt(end, base);
    expect(feet.y).toBeGreaterThan(5);
    const home = walkHome(base, feet);
    expect(home.at(0).x).toBeCloseTo(feet.x);
    expect(home.at(home.duration).x).toBeCloseTo(base.x);
    expect(home.at(home.duration).y).toBeCloseTo(0);
    expect(home.at(home.duration).z).toBeCloseTo(base.z);
  });

  it('spends no extra travel time on an aligned drag or when motion is reduced', () => {
    const base = station(1, false, true, false);
    const held = liftPiece(base, 500);
    const exact = delivery(base, held, held.position);
    expect(exact.duration).toBe(0);
    const spot = new Vector3(0, 3, 2);
    const quiet = delivery(base, held, spot, true);
    expect(quiet.duration).toBe(0);
    expect(quiet.at(0).position.toArray()).toEqual(spot.toArray());
  });
});
