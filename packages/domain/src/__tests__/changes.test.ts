import { expect, it } from 'vitest';
import {
  acknowledgeReplay, applyRoomChanges, CANONICAL_BLUEPRINT, claimBuilderSlot, createInitialPlotState,
  placeBrick, placeSurprise, projectPlotForBuilder, roomChanges, updateSurprise,
  type DomainResult,
} from '../index.js';

const now = '2026-12-12T10:00:00Z';

function value<T>(result: DomainResult<T>) {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function house() {
  const state = createInitialPlotState({
    plotId: 'our-house', publicId: 'snow', creatorNickname: 'Ruby', now, pairKeyHash: 'invite-hash',
  });
  return value(claimBuilderSlot(state, { nickname: 'Mint', now })).state;
}

it('reconstructs both views through missed pages, replay receipts, stage changes and lights', () => {
  let state = house();
  let a = projectPlotForBuilder(state, 'A');
  let b = projectPlotForBuilder(state, 'B');
  for (const t of CANONICAL_BLUEPRINT) {
    state = value(placeBrick(state, {
      brickId: 'id-' + t.targetId, targetId: t.targetId, brickKind: t.brickKind,
      rotation: t.requiredRotation, grid: t.grid, actorSlot: t.kit, now,
    })).state;
    if (state.latestSeq % 5 === 0) state = acknowledgeReplay(state, 'A', state.latestSeq, now);
    const update = roomChanges(state, 'A', a.latestSeq)!;
    a = applyRoomChanges(a, JSON.parse(JSON.stringify(update)))!;
    if (state.placedBricks.length % 11 !== 0 && !state.lightsOnFinaleTriggered) continue;
    const catchup = roomChanges(state, 'B', b.latestSeq)!;
    b = applyRoomChanges(b, catchup)!;
    expect(a).toEqual(projectPlotForBuilder(state, 'A'));
    expect(b).toEqual(projectPlotForBuilder(state, 'B'));
    expect(applyRoomChanges(b, catchup)).toBeNull();
    expect(applyRoomChanges(b, update)).toBeNull();
  }
  expect(b.lightsOnFinaleTriggered).toBe(true);
  expect(roomChanges(state, 'B', 0)).toBeNull();
  expect(roomChanges(state, 'A', state.latestSeq + 1)).toBeNull();
});

it('keeps a sealed note out of updates and handles edits with no new replay event', () => {
  const before = house();
  const placed = value(placeSurprise(before, {
    surpriseId: 'letter', actorSlot: 'A', vessel: 'keepsake_box', anchorId: 'anchor_interior_hearth_left',
    note: 'secret', photoObjectKey: 'our-house/private.webp', sealedUntilLightsOn: true, now,
  })).state;
  const packet = roomChanges(placed, 'B', before.latestSeq)!;
  expect(JSON.stringify(packet)).not.toMatch(/invite-hash|secret|private.webp/);
  expect(applyRoomChanges(projectPlotForBuilder(before, 'A'), packet)).toBeNull();
  expect(applyRoomChanges({ ...projectPlotForBuilder(before, 'B'), plotId: 'other' }, packet)).toBeNull();
  expect(applyRoomChanges(projectPlotForBuilder(before, 'B'), { ...packet, events: [] })).toBeNull();
  const edited = value(updateSurprise(placed, { surpriseId: 'letter', actorSlot: 'A', note: 'secret two', now })).state;
  expect(edited.latestSeq).toBe(placed.latestSeq);
  for (const slot of ['A', 'B'] as const) {
    const change = roomChanges(edited, slot, placed.latestSeq)!;
    expect(applyRoomChanges(projectPlotForBuilder(placed, slot), change)).toEqual(projectPlotForBuilder(edited, slot));
  }
});
