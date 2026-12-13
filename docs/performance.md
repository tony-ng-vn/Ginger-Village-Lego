# Measuring a shared build

The benchmark creates an isolated room, plays both seats through the browser, and checks the worker's saved bricks.
It uses the production web bundle and a temporary local worker with no persistent data.
It never needs an invitation to a real room.

Use the Node version in the results you are comparing and the package manager version in the root manifest.
Run one measurement at a time.
Keep the browser, machine, power mode and build flags the same across revisions.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium webkit
pnpm build
pnpm build:vercel

pnpm bench bench-results/build.json hosted build 115
pnpm bench bench-results/latency.json hosted build 115 chrome 80
pnpm bench bench-results/relay.json relay build 115
pnpm bench bench-results/ws.json socket build 115
pnpm bench bench-results/idle.json hosted idle 30
pnpm bench bench-results/relay-idle.json relay idle 30
pnpm bench bench-results/webkit.json relay build 10 webkit
NBR_PICTURES=bench-results/views pnpm bench bench-results/cold.json hosted scenes
pnpm --silent bench:report bench-results/*.json
```

The last command prints one JSON object per run.
The files contain the individual requests, timings, actions and frame samples so a slow run can be investigated.
Never check in private room data or real invites.

Use `NBR_PHONES=1` with a build or idle room to use two separate phone contexts.
Both seats use Playwright tap input for pickup and placement.
The runner verifies a touch pointer for every pickup on both pages.
Add `NBR_DRAG=1` for two simultaneous touch drags in Chrome.
For instance, this compares a complete game on two simulated phones using the driver below.

```sh
NBR_PHONES=1 node bench/pair.mjs ../ginger-before ../ginger-after bench-results/two-touch 3 hosted build 115
```

See the [performance scorecard](performance-scorecard.md) for a comparison of the original game and the first group of changes.

## Choosing the workload

The arguments are the file name, connection, scenario, length, browser and added HTTP round trip in milliseconds.

- `hosted` uses the web deployment's HTTP worker and waits for both peers to send on a direct data channel.
- `relay` uses the same worker with browser peer connections unavailable.
- `socket` uses the Durable Object build with WebSockets and HTTP commands.
- `build` starts on the cover and creates a house at 1440 by 900.
  The invited player joins in a separate touch browser context at 390 by 844 with a device scale factor of two.
  The players pick up together, occasionally wait to see both hands, and place as soon as the controls allow.
  Length is the number of pages, up to 115.
  A full run must show the finale in both browsers and save all 230 pieces.
- `idle` leaves the paired browsers at the first page for the specified number of seconds.
  Use the report's `idle` section to exclude setup and settling.
- `scenes` opens the cover, plans, town and village in eight independent cold contexts.
  The length argument has no effect.
- `chrome` uses system Chrome on macOS when installed, otherwise the bundled Chromium.
  Use `webkit` with `relay` to test the fallback.
  The optional `unlocked` Chromium mode removes frame pacing to study throughput.
  It cannot tell you how many frames reached a display.
- The optional delay applies half on either side of the local HTTP handler.
  It does not simulate limited bandwidth, loss, peer latency, WebSocket latency or remote storage.
  Test real devices and networks separately.

## Reading a result

The byte count includes HTTP/1.1 request and response headers, bodies, both directions on an upgraded socket and the sending side of each data channel.
The proxy gzips text and application bodies at level six starting at 1,024 bytes.
The count excludes the final verification request, IP, TLS, ICE, peer framing, retransmissions and traffic between the worker and storage.
It cannot predict a CDN bill.
Use the same proxy and browser for a comparison.
Compare the complete session, its individual routes, and idle traffic separately.

Times are milliseconds.
A pickup starts at pointer down.
The lift ends when the button leaves the book, the target ends when the placement control appears, and the partner measurement ends when their hand indicator appears.
A missing signal means the indicator never turned on before that player's next pickup.
`handBeforeClick` counts pickups where the other browser showed the hand by the time the builder clicked to place it.
`handWithFrame` counts pickups where the indicator spanned at least one observed draw callback before it cleared.
A late gesture can cross a frame and still miss the original click.
The HTTP delay applies to server requests only, so use the relay scenario to include that delay for pickups.
These are observed interface changes, not a measure of physical touch to screen latency.
The turn starts at the later placement click and ends when both builders have their next piece or the finale.
`normalTurns` excludes page 91 and page 115, which deliberately pause for the heart and the lights.
`bothReady` includes them.

`draw` marks the first animation frame callback after observed WebGL draw calls.
The frame distribution counts intervals between callbacks with draws on a connected canvas.
For a build it starts at the first pickup.
Triangle counts include multiple render passes such as shadows.
The probes cost time.
Use the same probes on both builds.
Browser heap samples are advisory and omit GPU memory.
A touch viewport uses the host CPU and GPU.

## Repeating a comparison

Use clean checkouts, build each revision, and keep the benchmark files identical.
To measure the original v0.32.0 game, copy the `bench` directory into that checkout after installing its locked dependencies and run `node bench/run.mjs` in place of `pnpm bench`.
Run each scenario at least three times, alternate revisions for close comparisons, and inspect median and tail times.
Look at dropped hand signals, the final saved count and gameplay screenshots before accepting a faster result.
A quicker turn that lost the other player's motion is a regression.

### Running the same game twice

Use an output directory outside the two source trees, or put results under the ignored `bench-results/`.
Run the driver from a checkout containing `bench/pair.mjs`.
The driver launches the same browser probes in each application directory, alternates the starting revision and compares the traces.
Build both revisions from their own locked dependencies before running it.
Keep both checkouts unchanged until the last pair has finished.

```sh
git clone --no-local . ../ginger-before
git clone --no-local . ../ginger-after
git -C ../ginger-before switch --detach 1f760bb
git -C ../ginger-after switch --detach 0817bfa
for game in ../ginger-before ../ginger-after
do
  (cd "$game" && pnpm install --frozen-lockfile && pnpm build && pnpm build:vercel) || exit 1
done
node bench/pair.mjs ../ginger-before ../ginger-after bench-results/direct 3 hosted build 115
node bench/pair.mjs ../ginger-before ../ginger-after bench-results/relay 3 relay build 115
node bench/pair.mjs ../ginger-before ../ginger-after bench-results/socket 3 socket build 115
node bench/pair.mjs ../ginger-before ../ginger-after bench-results/direct80 3 hosted build 115 chrome 80
node bench/pair.mjs ../ginger-before ../ginger-after bench-results/relay80 3 relay build 115 chrome 80
node bench/pair.mjs ../ginger-before ../ginger-after bench-results/scenes 3 hosted scenes
node bench/pair.mjs ../ginger-before ../ginger-after bench-results/webkit 3 relay build 10 webkit
node bench/compare.mjs 1f760bb 0817bfa bench-results/*/*.json
```

The two commit prefixes specify the order of comparison.
Use the revision you want to measure in place of `0817bfa` in both commands that name it.
The last command recomputes the comparisons from saved files without repeating any gameplay.
It refuses duplicate traces, unexpected commits and unequal sample counts within any browser, workload or machine configuration.
Each line is a separate workload.
Every numeric field reports the median of the per-run values.
For example, `play.normalTurns.p95` compares the median of the runs' individual 95th percentiles.
A positive `reductionPct` means the number decreased.
A decrease in frames per second or pickups visible for a frame is bad.
A missing measurement or a zero baseline has no percentage.
Use `bench/report.mjs` to inspect individual runs, including outliers, per-direction bytes and header costs.
The medians of individual routes need not add up to the median session size.

## Checking the cost of one reply

Use Node 26 or another version with `process.threadCpuUsage`.
Run `node bench/replies.mjs bench-results/replies.json` after a browser run has created the output folder.
The script replays one complete book and compares the full reply with the compact one for the same builder at each save.
It reconstructs the house and checks every field against the full reply before it times either path.
It alternates the order, discards one warmup round and reports the median of ten timed batches.
The times cover only the JavaScript work to project and encode a reply or to read and rebuild it.
Encoded size uses the browser benchmark's gzip settings and excludes headers.
The browser sends the revision of the view it read, separately from the last replay event.
The room can send just placement rows when every new revision adds exactly one ordinary placement.
A stage change, note edit, or missing revision keeps the full room details.
The browser discards a batch if the house, seat, revision, or previous event number differs.

In a Node 26 run on an Apple M4 Pro, the 230 complete reply bodies took 564,597 bytes after compression.
The same replies with placement rows took 54,013 bytes.
Writing a reply for one of the final ten placements took 72.75 microseconds for the full reply and 0.61 microseconds with rows.
Writing and reading it together took 163.44 and 7.34 microseconds respectively.
Use the browser results for total traffic and time to play.
The browser report records system load averages at the start and end so a busy machine is easier to spot.

## Checking picture size and clarity

Run `pnpm test:e2e images.spec.ts` to check cold image downloads on a laptop and a phone with two physical pixels per CSS pixel.
These tests decode the images, measure their actual width and compare the result to the displayed width.
They also measure the compressed image bodies that the browser requested.
The full benchmark includes headers, backgrounds and the rest of the game.

Keep the full WebP originals when replacing the title, the portraits, the invitation, a piece or a house plan.
Run `node apps/web/scripts/size-art.mjs` to refresh the small copies.
The December 2026 run used `cwebp` and `dwebp` 1.6.0, `avifenc` and `avifdec` 1.4.2 and `ssimulacra2` from JPEG XL 0.12.0.
Regular builds use the committed images and need none of those tools.
The script reports the generated byte count and SSIMULACRA2 score against a reference at the same size.
The minimum accepted score is 85.
For AVIF the second column gives the width, with zero meaning the original dimensions.
If the medium print outweighs the original, the book skips it.

Check screenshots of the title, the little red hat, the snow on the invitation, the brick in the book and the gallery before accepting the change.
Run both the Chrome and WebKit scenarios.
A high score at the encoded size cannot tell you how the browser will resample snowflakes when the width changes again.
The 432 pixel invitation lost detail on the 389 pixel card.
The new card uses a 480 pixel AVIF on a single density screen and larger WebP prints as density increases.
The full welcome scene still uses the original.
A smaller valley file saved 40% at one setting but scored only 78, so it was rejected.

| Artwork | Original transfer | Current transfer |
| --- | ---: | ---: |
| Title at 1440 x 900, 1x | 84,848 | 36,549 |
| Title at 390 x 844, 2x | 84,848 | 48,193 |
| Builder at 1440 x 900, 1x | 32,592 | 10,026 |
| Builder at 390 x 844, 2x | 32,592 | 21,862 |
| Invitation card at 1440 x 900, 1x | 107,414 | 43,276 |
| Invitation card at 390 x 844, 2x | 215,468 | 107,414 |

Values are image body bytes on screens with AVIF support.
The two browser engines also chose one title at 430 x 932, 3x and 960 x 720, 1.5x.
An early version allowed WebKit to fetch a second copy as the image entered the document.
Inspect the requests as well as the rendered image to catch that case.
The extra files increase deployment size even though each browser transfers less.

## Measuring saves on the server

Run `NBR_STORAGE=1 pnpm bench bench-results/objects.json hosted build 115` and then `pnpm bench:report bench-results/objects.json`.
Use `relay` for a pair with no direct link.
The socket version keeps rooms in a Durable Object and does not use this storage path.

The local worker counts room object bodies at the R2 binding.
The proxy removes the measurement header before returning each response to the browser.
The report keeps those counters separate from browser traffic.

- `gets` counts lookups, including conditional reads that return no body.
- `bodies` and `readBytes` count only returned room bodies.
- `attempts` and `attemptedBytes` include writes that lost a race and had to retry.
- `writes` and `writtenBytes` count successful writes and the stored sizes reported by R2.

Add `readBytes` to `writtenBytes` for the data in the completed reads and writes.
Do not add `attemptedBytes` again.
The meter does not see the provider's internal protocol, headers, replication, D1 queries or uploaded photos.
For timing comparisons, keep metering off because counting a string write requires an extra encoding pass.

### Testing simultaneous saves

Run these after building the hosted web bundle.

```sh
mkdir -p bench-results
node bench/race.mjs bench-results/race.json
node bench/race.mjs bench-results/conflicts.json --collide
```

Both builders submit their piece at the same time on every page.
A third request reopens the room after each pair and checks every brick ID and the replay position.
The collision run adds a 15 ms pause before each first write in the local meter.
This gives the second builder time to read the old copy.
A retry must reopen the winning save and validate the move again.
The extra wait makes the collision run unsuitable for timing ordinary turns.

For a comparison across versions, use the same `bench/` directory in both checkouts and build each separately.
On December 12, 2026, the original `1f760bb` and the compact writer both completed 232 writes, including creation and joining.
The figures below include the body of each attempted write, even if the other builder got there first.

| Run | Conflicts | Original bytes | Compact bytes |
| --- | ---: | ---: | ---: |
| Concurrent | 0 | 33,528,530 | 1,577,449 |
| Overlapping writes | 115 | 46,858,469 | 2,205,584 |

The hosted game reads unmarked saves as JSON.
It writes `pieces-v1` after the next successful edit.
Unchanged bricks refer to the replay entry that placed them.
If you repaint one, the room keeps both colors so the replay can show the original one.
Deploy a reader that knows both formats before allowing compact writes.
The oldest server that can read both formats is `991de82`.

## Browsing a larger village

Run `pnpm build:site` and then `node bench/village.mjs bench-results/village.json`.
The script uses the built server and a temporary local D1 database.
It adds 0, 4, 40, then 400 finished houses with the same publication date and distinct brick IDs.
At each size it reads four pages, including the boundary with the sample houses.
It checks the order, length and next cursor on every response.
It discards one warmup, reports the median of five requests and saves the individual times and response hashes.
The clock includes the local request through the last byte of text, excluding the assertions and gzip size check.
It excludes browser drawing and internet delays.

On an Apple M4 Pro with 400 homes, the default first page took 107.18 ms at `f883319` and 11.15 ms at `3906899`.
The first house alone took 99.99 ms and 2.12 ms respectively.
All 16 response hashes matched.
For a comparison with an older version, copy this benchmark to its `bench` directory and rebuild the server there.

### Walking down a busy street

After `pnpm build:site`, run `node bench/village.mjs bench-results/walk.json --walk`.
Add `--mixed` to cycle through all 20 other plans instead of repeating the cottage.
For fixed camera comparisons, use `NBR_PICTURES=bench-results/day-night node bench/village.mjs bench-results/frames.json --mixed --still`.
Use a fresh output directory for each version.
The still run uses the browser's reduced motion setting.
Copy the same `bench` directory to an older checkout before making a comparison.

Chrome opens a new context for each layout against a fresh local database.
It records time since navigation at the first animation frame with WebGL draws, samples the JS heap every 60 drawn frames, then visits five neighbors and switches to night.
The next-house timer includes the browser click and two animation frames.
It does not wait for the camera to settle.
The phone uses a 390 by 844 viewport and double pixel density on the same M4 Pro as the 1440 by 900 laptop.

With 400 published homes, these are individual cold runs before and after sharing matching decorations in `44c1528`.
The initial response still includes 20 homes.

| Street | Layout | First draw before and after, ms | Peak sampled JS heap before and after, MiB | Median next before and after, ms |
| --- | --- | --- | --- | --- |
| Cottages | Laptop | 975 to 471 | 156 to 85 | 65 to 66 |
| Cottages | Phone | 988 to 482 | 154 to 84 | 67 to 66 |
| Mixed | Laptop | 1050 to 593 | 172 to 108 | 64 to 66 |
| Mixed | Phone | 1043 to 582 | 175 to 113 | 66 to 65 |

Eight fixed day and night PNGs matched byte for byte across the empty and mixed streets.
Moving snow and the camera made unrestricted recordings differ between runs.

### Check a complete walk

Run `node bench/village.mjs bench-results/tour.json --mixed --tour` after the site build.
It walks through 400 published houses and four samples in both directions.
Each of the 806 moves checks the title and waits for two animation frames before recording the time.
The script waits at each house so the camera can settle before the next tap.
The complete walk takes about 16 minutes.
The samples include decoded listing bytes and outstanding WebGL handles.
Decoded bytes measure how much JSON the browser receives after decompression.
Use the separate response benchmark for gzip sizes.

For a shorter check, use `node bench/village.mjs bench-results/loops.json --mixed --repeat`.
This revisits the same houses four times and checks the buffer count at the first house after each return.
An increase after the second loop can indicate that a mesh left the scene without releasing its buffers.

### Check the railway

Build the site and serve the web build with `pnpm --filter @gingerbread/web exec vite preview --outDir build --port 4173 --strictPort`.
In another terminal, run `node bench/railway.mjs http://127.0.0.1:4173` with Chrome installed.
It loads a completed local stamp book, visits all eight stations four times and compares live WebGL buffer counts.
It counts frames drawn to the visible canvas with reduced motion, at the platform, behind the editor and during a ride.
These counts exclude shadow passes, CSS animation and browser compositing.
They do not measure power consumption.

### Finding the next pair

Run `node bench/book.mjs bench-results/book.json` at ba54646 and again on the current checkout.
The script compares the page and both progress counters for 115,740 states including legacy saves, mixed pair order, duplicate targets and every single removal from every prefix.
Compare the checksum and SHA-256 digest as well as timings.
Both versions produced `90445988edf8b17d1c8ebcb470c182d7568b8c9c4a96c4bf2d94945b574b60fe`.

These are median thread CPU microseconds on the M4 Pro, seven batches after two warmups.
The freshly copied arrays and JSON round trips exercise different string representations.
The 50 complete books per batch alternate which partner starts each pair.

| Work | Before | After |
| --- | ---: | ---: |
| Next page, fresh array near the end | 7.313 | 0.366 |
| Both progress counters | 5.450 | 0.359 |
| Next page after restoring JSON | 6.270 | 0.996 |
| Next page after an undo | 5.707 | 3.127 |
| Apply a placement and project one view | 16.857 | 6.628 |
| Apply 230 moves to finish a house | 1827.260 | 279.840 |

The book checks each pair in either order before using the number of pairs as the page.
A missing earlier brick, decoration or classic house still uses the full lookup.
Room storage, rendering and partner latency are outside these timings.

## Seeing a partner finish a move

Repeat the `hosted build 115` runs above with 0 and 80 ms of added HTTP round trip time.
These fixed measurements used Chrome 158 on an M4 Pro, starting at 5748de2.
The two browser contexts use a real local data channel without the extra delay.
Only HTTP gets the extra wait.
A carrier network can delay both.

| Extra HTTP time | Median to next step in both windows | 95th percentile | Room checks | Check traffic in bytes |
| --- | ---: | ---: | ---: | ---: |
| 0 ms, before | 26.0 ms | 31.2 ms | 262 | 438,035 |
| 0 ms, after | 21.7 ms | 25.6 ms | 257 | 386,593 |
| 80 ms, before | 180.7 ms | 186.4 ms | 266 | 454,223 |
| 80 ms, after | 102.8 ms | 104.9 ms | 265 | 402,510 |

The timer starts at the later placement click and stops when both builders can pick up the next pair.
It leaves out the shared heart and last page.
The hand cue starts a read as the other browser submits its move.
It carries no brick data.
A slow write can still require another check when the hand opens.
Only a reply with the expected piece and builder can skip that check.

The first experiment cut the wait to 103.7 ms with 80 ms added, but check traffic grew to 468,311 bytes.
The room was echoing poses that a connected browser ignores.
The final version omits the old pose and unchanged session ID when the device names its current direct partner.
A different session still receives the normal handshake and the room always passes on fresh clues.
The phone tests delay a real command receipt, close the link during a move and switch apps with a brick in hand.

### Two hands moving at once

Run `NBR_DRAG=1 node bench/run.mjs bench-results/drag.json hosted build 20` after the production build.
Run `node bench/report.mjs bench-results/drag.json` and compare `direct`, `packets`, `play.missingHandSignals` and `play.dragByDevice`.
For the comparison build, keep the runner and install the web and server sources at dd1e891.
The same mouse and touch paths send a pickup, 24 moves, any final alignment and a drop through the real hit test.

The original sent 248,901 bytes over 1,461 direct messages in 20 paired steps.
The shorter messages sent 102,138 bytes over 1,464 messages, a 59.0% reduction in direct application payload.
Both runs showed all 40 pickups and 40 initial drags.
The count excludes encryption and transport headers.
This is one part of a session and excludes room saves, graphics and other downloads.

The pointer crossed seven pixels and the sending browser handed off the first movement in under 1 ms in both directions in the new run.
Median time to the other builder's drag label was 1.5 ms for touch and 61.5 ms for mouse, compared with 2.7 and 67.8 ms before.
These labels capture the update to the model in local Chromium, before the pixels reach a physical phone.
A simultaneous touch can defer delivery to the phone layout, and the size change does not consistently reduce that wait.
In a diagnostic run on the old format with the mouse starting 135 ms later, all 28 drags reached the opposite label within 2.4 ms.
Keep the standard run simultaneous so that this delay stays visible.

## Showing a real piece on the next page

Compare the production `hosted build 115` run above at 94c5f98 and fe29c37.
Use `wire.pieces` for illustrations and `bytes` for the entire session.
Run `pnpm test:e2e images.spec.ts` to block downloads and check the actual color pixels after a quick turn and a reload.

In a Chrome 158 run on an M4 Pro, two fresh players requested 81 pictures that took 297,561 bytes in a full build.
After the change they requested the two opening pictures, or 7,760 bytes.
The full session went from 3,242,529 to 2,955,956 bytes.
Both players still saved all 230 pieces and saw every pickup.
Both browsers together used 51.2% fewer bytes than the median of three original runs at 1f760bb, which was 6,051,837 bytes.

The book renders upcoming pieces with the actual brick models and the existing WebGL context.
It reads the pixels asynchronously and keeps up to 36 pictures, just under 9.5 MiB of pixels per tab.
The game still uses the normal download when someone turns the page before a drawing finishes or when the device cannot read it back.
The printer includes the open page and updates it when a picture is ready.
This lets the book recover from a failed download even when the piece appears only once and neither builder moves.

The first attempt reused the table lighting and had 21 to 23 draw intervals over 20 ms on the phone layout.
Moving those draws into the animation loop still had 18 and 34.
A local trace of the temporary render found a 46 ms draw just for the fireplace.
Temporary models kept compiling the same lighting programs after the previous model left the scene.

The book now reuses one lighting program across its pages.
In another trace the fireplace draw took 5.2 ms and the second heart half took 0.1 ms.
These are timings around the render call, excluding the wait for the pixels.
The production run had ten intervals over 20 ms on the phone layout.
Repeat runs before this change had seven and ten.
The 95th percentile interval was 16.9 ms after the change and 17.2 to 17.5 ms before.
These runs use a desktop GPU with a phone viewport.
They do not establish battery life or frame rates on a phone.

The complete Chrome workloads also cover two other ways for a pair to communicate.
The table uses the median original byte count from three cold runs per connection and one new cold run for each.
Each new run reached the finale with all 230 pieces and saw every pickup.

| Connection | Original bytes | New bytes | Reduction |
| --- | ---: | ---: | ---: |
| Hosted with a direct connection | 6,051,837 | 2,955,956 | 51.2% |
| Hosted with HTTP relay | 8,270,937 | 3,937,455 | 52.4% |
| Socket server | 5,876,514 | 2,595,277 | 55.8% |

The result includes the earlier reductions in room messages, images, audio and acknowledgements.
Only the last change to the book accounts for the difference against 94c5f98.

## Where the builders walk

Run `node bench/paths.mjs` to check the planner in isolation.
The script bundles the game code and tries each pair of pieces on all 115 pages of all 21 plans.
Each pair runs with both builders taking the first turn, each camera side, and both table layouts.
The sweep uses the normal route for every piece, including the two window bricks.
The joint window uses a separate choreography covered by `heartWindowMotion.test.tsx`.

Every 16 ms the script compares the boots and the center of the load with an independent height map of the bricks already on the table.
It allows .56 studs of height tolerance for a foot rising over a single step.
It flags builders less than .62 studs apart after allowing .8 studs of vertical overlap.
It also checks for two ladders on the same stud and a final working height that misses the target course.
For each pair it records the largest difference between how far a brick moved and how far its carrier moved in that interval.

The first planner at `09d9fb8` put a foot inside a wall on 3,906 pairs and a load center inside one on 12,819 pairs.
Copy the current benchmark to that checkout to include the grip measurement.
The 95th percentile of excess travel fell from 1.3972 to .3052 studs after the builders started making room for the load as they turned.
The updated run found zero wall crossings, shared ladder positions, height misses or collisions at that threshold across 19,320 pairs.
There were still 104 close passes within one stud.
The script samples centers and can miss contact between outside edges.
The sweep starts each trip with the loose piece already lifted and both builders departing together.
It does not measure human timing, network delay or graphics performance.
On the same Mac as the browser benchmarks the planner took .0784 ms at the median, .1118 ms at the 95th percentile and 1.83 ms at the slowest sample.

## Frame gaps when the cottage lights up

In both baseline runs each builder saw three long tasks after pickup.
They fell on pages 19, 91 and 115, when the fireplace, heart window and doorstep lit up.
Changing the number of lights made Three link new programs for materials across the table.
The game now keeps the lighting layout stable, skips direct lighting from dark lamps and prepares materials before the player needs them.

Use the current benchmark driver with production builds of `e2b2ffb` and `3858939`.
Run this command from the new checkout after building both as described above.

```sh
node bench/pair.mjs ../ginger-before ../ginger-after bench-results/lights 2 hosted build 115
```

Chrome 158 on an Apple M4 Pro ran the old, new, new and old builds in that order with Node 26.6.0.
The table gives medians of two complete sessions per revision.
The largest gap is the maximum interval between drawing callbacks in each run, measured from the first pickup on each screen.
The touch layout ran on the same Mac.

| Measurement | Laptop before | Laptop after | Touch before | Touch after |
| --- | ---: | ---: | ---: | ---: |
| Largest gap in ms | 181.75 | 22.85 | 180.85 | 26.85 |
| 95th percentile gap in ms | 17.4 | 17.25 | 17.35 | 17.65 |
| Program links after pickup | 333 | 46.5 | 333.5 | 46 |
| Long tasks after pickup | 3 | 0 | 3 | 0 |

`links` counts WebGL program link calls throughout the visit, including the cover if present.
`linksAfterPickup` excludes setup.
`longTasksAfterPickup` counts browser long tasks starting after pickup and is omitted when the browser cannot observe them.
All four sessions saved 230 pieces, reached the finale on both screens and recorded a frame for each of 230 hand signals.
The largest gaps fell by 87.4% and 85.2%.
The median ordinary turn took 21.3 ms compared with 20.65 ms before.
The automated game took 27.45 seconds compared with 27.12 seconds before.
The two players transferred 7,760 bytes of piece illustrations in every run, and total traffic changed by less than 0.1%.
These measurements show fewer visible interruptions at lighting changes.
They do not establish faster typical turns, lower network latency or performance on a physical phone.
