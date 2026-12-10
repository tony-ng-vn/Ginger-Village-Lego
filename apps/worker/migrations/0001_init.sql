-- Gingerbread Village D1 schema (ADR 0001, ADR 0002, ADR 0004)
-- Strictly separated Public Surface (`public_houses`, `seeded_house_reactions`)
-- and capability lookup (`pair_key_lookup`).
-- Surprises and private photo keys NEVER reside in D1.

CREATE TABLE IF NOT EXISTS public_houses (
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
);

CREATE INDEX IF NOT EXISTS idx_public_houses_published
  ON public_houses (is_published, published_at DESC, public_id ASC);

CREATE TABLE IF NOT EXISTS seeded_house_reactions (
  public_id TEXT PRIMARY KEY,
  doorbell_delta INTEGER NOT NULL DEFAULT 0,
  snow_sparkles_delta INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pair_key_lookup (
  pair_key_hash TEXT PRIMARY KEY,
  plot_id TEXT NOT NULL UNIQUE,
  public_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
