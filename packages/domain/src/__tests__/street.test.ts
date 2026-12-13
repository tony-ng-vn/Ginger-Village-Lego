import { expect, it } from 'vitest';
import { SEEDED_SAMPLE_HOUSES, packStreet, readStreet, streetCatalog } from '../index.js';
import { finishAllStages, makeClaimedPlot } from './house.js';

const sample = SEEDED_SAMPLE_HOUSES[0]!;
const built = finishAllStages(makeClaimedPlot()).placedBricks;
const published = { ...sample, publicId: 'ours', isSeededSample: false, placedBricks: built };

it('round trips every sample and a finished house without sending the same book twice', () => {
  for (const [houses, ratio] of [[SEEDED_SAMPLE_HOUSES, .02], [[published], .30]] as const) {
    const page = { houses, nextCursor: '4' };
    const packed = packStreet(page);
    const body = JSON.stringify(packed);
    expect(body.length).toBeLessThan(JSON.stringify(page).length * ratio);
    expect(readStreet(JSON.parse(body))).toEqual(page);
    expect(readStreet(page)).toBe(page);
    expect(() => readStreet({ ...packed, catalog: streetCatalog() + '-other' })).toThrow();
  }
});

it('never reconstructs a changed position, part, layer, rotation, color, author or unmatched piece from the plan', () => {
  const b = built[0]!;
  const changes = [
    { grid: { ...b.grid, z: 13 } }, { brickKind: 'butter_brick' as const }, { layer: 'roof' as const },
    { rotation: 90 as const }, { colorVariant: 'unique' }, { placedBy: 'B' as const },
    { placedAtSeq: 197 }, { targetId: null }, { targetId: 'missing' }, { extension: 3 },
  ];
  const placedBricks = changes.map((c, i) => ({ ...b, brickId: 'b' + i, ...c })).reverse();
  const page = { houses: [{ ...published, picturePlan: 'beacon', placedBricks },
    { ...sample, placedBricks }], nextCursor: null };
  expect(readStreet(JSON.parse(JSON.stringify(packStreet(page))))).toEqual(page);
});
