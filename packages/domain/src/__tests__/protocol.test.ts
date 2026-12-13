import { describe, expect, it } from 'vitest';
import {
  ALLOWED_PHOTO_MIME_TYPES, applyPlotCommand, applyReplayEventToBricks, computeReplayBaselineBricks,
  EMOTE_KINDS, getBuildStep, getStageProgress, getStageTargets, getUnseenReplayEvents, incrementReactionCount,
  isAllowedPhotoMimeType, isValidEmoteKind, isValidReactionKind, MAX_SURPRISE_PHOTO_BYTES, REACTION_KINDS,
  type BlueprintTarget,
} from '../index.js';
import { NOW, makeClaimedPlot, finishAllStages, placement, value } from './house.js';

describe('Room commands and progress', () => {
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

  it('shows the same next piece and kit counts after either player goes first or undoes a placement', () => {
    let state = makeClaimedPlot();
    const [a, b, next] = getStageTargets(1);
    const remaining = () => {
      const step = getBuildStep(state.placedBricks, state.stage);
      const { kitA, kitB } = getStageProgress(state.placedBricks, state.stage, state.mode);
      return [step?.A?.targetId, step?.B?.targetId, kitA.remaining, kitB.remaining];
    };
    function place(part: BlueprintTarget, brickId = part.targetId) {
      return applyPlotCommand(state, { type: 'place_brick', ...placement(part, { brickId }) });
    }
    state = value(place(b!)).state;
    expect(remaining()).toEqual([a!.targetId, undefined, 19, 18]);
    state = value(place(a!)).state;
    expect(place(a!, 'duplicate')).toMatchObject({ ok: false, error: { code: 'TARGET_OCCUPIED' } });
    state = value(place(next!)).state;
    state = value(applyPlotCommand(state, {
      type: 'remove_brick', actorSlot: 'A', brickId: a!.targetId, now: NOW,
    })).state;
    expect(remaining()).toEqual([a!.targetId, undefined, 18, 18]);
    state = value(place(a!, 'second-attempt')).state;
    expect(remaining()).toEqual([undefined, getStageTargets(1)[3]!.targetId, 17, 18]);
  });

  it('replays remix additions and recolors and enforces mailbox and guided brick rules', () => {
    let state = finishAllStages(makeClaimedPlot());
    const lastSeenByB = state.latestSeq;
    const actor = { actorSlot: 'A', now: NOW } as const;
    state = value(applyPlotCommand(state, {
      ...actor, type: 'place_brick', brickId: 'fr_swirl', brickKind: 'peppermint_swirl_disc',
      targetId: null, grid: { x: 6, y: 0, z: 14 }, rotation: 0, colorVariant: 'peppermint_red',
    })).state;

    const rug = state.placedBricks.find(b => b.brickKind === 'festive_rug')!;
    for (const colorVariant of ['holly_green', 'berry_glaze']) {
      state = value(applyPlotCommand(state, {
        ...actor, type: 'recolor_brick', brickId: rug.brickId, colorVariant,
      })).state;
    }
    const unseen = getUnseenReplayEvents(state.events, 'B', lastSeenByB);
    const baseline = computeReplayBaselineBricks(state.placedBricks, unseen);
    expect(baseline.find(b => b.brickId === rug.brickId)?.colorVariant).toBe(rug.colorVariant);
    expect(baseline.some(b => b.brickId === 'fr_swirl')).toBe(false);
    const replayed = unseen.reduce(applyReplayEventToBricks, baseline);
    expect(replayed.find(b => b.brickId === rug.brickId)?.colorVariant).toBe('berry_glaze');
    expect(replayed.some(b => b.brickId === 'fr_swirl')).toBe(true);

    const mailbox = {
      type: 'place_surprise', vessel: 'mailbox_note', anchorId: 'anchor_exterior_mailbox', now: NOW,
    } as const;
    state = value(applyPlotCommand(state, {
      ...mailbox, actorSlot: 'A', surpriseId: 's-mailbox', note: 'Check our candy mailbox!',
    })).state;
    expect(applyPlotCommand(state, {
      ...mailbox, actorSlot: 'B', surpriseId: 's-mailbox-2', note: 'Already taken!',
    })).toMatchObject({ ok: false, error: { code: 'SURPRISE_ANCHOR_OCCUPIED' } });
    expect(applyPlotCommand(state, {
      ...actor, type: 'remove_brick', brickId: rug.brickId,
    })).toMatchObject({ ok: false, error: { code: 'BRICK_REMOVE_FORBIDDEN' } });
    const rang = incrementReactionCount(state, 'doorbell');
    expect(incrementReactionCount(rang, 'snow_sparkles').reactionCounts).toEqual({ doorbell: 1, snowSparkles: 1 });
  });
});
