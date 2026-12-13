# Gingerbread Village

Two people build a gingerbread house together, one page at a time.
In a new house each person places one brick on each of 115 pages.
The pair builds the floor with 32 small bricks before furnishing the room.
The book turns the page when both builders have finished their part.
The last two pieces are the lights.

Browse all 21 [house plans](https://gingerbread-village-omega.vercel.app/village?plans) and turn the models with a finger or the arrow keys.
Visit [Our town](https://gingerbread-village-omega.vercel.app/village?town) to grow eight neighborhoods around a Christmas tree.
Start with Hearth Cottage and finish each neighborhood to open the next.
Both builders get credit when they see the completed house.
Each browser keeps its own map.
The [illustrated catalog](docs/house-plans.md) lists the models, their inspirations, and how to restore your progress.

See the [performance scorecard](docs/performance-scorecard.md) for paired browser runs, network costs, missed pickups and the waits that still need work.

## How to play

Open [Gingerbread Village](https://gingerbread-village-omega.vercel.app) in a browser and choose **Start a house**.
Enter a nickname, then use **Copy invitation** or **Share** to invite one person.
Your partner opens the invitation and types their name to take the other seat.
After both builders join, **Back to our house** on the cover opens your last paired book on this browser.
Keep the invitation for returning to an earlier house.
Before switching devices or clearing cookies, open **Menu**, then **My builder key**.
Make a one-use link for your own device and keep it private.
Without another saved device or an unused key, a nickname alone cannot restore your seat.
If your browser blocks automatic copying, copy the selected address in the invitation.
If the house cannot be reached, choose **Try again** or reconnect to open the same invitation.
If you see **House not found**, ask your partner for the full link.
Older houses use shared invitations that still allow either seat.
Use **Menu** and **Change builder** if you chose the wrong seat.
Read [how device keys work](docs/adr/0007-builder-keys.md) for details.
Only share the invitation with someone you trust.
A [direct connection](https://www.w3.org/TR/webrtc/#revealing-ip-addresses) can reveal your network address to the other builder.

Pick up the brick by your builder's boots or on the right page of the book.
Tap the matching glow to watch Ruby or Mint carry it over, or drag the brick there yourself.
During a drag the ring turns green when you can let go.
You can also use Tab and Enter.
Press and hold to lift the brick above the page.
The game uses [recordings of real bricks](docs/brick-sounds.md) for the pickup and snap.
One builder wears red mittens and the other wears teal.
Your partner's name follows their builder while they carry a piece.
A builder can start walking while the room checks a placement.
If your phone loses its connection, the nameplate says **Reconnecting...** and your brick stays in hand.
Wait for **Tap the glow** before placing it.
If a reply gets lost, the game checks the house for that exact brick.
Tap the same spot if the book says **Tap again**.
You hear your partner's pickup and snap a little more quietly than your own.
Both of you hear the same recording for a given piece.
With stereo sound, the pickup comes from the builder's side and the snap comes from the spot where the brick lands.
If you miss, drag again from the book or tap the glowing spot.
The piece settles on the loudest click.
Use the menu or press M to mute sounds.
Your browser saves that setting if it allows local storage.
Muting fades out a ringing note, even if you turn sound back on immediately.
If a phone call interrupts the sound, the next tap can restart it without playing a backlog of clicks.
Reduced motion skips the walk and the press.
On page 91, each builder brings half a heart to the window.
The first half waits for the second, even if you come back later.

When two spots light up, match your piece to the shape.
If you try your partner's spot, the book gives you a clue.
You can go first or wait for your partner.
There is no timer.

Later books sometimes ask you to find a piece by its picture or a clue.
Tap the help button with your partner's name to show them which piece fits.
They still get to pick it up and place it.
After two misses the book shows the answer.

Once the lights come on, you can decorate together.
Choose **Next house** to visit the town.
Your first visitor is a rabbit in a red scarf.
Finishing Midnight Express starts the train and each home adds a note to **Play our tune**.
Open the menu to lift the roof or put the house on display in the village.
Only the two builder slots can see private surprises.

## Ride the Gingerbread Express

Choose **Play railway** on the cover or in [Our town](https://gingerbread-village-omega.vercel.app/village?town).
You can ride on your own while you wait for a partner.
Turn the marked track once to join the gold rails, then choose **Send train**.
Follow the train or choose **Wide view** to see the whole line.
With reduced motion, the present goes straight to the platform.

Each of the eight deliveries brings a present to an animal in town.
Your browser saves the stamps separately from the houses you build together.
On a winding route, choose **Hint** to mark a useful turn.
Use the arrow keys to move between track pieces and press Enter to turn one.
Any connected route to the destination works.

Choose **Make a line** to draw your own puzzle.
Drag the train, tap the gold spots or focus the grid and use the arrow keys.
Trace your last step backwards to undo it.
The editor keeps a path open to the red flag.
Give a friend the line code to play the same puzzle.
Try `GB-45H` for a short line with two bends.
The code contains only the track directions.
Custom trips leave your town stamps alone.

## Visit the village

Choose **Village** on the cover to walk down the street.
Ring a bell and watch the pawprints by the gate.
In **Photo mode**, use the arrows to visit the doorstep, look inside and go around the back.
Drag to adjust the angle and choose **Save photo** for a PNG without the game controls.
Press Escape or choose **Close** to return to the same house.

## Watch your build

Choose **Watch timelapse** when both lights are on.
You can come back through the same invitation to see the film again.
It shows the pieces still in the house in the order the room accepted them.
Long pauses between turns take no extra time.
The film leaves out removed bricks and uses the colors you see now.
It does not record your screens, the camera, the microphone or the path of each hand.

Use the slider to go back to a moment or pause at the heart window.
With reduced motion turned on, press **Play** to start.
On browsers with video recording support, **Save video** runs the film again and saves a silent MP4 or WebM.
Keep that tab visible until the download starts.
Closing the film or switching tabs cancels a recording without changing the house.

## Workspace

- `packages/domain` defines the shared book, brick catalog, placement rules, gifts and replay.
- `apps/worker` runs the room rules in both hosting modes.
  The default Worker uses a Durable Object per room.
  The hosted browser build keeps rooms in private R2 storage.
  D1 holds the public village, hashed invitation lookups and a separate private table for the latest hand in each slot.
- `apps/web` renders the house with React Three Fiber.
- [Browser benchmarks](docs/performance.md) measure the time and traffic for two people building the same house.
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

## Vercel deployment

Run `pnpm build:vercel` at the repository root.
The command builds the browser game and copies the routing rules into `apps/web/build`.
Deploy that directory to the `gingerbread-village` project with the Vercel CLI.
Keep local configuration and credentials outside the directory you upload.

The game makes invitation links on the domain where you open the house.
The `/plot/:key` and `/village` routes open the game directly.
The `/api/:path*` rewrite in `apps/web/vercel.json` forwards room requests to the existing Worker on ChatGPT Sites.
Leave that service running while Vercel uses it for saved houses, private photos and pairing.
The preview image shared with messaging apps contains no player or room data.

## Browser hosting without Durable Objects

Run `pnpm build:site` for the single Worker at `dist/server/index.js`.
It serves the game, direct invitations and the API on the same origin.
For Sites, use the existing project checkout with `d1` set to `VILLAGE_DB` and `r2` set to `SURPRISE_PHOTOS` in `.openai/hosting.json`.
Set the Site build command to `pnpm build:site`.
The build includes the SQL migrations under `dist/.openai/drizzle` for the host to apply before publishing.
Keep both bindings and the same hostname on updates so invitations and photos continue working.

The browser checks for changes while the page is visible and catches up when it regains focus.
When both builders join, the hosted game tries to open a [WebRTC data channel](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels).
A offers and B answers.
The invitation key encrypts the connection descriptions for the two current sessions.
On HTTPS the browser uses [Cloudflare STUN](https://developers.cloudflare.com/realtime/turn/) to discover a network route.
The game never requests the camera or microphone.
The direct channel sends the held piece, its position and a short message that tells the other browser when to check for edits.
After the connection opens, each phone checks the room about once a second while both hands are idle.
When a player switches apps, the game pauses room checks and tells the other builder to rest.
It sends the pause over the direct channel and leaves a temporary away marker in the room for phones without a direct connection.
If the phone loses its connection before it can send that marker, the room stops showing the hand after 18 seconds without an update.
Returning to the same tab restores the selected piece if it still fits the current step.
An interrupted drag needs a fresh tap or drag to place the piece.
If you keep building on another device, the returning tab shows all saved bricks and animates only the latest delivery by each builder.
The stop-motion replay still plays each recorded change in order.
When a partner lets go, the browser requests the latest room state and holds their last pose for up to 550 milliseconds.
A new pickup takes over immediately.
The Worker still checks every placement and saves the house.

While the connection opens, or if a network blocks it, the game shares short hand paths through the same room requests that fetch the house.
The server keeps one private row per seat and ignores it after 18 seconds without a heartbeat.
A quick tap can arrive as a single reach and snap on this slower path.
The house history records accepted placements and leaves out the hand paths.
An unchanged room returns presence information without sending the whole house again.
If two players move at once, the Worker checks the saved version and retries a conflicting move against the newer house.
The public gallery still receives only the published house details.

Run `GINGER_HOSTED=1 pnpm test:e2e` with ports 5173 and 8787 free to exercise this mode locally.
If you already have the game open, use `GINGER_TEST_PORT=5284 GINGER_HOSTED=1 pnpm test:e2e` to give the test browser its own web server on port 5284 and worker on 5285.
The same option works for `pnpm test:e2e` in socket mode.
After publishing, create a house and use the invitation in a second browser profile.
Place one brick each, refresh the second browser and check that both show step two.

## Cloudflare deployment with Durable Objects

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
