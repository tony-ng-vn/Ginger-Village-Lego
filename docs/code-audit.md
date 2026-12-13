# Code and regression test audit

The review started at [0817bfa](https://github.com/tony-ng-vn/Ginger-Village-Lego/commit/0817bfa).
The [game measurements](performance-scorecard.md) use the same revision for their first checkpoint.

## Scope

Six local workers split the tracked files into independent searches for unused declarations, assets, repeated application code, repeated test code, assertions and runtime callbacks.
The inventory included 163 non-test scripts, 89 test and helper scripts and 296 media files occupying 4,486,113 bytes.
TypeScript resolved 569 exports across 234 TypeScript and TSX files.
The searches included the game, room server, shared domain, test infrastructure and benchmark scripts.
The runtime scan found 35 uses of the render loop, 23 layout effects and 13 direct fetch sites.
One call site can execute on every animation frame or every room update.
Timing and traffic come from the browser and server traces, separately from these counts.

These searches identify candidates for review.
A module can be imported from JavaScript, registered in a configuration file, looked up by an asset key or reached by a saved room.
A test with a similar setup can cover a different failure.

The original browser suite assumed that the web server and the API always listened on ports 5173 and 8787.
An independent session using the same ports exposed the risk of testing against the wrong game.
The test runner now refuses to reuse a running server and both privacy checks use the current game's origin.

## Rechecking the railway and photo tour

The village update in [pull request 67](https://github.com/tony-ng-vn/Ginger-Village-Lego/pull/67) landed during the audit.
It independently shared house fixtures, removed four unused locals and disabled reactions during their cooldown.
The combined pass keeps those changes, tests the next tap without a fixed delay and checks both formats of the public listing.

The second scan at [d77db0f](https://github.com/tony-ng-vn/Ginger-Village-Lego/commit/d77db0f) covered 182 non-test scripts and 96 test or helper scripts.
It found no unused locals among 255 TypeScript and TSX files.
Of 611 exports, the only two without a reference in TypeScript were the benchmark constant and worker binding described below.
The two remaining repeated test fragments set up different timing scenarios for direct connections and paired phones.
The two cases without an assertion call were a setup hook and a snowbank test that throws on any covered footprint among 3,600 positions.
The application matches were the mirrored mitten meshes, similar but differently trimmed walls, the two name forms and the two private data shapes.
The forms use different recovery paths when room creation or joining fails.

## What changed

| Finding | Decision | Check |
| --- | --- | --- |
| Two copies of the public house projection | Remove the copy used only by tests. Check the actual publication, both listings and detail replies. | Deliberately add an events field in a temporary copy. The old test passes. The replacement fails and passes again when the field is removed. |
| Separate reaction counter with no callers outside tests | Exercise both buttons in the village and check the persisted count on a later read. | The worker tests also cover invalid requests and rate limits. |
| Replay example built from repeated command literals | Use the same setup as other house tests. Assert all brick fields before rewind and after replay. | Place, remove, replace, add a surprise, deliver overlapping events and acknowledge. |
| Tests checking a list of supported file types by value | Call the file type validator with accepted and rejected formats. | Keep the upload integration tests for content types, limits and invalid fields. |
| Five unused request interfaces | Check the browser payloads against the shared types, including the sequence used to confirm replay and the room revision. | Type checking rejects a misspelled request field. The room still assigns the placement time. |
| A blank canvas could pass the scene check | Sample the displayed canvas against a plain backdrop with a live WebGL context. Remove the fixed half-second delay. | Run blank, flat, still and animated canvases under a colorful overlay in Chrome and WebKit. |
| Duplicated setup in phone, sound and drag tests | Share how the room is stalled, how audio becomes unavailable and how a drag begins. Keep the distinct outcomes. | Check a real release at each of the center and outer studs and assert one placement per drag. |
| A fixed delay between the doorbell and sparkle buttons | A tap could disappear while the controls looked ready. Keep the cooldown state from the village update. | The browser must be able to click the next available button and see the saved counter change. |
| Four unused locals and a redundant error adapter | Keep the cleanup, delete the adapter and enforce unused local and parameter checks across the workspace. | Run `pnpm typecheck`. |

The original token scan identified five repeated fragments in tests and five in application code at the threshold of 60 consecutive matching tokens over at least five lines.
It found no identical complete test bodies.
The one apparent body without an assertion was a setup hook.

## What stayed and why

- `VALID_ROTATIONS` is used by the JavaScript remix benchmark.
- `PlotRoom` is a worker binding.
- `verifyBook` covers physical placement independent of guided targets.
- The stage and kit helpers are used by tests across all three packages.
- The texture cache cleanup releases graphics resources between tests.
- The shared database state and the builder's view list their fields separately so adding a private field cannot automatically expose it.
- Two copies of the same roof illustration have distinct URLs for existing books.
  They are candidates for a shared file on the wire.
- Timeout tests deliberately cover offline recovery, delayed acknowledgements and late duplicate sounds.
  Removing those observation windows would allow a second sound to escape detection.
- The tests for repeated moves over a socket, a direct channel and HTTP cover different orderings of a save, a broadcast and a lost reply.

## Repeat the checks

Run `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm build:site` and `pnpm build:vercel` from the repository root.
Run both `GINGER_HOSTED=1 pnpm test:e2e` and `pnpm test:e2e` with the local test ports free.
The room tests use isolated local data.
If the game is running locally, prefix either browser command with `GINGER_TEST_PORT=5284` to isolate both servers.
Keep test mutations out of published builds.
For browser timing, run the [paired benchmark](performance.md#running-the-same-game-twice) separately from the test suite.
