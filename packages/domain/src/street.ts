import { CANONICAL_BLUEPRINT } from './blueprint.js';
import { bookIndex } from './housePlans.js';
import { getSeededSampleHouse, SEEDED_SAMPLE_HOUSES } from './samples.js';
import type { ListVillageHousesResponse } from './protocol.js';
import type { PlacedBrick, PublicHouse } from './types.js';

type Slot = [index: number, id: string, seq: number, color?: string];
type Facade = Omit<PublicHouse, 'placedBricks'> & { placedBricks: (Slot | PlacedBrick)[] | null };
type Street = { catalog: string; houses: Facade[]; nextCursor?: string | null };

export type StreetResponse = ListVillageHousesResponse | Street;

// This fingerprint detects old tabs during a release. The full JSON contract
// remains available without it. These references are never written to a save.
let catalog: string;
export function streetCatalog() {
  if (catalog) return catalog;
  const data = JSON.stringify([CANONICAL_BLUEPRINT, SEEDED_SAMPLE_HOUSES.map(h => [h.publicId, h.placedBricks])]);
  let hash = 2166136261;
  for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
  catalog = '1-' + (hash >>> 0).toString(36);
  return catalog;
}

function pack(b: PlacedBrick): Slot | PlacedBrick {
  const index = bookIndex(b.targetId);
  if (index === undefined) return b;
  const t = CANONICAL_BLUEPRINT[index]!;
  // Only the nine public properties, including three coordinates, fit a slot.
  if (t.brickKind !== b.brickKind || t.layer !== b.layer || t.requiredRotation !== b.rotation ||
    t.kit !== b.placedBy || t.grid.x !== b.grid.x || t.grid.y !== b.grid.y || t.grid.z !== b.grid.z ||
    Object.keys(b).length !== 9 || Object.keys(b.grid).length !== 3) return b;
  const slot: Slot = [index, b.brickId, b.placedAtSeq];
  if (t.defaultColorVariant !== b.colorVariant) slot.push(b.colorVariant);
  return slot;
}

function unpack(row: Slot | PlacedBrick): PlacedBrick {
  if (!Array.isArray(row)) return row;
  const [index, brickId, placedAtSeq, color] = row;
  const t = CANONICAL_BLUEPRINT[index];
  if (!t) throw new Error('Unknown public brick');
  return { brickId, placedAtSeq, targetId: t.targetId, brickKind: t.brickKind,
    layer: t.layer, grid: t.grid, rotation: t.requiredRotation,
    colorVariant: color ?? t.defaultColorVariant, placedBy: t.kit };
}

export function packStreet(page: ListVillageHousesResponse): Street {
  const houses = page.houses.map(h => {
    const sample = h.isSeededSample && getSeededSampleHouse(h.publicId);
    return { ...h, placedBricks: sample && sample.placedBricks === h.placedBricks ? null : h.placedBricks.map(pack) };
  });
  return { ...page, catalog: streetCatalog(), houses };
}

export function readStreet(page: StreetResponse): ListVillageHousesResponse {
  if (!('catalog' in page)) return page;
  if (page.catalog !== streetCatalog()) throw new Error('Public catalog changed');
  const { houses, catalog: _, ...rest } = page;
  return { ...rest, houses: houses.map(h => {
    if (h.placedBricks) return { ...h, placedBricks: h.placedBricks.map(unpack) };
    const sample = h.isSeededSample && getSeededSampleHouse(h.publicId);
    if (!sample) throw new Error('Unknown sample');
    return { ...h, placedBricks: sample.placedBricks };
  }) };
}
