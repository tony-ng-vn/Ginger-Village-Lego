# Gingerbread Village performance scorecard

This checkpoint compares the original game at [1f760bb](https://github.com/tony-ng-vn/Ginger-Village-Lego/commit/1f760bb) with [0817bfa](https://github.com/tony-ng-vn/Ginger-Village-Lego/commit/0817bfa).
Both players started cold, opened separate browser contexts, built the same cottage and reached the lights.
The runner checked the server's saved brick count after every game.

| Goal | Result at this checkpoint |
| --- | --- |
| Cut full build traffic in half | Passed on local Chrome with a direct peer, relay and socket. Short visits cost more per step. |
| Cut common waits in half | Mixed. Some slow turns improved by more than half. Typical turns missed the target. |
| Reduce latency by 80% | Open. With 80 ms of added HTTP delay the median direct turn fell 43%. |
| Make individual operations 20 times faster | Met for specific server responses and lookups. The whole game has a different cost. |
| Keep the partner's hands in view | Direct and socket builds saw every pickup in the standard run. Brief relay pickups can still be missed. |

[Repeat the comparison](performance.md#running-the-same-game-twice) or check the [individual runs](performance-runs.csv) and [individual cold pages](performance-pages.csv).
The [code and test audit](code-audit.md) records what changed and what the tests protect.
The [NBR pull requests](https://github.com/tony-ng-vn/Ginger-Village-Lego/pulls?q=is%3Apr+is%3Amerged+NBR+in%3Atitle) separate the changes.

## What went over the wire

Summing all 21 measured workloads per revision gives 140,302,160 bytes before and 74,713,455 after, a reduction of 46.75%.
That leaves 4,562,375 bytes to remove for a 50% reduction in this fixed mix.
The recorded request count fell from 18,305 to 12,089.
The table gives median bytes per workload, including both players, initial assets, requests, replies and hand data.

| Workload | Before | After | Fewer bytes |
| --- | ---: | ---: | ---: |
| Direct | 6,042,790 | 2,977,535 | 50.7% |
| Relay | 8,238,343 | 4,014,311 | 51.3% |
| Socket | 5,896,830 | 2,597,867 | 55.9% |
| Direct +80 ms | 6,095,566 | 2,995,686 | 50.9% |
| Relay +80 ms | 8,319,479 | 3,921,752 | 52.9% |
| Relay WebKit 10 | 3,134,722 | 2,352,409 | 25% |
| Cold pages | 8,958,446 | 6,038,316 | 32.6% |

A full game has 115 rounds and 230 bricks.
The short WebKit run has 10 rounds and 20 bricks.
The cold pages test opens the cover, album, town and village on both layouts with eight empty caches.
These samples have different weights in real use.
Use a production visit distribution before projecting a monthly bandwidth saving.

The biggest direct-session costs were the room checks, commands and book illustrations.
The same three groups fell from 1,102,407 to 417,691 bytes, 1,023,601 to 344,443 bytes and 655,743 to 7,760 bytes respectively.
The relay still used 1,473,935 bytes for room checks on the local network.
On the socket server, the connection itself fell from 848,927 to 78,791 bytes.
Transfers of the Three.js core and valley illustration still took about 663 KB combined across the two cold browser contexts.
The small invitation card and the full welcome scene use different image sizes on different devices.

The local proxy counts HTTP/1.1 bytes in both directions with gzip, upgraded socket bytes and application messages sent by each direct peer.
The count excludes the final verification request, encryption, network headers below HTTP, peer setup, retransmissions and traffic internal to the hosting provider.
[Storage measurements](performance.md#measuring-saves-on-the-server) are separate.

## What players waited for

All pairs read from the original to the newer game.
Times are in milliseconds.
A normal turn starts at the later of the two placement clicks and ends when both builders can take their next piece.
The normal turn excludes the heart and final lights on pages 91 and 115.
Build time includes both celebrations, automated browser input and the runner's checks for a partner's hand.
It does not estimate how long two people take to solve the book.

| Workload | Median turn | 95th percentile turn | Median reduction | Join to both live | Missed pickups | Build time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Direct | 26.1 to 22.2 | 134.9 to 89.9 | 14.9% | 575.4 to 530.8 | 0 to 0 | 32378.2 to 30278.3 |
| Relay | 50.8 to 40.4 | 172.1 to 77.7 | 20.5% | 211.9 to 407.4 | 66 to 1 | 37883 to 35573.6 |
| Socket | 19.2 to 18.9 | 20.6 to 19.9 | 1.6% | 23.9 to 23.8 | 0 to 0 | 27835.8 to 28005.6 |
| Direct +80 ms | 181.8 to 103.6 | 242.6 to 108.4 | 43% | 416.3 to 410.7 | 0 to 0 | 48487.3 to 45382.6 |
| Relay +80 ms | 135.1 to 170.6 | 180.9 to 176.5 | -26.3% | 299.6 to 328.1 | 106 to 1 | 46846.8 to 46460.5 |
| Relay WebKit 10 | 54 to 38 | 96 to 76 | 29.6% | 48 to 421 | 11 to 5 | 1970 to 1736 |

The slow HTTP relay is a regression worth isolating.
Its median turn took 35.5 ms longer even though fewer pickups went missing.
An early lift can occupy the connection while a save is in progress.
A delayed release can postpone the read that brings back the partner's saved brick.
Across all 3,510 pickups per revision, missed hand indicators fell from 542 to 19.

A browser can miss a short lift even when the brick eventually reaches the correct place.
Partner delay covers observed signals only.
The frame column counts pickups whose partner indicator lasted across at least one observed WebGL draw callback.
It does not prove that a physical display presented a frame.

| Workload | Lift | Target ready | Partner sees pickup | Partner 95th percentile | Pickups across a frame | Click to target clearing |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Direct | 0.5 to 0.5 | 18 to 18.1 | 0.8 to 0.9 | 2.5 to 5.1 | 230 to 230 | 18.8 to 19.2 |
| Relay | 0.6 to 0.5 | 17.7 to 18.6 | 86.7 to 59.3 | 216.3 to 94.4 | 164 to 229 | 19.8 to 19 |
| Socket | 0.5 to 0.5 | 18.2 to 18.5 | 2.4 to 2.8 | 9.3 to 10.7 | 230 to 230 | 19.9 to 19.7 |
| Direct +80 ms | 0.5 to 0.5 | 17.9 to 18.1 | 1.4 to 0.9 | 11.9 to 11.3 | 230 to 230 | 93.8 to 91.8 |
| Relay +80 ms | 0.5 to 0.5 | 18.2 to 18.5 | 158.6 to 149.5 | 195.6 to 169.2 | 124 to 229 | 92.1 to 90.5 |
| Relay WebKit 10 | 1 to 1 | 4 to 5 | 45 to 40 | 188 to 93 | 9 to 15 | 17 to 17 |

## Two touchscreens

A separate smoke test ran with `NBR_PHONES=1`.
It verified that the browser dispatched touch input to both books on every page.
These are single runs excluded from the three-run comparisons.

| Workload | Bytes before | Bytes after | Missed hands before and after | Median to partner before and after |
| --- | ---: | ---: | ---: | ---: |
| Direct, 115 pages | 5,993,543 | 3,098,461 | 0 to 0 | 18.7 to 2.4 ms |
| Relay, WebKit, 10 pages | 3,141,995 | 2,449,565 | 11 to 7 | 49 to 32 ms |

Five additional rounds with `NBR_DRAG=1` verified the two simultaneous touch drags.
Both versions saved ten bricks and showed all ten pickups.
The 115-page direct run transferred 48.3% fewer bytes, short of the goal.
The median turn barely changed from 27 to 26.9 ms.
The full interaction took 28.8 seconds before and 30.4 seconds after.

## What crossed 20 ms

The figures are median counts per run, not durations.
Normal turns count 113 opportunities in a complete house.
Lift targets and saves have up to 230 opportunities.
The partner column counts only observed signals, so read it with missed pickups above.
The frame columns count intervals between draws after the first pickup.
A slower session may include more frames.

| Workload | Normal turns | Target ready | Partner pickup | Worker command | Laptop frames | Touch frames |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Direct | 112 to 113 | 13 to 13 | 3 to 1 | 24 to 18 | 24 to 19 | 21 to 22 |
| Relay | 105 to 112 | 29 to 38 | 164 to 229 | 64 to 16 | 43 to 25 | 48 to 24 |
| Socket | 13 to 5 | 12 to 22 | 1 to 2 | 17 to 4 | 10 to 11 | 11 to 9 |
| Direct +80 ms | 113 to 113 | 10 to 5 | 1 to 0 | 14 to 0 | 10 to 5 | 20 to 8 |
| Relay +80 ms | 113 to 113 | 11 to 11 | 124 to 229 | 4 to 2 | 8 to 4 | 10 to 5 |
| Relay WebKit 10 | 10 to 10 | 2 to 2 | 9 to 14 | 3 to 1 | 9 to 11 | 13 to 9 |

The two revisions both check for an absent partner every 460 ms in the hosted game.
The join delay depends on where the second player arrives inside that interval.
The direct channel carries hand motion, while the server still confirms each placement.
The target button mounts through the 3D scene, which adds a frame even with a fast room.
The socket case isolates that wait because it does not depend on a scheduled HTTP check.
The worker column includes local storage work and processing, without the artificial HTTP delay.
Individual stalls vary across runs.
Use the raw traces for ordering and the CSV for per-run outliers.

Frame stalls cluster around pages 19, 91 and 115.
In the newer game, the longest frame gaps around these events were 184, 499 and 288 ms.
The worst heart-window frame overlapped a 498 ms browser task on the touch layout.
The peak local worker time on that step was 53 ms.
The intentional pause to celebrate the heart is counted separately from missed draws.

## Cold pages

First paint is the browser's first contentful paint.
First draw is the first animation callback after the probe observes connected WebGL drawing.
Neither timing promises that input, textures and sound are all ready.
The longest browser task comes from the Long Tasks API, which only observes tasks of at least 50 ms.
The final column shows the median number of drawing calls per frame.

| Page | First paint | First draw | Longest task | 95th percentile frame | Draw calls |
| --- | ---: | ---: | ---: | ---: | ---: |
| cover on Laptop | 192 to 164 | 262.6 to 243.1 | 98 to 85 | 17.6 to 17.5 | 28 to 28 |
| cover on Phone | 148 to 140 | 227.9 to 219.6 | 91 to 83 | 17.4 to 17.5 | 28 to 28 |
| plans on Laptop | 184 to 152 | 387.4 to 347.7 | 107 to 107 | 17.5 to 17.3 | 203 to 203 |
| plans on Phone | 152 to 140 | 353.2 to 330.6 | 92 to 91 | 17.2 to 17.4 | 203 to 203 |
| town on Laptop | 148 to 132 | 231.8 to 218.5 | 92 to 82 | 17.2 to 17.3 | 10 to 10 |
| town on Phone | 144 to 128 | 232.9 to 221 | 93 to 81 | 16.8 to 17.1 | 10 to 10 |
| village on Laptop | 132 to 132 | 485.6 to 426.9 | 178 to 120 | 17.3 to 17.1 | 181 to 181 |
| village on Phone | 140 to 128 | 480.1 to 403.8 | 175 to 114 | 17.5 to 17.3 | 158 to 158 |

The village still takes hundreds of milliseconds to draw even at the default street size.
These tests use the normal display pacing.
A 240 Hz budget allows about 4.17 ms per presented frame.
This run does not establish 240 FPS on this Mac or on a phone.

## Where a large speedup was real

These are separate experiments with their own baselines and validation.

- [Writing a late reply](performance.md#checking-the-cost-of-one-reply) fell from 72.75 to 0.61 microseconds, about 119 times faster.
  Encoding and reading together fell from 163.44 to 7.34 microseconds, about 22 times faster.
- [Finding one home among 400](performance.md#browsing-a-larger-village) fell from 99.99 to 2.12 ms in a local worker.
  The full default page has to return more data.
- [Finding the next pair](performance.md#finding-the-next-pair) used the same 115,740 states and checked the resulting page and kit counters.
- [Saving a house](performance.md#testing-simultaneous-saves) moved from 33,528,530 to 1,577,449 room-object bytes in the concurrent case.
  This measures the change in volume.

## Test conditions

Each comparison uses three runs per revision, alternating which version goes first.
Each entry is the median of the per-run statistics, including the 95th percentile columns.
The runs used an Apple M4 Pro, macOS arm64, Node 26.6.0, Chrome 158.0.8127.109 and Playwright WebKit 27.2.
The laptop viewport was 1440 by 900.
The 390 by 844 touch viewport used double pixel density and the same host hardware.
The 80 ms profile adds 40 ms on each side of the HTTP handler and leaves direct messages and socket delivery local.
No bandwidth cap, packet loss or real cellular radio was simulated.
Small differences and the noisy tails need additional runs and real-device checks.
The pinned comparison measures the original guided cottage.
A new play mode needs its own matched workload.
