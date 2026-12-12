import {
  isValidEmoteKind, projectPlotForBuilder,
  type BuilderCursorState, type BuilderSlot, type PlotState, type WsServerMessage,
} from '@gingerbread/domain';
import type { Env } from './env.js';
import { errorResponse, jsonResponse } from './errors.js';
import { readCursor, isValidGridCoord, PlotRoom } from './plotRoom.js';

const stateKey = (id: string) => 'rooms/' + id + '/state';

// Keep room data outside both the public database and the photo URL namespace.
export function hostedRoom(env: Env, id: string) {
  const bucket = env.SURPRISE_PHOTOS;
  const key = stateKey(id);
  return {
    async fetch(url: string, init: RequestInit) {
      // On a collision, re-run the command against the winning state. This also
      // rechecks slot ownership and page order before any side effects.
      for (let attempt = 0; attempt < 5; attempt++) {
        let version: string | undefined;
        let conflict = false;
        const room = new PlotRoom({
          getWebSockets: () => [],
          acceptWebSocket: () => { throw new Error('Use HTTP room sync'); },
          storage: {
            async get() {
              const object = await bucket.get(key);
              version = object?.etag;
              return object?.json<PlotState>();
            },
            async put(_, state) {
              const saved = await bucket.put(key, JSON.stringify(state), {
                onlyIf: version ? { etagMatches: version } : { etagDoesNotMatch: '*' },
                customMetadata: { paired: state.builders.B ? 'yes' : 'no' },
              });
              if (!saved) {
                conflict = true;
                throw new Error('Room changed');
              }
            },
          },
        }, env);
        const response = await room.fetch(new Request(url, init));
        if (!conflict) return response;
      }
      return Response.json({ error: { code: 'RATE_LIMITED', message: 'Please try that move again.' } }, { status: 429 });
    },
  };
}

type Gesture = Extract<WsServerMessage, { type: 'emote' | 'spot_ping' }>;
interface Hand {
  cursor: BuilderCursorState | null;
  gesture: Gesture | null;
}

function readHand(slot: BuilderSlot, value: unknown): Hand {
  const hand: Hand = { cursor: null, gesture: null };
  if (!value || typeof value !== 'object') return hand;
  const { cursor, gesture } = value as Hand;
  const now = new Date().toISOString();
  if (cursor && isValidGridCoord(cursor.grid)) {
    hand.cursor = readCursor(slot, cursor);
  }
  if (gesture?.type === 'emote' && isValidEmoteKind(gesture.emote) && typeof gesture.emoteId === 'string') {
    hand.gesture = {
      type: 'emote', actorSlot: slot, emote: gesture.emote, createdAt: now,
      emoteId: gesture.emoteId.slice(0, 64),
    };
  } else if (gesture?.type === 'spot_ping' && isValidGridCoord(gesture.grid) && typeof gesture.pingId === 'string') {
    const { x, y, z } = gesture.grid;
    hand.gesture = {
      type: 'spot_ping', actorSlot: slot, grid: { x, y, z }, createdAt: now,
      pingId: gesture.pingId.slice(0, 64),
      targetId: typeof gesture.targetId === 'string' ? gesture.targetId.slice(0, 128) : null,
      label: typeof gesture.label === 'string' ? gesture.label.slice(0, 48) : undefined,
    };
  }
  return hand;
}

export async function syncBrowser(request: Request, env: Env, id: string) {
  const body = await request.json<{ slot: BuilderSlot; after: number; version?: string; heartbeat?: boolean; hand?: unknown }>()
    .catch(() => null);
  const slot = body?.slot;
  const privacy = { isPrivate: true };
  if (!body || (slot !== 'A' && slot !== 'B') || !Number.isSafeInteger(body.after) || body.after < 0) {
    return errorResponse(request, env, 400, 'BAD_REQUEST', 'Invalid room update.', privacy);
  }
  const bucket = env.SURPRISE_PHOTOS;
  const other = slot === 'A' ? 'B' : 'A';
  const version = typeof body.version === 'string' && /^[a-f0-9]{32}$/.test(body.version) ? body.version : null;
  const receivedAt = Date.now();
  const [room, peer] = await Promise.all([
    bucket.get(stateKey(id), version ? { onlyIf: { etagDoesNotMatch: version } } : {}),
    env.VILLAGE_DB.prepare(
      'SELECT hand_json FROM private_hands WHERE plot_id = ? AND slot = ? AND updated_ms > ?',
    ).bind(id, other, Date.now() - 18000).first<{ hand_json: string }>(),
  ]);
  if (!room || (slot === 'B' && room.customMetadata?.paired !== 'yes')) {
    return errorResponse(request, env, 403, 'UNAUTHORIZED', 'Join the house first.', privacy);
  }

  const messages: WsServerMessage[] = [];
  if (body.heartbeat) {
    const hand = readHand(slot, body.hand);
    // Replace a single private row per hand. Moving never rewrites the house or its replay.
    await env.VILLAGE_DB.prepare(
      `INSERT INTO private_hands (plot_id, slot, hand_json, updated_ms) VALUES (?, ?, ?, ?)
       ON CONFLICT(plot_id, slot) DO UPDATE SET hand_json = excluded.hand_json, updated_ms = excluded.updated_ms
       WHERE excluded.updated_ms >= private_hands.updated_ms`,
    ).bind(id, slot, JSON.stringify(hand), receivedAt).run();
  }
  const partner: Hand | null = peer ? JSON.parse(peer.hand_json) : null;
  const onlineSlots: BuilderSlot[] = partner ? ['A', 'B'] : [slot];
  messages.push({
    type: 'presence_update', onlineSlots,
    cursors: partner?.cursor ? { [other]: partner.cursor } : {},
  });
  if (partner?.gesture && Date.now() - Date.parse(partner.gesture.createdAt) < 4500) {
    messages.push(partner.gesture);
  }
  if ('body' in room) {
    const state = await room.json<PlotState>();
    const plot = projectPlotForBuilder(state, slot);
    const events = state.events.filter(event => event.seq > body.after);
    messages.push(events.length
      ? { type: 'event_applied', plot, events }
      : { type: 'snapshot', plot, onlineSlots });
  }
  return jsonResponse(request, env, { version: room.etag, messages }, privacy);
}
