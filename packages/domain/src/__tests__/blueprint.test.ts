import { describe, expect, it } from 'vitest';
import {
  BRICK_CATALOG,
  BRICK_CATALOG_BY_KIND,
  CANONICAL_BLUEPRINT,
  getBuildStep,
  getOccupiedCells,
  getStageKitTargets,
  getStageTargets,
  isColorVariantValid,
  isValidRotation,
  isWithinPlotBounds,
  SURPRISE_ANCHORS,
  VALID_SURPRISE_VESSELS,
  type StageNumber,
} from '../index.js';

describe('Canonical Brick Catalog & 4-Stage Balanced Split Kit Blueprint', () => {
  it('defines valid catalog entries with non-empty color palettes and positive footprints', () => {
    expect(BRICK_CATALOG.length).toBeGreaterThanOrEqual(30);
    for (const entry of BRICK_CATALOG) {
      expect(entry.footprint.w).toBeGreaterThan(0);
      expect(entry.footprint.h).toBeGreaterThan(0);
      expect(entry.footprint.d).toBeGreaterThan(0);
      expect([1, 2, 4]).toContain(entry.rotationSymmetry);
      expect(entry.colorVariants.length).toBeGreaterThan(0);
      expect(isColorVariantValid(entry.brickKind, entry.defaultColorVariant)).toBe(true);
    }
  });

  it('has at least 100 steps for each builder with unique IDs and valid catalog references', () => {
    expect(CANONICAL_BLUEPRINT.length).toBeGreaterThanOrEqual(200);


    const ids = new Set<string>();
    for (const target of CANONICAL_BLUEPRINT) {
      expect(ids.has(target.targetId)).toBe(false);
      ids.add(target.targetId);

      const def = BRICK_CATALOG_BY_KIND[target.brickKind];
      expect(def).toBeDefined();
      expect(isValidRotation(target.requiredRotation)).toBe(true);
      expect(isColorVariantValid(target.brickKind, target.defaultColorVariant)).toBe(true);
      expect(isWithinPlotBounds(target.grid, def.footprint, target.requiredRotation)).toBe(true);
    }
  });

  it('gives both people a small part on every page and supports either order', () => {
    const done: { targetId: string }[] = [];
    const solid = new Set<string>();
    for (const stage of [1, 2, 3, 4] as const) {
      for (let step = getBuildStep(done, stage); step; step = getBuildStep(done, stage)) {
        expect(step.number).toBe(done.length / 2 + 1);
        expect(step.total).toBe(CANONICAL_BLUEPRINT.length / 2);
        const cells: string[] = [];
        for (const slot of ['A', 'B'] as const) {
          const part = step[slot]!;
          expect(part?.kit).toBe(slot);
          const { footprint } = BRICK_CATALOG_BY_KIND[part.brickKind];
          expect(footprint.w * footprint.d).toBeLessThanOrEqual(4);
          if (part.category === 'structure') expect(footprint.h).toBe(1);
          const occupied = getOccupiedCells(part.grid, footprint, part.requiredRotation);
          const supported = occupied.some((cell) => {
            const [x, y, z] = cell.split(',').map(Number) as [number, number, number];
            return y === 0 || solid.has([x, y - 1, z].join(',')) ||
              (part.layer !== 'roof' && (solid.has([x, y, z - 1].join(',')) ||
                solid.has([x, y, z + 1].join(','))));
          });
          expect(supported, part.targetId).toBe(true);
          cells.push(...occupied);
          const waiting = getBuildStep([...done, part], stage)!;
          expect(waiting.number).toBe(step.number);
          expect(waiting[slot]).toBeNull();
        }
        cells.forEach((cell) => solid.add(cell));
        done.push(step.A!, step.B!);
      }
    }
    expect(done.length).toBe(CANONICAL_BLUEPRINT.length);
  });

  it('resumes partially built original houses without changing their instructions', () => {
    const started = [{ targetId: 's1_base_front' }];
    const step = getBuildStep(started, 1)!;
    expect(step.total).toBe(21);
    expect(step.A?.targetId).toBe('s1_base_back');
    expect(step.B).toBeNull();
  });

  it('lets either builder fit the first half of the attic window', () => {
    const first = CANONICAL_BLUEPRINT.findIndex((part) => part.brickKind === 'heart_left');
    expect(first).toBeGreaterThan(0);
    const placed = CANONICAL_BLUEPRINT.slice(0, first);
    const step = getBuildStep(placed, 3)!;
    expect(step.A?.brickKind).toBe('heart_left');
    expect(step.B?.brickKind).toBe('heart_right');
    const { x, y, z } = step.A!.grid;
    expect(step.B!.grid).toEqual({ x: x + 2, y, z });
    expect(getBuildStep([...placed, step.B!], 3)?.A).toEqual(step.A);
  });

  it('balances structure and decor within one piece per stage', () => {
    const stages: StageNumber[] = [1, 2, 3, 4];

    for (const stage of stages) {
      const stageTargets = getStageTargets(stage);
      const kitA = getStageKitTargets(stage, 'A');
      const kitB = getStageKitTargets(stage, 'B');

      expect(stageTargets.length).toBeGreaterThanOrEqual(8);
      expect(kitA.length + kitB.length).toBe(stageTargets.length);

      const aStructure = kitA.filter((t) => t.category === 'structure').length;
      const bStructure = kitB.filter((t) => t.category === 'structure').length;
      const aDecor = kitA.filter((t) => t.category === 'decor').length;
      const bDecor = kitB.filter((t) => t.category === 'decor').length;

      // Neither Kit ever gets 0 structure or 0 decor in any Stage
      expect(aStructure).toBeGreaterThan(0);
      expect(bStructure).toBeGreaterThan(0);
      expect(aDecor).toBeGreaterThan(0);
      expect(bDecor).toBeGreaterThan(0);

      // One piece balance invariant per category
      expect(Math.abs(aStructure - bStructure)).toBeLessThanOrEqual(1);
      expect(Math.abs(aDecor - bDecor)).toBeLessThanOrEqual(1);
    }
  });

  it('has zero overlapping occupied grid cells across all blueprint targets', () => {
    const occupied = new Map<string, string>();
    for (const target of CANONICAL_BLUEPRINT) {
      const def = BRICK_CATALOG_BY_KIND[target.brickKind];
      const cells = getOccupiedCells(target.grid, def.footprint, target.requiredRotation);
      for (const cell of cells) {
        expect(
          occupied.has(cell),
          `Cell ${cell} overlaps between ${occupied.get(cell)} and ${target.targetId}`,
        ).toBe(false);
        occupied.set(cell, target.targetId);
      }
    }
  });

  it('isolates the entire Stage 3 roof cleanly on the roof layer above the walls for Lift-off Roof', () => {
    const stage3 = getStageTargets(3);
    expect(stage3.length).toBeGreaterThan(0);

    const wallTargets = CANONICAL_BLUEPRINT.filter((t) => t.layer === 'walls');
    const maxWallTopY = Math.max(
      ...wallTargets.map((t) => t.grid.y + BRICK_CATALOG_BY_KIND[t.brickKind].footprint.h - 1),
    );

    for (const target of stage3) {
      expect(target.layer).toBe('roof');
      expect(target.grid.y).toBeGreaterThan(maxWallTopY);
    }

    // No non-Stage-3 guided target is on the roof layer
    for (const target of CANONICAL_BLUEPRINT) {
      if (target.stage !== 3) {
        expect(target.layer).not.toBe('roof');
      }
    }
  });

  it('defines valid interior and exterior Surprise anchors that never collide with guided bricks', () => {
    const blueprintCells = new Set<string>();
    for (const target of CANONICAL_BLUEPRINT) {
      const def = BRICK_CATALOG_BY_KIND[target.brickKind];
      for (const cell of getOccupiedCells(target.grid, def.footprint, target.requiredRotation)) {
        blueprintCells.add(cell);
      }
    }

    const interiorAnchors = SURPRISE_ANCHORS.filter((a) => a.layer === 'interior');
    const exteriorAnchors = SURPRISE_ANCHORS.filter((a) => a.layer === 'exterior');
    expect(interiorAnchors.length).toBeGreaterThanOrEqual(4);
    expect(exteriorAnchors.length).toBeGreaterThanOrEqual(3);

    const anchorIds = new Set<string>();
    const anchorCells = new Set<string>();
    for (const anchor of SURPRISE_ANCHORS) {
      expect(anchorIds.has(anchor.anchorId)).toBe(false);
      anchorIds.add(anchor.anchorId);

      expect(isWithinPlotBounds(anchor.grid, { w: 1, h: 1, d: 1 }, anchor.defaultRotation)).toBe(
        true,
      );
      expect(anchor.allowedVessels.length).toBeGreaterThan(0);
      for (const vessel of anchor.allowedVessels) {
        expect(VALID_SURPRISE_VESSELS).toContain(vessel);
      }

      const key = `${anchor.grid.x},${anchor.grid.y},${anchor.grid.z}`;
      expect(blueprintCells.has(key), `Anchor ${anchor.anchorId} overlaps blueprint cell ${key}`).toBe(
        false,
      );
      expect(anchorCells.has(key), `Duplicate anchor coordinate ${key}`).toBe(false);
      anchorCells.add(key);
    }
  });
});
