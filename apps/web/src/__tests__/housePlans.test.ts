import { expect, it } from 'vitest';
import {
  BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, getOccupiedCells, isWithinPlotBounds,
  claimBuilderSlot, createInitialPlotState, placeBrick,
} from '@gingerbread/domain';
import { housePlans, planBook, planForRoom, planStamp, displayBricks, planStep, roomColor, roomPlacement } from '../lib/housePlans';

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
    expect(planForRoom(saved, 'beacon')).toBe(plan);
    const restored = displayBricks(plan, saved);
    const book = planBook(plan);
    expect(restored.every((b,i) => b.brickKind === book[i]!.brickKind && b.grid.x === book[i]!.grid.x
      && b.grid.y === book[i]!.grid.y && b.grid.z === book[i]!.grid.z
      && b.rotation === book[i]!.requiredRotation && b.colorVariant === book[i]!.defaultColorVariant)).toBe(true);
  }
  expect(planForRoom([], 'beacon')).toBe(housePlans[1]);
  expect(planForRoom([], 'missing')).toBe(housePlans[0]);
});

it('finishes the twenty new books in real rooms, including both orders on a page', () => {
  const now = '2026-12-12T16:00:00Z';
  for (const p of housePlans.slice(1)) {
    const room = createInitialPlotState({ plotId: 'room', publicId: 'public', creatorNickname: 'Mia', now });
    const pair = claimBuilderSlot(room, { slot: 'B', nickname: 'Noah', now });
    if (!pair.ok) throw new Error(pair.error.message);
    let current = pair.value.state;
    for (let i = 0; i < 230; i++) {
      const slot = i % 4 === 1 || i % 4 === 2 ? 'A' : 'B';
      const step = planStep(p, current.placedBricks, current.stage)!;
      const piece = step[slot]!;
      const command = roomPlacement(p, piece, 'brk_' + i);
      const result = placeBrick(current, { ...command, actorSlot: slot, now });
      if (!result.ok) throw new Error(p.id + ' ' + result.error.message);
      current = result.value.state;
      const [seen] = displayBricks(p, current.placedBricks.slice(-1));
      if (seen!.brickKind !== piece.brickKind || seen!.colorVariant !== piece.defaultColorVariant ||
        seen!.grid.x !== piece.grid.x || seen!.grid.y !== piece.grid.y || seen!.grid.z !== piece.grid.z) {
        throw new Error(p.id + ' changed a brick on reload, step ' + step.number);
      }
    }
    expect(current.lightsOnFinaleTriggered).toBe(true);
    expect(planForRoom(current.placedBricks)).toBe(p);
  }
});

it('can repaint a projected brick even when the saved part has a different finish', () => {
  const plan = housePlans[1]!;
  const pane = planBook(plan).find(p => p.brickKind === 'sugar_pane' && p.grid.y === 5)!;
  for (const color of BRICK_CATALOG_BY_KIND.sugar_pane.colorVariants) {
    const stored = roomPlacement(plan, pane, 'brk_1');
    const colorVariant = roomColor(plan, pane.targetId, color.key);
    expect(BRICK_CATALOG_BY_KIND[stored.brickKind].colorVariants.some(v => v.key === colorVariant)).toBe(true);
    const [shown] = displayBricks(plan, [{ ...stored, placedAtSeq: 1, placedBy: pane.kit, colorVariant }]);
    expect(shown?.colorVariant).toBe(color.key);
  }
});

it('starts every new book with a different parquet layout in mirrored pairs', () => {
  const designs = new Set<string>();
  for (const plan of housePlans.slice(1)) {
    const floor = planBook(plan).slice(0, 32);
    const studs = new Set<string>();
    for (let i = 0; i < floor.length; i += 2) {
      const a = floor[i]!;
      const b = floor[i + 1]!;
      expect(a.grid.x + b.grid.x).toBe(a.requiredRotation === 0 ? 14 : 15);
      expect(a.grid.z).toBe(b.grid.z);
      expect(a.defaultColorVariant).toBe(b.defaultColorVariant);
      for (const t of [a, b]) {
        for (const cell of getOccupiedCells(t.grid, BRICK_CATALOG_BY_KIND[t.brickKind].footprint, t.requiredRotation)) {
          studs.add(cell);
        }
      }
    }
    expect(studs.size).toBe(64);
    designs.add(floor.map(t => t.requiredRotation + t.defaultColorVariant).join('/'));
  }
  expect(designs.size).toBe(20);
});
