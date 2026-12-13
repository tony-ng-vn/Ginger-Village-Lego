import { BRICK_CATALOG_BY_KIND, isValidRotation } from './bricks.js';
import type { RoomUpdate } from './changes.js';
import type { PlotCommand } from './state.js';
import type {
  BrickKind,
  BuilderPlotView,
  BuilderProfile,
  BuilderSlot,
  DomainErrorCode,
  EmoteKind,
  GridCoord,
  PlotEvent,
  PlotMode,
  PublicHouse,
  ReactionCounts,
  ReactionKind,
  RotationDeg,
  StageNumber,
} from './types.js';

// ============================================================================
// Shared Protocol Constants & Validation Helpers
// ============================================================================

// A copied invitation may end halfway through an encoded character.
export function readPairKey(segment: string): string | null {
  try {
    const key = decodeURIComponent(segment);
    return /^[A-Za-z0-9_-]{16,128}$/.test(key) ? key : null;
  } catch {
    return null;
  }
}

export const MAX_SURPRISE_PHOTO_BYTES = 1_572_864; // 1.5 MiB hard ceiling
export const ALLOWED_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedPhotoMimeType = (typeof ALLOWED_PHOTO_MIME_TYPES)[number];

export const EMOTE_KINDS: readonly EmoteKind[] = [
  'wave',
  'sparkle',
  'cheer',
  'heart',
  'cocoa',
] as const;

export function isValidReactionKind(value: unknown): value is ReactionKind {
  return value === 'doorbell' || value === 'snow_sparkles';
}

export function isValidEmoteKind(value: unknown): value is EmoteKind {
  return (
    value === 'wave' ||
    value === 'sparkle' ||
    value === 'cheer' ||
    value === 'heart' ||
    value === 'cocoa'
  );
}

export function isAllowedPhotoMimeType(value: string): value is AllowedPhotoMimeType {
  return (ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(value);
}

// ============================================================================
// Public Village REST API Contracts (Unauthenticated Visitor Surface)
// ============================================================================

/** GET /api/village/houses */
export interface ListVillageHousesResponse {
  readonly houses: readonly PublicHouse[];
  readonly nextCursor?: string | null;
}

/** GET /api/village/houses/:publicId */
export interface GetVillageHouseResponse {
  readonly house: PublicHouse;
}

/** POST /api/village/houses/:publicId/reactions */
export interface PostHouseReactionRequest {
  readonly kind: ReactionKind;
}

export interface PostHouseReactionResponse {
  readonly publicId: string;
  readonly kind: ReactionKind;
  readonly reactionCounts: ReactionCounts;
}

// ============================================================================
// Private Pair REST API Contracts (Pair Link Capability Surface)
// ============================================================================

/** POST /api/plots */
export interface CreatePlotRequest {
  readonly personal?: boolean;
  readonly picturePlan?: string;
  readonly nickname: string;
  readonly title?: string;
}

export interface CreatePlotResponse {
  readonly personal?: boolean;
  readonly pairKey: string;
  readonly pairLinkPath: string;
  readonly slot: 'A';
  readonly plot: BuilderPlotView;
}

/**
 * GET /api/plots/:pairKey
 * When a viewerSlot is specified and claimed, `plot` contains the projected BuilderPlotView.
 * When opening a fresh Pair Link on a new device or before Slot B claims, `plot` may be null
 * while `builders` lets the client render the warm join / "Which Builder are you?" prompt.
 */
export interface GetPlotResponse {
  readonly personal?: boolean;
  readonly onlineSlots?: readonly BuilderSlot[];
  readonly plotId: string;
  readonly publicId: string;
  readonly title: string;
  readonly stage: StageNumber;
  readonly mode: PlotMode;
  readonly builders: {
    readonly A: BuilderProfile | null;
    readonly B: BuilderProfile | null;
  };
  readonly plot: BuilderPlotView | null;
}

/** POST /api/plots/:pairKey/claim */
export interface ClaimPlotSlotRequest {
  readonly slot?: BuilderSlot;
  readonly nickname?: string;
}

export interface ClaimPlotSlotResponse {
  readonly slot: BuilderSlot;
  readonly plot: BuilderPlotView;
}

// The room assigns a placement's time, even if a legacy client supplies one.
type Placement = Extract<PlotCommand, { type: 'place_brick' }>;

/** POST /api/plots/:pairKey/commands */
export interface ExecutePlotCommandRequest {
  readonly slot: BuilderSlot;
  readonly command: Exclude<PlotCommand, Placement> | Omit<Placement, 'now'>;
  readonly after?: number;
  readonly revision?: number;
  readonly seenSeq?: number;
}

export interface CommandChanges {
  readonly changes: RoomUpdate;
  readonly emitted: number;
}

export interface ExecutePlotCommandResponse {
  readonly plot: BuilderPlotView;
  readonly emittedEvents: readonly PlotEvent[];
}

/** POST /api/plots/:pairKey/publish */
export interface PublishPlotRequest {
  readonly slot: BuilderSlot;
  readonly isPublished: boolean;
  readonly title?: string;
}

export interface PublishPlotResponse {
  readonly plot: BuilderPlotView;
  readonly publicHouse: PublicHouse | null;
}

/** POST /api/plots/:pairKey/ack-replay */
export interface AckReplayRequest {
  readonly slot: BuilderSlot;
  readonly lastSeenSeq: number;
}

export interface AckReplayResponse {
  readonly slot: BuilderSlot;
  readonly lastSeenSeq: number;
}

/** POST /api/plots/:pairKey/surprises/photo */
export interface UploadSurprisePhotoResponse {
  readonly photoObjectKey: string;
  readonly contentType: AllowedPhotoMimeType;
  readonly bytes: number;
}

/** Standardized API Error Payload */
export type ApiErrorCode =
  | DomainErrorCode
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'BAD_REQUEST'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface ApiErrorResponse {
  readonly error: {
    readonly code: ApiErrorCode;
    readonly message: string;
  };
}

// ============================================================================
// Realtime WebSocket Protocol (Cloudflare Durable Object per Plot)
// ============================================================================

// Short, ordered samples in the same stud coordinates used by both cameras.
export interface BrickCarry {
  readonly grip: 'drag' | 'aligned' | 'held';
  readonly points: readonly (readonly [number, number, number])[];
}

// Session ids change on reload. The opaque offer or answer is for one peer only.
export type HandSignal = { id: string; to?: undefined; data?: undefined } |
  { id: string; to: string; data: string };

export interface BuilderCursorState {
  readonly carry?: BrickCarry;
  readonly colorVariant?: string;
  readonly slot: BuilderSlot;
  readonly brickKind: BrickKind | null;
  readonly grid: GridCoord | null;
  readonly rotation: RotationDeg;
  readonly targetId: string | null;
  readonly updatedAt: string;
}

export function isValidGridCoord(value: unknown): value is { x: number; y: number; z: number } {
  if (!value || typeof value !== 'object' || !('x' in value && 'y' in value && 'z' in value)) return false;
  return (
    typeof value.x === 'number' &&
    Number.isFinite(value.x) &&
    typeof value.y === 'number' &&
    Number.isFinite(value.y) &&
    typeof value.z === 'number' &&
    Number.isFinite(value.z)
  );
}

// Nothing in a hand update can commit a brick. Ignore unknown fields and invalid coordinates.
export function readCursor(
  slot: BuilderSlot, { carry, colorVariant, brickKind, rotation, grid, targetId }: Omit<BuilderCursorState, 'slot' | 'updatedAt'>,
): BuilderCursorState {
  const details: { carry?: BrickCarry; colorVariant?: string } = {};
  if (typeof colorVariant === 'string') details.colorVariant = colorVariant.slice(0, 64);
  if (carry && (carry.grip === 'drag' || carry.grip === 'aligned' || carry.grip === 'held') &&
      Array.isArray(carry.points) && carry.points.length <= 8 &&
      (carry.grip !== 'drag' || carry.points.length > 0) &&
      carry.points.every(point => Array.isArray(point) && point.length === 3 &&
        point.every(n => Number.isFinite(n) && Math.abs(n) <= 64))) {
    details.carry = { grip: carry.grip, points: carry.points };
  }
  return {
    ...details, slot, updatedAt: new Date().toISOString(),
    grid: isValidGridCoord(grid) ? { x: grid.x, y: grid.y, z: grid.z } : null,
    brickKind: typeof brickKind === 'string' && Object.hasOwn(BRICK_CATALOG_BY_KIND, brickKind) ? brickKind : null,
    rotation: isValidRotation(rotation) ? rotation : 0,
    targetId: typeof targetId === 'string' ? targetId.slice(0, 128) : null,
  };
}

export type WsClientMessage =
  | {
      readonly type: 'hello';
      readonly changes?: boolean;
      readonly placementRows?: boolean;
      readonly slot: BuilderSlot;
      readonly lastSeenSeq?: number;
    }
  | {
      readonly type: 'cursor_move';
      readonly carry?: BrickCarry;
      readonly colorVariant?: string;
      readonly slot: BuilderSlot;
      readonly brickKind: BrickKind | null;
      readonly grid: GridCoord | null;
      readonly rotation: RotationDeg;
      readonly targetId: string | null;
    }
  | {
      readonly type: 'spot_ping';
      readonly slot: BuilderSlot;
      readonly grid: GridCoord;
      readonly targetId?: string | null;
      readonly label?: string;
    }
  | {
      readonly type: 'emote';
      readonly slot: BuilderSlot;
      readonly emote: EmoteKind;
    }
  | {
      readonly type: 'command';
      readonly requestId: string;
      readonly command: PlotCommand;
    };

export type WsServerMessage =
  | {
      readonly type: 'changes';
      readonly requestId?: string;
      readonly changes: RoomUpdate;
    }
  | {
      readonly type: 'snapshot';
      readonly plot: BuilderPlotView;
      readonly onlineSlots: readonly BuilderSlot[];
    }
  | {
      readonly type: 'event_applied';
      readonly requestId?: string;
      readonly events: readonly PlotEvent[];
      readonly plot: BuilderPlotView;
    }
  | {
      readonly type: 'presence_update';
      readonly onlineSlots: readonly BuilderSlot[];
      readonly cursors: Readonly<Partial<Record<BuilderSlot, BuilderCursorState>>>;
    }
  | {
      readonly type: 'spot_ping';
      readonly pingId: string;
      readonly actorSlot: BuilderSlot;
      readonly grid: GridCoord;
      readonly targetId: string | null;
      readonly label?: string;
      readonly createdAt: string;
    }
  | {
      readonly type: 'emote';
      readonly emoteId: string;
      readonly actorSlot: BuilderSlot;
      readonly emote: EmoteKind;
      readonly createdAt: string;
    }
  | {
      readonly type: 'error';
      readonly requestId?: string;
      readonly code: ApiErrorCode;
      readonly message: string;
    };
