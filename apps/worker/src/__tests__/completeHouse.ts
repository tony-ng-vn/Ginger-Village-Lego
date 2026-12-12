import {
  CANONICAL_BLUEPRINT, claimBuilderSlot, createInitialPlotState, placeBrick,
  type CreateInitialPlotInput, type DomainResult,
} from '@gingerbread/domain';

export function unwrap<T>(result: DomainResult<T>) {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

export function completeHouse(input: CreateInitialPlotInput) {
  const { now } = input;
  let state = unwrap(claimBuilderSlot(createInitialPlotState(input), { nickname: 'Pip', now })).state;
  for (const t of CANONICAL_BLUEPRINT) {
    state = unwrap(placeBrick(state, {
      brickId: 'placed_' + t.targetId, targetId: t.targetId, brickKind: t.brickKind,
      rotation: t.requiredRotation, grid: t.grid, actorSlot: t.kit, now,
    })).state;
  }
  return state;
}
