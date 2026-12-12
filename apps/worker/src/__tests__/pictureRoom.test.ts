import { expect, it } from 'vitest';
import {
  housePlans, planBook, type BuilderSlot, type CreatePlotResponse, type ExecutePlotCommandResponse,
  type GetPlotResponse, type PublicHouse,
} from '@gingerbread/domain';
import { httpJson, startTestWorker } from './harness.js';

it('persists the chosen studs for two devices, rewinds once and publishes only the finished shape', async () => {
  const server = await startTestWorker(true);
  try {
    const { baseUrl } = server;
    const plan = housePlans[1]!;
    const book = planBook(plan);
    const create = (picturePlan: string) => httpJson<CreatePlotResponse>(baseUrl, '/api/plots', {
      body: { nickname: 'Sam', picturePlan, personal: true },
    });
    expect((await create('mystery')).status).toBe(400);
    const made = await create(plan.id);
    expect(made.status).toBe(201);
    const path = '/api/plots/' + made.data.pairKey;
    const guest = await httpJson<GetPlotResponse>(baseUrl, path);
    expect(guest.status).toBe(200);
    const cookies = {
      A: made.headers.get('set-cookie')!.split(';')[0]!,
      B: guest.headers.get('set-cookie')!.split(';')[0]!,
    };
    const claim = await httpJson<GetPlotResponse>(baseUrl, path + '/claim', {
      headers: { Cookie: cookies.B }, body: { nickname: 'Mai' },
    });
    expect(claim.data.plot?.pictureBook?.planId).toBe(plan.id);
    const read = (slot: BuilderSlot) => httpJson<GetPlotResponse>(baseUrl, path, { headers: { Cookie: cookies[slot] } });
    const send = (slot: BuilderSlot, command: unknown, device = slot) =>
      httpJson<ExecutePlotCommandResponse>(baseUrl, path + '/commands', {
        headers: { Cookie: cookies[device] }, body: { slot, command },
      });
    const place = (i: number, x: number, edition = 0) => ({
      type: 'place_brick', brickKind: book[i]!.brickKind, targetId: book[i]!.targetId,
      brickId: 'b' + i, grid: { x, y: 0, z: 2 }, rotation: 0, edition,
    });
    // A substitute has to be a part in the tray, even when the plan is optional.
    const first = place(0, 2);
    for (const brickKind of [[first.brickKind], 'missing']) {
      expect((await send('A', { ...first, brickKind })).status).toBe(400);
    }
    const race = await Promise.all([send('A', place(0, 2)), send('B', place(1, 2))]);
    expect(race.map(r => r.status).sort()).toEqual([200, 409]);
    const missed = race.findIndex(r => r.status === 409);
    const second = await send(missed ? 'B' : 'A', place(missed, 4));
    expect(second.data.plot.placedBricks.map(b => b.grid.x)).toEqual([2, 4]);

    const reset = { type: 'rewind_book', step: 1, expectedSeq: 2 };
    expect((await send('B', reset, 'A')).status).toBe(403);
    expect((await send('B', { ...reset, step: '1' })).status).toBe(400);
    expect((await send('B', reset)).status).toBe(200);
    expect((await send('A', reset)).status).toBe(409);
    expect((await send('A', place(0, 2))).status).toBe(409);
    const fresh = (await read('A')).data.plot!;
    expect(fresh.placedBricks).toEqual([]);
    expect(fresh.pictureBook?.edition).toBe(1);

    await send('B', place(1, 6, 1));
    const last = await send('A', place(0, 8, 1));
    const vote = { type: 'finish_book', expectedSeq: last.data.plot.latestSeq, ready: true };
    expect((await send('A', vote)).data.plot.mode).toBe('guided');
    expect((await read('B')).data.plot?.pictureBook?.readyBy).toBe('A');
    expect((await send('B', vote)).data.plot.mode).toBe('free_remix');
    const saved = (await read('A')).data.plot!;
    expect(saved.placedBricks.map(b => b.grid.x)).toEqual([6, 8]);
    await httpJson(baseUrl, path + '/publish', {
      body: { slot: 'A', isPublished: true }, headers: { Cookie: cookies.A },
    });
    const page = await httpJson<{ house: PublicHouse }>(baseUrl, '/api/village/houses/' + saved.publicId);
    expect(page.data.house.picturePlan).toBe(plan.id);
    expect(page.data.house.placedBricks).toEqual(saved.placedBricks);
    expect(page.data.house).not.toHaveProperty('pictureBook');
  } finally {
    await server.stop();
  }
});
