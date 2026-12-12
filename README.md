# Gingerbread Village

Two people build a gingerbread house together, one page at a time.
In a new house each person places one brick on each of 115 pages.
The pair builds the floor with 32 small bricks before furnishing the room.
The book turns the page when both builders have finished their part.
The last two pieces are the lights.

## How to play

Start a house in the clearing and send the invitation to one person.
Keep a copy of the link to return to your house.
Anyone with the link can resume as either builder once both spots are taken.

Tap a piece in the book and tap its glowing spot, or drag the piece to the ring.
During a drag the ring turns green when you can let go.
You can also use Tab and Enter.
Press and hold to lift the brick above the page.
The game uses [recordings of real bricks](docs/brick-sounds.md) for the pickup and snap.
The piece settles on the loudest click.
Use the menu or press M to mute sounds.
Your browser saves that setting if it allows local storage.
Reduced motion skips the lift and press.

When two spots light up, match your piece to the shape.
If you try your partner's spot, the book gives you a clue.
You can go first or wait for your partner.
There is no timer.

Once the lights come on, you can decorate together.
Open the menu to lift the roof or put the house on display in the village.
Only the two builder slots can see private surprises.

## Workspace

- `packages/domain` defines the shared book, brick catalog, placement rules, gifts and replay.
- `apps/worker` runs each private room in a Cloudflare Durable Object.
  D1 holds the public village and R2 holds private photos.
- `apps/web` renders the house with React Three Fiber.
- `e2e` tests the game in desktop and touch browsers with a local worker and web server.

The [shared book decision](docs/adr/0005-shared-book.md) replaces the solo demo in the first specification.
The [small brick decision](docs/adr/0006-small-bricks.md) explains how the 115 pages work.
Houses with at least one original guided piece keep their 21-page book.

The [idea log](docs/idea-log.md) keeps playtest ideas for future houses.

## Local development

### Prerequisites

- Node.js 22+
- `pnpm` (see `packageManager` in `package.json`)

### Install dependencies

```bash
pnpm install
```

### Run the game locally

Start the local worker on port `8787`.

```bash
pnpm dev:worker
```

In a second terminal, start the web client on port `5173`.

```bash
pnpm dev:web
```

Open `http://localhost:5173` for the clearing.
To test both sides on one computer, open the invitation in a separate browser profile.
Ordinary tabs in the same profile share the saved builder slot.
The public gallery is at `/village`.

## Tests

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

## Cloudflare deployment

1. Create a Cloudflare D1 database (`ginger-village-db`) and private R2 bucket (`ginger-surprise-photos`), then update `database_id` in `apps/worker/wrangler.toml`.
2. Apply D1 migrations remotely.
   ```bash
   pnpm --filter @gingerbread/worker exec wrangler d1 migrations apply ginger-village-db --remote
   ```
3. Deploy the worker.
   ```bash
   pnpm --filter @gingerbread/worker deploy
   ```
4. Build and deploy `apps/web/dist` via Cloudflare Pages (or Workers static assets) on the same origin as `/api/*`.
