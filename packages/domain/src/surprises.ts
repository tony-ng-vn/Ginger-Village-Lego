import { getStageProgress, SURPRISE_ANCHORS_BY_ID } from './blueprint.js';
import { cellKey, isIntegerGridCoord, isValidRotation, MAX_PLOT_HEIGHT, PLOT_GRID_SIZE } from './bricks.js';
import { getUnseenReplayEvents } from './replay.js';
import type {
  BuilderPlotView,
  BuilderSlot,
  DomainResult,
  GridCoord,
  PlotEvent,
  PlotState,
  ProjectedSurprise,
  PublicHouse,
  RotationDeg,
  Surprise,
  SurpriseLayer,
  SurpriseVessel,
} from './types.js';

export const MAX_SURPRISE_NOTE_LENGTH = 500;
export const VALID_SURPRISE_VESSELS: readonly SurpriseVessel[] = [
  'photo_frame',
  'folded_letter',
  'keepsake_box',
  'mailbox_note',
] as const;

export interface PlaceSurpriseCommand {
  readonly surpriseId: string;
  readonly actorSlot: BuilderSlot;
  readonly vessel: SurpriseVessel;
  readonly anchorId?: string | null;
  readonly layer?: SurpriseLayer;
  readonly grid?: GridCoord;
  readonly rotation?: RotationDeg;
  readonly note: string;
  readonly photoObjectKey?: string | null;
  readonly sealedUntilLightsOn?: boolean;
  readonly now: string;
}

export interface UpdateSurpriseCommand {
  readonly surpriseId: string;
  readonly actorSlot: BuilderSlot;
  readonly vessel?: SurpriseVessel;
  readonly note?: string;
  readonly photoObjectKey?: string | null;
  readonly sealedUntilLightsOn?: boolean;
  readonly now: string;
}

export interface DeleteSurpriseCommand {
  readonly surpriseId: string;
  readonly actorSlot: BuilderSlot;
  readonly now: string;
}

export interface UnwrapSurpriseCommand {
  readonly surpriseId: string;
  readonly actorSlot: BuilderSlot;
  readonly now: string;
}

export interface SurpriseTransition {
  readonly state: PlotState;
  readonly surprise?: Surprise;
  readonly emittedEvents: readonly PlotEvent[];
}

export function isValidSurpriseVessel(vessel: string): vessel is SurpriseVessel {
  return (VALID_SURPRISE_VESSELS as readonly string[]).includes(vessel);
}

function validateAndTrimNote(note: string): DomainResult<string> {
  const trimmed = note.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_SURPRISE_NOTE_LENGTH) {
    return {
      ok: false,
      error: {
        code: 'INVALID_SURPRISE_NOTE',
        message: `Surprise note must be between 1 and ${MAX_SURPRISE_NOTE_LENGTH} characters after trimming.`,
      },
    };
  }
  return { ok: true, value: trimmed };
}

export function placeSurprise(
  state: PlotState,
  command: PlaceSurpriseCommand,
): DomainResult<SurpriseTransition> {
  const noteCheck = validateAndTrimNote(command.note);
  if (!noteCheck.ok) return noteCheck;

  if (!isValidSurpriseVessel(command.vessel)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_SURPRISE_VESSEL',
        message: `Unknown Surprise vessel "${String(command.vessel)}".`,
      },
    };
  }

  let resolvedAnchorId: string | null = null;
  let resolvedLayer: SurpriseLayer;
  let resolvedGrid: GridCoord;
  let resolvedRotation: RotationDeg;

  if (command.anchorId) {
    const anchor = SURPRISE_ANCHORS_BY_ID[command.anchorId];
    if (!anchor) {
      return {
        ok: false,
        error: {
          code: 'INVALID_SURPRISE_ANCHOR',
          message: `Unknown Surprise anchor "${command.anchorId}".`,
        },
      };
    }

    if (state.mode !== 'free_remix' && state.stage < anchor.minStage) {
      return {
        ok: false,
        error: {
          code: 'SURPRISE_ANCHOR_LOCKED',
          message: `Surprise anchor "${anchor.anchorId}" unlocks at Stage ${anchor.minStage}.`,
        },
      };
    }

    if (!anchor.allowedVessels.includes(command.vessel)) {
      return {
        ok: false,
        error: {
          code: 'INVALID_SURPRISE_VESSEL',
          message: `Vessel "${command.vessel}" is not allowed on anchor "${anchor.anchorId}".`,
        },
      };
    }

    const anchorTaken = state.surprises.some(
      (s) =>
        s.anchorId === anchor.anchorId ||
        cellKey(s.grid.x, s.grid.y, s.grid.z) ===
          cellKey(anchor.grid.x, anchor.grid.y, anchor.grid.z),
    );
    if (anchorTaken) {
      return {
        ok: false,
        error: {
          code: 'SURPRISE_ANCHOR_OCCUPIED',
          message: `Surprise anchor "${anchor.anchorId}" already holds a Surprise.`,
        },
      };
    }

    resolvedAnchorId = anchor.anchorId;
    resolvedLayer = anchor.layer;
    resolvedGrid = anchor.grid;
    resolvedRotation = command.rotation ?? anchor.defaultRotation;
  } else {
    if (!command.grid || !command.layer) {
      return {
        ok: false,
        error: {
          code: 'INVALID_SURPRISE_ANCHOR',
          message: 'Either anchorId or explicit layer and grid must be supplied.',
        },
      };
    }
    if (command.layer !== 'interior' && command.layer !== 'exterior') {
      return {
        ok: false,
        error: {
          code: 'INVALID_SURPRISE_ANCHOR',
          message: `Surprise layer must be "interior" or "exterior".`,
        },
      };
    }
    if (
      !isIntegerGridCoord(command.grid) ||
      command.grid.x < 0 ||
      command.grid.x >= PLOT_GRID_SIZE ||
      command.grid.y < 0 ||
      command.grid.y >= MAX_PLOT_HEIGHT ||
      command.grid.z < 0 ||
      command.grid.z >= PLOT_GRID_SIZE
    ) {
      return {
        ok: false,
        error: {
          code: 'INVALID_GRID_BOUNDS',
          message: 'Surprise grid coordinates must be integer studs inside the 16x16 Plot.',
        },
      };
    }

    const spotTaken = state.surprises.some(
      (s) =>
        cellKey(s.grid.x, s.grid.y, s.grid.z) ===
        cellKey(command.grid!.x, command.grid!.y, command.grid!.z),
    );
    if (spotTaken) {
      return {
        ok: false,
        error: {
          code: 'SURPRISE_ANCHOR_OCCUPIED',
          message: 'A Surprise is already hidden at that spot.',
        },
      };
    }

    resolvedLayer = command.layer;
    resolvedGrid = command.grid;
    resolvedRotation = command.rotation ?? 0;
  }

  if (!isValidRotation(resolvedRotation)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_ROTATION',
        message: `Rotation must be 0, 90, 180, or 270.`,
      },
    };
  }

  const surprise: Surprise = {
    surpriseId: command.surpriseId,
    authorSlot: command.actorSlot,
    vessel: command.vessel,
    anchorId: resolvedAnchorId,
    layer: resolvedLayer,
    grid: resolvedGrid,
    rotation: resolvedRotation,
    note: noteCheck.value,
    photoObjectKey: command.photoObjectKey ?? null,
    sealedUntilLightsOn: Boolean(command.sealedUntilLightsOn),
    unwrappedAt: null,
    createdAt: command.now,
  };

  const nextSeq = state.latestSeq + 1;
  const event: PlotEvent = {
    seq: nextSeq,
    actorSlot: command.actorSlot,
    kind: 'surprise_placed',
    surpriseId: surprise.surpriseId,
    layer: surprise.layer,
    createdAt: command.now,
  };

  const nextState: PlotState = {
    ...state,
    surprises: [...state.surprises, surprise],
    events: [...state.events, event],
    latestSeq: nextSeq,
    updatedAt: command.now,
  };

  return {
    ok: true,
    value: {
      state: nextState,
      surprise,
      emittedEvents: [event],
    },
  };
}

export function updateSurprise(
  state: PlotState,
  command: UpdateSurpriseCommand,
): DomainResult<SurpriseTransition> {
  const existing = state.surprises.find((s) => s.surpriseId === command.surpriseId);
  if (!existing) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_NOT_FOUND',
        message: `Surprise "${command.surpriseId}" was not found.`,
      },
    };
  }

  if (existing.authorSlot !== command.actorSlot) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_FORBIDDEN',
        message: 'Only the Builder who hid this Surprise can edit it.',
      },
    };
  }

  if (existing.unwrappedAt !== null) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_ALREADY_UNWRAPPED',
        message: 'An unwrapped Surprise cannot be edited.',
      },
    };
  }

  let nextNote = existing.note;
  if (command.note !== undefined) {
    const noteCheck = validateAndTrimNote(command.note);
    if (!noteCheck.ok) return noteCheck;
    nextNote = noteCheck.value;
  }

  let nextVessel = existing.vessel;
  if (command.vessel !== undefined) {
    if (!isValidSurpriseVessel(command.vessel)) {
      return {
        ok: false,
        error: {
          code: 'INVALID_SURPRISE_VESSEL',
          message: `Unknown Surprise vessel "${String(command.vessel)}".`,
        },
      };
    }
    if (existing.anchorId) {
      const anchor = SURPRISE_ANCHORS_BY_ID[existing.anchorId];
      if (anchor && !anchor.allowedVessels.includes(command.vessel)) {
        return {
          ok: false,
          error: {
            code: 'INVALID_SURPRISE_VESSEL',
            message: `Vessel "${command.vessel}" is not allowed on anchor "${anchor.anchorId}".`,
          },
        };
      }
    }
    nextVessel = command.vessel;
  }

  const updated: Surprise = {
    ...existing,
    vessel: nextVessel,
    note: nextNote,
    photoObjectKey:
      command.photoObjectKey !== undefined ? command.photoObjectKey : existing.photoObjectKey,
    sealedUntilLightsOn:
      command.sealedUntilLightsOn !== undefined
        ? command.sealedUntilLightsOn
        : existing.sealedUntilLightsOn,
  };

  const nextState: PlotState = {
    ...state,
    surprises: state.surprises.map((s) => (s.surpriseId === updated.surpriseId ? updated : s)),
    updatedAt: command.now,
  };

  return {
    ok: true,
    value: {
      state: nextState,
      surprise: updated,
      emittedEvents: [],
    },
  };
}

export function deleteSurprise(
  state: PlotState,
  command: DeleteSurpriseCommand,
): DomainResult<SurpriseTransition> {
  const existing = state.surprises.find((s) => s.surpriseId === command.surpriseId);
  if (!existing) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_NOT_FOUND',
        message: `Surprise "${command.surpriseId}" was not found.`,
      },
    };
  }

  if (existing.authorSlot !== command.actorSlot) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_FORBIDDEN',
        message: 'Only the Builder who hid this Surprise can delete it.',
      },
    };
  }

  if (existing.unwrappedAt !== null) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_ALREADY_UNWRAPPED',
        message: 'An unwrapped Surprise cannot be deleted.',
      },
    };
  }

  const nextState: PlotState = {
    ...state,
    surprises: state.surprises.filter((s) => s.surpriseId !== command.surpriseId),
    updatedAt: command.now,
  };

  return {
    ok: true,
    value: {
      state: nextState,
      emittedEvents: [],
    },
  };
}

export function unwrapSurprise(
  state: PlotState,
  command: UnwrapSurpriseCommand,
): DomainResult<SurpriseTransition> {
  const existing = state.surprises.find((s) => s.surpriseId === command.surpriseId);
  if (!existing) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_NOT_FOUND',
        message: `Surprise "${command.surpriseId}" was not found.`,
      },
    };
  }

  if (existing.authorSlot === command.actorSlot) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_FORBIDDEN',
        message: 'A Builder cannot unwrap their own Surprise; only their partner can unwrap it.',
      },
    };
  }

  if (existing.sealedUntilLightsOn && !state.lightsOnFinaleTriggered) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_SEALED',
        message: 'This Surprise is sealed until Lights On at the end of Stage 4!',
      },
    };
  }

  if (existing.unwrappedAt !== null) {
    return {
      ok: false,
      error: {
        code: 'SURPRISE_ALREADY_UNWRAPPED',
        message: 'This Surprise has already been unwrapped.',
      },
    };
  }

  const unwrapped: Surprise = {
    ...existing,
    unwrappedAt: command.now,
  };

  const nextSeq = state.latestSeq + 1;
  const event: PlotEvent = {
    seq: nextSeq,
    actorSlot: command.actorSlot,
    kind: 'surprise_unwrapped',
    surpriseId: unwrapped.surpriseId,
    createdAt: command.now,
  };

  const nextState: PlotState = {
    ...state,
    surprises: state.surprises.map((s) => (s.surpriseId === unwrapped.surpriseId ? unwrapped : s)),
    events: [...state.events, event],
    latestSeq: nextSeq,
    updatedAt: command.now,
  };

  return {
    ok: true,
    value: {
      state: nextState,
      surprise: unwrapped,
      emittedEvents: [event],
    },
  };
}

/**
 * Anti-spoiler projection of a single Surprise for a specific Builder viewer.
 * - Author always sees their own note and photoObjectKey.
 * - Partner sees `note: null` and `photoObjectKey: null` while sealed (`sealedUntilLightsOn && !lightsOnFinaleTriggered`)
 *   OR while still wrapped (`unwrappedAt === null`), preventing payload inspection spoilers.
 * - Once unwrapped, both Builders see the full keepsake note and photoObjectKey.
 */
export function projectSurpriseForBuilder(
  surprise: Surprise,
  viewerSlot: BuilderSlot,
  lightsOnFinaleTriggered: boolean,
): ProjectedSurprise {
  const isAuthor = surprise.authorSlot === viewerSlot;
  const isSealed = surprise.sealedUntilLightsOn && !lightsOnFinaleTriggered;
  const isWrapped = surprise.unwrappedAt === null;
  const revealPayload = isAuthor || (!isSealed && !isWrapped);

  return {
    surpriseId: surprise.surpriseId,
    authorSlot: surprise.authorSlot,
    vessel: surprise.vessel,
    anchorId: surprise.anchorId,
    layer: surprise.layer,
    grid: surprise.grid,
    rotation: surprise.rotation,
    note: revealPayload ? surprise.note : null,
    photoObjectKey: revealPayload ? surprise.photoObjectKey : null,
    sealedUntilLightsOn: surprise.sealedUntilLightsOn,
    isSealed,
    isWrapped,
    canUnwrap: !isAuthor && !isSealed && isWrapped,
    canEdit: isAuthor && isWrapped,
    unwrappedAt: surprise.unwrappedAt,
    createdAt: surprise.createdAt,
  };
}

/**
 * Authorization helper for Worker private photo endpoint (`GET /api/plots/:pairKey/surprises/:surpriseId/photo`).
 * Confirms the Surprise belongs to the Plot, has a photo, and the requesting Builder is either the author
 * or the partner after the Surprise is unsealed and unwrapped.
 */
export function canViewerReadSurprisePhoto(
  state: PlotState,
  surpriseId: string,
  viewerSlot: BuilderSlot,
): boolean {
  const surprise = state.surprises.find((s) => s.surpriseId === surpriseId);
  if (!surprise || !surprise.photoObjectKey) {
    return false;
  }
  if (surprise.authorSlot === viewerSlot) {
    return true;
  }
  const isSealed = surprise.sealedUntilLightsOn && !state.lightsOnFinaleTriggered;
  return !isSealed && surprise.unwrappedAt !== null;
}

/**
 * Projects full PlotState into a safe private BuilderPlotView for `viewerSlot`.
 * Strips `pairKeyHash` and applies anti-spoiler Surprise redaction.
 */
export function projectPlotForBuilder(state: PlotState, viewerSlot: BuilderSlot): BuilderPlotView {
  const viewerProfile = state.builders[viewerSlot];
  const lastSeenSeq = viewerProfile?.lastSeenSeq ?? 0;

  return {
    ...projectRoomDetails(state, viewerSlot),
    placedBricks: state.placedBricks.map((brick) => ({ ...brick, grid: { ...brick.grid } })),
    stageProgress: getStageProgress(state.placedBricks, state.stage, state.mode),
    unseenReplayEvents: getUnseenReplayEvents(state.events, viewerSlot, lastSeenSeq),
  };
}

// Full and incremental replies must make exactly the same privacy decisions.
export function projectRoomDetails(state: PlotState, viewerSlot: BuilderSlot) {
  return {
    ...(state.pictureBook ? { pictureBook: state.pictureBook } : {}),
    revision: state.revision ?? 0,
    plotId: state.plotId,
    publicId: state.publicId,
    viewerSlot,
    title: state.title,
    isSoloDemo: state.isSoloDemo,
    isPublished: state.isPublished,
    publishedAt: state.publishedAt,
    stage: state.stage,
    mode: state.mode,
    lightsOnFinaleTriggered: state.lightsOnFinaleTriggered,
    builders: {
      A: state.builders.A ? { ...state.builders.A } : null,
      B: state.builders.B ? { ...state.builders.B } : null,
    },
    surprises: state.surprises.map((surprise) =>
      projectSurpriseForBuilder(surprise, viewerSlot, state.lightsOnFinaleTriggered),
    ),
    latestSeq: state.latestSeq,
    reactionCounts: { ...state.reactionCounts },
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  };
}

/**
 * Projects a PlotState into the strictly public Village `PublicHouse` representation (ADR 0001).
 * Strips ALL Surprises, pairKeyHash, plotId, builder profiles, and private events.
 */
export function projectPublicHouse(state: PlotState): PublicHouse {
  const nicknameA = state.builders.A?.nickname;
  const nicknameB = state.builders.B?.nickname;
  let creatorsLabel: string | undefined;
  if (nicknameA && nicknameB) {
    creatorsLabel = `${nicknameA} & ${nicknameB}`;
  } else if (nicknameA) {
    creatorsLabel = nicknameA;
  } else if (nicknameB) {
    creatorsLabel = nicknameB;
  }

  return {
    publicId: state.publicId,
    title: state.title,
    ...(creatorsLabel !== undefined ? { creatorsLabel } : {}),
    isPublished: state.isPublished,
    isSeededSample: false,
    ...(state.pictureBook ? { picturePlan: state.pictureBook.planId } : {}),
    stage: state.stage,
    mode: state.mode,
    lightsOnFinaleTriggered: state.lightsOnFinaleTriggered,
    placedBricks: state.placedBricks.map((brick) => ({ ...brick, grid: { ...brick.grid } })),
    reactionCounts: {
      doorbell: state.reactionCounts.doorbell,
      snowSparkles: state.reactionCounts.snowSparkles,
    },
    publishedAt: state.publishedAt,
  };
}
