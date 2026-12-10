import { describe, expect, it } from 'vitest';
import {
  BRICK_CATALOG_BY_KIND,
  CANONICAL_BLUEPRINT,
  createSoloDemoState,
  getOccupiedCells,
  getSeededSampleHouse,
  getStageKitTargets,
  getStageTargets,
  isColorVariantValid,
  isWithinPlotBounds,
  placeBrick,
  projectPlotForBuilder,
  SEEDED_SAMPLE_HOUSES,
  setPlotPublished,
  SOLO_DEMO_SURPRISE_ID,
  switchSoloDemoKit,
  unwrapSurprise,
  type StageNumber,
} from '../index.js';

const NOW = '2026-12-10T20:00:00.000Z';

describe('Seeded Sample Houses & Isolated Solo Demo', () => {
  it('provides 4 valid handcrafted seeded sample Houses with zero overlaps and zero Surprises', () => {
    expect(SEEDED_SAMPLE_HOUSES.length).toBe(4);
    const expectedIds = [
      'sample-peppermint-hearth',
      'sample-starlight-bakery',
      'sample-cocoa-lodge',
      'sample-sugarplum-villa',
    ];
    expect(SEEDED_SAMPLE_HOUSES.map((h) => h.publicId)).toEqual(expectedIds);

    for (const house of SEEDED_SAMPLE_HOUSES) {
      expect(getSeededSampleHouse(house.publicId)).toEqual(house);
      expect(house.isSeededSample).toBe(true);
      expect(house.isPublished).toBe(true);
      expect(house.mode).toBe('free_remix');
      expect(house.lightsOnFinaleTriggered).toBe(true);
      expect('surprises' in house).toBe(false);
      expect(house.reactionCounts.doorbell).toBeGreaterThan(0);
      expect(house.reactionCounts.snowSparkles).toBeGreaterThan(0);

      // Includes all 44 guided targets plus handcrafted Free Remix flourishes
      expect(house.placedBricks.length).toBeGreaterThan(CANONICAL_BLUEPRINT.length);

      const occupied = new Map<string, string>();
      for (const brick of house.placedBricks) {
        const def = BRICK_CATALOG_BY_KIND[brick.brickKind];
        expect(def, `Unknown brickKind ${brick.brickKind} in ${house.publicId}`).toBeDefined();
        expect(
          isColorVariantValid(brick.brickKind, brick.colorVariant),
          `Invalid color ${brick.colorVariant} for ${brick.brickKind} in ${house.publicId}`,
        ).toBe(true);
        expect(
          isWithinPlotBounds(brick.grid, def.footprint, brick.rotation),
          `Out of bounds brick ${brick.brickId} in ${house.publicId}`,
        ).toBe(true);

        for (const cell of getOccupiedCells(brick.grid, def.footprint, brick.rotation)) {
          expect(
            occupied.has(cell),
            `Overlap at ${cell} in ${house.publicId} between ${occupied.get(cell)} and ${brick.brickId}`,
          ).toBe(false);
          occupied.set(cell, brick.brickId);
        }
      }
    }
  });

  it('creates an isolated Solo Demo with a pre-hidden interior Surprise and full Kit A/B walkthrough', () => {
    let demo = createSoloDemoState(NOW);
    expect(demo.plot.isSoloDemo).toBe(true);
    expect(demo.plot.pairKeyHash).toBeNull();
    expect(demo.activeKit).toBe('A');

    // Solo Demo cannot be published to the Village
    const publishAttempt = setPlotPublished(demo.plot, { isPublished: true, now: NOW });
    expect(publishAttempt.ok).toBe(false);
    if (!publishAttempt.ok) expect(publishAttempt.error.code).toBe('SOLO_DEMO_PUBLISH_FORBIDDEN');

    // Pre-seeded interior demo Surprise is ready for Kit A to unwrap after Lift-off Roof
    const viewA = projectPlotForBuilder(demo.plot, 'A');
    const elfSurprise = viewA.surprises.find((s) => s.surpriseId === SOLO_DEMO_SURPRISE_ID);
    expect(elfSurprise).toBeDefined();
    expect(elfSurprise?.layer).toBe('interior');
    expect(elfSurprise?.canUnwrap).toBe(true);

    const unwrapped = unwrapSurprise(demo.plot, {
      surpriseId: SOLO_DEMO_SURPRISE_ID,
      actorSlot: 'A',
      now: NOW,
    });
    expect(unwrapped.ok).toBe(true);
    if (unwrapped.ok) {
      demo = { ...demo, plot: unwrapped.value.state };
    }

    // Solo Demo still enforces Kit A / Kit B interdependence — switching kits completes all 4 Stages
    for (const stage of [1, 2, 3, 4] as StageNumber[]) {
      demo = switchSoloDemoKit(demo, 'A');
      for (const target of getStageKitTargets(stage, 'A')) {
        const res = placeBrick(demo.plot, {
          brickId: `demo_${target.targetId}`,
          actorSlot: demo.activeKit,
          brickKind: target.brickKind,
          targetId: target.targetId,
          grid: target.grid,
          rotation: target.requiredRotation,
          now: NOW,
        });
        expect(res.ok).toBe(true);
        if (res.ok) demo = { ...demo, plot: res.value.state };
      }

      // Stage must not have advanced yet until Kit B is placed
      expect(demo.plot.stage).toBe(stage);
      expect(demo.plot.mode).toBe('guided');

      demo = switchSoloDemoKit(demo, 'B');
      for (const target of getStageKitTargets(stage, 'B')) {
        const res = placeBrick(demo.plot, {
          brickId: `demo_${target.targetId}`,
          actorSlot: demo.activeKit,
          brickKind: target.brickKind,
          targetId: target.targetId,
          grid: target.grid,
          rotation: target.requiredRotation,
          now: NOW,
        });
        expect(res.ok).toBe(true);
        if (res.ok) demo = { ...demo, plot: res.value.state };
      }
    }

    expect(demo.plot.placedBricks.length).toBe(CANONICAL_BLUEPRINT.length);
    expect(demo.plot.mode).toBe('free_remix');
    expect(demo.plot.lightsOnFinaleTriggered).toBe(true);
  });
});
