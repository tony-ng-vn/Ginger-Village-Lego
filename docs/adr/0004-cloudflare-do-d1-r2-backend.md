# Cloudflare Workers, Durable Objects, D1, and R2 backend

Each active **Plot** runs inside its own Cloudflare Durable Object for atomic `seq` ordering, **Balanced Split Kit** gating, and live WebSocket presence, pings, and emotes. Cloudflare D1 stores the public **Village** `public_houses` projection and `pairKeyHash -> plotId` capability lookups, while private Cloudflare R2 holds compressed **Surprise** photos served only through Worker-verified **Pair Link** checks.

## Considered Options

- **Supabase (Postgres, Realtime, and Private Storage)**: offers a cohesive managed stack with relational queries and built-in signed URLs, but requires coordinating separate database locks and pub/sub broadcast channels to guarantee strict per-**Plot** `seq` ordering and live state convergence.
- **Single Node/TypeScript WebSocket service with SQLite or Postgres**: avoids platform lock-in and keeps local deployment simple, but shifts horizontal scaling, global edge latency, and private media hosting onto self-managed infrastructure.

## Consequences

- Every real **Plot** serializes **Brick** placements, **Stage** transitions, **Surprise** sealing, and live mittens/pings inside a single-threaded Durable Object, preventing race conditions when both **Builders** snap **Bricks** simultaneously.
- Public **Village** reads hit D1 directly without waking private **Plot** Durable Objects or touching R2, reinforcing the public/private boundary from `ADR 0001` at the infrastructure boundary.
- Full local development and automated end-to-end tests run offline against Wrangler and Miniflare with identical Worker, Durable Object, D1, and R2 semantics.
