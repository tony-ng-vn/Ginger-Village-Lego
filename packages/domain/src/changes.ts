import { getStageProgress } from './blueprint.js';
import { applyReplayEventToBricks, getUnseenReplayEvents } from './replay.js';
import { projectRoomDetails } from './surprises.js';
import type { BuilderPlotView, BuilderSlot, PlotEvent, PlotState } from './types.js';

export interface RoomChanges {
  readonly after: number;
  readonly details: ReturnType<typeof projectRoomDetails>;
  readonly events: readonly PlotEvent[];
}

function contiguous(after: number, latest: number, events: readonly PlotEvent[]) {
  return events.length === latest - after && events.every((event, i) => event.seq === after + i + 1);
}

// Use a fresh snapshot on first contact, for older saves with gaps or after a long absence.
export function roomChanges(state: PlotState, slot: BuilderSlot, after: unknown): RoomChanges | null {
  if (typeof after !== 'number' || !Number.isSafeInteger(after) || after < 0) return null;
  const count = state.latestSeq - after;
  if (count < 0 || count > 32) return null;
  const events = state.events.slice(state.events.length - count);
  if (!contiguous(after, state.latestSeq, events)) return null;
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
