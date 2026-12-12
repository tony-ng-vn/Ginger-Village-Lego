import { expect, type APIRequestContext } from '@playwright/test';
import { CANONICAL_BLUEPRINT } from '../packages/domain/src/blueprint';

// The pair journey covers the full book. Start these tests at the front door.
export async function finishedHouse(request: APIRequestContext) {
  const created = await request.post('/api/plots', { data: { nickname: 'Ivy' } });
  const { pairKey } = await created.json();
  const plot = '/api/plots/' + pairKey;
  await request.post(plot + '/claim', { data: { slot: 'B', nickname: 'Pip' } });
  for (const piece of CANONICAL_BLUEPRINT) {
    const response = await request.post(plot + '/commands', { data: {
      slot: piece.kit,
      command: {
        type: 'place_brick', brickId: 'placed_' + piece.targetId, actorSlot: piece.kit,
        targetId: piece.targetId, brickKind: piece.brickKind, grid: piece.grid, rotation: piece.requiredRotation,
      },
    } });
    expect(response.ok(), piece.targetId).toBe(true);
    await response.dispose();
  }
  const snapshot = await request.get(plot + '?slot=A');
  const { latestSeq } = (await snapshot.json()).plot;
  for (const slot of ['A', 'B']) {
    await request.post(plot + '/ack-replay', { data: { slot, lastSeenSeq: latestSeq } });
  }
  return '/plot/' + pairKey;
}
