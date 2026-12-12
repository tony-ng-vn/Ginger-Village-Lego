import {
  claimBuilderSlot, createInitialPlotState, getStageTargets, placeBrick,
  type BlueprintTarget, type DomainResult, type PlaceBrickCommand, type PlotState, type StageNumber,
} from '../index.js';

export const NOW = '2026-12-10T15:00:00.000Z';

export function value<T>(result: DomainResult<T>) {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

export function makeClaimedPlot() {
  const initial = createInitialPlotState({
    plotId: 'plot-surprise', publicId: 'pub-surprise', pairKeyHash: 'super-secret-pair-key-hash',
    creatorNickname: 'Clara', now: NOW,
  });
  return value(claimBuilderSlot(initial, { slot: 'B', nickname: 'Theo', now: NOW })).state;
}

export function placement(target: BlueprintTarget, overrides: Partial<PlaceBrickCommand> = {}): PlaceBrickCommand {
  return {
    brickId: 'b_' + target.targetId, actorSlot: target.kit, brickKind: target.brickKind,
    targetId: target.targetId, grid: target.grid, rotation: target.requiredRotation, now: NOW, ...overrides,
  };
}

export function completeStage(state: PlotState, stage: StageNumber, start = 0, end?: number) {
  for (const target of getStageTargets(stage).slice(start, end)) {
    state = value(placeBrick(state, placement(target))).state;
  }
  return state;
}

export function finishAllStages(state: PlotState) {
  for (const stage of [1, 2, 3, 4] as const) state = completeStage(state, stage);
  return state;
}
