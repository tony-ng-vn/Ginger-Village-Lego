import type { BuilderSlot, PlacedBrick, PlotEvent } from './types.js';

export const MIN_REPLAY_STEP_MS = 90;
export const DEFAULT_REPLAY_STEP_MS = 200;
export const TARGET_MAX_REPLAY_DURATION_MS = 7000;

/**
 * Returns all events with seq > lastSeenSeq authored by the partner (actorSlot !== viewerSlot),
 * sorted in strict ascending seq order with zero duplicates.
 */
export function getUnseenReplayEvents(
  events: readonly PlotEvent[],
  viewerSlot: BuilderSlot,
  lastSeenSeq: number,
): PlotEvent[] {
  const seenSeqs = new Set<number>();
  const unseen: PlotEvent[] = [];

  for (const event of events) {
    if (event.seq <= lastSeenSeq) continue;
    if (event.actorSlot === viewerSlot) continue;
    if (seenSeqs.has(event.seq)) continue;
    seenSeqs.add(event.seq);
    unseen.push(event);
  }

  unseen.sort((a, b) => a.seq - b.seq);
  return unseen;
}

/**
 * Checks whether there are unseen partner visual placements or hidden Surprises
 * worth playing an async stop-motion Replay for.
 */
export function hasUnseenPartnerReplay(
  events: readonly PlotEvent[],
  viewerSlot: BuilderSlot,
  lastSeenSeq: number,
): boolean {
  const unseen = getUnseenReplayEvents(events, viewerSlot, lastSeenSeq);
  return unseen.some(
    (event) =>
      event.kind === 'brick_placed' ||
      event.kind === 'brick_removed' ||
      event.kind === 'brick_recolored' ||
      event.kind === 'surprise_placed',
  );
}

/**
 * Reconstructs the exact pre-Replay brick array prior to applying `unseenEvents`.
 * Walking `unseenEvents` in descending seq order reverses unseen brick additions,
 * removals (when `removedBrick` is captured), and recolors (when `previousColorVariant`
 * is captured) so the client can animate each unseen event forward cleanly.
 */
export function computeReplayBaselineBricks(
  currentBricks: readonly PlacedBrick[],
  unseenEvents: readonly PlotEvent[],
): PlacedBrick[] {
  const brickMap = new Map<string, PlacedBrick>();
  for (const brick of currentBricks) {
    brickMap.set(brick.brickId, brick);
  }

  const descending = [...unseenEvents].sort((a, b) => b.seq - a.seq);

  for (const event of descending) {
    switch (event.kind) {
      case 'brick_placed': {
        brickMap.delete(event.brick.brickId);
        break;
      }
      case 'brick_removed': {
        if (event.removedBrick) {
          brickMap.set(event.removedBrick.brickId, event.removedBrick);
        }
        break;
      }
      case 'brick_recolored': {
        const existing = brickMap.get(event.brickId);
        if (existing && event.previousColorVariant !== undefined) {
          brickMap.set(event.brickId, {
            ...existing,
            colorVariant: event.previousColorVariant,
          });
        }
        break;
      }
      default:
        break;
    }
  }

  return Array.from(brickMap.values()).sort((a, b) => a.placedAtSeq - b.placedAtSeq);
}

/**
 * Applies a single PlotEvent onto a brick array (used by client Replay animation frames
 * to step deterministically from baseline bricks to current bricks).
 */
export function applyReplayEventToBricks(
  bricks: readonly PlacedBrick[],
  event: PlotEvent,
): PlacedBrick[] {
  switch (event.kind) {
    case 'brick_placed': {
      const filtered = bricks.filter((b) => b.brickId !== event.brick.brickId);
      return [...filtered, event.brick].sort((a, b) => a.placedAtSeq - b.placedAtSeq);
    }
    case 'brick_removed': {
      return bricks.filter((b) => b.brickId !== event.brickId);
    }
    case 'brick_recolored': {
      return bricks.map((b) =>
        b.brickId === event.brickId ? { ...b, colorVariant: event.colorVariant } : b,
      );
    }
    default:
      return [...bricks];
  }
}

/**
 * Computes per-step animation delay (ms) that stays tactile (~200ms) for small Replays
 * and compresses smoothly to cap total Replay duration around ~6-7 seconds for large batches.
 */
export function computeReplayStepDelayMs(stepCount: number): number {
  if (stepCount <= 0) return DEFAULT_REPLAY_STEP_MS;
  const rawTotal = stepCount * DEFAULT_REPLAY_STEP_MS;
  if (rawTotal <= TARGET_MAX_REPLAY_DURATION_MS) {
    return DEFAULT_REPLAY_STEP_MS;
  }
  return Math.max(MIN_REPLAY_STEP_MS, Math.floor(TARGET_MAX_REPLAY_DURATION_MS / stepCount));
}
