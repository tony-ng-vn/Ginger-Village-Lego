import { expect, it } from 'vitest';
import {
  acknowledgeReplay, applyRoomChanges, CANONICAL_BLUEPRINT, claimBuilderSlot, createInitialPlotState,
  placeBrick, placeSurprise, projectPlotForBuilder, readRoomUpdate, roomChanges, updateSurprise,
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
    state = { ...state, revision: (state.revision ?? 0) + 1 };
    const update = roomChanges(state, 'A', a.latestSeq, a.revision)!;
    a = readRoomUpdate(a, JSON.parse(JSON.stringify(update)))!.plot;
    if (state.placedBricks.length % 11 !== 0 && !state.lightsOnFinaleTriggered) continue;
    const catchup = roomChanges(state, 'B', b.latestSeq, b.revision)!;
    b = readRoomUpdate(b, catchup)!.plot;
    expect(a).toEqual(projectPlotForBuilder(state, 'A'));
    expect(b).toEqual(projectPlotForBuilder(state, 'B'));
    expect(readRoomUpdate(b, catchup)).toBeNull();
    expect(readRoomUpdate(b, update)).toBeNull();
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

it('only omits room details for a matching revision made entirely of placements', () => {
  const before = { ...house(), revision: 12 };
  const base = projectPlotForBuilder(before, 'B');
  const t = CANONICAL_BLUEPRINT[0]!;
  const state = { ...value(placeBrick(before, {
    brickId: 'first', targetId: t.targetId, brickKind: t.brickKind,
    rotation: t.requiredRotation, grid: t.grid, actorSlot: t.kit, now,
  })).state, revision: 13 };
  const legacy = roomChanges(state, 'B', 0)!;
  const packet = roomChanges(state, 'B', 0, base.revision)!;
  const json = JSON.stringify(packet);
  expect(json.length).toBeLessThan(JSON.stringify(legacy).length / 2);
  const restored = readRoomUpdate(base, JSON.parse(json))!;
  expect(restored.plot).toEqual(projectPlotForBuilder(state, 'B'));
  expect(restored.events).toEqual(state.events);
  expect(readRoomUpdate({ ...base, revision: 11 }, packet)).toBeNull();
  expect(readRoomUpdate({ ...base, viewerSlot: 'A' }, packet)).toBeNull();
  expect(readRoomUpdate({ ...base, plotId: 'another' }, packet)).toBeNull();
  expect(readRoomUpdate(restored.plot, packet)).toBeNull();
  const damaged = JSON.parse(json);
  damaged.rows[0].pop();
  expect(readRoomUpdate(base, damaged)).toBeNull();

  // A receipt can land later than the builder's placement timestamp.
  const later = { ...state, updatedAt: '2026-12-12T10:00:01Z' };
  const live = roomChanges(later, 'B', 0, base.revision, true)!;
  expect(live).toHaveProperty('rows');
  expect(readRoomUpdate(base, live)?.plot).toEqual(projectPlotForBuilder(later, 'B'));
  expect(roomChanges(later, 'B', 0, base.revision)).toHaveProperty('details');

  // A title edit adds a revision without a replay event.
  const renamed = { ...state, revision: 14, title: 'New name' };
  const updated = roomChanges(renamed, 'B', 0, base.revision)!;
  expect(readRoomUpdate(base, updated)?.plot).toEqual(projectPlotForBuilder(renamed, 'B'));
});
