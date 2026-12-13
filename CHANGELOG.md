# Changelog

## v0.36.3

2026-12-12

**Building together**

- Show the current brick when its picture fails to download, even after a quick turn or a return to a saved page.

**Performance**

- Reduce pauses when the fireplace, heart window and doorstep light up during a shared build.
- Prepare the placement guide and upcoming bricks before pickup.
- Record program links and browser long tasks in the [shared build benchmark](docs/performance.md#frame-gaps-when-the-cottage-lights-up).

---

## v0.36.2

2026-12-12

**Performance**

- Load a smaller title, builder portrait and invitation on screens that can use them.
- Keep a single title download on WebKit and retain the WebP artwork on older browsers.

---

## v0.36.1

2026-12-12

**Reliability**

- Check both public listings for private room data, including gifts that have been opened.
- Detect blank scenes on the actual game canvas, including when motion is reduced.
- Keep the two local test servers separate from open games and remove unused code as described in the [audit](docs/code-audit.md).

---

## v0.36.0

2026-12-12

**Village**

- Turn the tracks and ride the Gingerbread Express to deliver eight presents.
- Draw your own line and share a short code so a friend can solve it.
- Ring the bell to meet a neighbor at the gate, then take a photo from the doorstep or inside the house.
- A published picture book keeps the bricks where the builders put them.

**Sound and motion**

- Hear the whistle at departure and follow the train around the bends or watch from above.
- With reduced motion, parcels go straight to the platform and visitors appear at the gate.

**Performance**

- The village sends less data for familiar bricks and releases chimney steam when a house leaves the street.
- The railway draws fewer frames while you think and pauses behind the line editor.

---

## v0.35.2

2026-12-12

**Performance**

- Compare the same game across two revisions and see per-run traffic, waits over 20 ms and missed partner gestures in the [performance scorecard](docs/performance-scorecard.md).
- Test two touchscreens together with the same pickup and drag controls players use.

---

## v0.35.1

2026-12-12

**Village**

- Visit houses beyond the first twenty and walk back to the start.
- If the next houses cannot load, you can try again from the same doorstep.

**Building together**

- Yard decorations rest on the snow, and the top present sits on the stack.

**Sound and motion**

- Changing your reduced motion setting takes effect during a roof lift.

**Performance**

- The street loads four houses at a time and keeps the current one in view as you move on.
- Builders send smaller updates for ordinary placements and reuse collision checks while decorating.

---

## v0.35.0

2026-12-12

**Building together**

- The room can save the house you designed on the table, including a different brick or a turn of your choice.
- The picture book can check earlier steps and rewind both kits together without replaying a late tap.
- You can keep your own design and finish as soon as both people agree, even before the last page.
- Existing invitations keep their original guided steps.

---

## v0.34.0

2026-12-12

**Sound and motion**

- Ruby and Mint walk around the bricks you have placed, step onto low courses and climb ladders for high ones.
- Each builder makes room for the other and shifts the brick around corners before pressing it onto the studs.
- You can see both faces as you lift the heart window.
- When both builders are already up the ladders, the halves snap together without another climb.

**Building together**

- A translucent shape follows your finger while the actual brick stays in the builder's hands.

---

## v0.33.1

2026-12-12

**Performance**

- The book draws upcoming pieces from the same models you pick up, so you can keep turning pages if a picture download fails.

---

## v0.33.0

2026-12-12

**Building together**

- A new invitation offers the second builder a fresh name. Each returning browser opens its own seat.
- Make a one-use link in My builder key before moving to another device. Keep this link private.
- Choose Change builder to leave a mistaken seat in an older house without losing the build.
- The cover remembers the latest house after both players join a new book.

---

## v0.32.19

2026-12-12

**Performance**

- Two players dragging bricks now send smaller messages with the same hand positions.
- Older tabs can still play together while you update.

---

## v0.32.18

2026-12-12

**Building together**

- A direct partner can see your brick land while your phone is still waiting for its receipt.

**Performance**

- A connected pair stops downloading a second copy of the other hand on every room check.

---

## v0.32.17

2026-12-12

**Performance**

- The book finds the next page faster even when you and your partner take turns going first or remove an earlier brick.

---

## v0.32.16

2026-12-12

**Performance**

- Busy streets open faster because neighboring homes can share matching trees, sweets and furniture.
- Each house keeps its own colors and lights.

---

## v0.32.15

2026-12-12

**Building together**

- The play link now sends both builders straight to the room server after its address changed.

---

## v0.32.14

2026-12-12

**Village**

- Visiting a busy village now loads only the houses on the requested page.
- The server rejects malformed page numbers instead of sending visitors to the wrong houses.

---

## v0.32.13

2026-12-12

**Building together**

- The book uses shorter replies for ordinary moves and checks that it has the right house and page before applying them.
- Older browsers still get full room details, as do players who missed a title edit or changed stages.

---

## v0.32.12

2026-12-12

**Performance**

- Phones send the room key once on each move, and the server sends connection settings only when the browser asks for them.
- The server forwards the room's reply without turning it back into text first.

---

## v0.32.11

2026-12-12

**Performance**

- Tests that start after the lights come on now open a finished cottage in one request.
- Test villages go away at the end of each run, and only tests that need a browser start one.

---

## v0.32.10

2026-12-12

**Performance**

- The game stores an unchanged brick once, even when it appears in both the finished house and the replay.
- Repainting a brick preserves its original color in the replay, and older houses switch to smaller saves on their next edit.

---

## v0.32.9

2026-12-12

**Building together**

- A saved house can now open with either the original room data or a compact replay, even if the house plans change later.
- The game leaves an unreadable save in place so that a failed load cannot replace it with a new house.

---

## v0.32.8

2026-12-12

**Sound and motion**

- The first brick now clicks when you take it even if the 3D table is still loading.
- Once the table is ready, the sound follows the brick across the screen.

---

## v0.32.7

2026-12-12

**Performance**

- The browser benchmark now reports how much data the server reads and saves for each house, including retries when builders place bricks together.

---

## v0.32.6

2026-12-12

**Performance**

- The cover, invitation and book now choose pictures that fit your screen, so you can get to the first brick with a smaller download.

**Gallery**

- The album loads small prints of the house plans and keeps the full pictures for close views and dense screens.

---

## v0.32.5

2026-12-12

**Building together**

- When a direct connection is unavailable, picking up a brick now sends the first hand position immediately.
- Fast taps keep their lift and release in order while an earlier update finishes.
- Stale pickups expire so an old gesture cannot play after a long stall.

**Performance**

- The build report counts pickups that reach your partner before the placement click and those that last through a drawn frame.

---

## v0.32.4

2026-12-12

**Sound and motion**

- The original brick recordings use 56 percent fewer bytes on phones and laptops that decode FLAC.
- A browser that cannot play FLAC still gets the original WAV.

**Performance**

- The cover now waits for your first interaction to fetch the recording, and muted games skip it.
- Opening a saved house starts loading sounds as the room opens so your first pickup can play.

---

## v0.32.3

2026-12-12

**Building together**

- An interrupted replay keeps your partner's moves available when you come back, even if the connection was still open.

**Performance**

- A move now confirms the pieces you already saw with the same save.
- If you stop building or leave the tab, the game sends one last confirmation.

---

## v0.32.2

2026-12-12

**Building together**

- Two pieces can no longer claim the same place in a replay.
- A slow join, a failed save, or a late reply can no longer replace a newer change to your house.

**Performance**

- Returning room updates now carry the missing moves instead of every brick you have already placed.
- If a connection misses an event, the browser requests the full house before it continues.

---

## v0.32.1

2026-12-12

**Performance**

- You can now measure every page of a two-player build, including what each builder sees when the other picks up a piece.
- You can compare the bytes, loading times, and frame intervals of the same session across network modes.

---

## v0.32.0

2026-12-12

**Village**

- Open Our town to see the homes you have built around the Christmas tree.
- Meet a new animal in each neighborhood and watch the train circle the village after you finish Midnight Express.

**Gallery**

- Choose your next house within a neighborhood and finish all its homes to open the next level.
- Your browser keeps the plans you unlocked before this update.

**Building together**

- Start with a guided cottage, then match pictures and solve clues on selected pages of later books.
- Help your partner by highlighting their piece and revealing its name.

**Homecoming**

- Watch the finished house grow in placement order, with waiting time left out.
- Pause, scrub or replay the build and save a silent video in browsers that support recording.

**Sound and motion**

- Each finished house adds a note to your town's tune and lights up when its note plays.
- Reduced motion keeps the map still and starts the timelapse paused.

---

## v0.31.0

2026-12-12

**House plans**

- You can build 20 more houses after Hearth Cottage, including a working windmill, a steam engine, a giant teapot, and a hot air balloon.
- Each house has its own parquet pattern, street front, and roof.

**Gallery**

- Open House plans to turn any of the 21 models by dragging or pressing the left and right arrow keys.
- Finish a house together to open the next plan in each builder's browser.
- Reopening a finished room restores its unlock on a new device.

**Building together**

- You can join a friend's invitation even if you have not reached their plan yet.
- Finish both sides of the walls and eaves to see your house change, then place both rooftop gumdrops to reveal its main attraction.

**Village**

- Visitors can see the plan you built when you choose to display your house in the village.

**Sound and motion**

- Look for turning sails, a floating bee, a swinging seat, and other moving details.
- Your device's reduced motion preference keeps these parts still.

**Homecoming**

- Taller roofs now fit in the walk home and the postcard.
- Choose Next house at the door to see what you opened together.
