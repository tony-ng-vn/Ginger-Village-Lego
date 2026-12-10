import { describe, expect, it } from 'vitest';
import {
  acknowledgeReplay,
  applyReplayEventToBricks,
  claimBuilderSlot,
  computeReplayBaselineBricks,
  computeReplayStepDelayMs,
  createInitialPlotState,
  getStageKitTargets,
  getUnseenReplayEvents,
  hasUnseenPartnerReplay,
  placeBrick,
  placeSurprise,
  removeBrick,
  type PlotState,
} from '../index.js';

const NOW = '2026-12-10T18:00:00.000Z';

function makeClaimedPlot(): PlotState {
  const initial = createInitialPlotState({
    plotId: 'plot-replay',
    publicId: 'pub-replay',
    pairKeyHash: 'hash-replay',
    creatorNickname: 'Sam',
    now: NOW,
  });
  const claimed = claimBuilderSlot(initial, { slot: 'B', nickname: 'Priya', now: NOW });
  if (!claimed.ok) throw new Error(claimed.error.message);
  return claimed.value.state;
}

describe('Async Replay Ordering, Baseline Computation & Deduplication', () => {
  it('returns strictly unseen partner events in ascending seq order and reconstructs exact pre-Replay baseline', () => {
    let state = makeClaimedPlot();
    const kitA = getStageKitTargets(1, 'A');
    const kitB = getStageKitTargets(1, 'B');

    // Visit 1: Builder A places 1 brick, Builder B places 1 brick (both caught up at seq 2)
    let res = placeBrick(state, {
      brickId: 'a1',
      actorSlot: 'A',
      brickKind: kitA[0]!.brickKind,
      targetId: kitA[0]!.targetId,
      grid: kitA[0]!.grid,
      rotation: kitA[0]!.requiredRotation,
      now: NOW,
    });
    if (!res.ok) throw new Error(res.error.message);
    state = res.value.state;

    res = placeBrick(state, {
      brickId: 'b1',
      actorSlot: 'B',
      brickKind: kitB[0]!.brickKind,
      targetId: kitB[0]!.targetId,
      grid: kitB[0]!.grid,
      rotation: kitB[0]!.requiredRotation,
      now: NOW,
    });
    if (!res.ok) throw new Error(res.error.message);
    state = res.value.state;

    state = acknowledgeReplay(state, 'B', state.latestSeq, NOW);
    expect(state.builders.B?.lastSeenSeq).toBe(2);

    // While B is away, A places a2, removes a2, places a2_fixed, places a3, and hides a Surprise
    res = placeBrick(state, {
      brickId: 'a2_draft',
      actorSlot: 'A',
      brickKind: kitA[1]!.brickKind,
      targetId: kitA[1]!.targetId,
      grid: kitA[1]!.grid,
      rotation: kitA[1]!.requiredRotation,
      now: NOW,
    });
    if (!res.ok) throw new Error(res.error.message);
    state = res.value.state;

    const rem = removeBrick(state, { brickId: 'a2_draft', actorSlot: 'A', now: NOW });
    if (!rem.ok) throw new Error(rem.error.message);
    state = rem.value.state;

    res = placeBrick(state, {
      brickId: 'a2_final',
      actorSlot: 'A',
      brickKind: kitA[1]!.brickKind,
      targetId: kitA[1]!.targetId,
      grid: kitA[1]!.grid,
      rotation: kitA[1]!.requiredRotation,
      now: NOW,
    });
    if (!res.ok) throw new Error(res.error.message);
    state = res.value.state;

    res = placeBrick(state, {
      brickId: 'a3',
      actorSlot: 'A',
      brickKind: kitA[2]!.brickKind,
      targetId: kitA[2]!.targetId,
      grid: kitA[2]!.grid,
      rotation: kitA[2]!.requiredRotation,
      now: NOW,
    });
    if (!res.ok) throw new Error(res.error.message);
    state = res.value.state;

    const surp = placeSurprise(state, {
      surpriseId: 'async-surp-1',
      actorSlot: 'A',
      vessel: 'folded_letter',
      anchorId: 'anchor_interior_hearth_left',
      note: 'Surprise while you slept!',
      now: NOW,
    });
    if (!surp.ok) throw new Error(surp.error.message);
    state = surp.value.state;

    // B returns: gets strictly unseen events from A (seqs 3, 4, 5, 6, 7) in ascending order
    const unseenForB = getUnseenReplayEvents(state.events, 'B', state.builders.B!.lastSeenSeq);
    expect(unseenForB.map((e) => e.seq)).toEqual([3, 4, 5, 6, 7]);
    expect(unseenForB.every((e) => e.actorSlot === 'A')).toBe(true);
    expect(hasUnseenPartnerReplay(state.events, 'B', state.builders.B!.lastSeenSeq)).toBe(true);

    // Baseline bricks before Replay must match the state at seq 2 (only a1 and b1)
    const baseline = computeReplayBaselineBricks(state.placedBricks, unseenForB);
    expect(baseline.map((b) => b.brickId)).toEqual(['a1', 'b1']);

    // Stepping forward through unseenForB converges identically to state.placedBricks
    let animated = baseline;
    for (const event of unseenForB) {
      animated = applyReplayEventToBricks(animated, event);
    }
    expect(animated.map((b) => b.brickId)).toEqual(state.placedBricks.map((b) => b.brickId));

    // After B acknowledges Replay, future visits get zero unseen events
    state = acknowledgeReplay(state, 'B', state.latestSeq, NOW);
    expect(getUnseenReplayEvents(state.events, 'B', state.builders.B!.lastSeenSeq)).toEqual([]);
    expect(hasUnseenPartnerReplay(state.events, 'B', state.builders.B!.lastSeenSeq)).toBe(false);
  });

  it('compresses Replay step pacing for large batches to stay brisk', () => {
    expect(computeReplayStepDelayMs(5)).toBe(200);
    const largeDelay = computeReplayStepDelayMs(50);
    expect(largeDelay).toBeLessThan(200);
    expect(largeDelay).toBeGreaterThanOrEqual(90);
  });
});
