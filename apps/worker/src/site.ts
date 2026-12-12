import api from './index.js';
import type { Env } from './env.js';
import { serveGame, type GameAssets } from './serveGame.js';

declare const GAME_ASSETS: GameAssets;

export default {
  async fetch(request: Request, env: Env) {
    return serveGame(request, GAME_ASSETS) ?? api.fetch(request, env);
  },
} satisfies ExportedHandler<Env>;
