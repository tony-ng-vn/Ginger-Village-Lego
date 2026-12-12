import { expect, it } from 'vitest';
import {
  applyPlotCommand, claimBuilderSlot, cottage, createInitialPlotState, getBuildStep, housePlans, planBook,
  projectPlotForBuilder, projectPublicHouse, readRoomUpdate, roomChanges, verifyBook,
  type BuilderSlot, type DomainResult, type HousePlan, type PlotState,
} from '../index.js';

const now = '2026-12-12T12:00:00Z';

function value<T>(result: DomainResult<T>) {
  if (!result.ok) throw new Error(result.error.code + ' ' + result.error.message);
  return result.value;
}

function pair(plan: HousePlan | null = cottage) {
  const created = createInitialPlotState({
    plotId: 'p', publicId: 'h', creatorNickname: 'Ruby', picturePlan: plan?.id, now,
  });
  return value(claimBuilderSlot(created, { nickname: 'Mint', now })).state;
}

function turn(i: number, plan = cottage) {
  const t = planBook(plan)[i]!;
  return {
    type: 'place_brick', brickId: 'piece-' + i, actorSlot: t.kit, edition: 0, targetId: t.targetId,
    brickKind: t.brickKind, grid: t.grid, rotation: t.requiredRotation, colorVariant: t.defaultColorVariant, now,
  } as const;
}

function ready(state: PlotState, actorSlot: BuilderSlot, expectedSeq = state.latestSeq) {
  return applyPlotCommand(state, { type: 'finish_book', actorSlot, expectedSeq, ready: true, now });
}

it('keeps the page and seat rules but lets a pair create a different shape on real studs', () => {
  const start = pair();
  const first = { ...turn(0), grid: { x: 0, y: 0, z: 4 }, rotation: 90 as const };
  expect(applyPlotCommand(pair(null), first)).toMatchObject({ ok: false, error: { code: 'TARGET_GRID_MISMATCH' } });
  const one = value(applyPlotCommand(start, first)).state;
  expect(one.placedBricks[0]).toMatchObject({ grid: first.grid, rotation: 90 });
  expect(applyPlotCommand(one, turn(2)).ok).toBe(false);
  expect(ready(one, 'A').ok).toBe(false);
  expect(applyPlotCommand(one, { type: 'remove_brick', actorSlot: 'A', now, brickId: first.brickId }).ok).toBe(false);
  expect(applyPlotCommand(one, { ...turn(1), actorSlot: 'A' }).ok).toBe(false);
  expect(applyPlotCommand(one, { ...turn(1), grid: first.grid })).toMatchObject({ error: { code: 'CELL_OCCUPIED' } });
  expect(applyPlotCommand(one, { ...turn(1), grid: { x: 5, y: 5, z: 5 } })).toMatchObject({
    error: { code: 'UNSUPPORTED_BRICK' },
  });

  const two = value(applyPlotCommand(one, {
    ...turn(1), brickKind: 'icing_square', colorVariant: 'mint_frost', grid: { x: 0, y: 1, z: 5 },
  })).state;
  expect(two.placedBricks[1]!.layer).toBe('walls');
  expect(getBuildStep(two.placedBricks, two.stage)?.number).toBe(2);
  expect(verifyBook(cottage, two.placedBricks)).toHaveLength(2);
  const vote = value(ready(two, 'B')).state;
  expect(value(ready(vote, 'B')).state.mode).toBe('guided');
  const finished = value(ready(vote, 'A')).state;
  expect(finished.mode).toBe('free_remix');
  expect(finished.lightsOnFinaleTriggered).toBe(true);
  expect(finished.placedBricks).toEqual(two.placedBricks);
  expect(projectPublicHouse(finished)).not.toHaveProperty('pictureBook');
  expect(projectPublicHouse(finished).picturePlan).toBe(cottage.id);
});

it('withdraws a finish request on either screen when the house changes', () => {
  let state = pair();
  for (const i of [1, 0]) state = value(applyPlotCommand(state, turn(i))).state;
  const voted = { ...value(ready(state, 'A')).state, revision: 3 };
  const other = projectPlotForBuilder(voted, 'B');
  expect(other.pictureBook?.readyBy).toBe('A');
  const cancelled = value(applyPlotCommand(voted, {
    type: 'finish_book', actorSlot: 'A', expectedSeq: voted.latestSeq, ready: false, now,
  })).state;
  expect(cancelled.pictureBook?.readyBy).toBeNull();
  const continued = { ...value(applyPlotCommand(voted, turn(2))).state, revision: 4 };
  const packet = roomChanges(continued, 'B', voted.latestSeq, voted.revision)!;
  expect(readRoomUpdate(other, packet)?.plot).toEqual(projectPlotForBuilder(continued, 'B'));
  expect(continued.pictureBook?.readyBy).toBeNull();
  expect(ready(continued, 'B', voted.latestSeq).ok).toBe(false);
  expect(value(ready(continued, 'B')).state.mode).toBe('guided');
});

it('rewinds both kits across stages, preserves earlier work and rejects a late tap from the last edition', () => {
  let state = pair();
  for (let i = 0; i < 42; i++) state = value(applyPlotCommand(state, turn(i))).state;
  expect(state.stage).toBeGreaterThan(1);
  const reset = { type: 'rewind_book', actorSlot: 'A', step: 3, expectedSeq: state.latestSeq, now } as const;
  for (const step of [0, 2.5, 22]) expect(applyPlotCommand(state, { ...reset, step }).ok).toBe(false);
  const before = state.placedBricks.slice(0, 4);
  const restored = value(applyPlotCommand(state, reset)).state;
  expect(restored.stage).toBe(1);
  expect(restored.placedBricks).toEqual(before);
  expect(restored.latestSeq).toBe(state.latestSeq + 38);
  expect(applyPlotCommand(restored, reset).ok).toBe(false);
  expect(applyPlotCommand(restored, turn(4))).toMatchObject({ error: { code: 'BOOK_CHANGED' } });
  const redone = value(applyPlotCommand(restored, { ...turn(4), edition: restored.pictureBook!.edition })).state;
  expect(redone.placedBricks).toHaveLength(5);
  const next = value(applyPlotCommand(redone, { ...reset, expectedSeq: redone.latestSeq })).state;
  const snapshot = projectPlotForBuilder(redone, 'B');
  expect(readRoomUpdate(snapshot, roomChanges(next, 'B', redone.latestSeq)!)?.plot).toEqual(projectPlotForBuilder(next, 'B'));
});

it('saves the actual alternative roof and keeps the last page open until both builders finish', () => {
  const plan = housePlans.at(-1)!;
  let state = pair(plan);
  const book = planBook(plan);
  for (let i = 0; i < book.length; i++) state = value(applyPlotCommand(state, turn(i ^ 1, plan))).state;
  expect(state.mode).toBe('guided');
  expect(getBuildStep(state.placedBricks, state.stage)).toBeNull();
  expect(verifyBook(plan, state.placedBricks)).toHaveLength(0);
  const vote = value(ready(state, 'A')).state;
  expect(value(ready(vote, 'B')).state.mode).toBe('free_remix');
});
