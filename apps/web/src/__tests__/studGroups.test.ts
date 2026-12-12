import { describe, expect, it } from 'vitest';
import { SEEDED_SAMPLE_HOUSES } from '@gingerbread/domain';
import { groupStuds } from '../three/studGroups';

describe('settled studded bricks', () => {
  const bricks = SEEDED_SAMPLE_HOUSES[0]!.placedBricks;
  it('keeps moving bricks and detailed parts separate without losing any pieces', () => {
    const pressing = bricks[0]!;
    const { groups, individual } = groupStuds(bricks, { [pressing.brickId]: 1 });
    const grouped = groups.flatMap(group => group.bricks);
    expect(individual).toContain(pressing);
    expect(individual.some(b => b.brickKind === 'heart_left')).toBe(true);
    expect(grouped.length).toBeGreaterThan(170);
    // The candy finish adds one batch to this cottage.
    expect(groups.length).toBeLessThanOrEqual(13);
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
      groupStuds(list, active).groups.find(g => g.bricks.includes(lower))!.studs;
    expect(visible([lower, corner])).toBe(true);
    expect(visible([lower, corner, wall])).toBe(false);
    expect(visible([lower, corner, wall], { [wall.brickId]: 15 })).toBe(true);
  });

  it('keeps the piped roof trim out of the plain biscuit batches even at the same width', () => {
    const { groups } = groupStuds(bricks);
    const trim = groups.filter(group => group.finish === 'icing').flatMap(group => group.bricks);
    expect(trim.length).toBeGreaterThan(0);
    expect(trim).toEqual(expect.arrayContaining(bricks.filter(b => b.brickKind === 'icing_brick')));
    expect(trim.every(b => b.brickKind === 'icing_square' || b.brickKind === 'icing_brick')).toBe(true);
  });

  it('batches candy and biscuit with their own finishes even when their visible molds match', () => {
    const biscuit = bricks.find(brick => brick.brickKind === 'biscuit_square')!;
    const candy = {
      ...biscuit,
      brickId: 'candy',
      brickKind: 'candy_square' as const,
      colorVariant: 'peppermint_red',
      grid: { ...biscuit.grid, x: biscuit.grid.x + 1 },
    };
    const { groups } = groupStuds([biscuit, candy]);
    expect(groups).toMatchObject([
      { finish: 'biscuit', bricks: [biscuit] },
      { finish: 'candy', bricks: [candy] },
    ]);
  });
});
