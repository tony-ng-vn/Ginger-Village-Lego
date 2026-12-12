import type { BrickKind, BrickLayer, BuilderSlot, PlotEvent, RotationDeg } from './types.js';

// A room must still open after the blueprint, colors or order of steps has changed.
export type PlacementRow = [
  time: string, id: string, target: string | null, kind: BrickKind, layer: BrickLayer,
  x: number, y: number, z: number, rotation: RotationDeg, color: string, slot: BuilderSlot,
];

export function expandEvent(row: PlotEvent | PlacementRow, index: number): PlotEvent {
  if (!Array.isArray(row)) return row;
  const [createdAt, brickId, targetId, brickKind, layer, x, y, z, rotation, colorVariant, actorSlot] = row;
  if (row.length !== 11 || !brickId || (actorSlot !== 'A' && actorSlot !== 'B')) {
    throw new Error('Incomplete saved placement');
  }
  const seq = index + 1;
  return {
    kind: 'brick_placed', createdAt, seq, actorSlot,
    brick: {
      brickId, targetId, brickKind, layer, grid: { x, y, z }, rotation, colorVariant,
      placedBy: actorSlot, placedAtSeq: seq,
    },
  };
}

export function packEvent(event: PlotEvent, index: number): PlotEvent | PlacementRow {
  if (event.kind !== 'brick_placed' || event.seq !== index + 1) return event;
  const { createdAt, seq, actorSlot, brick, kind, ...extra } = event;
  const { brickId, targetId, brickKind, layer, grid, rotation, colorVariant, placedBy, placedAtSeq, ...fields } = brick;
  const { x, y, z, ...coords } = grid;

  // Preserve older or extended records that cannot fit a row without losing data.
  if (actorSlot !== placedBy || placedAtSeq !== seq || Object.keys(extra).length ||
      Object.keys(fields).length || Object.keys(coords).length) return event;
  return [createdAt, brickId, targetId, brickKind, layer, x, y, z, rotation, colorVariant, placedBy];
}
