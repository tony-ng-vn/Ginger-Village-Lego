import { describe, expect, it } from 'vitest';
import {
  BRICK_CATALOG_BY_KIND,
  CANONICAL_BLUEPRINT,
  createInitialPlotState,
  getOccupiedCells,
  getSeededSampleHouse,
  isColorVariantValid,
  isWithinPlotBounds,
  SEEDED_SAMPLE_HOUSES,
  setPlotPublished,
} from '../index.js';

const NOW = '2026-12-10T20:00:00.000Z';

describe('Public samples and private demos', () => {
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

      const guided = house.placedBricks.filter(brick => brick.targetId !== null);
      expect(guided.map(brick => brick.targetId)).toEqual(CANONICAL_BLUEPRINT.map(t => t.targetId));
      expect(house.placedBricks.length).toBeGreaterThan(guided.length);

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

  it('keeps retired demo rooms private', () => {
    const demo = createInitialPlotState({
      plotId: 'demo', publicId: 'demo', creatorNickname: 'Ruby', isSoloDemo: true, now: NOW,
    });
    expect(demo.pairKeyHash).toBeNull();
    expect(setPlotPublished(demo, { isPublished: true, now: NOW })).toMatchObject({
      ok: false, error: { code: 'SOLO_DEMO_PUBLISH_FORBIDDEN' },
    });
  });
});
