import { expandEvent, packEvent, type PlacementRow, type PlacedBrick, type PlotEvent, type PlotState } from '@gingerbread/domain';

export const roomFormat = 'pieces-v1';

type StoredRoom = Omit<PlotState, 'events' | 'placedBricks'> & {
  events: (PlotEvent | PlacementRow)[];
  placedBricks: (PlacedBrick | number)[];
};

export async function readRoom(object: R2ObjectBody): Promise<PlotState> {
  const format = object.customMetadata?.format;
  if (format === undefined) return object.json<PlotState>();
  if (format !== roomFormat) throw new Error('Unknown room format');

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

export async function encodeRoom(state: PlotState): Promise<ArrayBuffer> {
  const saved: StoredRoom = {
    ...state,
    events: state.events.map(packEvent),
    placedBricks: state.placedBricks.map(brick => {
      const event = state.events[brick.placedAtSeq - 1];
      if (event?.kind !== 'brick_placed' || event.seq !== brick.placedAtSeq) return brick;
      // A JSON save has independent copies. A compact save shares each unchanged placement.
      if (event.brick === brick || JSON.stringify(event.brick) === JSON.stringify(brick)) return event.seq;
      return brick;
    }),
  };
  const stream = new Response(JSON.stringify(saved)).body!.pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
