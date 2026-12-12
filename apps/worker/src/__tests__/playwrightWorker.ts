// Only the local Playwright server uses this entry point.
import { acknowledgeReplay, type PlotState } from '@gingerbread/domain';
import { generateId, generatePairKey, hashPairKey } from '../crypto.js';
import { insertPairKeyLookup } from '../db.js';
import type { Env } from '../env.js';
import app, { PlotRoom as GameRoom } from '../index.js';
import { encodeRoom, roomFormat } from '../roomStorage.js';
import { completeHouse } from './completeHouse.js';

const seed = 'https://local.test/seed';

export class PlotRoom extends GameRoom {
  constructor(private object: DurableObjectState, env: Env) {
    super(object, env);
  }

  override async fetch(request: Request) {
    if (request.url !== seed) return super.fetch(request);
    await this.object.storage.put('plot_state', await request.json<PlotState>());
    return new Response(null, { status: 204 });
  }
}

export default {
  async fetch(request: Request, env: Env) {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/api/e2e/finished') {
      return app.fetch(request, env);
    }
    // Only create a new private house. The test cannot choose an existing room or supply a save.
    const pairKey = generatePairKey();
    const pairKeyHash = await hashPairKey(pairKey);
    const plotId = generateId();
    const publicId = generateId();
    const now = new Date().toISOString();
    let state = completeHouse({ plotId, publicId, pairKeyHash, creatorNickname: 'Ivy', now });
    for (const slot of ['A', 'B'] as const) state = acknowledgeReplay(state, slot, state.latestSeq, now);
    state = { ...state, revision: 1 };
    if (env.PLOT_ROOMS) {
      const stub = env.PLOT_ROOMS.get(env.PLOT_ROOMS.idFromName(plotId));
      const saved = await stub.fetch(seed, { method: 'POST', body: JSON.stringify(state) });
      if (!saved.ok) return saved;
    } else {
      await env.SURPRISE_PHOTOS.put('rooms/' + plotId + '/state', await encodeRoom(state), {
        customMetadata: { paired: 'yes', format: roomFormat },
      });
    }
    await insertPairKeyLookup(env.VILLAGE_DB, { pairKeyHash, plotId, publicId, createdAt: now });
    return Response.json({ pairKey }, { status: 201 });
  },
};
