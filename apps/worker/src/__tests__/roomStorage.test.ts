import { expect, it } from 'vitest';
import {
  BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, claimBuilderSlot, createInitialPlotState, placeBrick,
  projectPlotForBuilder, recolorBrick, removeBrick, type DomainResult, type GetPlotResponse, type PlacedBrick,
} from '@gingerbread/domain';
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

function unwrap<T>(result: DomainResult<T>) {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function completeHouse() {
  let state = unwrap(claimBuilderSlot(createInitialPlotState({
    plotId: 'winter', publicId: 'star', creatorNickname: 'Ruby', now,
  }), { nickname: 'Mint', now })).state;
  for (const t of CANONICAL_BLUEPRINT) {
    state = unwrap(placeBrick(state, {
      brickId: 'brk_' + t.targetId, targetId: t.targetId, brickKind: t.brickKind,
      rotation: t.requiredRotation, grid: t.grid, actorSlot: t.kit, now,
    })).state;
  }
  return state;
}

it('shrinks an old house while keeping changed colors, removals and the original replay', async () => {
  const full = completeHouse();
  const [first] = full.placedBricks;
  const color = BRICK_CATALOG_BY_KIND[first!.brickKind].colorVariants.find(c => c.key !== first!.colorVariant)!.key;
  const painted = unwrap(recolorBrick(full, {
    actorSlot: 'A', brickId: first!.brickId, colorVariant: color, now,
  })).state;
  const wrapped = unwrap(placeBrick(painted, {
    actorSlot: 'B', brickId: 'gift', brickKind: 'gift_pile', targetId: null,
    grid: { x: 2, y: 3, z: 2 }, rotation: 0, now,
  })).state;
  const edited = unwrap(removeBrick(wrapped, { actorSlot: 'B', brickId: 'gift', now })).state;

  const baseline = new TextEncoder().encode(JSON.stringify(edited));
  let saved: BodyInit = baseline;
  let metadata: Record<string, string> = {};
  const env = { SURPRISE_PHOTOS: {
    get: async () => Object.assign(new Response(saved), { customMetadata: metadata, etag: 'stored' }),
    async put(_key: string, data: BodyInit, options: R2PutOptions) {
      saved = data;
      metadata = options.customMetadata!;
      return { etag: 'updated' };
    },
  } } as unknown as Env;
  const room = hostedRoom(env, edited.plotId);
  const receipt = await room.fetch('https://room/internal/ack-replay', {
    method: 'POST', body: JSON.stringify({ slot: 'A', lastSeenSeq: 1 }),
  });
  expect(receipt.status).toBe(200);
  expect((await new Response(saved).arrayBuffer()).byteLength).toBeLessThan(baseline.byteLength / 8);
  expect(metadata.paired).toBe('yes');
  const reply = await room.fetch('https://room/internal/state?slot=B', { method: 'GET' });
  const reopened = (await reply.json<GetPlotResponse>()).plot!;
  const expected = projectPlotForBuilder(edited, 'B');
  expect(reopened.placedBricks).toEqual(expected.placedBricks);
  expect(reopened.unseenReplayEvents).toEqual(expected.unseenReplayEvents);
  expect(reopened.builders.A?.lastSeenSeq).toBe(1);
  expect(reopened.lightsOnFinaleTriggered).toBe(true);
});
