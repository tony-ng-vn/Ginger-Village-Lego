# Gingerbread Village

A cozy, pixelated 3D Christmas diorama web app where two people connect via a zero-login **Pair Link** to build a modular gingerbread **House** across 4 guided **Stages**, hide personal **Surprises** (note + client-compressed photo) inside, and optionally display their finished creation in a shared snowy **Village**.

## Workspace Layout

- `packages/domain` (`@gingerbread/domain`) — Pure TypeScript domain engine: 4-Stage Balanced Split Kits, magnetic snap-grid blueprint, async Replay stream, Surprise seal/unwrap rules, seeded sample Houses, and Solo Demo state machine.
- `apps/worker` (`@gingerbread/worker`) — Cloudflare Worker + Durable Objects (`PlotRoom`) + D1 (`VILLAGE_DB`) + private R2 (`SURPRISE_PHOTOS`) backend enforcing strict Public Village / Private Pair Link boundaries.
- `apps/web` (`@gingerbread/web`) — React + TypeScript + Vite + React Three Fiber pixel-art 3D diorama client with locked turntable camera, Lift-off Roof cutaway, tactile baking juice, Web Audio SFX, and isolated Solo Demo.
- `e2e/` — Playwright end-to-end integration tests running against real local Wrangler (`8787`) and Vite (`5173`) on desktop (`1440x900`) and mobile (`390x844`) viewports.

## Local Development

### Prerequisites

- Node.js 22+
- `pnpm` (see `packageManager` in `package.json`)

### Install Dependencies

```bash
pnpm install
```

### Run Backend & Frontend Locally

Start the local Cloudflare Worker (Wrangler + Miniflare with Durable Objects, D1, and R2) on port `8787`:

```bash
pnpm dev:worker
```

In a second terminal, start the Vite web client on port `5173` (proxies `/api` and WebSockets to `http://127.0.0.1:8787`):

```bash
pnpm dev:web
```

Open `http://localhost:5173` to explore the snowy **Village**, try the isolated **Solo Demo** (`/demo`), or create a private **Plot** (`/plot/<pairKey>`).

## Testing & Verification

```bash
# Type-check all packages and apps
pnpm typecheck

# Run unit & backend integration test suites (domain, worker, web)
pnpm test

# Production build across the monorepo
pnpm build

# Run full Playwright E2E suite against live local Wrangler + Vite
pnpm test:e2e
```

## Cloudflare Deployment

1. Create a Cloudflare D1 database (`ginger-village-db`) and private R2 bucket (`ginger-surprise-photos`), then update `database_id` in `apps/worker/wrangler.toml`.
2. Apply D1 migrations remotely:
   ```bash
   pnpm --filter @gingerbread/worker exec wrangler d1 migrations apply ginger-village-db --remote
   ```
3. Deploy the Worker (with Durable Objects, D1, and R2 bindings):
   ```bash
   pnpm --filter @gingerbread/worker deploy
   ```
4. Build and deploy `apps/web/dist` via Cloudflare Pages (or Workers static assets) on the same origin as `/api/*`.
