import { describe, expect, it } from 'vitest';
import {
  claimBuilderSlot,
  createInitialPlotState,
  getStageKitTargets,
  getStageTargets,
  isRotationEquivalent,
  placeBrick,
  recolorBrick,
  removeBrick,
  type PlotState,
  type StageNumber,
} from '../index.js';

const NOW = '2026-12-10T12:00:00.000Z';

function makeClaimedPlot(): PlotState {
  const initial = createInitialPlotState({
    plotId: 'plot-1',
    publicId: 'pub-1',
    pairKeyHash: 'hash-secret-abc',
    creatorNickname: 'Mia',
    now: NOW,
  });
  const claimed = claimBuilderSlot(initial, { slot: 'B', nickname: 'Noah', now: NOW });
  if (!claimed.ok) throw new Error(claimed.error.message);
  return claimed.value.state;
}

function completeStage(state: PlotState, stage: StageNumber): PlotState {
  let current = state;
  const targets = getStageTargets(stage);
  for (let i = 0; i < targets.length; i += 1) {
    const target = targets[i]!;
    const res = placeBrick(current, {
      brickId: `b_${target.targetId}`,
      actorSlot: target.kit,
      brickKind: target.brickKind,
      targetId: target.targetId,
      grid: target.grid,
      rotation: target.requiredRotation,
      now: NOW,
    });
    if (!res.ok) {
      throw new Error(`Failed placing ${target.targetId}: ${res.error.code} ${res.error.message}`);
    }
    current = res.value.state;
  }
  return current;
}

describe('Domain State Machine, Two-Builder Stage Gate & Invariants', () => {
  it('enforces zero-login two-slot claiming and forbids a third slot (ADR 0002)', () => {
    const initial = createInitialPlotState({
      plotId: 'plot-1',
      publicId: 'pub-1',
      pairKeyHash: 'hash-1',
      creatorNickname: 'Mia',
      now: NOW,
    });
    expect(initial.builders.A?.nickname).toBe('Mia');
    expect(initial.builders.B).toBeNull();
    expect(initial.isPublished).toBe(false);

    // Reject claiming already claimed Slot A
    const dupA = claimBuilderSlot(initial, { slot: 'A', nickname: 'Intruder', now: NOW });
    expect(dupA.ok).toBe(false);
    if (!dupA.ok) expect(dupA.error.code).toBe('SLOT_ALREADY_CLAIMED');

    // Claim Slot B smoothly
    const claimB = claimBuilderSlot(initial, { nickname: 'Noah', now: NOW });
    expect(claimB.ok).toBe(true);
    if (!claimB.ok) return;
    expect(claimB.value.slot).toBe('B');
    expect(claimB.value.state.title).toBe("Mia & Noah's House");

    // Reject any third Builder claim
    const third = claimBuilderSlot(claimB.value.state, { nickname: 'ThirdWheel', now: NOW });
    expect(third.ok).toBe(false);
    if (!third.ok) expect(third.error.code).toBe('ALL_SLOTS_CLAIMED');
  });

  it('enforces strict Kit ownership and refuses to advance Stage when only Kit A finishes', () => {
    let state = makeClaimedPlot();
    const stage1KitA = getStageKitTargets(1, 'A');
    const stage1KitB = getStageKitTargets(1, 'B');

    // Cross-Kit placement must be rejected
    const wrongKit = placeBrick(state, {
      brickId: 'cross-kit-attempt',
      actorSlot: 'A',
      brickKind: stage1KitB[0]!.brickKind,
      targetId: stage1KitB[0]!.targetId,
      grid: stage1KitB[0]!.grid,
      rotation: stage1KitB[0]!.requiredRotation,
      now: NOW,
    });
    expect(wrongKit.ok).toBe(false);
    if (!wrongKit.ok) expect(wrongKit.error.code).toBe('TARGET_WRONG_KIT');

    // Future Stage placement must be rejected
    const stage2First = getStageTargets(2)[0]!;
    const wrongStage = placeBrick(state, {
      brickId: 'future-stage-attempt',
      actorSlot: stage2First.kit,
      brickKind: stage2First.brickKind,
      targetId: stage2First.targetId,
      grid: stage2First.grid,
      rotation: stage2First.requiredRotation,
      now: NOW,
    });
    expect(wrongStage.ok).toBe(false);
    if (!wrongStage.ok) expect(wrongStage.error.code).toBe('TARGET_WRONG_STAGE');

    // Place 100% of Kit A targets in Stage 1
    for (const target of stage1KitA) {
      const res = placeBrick(state, {
        brickId: `b_${target.targetId}`,
        actorSlot: 'A',
        brickKind: target.brickKind,
        targetId: target.targetId,
        grid: target.grid,
        rotation: target.requiredRotation,
        now: NOW,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.value.state;
    }

    // Kit A alone NEVER advances Stage 1
    expect(state.stage).toBe(1);
    expect(state.mode).toBe('guided');

    // Place all Kit B targets except the last one — still Stage 1
    for (let i = 0; i < stage1KitB.length - 1; i += 1) {
      const target = stage1KitB[i]!;
      const res = placeBrick(state, {
        brickId: `b_${target.targetId}`,
        actorSlot: 'B',
        brickKind: target.brickKind,
        targetId: target.targetId,
        grid: target.grid,
        rotation: target.requiredRotation,
        now: NOW,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.value.state;
    }
    expect(state.stage).toBe(1);

    // Placing the final Kit B target atomically advances to Stage 2 with a stage_advanced event
    const finalB = stage1KitB[stage1KitB.length - 1]!;
    const finishRes = placeBrick(state, {
      brickId: `b_${finalB.targetId}`,
      actorSlot: 'B',
      brickKind: finalB.brickKind,
      targetId: finalB.targetId,
      grid: finalB.grid,
      rotation: finalB.requiredRotation,
      now: NOW,
    });
    expect(finishRes.ok).toBe(true);
    if (!finishRes.ok) return;
    expect(finishRes.value.state.stage).toBe(2);
    expect(finishRes.value.emittedEvents.map((e) => e.kind)).toEqual([
      'brick_placed',
      'stage_advanced',
    ]);
    const advanceEvent = finishRes.value.emittedEvents[1];
    expect(advanceEvent?.kind === 'stage_advanced' && advanceEvent.toStage).toBe(2);
  });

  it('progresses cleanly across Stages 1..4 and atomically triggers Free Remix + Lights On finale on Stage 4 completion', () => {
    let state = makeClaimedPlot();
    state = completeStage(state, 1);
    expect(state.stage).toBe(2);
    expect(state.mode).toBe('guided');
    expect(state.lightsOnFinaleTriggered).toBe(false);

    state = completeStage(state, 2);
    expect(state.stage).toBe(3);
    expect(state.mode).toBe('guided');
    expect(state.lightsOnFinaleTriggered).toBe(false);

    state = completeStage(state, 3);
    expect(state.stage).toBe(4);
    expect(state.mode).toBe('guided');
    expect(state.lightsOnFinaleTriggered).toBe(false);

    // Completing only Kit A in Stage 4 must NOT trigger finale
    const stage4KitA = getStageKitTargets(4, 'A');
    for (const target of stage4KitA) {
      const res = placeBrick(state, {
        brickId: `b_${target.targetId}`,
        actorSlot: 'A',
        brickKind: target.brickKind,
        targetId: target.targetId,
        grid: target.grid,
        rotation: target.requiredRotation,
        now: NOW,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.value.state;
    }
    expect(state.mode).toBe('guided');
    expect(state.lightsOnFinaleTriggered).toBe(false);

    // Completing Kit B triggers Free Remix + Lights On atomically
    const stage4KitB = getStageKitTargets(4, 'B');
    let lastEvents: readonly { kind: string; toStage?: unknown }[] = [];
    for (const target of stage4KitB) {
      const res = placeBrick(state, {
        brickId: `b_${target.targetId}`,
        actorSlot: 'B',
        brickKind: target.brickKind,
        targetId: target.targetId,
        grid: target.grid,
        rotation: target.requiredRotation,
        now: NOW,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        state = res.value.state;
        lastEvents = res.value.emittedEvents;
      }
    }

    expect(state.mode).toBe('free_remix');
    expect(state.lightsOnFinaleTriggered).toBe(true);
    expect(lastEvents.map((e) => e.kind)).toEqual(['brick_placed', 'stage_advanced']);
    expect(lastEvents[1]).toMatchObject({ kind: 'stage_advanced', toStage: 'free_remix' });
  });

  it('validates rotation equivalence for symmetry 1, 2, and 4 both directly and in placeBrick', () => {
    expect(isRotationEquivalent(0, 0, 1)).toBe(true);
    expect(isRotationEquivalent(90, 0, 1)).toBe(false);
    expect(isRotationEquivalent(180, 0, 1)).toBe(false);

    expect(isRotationEquivalent(0, 0, 2)).toBe(true);
    expect(isRotationEquivalent(180, 0, 2)).toBe(true);
    expect(isRotationEquivalent(90, 0, 2)).toBe(false);
    expect(isRotationEquivalent(270, 90, 2)).toBe(true);

    expect(isRotationEquivalent(0, 90, 4)).toBe(true);
    expect(isRotationEquivalent(180, 90, 4)).toBe(true);
    expect(isRotationEquivalent(270, 90, 4)).toBe(true);

    let state = makeClaimedPlot();

    // Symmetry 1: hearth_fireplace requires 0° strictly
    const fireplace = getStageTargets(1).find((t) => t.targetId === 's1_fireplace')!;
    const badRot = placeBrick(state, {
      brickId: 'fp-bad',
      actorSlot: 'B',
      brickKind: fireplace.brickKind,
      targetId: fireplace.targetId,
      grid: fireplace.grid,
      rotation: 180,
      now: NOW,
    });
    expect(badRot.ok).toBe(false);
    if (!badRot.ok) expect(badRot.error.code).toBe('INVALID_ROTATION');

    // Symmetry 2: gingerbread_base_slab accepts 180° when required is 0°, rejects 90°
    const baseBack = getStageTargets(1).find((t) => t.targetId === 's1_base_back')!;
    const badBase = placeBrick(state, {
      brickId: 'base-90',
      actorSlot: 'A',
      brickKind: baseBack.brickKind,
      targetId: baseBack.targetId,
      grid: baseBack.grid,
      rotation: 90,
      now: NOW,
    });
    expect(badBase.ok).toBe(false);

    const okBase180 = placeBrick(state, {
      brickId: 'base-180',
      actorSlot: 'A',
      brickKind: baseBack.brickKind,
      targetId: baseBack.targetId,
      grid: baseBack.grid,
      rotation: 180,
      now: NOW,
    });
    expect(okBase180.ok).toBe(true);
    if (okBase180.ok) state = okBase180.value.state;

    // Symmetry 4: mini_christmas_tree accepts 270° when required is 0°
    const miniTree = getStageTargets(1).find((t) => t.targetId === 's1_mini_tree')!;
    const okTree270 = placeBrick(state, {
      brickId: 'tree-270',
      actorSlot: 'A',
      brickKind: miniTree.brickKind,
      targetId: miniTree.targetId,
      grid: miniTree.grid,
      rotation: 270,
      now: NOW,
    });
    expect(okTree270.ok).toBe(true);
  });

  it('supports zero-collapse removal before Stage finishes and Free Remix placement/recolor afterward', () => {
    let state = makeClaimedPlot();
    const baseBack = getStageTargets(1).find((t) => t.targetId === 's1_base_back')!;
    const miniTree = getStageTargets(1).find((t) => t.targetId === 's1_mini_tree')!;

    // Place base slab and mini tree sitting on top of it
    const p1 = placeBrick(state, {
      brickId: 'b_base',
      actorSlot: 'A',
      brickKind: baseBack.brickKind,
      targetId: baseBack.targetId,
      grid: baseBack.grid,
      rotation: 0,
      now: NOW,
    });
    expect(p1.ok).toBe(true);
    if (p1.ok) state = p1.value.state;

    const p2 = placeBrick(state, {
      brickId: 'b_tree',
      actorSlot: 'A',
      brickKind: miniTree.brickKind,
      targetId: miniTree.targetId,
      grid: miniTree.grid,
      rotation: 0,
      now: NOW,
    });
    expect(p2.ok).toBe(true);
    if (p2.ok) state = p2.value.state;

    // Partner B cannot remove Builder A's guided brick
    const forbidPartnerRemove = removeBrick(state, {
      brickId: 'b_base',
      actorSlot: 'B',
      now: NOW,
    });
    expect(forbidPartnerRemove.ok).toBe(false);

    // Builder A removes base slab underneath miniTree -> zero collapse! miniTree stays intact
    const removeBase = removeBrick(state, {
      brickId: 'b_base',
      actorSlot: 'A',
      now: NOW,
    });
    expect(removeBase.ok).toBe(true);
    if (!removeBase.ok) return;
    state = removeBase.value.state;
    expect(state.placedBricks.map((b) => b.brickId)).toEqual(['b_tree']);

    // Recolor is forbidden during guided mode
    const earlyRecolor = recolorBrick(state, {
      brickId: 'b_tree',
      actorSlot: 'A',
      colorVariant: 'frosted_spruce',
      now: NOW,
    });
    expect(earlyRecolor.ok).toBe(false);
    if (!earlyRecolor.ok) expect(earlyRecolor.error.code).toBe('RECOLOR_ONLY_IN_FREE_REMIX');

    // Finish all 4 stages from clean plot to enter Free Remix
    let freeState = makeClaimedPlot();
    freeState = completeStage(freeState, 1);
    freeState = completeStage(freeState, 2);
    freeState = completeStage(freeState, 3);
    freeState = completeStage(freeState, 4);
    expect(freeState.mode).toBe('free_remix');

    // Place floating Free Remix brick with zero gravity checks
    const floatGift = placeBrick(freeState, {
      brickId: 'fr_gift_1',
      actorSlot: 'B',
      brickKind: 'gift_pile',
      targetId: null,
      grid: { x: 2, y: 3, z: 2 },
      rotation: 0,
      colorVariant: 'berry_glaze',
      now: NOW,
    });
    expect(floatGift.ok).toBe(true);
    if (!floatGift.ok) return;
    freeState = floatGift.value.state;

    // Colliding Free Remix placement is rejected
    const collide = placeBrick(freeState, {
      brickId: 'fr_gift_collide',
      actorSlot: 'A',
      brickKind: 'gift_pile',
      targetId: null,
      grid: { x: 2, y: 3, z: 2 },
      rotation: 0,
      now: NOW,
    });
    expect(collide.ok).toBe(false);
    if (!collide.ok) expect(collide.error.code).toBe('CELL_OCCUPIED');

    // Either Builder can recolor any brick in Free Remix
    const recolored = recolorBrick(freeState, {
      brickId: 'fr_gift_1',
      actorSlot: 'A',
      colorVariant: 'mint_frost',
      now: NOW,
    });
    expect(recolored.ok).toBe(true);
    if (!recolored.ok) return;
    freeState = recolored.value.state;
    expect(freeState.placedBricks.find((b) => b.brickId === 'fr_gift_1')?.colorVariant).toBe(
      'mint_frost',
    );

    // Either Builder can remove a Free Remix brick without collapsing neighbors
    const removed = removeBrick(freeState, {
      brickId: 'fr_gift_1',
      actorSlot: 'A',
      now: NOW,
    });
    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(removed.value.state.placedBricks.some((b) => b.brickId === 'fr_gift_1')).toBe(false);
    }
  });
});
