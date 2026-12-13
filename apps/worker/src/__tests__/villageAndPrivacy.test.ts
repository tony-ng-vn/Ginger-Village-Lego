import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MAX_SURPRISE_PHOTO_BYTES, readStreet, streetCatalog,
  SEEDED_SAMPLE_HOUSES,
  type ApiErrorResponse,
  type ClaimPlotSlotResponse,
  type CreatePlotResponse,
  type ExecutePlotCommandResponse,
  type GetVillageHouseResponse,
  type ListVillageHousesResponse,
  type PostHouseReactionResponse,
  type PublishPlotResponse,
  type UploadSurprisePhotoResponse,
} from '@gingerbread/domain';
import { httpJson, startTestWorker, type StartedTestWorker } from './harness.js';

describe('Public Village, Default Privacy, Surprise Non-Leakage & Guardrails', () => {
  let srv: StartedTestWorker;

  beforeAll(async () => {
    srv = await startTestWorker();
  });

  afterAll(async () => {
    await srv.stop();
  });

  it('treats a truncated URL escape as an invalid invitation', async () => {
    const response = await httpJson<ApiErrorResponse>(srv.baseUrl, '/api/plots/missing%');
    expect(response.status).toBe(401);
    expect(response.data.error.code).toBe('UNAUTHORIZED');
  });

  it('only abbreviates the public listing for a matching catalog', async () => {
    const url = srv.baseUrl + '/api/village/houses?limit=3';
    const full = await (await fetch(url)).text();
    const same = await (await fetch(url + '&catalog=' + streetCatalog())).text();
    const stale = await (await fetch(url + '&catalog=old')).text();
    expect(stale).toBe(full);
    expect(same.length).toBeLessThan(full.length / 20);
    expect(readStreet(JSON.parse(same))).toEqual(JSON.parse(full));
  });

  it('serves health check, CORS preflight, and seeded sample houses with pagination', async () => {
    const health = await httpJson<{ ok: boolean }>(srv.baseUrl, '/api/health');
    expect(health.status).toBe(200);
    expect(health.data).toEqual({ ok: true });

    const preflight = await fetch(`${srv.baseUrl}/api/village/houses`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    expect(preflight.headers.get('Access-Control-Max-Age')).toBe('86400');
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');

    // Page 1 (limit=2) and Page 2 cover all 4 seeded sample houses cleanly
    const page1 = await httpJson<ListVillageHousesResponse>(
      srv.baseUrl,
      '/api/village/houses?limit=2',
      { headers: { Origin: 'http://localhost:5173' } },
    );
    expect(page1.status).toBe(200);
    expect(page1.headers.get('Vary')).toContain('Origin');
    for (const field of ['Allow-Methods', 'Allow-Headers', 'Max-Age']) {
      expect(page1.headers.has('Access-Control-' + field)).toBe(false);
    }
    expect(page1.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(page1.data.houses.length).toBe(2);
    expect(page1.data.nextCursor).toBe('2');

    const page2 = await httpJson<ListVillageHousesResponse>(
      srv.baseUrl,
      `/api/village/houses?limit=2&cursor=${page1.data.nextCursor}`,
    );
    expect(page2.status).toBe(200);
    expect(page2.data.houses.length).toBe(2);
    expect(page2.data.nextCursor).toBeNull();

    const allIds = [...page1.data.houses, ...page2.data.houses].map((h) => h.publicId);
    for (const sample of SEEDED_SAMPLE_HOUSES) {
      expect(allIds).toContain(sample.publicId);
    }

    // Seeded sample reaction increments persist in D1
    const sampleId = SEEDED_SAMPLE_HOUSES[0]!.publicId;
    const baseDoorbell = SEEDED_SAMPLE_HOUSES[0]!.reactionCounts.doorbell;
    const reactRes = await httpJson<PostHouseReactionResponse>(
      srv.baseUrl,
      `/api/village/houses/${sampleId}/reactions`,
      {
        body: { kind: 'doorbell' },
        headers: { 'X-Client-Id': 'seeded-check-visitor' },
      },
    );
    expect(reactRes.status).toBe(200);
    expect(reactRes.data.reactionCounts.doorbell).toBe(baseDoorbell + 1);

    const detail = await httpJson<GetVillageHouseResponse>(
      srv.baseUrl,
      `/api/village/houses/${sampleId}`,
    );
    expect(detail.status).toBe(200);
    expect(detail.data.house.reactionCounts.doorbell).toBe(baseDoorbell + 1);
  });

  it('rejects malformed page bounds instead of silently using their integer prefix', async () => {
    for (const query of ['limit=1.5', 'limit=2more', 'cursor=3footer', 'cursor=1e3', 'cursor=9007199254740992']) {
      const res = await httpJson<ApiErrorResponse>(srv.baseUrl, '/api/village/houses?' + query);
      expect(res.status, query).toBe(400);
      expect(res.data.error.code).toBe('BAD_REQUEST');
    }
  });

  it('enforces default privacy (ADR 0001): absent until published, visible on publish, gone on unpublish', async () => {
    const created = await httpJson<CreatePlotResponse>(srv.baseUrl, '/api/plots', {
      body: { nickname: 'Clara' },
    });
    expect(created.status).toBe(201);
    expect(created.headers.get('Cache-Control')).toBe('no-store');
    expect(created.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(created.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(created.data.pairKey.length).toBeGreaterThanOrEqual(32);

    const { pairKey, plot } = created.data;
    const publicId = plot.publicId;

    // Absent from public Village before publish
    const beforeList = await httpJson<ListVillageHousesResponse>(srv.baseUrl, '/api/village/houses');
    expect(beforeList.data.houses.some((h) => h.publicId === publicId)).toBe(false);

    const beforeDetail = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/village/houses/${publicId}`,
    );
    expect(beforeDetail.status).toBe(404);

    const beforeReact = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/village/houses/${publicId}/reactions`,
      { body: { kind: 'doorbell' } },
    );
    expect(beforeReact.status).toBe(404);

    // Publish to Village
    const pub = await httpJson<PublishPlotResponse>(srv.baseUrl, `/api/plots/${pairKey}/publish`, {
      body: { slot: 'A', isPublished: true, title: 'Clara Cozy Cottage' },
    });
    expect(pub.status).toBe(200);
    expect(pub.data.plot.isPublished).toBe(true);
    expect(pub.data.publicHouse?.publicId).toBe(publicId);
    expect(pub.data.publicHouse?.title).toBe('Clara Cozy Cottage');

    // A page can end on a published house or straddle the first sample.
    const list = async (cursor: number, limit: number) =>
      (await httpJson<ListVillageHousesResponse>(srv.baseUrl, `/api/village/houses?limit=${limit}&cursor=${cursor}`)).data;
    const first = await list(0, 1);
    expect(first.houses.map(h => h.publicId)).toEqual([publicId]);
    expect(first.nextCursor).toBe('1');
    const rest = await list(1, 4);
    expect(rest.nextCursor).toBeNull();
    expect(rest.houses.map(h => h.publicId)).toEqual(SEEDED_SAMPLE_HOUSES.map(h => h.publicId));
    expect(await list(5, 1)).toEqual({ houses: [], nextCursor: null });

    // Immediately visible in Village list and detail
    const afterList = await httpJson<ListVillageHousesResponse>(srv.baseUrl, '/api/village/houses');
    expect(afterList.data.houses.some((h) => h.publicId === publicId)).toBe(true);

    const afterDetail = await httpJson<GetVillageHouseResponse>(
      srv.baseUrl,
      `/api/village/houses/${publicId}`,
    );
    expect(afterDetail.status).toBe(200);
    expect(afterDetail.data.house.title).toBe('Clara Cozy Cottage');

    // Visitor reaction increments count cleanly
    const react = await httpJson<PostHouseReactionResponse>(
      srv.baseUrl,
      `/api/village/houses/${publicId}/reactions`,
      {
        body: { kind: 'snow_sparkles' },
        headers: { 'X-Client-Id': 'publish-visitor-1' },
      },
    );
    expect(react.status).toBe(200);
    expect(react.data.reactionCounts.snowSparkles).toBe(1);

    // Placing a brick while published syncs geometry to D1 WITHOUT wiping Visitor reaction counts
    const stage1KitA = (await import('@gingerbread/domain')).getStageTargets(1).find((t) => t.kit === 'A')!;
    const placeWhilePub = await httpJson<ExecutePlotCommandResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'A',
          command: {
            type: 'place_brick',
            brickId: 'pub_sync_brick',
            actorSlot: 'A',
            brickKind: stage1KitA.brickKind,
            targetId: stage1KitA.targetId,
            grid: stage1KitA.grid,
            rotation: stage1KitA.requiredRotation,
          },
        },
      },
    );
    expect(placeWhilePub.status).toBe(200);

    const afterBrickDetail = await httpJson<GetVillageHouseResponse>(
      srv.baseUrl,
      `/api/village/houses/${publicId}`,
    );
    expect(afterBrickDetail.status).toBe(200);
    expect(afterBrickDetail.data.house.placedBricks.some((b) => b.brickId === 'pub_sync_brick')).toBe(true);
    expect(afterBrickDetail.data.house.reactionCounts.snowSparkles).toBe(1);

    // Unpublish immediately removes it from Village
    const unpub = await httpJson<PublishPlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/publish`,
      { body: { slot: 'A', isPublished: false } },
    );
    expect(unpub.status).toBe(200);
    expect(unpub.data.plot.isPublished).toBe(false);
    expect(unpub.data.publicHouse).toBeNull();

    const afterUnpubList = await httpJson<ListVillageHousesResponse>(
      srv.baseUrl,
      '/api/village/houses',
    );
    expect(afterUnpubList.data.houses.some((h) => h.publicId === publicId)).toBe(false);

    const afterUnpubDetail = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/village/houses/${publicId}`,
    );
    expect(afterUnpubDetail.status).toBe(404);
  });

  it('leaks ZERO Surprises, notes, photo keys, plotId, or pairKey on public Village endpoints (ADR 0001)', async () => {
    const created = await httpJson<CreatePlotResponse>(srv.baseUrl, '/api/plots', {
      body: { nickname: 'Mia' },
    });
    const { pairKey, plot } = created.data;

    const claimed = await httpJson<ClaimPlotSlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/claim`,
      { body: { nickname: 'Noah' } },
    );
    expect(claimed.status).toBe(200);

    // Upload a real Surprise photo to private R2
    const photoBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 42, 99]);
    const uploadRes = await fetch(`${srv.baseUrl}/api/plots/${pairKey}/surprises/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: photoBytes,
    });
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as UploadSurprisePhotoResponse;

    const secretNoteWrapped = 'SECRET-WRAPPED-NOTE-9921';
    const secretNoteUnwrapped = 'SECRET-UNWRAPPED-MEMORY-4482';

    // Hide a sealed wrapped Surprise with photo
    const s1 = await httpJson<ExecutePlotCommandResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'A',
          command: {
            type: 'place_surprise',
            surpriseId: 'surp-secret-wrapped',
            actorSlot: 'A',
            vessel: 'photo_frame',
            anchorId: 'anchor_interior_mantel',
            note: secretNoteWrapped,
            photoObjectKey: uploaded.photoObjectKey,
            sealedUntilLightsOn: true,
          },
        },
      },
    );
    expect(s1.status).toBe(200);

    // Hide an unsealed Surprise and have Slot B unwrap it
    const s2 = await httpJson<ExecutePlotCommandResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'A',
          command: {
            type: 'place_surprise',
            surpriseId: 'surp-secret-unwrapped',
            actorSlot: 'A',
            vessel: 'folded_letter',
            anchorId: 'anchor_interior_cocoa_top',
            note: secretNoteUnwrapped,
            photoObjectKey: uploaded.photoObjectKey,
            sealedUntilLightsOn: false,
          },
        },
      },
    );
    expect(s2.status).toBe(200);

    const unwrapped = await httpJson<ExecutePlotCommandResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'B',
          command: {
            type: 'unwrap_surprise',
            surpriseId: 'surp-secret-unwrapped',
            actorSlot: 'B',
          },
        },
      },
    );
    expect(unwrapped.status).toBe(200);

    // Publish the Plot
    const pub = await httpJson<PublishPlotResponse>(srv.baseUrl, `/api/plots/${pairKey}/publish`, {
      body: { slot: 'A', isPublished: true },
    });
    expect(pub.status).toBe(200);

    // Inspect EVERY public Village endpoint raw body for zero private data leakage
    const listRes = await httpJson<ListVillageHousesResponse>(srv.baseUrl, '/api/village/houses');
    const detailRes = await httpJson<GetVillageHouseResponse>(
      srv.baseUrl,
      `/api/village/houses/${plot.publicId}`,
    );
    expect(listRes.status).toBe(200);
    expect(detailRes.status).toBe(200);
    expect(detailRes.data.house.publicId).toBe(plot.publicId);
    expect(listRes.data.houses).toContainEqual(detailRes.data.house);

    const sensitiveStrings = [
      'surp-secret-wrapped',
      'surp-secret-unwrapped',
      secretNoteWrapped,
      secretNoteUnwrapped,
      uploaded.photoObjectKey,
      pairKey,
      plot.plotId,
      '"surprises"',
      'pairKeyHash',
    ];

    for (const secret of sensitiveStrings) {
      expect(listRes.rawText).not.toContain(secret);
      expect(detailRes.rawText).not.toContain(secret);
    }
  });

  it('enforces upload size/MIME guardrails and strict preset reaction validation + rate limiting', async () => {
    const created = await httpJson<CreatePlotResponse>(srv.baseUrl, '/api/plots', {
      body: { nickname: 'GuardrailTester' },
    });
    const { pairKey } = created.data;

    // Oversized image (> 1.5 MiB) rejected with 413
    const oversized = new Uint8Array(MAX_SURPRISE_PHOTO_BYTES + 1);
    const overRes = await fetch(`${srv.baseUrl}/api/plots/${pairKey}/surprises/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: oversized,
    });
    expect(overRes.status).toBe(413);
    const overJson = (await overRes.json()) as ApiErrorResponse;
    expect(overJson.error.code).toBe('PAYLOAD_TOO_LARGE');

    // Non-image MIME types rejected with 415
    for (const badMime of ['image/svg+xml', 'text/plain', 'application/pdf']) {
      const badRes = await fetch(`${srv.baseUrl}/api/plots/${pairKey}/surprises/photo`, {
        method: 'POST',
        headers: { 'Content-Type': badMime },
        body: new Uint8Array([1, 2, 3, 4]),
      });
      expect(badRes.status).toBe(415);
      const badJson = (await badRes.json()) as ApiErrorResponse;
      expect(badJson.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    }

    // Empty upload rejected with 400
    const emptyRes = await fetch(`${srv.baseUrl}/api/plots/${pairKey}/surprises/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/webp' },
      body: new Uint8Array(0),
    });
    expect(emptyRes.status).toBe(400);

    // Multipart valid image upload works too
    const form = new FormData();
    form.append('photo', new Blob([new Uint8Array([10, 20, 30, 40])], { type: 'image/webp' }), 'pic.webp');
    const multipartRes = await fetch(`${srv.baseUrl}/api/plots/${pairKey}/surprises/photo`, {
      method: 'POST',
      body: form,
    });
    expect(multipartRes.status).toBe(201);
    const multipartJson = (await multipartRes.json()) as UploadSurprisePhotoResponse;
    expect(multipartJson.contentType).toBe('image/webp');
    expect(multipartJson.bytes).toBe(4);

    // Reactions reject free-text extra fields and invalid kinds
    const sampleId = SEEDED_SAMPLE_HOUSES[1]!.publicId;
    const extraField = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/village/houses/${sampleId}/reactions`,
      { body: { kind: 'doorbell', comment: 'Nice house!' } },
    );
    expect(extraField.status).toBe(400);
    expect(extraField.data.error.code).toBe('BAD_REQUEST');

    const badKind = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/village/houses/${sampleId}/reactions`,
      { body: { kind: 'free_text' } },
    );
    expect(badKind.status).toBe(400);

    // Rate limiting kicks in after 10 requests per client on the same house
    const rateClient = 'rate-limit-test-ip';
    for (let i = 0; i < 10; i++) {
      const ok = await httpJson<PostHouseReactionResponse>(
        srv.baseUrl,
        `/api/village/houses/${sampleId}/reactions`,
        {
          body: { kind: i % 2 === 0 ? 'doorbell' : 'snow_sparkles' },
          headers: { 'CF-Connecting-IP': rateClient },
        },
      );
      expect(ok.status).toBe(200);
    }

    const blocked = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/village/houses/${sampleId}/reactions`,
      {
        body: { kind: 'doorbell' },
        headers: { 'CF-Connecting-IP': rateClient },
      },
    );
    expect(blocked.status).toBe(429);
    expect(blocked.data.error.code).toBe('RATE_LIMITED');
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);

    // Different IP is unaffected
    const otherIp = await httpJson<PostHouseReactionResponse>(
      srv.baseUrl,
      `/api/village/houses/${sampleId}/reactions`,
      {
        body: { kind: 'doorbell' },
        headers: { 'CF-Connecting-IP': 'other-visitor-ip' },
      },
    );
    expect(otherIp.status).toBe(200);
  });
});
