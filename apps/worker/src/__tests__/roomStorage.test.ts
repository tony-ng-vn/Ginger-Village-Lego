import { expect, it } from 'vitest';
import { createInitialPlotState, type PlacedBrick } from '@gingerbread/domain';
import type { Env } from '../env.js';
import { hostedRoom } from '../hostedRoom.js';

const now = '2026-12-12T10:00:00.000Z';
const brick: PlacedBrick = {
  brickId: 'first', targetId: 'legacy-target', brickKind: 'butter_brick', layer: 'base',
  grid: { x: 7, y: 2, z: 3 }, rotation: 90, colorVariant: 'mint_frost', placedBy: 'A', placedAtSeq: 1,
};
const house = {
  ...createInitialPlotState({ plotId: 'winter', publicId: 'star', creatorNickname: 'Ruby', now }),
  latestSeq: 1, placedBricks: [brick],
  events: [{ kind: 'brick_placed', actorSlot: 'A', seq: 1, createdAt: now, brick }],
};
const packed = {
  ...house, placedBricks: [1],
  events: [[now, 'first', 'legacy-target', 'butter_brick', 'base', 7, 2, 3, 90, 'mint_frost', 'A']],
};

function openRoom(data: unknown, format?: string, gzip = Boolean(format)) {
  const input = new Response(JSON.stringify(data)).body!;
  const object = Object.assign(
    new Response(gzip ? input.pipeThrough(new CompressionStream('gzip')) : input),
    { customMetadata: { format } },
  );
  const env = { SURPRISE_PHOTOS: { get: async () => object } } as unknown as Env;
  return hostedRoom(env, house.plotId).fetch('https://room/internal/state?slot=A', { method: 'GET' });
}

it('opens old and compact rooms without consulting the current plans', async () => {
  const old = await openRoom(house);
  const small = await openRoom(packed, 'pieces-v1');
  expect(old.status).toBe(200);
  expect(small.status).toBe(200);
  const fullView = await old.json();
  expect(fullView).toMatchObject({ plot: { placedBricks: [brick] } });
  expect(await small.json()).toEqual(fullView);
});

it('rejects a corrupt room before it can become an empty house', async () => {
  expect((await openRoom(house, 'future', false)).status).toBe(500);
  expect((await openRoom(house, 'pieces-v1', false)).status).toBe(500);
  expect((await openRoom({ ...packed, placedBricks: [2] }, 'pieces-v1')).status).toBe(500);
});
