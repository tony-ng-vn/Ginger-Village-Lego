import type { BrickKind, BrickLayer, BuilderSlot, PlacedBrick, PlotEvent, PlotState, RotationDeg } from '@gingerbread/domain';

// A room must still open after the blueprint, colors or order of steps has changed.
type Placement = [
  time: string, id: string, target: string | null, kind: BrickKind, layer: BrickLayer,
  x: number, y: number, z: number, rotation: RotationDeg, color: string, slot: BuilderSlot,
];

type StoredRoom = Omit<PlotState, 'events' | 'placedBricks'> & {
  events: (PlotEvent | Placement)[];
  placedBricks: (PlacedBrick | number)[];
};

function expandEvent(row: PlotEvent | Placement, index: number): PlotEvent {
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

export async function readRoom(object: R2ObjectBody): Promise<PlotState> {
  const format = object.customMetadata?.format;
  if (format === undefined) return object.json<PlotState>();
  if (format !== 'pieces-v1') throw new Error('Unknown room format');

  const stream = object.body.pipeThrough(new DecompressionStream('gzip'));
  const saved = await new Response(stream).json<StoredRoom>();
  const events = saved.events.map(expandEvent);
  const placedBricks = saved.placedBricks.map(piece => {
    if (typeof piece !== 'number') return piece;
    const event = events[piece - 1];
    if (event?.kind !== 'brick_placed' || event.seq !== piece || event.brick.placedAtSeq !== piece) {
      throw new Error('Missing saved placement');
    }
    return event.brick;
  });
  return { ...saved, events, placedBricks };
}
