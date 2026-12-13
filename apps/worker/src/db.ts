import {
  getSeededSampleHouse,
  SEEDED_SAMPLE_HOUSES,
  type PlacedBrick,
  type PlotMode,
  type PlotState,
  type PublicHouse,
  type ReactionCounts,
  type ReactionKind,
  type StageNumber,
} from '@gingerbread/domain';
import { constantTimeEqual } from './crypto.js';

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS private_hands (
    plot_id TEXT NOT NULL,
    slot TEXT NOT NULL,
    hand_json TEXT NOT NULL,
    updated_ms INTEGER NOT NULL,
    PRIMARY KEY (plot_id, slot)
  )`,
  `CREATE TABLE IF NOT EXISTS public_houses (
    public_id TEXT PRIMARY KEY,
    plot_id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    slot_a_nickname TEXT,
    slot_b_nickname TEXT,
    is_published INTEGER NOT NULL DEFAULT 0,
    stage INTEGER NOT NULL DEFAULT 1,
    mode TEXT NOT NULL DEFAULT 'guided',
    lights_on_finale INTEGER NOT NULL DEFAULT 0,
    bricks_json TEXT NOT NULL DEFAULT '[]',
    doorbell_count INTEGER NOT NULL DEFAULT 0,
    snow_sparkles_count INTEGER NOT NULL DEFAULT 0,
    published_at TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_public_houses_published
    ON public_houses (is_published, published_at DESC, public_id ASC)`,
  `CREATE TABLE IF NOT EXISTS seeded_house_reactions (
    public_id TEXT PRIMARY KEY,
    doorbell_delta INTEGER NOT NULL DEFAULT 0,
    snow_sparkles_delta INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS pair_key_lookup (
    pair_key_hash TEXT PRIMARY KEY,
    plot_id TEXT NOT NULL UNIQUE,
    public_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )`,
] as const;

// The Sites build applies migrations before publishing. Local Workers can start empty.
declare const MANAGED_SCHEMA: boolean;
let schemaReadyPromise: Promise<void> | null =
  typeof MANAGED_SCHEMA !== 'undefined' && MANAGED_SCHEMA ? Promise.resolve() : null;

/**
 * Ensures D1 tables exist idempotently for local dev / Miniflare / test runs
 * where explicit `wrangler d1 migrations apply` has not been run beforehand.
 */
export async function ensureSchema(db: D1Database): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

export interface PairKeyLookupRecord {
  readonly pairKeyHash: string;
  readonly plotId: string;
  readonly publicId: string;
  readonly createdAt: string;
}

export async function insertPairKeyLookup(
  db: D1Database,
  record: PairKeyLookupRecord,
): Promise<void> {
  await ensureSchema(db);
  await db
    .prepare(
      `INSERT INTO pair_key_lookup (pair_key_hash, plot_id, public_id, created_at)
       VALUES (?1, ?2, ?3, ?4)`,
    )
    .bind(record.pairKeyHash, record.plotId, record.publicId, record.createdAt)
    .run();
}

export async function lookupPlotByPairKeyHash(
  db: D1Database,
  pairKeyHash: string,
): Promise<{ readonly plotId: string; readonly publicId: string } | null> {
  await ensureSchema(db);
  const row = await db
    .prepare(
      `SELECT pair_key_hash, plot_id, public_id
       FROM pair_key_lookup
       WHERE pair_key_hash = ?1
       LIMIT 1`,
    )
    .bind(pairKeyHash)
    .first<{
      pair_key_hash: string;
      plot_id: string;
      public_id: string;
    }>();

  if (!row) return null;
  if (!constantTimeEqual(row.pair_key_hash, pairKeyHash)) {
    return null;
  }

  return {
    plotId: row.plot_id,
    publicId: row.public_id,
  };
}

interface PublicHouseRow {
  public_id: string;
  title: string;
  slot_a_nickname: string | null;
  slot_b_nickname: string | null;
  is_published: number;
  stage: number;
  mode: string;
  lights_on_finale: number;
  bricks_json: string;
  doorbell_count: number;
  snow_sparkles_count: number;
  published_at: string | null;
}

interface SeededReactionRow {
  public_id: string;
  doorbell_delta: number;
  snow_sparkles_delta: number;
}

function rowToPublicHouse(row: PublicHouseRow): PublicHouse {
  let placedBricks: PlacedBrick[] = [];
  let picturePlan: string | undefined;
  try {
    const parsed: unknown = JSON.parse(row.bricks_json);
    if (Array.isArray(parsed)) {
      placedBricks = parsed as PlacedBrick[];
    } else if (parsed && typeof parsed === 'object' && 'bricks' in parsed && Array.isArray(parsed.bricks)
        && 'picturePlan' in parsed && typeof parsed.picturePlan === 'string') {
      picturePlan = parsed.picturePlan;
      placedBricks = parsed.bricks;
    }
  } catch {
    placedBricks = [];
  }

  let creatorsLabel: string | undefined;
  if (row.slot_a_nickname && row.slot_b_nickname) {
    creatorsLabel = `${row.slot_a_nickname} & ${row.slot_b_nickname}`;
  } else if (row.slot_a_nickname) {
    creatorsLabel = row.slot_a_nickname;
  } else if (row.slot_b_nickname) {
    creatorsLabel = row.slot_b_nickname;
  }

  return {
    publicId: row.public_id,
    ...(picturePlan ? { picturePlan } : {}),
    title: row.title,
    ...(creatorsLabel !== undefined ? { creatorsLabel } : {}),
    isPublished: row.is_published === 1,
    isSeededSample: false,
    stage: (row.stage >= 1 && row.stage <= 4 ? row.stage : 1) as StageNumber,
    mode: (row.mode === 'free_remix' ? 'free_remix' : 'guided') as PlotMode,
    lightsOnFinaleTriggered: row.lights_on_finale === 1,
    placedBricks,
    reactionCounts: {
      doorbell: row.doorbell_count,
      snowSparkles: row.snow_sparkles_count,
    },
    publishedAt: row.published_at,
  };
}

/**
 * Syncs a PlotState into D1 `public_houses` when published or unpublished (ADR 0001).
 * NEVER stores Surprises, photo keys, or pair keys. Preserves existing Visitor reaction counts on upsert.
 */
export async function syncPublicHouseFromPlotState(
  db: D1Database,
  state: PlotState,
): Promise<PublicHouse | null> {
  await ensureSchema(db);

  if (!state.isPublished) {
    await db
      .prepare(
        `UPDATE public_houses
         SET is_published = 0, published_at = NULL, updated_at = ?2
         WHERE public_id = ?1`,
      )
      .bind(state.publicId, state.updatedAt)
      .run();
    return null;
  }

  const bricks = state.placedBricks.map((brick) => ({
    brickId: brick.brickId,
    targetId: brick.targetId,
    brickKind: brick.brickKind,
    layer: brick.layer,
    grid: { x: brick.grid.x, y: brick.grid.y, z: brick.grid.z },
    rotation: brick.rotation,
    colorVariant: brick.colorVariant,
    placedBy: brick.placedBy,
    placedAtSeq: brick.placedAtSeq,
  }));
  // Older plans store template slots. A picture book stores physical positions.
  const bricksJson = JSON.stringify(state.pictureBook ? { picturePlan: state.pictureBook.planId, bricks } : bricks);

  await db
    .prepare(
      `INSERT INTO public_houses (
        public_id, plot_id, title, slot_a_nickname, slot_b_nickname,
        is_published, stage, mode, lights_on_finale, bricks_json,
        doorbell_count, snow_sparkles_count, published_at, updated_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
      ON CONFLICT(public_id) DO UPDATE SET
        title = excluded.title,
        slot_a_nickname = excluded.slot_a_nickname,
        slot_b_nickname = excluded.slot_b_nickname,
        is_published = 1,
        stage = excluded.stage,
        mode = excluded.mode,
        lights_on_finale = excluded.lights_on_finale,
        bricks_json = excluded.bricks_json,
        published_at = COALESCE(public_houses.published_at, excluded.published_at),
        updated_at = excluded.updated_at`,
    )
    .bind(
      state.publicId,
      state.plotId,
      state.title,
      state.builders.A?.nickname ?? null,
      state.builders.B?.nickname ?? null,
      state.stage,
      state.mode,
      state.lightsOnFinaleTriggered ? 1 : 0,
      bricksJson,
      state.reactionCounts.doorbell,
      state.reactionCounts.snowSparkles,
      state.publishedAt ?? state.updatedAt,
      state.updatedAt,
    )
    .run();

  return getPublicHouseById(db, state.publicId);
}

function sampleWithReactions(sample: PublicHouse, delta?: SeededReactionRow | null): PublicHouse {
  if (!delta) return sample;
  return {
    ...sample,
    reactionCounts: {
      doorbell: sample.reactionCounts.doorbell + delta.doorbell_delta,
      snowSparkles: sample.reactionCounts.snowSparkles + delta.snow_sparkles_delta,
    },
  };
}

export async function listPublicHouses(
  db: D1Database,
  { limit, offset }: { limit: number; offset: number },
): Promise<{ readonly houses: readonly PublicHouse[]; readonly nextCursor: string | null }> {
  await ensureSchema(db);

  const [published, reactions] = await Promise.all([
    db.prepare(
      `SELECT public_id, title, slot_a_nickname, slot_b_nickname,
              is_published, stage, mode, lights_on_finale, bricks_json,
              doorbell_count, snow_sparkles_count, published_at
       FROM public_houses
       WHERE is_published = 1
       ORDER BY published_at DESC, public_id ASC
       LIMIT ?1 OFFSET ?2`,
    ).bind(limit, offset).all<PublicHouseRow>(),
    db.prepare(
      'SELECT public_id, doorbell_delta, snow_sparkles_delta FROM seeded_house_reactions',
    ).all<SeededReactionRow>(),
  ]);

  // Samples follow every published home. Only a page that starts inside the
  // samples needs to count the rows we skipped.
  const houses = published.results.map(rowToPublicHouse);
  let start = 0;
  if (offset && !houses.length) {
    const total = await db.prepare('SELECT count(*) AS total FROM public_houses WHERE is_published = 1')
      .first<number>('total');
    start = Math.max(0, offset - (total ?? 0));
  }
  const samples = SEEDED_SAMPLE_HOUSES.slice(start, start + limit - houses.length);
  for (const sample of samples) {
    houses.push(sampleWithReactions(sample, reactions.results.find(r => r.public_id === sample.publicId)));
  }
  const more = start + samples.length < SEEDED_SAMPLE_HOUSES.length;
  return { houses, nextCursor: more ? String(offset + houses.length) : null };
}

export async function getPublicHouseById(
  db: D1Database,
  publicId: string,
): Promise<PublicHouse | null> {
  await ensureSchema(db);

  const sample = getSeededSampleHouse(publicId);
  if (sample) {
    const delta = await db
      .prepare(
        `SELECT public_id, doorbell_delta, snow_sparkles_delta
         FROM seeded_house_reactions
         WHERE public_id = ?1
         LIMIT 1`,
      )
      .bind(publicId)
      .first<SeededReactionRow>();

    return sampleWithReactions(sample, delta);
  }

  const row = await db
    .prepare(
      `SELECT public_id, title, slot_a_nickname, slot_b_nickname,
              is_published, stage, mode, lights_on_finale, bricks_json,
              doorbell_count, snow_sparkles_count, published_at
       FROM public_houses
       WHERE public_id = ?1 AND is_published = 1
       LIMIT 1`,
    )
    .bind(publicId)
    .first<PublicHouseRow>();

  return row ? rowToPublicHouse(row) : null;
}

export async function incrementPublicHouseReaction(
  db: D1Database,
  publicId: string,
  kind: ReactionKind,
  now: string,
): Promise<ReactionCounts | null> {
  await ensureSchema(db);

  const sample = getSeededSampleHouse(publicId);
  if (sample) {
    const doorbellInc = kind === 'doorbell' ? 1 : 0;
    const snowInc = kind === 'snow_sparkles' ? 1 : 0;

    await db
      .prepare(
        `INSERT INTO seeded_house_reactions (public_id, doorbell_delta, snow_sparkles_delta, updated_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(public_id) DO UPDATE SET
           doorbell_delta = seeded_house_reactions.doorbell_delta + excluded.doorbell_delta,
           snow_sparkles_delta = seeded_house_reactions.snow_sparkles_delta + excluded.snow_sparkles_delta,
           updated_at = excluded.updated_at`,
      )
      .bind(publicId, doorbellInc, snowInc, now)
      .run();

    const row = await db
      .prepare(
        `SELECT doorbell_delta, snow_sparkles_delta
         FROM seeded_house_reactions
         WHERE public_id = ?1
         LIMIT 1`,
      )
      .bind(publicId)
      .first<{ doorbell_delta: number; snow_sparkles_delta: number }>();

    return {
      doorbell: sample.reactionCounts.doorbell + (row?.doorbell_delta ?? doorbellInc),
      snowSparkles: sample.reactionCounts.snowSparkles + (row?.snow_sparkles_delta ?? snowInc),
    };
  }

  const updateRes = await db
    .prepare(
      kind === 'doorbell'
        ? `UPDATE public_houses
           SET doorbell_count = doorbell_count + 1, updated_at = ?2
           WHERE public_id = ?1 AND is_published = 1`
        : `UPDATE public_houses
           SET snow_sparkles_count = snow_sparkles_count + 1, updated_at = ?2
           WHERE public_id = ?1 AND is_published = 1`,
    )
    .bind(publicId, now)
    .run();

  if (!updateRes.meta.changes || updateRes.meta.changes < 1) {
    return null;
  }

  const counts = await db
    .prepare(
      `SELECT doorbell_count, snow_sparkles_count
       FROM public_houses
       WHERE public_id = ?1 AND is_published = 1
       LIMIT 1`,
    )
    .bind(publicId)
    .first<{ doorbell_count: number; snow_sparkles_count: number }>();

  if (!counts) return null;
  return {
    doorbell: counts.doorbell_count,
    snowSparkles: counts.snow_sparkles_count,
  };
}

// ============================================================================
// Lightweight Sliding-Window Reaction Rate Limiter
// ============================================================================

const DEFAULT_REACTION_LIMIT_MAX = 10;
const DEFAULT_REACTION_WINDOW_MS = 60_000;
const MAX_RATE_LIMIT_BUCKETS = 4_000;

const reactionBuckets = new Map<string, number[]>();

export function checkReactionRateLimit(
  clientKey: string,
  nowMs: number,
  maxRequests = DEFAULT_REACTION_LIMIT_MAX,
  windowMs = DEFAULT_REACTION_WINDOW_MS,
): { readonly allowed: boolean; readonly retryAfterSec: number } {
  const cutoff = nowMs - windowMs;
  const existing = reactionBuckets.get(clientKey) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= maxRequests) {
    reactionBuckets.set(clientKey, active);
    const oldest = active[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    return { allowed: false, retryAfterSec };
  }

  active.push(nowMs);
  reactionBuckets.set(clientKey, active);

  if (reactionBuckets.size > MAX_RATE_LIMIT_BUCKETS) {
    for (const [key, timestamps] of reactionBuckets.entries()) {
      const remaining = timestamps.filter((ts) => ts > cutoff);
      if (remaining.length === 0) {
        reactionBuckets.delete(key);
      }
      if (reactionBuckets.size <= MAX_RATE_LIMIT_BUCKETS) break;
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}
