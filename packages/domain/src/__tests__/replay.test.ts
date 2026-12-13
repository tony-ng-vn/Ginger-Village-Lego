import { expect, it } from 'vitest';
import {
  acknowledgeReplay, applyReplayEventToBricks, computeReplayBaselineBricks, computeReplayStepDelayMs,
  getStageKitTargets, getUnseenReplayEvents, hasUnseenPartnerReplay, placeBrick, placeSurprise, removeBrick,
  type BlueprintTarget,
} from '../index.js';
import { NOW, makeClaimedPlot, placement, value } from './house.js';

it('replays only unseen partner changes in order and reconstructs the exact starting and final bricks', () => {
  let state = makeClaimedPlot();
  const [first, second] = getStageKitTargets(1, 'A');
  const [partner] = getStageKitTargets(1, 'B');
  const place = (target: BlueprintTarget, brickId: string) => {
    state = value(placeBrick(state, placement(target, { brickId }))).state;
  };
  place(first!, 'a1');
  place(partner!, 'b1');
  state = acknowledgeReplay(state, 'B', state.latestSeq, NOW);
  const lastSeen = state.builders.B!.lastSeenSeq;
  expect(lastSeen).toBe(2);
  const before = state.placedBricks;

  place(second!, 'a2_draft');
  state = value(removeBrick(state, { brickId: 'a2_draft', actorSlot: 'A', now: NOW })).state;
  place(second!, 'a2_final');
  state = value(placeSurprise(state, {
    surpriseId: 'async-surp-1', actorSlot: 'A', vessel: 'folded_letter',
    anchorId: 'anchor_interior_hearth_left', note: 'Surprise while you slept!', now: NOW,
  })).state;

  const unseen = getUnseenReplayEvents(state.events, 'B', lastSeen);
  expect(unseen.map(event => event.seq)).toEqual([3, 4, 5, 6]);
  expect(unseen.every(event => event.actorSlot === 'A')).toBe(true);
  expect(hasUnseenPartnerReplay(state.events, 'B', lastSeen)).toBe(true);
  const baseline = computeReplayBaselineBricks(state.placedBricks, unseen);
  expect(baseline.map(b => b.brickId)).toEqual(['a1', 'b1']);
  expect(baseline).toEqual(before);
  expect(unseen.reduce(applyReplayEventToBricks, baseline)).toEqual(state.placedBricks);

  state = acknowledgeReplay(state, 'B', state.latestSeq, NOW);
  const through = state.builders.B!.lastSeenSeq;
  expect(getUnseenReplayEvents(state.events, 'B', through)).toEqual([]);
  expect(hasUnseenPartnerReplay(state.events, 'B', through)).toBe(false);
});

it('keeps large replays brisk without skipping the steps', () => {
  expect(computeReplayStepDelayMs(5)).toBe(200);
  const largeDelay = computeReplayStepDelayMs(50);
  expect(largeDelay).toBeLessThan(200);
  expect(largeDelay).toBeGreaterThanOrEqual(90);
});
