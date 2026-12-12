export interface Env {
  PLOT_ROOMS?: DurableObjectNamespace;
  VILLAGE_DB: D1Database;
  SURPRISE_PHOTOS: R2Bucket;
  ALLOWED_ORIGINS?: string;
  REACTION_RATE_LIMIT_MAX?: string;
  REACTION_RATE_LIMIT_WINDOW_MS?: string;
}
