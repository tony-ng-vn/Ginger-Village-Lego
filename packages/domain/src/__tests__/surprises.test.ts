import { describe, expect, it } from 'vitest';
import {
  canViewerReadSurprisePhoto,
  claimBuilderSlot,
  createInitialPlotState,
  deleteSurprise,
  getStageTargets,
  placeBrick,
  placeSurprise,
  projectPlotForBuilder,
  projectPublicHouse,
  setPlotPublished,
  unwrapSurprise,
  updateSurprise,
  type PlotState,
  type StageNumber,
} from '../index.js';

const NOW = '2026-12-10T15:00:00.000Z';

function makeClaimedPlot(): PlotState {
  const initial = createInitialPlotState({
    plotId: 'plot-surprise',
    publicId: 'pub-surprise',
    pairKeyHash: 'super-secret-pair-key-hash',
    creatorNickname: 'Clara',
    now: NOW,
  });
  const claimed = claimBuilderSlot(initial, { slot: 'B', nickname: 'Theo', now: NOW });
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

describe('Wrapped Surprises, Anti-Spoiler Seal Lifecycle & Public House Non-Leakage', () => {
  it('validates Surprise notes, anchors, author edit/delete while wrapped, and locks after unwrap', () => {
    let state = makeClaimedPlot();

    // Empty / whitespace note rejected
    const emptyNote = placeSurprise(state, {
      surpriseId: 's-empty',
      actorSlot: 'A',
      vessel: 'folded_letter',
      anchorId: 'anchor_interior_hearth_left',
      note: '    ',
      now: NOW,
    });
    expect(emptyNote.ok).toBe(false);
    if (!emptyNote.ok) expect(emptyNote.error.code).toBe('INVALID_SURPRISE_NOTE');

    // Over 500 chars note rejected
    const longNote = placeSurprise(state, {
      surpriseId: 's-long',
      actorSlot: 'A',
      vessel: 'folded_letter',
      anchorId: 'anchor_interior_hearth_left',
      note: 'x'.repeat(501),
      now: NOW,
    });
    expect(longNote.ok).toBe(false);

    // Stage 4 mailbox anchor locked in Stage 1
    const lockedAnchor = placeSurprise(state, {
      surpriseId: 's-mailbox-early',
      actorSlot: 'A',
      vessel: 'mailbox_note',
      anchorId: 'anchor_exterior_mailbox',
      note: 'Happy holidays!',
      now: NOW,
    });
    expect(lockedAnchor.ok).toBe(false);
    if (!lockedAnchor.ok) expect(lockedAnchor.error.code).toBe('SURPRISE_ANCHOR_LOCKED');

    // Place valid Surprise by Builder A
    const placed = placeSurprise(state, {
      surpriseId: 's-1',
      actorSlot: 'A',
      vessel: 'photo_frame',
      anchorId: 'anchor_interior_hearth_right',
      note: '  Our snowy cabin trip!  ',
      photoObjectKey: 'plot-surprise/s-1.webp',
      sealedUntilLightsOn: false,
      now: NOW,
    });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    state = placed.value.state;
    expect(placed.value.surprise?.note).toBe('Our snowy cabin trip!');

    // Author A can edit while wrapped
    const edited = updateSurprise(state, {
      surpriseId: 's-1',
      actorSlot: 'A',
      note: 'Updated cozy memory!',
      now: NOW,
    });
    expect(edited.ok).toBe(true);
    if (edited.ok) state = edited.value.state;

    // Partner B cannot edit or delete A's Surprise
    const partnerEdit = updateSurprise(state, {
      surpriseId: 's-1',
      actorSlot: 'B',
      note: 'Sneaky edit',
      now: NOW,
    });
    expect(partnerEdit.ok).toBe(false);
    if (!partnerEdit.ok) expect(partnerEdit.error.code).toBe('SURPRISE_FORBIDDEN');

    // Author A cannot unwrap their own Surprise
    const selfUnwrap = unwrapSurprise(state, {
      surpriseId: 's-1',
      actorSlot: 'A',
      now: NOW,
    });
    expect(selfUnwrap.ok).toBe(false);

    // Partner B unwraps the Surprise
    const unwrapped = unwrapSurprise(state, {
      surpriseId: 's-1',
      actorSlot: 'B',
      now: NOW,
    });
    expect(unwrapped.ok).toBe(true);
    if (!unwrapped.ok) return;
    state = unwrapped.value.state;
    expect(unwrapped.value.surprise?.unwrappedAt).toBe(NOW);

    // After unwrap, author A cannot edit or delete it anymore
    const editAfter = updateSurprise(state, {
      surpriseId: 's-1',
      actorSlot: 'A',
      note: 'Too late',
      now: NOW,
    });
    expect(editAfter.ok).toBe(false);
    if (!editAfter.ok) expect(editAfter.error.code).toBe('SURPRISE_ALREADY_UNWRAPPED');

    const deleteAfter = deleteSurprise(state, {
      surpriseId: 's-1',
      actorSlot: 'A',
      now: NOW,
    });
    expect(deleteAfter.ok).toBe(false);
    if (!deleteAfter.ok) expect(deleteAfter.error.code).toBe('SURPRISE_ALREADY_UNWRAPPED');

    // Author CAN delete another Surprise while still wrapped
    const placed2 = placeSurprise(state, {
      surpriseId: 's-temp',
      actorSlot: 'A',
      vessel: 'keepsake_box',
      anchorId: 'anchor_interior_hearth_left',
      note: 'Draft note',
      now: NOW,
    });
    expect(placed2.ok).toBe(true);
    if (placed2.ok) {
      const deleted = deleteSurprise(placed2.value.state, {
        surpriseId: 's-temp',
        actorSlot: 'A',
        now: NOW,
      });
      expect(deleted.ok).toBe(true);
      if (deleted.ok) {
        expect(deleted.value.state.surprises.some((s) => s.surpriseId === 's-temp')).toBe(false);
      }
    }
  });

  it('redacts sealed partner Surprises before Stage 4 and automatically unseals them on Stage 4 completion', () => {
    let state = makeClaimedPlot();

    const placed = placeSurprise(state, {
      surpriseId: 's-sealed',
      actorSlot: 'A',
      vessel: 'keepsake_box',
      anchorId: 'anchor_interior_hearth_left',
      note: 'Meet me at the train station Dec 24!',
      photoObjectKey: 'plot-surprise/s-sealed.webp',
      sealedUntilLightsOn: true,
      now: NOW,
    });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    state = placed.value.state;

    // Author A still sees their own note and photo
    const viewA = projectPlotForBuilder(state, 'A');
    expect(viewA.surprises[0]?.note).toBe('Meet me at the train station Dec 24!');
    expect(viewA.surprises[0]?.photoObjectKey).toBe('plot-surprise/s-sealed.webp');
    expect(viewA.surprises[0]?.isSealed).toBe(true);
    expect(canViewerReadSurprisePhoto(state, 's-sealed', 'A')).toBe(true);

    // Partner B gets strict anti-spoiler redaction before Stage 4 completes
    const viewBBefore = projectPlotForBuilder(state, 'B');
    expect(viewBBefore.surprises[0]?.note).toBeNull();
    expect(viewBBefore.surprises[0]?.photoObjectKey).toBeNull();
    expect(viewBBefore.surprises[0]?.isSealed).toBe(true);
    expect(viewBBefore.surprises[0]?.canUnwrap).toBe(false);
    expect(JSON.stringify(viewBBefore)).not.toContain('Meet me at the train station');
    expect(JSON.stringify(viewBBefore)).not.toContain('s-sealed.webp');
    expect(JSON.stringify(viewBBefore)).not.toContain('super-secret-pair-key-hash');
    expect(canViewerReadSurprisePhoto(state, 's-sealed', 'B')).toBe(false);

    // Partner B cannot unwrap while sealed
    const blockedUnwrap = unwrapSurprise(state, {
      surpriseId: 's-sealed',
      actorSlot: 'B',
      now: NOW,
    });
    expect(blockedUnwrap.ok).toBe(false);
    if (!blockedUnwrap.ok) expect(blockedUnwrap.error.code).toBe('SURPRISE_SEALED');

    // Finish all 4 Stages -> Lights On finale automatically unseals it!
    state = finishAllStages(state);
    expect(state.lightsOnFinaleTriggered).toBe(true);

    const viewBAfterFinale = projectPlotForBuilder(state, 'B');
    expect(viewBAfterFinale.surprises[0]?.isSealed).toBe(false);
    expect(viewBAfterFinale.surprises[0]?.canUnwrap).toBe(true);
    // Still redacted until B actually clicks unwrap!
    expect(viewBAfterFinale.surprises[0]?.note).toBeNull();

    // Now Partner B unwraps cleanly
    const unwrapped = unwrapSurprise(state, {
      surpriseId: 's-sealed',
      actorSlot: 'B',
      now: NOW,
    });
    expect(unwrapped.ok).toBe(true);
    if (!unwrapped.ok) return;
    state = unwrapped.value.state;

    const viewBUnwrapped = projectPlotForBuilder(state, 'B');
    expect(viewBUnwrapped.surprises[0]?.note).toBe('Meet me at the train station Dec 24!');
    expect(viewBUnwrapped.surprises[0]?.photoObjectKey).toBe('plot-surprise/s-sealed.webp');
    expect(canViewerReadSurprisePhoto(state, 's-sealed', 'B')).toBe(true);
  });

  it('strictly strips ALL Surprises, notes, photos, and pairKeyHash from PublicHouse projection (ADR 0001)', () => {
    let state = makeClaimedPlot();

    const s1 = placeSurprise(state, {
      surpriseId: 'priv-s1',
      actorSlot: 'A',
      vessel: 'photo_frame',
      anchorId: 'anchor_interior_hearth_left',
      note: 'PRIVATE_NOTE_ALPHA_SECRET',
      photoObjectKey: 'plot-surprise/priv-s1.webp',
      sealedUntilLightsOn: false,
      now: NOW,
    });
    if (!s1.ok) throw new Error(s1.error.message);
    state = s1.value.state;

    const unwrapped = unwrapSurprise(state, { surpriseId: 'priv-s1', actorSlot: 'B', now: NOW });
    if (!unwrapped.ok) throw new Error(unwrapped.error.message);
    state = unwrapped.value.state;

    const s2 = placeSurprise(state, {
      surpriseId: 'priv-s2',
      actorSlot: 'B',
      vessel: 'folded_letter',
      anchorId: 'anchor_exterior_porch',
      note: 'PRIVATE_NOTE_BETA_SEALED',
      photoObjectKey: 'plot-surprise/priv-s2.webp',
      sealedUntilLightsOn: true,
      now: NOW,
    });
    if (!s2.ok) throw new Error(s2.error.message);
    state = s2.value.state;

    const pubRes = setPlotPublished(state, { isPublished: true, now: NOW });
    expect(pubRes.ok).toBe(true);
    if (!pubRes.ok) return;

    const publicHouse = projectPublicHouse(pubRes.value);
    const serialized = JSON.stringify(publicHouse);

    expect(publicHouse.publicId).toBe('pub-surprise');
    expect(publicHouse.isPublished).toBe(true);
    expect(publicHouse.isSeededSample).toBe(false);
    expect('surprises' in publicHouse).toBe(false);
    expect('pairKeyHash' in publicHouse).toBe(false);
    expect('plotId' in publicHouse).toBe(false);
    expect('events' in publicHouse).toBe(false);
    expect(serialized).not.toContain('priv-s1');
    expect(serialized).not.toContain('priv-s2');
    expect(serialized).not.toContain('PRIVATE_NOTE_ALPHA_SECRET');
    expect(serialized).not.toContain('PRIVATE_NOTE_BETA_SEALED');
    expect(serialized).not.toContain('super-secret-pair-key-hash');
    expect(serialized).not.toContain('plot-surprise');
  });
});
