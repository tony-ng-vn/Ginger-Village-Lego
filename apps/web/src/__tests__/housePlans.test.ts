import { expect, it } from 'vitest';
import {
  BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, getOccupiedCells, isWithinPlotBounds,
} from '@gingerbread/domain';
import { housePlans, planBook, planForRoom, planStamp, displayBricks } from '../lib/housePlans';

it('keeps the original book and gives each of the next twenty houses a different roof', () => {
  expect(housePlans).toHaveLength(21);
  expect(new Set(housePlans.map(plan => plan.id)).size).toBe(21);
  expect(planBook(housePlans[0]!)).toEqual(CANONICAL_BLUEPRINT);
  const roofs = housePlans.map(plan => planBook(plan).filter(t => t.layer === 'roof')
    .map(t => getOccupiedCells(t.grid, BRICK_CATALOG_BY_KIND[t.brickKind].footprint, t.requiredRotation))
    .flat().sort().join(';'));
  expect(new Set(roofs).size).toBe(21);
});

it('keeps every paired placement supported, clear of its neighbor and inside the plot', () => {
  for (const plan of housePlans.slice(1)) {
    const book = planBook(plan);
    const taken = new Set<string>();
    expect(book.length).toBe(230);
    for (let i = 0; i < book.length; i += 2) {
      const next: string[] = [];
      for (const j of [i, i + 1]) {
        const target = book[j]!;
        const { grid, brickKind, requiredRotation, defaultColorVariant } = target;
        const part = BRICK_CATALOG_BY_KIND[brickKind];
        const base = CANONICAL_BLUEPRINT[j]!;
        const note = plan.id + ' ' + target.targetId;
        expect([target.targetId, target.kit, target.stage], note).toEqual([base.targetId, base.kit, base.stage]);
        expect(part.colorVariants.some(v => v.key === defaultColorVariant), note).toBe(true);
        expect(isWithinPlotBounds(grid, part.footprint, requiredRotation), note).toBe(true);
        if (brickKind.startsWith('heart_')) expect(grid).toEqual(base.grid);
        if (target.layer === 'roof' && grid.y >= 5) {
          const below = getOccupiedCells({ ...grid, y: grid.y - 1 }, part.footprint, requiredRotation);
          expect(below.every(cell => taken.has(cell)), note).toBe(true);
        }
        next.push(...getOccupiedCells(grid, part.footprint, requiredRotation));
      }
      for (const cell of next) {
        if (taken.has(cell)) throw new Error(plan.id + ' duplicate stud ' + cell);
        taken.add(cell);
      }
    }
  }
});

it('restores a room and its published house without depending on the invitation or browser', () => {
  for (const plan of housePlans) {
    const saved = CANONICAL_BLUEPRINT.map((t, i) => ({
      targetId: t.targetId, brickId: planStamp(plan) + 'brk_' + i, grid: t.grid,
      brickKind: t.brickKind, rotation: t.requiredRotation, colorVariant: t.defaultColorVariant,
      layer: t.layer, placedBy: t.kit, placedAtSeq: i + 1,
    }));
    expect(planForRoom(saved, 'chalet')).toBe(plan);
    const restored = displayBricks(plan, saved);
    const book = planBook(plan);
    expect(restored.every((b,i) => b.brickKind === book[i]!.brickKind && b.grid.x === book[i]!.grid.x
      && b.grid.y === book[i]!.grid.y && b.grid.z === book[i]!.grid.z
      && b.rotation === book[i]!.requiredRotation && b.colorVariant === book[i]!.defaultColorVariant)).toBe(true);
  }
  expect(planForRoom([], 'chalet')).toBe(housePlans[1]);
  expect(planForRoom([], 'missing')).toBe(housePlans[0]);
});
