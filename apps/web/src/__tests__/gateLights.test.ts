import { describe, expect, it } from 'vitest';
import { homecomingPose } from '../three/coords';
import { gateLights, gateBrightness } from '../three/gateLights';

describe('the path to the front door', () => {
  it('lights each sugar drop when the builder passes it on either side', () => {
    for (const side of [-1, 1]) {
      const drops = gateLights.filter(light => light.z > 6 && Math.sign(light.x) === side);
      expect(drops).toHaveLength(3);
      for (const drop of drops) {
        const feet = homecomingPose(drop.at / 1000, side);
        expect(Math.abs(feet.x - drop.x)).toBeLessThan(.12);
        expect(gateBrightness(drop.at, drop.at)).toBeGreaterThan(.9);
        expect(gateBrightness(drop.at, drop.at - 340)).toBe(0);
      }
    }
  });

  it('sends the light up both candy canes before handing the scene to the windows', () => {
    for (const side of [-1, 1]) {
      const cane = gateLights.filter(light => light.z < 6 && Math.sign(light.x) === side);
      const base = cane[0]!;
      const tip = cane.at(-1)!;
      expect(base.y).toBeLessThan(.6);
      expect(tip.y).toBeGreaterThan(2);
      expect(tip.at).toBeGreaterThan(base.at);
      expect(tip.at).toBeLessThan(4450);
      expect(gateBrightness(tip.at, base.at)).toBe(0);
    }
    for (const { at } of gateLights) {
      expect(gateBrightness(at, 0)).toBe(0);
      expect(gateBrightness(at, 4620)).toBe(0);
    }
  });
});
