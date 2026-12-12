import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  getStageTargets,
  type ApiErrorResponse,
  type ClaimPlotSlotResponse,
  type CreatePlotResponse,
  type ExecutePlotCommandResponse,
  type GetPlotResponse,
  type StageNumber,
  type UploadSurprisePhotoResponse,
} from '@gingerbread/domain';
import { httpJson, startTestWorker, type StartedTestWorker } from './harness.js';

describe('Capability Access Control, Two-Slot Cap & Sealed Surprise Anti-Spoiler', () => {
  let srv: StartedTestWorker;

  beforeAll(async () => {
    srv = await startTestWorker();
  });

  afterAll(async () => {
    await srv.stop();
  });

  it('rejects missing/invalid pairKey, enforces two-slot cap (409), and blocks cross-Plot photo access', async () => {
    // Missing or invalid pairKey -> 401
    const missingKey = await httpJson<ApiErrorResponse>(srv.baseUrl, '/api/plots/');
    expect(missingKey.status).toBe(401);

    const bogusKey = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      '/api/plots/not-a-valid-pair-key-1234567890',
    );
    expect(bogusKey.status).toBe(401);
    expect(bogusKey.data.error.code).toBe('UNAUTHORIZED');

    // Create Plot 1 and Plot 2
    const plot1Res = await httpJson<CreatePlotResponse>(srv.baseUrl, '/api/plots', {
      body: { nickname: 'Alice' },
    });
    expect(plot1Res.status).toBe(201);
    const pairKey1 = plot1Res.data.pairKey;

    const plot2Res = await httpJson<CreatePlotResponse>(srv.baseUrl, '/api/plots', {
      body: { nickname: 'Zoe' },
    });
    expect(plot2Res.status).toBe(201);
    const pairKey2 = plot2Res.data.pairKey;

    // New-device GET without ?slot returns builders for picker and null plot
    const pickerView = await httpJson<GetPlotResponse>(srv.baseUrl, `/api/plots/${pairKey1}`);
    expect(pickerView.status).toBe(200);
    expect(pickerView.data.builders.A?.nickname).toBe('Alice');
    expect(pickerView.data.builders.B).toBeNull();
    expect(pickerView.data.plot).toBeNull();

    // Older clients also send the key in a header. The two must still agree.
    const legacyView = (key: string) => httpJson<GetPlotResponse>(srv.baseUrl, `/api/plots/${pairKey1}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    expect((await legacyView(pairKey1)).data).toEqual(pickerView.data);
    const mismatch = await legacyView(pairKey2);
    expect(mismatch.status).toBe(401);
    expect(mismatch.headers.get('Cache-Control')).toBe('no-store');

    // Claim Slot B succeeds
    const claimB = await httpJson<ClaimPlotSlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey1}/claim`,
      { body: { nickname: 'Bob' } },
    );
    expect(claimB.status).toBe(200);
    expect(claimB.data.slot).toBe('B');
    expect(claimB.data.plot.title).toBe("Alice & Bob's House");

    // 3rd slot claim strictly rejected with 409
    const claimThird = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey1}/claim`,
      { body: { nickname: 'Charlie' } },
    );
    expect(claimThird.status).toBe(409);
    expect(claimThird.data.error.code).toBe('ALL_SLOTS_CLAIMED');

    // Upload photo on Plot 1
    const secretBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
    const upload1 = await fetch(`${srv.baseUrl}/api/plots/${pairKey1}/surprises/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: secretBytes,
    });
    expect(upload1.status).toBe(201);
    const uploaded1 = (await upload1.json()) as UploadSurprisePhotoResponse;

    // Place Surprise on Plot 1 using photoObjectKey1
    const place1 = await httpJson<ExecutePlotCommandResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey1}/commands`,
      {
        body: {
          slot: 'A',
          command: {
            type: 'place_surprise',
            surpriseId: 'plot1-surp',
            actorSlot: 'A',
            vessel: 'photo_frame',
            anchorId: 'anchor_interior_mantel',
            note: 'Plot 1 keepsake',
            photoObjectKey: uploaded1.photoObjectKey,
            sealedUntilLightsOn: false,
          },
        },
      },
    );
    expect(place1.status).toBe(200);

    // Cross-Plot attack 1: Plot 2 tries to attach Plot 1's photoObjectKey -> 403
    const crossAttach = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey2}/commands`,
      {
        body: {
          slot: 'A',
          command: {
            type: 'place_surprise',
            surpriseId: 'plot2-steal',
            actorSlot: 'A',
            vessel: 'photo_frame',
            anchorId: 'anchor_interior_mantel',
            note: 'Trying to steal photo',
            photoObjectKey: uploaded1.photoObjectKey,
          },
        },
      },
    );
    expect(crossAttach.status).toBe(403);
    expect(crossAttach.data.error.code).toBe('SURPRISE_FORBIDDEN');

    // Cross-Plot attack 2: Plot 2 tries to fetch Plot 1's Surprise photo -> 404
    const crossRead = await fetch(
      `${srv.baseUrl}/api/plots/${pairKey2}/surprises/plot1-surp/photo?slot=A`,
    );
    expect(crossRead.status).toBe(404);
  });

  it('enforces sealed Surprise anti-spoiler before Stage 4 and unlocks note + R2 photo after Stage 4 finale', async () => {
    const created = await httpJson<CreatePlotResponse>(srv.baseUrl, '/api/plots', {
      body: { nickname: 'Hana' },
    });
    const { pairKey } = created.data;

    await httpJson<ClaimPlotSlotResponse>(srv.baseUrl, `/api/plots/${pairKey}/claim`, {
      body: { nickname: 'Owen' },
    });

    // Slot A uploads compressed photo to private R2
    const photoPayload = new Uint8Array([0x52, 0x49, 0x46, 0x46, 11, 22, 33, 44, 55, 66, 77, 88]);
    const uploadRes = await fetch(`${srv.baseUrl}/api/plots/${pairKey}/surprises/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/webp' },
      body: photoPayload,
    });
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as UploadSurprisePhotoResponse;

    // Slot A hides a Surprise sealed until Lights On
    const placed = await httpJson<ExecutePlotCommandResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'A',
          command: {
            type: 'place_surprise',
            surpriseId: 'sealed-finale-gift',
            actorSlot: 'A',
            vessel: 'keepsake_box',
            anchorId: 'anchor_interior_corner_fl',
            note: 'Merry Christmas from Tokyo to London!',
            photoObjectKey: uploaded.photoObjectKey,
            sealedUntilLightsOn: true,
          },
        },
      },
    );
    expect(placed.status).toBe(200);

    // Author (Slot A) CAN see note + fetch photo immediately
    const authorView = await httpJson<GetPlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}?slot=A`,
    );
    const authorSurp = authorView.data.plot!.surprises.find(
      (s) => s.surpriseId === 'sealed-finale-gift',
    )!;
    expect(authorSurp.note).toBe('Merry Christmas from Tokyo to London!');
    expect(authorSurp.photoObjectKey).toBe(uploaded.photoObjectKey);

    const authorPhotoRes = await fetch(
      `${srv.baseUrl}/api/plots/${pairKey}/surprises/sealed-finale-gift/photo`,
      { headers: { 'X-Builder-Slot': 'A' } },
    );
    expect(authorPhotoRes.status).toBe(200);
    expect(authorPhotoRes.headers.get('Cache-Control')).toBe('private, no-store');
    expect(authorPhotoRes.headers.get('Content-Type')).toBe('image/webp');
    expect(new Uint8Array(await authorPhotoRes.arrayBuffer())).toEqual(photoPayload);

    // Partner (Slot B) BEFORE Stage 4 completion: note & photoObjectKey are null, unwrap & photo GET blocked!
    const partnerBefore = await httpJson<GetPlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}?slot=B`,
    );
    const partnerSurpBefore = partnerBefore.data.plot!.surprises.find(
      (s) => s.surpriseId === 'sealed-finale-gift',
    )!;
    expect(partnerSurpBefore.isSealed).toBe(true);
    expect(partnerSurpBefore.canUnwrap).toBe(false);
    expect(partnerSurpBefore.note).toBeNull();
    expect(partnerSurpBefore.photoObjectKey).toBeNull();
    expect(partnerBefore.rawText).not.toContain('Merry Christmas from Tokyo to London!');

    const earlyUnwrap = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'B',
          command: {
            type: 'unwrap_surprise',
            surpriseId: 'sealed-finale-gift',
            actorSlot: 'B',
          },
        },
      },
    );
    expect(earlyUnwrap.status).toBe(403);
    expect(earlyUnwrap.data.error.code).toBe('SURPRISE_SEALED');

    const earlyPhoto = await fetch(
      `${srv.baseUrl}/api/plots/${pairKey}/surprises/sealed-finale-gift/photo?slot=B`,
    );
    expect(earlyPhoto.status).toBe(403);
    const earlyPhotoErr = (await earlyPhoto.json()) as ApiErrorResponse;
    expect(earlyPhotoErr.error.code).toBe('SURPRISE_SEALED');

    // Verify Balanced Split Kit gate: Kit A cannot place Kit B target (403)
    const stage1Targets = getStageTargets(1);
    const firstKitB = stage1Targets.find((t) => t.kit === 'B')!;
    const wrongKit = await httpJson<ApiErrorResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'A',
          command: {
            type: 'place_brick',
            brickId: 'wrong_kit_try',
            actorSlot: 'A',
            brickKind: firstKitB.brickKind,
            targetId: firstKitB.targetId,
            grid: firstKitB.grid,
            rotation: firstKitB.requiredRotation,
          },
        },
      },
    );
    expect(wrongKit.status).toBe(403);
    expect(wrongKit.data.error.code).toBe('TARGET_WRONG_KIT');

    // Complete all 4 guided Stages cooperatively (Kit A + Kit B)
    for (const stage of [1, 2, 3, 4] as StageNumber[]) {
      const targets = getStageTargets(stage);
      for (const target of targets) {
        const res = await httpJson<ExecutePlotCommandResponse>(
          srv.baseUrl,
          `/api/plots/${pairKey}/commands`,
          {
            body: {
              slot: target.kit,
              command: {
                type: 'place_brick',
                brickId: `b_${target.targetId}`,
                actorSlot: target.kit,
                brickKind: target.brickKind,
                targetId: target.targetId,
                grid: target.grid,
                rotation: target.requiredRotation,
              },
            },
          },
        );
        expect(res.status).toBe(200);
      }
    }

    // After Stage 4 completes: lightsOnFinaleTriggered === true, Surprise unseals automatically
    const partnerAfterFinale = await httpJson<GetPlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}?slot=B`,
    );
    expect(partnerAfterFinale.data.plot!.mode).toBe('free_remix');
    expect(partnerAfterFinale.data.plot!.lightsOnFinaleTriggered).toBe(true);
    const partnerSurpUnsealed = partnerAfterFinale.data.plot!.surprises.find(
      (s) => s.surpriseId === 'sealed-finale-gift',
    )!;
    expect(partnerSurpUnsealed.isSealed).toBe(false);
    expect(partnerSurpUnsealed.canUnwrap).toBe(true);

    // Slot B unwraps -> succeeds, note revealed, R2 photo fetch now succeeds with exact bytes!
    const unwrapRes = await httpJson<ExecutePlotCommandResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'B',
          command: {
            type: 'unwrap_surprise',
            surpriseId: 'sealed-finale-gift',
            actorSlot: 'B',
          },
        },
      },
    );
    expect(unwrapRes.status).toBe(200);
    const revealed = unwrapRes.data.plot.surprises.find(
      (s) => s.surpriseId === 'sealed-finale-gift',
    )!;
    expect(revealed.note).toBe('Merry Christmas from Tokyo to London!');
    expect(revealed.photoObjectKey).toBe(uploaded.photoObjectKey);

    const partnerPhotoAfter = await fetch(
      `${srv.baseUrl}/api/plots/${pairKey}/surprises/sealed-finale-gift/photo?slot=B`,
    );
    expect(partnerPhotoAfter.status).toBe(200);
    expect(partnerPhotoAfter.headers.get('Cache-Control')).toBe('private, no-store');
    expect(new Uint8Array(await partnerPhotoAfter.arrayBuffer())).toEqual(photoPayload);
  });
});
