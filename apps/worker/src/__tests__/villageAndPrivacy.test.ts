import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  getStageTargets, MAX_SURPRISE_PHOTO_BYTES, readStreet, streetCatalog, SEEDED_SAMPLE_HOUSES,
  type ApiErrorResponse, type CreatePlotResponse, type GetVillageHouseResponse, type ListVillageHousesResponse,
  type PostHouseReactionResponse, type PublishPlotResponse, type StreetResponse, type UploadSurprisePhotoResponse,
} from '@gingerbread/domain';
import { httpJson, startTestWorker, type StartedTestWorker } from './harness.js';

const street = '/api/village/houses';
const origin = 'http://localhost:5173';

describe('Public village, private houses and visitor reactions', () => {
  let srv: StartedTestWorker;
  beforeAll(async () => { srv = await startTestWorker(); });
  afterAll(() => srv.stop());

  const request = <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
    httpJson<T>(srv.baseUrl, path, { body, headers });
  const list = (query = '') => request<ListVillageHousesResponse>(street + query);
  const detail = (id: string) => request<GetVillageHouseResponse>(street + '/' + id);
  const react = (id: string, kind: string, headers?: Record<string, string>) =>
    request<PostHouseReactionResponse>(street + '/' + id + '/reactions', { kind }, headers);
  const publish = (key: string, isPublished: boolean, title?: string) =>
    request<PublishPlotResponse>('/api/plots/' + key + '/publish', { slot: 'A', isPublished, title });
  const upload = (key: string, body: BodyInit, type?: string) =>
    fetch(srv.baseUrl + '/api/plots/' + key + '/surprises/photo', {
      method: 'POST', body, headers: type ? { 'Content-Type': type } : {},
    });

  async function create(nickname: string) {
    const res = await request<CreatePlotResponse>('/api/plots', { nickname });
    expect(res.status).toBe(201);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.data.pairKey.length).toBeGreaterThanOrEqual(32);
    return res.data;
  }

  async function command(key: string, slot: 'A' | 'B', fields: Record<string, unknown>) {
    const result = await request('/api/plots/' + key + '/commands', {
      slot, command: { actorSlot: slot, ...fields },
    });
    expect(result.status, result.rawText).toBe(200);
  }

  it('treats a truncated URL escape as an invalid invitation', async () => {
    const response = await request<ApiErrorResponse>('/api/plots/missing%');
    expect(response.status).toBe(401);
    expect(response.data.error.code).toBe('UNAUTHORIZED');
  });

  it('only abbreviates the public listing for a matching catalog', async () => {
    const full = await list('?limit=3');
    const same = await request<StreetResponse>(street + '?limit=3&catalog=' + streetCatalog());
    const stale = await list('?limit=3&catalog=old');
    expect(stale.rawText).toBe(full.rawText);
    expect(same.rawText.length).toBeLessThan(full.rawText.length / 20);
    expect(readStreet(same.data)).toEqual(full.data);
  });

  it('serves the health check and distinguishes CORS preflight from a normal listing', async () => {
    const health = await request('/api/health');
    expect(health.status).toBe(200);
    expect(health.data).toEqual({ ok: true });

    const preflight = await fetch(srv.baseUrl + street, { method: 'OPTIONS', headers: { Origin: origin } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    expect(preflight.headers.get('Access-Control-Max-Age')).toBe('86400');
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(origin);

    const first = await request<ListVillageHousesResponse>(street + '?limit=2', undefined, { Origin: origin });
    expect(first.status).toBe(200);
    expect(first.headers.get('Vary')).toContain('Origin');
    for (const field of ['Allow-Methods', 'Allow-Headers', 'Max-Age']) {
      expect(first.headers.has('Access-Control-' + field)).toBe(false);
    }
    expect(first.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(first.data.houses).toHaveLength(2);
    expect(first.data.nextCursor).toBe('2');
    const second = await list('?limit=2&cursor=' + first.data.nextCursor);
    expect(second.status).toBe(200);
    expect(second.data.houses).toHaveLength(2);
    expect(second.data.nextCursor).toBeNull();
    expect([...first.data.houses, ...second.data.houses].map(h => h.publicId))
      .toEqual(SEEDED_SAMPLE_HOUSES.map(h => h.publicId));
  });

  it('persists a sample house reaction in the public detail view', async () => {
    const sample = SEEDED_SAMPLE_HOUSES[0]!;
    const result = await react(sample.publicId, 'doorbell', { 'X-Client-Id': 'seeded-check-visitor' });
    const after = await detail(sample.publicId);
    expect(result.status).toBe(200);
    expect(after.status).toBe(200);
    expect(result.data.reactionCounts.doorbell).toBe(sample.reactionCounts.doorbell + 1);
    expect(after.data.house.reactionCounts.doorbell).toBe(sample.reactionCounts.doorbell + 1);
  });

  it('rejects malformed page bounds instead of silently using their integer prefix', async () => {
    for (const query of ['limit=1.5', 'limit=2more', 'cursor=3footer', 'cursor=1e3', 'cursor=9007199254740992']) {
      const res = await request<ApiErrorResponse>(street + '?' + query);
      expect(res.status, query).toBe(400);
      expect(res.data.error.code).toBe('BAD_REQUEST');
    }
  });

  it('keeps a house private until published and hides it again on unpublish', async () => {
    const { pairKey, plot: { publicId } } = await create('Clara');
    const listed = async () => (await list()).data.houses.some(h => h.publicId === publicId);
    async function expectPrivate() {
      expect(await listed()).toBe(false);
      expect((await detail(publicId)).status).toBe(404);
      expect((await react(publicId, 'doorbell')).status).toBe(404);
    }
    await expectPrivate();
    const title = 'Clara Cozy Cottage';
    const pub = await publish(pairKey, true, title);
    expect(pub.status).toBe(200);
    expect(pub.data.plot.isPublished).toBe(true);
    expect(pub.data.publicHouse).toMatchObject({ publicId, title });

    const first = await list('?limit=1&cursor=0');
    expect(first.data.houses.map(h => h.publicId)).toEqual([publicId]);
    expect(first.data.nextCursor).toBe('1');
    const rest = await list('?limit=4&cursor=1');
    expect(rest.data.nextCursor).toBeNull();
    expect(rest.data.houses.map(h => h.publicId)).toEqual(SEEDED_SAMPLE_HOUSES.map(h => h.publicId));
    expect((await list('?limit=1&cursor=5')).data).toEqual({ houses: [], nextCursor: null });
    expect(await listed()).toBe(true);
    const published = await detail(publicId);
    expect(published.status).toBe(200);
    expect(published.data.house.title).toBe(title);

    const reaction = await react(publicId, 'snow_sparkles', { 'X-Client-Id': 'publish-visitor-1' });
    expect(reaction.status).toBe(200);
    expect(reaction.data.reactionCounts.snowSparkles).toBe(1);
    const piece = getStageTargets(1).find(t => t.kit === 'A')!;
    await command(pairKey, 'A', {
      type: 'place_brick', brickId: 'pub_sync_brick', brickKind: piece.brickKind,
      targetId: piece.targetId, grid: piece.grid, rotation: piece.requiredRotation,
    });
    const updated = await detail(publicId);
    expect(updated.status).toBe(200);
    expect(updated.data.house.placedBricks.some(b => b.brickId === 'pub_sync_brick')).toBe(true);
    expect(updated.data.house.reactionCounts.snowSparkles).toBe(1);

    const hidden = await publish(pairKey, false);
    expect(hidden.status).toBe(200);
    expect(hidden.data.plot.isPublished).toBe(false);
    expect(hidden.data.publicHouse).toBeNull();
    await expectPrivate();
  });

  it('excludes wrapped and opened surprises from public details and both listing formats', async () => {
    const { pairKey, plot } = await create('Mia');
    const claim = await request('/api/plots/' + pairKey + '/claim', { nickname: 'Noah' });
    expect(claim.status).toBe(200);
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 42, 99]);
    const photo = await upload(pairKey, bytes, 'image/png');
    expect(photo.status).toBe(201);
    const { photoObjectKey } = await photo.json() as UploadSurprisePhotoResponse;
    const wrapped = 'SECRET-WRAPPED-NOTE-9921';
    const opened = 'SECRET-UNWRAPPED-MEMORY-4482';
    await command(pairKey, 'A', {
      type: 'place_surprise', surpriseId: 'surp-secret-wrapped', vessel: 'photo_frame',
      anchorId: 'anchor_interior_mantel', note: wrapped, photoObjectKey, sealedUntilLightsOn: true,
    });
    await command(pairKey, 'A', {
      type: 'place_surprise', surpriseId: 'surp-secret-unwrapped', vessel: 'folded_letter',
      anchorId: 'anchor_interior_cocoa_top', note: opened, photoObjectKey, sealedUntilLightsOn: false,
    });
    await command(pairKey, 'B', { type: 'unwrap_surprise', surpriseId: 'surp-secret-unwrapped' });
    const published = await publish(pairKey, true);
    expect(published.status).toBe(200);

    const house = await detail(plot.publicId);
    const full = await list();
    const packed = await request<StreetResponse>(street + '?catalog=' + streetCatalog());
    expect(house.data.house).toMatchObject({ publicId: plot.publicId, isPublished: true, isSeededSample: false });
    expect(published.data.publicHouse).toEqual(house.data.house);
    expect(full.data.houses).toContainEqual(house.data.house);
    expect(readStreet(packed.data)).toEqual(full.data);
    for (const response of [house, full, packed]) {
      expect(response.status).toBe(200);
      for (const secret of ['surp-secret-wrapped', 'surp-secret-unwrapped', wrapped, opened, photoObjectKey,
        pairKey, plot.plotId, '"surprises"', 'pairKeyHash', '"events":', '"builders":',
        '"seatKeys":', '"devices":', '"unseenReplayEvents":']) {
        expect(response.rawText).not.toContain(secret);
      }
    }
  });

  it('checks image size and type and accepts a multipart photo', async () => {
    const { pairKey } = await create('GuardrailTester');
    const oversized = await upload(pairKey, new Uint8Array(MAX_SURPRISE_PHOTO_BYTES + 1), 'image/jpeg');
    expect(oversized.status).toBe(413);
    expect((await oversized.json() as ApiErrorResponse).error.code).toBe('PAYLOAD_TOO_LARGE');
    for (const type of ['image/svg+xml', 'text/plain', 'application/pdf']) {
      const invalid = await upload(pairKey, new Uint8Array([1, 2, 3, 4]), type);
      expect(invalid.status).toBe(415);
      expect((await invalid.json() as ApiErrorResponse).error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    }
    expect((await upload(pairKey, new Uint8Array(0), 'image/webp')).status).toBe(400);

    const form = new FormData();
    form.append('photo', new Blob([new Uint8Array([10, 20, 30, 40])], { type: 'image/webp' }), 'pic.webp');
    const photo = await upload(pairKey, form);
    expect(photo.status).toBe(201);
    expect(await photo.json()).toMatchObject({ contentType: 'image/webp', bytes: 4 });
  });

  it('allows only preset reactions and limits them per visitor and house', async () => {
    const id = SEEDED_SAMPLE_HOUSES[1]!.publicId;
    const path = street + '/' + id + '/reactions';
    for (const body of [{ kind: 'doorbell', comment: 'Nice house!' }, { kind: 'free_text' }]) {
      const invalid = await request<ApiErrorResponse>(path, body);
      expect(invalid.status).toBe(400);
      expect(invalid.data.error.code).toBe('BAD_REQUEST');
    }
    const client = { 'CF-Connecting-IP': 'rate-limit-test-ip' };
    for (let i = 0; i < 10; i++) {
      const reply = await react(id, i % 2 ? 'snow_sparkles' : 'doorbell', client);
      expect(reply.status).toBe(200);
    }
    const blocked = await request<ApiErrorResponse>(path, { kind: 'doorbell' }, client);
    expect(blocked.status).toBe(429);
    expect(blocked.data.error.code).toBe('RATE_LIMITED');
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    const other = await react(id, 'doorbell', { 'CF-Connecting-IP': 'other-visitor-ip' });
    expect(other.status).toBe(200);
  });
});
