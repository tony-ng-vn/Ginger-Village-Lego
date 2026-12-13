import { describe, expect, it } from 'vitest';
import {
  BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, housePlans, planBook, fitProblem, verifyBook,
  type PlacedBrick, type BlueprintTarget,
} from '../index.js';

function placed(piece: BlueprintTarget, i: number): PlacedBrick {
  return {
    brickId: 'brick-' + i, brickKind: piece.brickKind, layer: piece.layer, grid: piece.grid,
    rotation: piece.requiredRotation, colorVariant: piece.defaultColorVariant, targetId: piece.targetId,
    placedAtSeq: i + 1, placedBy: piece.kit,
  };
}

describe('a shared picture book', () => {
  it('lets either person go first on every illustrated page of every house', () => {
    for (const plan of housePlans) {
      const book = planBook(plan);
      for (const first of [0, 1]) {
        const built: PlacedBrick[] = [];
        for (let i = 0; i < book.length; i++) {
          const brick = placed(book[i ^ first]!, i);
          const problem = fitProblem(built, brick);
          if (problem) throw new Error([plan.id, i, brick.brickKind, problem].join('/'));
          built.push(brick);
        }
        expect(verifyBook(plan, built)).toEqual([]);
      }
    }
  });

  it('accepts a single connecting stud and a hanging ornament, never a collision or a floating wall', () => {
    const base = { ...placed(CANONICAL_BLUEPRINT[0]!, 0), grid: { x: 6, y: 0, z: 5 } };
    expect(BRICK_CATALOG_BY_KIND[base.brickKind].footprint).toEqual({ w: 2, h: 1, d: 1 });
    const hanging = { ...base, grid: { x: 7, y: 1, z: 5 }, rotation: 90 as const };
    expect(fitProblem([base], hanging)).toBeNull();
    expect(fitProblem([hanging], base)).toBeNull();
    const beside = { ...base, grid: { x: 8, y: 1, z: 5 } };
    expect(fitProblem([base, hanging], beside)).toBe('unsupported');
    expect(fitProblem([base, hanging], { ...beside, brickKind: 'door_wreath' })).toBeNull();
    expect(fitProblem([base], { ...beside, brickKind: 'door_wreath' })).toBe('unsupported');
    expect(fitProblem([base, hanging], { ...base, grid: { x: 6, y: 1, z: 6 } })).toBe('occupied');
    for (const grid of [{ x: 15, y: 0, z: 5 }, { x: 2, y: 12, z: 1 }, { x: .5, y: 0, z: 0 }]) {
      expect(fitProblem([], { ...base, grid })).toBe('outside');
    }
  });

  it('checks earlier steps on demand and accepts twins swapped between matching studs', () => {
    const plan = housePlans[0]!;
    const built = planBook(plan).slice(0, 20).map(placed);
    const [left, right] = built;
    expect(left!.brickKind).toBe(right!.brickKind);
    built[0] = { ...right!, targetId: left!.targetId, rotation: 180 };
    built[1] = { ...left!, targetId: right!.targetId };
    expect(verifyBook(plan, built)).toEqual([]);

    const missed = [4, 7, 10];
    for (const i of missed) built[i] = { ...built[i]!, grid: { x: 0, y: 0, z: i } };
    expect(verifyBook(plan, built).map(({ step, brick }) => [step, brick.brickId])).toEqual([
      [3, 'brick-4'], [4, 'brick-7'], [6, 'brick-10'],
    ]);
    expect(verifyBook(plan, [built[18]!])).toEqual([]);
  });
});
