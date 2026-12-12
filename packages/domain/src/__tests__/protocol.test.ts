import { describe, expect, it } from 'vitest';
import {
  ALLOWED_PHOTO_MIME_TYPES,
  applyPlotCommand,
  applyReplayEventToBricks,
  claimBuilderSlot,
  computeReplayBaselineBricks,
  createInitialPlotState,
  EMOTE_KINDS,
  getRemainingKitBrickCounts,
  getRemainingTargetsForKit,
  getStageTargets,
  getUnseenReplayEvents,
  incrementReactionCount,
  isAllowedPhotoMimeType,
  isValidEmoteKind,
  isValidReactionKind,
  MAX_SURPRISE_PHOTO_BYTES,
  placeBrick,
  REACTION_KINDS,
  type PlotState,
  type StageNumber,
} from '../index.js';

const NOW = '2026-12-10T21:00:00.000Z';

function makeClaimedPlot(): PlotState {
  const initial = createInitialPlotState({
    plotId: 'plot-proto',
    publicId: 'pub-proto',
    pairKeyHash: 'hash-proto',
    creatorNickname: 'Hana',
    now: NOW,
  });
  const claimed = claimBuilderSlot(initial, { slot: 'B', nickname: 'Owen', now: NOW });
  if (!claimed.ok) throw new Error(claimed.error.message);
  return claimed.value.state;
}

function finishAllStages(state: PlotState): PlotState {
  let current = state;
  for (const stage of [1, 2, 3, 4] as StageNumber[]) {
    for (const target of getStageTargets(stage)) {
      const res = placeBrick(current, {
        brickId: `b_${target.targetId}`,
        actorSlot: target.kit,
        brickKind: target.brickKind,
        targetId: target.targetId,
        grid: target.grid,
        rotation: target.requiredRotation,
        now: NOW,
      });
      if (!res.ok) throw new Error(res.error.message);
      current = res.value.state;
    }
  }
  return current;
}

describe('Unified Command Dispatcher, Kit Tray Helpers & Protocol Validators', () => {
  it('validates reaction kinds, emote kinds, and photo upload guardrails', () => {
    expect(REACTION_KINDS).toEqual(['doorbell', 'snow_sparkles']);
    expect(isValidReactionKind('doorbell')).toBe(true);
    expect(isValidReactionKind('snow_sparkles')).toBe(true);
    expect(isValidReactionKind('free_text_comment')).toBe(false);

    expect(EMOTE_KINDS).toEqual(['wave', 'sparkle', 'cheer', 'heart', 'cocoa']);
    expect(isValidEmoteKind('cocoa')).toBe(true);
    expect(isValidEmoteKind('invalid')).toBe(false);

    expect(MAX_SURPRISE_PHOTO_BYTES).toBe(1_572_864);
    expect(ALLOWED_PHOTO_MIME_TYPES).toEqual(['image/jpeg', 'image/png', 'image/webp']);
    expect(isAllowedPhotoMimeType('image/webp')).toBe(true);
    expect(isAllowedPhotoMimeType('image/svg+xml')).toBe(false);
    expect(isAllowedPhotoMimeType('application/pdf')).toBe(false);
  });

  it('tracks remaining Kit targets and per-brick counts accurately as Bricks are placed and removed', () => {
    let state = makeClaimedPlot();
    const initialKitA = getRemainingTargetsForKit(state.placedBricks, 1, 'A');
    expect(initialKitA.length).toBe(19);
    expect(getRemainingKitBrickCounts(state.placedBricks, 1, 'A').butter_brick).toBe(16);

    const first = initialKitA[0]!;
    const placed = applyPlotCommand(state, {
      type: 'place_brick',
      brickId: 'b_first',
      actorSlot: 'A',
      brickKind: first.brickKind,
      targetId: first.targetId,
      grid: first.grid,
      rotation: first.requiredRotation,
      now: NOW,
    });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    state = placed.value.state;

    // Duplicate placement on same target is rejected
    const dup = applyPlotCommand(state, {
      type: 'place_brick',
      brickId: 'b_dup',
      actorSlot: 'A',
      brickKind: first.brickKind,
      targetId: first.targetId,
      grid: first.grid,
      rotation: first.requiredRotation,
      now: NOW,
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.error.code).toBe('TARGET_OCCUPIED');

    expect(getRemainingTargetsForKit(state.placedBricks, 1, 'A').length).toBe(18);

    // Removing own guided Brick frees the target for re-placement
    const removed = applyPlotCommand(state, {
      type: 'remove_brick',
      brickId: 'b_first',
      actorSlot: 'A',
      now: NOW,
    });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    state = removed.value.state;
    expect(getRemainingTargetsForKit(state.placedBricks, 1, 'A').length).toBe(19);

    // Re-placing succeeds cleanly
    const replaced = applyPlotCommand(state, {
      type: 'place_brick',
      brickId: 'b_first_again',
      actorSlot: 'A',
      brickKind: first.brickKind,
      targetId: first.targetId,
      grid: first.grid,
      rotation: first.requiredRotation,
      now: NOW,
    });
    expect(replaced.ok).toBe(true);
  });

  it('dispatches all command types including Free Remix recolor replay convergence & Stage 4 mailbox Surprise', () => {
    let state = finishAllStages(makeClaimedPlot());
    const lastSeenByB = state.latestSeq;

    // Builder A places a Free Remix brick and recolors it twice while B is away
    const addRes = applyPlotCommand(state, {
      type: 'place_brick',
      brickId: 'fr_swirl',
      actorSlot: 'A',
      brickKind: 'peppermint_swirl_disc',
      targetId: null,
      grid: { x: 6, y: 0, z: 14 },
      rotation: 0,
      colorVariant: 'peppermint_red',
      now: NOW,
    });
    expect(addRes.ok).toBe(true);
    if (!addRes.ok) return;
    state = addRes.value.state;

    // Recolor an existing guided brick twice
    const targetBrickId = state.placedBricks.find((b) => b.brickKind === 'festive_rug')!.brickId;
    const originalColor = state.placedBricks.find((b) => b.brickId === targetBrickId)!.colorVariant;

    const r1 = applyPlotCommand(state, {
      type: 'recolor_brick',
      brickId: targetBrickId,
      actorSlot: 'A',
      colorVariant: 'holly_green',
      now: NOW,
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.value.state;

    const r2 = applyPlotCommand(state, {
      type: 'recolor_brick',
      brickId: targetBrickId,
      actorSlot: 'A',
      colorVariant: 'berry_glaze',
      now: NOW,
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.value.state;

    // Verify Replay baseline restores originalColor before stepping through recolors
    const unseen = getUnseenReplayEvents(state.events, 'B', lastSeenByB);
    const baseline = computeReplayBaselineBricks(state.placedBricks, unseen);
    expect(baseline.find((b) => b.brickId === targetBrickId)?.colorVariant).toBe(originalColor);
    expect(baseline.some((b) => b.brickId === 'fr_swirl')).toBe(false);

    let replayed = baseline;
    for (const ev of unseen) {
      replayed = applyReplayEventToBricks(replayed, ev);
    }
    expect(replayed.find((b) => b.brickId === targetBrickId)?.colorVariant).toBe('berry_glaze');
    expect(replayed.some((b) => b.brickId === 'fr_swirl')).toBe(true);

    // Stage 4 / Free Remix unlocks the candy mailbox Surprise anchor
    const mailboxSurp = applyPlotCommand(state, {
      type: 'place_surprise',
      surpriseId: 's-mailbox',
      actorSlot: 'A',
      vessel: 'mailbox_note',
      anchorId: 'anchor_exterior_mailbox',
      note: 'Check our candy mailbox!',
      now: NOW,
    });
    expect(mailboxSurp.ok).toBe(true);
    if (!mailboxSurp.ok) return;
    state = mailboxSurp.value.state;

    // Second Surprise on the same mailbox anchor is rejected
    const dupAnchor = applyPlotCommand(state, {
      type: 'place_surprise',
      surpriseId: 's-mailbox-2',
      actorSlot: 'B',
      vessel: 'mailbox_note',
      anchorId: 'anchor_exterior_mailbox',
      note: 'Already taken!',
      now: NOW,
    });
    expect(dupAnchor.ok).toBe(false);
    if (!dupAnchor.ok) expect(dupAnchor.error.code).toBe('SURPRISE_ANCHOR_OCCUPIED');

    // Guided brick from completed Stage cannot be removed
    const lockCheck = applyPlotCommand(state, {
      type: 'remove_brick',
      brickId: targetBrickId,
      actorSlot: 'A',
      now: NOW,
    });
    expect(lockCheck.ok).toBe(false);
    if (!lockCheck.ok) expect(lockCheck.error.code).toBe('BRICK_REMOVE_FORBIDDEN');

    // Reaction counters increment cleanly
    const withReactions = incrementReactionCount(
      incrementReactionCount(state, 'doorbell'),
      'snow_sparkles',
    );
    expect(withReactions.reactionCounts).toEqual({ doorbell: 1, snowSparkles: 1 });
  });
});
