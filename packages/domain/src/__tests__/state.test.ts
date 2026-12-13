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
} from '../index.js';
import { NOW, makeClaimedPlot, finishAllStages, completeStage, placement, value } from './house.js';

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

    const wrongKit = placeBrick(state, placement(stage1KitB[0]!, { actorSlot: 'A' }));
    expect(wrongKit).toMatchObject({ ok: false, error: { code: 'TARGET_WRONG_KIT' } });
    const wrongStage = placeBrick(state, placement(getStageTargets(2)[0]!));
    expect(wrongStage).toMatchObject({ ok: false, error: { code: 'TARGET_WRONG_STAGE' } });

    const play = (target: typeof stage1KitA[number]) => placeBrick(state, placement(target));
    for (let i = 0; i < stage1KitA.length; i++) {
      state = value(play(stage1KitA[i]!)).state;
      expect(state.stage).toBe(1);
      if (i + 1 === stage1KitA.length) break;
      expect(play(stage1KitA[i + 1]!)).toMatchObject({
        ok: false, error: { code: 'TARGET_WRONG_STEP' },
      });
      state = value(play(stage1KitB[i]!)).state;
    }

    const finish = value(play(stage1KitB.at(-1)!));
    expect(finish.state.stage).toBe(2);
    expect(finish.emittedEvents).toMatchObject([
      { kind: 'brick_placed' }, { kind: 'stage_advanced', toStage: 2 },
    ]);
  });

  it('progresses cleanly across Stages 1..4 and atomically triggers Free Remix + Lights On finale on Stage 4 completion', () => {
    let state = makeClaimedPlot();
    for (const stage of [1, 2, 3] as const) {
      state = completeStage(state, stage);
      expect(state.stage).toBe(stage + 1);
      expect(state.mode).toBe('guided');
      expect(state.lightsOnFinaleTriggered).toBe(false);
    }

    const yard = getStageTargets(4);
    expect(yard.slice(-2).map((t) => t.brickKind)).toEqual([
      'light_strip', 'light_strip',
    ]);
    let lastEvents: readonly { kind: string; toStage?: unknown }[] = [];
    for (const target of yard) {
      expect(state.mode).toBe('guided');
      expect(state.lightsOnFinaleTriggered).toBe(false);
      const placed = value(placeBrick(state, placement(target)));
      state = placed.state;
      lastEvents = placed.emittedEvents;
    }

    expect(state.mode).toBe('free_remix');
    expect(state.lightsOnFinaleTriggered).toBe(true);
    expect(lastEvents.map((e) => e.kind)).toEqual(['brick_placed', 'stage_advanced']);
    expect(lastEvents[1]).toMatchObject({ kind: 'stage_advanced', toStage: 'free_remix' });
  });

  it('validates rotation equivalence for symmetry 1, 2, and 4 both directly and in placeBrick', () => {
    for (const symmetry of [1, 2, 4] as const) {
      for (const angle of [0, 90, 180, 270] as const) {
        for (const required of [0, 90, 180, 270] as const) {
          expect(isRotationEquivalent(angle, required, symmetry)).toBe((angle - required) % (360 / symmetry) === 0);
        }
      }
    }

    let state = makeClaimedPlot();
    const targets = getStageTargets(1);
    const fireplace = targets.find(t => t.brickKind === 'hearth_fireplace')!;
    expect(placeBrick(state, placement(fireplace, { rotation: 180 }))).toMatchObject({
      ok: false, error: { code: 'INVALID_ROTATION' },
    });
    const base = targets[0]!;
    expect(placeBrick(state, placement(base, { rotation: 90 })).ok).toBe(false);
    state = value(placeBrick(state, placement(base, { rotation: 180 }))).state;
    const tree = targets.findIndex(t => t.brickKind === 'mini_christmas_tree');
    state = completeStage(state, 1, 1, tree);
    expect(placeBrick(state, placement(targets[tree]!, { rotation: 270 })).ok).toBe(true);
  });

  it('allows only the owner to remove a guided brick and leaves later pieces in place', () => {
    const targets = getStageTargets(1);
    const treeIndex = targets.findIndex(t => t.brickKind === 'mini_christmas_tree');
    let state = completeStage(makeClaimedPlot(), 1, 0, treeIndex + 1);
    const baseId = placement(targets[0]!).brickId;
    const treeId = placement(targets[treeIndex]!).brickId;

    // Partner B cannot remove Builder A's guided brick
    const forbidPartnerRemove = removeBrick(state, {
      brickId: baseId,
      actorSlot: 'B',
      now: NOW,
    });
    expect(forbidPartnerRemove.ok).toBe(false);

    // Builder A removes brick underneath miniTree -> zero collapse! miniTree stays intact
    const removeBase = removeBrick(state, {
      brickId: baseId,
      actorSlot: 'A',
      now: NOW,
    });
    expect(removeBase.ok).toBe(true);
    if (!removeBase.ok) return;
    state = removeBase.value.state;
    expect(state.placedBricks).toHaveLength(treeIndex);
    expect(state.placedBricks.some((b) => b.brickId === treeId)).toBe(true);

    // Recolor is forbidden during guided mode
    const earlyRecolor = recolorBrick(state, {
      brickId: treeId,
      actorSlot: 'A',
      colorVariant: 'frosted_spruce',
      now: NOW,
    });
    expect(earlyRecolor.ok).toBe(false);
    if (!earlyRecolor.ok) expect(earlyRecolor.error.code).toBe('RECOLOR_ONLY_IN_FREE_REMIX');
  });

  it('lets either builder recolor or remove a decoration and rejects overlaps', () => {
    let freeState = finishAllStages(makeClaimedPlot());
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
