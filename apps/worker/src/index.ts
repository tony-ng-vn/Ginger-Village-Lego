import {
  isAllowedPhotoMimeType,
  planById,
  packStreet,
  streetCatalog,
  isValidReactionKind,
  MAX_SURPRISE_PHOTO_BYTES,
  readPairKey,
  sanitizeNickname,
  type AllowedPhotoMimeType,
  type CreatePlotResponse,
  type GetVillageHouseResponse,
  type ListVillageHousesResponse,
  type PostHouseReactionResponse,
  type UploadSurprisePhotoResponse,
} from '@gingerbread/domain';
import { generateId, generatePairKey, hashPairKey } from './crypto.js';
import {
  checkReactionRateLimit,
  ensureSchema,
  getPublicHouseById,
  incrementPublicHouseReaction,
  insertPairKeyLookup,
  listPublicHouses,
  lookupPlotByPairKeyHash,
} from './db.js';
import type { Env } from './env.js';
import {
  applyPrivacyHeaders,
  buildCorsHeaders,
  errorResponse,
  jsonResponse,
} from './errors.js';
import { PlotRoom } from './plotRoom.js';
import { hostedRoom, syncBrowser } from './hostedRoom.js';
import { deviceCookie, deviceHeader, deviceProof, privateRoom } from './builderKeys.js';

export { PlotRoom };

const MIME_TO_EXT: Record<AllowedPhotoMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function pageNumber(text: string) {
  const number = Number(text);
  return /^[0-9]+$/.test(text) && Number.isSafeInteger(number) ? number : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getClientKey(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0]!.trim();
  const clientId = request.headers.get('X-Client-Id');
  if (clientId) return clientId.trim();
  return 'local-client';
}

function resolveRequestedSlot(request: Request, url: URL): string | null {
  const headerSlot = request.headers.get('X-Builder-Slot');
  if (headerSlot && headerSlot.trim().length > 0) {
    return headerSlot.trim().toUpperCase();
  }
  const querySlot = url.searchParams.get('slot');
  if (querySlot && querySlot.trim().length > 0) {
    return querySlot.trim().toUpperCase();
  }
  return null;
}

async function authenticatePairKey(
  request: Request,
  env: Env,
  rawPairKey: string,
): Promise<{ readonly plotId: string; readonly publicId: string } | null> {
  const pairKey = readPairKey(rawPairKey);
  if (!pairKey) {
    return null;
  }

  // If caller also supplies an Authorization: Bearer <pairKey> header, require it to match.
  const authHeader = request.headers.get('Authorization');
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || match[1]!.trim() !== pairKey) {
      return null;
    }
  }

  const pairKeyHash = await hashPairKey(pairKey);
  return lookupPlotByPairKeyHash(env.VILLAGE_DB, pairKeyHash);
}

function getPlotRoomStub(env: Env, plotId: string, proof?: string | null) {
  const room = env.PLOT_ROOMS
    ? env.PLOT_ROOMS.get(env.PLOT_ROOMS.idFromName(plotId))
    : hostedRoom(env, plotId);
  return {
    fetch(url: string, init: RequestInit) {
      // The public request may include headers of its own during a socket upgrade.
      const headers = new Headers(init.headers);
      headers.delete('Cookie');
      headers.delete(deviceHeader);
      if (proof) headers.set(deviceHeader, proof);
      return room.fetch(url, { ...init, headers });
    },
  };
}

function privateRoomResponse(
  request: Request,
  env: Env,
  doResponse: Response,
): Response {
  const headers = buildCorsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  applyPrivacyHeaders(headers);
  return new Response(doResponse.body, {
    status: doResponse.status,
    headers,
  });
}

function normalizeMimeType(raw: string | null): string {
  if (!raw) return '';
  return raw.split(';')[0]!.trim().toLowerCase();
}

async function extractUploadedPhoto(
  request: Request,
): Promise<
  | { ok: true; bytes: Uint8Array; contentType: AllowedPhotoMimeType }
  | { ok: false; status: number; code: 'BAD_REQUEST' | 'PAYLOAD_TOO_LARGE' | 'UNSUPPORTED_MEDIA_TYPE'; message: string }
> {
  const rawContentType = request.headers.get('Content-Type');
  const mime = normalizeMimeType(rawContentType);

  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    // For multipart, allow small envelope overhead before inspecting the file itself
    const maxEnvelope = mime === 'multipart/form-data' ? MAX_SURPRISE_PHOTO_BYTES + 65_536 : MAX_SURPRISE_PHOTO_BYTES;
    if (Number.isFinite(declaredLength) && declaredLength > maxEnvelope) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: `Surprise photo exceeds maximum allowed size of ${MAX_SURPRISE_PHOTO_BYTES} bytes.`,
      };
    }
  }

  if (mime === 'multipart/form-data') {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Could not parse multipart form data.',
      };
    }
    const rawCandidate: unknown = formData.get('photo') ?? formData.get('file');
    if (
      !rawCandidate ||
      typeof rawCandidate !== 'object' ||
      typeof (rawCandidate as { arrayBuffer?: unknown }).arrayBuffer !== 'function' ||
      typeof (rawCandidate as { size?: unknown }).size !== 'number' ||
      typeof (rawCandidate as { type?: unknown }).type !== 'string'
    ) {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Expected a "photo" or "file" field in multipart upload.',
      };
    }
    const uploadedFile = rawCandidate as {
      type: string;
      size: number;
      arrayBuffer(): Promise<ArrayBuffer>;
    };
    const fileMime = normalizeMimeType(uploadedFile.type);
    if (!isAllowedPhotoMimeType(fileMime)) {
      return {
        ok: false,
        status: 415,
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Only image/jpeg, image/png, and image/webp Surprise photos are allowed.',
      };
    }
    if (uploadedFile.size === 0) {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Uploaded Surprise photo is empty.',
      };
    }
    if (uploadedFile.size > MAX_SURPRISE_PHOTO_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: `Surprise photo exceeds maximum allowed size of ${MAX_SURPRISE_PHOTO_BYTES} bytes.`,
      };
    }
    const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
    return { ok: true, bytes, contentType: fileMime };
  }

  if (!isAllowedPhotoMimeType(mime)) {
    return {
      ok: false,
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Only image/jpeg, image/png, and image/webp Surprise photos are allowed.',
    };
  }

  const buffer = await request.arrayBuffer();
  if (buffer.byteLength === 0) {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Uploaded Surprise photo body is empty.',
    };
  }
  if (buffer.byteLength > MAX_SURPRISE_PHOTO_BYTES) {
    return {
      ok: false,
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: `Surprise photo exceeds maximum allowed size of ${MAX_SURPRISE_PHOTO_BYTES} bytes.`,
    };
  }

  return {
    ok: true,
    bytes: new Uint8Array(buffer),
    contentType: mime,
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: buildCorsHeaders(request, env),
      });
    }

    try {
      // ----------------------------------------------------------------------
      // Health Check
      // ----------------------------------------------------------------------
      if (request.method === 'GET' && pathname === '/api/health') {
        return jsonResponse(request, env, { ok: true });
      }

      // ----------------------------------------------------------------------
      // Public Village Surface (ADR 0001: zero auth, zero Surprise leakage)
      // ----------------------------------------------------------------------

      // GET /api/village/houses
      if (request.method === 'GET' && pathname === '/api/village/houses') {
        const limit = pageNumber(url.searchParams.get('limit') ?? '20');
        const offset = pageNumber(url.searchParams.get('cursor') || '0');
        if (limit === null || limit < 1 || limit > 50) {
          return errorResponse(request, env, 400, 'BAD_REQUEST', 'limit must be an integer between 1 and 50.');
        }
        if (offset === null) {
          return errorResponse(request, env, 400, 'BAD_REQUEST', 'Invalid pagination cursor.');
        }

        const result = await listPublicHouses(env.VILLAGE_DB, { limit, offset });
        const payload: ListVillageHousesResponse = {
          houses: result.houses,
          nextCursor: result.nextCursor,
        };
        const catalog = url.searchParams.get('catalog');
        if (catalog && catalog === streetCatalog()) return jsonResponse(request, env, packStreet(payload));
        return jsonResponse(request, env, payload);
      }

      // POST /api/village/houses/:publicId/reactions
      const reactionMatch = pathname.match(/^\/api\/village\/houses\/([^/]+)\/reactions$/);
      if (request.method === 'POST' && reactionMatch) {
        const publicId = decodeURIComponent(reactionMatch[1]!);

        const body = await request.json().catch(() => null);
        if (!isRecord(body)) {
          return errorResponse(request, env, 400, 'BAD_REQUEST', 'Expected JSON body { kind }.');
        }

        // Reject any arbitrary or free-text keys strictly (ADR 0001).
        const keys = Object.keys(body);
        if (keys.length !== 1 || keys[0] !== 'kind' || !isValidReactionKind(body.kind)) {
          return errorResponse(
            request,
            env,
            400,
            'BAD_REQUEST',
            'Reactions only accept { kind: "doorbell" | "snow_sparkles" } with no extra fields.',
          );
        }

        // Verify target house is published or seeded BEFORE spending rate-limit budget.
        const house = await getPublicHouseById(env.VILLAGE_DB, publicId);
        if (!house) {
          return errorResponse(request, env, 404, 'NOT_FOUND', 'House not found in the Village.');
        }

        const maxReq = env.REACTION_RATE_LIMIT_MAX
          ? Math.max(1, Number.parseInt(env.REACTION_RATE_LIMIT_MAX, 10) || 10)
          : 10;
        const windowMs = env.REACTION_RATE_LIMIT_WINDOW_MS
          ? Math.max(1_000, Number.parseInt(env.REACTION_RATE_LIMIT_WINDOW_MS, 10) || 60_000)
          : 60_000;
        const rateLimit = checkReactionRateLimit(
          `${getClientKey(request)}:${publicId}`,
          Date.now(),
          maxReq,
          windowMs,
        );
        if (!rateLimit.allowed) {
          return errorResponse(
            request,
            env,
            429,
            'RATE_LIMITED',
            'Too many reactions right now. Please pause a moment and try again.',
            { extraHeaders: { 'Retry-After': String(rateLimit.retryAfterSec) } },
          );
        }

        const updatedCounts = await incrementPublicHouseReaction(
          env.VILLAGE_DB,
          publicId,
          body.kind,
          new Date().toISOString(),
        );
        if (!updatedCounts) {
          return errorResponse(request, env, 404, 'NOT_FOUND', 'House not found in the Village.');
        }

        const payload: PostHouseReactionResponse = {
          publicId,
          kind: body.kind,
          reactionCounts: updatedCounts,
        };
        return jsonResponse(request, env, payload);
      }

      // GET /api/village/houses/:publicId
      const publicHouseMatch = pathname.match(/^\/api\/village\/houses\/([^/]+)$/);
      if (request.method === 'GET' && publicHouseMatch) {
        const publicId = decodeURIComponent(publicHouseMatch[1]!);
        const house = await getPublicHouseById(env.VILLAGE_DB, publicId);
        if (!house) {
          return errorResponse(request, env, 404, 'NOT_FOUND', 'House not found in the Village.');
        }
        const payload: GetVillageHouseResponse = { house };
        return jsonResponse(request, env, payload);
      }

      // ----------------------------------------------------------------------
      // Private Pair Surface (ADR 0002: 192-bit Pair Link capability)
      // ----------------------------------------------------------------------

      // POST /api/plots — create a fresh private Plot and claim Slot A
      if (request.method === 'POST' && pathname === '/api/plots') {
        const body = await request.json().catch(() => null);
        if (!isRecord(body) || typeof body.nickname !== 'string') {
          return errorResponse(request, env, 400, 'INVALID_NICKNAME', 'A nickname is required.', {
            isPrivate: true,
          });
        }

        const nickCheck = sanitizeNickname(body.nickname);
        if (!nickCheck.ok) {
          return errorResponse(request, env, 400, nickCheck.error.code, nickCheck.error.message, {
            isPrivate: true,
          });
        }

        if (body.title !== undefined && typeof body.title !== 'string') {
          return errorResponse(request, env, 400, 'INVALID_TITLE', 'title must be a string.', {
            isPrivate: true,
          });
        }

        const now = new Date().toISOString();
        const plan = body.picturePlan;
        if (plan !== undefined && (typeof plan !== 'string' || !planById(plan))) {
          return errorResponse(request, env, 400, 'INVALID_BOOK', 'Choose a house in the album.', { isPrivate: true });
        }
        const key = body.personal === true || plan !== undefined ? generatePairKey() : null;
        const plotId = (key ? 'paired_' : '') + generateId();
        const publicId = generateId();
        const pairKey = generatePairKey();
        const pairKeyHash = await hashPairKey(pairKey);

        await ensureSchema(env.VILLAGE_DB);

        const stub = getPlotRoomStub(env, plotId, key && await hashPairKey('seat/' + key));
        const initRes = await stub.fetch('https://plot-room.internal/internal/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plotId,
            publicId,
            pairKeyHash,
            creatorNickname: nickCheck.value,
            picturePlan: plan,
            ...(typeof body.title === 'string' && body.title.trim().length > 0
              ? { title: body.title.trim() }
              : {}),
            now,
          }),
        });

        if (!initRes.ok) {
          return privateRoomResponse(request, env, initRes);
        }

        await insertPairKeyLookup(env.VILLAGE_DB, {
          pairKeyHash,
          plotId,
          publicId,
          createdAt: now,
        });

        const initData = (await initRes.json()) as { plot: CreatePlotResponse['plot'] };
        const payload: CreatePlotResponse = {
          pairKey,
          ...(key && { personal: true }),
          pairLinkPath: `/plot/${pairKey}`,
          slot: 'A',
          plot: initData.plot,
        };
        return jsonResponse(request, env, payload, {
          status: 201, isPrivate: true,
          extraHeaders: key ? { 'Set-Cookie': deviceCookie(request, pairKey, key) } : undefined,
        });
      }

      // Missing pairKey guard for /api/plots/ without key
      if (pathname === '/api/plots/' || pathname === '/api/plots') {
        return errorResponse(request, env, 401, 'UNAUTHORIZED', 'A valid Pair Link key is required.', {
          isPrivate: true,
        });
      }

      // All remaining private Plot routes start with /api/plots/:pairKey
      const plotRouteMatch = pathname.match(/^\/api\/plots\/([^/]+)(\/.*)?$/);
      if (plotRouteMatch) {
        const rawPairKey = plotRouteMatch[1]!;
        const subPath = plotRouteMatch[2] ?? '';

        const auth = await authenticatePairKey(request, env, rawPairKey);
        if (!auth) {
          return errorResponse(
            request,
            env,
            401,
            'UNAUTHORIZED',
            'Invalid or missing Pair Link key.',
            { isPrivate: true },
          );
        }

        const personal = privateRoom(auth.plotId);
        if (personal && request.headers.get('Sec-Fetch-Site') === 'cross-site' &&
            (request.method !== 'GET' || subPath === '/ws')) {
          return errorResponse(request, env, 403, 'UNAUTHORIZED', 'Open your house first.', { isPrivate: true });
        }
        const proof = personal ? await deviceProof(request) : null;
        if (!env.PLOT_ROOMS && request.method === 'POST' && subPath === '/sync') {
          return await syncBrowser(request, env, auth.plotId, proof);
        }

        const stub = getPlotRoomStub(env, auth.plotId, proof);
        const roomKey = readPairKey(rawPairKey)!;
        if (personal && request.method === 'POST' &&
            (subPath === '/key' || subPath === '/restore' || subPath === '/leave')) {
          const fresh = subPath === '/restore' ? generatePairKey() : null;
          const service = fresh ? getPlotRoomStub(env, auth.plotId, await hashPairKey('seat/' + fresh)) : stub;
          const result = await service.fetch('https://plot-room.internal/internal' + subPath, {
            method: 'POST', body: await request.text(),
          });
          const reply = privateRoomResponse(request, env, result);
          if (reply.ok && (fresh || subPath === '/leave')) {
            reply.headers.set('Set-Cookie', deviceCookie(request, roomKey, fresh ?? ''));
          }
          return reply;
        }

        // GET /api/plots/:pairKey
        if (request.method === 'GET' && (subPath === '' || subPath === '/')) {
          const slot = resolveRequestedSlot(request, url);
          const targetUrl = new URL('https://plot-room.internal/internal/state');
          if (slot) targetUrl.searchParams.set('slot', slot);
          const doRes = await stub.fetch(targetUrl.toString(), { method: 'GET' });
          const reply = privateRoomResponse(request, env, doRes);
          // Establish the device before the claim so a lost reply cannot strand a builder.
          if (personal && !slot && !proof && reply.ok) {
            reply.headers.set('Set-Cookie', deviceCookie(request, roomKey, generatePairKey()));
          }
          return reply;
        }

        // POST /api/plots/:pairKey/claim
        if (request.method === 'POST' && subPath === '/claim') {
          const bodyText = await request.text();
          const doRes = await stub.fetch('https://plot-room.internal/internal/claim', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyText,
          });
          return privateRoomResponse(request, env, doRes);
        }

        // POST /api/plots/:pairKey/commands
        if (request.method === 'POST' && subPath === '/commands') {
          const body = await request.json().catch(() => null);
          if (!isRecord(body)) {
            return errorResponse(request, env, 400, 'BAD_REQUEST', 'Expected JSON body.', {
              isPrivate: true,
            });
          }
          const headerSlot = resolveRequestedSlot(request, url);
          const slot = body.slot ?? headerSlot;
          const doRes = await stub.fetch('https://plot-room.internal/internal/commands', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slot, command: body.command, after: body.after, revision: body.revision, seenSeq: body.seenSeq }),
          });
          return privateRoomResponse(request, env, doRes);
        }

        // POST /api/plots/:pairKey/publish
        if (request.method === 'POST' && subPath === '/publish') {
          const body = await request.json().catch(() => null);
          if (!isRecord(body)) {
            return errorResponse(request, env, 400, 'BAD_REQUEST', 'Expected JSON body.', {
              isPrivate: true,
            });
          }
          const headerSlot = resolveRequestedSlot(request, url);
          const slot = body.slot ?? headerSlot;
          const doRes = await stub.fetch('https://plot-room.internal/internal/publish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              slot,
              isPublished: body.isPublished,
              ...(body.title !== undefined ? { title: body.title } : {}),
            }),
          });
          return privateRoomResponse(request, env, doRes);
        }

        // POST /api/plots/:pairKey/ack-replay
        if (request.method === 'POST' && subPath === '/ack-replay') {
          const body = await request.json().catch(() => null);
          if (!isRecord(body)) {
            return errorResponse(request, env, 400, 'BAD_REQUEST', 'Expected JSON body.', {
              isPrivate: true,
            });
          }
          const headerSlot = resolveRequestedSlot(request, url);
          const slot = body.slot ?? headerSlot;
          const doRes = await stub.fetch('https://plot-room.internal/internal/ack-replay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              slot,
              lastSeenSeq: body.lastSeenSeq ?? body.upToSeq,
            }),
          });
          return privateRoomResponse(request, env, doRes);
        }

        // POST /api/plots/:pairKey/surprises/photo
        if (request.method === 'POST' && subPath === '/surprises/photo') {
          if (personal) {
            const allowed = await stub.fetch('https://plot-room.internal/internal/upload', { method: 'GET' });
            if (!allowed.ok) return privateRoomResponse(request, env, allowed);
          }
          const extracted = await extractUploadedPhoto(request);
          if (!extracted.ok) {
            return errorResponse(request, env, extracted.status, extracted.code, extracted.message, {
              isPrivate: true,
            });
          }

          const ext = MIME_TO_EXT[extracted.contentType];
          const photoId = generateId().replace(/-/g, '');
          const photoObjectKey = `${auth.plotId}/${photoId}.${ext}`;

          await env.SURPRISE_PHOTOS.put(photoObjectKey, extracted.bytes, {
            httpMetadata: {
              contentType: extracted.contentType,
            },
          });

          const payload: UploadSurprisePhotoResponse = {
            photoObjectKey,
            contentType: extracted.contentType,
            bytes: extracted.bytes.byteLength,
          };
          return jsonResponse(request, env, payload, { status: 201, isPrivate: true });
        }

        // GET /api/plots/:pairKey/surprises/:surpriseId/photo
        const surprisePhotoMatch = subPath.match(/^\/surprises\/([^/]+)\/photo$/);
        if (request.method === 'GET' && surprisePhotoMatch) {
          const slot = resolveRequestedSlot(request, url);
          if (slot !== 'A' && slot !== 'B') {
            return errorResponse(
              request,
              env,
              403,
              'UNAUTHORIZED',
              'A valid Builder slot ("A" or "B") via X-Builder-Slot or ?slot= is required.',
              { isPrivate: true },
            );
          }

          const surpriseId = decodeURIComponent(surprisePhotoMatch[1]!);
          const authUrl = new URL(
            `https://plot-room.internal/internal/surprises/${encodeURIComponent(surpriseId)}/photo-auth`,
          );
          authUrl.searchParams.set('slot', slot);
          const authRes = await stub.fetch(authUrl.toString(), { method: 'GET' });
          if (!authRes.ok) {
            return privateRoomResponse(request, env, authRes);
          }

          const authData = (await authRes.json()) as {
            allowed: boolean;
            photoObjectKey: string;
          };

          // Double-check Plot ownership prefix at Worker boundary before touching R2.
          if (!authData.allowed || !authData.photoObjectKey.startsWith(`${auth.plotId}/`)) {
            return errorResponse(
              request,
              env,
              403,
              'SURPRISE_FORBIDDEN',
              'Access to this Surprise photo is forbidden.',
              { isPrivate: true },
            );
          }

          const r2Object = await env.SURPRISE_PHOTOS.get(authData.photoObjectKey);
          if (!r2Object) {
            return errorResponse(request, env, 404, 'NOT_FOUND', 'Surprise photo not found.', {
              isPrivate: true,
            });
          }

          const headers = buildCorsHeaders(request, env);
          applyPrivacyHeaders(headers, true);
          headers.set('X-Content-Type-Options', 'nosniff');
          headers.set(
            'Content-Type',
            r2Object.httpMetadata?.contentType ?? 'application/octet-stream',
          );
          if (typeof r2Object.size === 'number') {
            headers.set('Content-Length', String(r2Object.size));
          }

          return new Response(r2Object.body, {
            status: 200,
            headers,
          });
        }

        // GET /api/plots/:pairKey/ws
        if (env.PLOT_ROOMS && request.method === 'GET' && subPath === '/ws') {
          const upgrade = request.headers.get('Upgrade');
          if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
            return errorResponse(
              request,
              env,
              426,
              'BAD_REQUEST',
              'WebSocket upgrade required.',
              { isPrivate: true },
            );
          }

          const slot = resolveRequestedSlot(request, url);
          const wsUrl = new URL('https://plot-room.internal/internal/ws');
          if (slot) wsUrl.searchParams.set('slot', slot);

          return stub.fetch(wsUrl.toString(), {
            method: 'GET',
            headers: request.headers,
          });
        }

        return errorResponse(request, env, 404, 'NOT_FOUND', 'Unknown Plot endpoint.', {
          isPrivate: true,
        });
      }

      return errorResponse(request, env, 404, 'NOT_FOUND', 'Route not found.');
    } catch {
      return errorResponse(request, env, 500, 'INTERNAL_ERROR', 'Internal server error.');
    }
  },
} satisfies ExportedHandler<Env>;
