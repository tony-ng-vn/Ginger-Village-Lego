import { expect, it } from 'vitest';
import type { CreatePlotResponse, GetPlotResponse } from '@gingerbread/domain';
import { httpJson, startTestWorker } from './harness.js';

function cookie(headers: Headers) {
  const set = headers.get('Set-Cookie');
  expect(set).toMatch(/HttpOnly/i);
  expect(set).toMatch(/SameSite=Lax/i);
  return set!.split(';')[0]!;
}

for (const hosted of [true, false]) {
  it('binds a private seat to its device in ' + (hosted ? 'hosted' : 'socket') + ' rooms', async () => {
    const server = await startTestWorker(hosted);
    try {
      const { baseUrl } = server;
      const create = () => httpJson<CreatePlotResponse>(baseUrl, '/api/plots', {
        body: { nickname: 'Tony', personal: true },
      });
      const first = await create();
      const path = '/api/plots/' + first.data.pairKey;
      const read = (device?: string, slot?: string) =>
        httpJson<GetPlotResponse>(baseUrl, path + (slot ? '?slot=' + slot : ''), {
          headers: device ? { Cookie: device } : {},
        });
      const post = (device: string, suffix: string, body: unknown) =>
        httpJson<{ slot: string; version?: string }>(baseUrl, path + '/' + suffix, {
          headers: { Cookie: device }, body,
        });
      expect((await read(undefined, 'A')).status).toBe(403);
      const a = cookie(first.headers);
      expect(first.headers.get('Set-Cookie')).toContain('Path=' + path + ';');
      expect(first.rawText).not.toContain(a.split('=')[1]);
      expect((await read(a)).data.plot?.viewerSlot).toBe('A');
      const guests = await Promise.all([read(), read()]);
      const pending = guests.map(r => {
        expect(r.data).toMatchObject({ personal: true, plot: null });
        return cookie(r.headers);
      });
      expect((await post(a, 'claim', { slot: 'B', nickname: 'Tony' })).status).toBe(403);
      const claims = await Promise.all(pending.map(device =>
        post(device, 'claim', { slot: 'B', nickname: 'Mai' })));
      expect(claims.map(response => response.status).sort()).toEqual([200, 409]);
      const b = pending[claims.findIndex(response => response.status === 200)]!;
      const outsider = pending.find(device => device !== b)!;
      expect((await read(b)).data.plot?.viewerSlot).toBe('B');
      expect((await read(outsider)).data.plot).toBeNull();
      expect((await read(b, 'A')).status).toBe(403);
      expect((await read(a, 'B')).status).toBe(403);
      expect((await read(cookie((await create()).headers), 'A')).status).toBe(403);
      for (const [route, payload] of [
        ['commands', { command: {} }], ['ack-replay', { lastSeenSeq: 1 }],
        ['publish', { isPublished: false }], ['surprises/photo', {}],
      ] as const) {
        const wrong = route === 'surprises/photo' ? outsider : b;
        expect((await post(wrong, route, { slot: 'A', ...payload })).status).toBe(403);
      }
      const photo = await fetch(baseUrl + path + '/surprises/unknown/photo?slot=A', {
        headers: { Cookie: b },
      });
      expect(photo.status).toBe(403);
      if (hosted) {
        const sync = { after: 0, slot: 'A', heartbeat: true };
        const joined = await post(a, 'sync', sync);
        expect(joined.status).toBe(200);
        expect(joined.data.version).toBeTruthy();
        const idle = { ...sync, version: joined.data.version };
        expect((await post(a, 'sync', idle)).status).toBe(200);
        expect((await post(b, 'sync', idle)).status).toBe(403);
        expect((await post(outsider, 'sync', sync)).status).toBe(403);
        expect(joined.rawText).not.toContain('seatKeys');
      }
    } finally {
      await server.stop();
    }
  });
}

it('uses a personal link once, keeps previous devices and can forget a single device', async () => {
  const server = await startTestWorker(true);
  try {
    const { baseUrl } = server;
    const first = await httpJson<CreatePlotResponse>(baseUrl, '/api/plots', {
      body: { nickname: 'Mai', personal: true },
    });
    const path = '/api/plots/' + first.data.pairKey;
    const a = cookie(first.headers);
    const issue = (device: string, slot = 'A') =>
      httpJson<{ token: string }>(baseUrl, path + '/key', { headers: { Cookie: device }, body: { slot } });
    const restore = (token: string) => httpJson(baseUrl, path + '/restore', { body: { token } });
    const read = (device: string) =>
      httpJson<GetPlotResponse>(baseUrl, path + '?slot=A', { headers: { Cookie: device } });
    expect((await issue(a, 'B')).status).toBe(403);
    const old = await issue(a);
    const fresh = await issue(a);
    expect(fresh.data.token).toHaveLength(32);
    expect(fresh.data.token).not.toEqual(old.data.token);
    expect((await read(a)).rawText).not.toContain(fresh.data.token);
    expect((await restore(old.data.token)).status).toBe(403);
    const claims = await Promise.all([restore(fresh.data.token), restore(fresh.data.token)]);
    expect(claims.map(claim => claim.status).sort()).toEqual([200, 403]);
    const other = cookie(claims.find(claim => claim.status === 200)!.headers);
    expect(other).not.toBe(a);
    expect((await read(a)).data.plot?.viewerSlot).toBe('A');
    expect((await read(other)).data.plot?.viewerSlot).toBe('A');
    const exit = await httpJson(baseUrl, path + '/leave', { headers: { Cookie: other }, body: { slot: 'A' } });
    expect(exit.status).toBe(200);
    expect(exit.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect((await read(other)).status).toBe(403);
    expect((await read(a)).status).toBe(200);
    expect((await restore(fresh.data.token)).status).toBe(403);
  } finally {
    await server.stop();
  }
});
