# Gingerbread Village: Specification

A cozy, pixelated 3D Christmas web experience where two people anywhere on earth connect to assemble a modular gingerbread **House** together, tuck personal **Surprises** inside, and optionally display their creation in a shared snowy **Village**.

This specification synthesizes the domain vocabulary in `GLOSSARY.md` and the settled architectural decisions in `docs/adr/0001-opt-in-village-private-surprises.md`, `docs/adr/0002-zero-login-pair-links.md`, `docs/adr/0003-balanced-asymmetric-kits.md`, and `docs/adr/0004-cloudflare-do-d1-r2-backend.md`. All canonical terms (**Village**, **Plot**, **Pair**, **Builder**, **Visitor**, **Pair Link**, **House**, **Stage**, **Kit**, **Brick**, **Surprise**, **Replay**, **Free Remix**, **Solo Demo**) follow `GLOSSARY.md` strictly.

## Problem Statement

Distance, busy holiday schedules, and mismatched time zones make it hard for two friends, partners, or family members to share a hands-on Christmas ritual together. Traditional holiday messages feel fleeting, while existing 3D creation apps and multiplayer games introduce high friction: account signups, software downloads, disorienting free-roam 3D cameras, punishing physics, or open creation tools where one person ends up doing everything alone.

People want a warm, lightweight holiday activity that works directly in any desktop or mobile browser, feels tactile and genuinely cooperative whether played live together or asynchronously over a few days, and keeps personal Christmas keepsakes private even when they are proud to show off their finished **House**.

## Solution

**Gingerbread Village** is a browser-first, chunky LEGO-style 3D diorama experience designed around two-person connection and Christmas warmth:

1. **Welcoming Snowy Village (`ADR 0001`)**: Opening the site lands **Visitors** directly in the snowy **Village**, seeded from day one with handcrafted sample **Houses** so it feels alive immediately. **Visitors** can orbit any published **House**, toggle Day and Cozy Night lighting, and send safe preset reactions (ringing the doorbell or tossing snow sparkles) with no free-text public comments.
2. **Private Plots and Pair-Only Surprises (`ADR 0001`)**: Clicking "Start a House" creates a private **Plot** invisible in the **Village** by default. Only when the **Pair** explicitly opts in to display it does their **House** appear in the **Village**. **Surprises** remain strictly **Pair**-only even after a **Plot** is displayed publicly.
3. **Zero-Login Pair Links (`ADR 0002`)**: No accounts, emails, or passwords. The creator picks a nickname, claims Slot 1 (Kit A), and gets a private **Pair Link** with effortless copy and save controls. Their partner opens the **Pair Link**, picks a nickname, and claims Slot 2 (Kit B) in seconds on desktop or mobile.
4. **Balanced Split Kits Across 4 Guided Stages (`ADR 0003`)**: Each **House** is assembled through 4 guided **Stages** (~10 to 15 minutes live, or 2 to 4 async visits) using magnetic snap-grid **Bricks**, visual blueprint ghost outlines that require picking and rotating the right **Brick** to match orientation, cozy tactile "baking juice" (icing squish, crumb puffs, bouncy settle), and zero structural collapse physics. Each **Stage** splits both gingerbread structure and candy/decor **Bricks** evenly across Kit A and Kit B. Both **Builders** place their own **Kits** in parallel, and a **Stage** cannot advance until both halves are complete.
5. **Hybrid Live + Async Co-Play**: When both **Builders** visit together, real-time **Plot** sync shows floating pixelated mittens/avatars, live **Brick** pickup/rotation/snap, spot pings ("put one here!"), and festive emotes. When a **Builder** returns asynchronously after their partner placed **Bricks**, a short stop-motion **Replay** animates the newly snapped **Bricks** alongside glowing clues for newly hidden **Surprises**.
6. **Ergonomic Diorama View and Lift-off Roof**: A locked 360-degree diorama turntable orbit and smooth zoom prevent non-gamers from getting lost underground or inside walls. A one-tap **Lift-off Roof** cutaway exposes the warm interior for furnishing and hiding or hunting **Surprises**.
7. **Wrapped Surprises**: Either **Builder** can tuck **Surprises** (a short personal note plus an optional single client-compressed photo) into cozy vessels (photo frames, folded letters, wrapped keepsake boxes, mailbox notes) inside or outside the **House**, optionally marking them "keep sealed until Lights On" so they unlock at the Stage 4 **Cozy Night** finale.
8. **Stage 4 Finale, Free Remix, and Solo Demo**: Finishing Stage 4 triggers a celebratory **Cozy Night** light-up finale, unlocks **Free Remix** (full access to extra **Bricks**, candy color swaps, and additional **Surprises**), and offers a one-click toggle to display the **House** in the **Village**. A dedicated one-click **"Try Solo Demo"** button launches an isolated temporary **Plot** with a Kit A / Kit B switcher so solo **Visitors** and Guildmas judges can experience the full 4-**Stage** flow without weakening real two-**Builder** **Plots**.

## User Stories

### Village Browsing and Visitor Experience

1. As a **Visitor**, I want to land directly in the snowy **Village** with handcrafted sample **Houses** already visible, so that the experience feels festive and alive from my very first second.
2. As a **Visitor**, I want to orbit 360 degrees around any published **House** and zoom smoothly using mouse, trackpad, or touch without ever clipping underground or inside walls, so that inspecting **Houses** feels effortless even if I never play 3D games.
3. As a **Visitor**, I want to toggle Day and Cozy Night lighting in the **Village**, so that I can admire both crisp snowy daylight textures and warm amber windows, fireplace glow, and twinkling fairy lights.
4. As a **Visitor**, I want to trigger safe preset reactions on a published **House** (such as ringing the doorbell or tossing snow sparkles) and see immediate cozy feedback, so that I can appreciate a **Pair**'s craft without any free-text comment clutter or moderation risk.
5. As a **Visitor**, I want a published **House** to remain read-only and never expose the **Pair**'s private **Surprises**, so that browsing the **Village** respects every **Pair**'s privacy boundary.

### Zero-Login Plot Creation and Pair Link Onboarding

6. As a **Visitor**, I want to click "Start a House", pick a nickname, and immediately claim Slot 1 (Kit A) on a fresh private **Plot** without signing up or entering an email or password, so that I can start building in seconds.
7. As a **Builder**, I want effortless one-tap copy, mobile share, and clear save-link prompts for my **Pair Link**, so that neither my partner nor I accidentally lose the URL to our keepsake **Plot**.
8. As a **Builder** receiving a **Pair Link**, I want to open it on desktop or mobile, see my partner's nickname, pick my own nickname, and immediately claim Slot 2 (Kit B), so that joining feels as warm and frictionless as opening a holiday card.
9. As a returning **Builder**, I want reopening my **Pair Link** on my usual browser to drop me straight back into my claimed slot, and reopening it on a new device to let me choose between the two existing **Builder** slots without ever creating a third slot, so that switching between phone and laptop never locks me out.

### Guided 4-Stage Building and Balanced Split Kits

10. As a **Builder**, I want to see visual blueprint ghost outlines for the current **Stage** with clear visual distinction between my **Kit**'s targets and my partner's **Kit**'s targets, so that I always know what I can place and what my partner is bringing.
11. As a **Builder**, I want to pick a **Brick** from my **Kit**, rotate it to match the ghost outline's orientation, and snap it magnetically into place with cozy baking feedback (icing squish, crumb puffs, bouncy settle), so that assembly feels tactile and playful rather than mindless clicking.
12. As a **Builder**, I want my **Kit** in every **Stage** to include an even mix of gingerbread structure and colorful candy/decor **Bricks**, so that both my partner and I get equally fun work instead of one person getting stuck with plain walls.
13. As a **Builder**, I want to place my **Kit**'s **Bricks** in parallel at my own pace (live or asynchronously) while seeing clear dual-half progress for both **Kits**, so that I am never stuck waiting for a turn.
14. As a **Pair**, we want a real **Plot** to forbid advancing to the next **Stage** (or finishing the **House**) until both Kit A and Kit B halves for the current **Stage** are 100% placed, so that our **House** genuinely requires both of us to finish.
15. As a **Builder**, I want to progress through all 4 guided **Stages** (Stage 1: Foundation, Floor & Cozy Interior; Stage 2: Gingerbread Walls, Windows & Door; Stage 3: Roof, Chimney & Piped Icing; Stage 4: Candy, Fairy Lights & Snowy Yard) with zero gravity or collapse failures, so that building stays relaxing and joyful.
16. As a **Builder**, I want to pick up, rotate, or remove a **Brick** I placed without toppling nearby **Bricks**, so that fixing a mistake feels effortless.

### 3D Camera Ergonomics and Lift-off Roof

17. As a **Builder** on either desktop or mobile, I want a locked 360-degree diorama turntable camera with smooth zoom and comfortable touch targets, so that I can comfortably snap **Bricks** from any angle without fighting camera controls.
18. As a **Builder**, I want a one-tap **Lift-off Roof** button that cleanly lifts away the roof layer to expose the warm interior, so that I can furnish inside the **House** and hide or hunt for interior **Surprises** with zero camera wrestling.

### Hybrid Live + Async Co-Play and Replay

19. As a **Builder** visiting at the same time as my partner, I want to see their floating pixelated mittens/avatar, live **Brick** pickup/rotation/snap, spot pings ("put one here!"), and festive emotes in real time, so that it feels like sitting across the kitchen table building together.
20. As a **Builder** returning asynchronously after my partner placed **Bricks** while I was away, I want a short stop-motion **Replay** to animate their newly snapped **Bricks** in order alongside glowing clues for any newly hidden **Surprises**, so that async co-play feels alive and delightful.
21. As a returning **Builder**, I want to be able to skip an active **Replay** or re-watch it once during my visit, and never see the same old **Replay** re-trigger on future visits once acknowledged, so that returning stays brisk and never repetitive.

### Wrapped Surprises and Privacy

22. As a **Builder**, I want to place **Surprises** inside or outside our **House** using cozy vessels (photo frames, folded letters, wrapped keepsake boxes, or mailbox notes), each holding a short personal note and an optional single photo compressed automatically on my device before upload, so that our **House** carries real shared memories without slow uploads.
23. As a **Builder**, I want an optional "keep sealed until Lights On" toggle when placing a **Surprise**, so that I can hold a special Christmas reveal until the Stage 4 **Cozy Night** finale.
24. As a **Builder**, I want any **Surprise** my partner hid to appear to me as a shimmering wrapped object that I hunt down using turntable orbit and **Lift-off Roof**, then click or tap to unwrap with a sparkle chime, revealing their note and photo (or a clear "Sealed until Lights On" message if held for the finale).
25. As a **Builder**, I want to edit or remove a **Surprise** I placed before my partner unwraps it, and keep unwrapped **Surprises** reopenable on our **Plot** afterward as lasting Christmas keepsakes.

### Stage 4 Finale, Free Remix, and Opt-in Village Publishing

26. As a **Pair**, we want snapping the final Stage 4 **Bricks** to trigger a celebratory **Cozy Night** light-up finale (glowing warm amber windows, flickering fireplace, twinkling fairy lights), automatically unseal any "keep sealed until Lights On" **Surprises**, and unlock **Free Remix**, so that completing the guided **House** feels like an unforgettable holiday moment.
27. As a **Pair** in **Free Remix**, we want unrestricted access for both **Builders** to extra **Bricks**, candy color swaps, and additional **Surprises**, so that we can keep customizing and embellishing our **House** together.
28. As a **Pair**, we want a one-click "Display in **Village**" toggle offered after Stage 4 (and adjustable anytime afterward to publish or unpublish), with clear reassurance that our **Surprises** remain strictly private to our **Pair Link** even when the **House** is public, so that we can proudly share our creation safely.

### Audio, Accessibility, and Solo Demo

29. As a **Visitor** or **Builder**, I want toggleable soft winter music-box ambience and subtle tactile sound effects (crisp LEGO snap, icing squish, unwrap sparkle chime), while keeping every cue visually clear when muted, so that I can enjoy **Gingerbread Village** with sound on or off anywhere.
30. As a solo **Visitor** or Guildmas judge, I want a dedicated one-click **"Try Solo Demo"** button in the **Village** that opens an isolated temporary **Plot** with a Kit A / Kit B toggle, so that I can experience all 4 guided **Stages**, **Lift-off Roof**, **Surprise** unwrapping, and the **Cozy Night** finale solo without weakening real two-**Builder** **Plots**.

## Implementation Decisions

### 1. Domain Core and State Machine

Isolate all **Plot**, **Stage**, **Kit**, **Surprise**, and **Replay** rules in a pure TypeScript domain module with zero DOM, Three.js, or network dependencies. Both the client (for immediate optimistic validation and **Solo Demo**) and the server (as the authoritative enforcer for real **Plots**) run the exact same domain transition rules.

#### Guided Stages and Balanced Split Kits (`ADR 0003`)

Every **House** follows 4 fixed guided **Stages** designed to take roughly 10 to 15 minutes live (or 2 to 4 short async visits), followed by **Free Remix**:

| Stage | Theme | Core Contents |
| --- | --- | --- |
| Stage 1 | Foundation, Floor & Cozy Interior | Gingerbread baseplate/floor, cozy rug, hearth fireplace, mini Christmas tree, warm interior accents |
| Stage 2 | Gingerbread Walls, Windows & Door | Baked gingerbread walls, paned amber windows, framed front door, frosting trim, exterior sill candy |
| Stage 3 | Roof, Chimney & Piped Icing | Sloped gingerbread roof slabs (`roof` layer), brick chimney, scalloped piped icing ridges, rooftop gumdrops |
| Stage 4 | Candy, Fairy Lights & Snowy Yard | Peppermint canes, gumdrop border, glowing eaves fairy lights, snowy yard props (mailbox, snowman, pines) |
| **Free Remix** | Open Decorating | All **Bricks** unlocked for both **Builders**, candy color swaps, extra yard/interior props, unlimited extra **Surprises** |

Conceptual domain types capturing the core invariants:

```ts
type BuilderSlot = 'A' | 'B';
type StageNumber = 1 | 2 | 3 | 4;
type PlotMode = 'guided' | 'free_remix';
type RotationDeg = 0 | 90 | 180 | 270;
type BrickLayer = 'base' | 'interior' | 'walls' | 'roof' | 'exterior';
type BrickCategory = 'structure' | 'decor';

interface BlueprintTarget {
  targetId: string;
  stage: StageNumber;
  kit: BuilderSlot;
  category: BrickCategory;
  layer: BrickLayer;
  brickKind: string;
  grid: { x: number; y: number; z: number };
  requiredRotation: RotationDeg;
  rotationSymmetry: 1 | 2 | 4; // 1 = exact, 2 = 180-deg match, 4 = any yaw
}

interface PlacedBrick {
  brickId: string;
  targetId: string | null; // non-null during guided Stages, null for Free Remix additions
  brickKind: string;
  layer: BrickLayer;
  grid: { x: number; y: number; z: number };
  rotation: RotationDeg;
  colorVariant: string;
  placedBy: BuilderSlot;
  placedAtSeq: number;
}
```

Core domain invariants enforced on every command:

- **Balanced Split Kit invariant**: For every `stage` in `1..4`, the blueprint catalog guarantees `|count(stage, 'A', 'structure') - count(stage, 'B', 'structure')| <= 1` and `|count(stage, 'A', 'decor') - count(stage, 'B', 'decor')| <= 1`. Neither **Builder** is ever relegated to pure walls or pure decor.
- **Strict Kit ownership during guided Stages**: On any real **Plot** (`isSoloDemo === false`) in `mode === 'guided'`, `PlaceBrick` from `actorSlot` is accepted only if `target.stage === plot.stage`, `target.kit === actorSlot`, the target is unoccupied, and `isRotationEquivalent(submittedRotation, target.requiredRotation, target.rotationSymmetry)` is true.
- **Strict two-Builder Stage advancement**: A **Stage** transitions only when remaining unfilled targets for **Kit** A equals `0` AND remaining unfilled targets for **Kit** B equals `0`. A single **Builder** cannot advance a **Stage** or finish a real **Plot** alone. Finishing Stage 1, 2, or 3 increments `stage`; finishing Stage 4 sets `mode = 'free_remix'` and `lightsOnFinaleTriggered = true` atomically in the same transaction.
- **No gravity or collapse**: Removing a **Brick** (allowed for a **Builder**'s own guided **Brick** before the **Stage** finishes, or any **Free Remix** **Brick** by either **Builder**) frees only that **Brick**'s occupied grid cells and never triggers structural failure on neighboring **Bricks**.
- **Solo Demo fidelity**: **Solo Demo** uses the exact same blueprint and **Stage**-advancement engine, exposing an explicit `activeKit: 'A' | 'B'` switcher in client state. Both **Kit** halves must still be completed to advance each **Stage**, demonstrating real **Kit** interdependence without weakening real **Plots**.

#### Ordered Placement Stream and Async Replay

Every authoritative **Plot** mutation appends an event with a strictly monotonic integer `seq` (`1, 2, 3, ...`) per **Plot**:

```ts
type PlotEvent =
  | { seq: number; actorSlot: BuilderSlot; kind: 'brick_placed'; brick: PlacedBrick; createdAt: string }
  | { seq: number; actorSlot: BuilderSlot; kind: 'brick_removed'; brickId: string; createdAt: string }
  | { seq: number; actorSlot: BuilderSlot; kind: 'brick_recolored'; brickId: string; colorVariant: string; createdAt: string }
  | { seq: number; actorSlot: BuilderSlot; kind: 'stage_advanced'; toStage: StageNumber | 'free_remix'; createdAt: string }
  | { seq: number; actorSlot: BuilderSlot; kind: 'surprise_placed'; surpriseId: string; layer: BrickLayer; createdAt: string }
  | { seq: number; actorSlot: BuilderSlot; kind: 'surprise_unwrapped'; surpriseId: string; createdAt: string };
```

Each **Builder** slot stores `lastSeenSeq` on the **Plot**:

- **Async arrival**: When **Builder** `X` opens the **Plot**, the server returns current state alongside events where `seq > lastSeenSeq[X]`. If any unseen `brick_placed` or `surprise_placed` events have `actorSlot !== X`, the client renders the **House** state immediately prior to those unseen partner events and plays a stop-motion **Replay** in strict `seq` order.
- **Replay pacing and controls**: Each **Brick** animates into place with bouncy settle and subtle pop SFX (~150 to 250ms per **Brick**, dynamically compressed to cap total **Replay** duration around 6 to 8 seconds if a partner placed many **Bricks**). Newly placed partner **Surprises** shimmer with a subtle indicator badge ("New Surprise hidden inside!" or "New Surprise hidden outside!"). The **Builder** can skip **Replay** immediately or re-watch it during the same visit.
- **Acknowledgement**: Finishing or skipping **Replay** advances `lastSeenSeq[X]` to `latestSeq` so returning later never replays already-seen placements.
- **Live co-play convergence**: While **Builder** `X` is connected live, incoming partner events apply immediately in real time and advance `lastSeenSeq[X]`, preventing redundant **Replay** upon refresh.

#### Wrapped Surprises and Seal Lifecycle (`ADR 0001`)

```ts
type SurpriseVessel = 'photo_frame' | 'folded_letter' | 'keepsake_box' | 'mailbox_note';

interface Surprise {
  surpriseId: string;
  authorSlot: BuilderSlot;
  vessel: SurpriseVessel;
  layer: 'interior' | 'exterior';
  grid: { x: number; y: number; z: number };
  rotation: RotationDeg;
  note: string; // trimmed 1..500 chars
  photoObjectKey: string | null; // optional single compressed photo
  sealedUntilLightsOn: boolean;
  unwrappedAt: string | null;
  createdAt: string;
}
```

State rules:

- **Placement**: Either **Builder** can place a **Surprise** on valid interior or exterior anchor spots during any **Stage** (once that layer's floor/surface exists) or during **Free Remix**.
- **Photo handling**: Optional single image per **Surprise**. Before upload, the client resizes the image (longest edge capped at 1280px), re-encodes to WebP or JPEG (~0.8 quality) via canvas (which also strips EXIF GPS/device metadata), and enforces a hard size ceiling (1.5 MB). The server re-validates content type (`image/jpeg`, `image/png`, `image/webp`) and byte length before writing to private object storage.
- **Visibility to partner**:
  - `sealedUntilLightsOn === true` and `lightsOnFinaleTriggered === false`: Partner sees the shimmering wrapped vessel on the **House**, cannot read the note or fetch the photo, and clicking shows a cozy "Sealed until Lights On!" badge. The private API omits `note` and `photoUrl` for sealed partner **Surprises** until `lightsOnFinaleTriggered === true` so inspection cannot spoil the reveal early.
  - Unsealed (or after `lightsOnFinaleTriggered === true`) and `unwrappedAt === null`: Partner sees the shimmering wrapped vessel; clicking/tapping calls `UnwrapSurprise`, triggers sparkle particles and unwrap chime, sets `unwrappedAt`, and reveals the note and photo.
  - `unwrappedAt !== null`: Remains reopenable by both **Builders** as a keepsake.
- **Visibility to author**: The author can inspect, edit, or delete their own **Surprise** while `unwrappedAt === null`.
- **Visibility to Visitors**: Zero visibility. Neither **Surprise** payloads nor vessel placements/counts are ever returned on any public endpoint.

### 2. Data Schema and Storage / Access Boundaries

Strict separation between the **Public Surface** and the **Private Pair Surface** enforces `ADR 0001` and `ADR 0002` at the storage and API boundary rather than relying on UI hiding:

#### Public Surface (Unauthenticated Visitor Access)

- **`public_houses` projection**: Indexed by `publicId` (independent UUID, never derived from the **Pair Link** key). Stores only `publicId`, `title` (derived from nicknames, e.g., `"Mia & Noah's House"`, editable by the **Pair**), `isPublished`, `isSeededSample`, `stage`, `mode`, `placedBricks[]` (geometry, coordinates, rotations, color variants), `reactionCounts` (`doorbell`, `snowSparkles`), and `publishedAt`.
- **Public API routes**:
  - `GET /api/village/houses` (paginated list of `isPublished = true` or `isSeededSample = true` **Houses**, returning lightweight summary + geometry for rendering the **Village**).
  - `GET /api/village/houses/:publicId` (full public **House** geometry for a published or seeded **House**; returns `404` if private).
  - `POST /api/village/houses/:publicId/reactions` (accepts strictly an enum `{ kind: 'doorbell' | 'snow_sparkles' }`, rate-limited per IP/client, no free-text fields).
- **Hard guarantee**: No public query joins against `surprises`, `pair_keys`, or private photo storage.

#### Private Pair Surface (Pair Link Capability Access)

- **Capability key design (`ADR 0002`)**:
  - Creating a **Plot** generates a cryptographically random 192-bit URL-safe `pairKey` embedded in the **Pair Link** (`/plot/<pairKey>`).
  - The server stores only `SHA-256(pairKey)` (`pairKeyHash`) and validates incoming requests via constant-time lookup on the hash.
  - Every private **Plot** API call and realtime channel subscription authenticates with `pairKey` (passed via Authorization header or signed short-lived websocket ticket exchanged from `pairKey`), never via cookies or user accounts.
- **Slot claiming and multi-device return**:
  - Creator claims Slot A (`nickname`, max 24 chars, trimmed) on **Plot** creation; browser saves `{ plotId, slot: 'A' }` in `localStorage`.
  - Partner opening `/plot/<pairKey>` while Slot B is unclaimed sees a warm welcome ("Join <Slot A nickname>'s Gingerbread House"), picks a nickname, and claims Slot B (`localStorage` saves `{ plotId, slot: 'B' }`).
  - If a **Builder** opens `/plot/<pairKey>` on a fresh browser after both slots are claimed, the UI prompts "Which Builder are you?" with the two existing nicknames so they can resume seamlessly on a second device. Slot 3 is impossible at the schema and API boundary.
  - Keepsake UX: Copy Link button (with "Copied!" toast), native Web Share on mobile, and a dismissible banner reminding the creator to save their **Pair Link** until Slot B is claimed.
- **Private photo storage boundary (`ADR 0004`)**:
  - Uploaded **Surprise** photos are stored in a private Cloudflare R2 bucket under `<plotId>/<surpriseId>.<ext>` with public access disabled.
  - Photos are delivered exclusively through Worker-verified **Pair Link** capability checks (an authenticated Worker media endpoint with `Cache-Control: private, no-store` or short-lived capability-verified media tokens) only after verifying `pairKey` and confirming the **Surprise** belongs to that **Plot** and is authored by the requesting slot or unsealed/unwrapped.
- **Privacy hygiene**:
  - **Plot** pages send `Referrer-Policy: no-referrer` and `<meta name="robots" content="noindex, nofollow">` so **Pair Links** do not leak via outbound links or search indexing.
  - Server logs never record raw `pairKey` values or **Surprise** note text.

### 3. Lightweight Web Architecture (Locked for v1, ADR 0004)

To ship a polished, fast-loading Guildmas experience on both desktop and mobile browsers with strict per-**Plot** ordering and clean public/private isolation:

- **Client Application and 3D Art Pipeline (Locked)**:
  - **React + TypeScript + Vite** for a small bundle and fast iteration.
  - **Three.js via React Three Fiber (R3F)** and `@react-three/drei` for the 3D **Village** and **Plot** scenes, constrained turntable camera, crisp pixel-art textures, and smooth animations.
  - **Code-Authored Chunky LEGO-Style Geometries + Procedural/Pixel-Art Canvas Textures**: Generating small nearest-neighbor pixel textures (baked gingerbread speckles, piped icing swirls, peppermint stripes, glowing window panes) and compact parametric **Brick** geometries keeps initial download size tiny, guarantees crisp consistent pixel density, and avoids bulky external 3D file downloads on mobile networks.
  - **Web Audio API + Compact Music-Box Loop**: Synthesized subtle tactile sound effects (crisp LEGO snap, soft icing squish, unwrap sparkle chime, doorbell ping) paired with one tiny toggleable looping winter music-box track loaded lazily after first interaction.
- **Backend, Realtime Sync, and Private Object Storage (Locked, `ADR 0004`)**:
  - **Cloudflare Workers**: Stateless edge API router handling public **Village** endpoints, `pairKey` capability verification, upload validation, rate limits, and `Referrer-Policy: no-referrer` headers.
  - **Cloudflare Durable Objects (one per Plot)**: Single-threaded authoritative state coordinator for each real **Plot**, guaranteeing atomic `seq` ordering, **Balanced Split Kit** gating, **Stage** transitions, **Surprise** seal/unwrap rules, and low-latency live WebSocket presence, mittens, spot pings, and emotes.
  - **Cloudflare D1**: Relational store holding the Public Surface `public_houses` projection (serving **Village** listings, seeded sample **Houses**, and preset reaction counters without waking private Durable Objects) plus the `pairKeyHash -> plotId` capability lookup table.
  - **Cloudflare R2 (Private Bucket)**: Stores client-compressed **Surprise** photos under `<plotId>/<surpriseId>.<ext>` with public access disabled, served exclusively through Worker-verified **Pair Link** capability checks and **Surprise** visibility rules.
  - **Wrangler and Miniflare**: Local runtime providing full Worker, Durable Object, D1, and R2 emulation for offline development, integration testing, and Playwright end-to-end verification.

### 4. 3D Camera, Lift-off Roof, Snap-Grid, and Tactile Baking Juice

#### Locked 360-Degree Diorama Turntable Camera

- **Constrained Orbit**: Orbit target fixed to the center of the active **House** diorama. Polar angle clamped between `18°` and `78°` from vertical (preventing underground clipping and overhead gimbal flip). Distance clamped between cozy interior close-up and full-yard overview. Free camera pan disabled so non-gamers can never drift off the **Plot**.
- **Desktop and Mobile Input**:
  - Desktop: left-drag or right-drag to orbit, scroll/pinch to zoom, click/tap to select and snap **Bricks**, `R` or `Space` to rotate active **Brick**, `L` to toggle **Lift-off Roof**.
  - Mobile: 1-finger drag to orbit, 2-finger pinch to zoom, tap ghost/spot to preview and confirm snap, collapsible bottom **Kit** bar with >= 44x44 CSS px touch buttons for Rotate, **Lift-off Roof**, Place **Surprise**, and Day / Cozy Night.

#### One-Tap Lift-off Roof Cutaway

- Every **Brick** and **Surprise** carries a `layer` (`base`, `interior`, `walls`, `roof`, `exterior`).
- Activating **Lift-off Roof** lifts all `roof`-layer meshes upward (+3 stud units) and eases opacity to 0 over ~300ms while disabling raycast hits on `roof` meshes so pointer taps reach the warm `interior` layer directly.
- Deactivating **Lift-off Roof** smoothly lowers the roof back onto the **House** with a gentle settle bounce.
- When an interior **Surprise** is waiting for the **Builder** while the roof is down, a subtle pulse appears on the **Lift-off Roof** button ("Peek inside!").

#### Snap-Grid Rules and Tactile "Baking Juice"

- **Coordinate System**: Integer stud grid on a `16 x 16` **Plot** baseplate with discrete vertical stud-height units and 90-degree yaw rotation (`0 | 90 | 180 | 270`).
- **Guided Placement Flow**:
  1. **Builder** selects a **Brick** from their **Kit** tray (showing remaining count for each **Brick** type in the current **Stage**).
  2. Matching blueprint ghost outlines for that **Brick** type gently pulse on the **House** (while partner-**Kit** outlines stay softly translucent in a distinct warm frost tint so progress is visible without clutter).
  3. Hovering (desktop) or tapping (mobile) a matching ghost previews the **Brick** snapped to that grid cell. If rotation does not match (`!isRotationEquivalent`), the preview shows a warm amber rotate arrow halo instead of snapping; pressing Rotate aligns it and highlights emerald/cream ready-to-snap.
  4. Clicking/tapping snaps the **Brick** home with:
     - ~180ms squash-and-stretch bouncy settle animation,
     - brief piped-icing squish ring and pixel crumb puff particles,
     - crisp LEGO snap + soft icing squish SFX (when unmuted).
- **Live Co-Play Presence**:
  - Throttled pointer/ghost broadcast (~15 Hz while active) renders the partner's cozy pixelated floating mittens hovering near the **Brick** they are holding and rotating.
  - Spot Ping button (or double-tap/long-press on a ghost) drops a glowing candy-cane beacon ("Put one here!") lasting ~4 seconds with a soft chime.
  - Compact festive emote wheel (wave, sparkle, cheer, heart, warm cocoa) floats brief pixelated emotes above the **Builder**'s mittens.

#### Visual Style and Lighting

- **Chunky LEGO-Style 3D Geometry with Pixel-Art Textures**: Nearest-neighbor filtered textures (16x16 / 32x32 pixel grids) on crisp beveled/studded modular **Bricks** so every gingerbread speckle, icing bead, and candy stripe reads cleanly at any zoom.
- **Falling Pixel Snow**: Lightweight GPU-instanced pixel snowflakes drifting softly across both **Village** and **Plot** views (automatically reduced/paused under `prefers-reduced-motion`).
- **Day / Cozy Night Toggle**: Smooth ~600ms transition between:
  - **Day**: Crisp winter sky gradient, cool daylight directional sun, warm bounce fill on snow.
  - **Cozy Night**: Deep starlit twilight sky, warm amber emissive window panes, flickering point-light glow from the interior fireplace, and twinkling multi-color fairy lights around eaves and yard.

### 5. Village Layout, Seeded Sample Houses, and Solo Demo Isolation

- **Snowy Village Layout**: Published **Plots** sit along a gently curving snowy **Village** lane with pine trees, glowing lanterns, and soft snowbanks. Clicking any **House** (or using Previous / Next arrows) smoothly glides the turntable focus onto that **House** so **Visitors** can admire it, toggle Day / Cozy Night, and ring the doorbell or toss snow sparkles.
- **Seeded Sample Houses**: 4 to 6 handcrafted sample **Houses** (e.g., Classic Peppermint Hearth, Starlight Gingerbread Bakery, Cocoa & Gumdrop Lodge, Frosted Sugar-Plum Villa) are seeded from day one (`isSeededSample: true`) so the **Village** looks charming and populated immediately. Sample **Houses** support Day / Cozy Night and preset reactions identically to published **Pair** **Houses**.
- **Solo Demo Isolation**:
  - Clicking **"Try Solo Demo"** from the **Village** launches a client-only temporary **Plot** (`isSoloDemo: true`) pre-loaded with a Kit A / Kit B toggle pill in the HUD.
  - Includes one pre-hidden demo **Surprise** tucked inside the interior (encouraging the **Visitor** to try **Lift-off Roof** and unwrap it) plus full ability to hide and preview/unwrap another **Surprise** and test the Stage 4 **Cozy Night** finale and **Free Remix**.
  - **Hard isolation**: **Solo Demo** never calls private **Plot** persistence APIs, never mints a **Pair Link**, and cannot publish to the **Village**. Exiting returns cleanly to the **Village** with an option to "Start a Real House with a Partner".

## Testing Decisions

Focus testing on high-seam external behaviors and invariant boundaries rather than brittle internal mocks.

### 1. Domain State Machine and Invariant Suite

Automated headless tests running directly against the pure domain engine:

- **Balanced Split Kits check**: Assert every **Stage** (`1..4`) in the canonical blueprint splits structural **Bricks** within ±1 and decor **Bricks** within ±1 across Kit A and Kit B, with zero orphaned or overlapping grid coordinates.
- **Two-Builder completion gate**: Assert Kit A placing 100% of Kit A targets in Stage 1, 2, 3, or 4 never advances the **Stage** while any Kit B target remains; assert rejecting cross-**Kit** placement attempts on real **Plots**; assert completing both halves advances deterministically and triggers `mode = 'free_remix'` + `lightsOnFinaleTriggered = true` exactly on Stage 4 completion.
- **Rotation and symmetry matching**: Assert wrong yaw orientation is rejected, exact orientation snaps, and symmetric **Bricks** (`rotationSymmetry: 2 | 4`) accept visually equivalent rotations.
- **Surprise lifecycle**: Assert `sealedUntilLightsOn: true` prevents partner unwrapping before Stage 4 completion and automatically becomes unwrappable once Stage 4 completes; assert author edit/delete works while wrapped and fails once unwrapped.
- **Replay ordering**: Given mixed Slot A / Slot B placement streams across multiple visits, assert returning **Builder** receives strictly unseen partner events in `seq` order, zero duplicates, and zero re-triggers after `lastSeenSeq` advances.

### 2. Storage, API, and Privacy Boundary Integration Tests

Integration tests running against the real HTTP/realtime handlers and database/object-storage layer:

- **Default privacy (`ADR 0001`)**: Creating a **Plot** leaves it absent from `GET /api/village/houses` and returns `404` on `GET /api/village/houses/:publicId` until explicitly published; unpublishing removes it immediately.
- **Surprise non-leakage (`ADR 0001`)**: Publish a **Plot** containing both wrapped and unwrapped **Surprises** with photos. Inspect every public **Village** endpoint response and assert zero presence of **Surprise** IDs, vessel positions, note text, photo keys, photo URLs, or `pairKey` fields.
- **Capability access control (`ADR 0002`)**: Assert private **Plot** reads, **Brick** placements, **Surprise** reads/unwraps, and photo URL requests return `401`/`403` without a valid `pairKey`, reject cross-**Plot** `surpriseId` or `photoObjectKey` requests, and prevent claiming a third slot once Slot A and Slot B exist.
- **Sealed Surprise anti-spoiler**: Assert private **Plot** payload for Slot B omits `note` and `photoUrl` for Slot A's `sealedUntilLightsOn` **Surprise** until `lightsOnFinaleTriggered === true`.
- **Upload and reaction guardrails**: Assert oversized images (> 1.5 MB) and non-image MIME types fail upload; assert **Visitor** reactions accept only `{ kind: 'doorbell' | 'snow_sparkles' }`, reject arbitrary text fields, and enforce rate limits.

### 3. Live Sync Convergence and Async Handoff Tests

Dual-client automated tests against the live server:

- **Concurrent live building**: Two clients connected to the same **Plot** place Kit A and Kit B **Bricks** concurrently, trigger spot pings and emotes, survive a simulated network drop/reconnect, and converge to identical **House** state and Stage advancement.
- **Async handoff**: Client A completes their Stage 1 half and hides a **Surprise** while Client B is disconnected; Client B connects and receives the exact ordered **Replay** sequence and glowing **Surprise** clue.

### 4. Browser End-to-End Verification (Desktop + Mobile Viewports)

Playwright browser runs covering both desktop (`1440x900`) and mobile touch (`390x844`) viewports:

- **Village smoke**: Seeded sample **Houses** render with zero console/WebGL errors; Day / Cozy Night toggle visibly shifts lighting; doorbell and snow sparkle reactions fire cleanly.
- **Solo Demo full walkthrough**: Launch **"Try Solo Demo"**, toggle Kit A / Kit B to finish all 4 **Stages**, use **Lift-off Roof** to unwrap the interior demo **Surprise**, confirm Stage 4 **Cozy Night** finale and **Free Remix** unlock, and confirm nothing is written to the **Village**.
- **End-to-end two-Builder Pair journey**: Context 1 creates a private **Plot** and copies the **Pair Link**; Context 2 joins via the **Pair Link**; both complete Stages 1 to 4, hide and unwrap both normal and "sealed until Lights On" **Surprises** (including a compressed photo upload), publish the **House** to the **Village**; Context 3 (unauthenticated **Visitor**) opens the **Village**, sees the newly published **House**, rings the doorbell, and confirms zero **Surprises** appear anywhere in DOM or network responses.

## Out of Scope

The following items are explicitly excluded from v1 and must not be added during implementation:

- **No built-in voice or video chat**: **Pairs** who want to talk live can use FaceTime, Discord, or a phone call alongside the browser tab.
- **No user accounts, passwords, or OAuth login** (`ADR 0002`): Access stays zero-login via private **Pair Links** and per-**Plot** nicknames.
- **No first-person walking camera**: Navigation stays strictly locked to the 360-degree diorama turntable orbit and **Lift-off Roof** cutaway.
- **No structural gravity or collapse physics**: **Bricks** snap magnetically to the grid without falling over or punishing structural mistakes.
- **No voice or video notes inside Surprises**: **Surprises** support a short personal note plus an optional single compressed photo only.
- **No free-text public comments or chat in the Village** (`ADR 0001`): **Visitors** interact solely through safe preset reactions (doorbell, snow sparkles).
- **No 3+ Builder Plots**: Every real **Plot** is scoped strictly to one **Pair** (Slot A and Slot B).

## Further Notes

### Guildmas Demo Readiness Checklist

- [ ] Snowy **Village** opens immediately with 4 to 6 handcrafted seeded sample **Houses** and smooth Day / Cozy Night switching.
- [ ] One-click **"Try Solo Demo"** lets any Guildmas judge experience the complete 4-**Stage** cooperative loop, **Lift-off Roof**, **Surprise** unwrap, and **Cozy Night** finale in under 5 minutes without needing a second device.
- [ ] Two-browser / phone-plus-laptop **Pair Link** flow demonstrates live floating mittens, spot pings, async **Replay**, compressed photo **Surprise** unwrapping, and opt-in **Village** publishing cleanly.
- [ ] Tested on Chrome, Safari, and mobile browsers (iOS Safari + Android Chrome), both with audio on and completely muted.

### Performance and Accessibility Targets

- **Fast load**: Target first interactive **Village** render under 3 seconds on typical mobile/broadband connections by keeping **Brick** meshes lightweight/instanced and textures small pixel canvases.
- **Smooth frame rate**: Maintain steady 30 to 60 FPS on mid-range mobile devices and laptops by capping active dynamic shadow casters, using instanced snow particles, and windowing/paginating large **Village** populations.
- **Accessibility**: Full keyboard controls for **Brick** rotation (`R`/`Space`), **Lift-off Roof** (`L`), Day / Cozy Night (`N`), and audio mute (`M`); respect `prefers-reduced-motion` (calm snow drift, gentler bounce/Replay transitions); high-contrast legible typography over snowy and night scenes; every audio cue paired with a clear visual cue so muted play loses nothing.

### Locked Technical Choices

The following v1 technical choices are confirmed and locked for implementation (see `docs/adr/0004-cloudflare-do-d1-r2-backend.md`):

1. **Backend, Realtime Sync, and Private Photo Storage (`ADR 0004`)**: **Cloudflare Workers + Durable Objects + D1 + R2**, with one Durable Object per **Plot** for atomic `seq` ordering, **Balanced Split Kit** gating, and live WebSocket presence/pings/emotes; D1 for the Public Surface `public_houses` projection and `pairKeyHash -> plotId` lookup; private R2 for compressed **Surprise** photos served only through verified capability checks; and Wrangler/Miniflare for full local development and end-to-end testing.
2. **3D Art Pipeline**: **React + TypeScript + Vite + Three.js (React Three Fiber)** with **code-authored chunky LEGO-style geometries and procedural/pixel-art canvas textures**.
3. **Hosting and Delivery**: Single-origin HTTPS delivery via **Cloudflare Pages / Cloudflare Workers static hosting** alongside the Cloudflare Worker API, ensuring native clipboard copy, Web Share API, and seamless mobile browser testing.
