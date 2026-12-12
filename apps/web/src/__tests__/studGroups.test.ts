import { describe, expect, it } from 'vitest';
import { SEEDED_SAMPLE_HOUSES } from '@gingerbread/domain';
import * as parts from '../three/StudParts';

describe('settled studded bricks', () => {
  const bricks = SEEDED_SAMPLE_HOUSES[0]!.placedBricks;
  it('keeps moving bricks and detailed parts separate without losing any pieces', () => {
    const pressing = bricks[0]!;
    const { groups, individual } = parts.groupStuds(bricks, { [pressing.brickId]: 1 });
    const grouped = groups.flatMap(group => group.bricks);
    expect(individual).toContain(pressing);
    expect(individual.some(b => b.brickKind === 'heart_left')).toBe(true);
    expect(grouped.length).toBeGreaterThan(170);
    expect(groups.length).toBeLessThanOrEqual(12);
    expect(new Set([...grouped, ...individual])).toEqual(new Set(bricks));
    expect(grouped.length + individual.length).toBe(bricks.length);
    for (const group of groups) {
      expect(group.bricks.every(b => (b.layer === 'roof') === group.roof)).toBe(true);
    }
  });

  it('hides only fully covered studs and exposes them while the next brick is moving', () => {
    const at = (x: number, y: number, z: number) => bricks.find(b =>
      b.grid.x === x && b.grid.y === y && b.grid.z === z)!;
    const lower = at(4, 0, 4);
    const corner = at(4, 1, 4);
    const wall = at(5, 1, 4);
    const visible = (list: typeof bricks, active = {}) =>
      parts.groupStuds(list, active).groups.find(g => g.bricks.includes(lower))!.studs;
    expect(visible([lower, corner])).toBe(true);
    expect(visible([lower, corner, wall])).toBe(false);
    expect(visible([lower, corner, wall], { [wall.brickId]: 15 })).toBe(true);
  });
});
