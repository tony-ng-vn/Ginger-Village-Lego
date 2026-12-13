import { expandEvent, packEvent, type PlacementRow } from './placementCodec.js';
import { getStageProgress } from './blueprint.js';
import { applyReplayEventToBricks, getUnseenReplayEvents } from './replay.js';
import { projectRoomDetails } from './surprises.js';
import type { BuilderPlotView, BuilderSlot, PlotEvent, PlotState } from './types.js';

export interface RoomChanges {
  readonly after: number;
  readonly details: Omit<BuilderPlotView, 'placedBricks' | 'stageProgress' | 'unseenReplayEvents'>;
  readonly events: readonly PlotEvent[];
}

interface PlacementBatch {
  readonly after: number;
  readonly plotId: string;
  readonly viewerSlot: BuilderSlot;
  readonly revision: number;
  readonly updatedAt?: string;
  readonly seen: [number, number];
  readonly rows: readonly PlacementRow[];
}

export type RoomUpdate = RoomChanges | PlacementBatch;

function contiguous(after: number, latest: number, events: readonly PlotEvent[]) {
  return events.length === latest - after && events.every((event, i) => event.seq === after + i + 1);
}

// Use a fresh snapshot on first contact, for older saves with gaps or after a long absence.
export function roomChanges(state: PlotState, slot: BuilderSlot, after: unknown): RoomChanges | null;
export function roomChanges(state: PlotState, slot: BuilderSlot, after: unknown, revision: unknown, separateTime?: boolean): RoomUpdate | null;
export function roomChanges(state: PlotState, slot: BuilderSlot, after: unknown, revision?: unknown, separateTime = false): RoomUpdate | null {
  if (typeof after !== 'number' || !Number.isSafeInteger(after) || after < 0) return null;
  const count = state.latestSeq - after;
  if (count < 0 || count > 32) return null;
  const events = state.events.slice(state.events.length - count);
  if (!contiguous(after, state.latestSeq, events)) return null;
  // Each save advances the revision. Each ordinary placement contributes one
  // event. A title, receipt, or stage change breaks this correspondence.
  const { A, B } = state.builders;
  if (count > 0 && A && B && state.mode === 'guided' &&
      typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0 &&
      state.revision === revision + count && (separateTime || state.updatedAt === events.at(-1)?.createdAt)) {
    const rows = events.map((event, i) => packEvent(event, after + i));
    if (rows.every((row): row is PlacementRow => Array.isArray(row))) {
      return {
        after, plotId: state.plotId, viewerSlot: slot, revision: state.revision,
        ...(separateTime && { updatedAt: state.updatedAt }),
        seen: [A.lastSeenSeq, B.lastSeenSeq], rows,
      };
    }
  }
  return { after, details: projectRoomDetails(state, slot), events };
}

export function applyRoomChanges(base: BuilderPlotView, changes: RoomChanges): BuilderPlotView | null {
  const { after, details, events } = changes;
  const slot = base.viewerSlot;
  if (base.plotId !== details.plotId || slot !== details.viewerSlot || base.latestSeq !== after ||
      !contiguous(after, details.latestSeq, events)) return null;
  let placedBricks = base.placedBricks;
  for (const event of events) {
    if (event.kind === 'brick_placed') placedBricks = [...placedBricks, event.brick];
    if (event.kind === 'brick_removed' || event.kind === 'brick_recolored') {
      placedBricks = applyReplayEventToBricks(placedBricks, event);
    }
  }
  return {
    ...details,
    placedBricks,
    stageProgress: getStageProgress(placedBricks, details.stage, details.mode),
    unseenReplayEvents: getUnseenReplayEvents(
      [...base.unseenReplayEvents, ...events], slot, details.builders[slot]?.lastSeenSeq ?? 0,
    ),
  };
}

function expandBatch(base: BuilderPlotView, batch: PlacementBatch): RoomChanges | null {
  const { after, plotId, revision, viewerSlot, rows, seen } = batch;
  const { A, B } = base.builders;
  if (!A || !B || base.mode !== 'guided' || base.plotId !== plotId || base.viewerSlot !== viewerSlot ||
      base.latestSeq !== after || !Array.isArray(rows) || !rows.length || rows.length > 32 ||
      !Number.isSafeInteger(revision) || base.revision !== revision - rows.length) return null;
  const latestSeq = after + rows.length;
  if (!Array.isArray(seen) || seen.length !== 2 || seen.some(n => !Number.isSafeInteger(n) || n > latestSeq) ||
      seen[0] < A.lastSeenSeq || seen[1] < B.lastSeenSeq) return null;

  const events: PlotEvent[] = [];
  try {
    for (const row of batch.rows) {
      if (!Array.isArray(row)) return null;
      events.push(expandEvent(row, after + events.length));
    }
  } catch {
    // Request a new snapshot if even one placement is incomplete.
    return null;
  }
  const details = {
    // The next physical change cancels an outstanding invitation to finish.
    ...base,
    ...(base.pictureBook?.readyBy ? { pictureBook: { ...base.pictureBook, readyBy: null } } : {}),
    latestSeq, revision, updatedAt: batch.updatedAt ?? events[events.length - 1]!.createdAt,
    builders: { A: { ...A, lastSeenSeq: seen[0] }, B: { ...B, lastSeenSeq: seen[1] } },
  };
  return { after, details, events };
}

export function readRoomUpdate(base: BuilderPlotView, packet: RoomUpdate) {
  const changes = 'details' in packet ? packet : expandBatch(base, packet);
  if (!changes) return null;
  const plot = applyRoomChanges(base, changes);
  return plot && { plot, events: changes.events };
}
