import { editBook, type BookCommand } from './bookActions.js';
import { bookIndex, planBook, planById } from './housePlans.js';
import { fitProblem } from './pictureBook.js';
import { BLUEPRINT_BY_TARGET_ID, getBuildStep, getStageProgress } from './blueprint.js';
import {
  BRICK_CATALOG_BY_KIND,
  getBrickDefinition,
  getOccupiedCells,
  isColorVariantValid,
  isRotationEquivalent,
  isValidRotation,
  isWithinPlotBounds,
} from './bricks.js';
import {
  deleteSurprise,
  placeSurprise,
  unwrapSurprise,
  updateSurprise,
  type DeleteSurpriseCommand,
  type PlaceSurpriseCommand,
  type UnwrapSurpriseCommand,
  type UpdateSurpriseCommand,
} from './surprises.js';
import type {
  BrickKind,
  BrickLayer,
  BuilderProfile,
  BuilderSlot,
  DomainResult,
  GridCoord,
  PlacedBrick,
  PlotEvent,
  PlotMode,
  PlotState,
  ReactionKind,
  RotationDeg,
  StageNumber,
} from './types.js';

export const MAX_NICKNAME_LENGTH = 24;
export const MAX_HOUSE_TITLE_LENGTH = 60;

export interface CreateInitialPlotInput {
  readonly picturePlan?: string;
  readonly plotId: string;
  readonly publicId: string;
  readonly pairKeyHash?: string | null;
  readonly creatorNickname: string;
  readonly title?: string;
  readonly isSoloDemo?: boolean;
  readonly now: string;
}

export interface PlaceBrickCommand {
  readonly edition?: number;
  readonly brickId: string;
  readonly actorSlot: BuilderSlot;
  readonly brickKind: BrickKind;
  readonly targetId?: string | null;
  readonly grid: GridCoord;
  readonly rotation: RotationDeg;
  readonly colorVariant?: string;
  readonly layer?: BrickLayer;
  readonly now: string;
}

export interface RemoveBrickCommand {
  readonly brickId: string;
  readonly actorSlot: BuilderSlot;
  readonly now: string;
}

export interface RecolorBrickCommand {
  readonly brickId: string;
  readonly actorSlot: BuilderSlot;
  readonly colorVariant: string;
  readonly now: string;
}

export interface ClaimBuilderSlotInput {
  readonly slot?: BuilderSlot;
  readonly nickname: string;
  readonly now: string;
}

export type PlotCommand =
  | BookCommand
  | ({ readonly type: 'place_brick' } & PlaceBrickCommand)
  | ({ readonly type: 'remove_brick' } & RemoveBrickCommand)
  | ({ readonly type: 'recolor_brick' } & RecolorBrickCommand)
  | ({ readonly type: 'place_surprise' } & PlaceSurpriseCommand)
  | ({ readonly type: 'update_surprise' } & UpdateSurpriseCommand)
  | ({ readonly type: 'delete_surprise' } & DeleteSurpriseCommand)
  | ({ readonly type: 'unwrap_surprise' } & UnwrapSurpriseCommand);

export interface PlotTransition {
  readonly state: PlotState;
  readonly emittedEvents: readonly PlotEvent[];
}

export function sanitizeNickname(nickname: string): DomainResult<string> {
  const trimmed = nickname.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_NICKNAME_LENGTH) {
    return {
      ok: false,
      error: {
        code: 'INVALID_NICKNAME',
        message: `Nickname must be between 1 and ${MAX_NICKNAME_LENGTH} characters.`,
      },
    };
  }
  return { ok: true, value: trimmed };
}

export function deriveHouseTitle(
  nicknameA: string | null | undefined,
  nicknameB: string | null | undefined,
): string {
  if (nicknameA && nicknameB) {
    return `${nicknameA} & ${nicknameB}'s House`.slice(0, MAX_HOUSE_TITLE_LENGTH);
  }
  if (nicknameA) {
    return `${nicknameA}'s Gingerbread House`.slice(0, MAX_HOUSE_TITLE_LENGTH);
  }
  return 'Gingerbread House';
}

export function createInitialPlotState(input: CreateInitialPlotInput): PlotState {
  const nicknameTrimmed = input.creatorNickname.trim().slice(0, MAX_NICKNAME_LENGTH) || 'Builder A';
  const title =
    input.title && input.title.trim().length > 0
      ? input.title.trim().slice(0, MAX_HOUSE_TITLE_LENGTH)
      : deriveHouseTitle(nicknameTrimmed, null);

  const builderA: BuilderProfile = {
    slot: 'A',
    nickname: nicknameTrimmed,
    claimedAt: input.now,
    lastSeenSeq: 0,
  };

  return {
    ...(input.picturePlan ? { pictureBook: { planId: input.picturePlan, edition: 0, readyBy: null } } : {}),
    plotId: input.plotId,
    publicId: input.publicId,
    pairKeyHash: input.isSoloDemo ? null : (input.pairKeyHash ?? null),
    title,
    isSoloDemo: Boolean(input.isSoloDemo),
    isPublished: false,
    publishedAt: null,
    stage: 1,
    mode: 'guided',
    lightsOnFinaleTriggered: false,
    builders: {
      A: builderA,
      B: null,
    },
    placedBricks: [],
    surprises: [],
    events: [],
    latestSeq: 0,
    reactionCounts: {
      doorbell: 0,
      snowSparkles: 0,
    },
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export function claimBuilderSlot(
  state: PlotState,
  input: ClaimBuilderSlotInput,
): DomainResult<{ readonly state: PlotState; readonly slot: BuilderSlot }> {
  const nickResult = sanitizeNickname(input.nickname);
  if (!nickResult.ok) return nickResult;

  const targetSlot: BuilderSlot | null =
    input.slot ?? (state.builders.A === null ? 'A' : state.builders.B === null ? 'B' : null);

  if (targetSlot === null) {
    return {
      ok: false,
      error: {
        code: 'ALL_SLOTS_CLAIMED',
        message: 'Both Builder slots on this Plot have already been claimed.',
      },
    };
  }

  if (state.builders[targetSlot] !== null) {
    return {
      ok: false,
      error: {
        code: 'SLOT_ALREADY_CLAIMED',
        message: `Builder Slot ${targetSlot} is already claimed.`,
      },
    };
  }

  const profile: BuilderProfile = {
    slot: targetSlot,
    nickname: nickResult.value,
    claimedAt: input.now,
    lastSeenSeq: 0,
  };

  const nextBuilders = {
    A: targetSlot === 'A' ? profile : state.builders.A,
    B: targetSlot === 'B' ? profile : state.builders.B,
  };

  // Auto-update default single-builder title when Partner B joins.
  const defaultSingleTitle = deriveHouseTitle(state.builders.A?.nickname, null);
  const nextTitle =
    targetSlot === 'B' && state.title === defaultSingleTitle
      ? deriveHouseTitle(nextBuilders.A?.nickname, nextBuilders.B?.nickname)
      : state.title;

  return {
    ok: true,
    value: {
      slot: targetSlot,
      state: {
        ...state,
        title: nextTitle,
        builders: nextBuilders,
        updatedAt: input.now,
      },
    },
  };
}

export function computeOccupiedCellMap(
  placedBricks: readonly PlacedBrick[],
  excludeBrickId?: string,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const brick of placedBricks) {
    if (excludeBrickId && brick.brickId === excludeBrickId) continue;
    const def = BRICK_CATALOG_BY_KIND[brick.brickKind];
    if (!def) continue;
    const cells = getOccupiedCells(brick.grid, def.footprint, brick.rotation);
    for (const key of cells) {
      map.set(key, brick.brickId);
    }
  }
  return map;
}

export function placeBrick(
  state: PlotState,
  command: PlaceBrickCommand,
): DomainResult<PlotTransition> {
  const book = state.pictureBook;
  if (book && (state.mode === 'guided' ? command.edition !== book.edition : command.targetId != null)) {
    return { ok: false, error: { code: 'BOOK_CHANGED', message: 'The book changed. Pick up your piece again.' } };
  }
  // Replay, removals and recolors all identify a piece by this id.
  if (state.placedBricks.some(brick => brick.brickId === command.brickId)) {
    return {
      ok: false,
      error: { code: 'BRICK_ID_IN_USE', message: 'That piece is already in the house.' },
    };
  }
  const brickDef = getBrickDefinition(command.brickKind);
  if (!brickDef) {
    return {
      ok: false,
      error: {
        code: 'INVALID_BRICK_KIND',
        message: `Unknown brickKind "${String(command.brickKind)}".`,
      },
    };
  }

  if (!isValidRotation(command.rotation)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_ROTATION',
        message: `Rotation must be 0, 90, 180, or 270.`,
      },
    };
  }

  const colorVariant = command.colorVariant ?? brickDef.defaultColorVariant;
  if (!isColorVariantValid(command.brickKind, colorVariant)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_COLOR_VARIANT',
        message: `Color variant "${colorVariant}" is not valid for "${command.brickKind}".`,
      },
    };
  }

  if (state.mode === 'guided') {
    if (!command.targetId) {
      return {
        ok: false,
        error: {
          code: 'TARGET_REQUIRED',
          message: 'A blueprint targetId is required while in guided mode.',
        },
      };
    }

    const target = BLUEPRINT_BY_TARGET_ID[command.targetId];
    if (!target || target.targetId !== command.targetId) {
      return {
        ok: false,
        error: {
          code: 'TARGET_NOT_FOUND',
          message: `Blueprint target "${command.targetId}" does not exist.`,
        },
      };
    }

    if (target.stage !== state.stage) {
      return {
        ok: false,
        error: {
          code: 'TARGET_WRONG_STAGE',
          message: `Target "${target.targetId}" belongs to Stage ${target.stage}, not Stage ${state.stage}.`,
        },
      };
    }

    if (target.kit !== command.actorSlot) {
      return {
        ok: false,
        error: {
          code: 'TARGET_WRONG_KIT',
          message: `Target "${target.targetId}" belongs to Kit ${target.kit} and cannot be placed by Kit ${command.actorSlot}.`,
        },
      };
    }

    if (state.placedBricks.some((b) => b.targetId === target.targetId)) {
      return {
        ok: false,
        error: {
          code: 'TARGET_OCCUPIED',
          message: `Target "${target.targetId}" has already been placed.`,
        },
      };
    }

    if (!book && command.brickKind !== target.brickKind) {
      return {
        ok: false,
        error: {
          code: 'TARGET_BRICK_MISMATCH',
          message: `Target "${target.targetId}" requires "${target.brickKind}", got "${command.brickKind}".`,
        },
      };
    }

    if (!book && (
      command.grid.x !== target.grid.x ||
      command.grid.y !== target.grid.y ||
      command.grid.z !== target.grid.z
    )) {
      return {
        ok: false,
        error: {
          code: 'TARGET_GRID_MISMATCH',
          message: `Target "${target.targetId}" expects grid (${target.grid.x},${target.grid.y},${target.grid.z}).`,
        },
      };
    }

    if (!book && !isRotationEquivalent(command.rotation, target.requiredRotation, target.rotationSymmetry)) {
      return {
        ok: false,
        error: {
          code: 'INVALID_ROTATION',
          message: `Brick rotation ${command.rotation} degrees does not match target orientation ${target.requiredRotation} degrees.`,
        },
      };
    }

    const step = getBuildStep(state.placedBricks, state.stage);
    if (step?.[command.actorSlot]?.targetId !== target.targetId) {
      return {
        ok: false,
        error: { code: 'TARGET_WRONG_STEP', message: 'Finish the current page together first.' },
      };
    }

    let guide = target;
    if (book) {
      const plan = planById(book.planId);
      const index = bookIndex(command.targetId);
      if (!plan || index === undefined) {
        return { ok: false, error: { code: 'INVALID_BOOK', message: 'That page is missing from this book.' } };
      }
      guide = planBook(plan)[index]!;
      const blocked = fitProblem(state.placedBricks, command);
      if (blocked === 'outside') {
        return { ok: false, error: { code: 'INVALID_GRID_BOUNDS', message: 'Keep the whole piece inside the table.' } };
      }
      if (blocked === 'occupied') {
        return { ok: false, error: { code: 'CELL_OCCUPIED', message: 'Those studs are taken. Try another spot.' } };
      }
      if (blocked === 'unsupported') {
        return { ok: false, error: { code: 'UNSUPPORTED_BRICK', message: 'Connect at least one stud or set it on the base.' } };
      }
    }
    const guidedColor = command.colorVariant ?? (guide.brickKind === command.brickKind
      ? guide.defaultColorVariant : brickDef.defaultColorVariant);
    const placedSeq = state.latestSeq + 1;
    const newBrick: PlacedBrick = {
      brickId: command.brickId,
      targetId: target.targetId,
      brickKind: command.brickKind,
      layer: guide.brickKind === command.brickKind ? guide.layer : brickDef.defaultLayer,
      grid: { ...command.grid },
      rotation: command.rotation,
      colorVariant: guidedColor,
      placedBy: command.actorSlot,
      placedAtSeq: placedSeq,
    };

    const nextBricks = [...state.placedBricks, newBrick];
    const placedEvent: PlotEvent = {
      seq: placedSeq,
      actorSlot: command.actorSlot,
      kind: 'brick_placed',
      brick: newBrick,
      createdAt: command.now,
    };

    const emittedEvents: PlotEvent[] = [placedEvent];
    let nextStage: StageNumber = state.stage;
    let nextMode: PlotMode = state.mode;
    let nextLightsOn = state.lightsOnFinaleTriggered;
    let latestSeq = placedSeq;

    // Strict two-Builder Stage advancement gate (ADR 0003):
    // Stage advances ONLY when BOTH Kit A and Kit B have 0 remaining targets.
    const progress = getStageProgress(nextBricks, state.stage, state.mode);
    // Picture builds keep the last page open until both people choose to finish.
    if ((!book || state.stage < 4) && progress.kitA.remaining === 0 && progress.kitB.remaining === 0) {
      latestSeq += 1;
      if (state.stage < 4) {
        nextStage = (state.stage + 1) as StageNumber;
        emittedEvents.push({
          seq: latestSeq,
          actorSlot: command.actorSlot,
          kind: 'stage_advanced',
          toStage: nextStage,
          createdAt: command.now,
        });
      } else {
        nextMode = 'free_remix';
        nextLightsOn = true;
        emittedEvents.push({
          seq: latestSeq,
          actorSlot: command.actorSlot,
          kind: 'stage_advanced',
          toStage: 'free_remix',
          createdAt: command.now,
        });
      }
    }

    return {
      ok: true,
      value: {
        state: {
          ...state,
          ...(book?.readyBy ? { pictureBook: { ...book, readyBy: null } } : {}),
          stage: nextStage,
          mode: nextMode,
          lightsOnFinaleTriggered: nextLightsOn,
          placedBricks: nextBricks,
          events: [...state.events, ...emittedEvents],
          latestSeq,
          updatedAt: command.now,
        },
        emittedEvents,
      },
    };
  }

  // Free Remix placement: any valid Brick on any unoccupied cell inside bounds, zero collapse physics.
  if (!isWithinPlotBounds(command.grid, brickDef.footprint, command.rotation)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_GRID_BOUNDS',
        message: 'Brick placement lies outside the 16x16 Plot bounds.',
      },
    };
  }

  const occupiedMap = computeOccupiedCellMap(state.placedBricks);
  const candidateCells = getOccupiedCells(command.grid, brickDef.footprint, command.rotation);
  for (const key of candidateCells) {
    if (occupiedMap.has(key)) {
      return {
        ok: false,
        error: {
          code: 'CELL_OCCUPIED',
          message: `Grid cell (${key}) is already occupied by another Brick.`,
        },
      };
    }
  }

  const placedSeq = state.latestSeq + 1;
  const newBrick: PlacedBrick = {
    brickId: command.brickId,
    targetId: null,
    brickKind: command.brickKind,
    layer: command.layer ?? brickDef.defaultLayer,
    grid: { ...command.grid },
    rotation: command.rotation,
    colorVariant,
    placedBy: command.actorSlot,
    placedAtSeq: placedSeq,
  };

  const placedEvent: PlotEvent = {
    seq: placedSeq,
    actorSlot: command.actorSlot,
    kind: 'brick_placed',
    brick: newBrick,
    createdAt: command.now,
  };

  return {
    ok: true,
    value: {
      state: {
        ...state,
        placedBricks: [...state.placedBricks, newBrick],
        events: [...state.events, placedEvent],
        latestSeq: placedSeq,
        updatedAt: command.now,
      },
      emittedEvents: [placedEvent],
    },
  };
}

export function removeBrick(
  state: PlotState,
  command: RemoveBrickCommand,
): DomainResult<PlotTransition> {
  const existing = state.placedBricks.find((b) => b.brickId === command.brickId);
  if (!existing) {
    return {
      ok: false,
      error: {
        code: 'BRICK_NOT_FOUND',
        message: `Brick "${command.brickId}" was not found.`,
      },
    };
  }

  if (existing.targetId !== null) {
    if (state.pictureBook) {
      return { ok: false, error: { code: 'BRICK_REMOVE_FORBIDDEN', message: 'Use the book to go back to this step.' } };
    }
    // Guided Brick: removable only by its placing Builder while its Stage is still active.
    const target = BLUEPRINT_BY_TARGET_ID[existing.targetId];
    if (
      state.mode !== 'guided' ||
      !target ||
      target.stage !== state.stage ||
      existing.placedBy !== command.actorSlot
    ) {
      return {
        ok: false,
        error: {
          code: 'BRICK_REMOVE_FORBIDDEN',
          message:
            'Guided Bricks can only be removed by the Builder who placed them before the Stage completes.',
        },
      };
    }
  } else if (state.mode !== 'free_remix') {
    return {
      ok: false,
      error: {
        code: 'BRICK_REMOVE_FORBIDDEN',
        message: 'Free Remix Bricks can only be removed in Free Remix mode.',
      },
    };
  }

  const nextSeq = state.latestSeq + 1;
  const event: PlotEvent = {
    seq: nextSeq,
    actorSlot: command.actorSlot,
    kind: 'brick_removed',
    brickId: existing.brickId,
    removedBrick: existing,
    createdAt: command.now,
  };

  // Zero gravity or collapse: only this Brick is removed; neighboring Bricks remain untouched.
  return {
    ok: true,
    value: {
      state: {
        ...state,
        placedBricks: state.placedBricks.filter((b) => b.brickId !== existing.brickId),
        events: [...state.events, event],
        latestSeq: nextSeq,
        updatedAt: command.now,
      },
      emittedEvents: [event],
    },
  };
}

export function recolorBrick(
  state: PlotState,
  command: RecolorBrickCommand,
): DomainResult<PlotTransition> {
  if (state.mode !== 'free_remix') {
    return {
      ok: false,
      error: {
        code: 'RECOLOR_ONLY_IN_FREE_REMIX',
        message: 'Candy and gingerbread color swaps unlock in Free Remix after Stage 4.',
      },
    };
  }

  const existing = state.placedBricks.find((b) => b.brickId === command.brickId);
  if (!existing) {
    return {
      ok: false,
      error: {
        code: 'BRICK_NOT_FOUND',
        message: `Brick "${command.brickId}" was not found.`,
      },
    };
  }

  if (!isColorVariantValid(existing.brickKind, command.colorVariant)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_COLOR_VARIANT',
        message: `Color variant "${command.colorVariant}" is not valid for "${existing.brickKind}".`,
      },
    };
  }

  const nextSeq = state.latestSeq + 1;
  const event: PlotEvent = {
    seq: nextSeq,
    actorSlot: command.actorSlot,
    kind: 'brick_recolored',
    brickId: existing.brickId,
    colorVariant: command.colorVariant,
    previousColorVariant: existing.colorVariant,
    createdAt: command.now,
  };

  return {
    ok: true,
    value: {
      state: {
        ...state,
        placedBricks: state.placedBricks.map((b) =>
          b.brickId === existing.brickId ? { ...b, colorVariant: command.colorVariant } : b,
        ),
        events: [...state.events, event],
        latestSeq: nextSeq,
        updatedAt: command.now,
      },
      emittedEvents: [event],
    },
  };
}

export function setPlotPublished(
  state: PlotState,
  input: { readonly isPublished: boolean; readonly title?: string; readonly now: string },
): DomainResult<PlotState> {
  if (state.isSoloDemo) {
    return {
      ok: false,
      error: {
        code: 'SOLO_DEMO_PUBLISH_FORBIDDEN',
        message: 'Solo Demo Plots are temporary and cannot be published to the Village.',
      },
    };
  }

  let nextTitle = state.title;
  if (input.title !== undefined) {
    const trimmed = input.title.trim();
    if (trimmed.length < 1 || trimmed.length > MAX_HOUSE_TITLE_LENGTH) {
      return {
        ok: false,
        error: {
          code: 'INVALID_TITLE',
          message: `House title must be between 1 and ${MAX_HOUSE_TITLE_LENGTH} characters.`,
        },
      };
    }
    nextTitle = trimmed;
  }

  return {
    ok: true,
    value: {
      ...state,
      title: nextTitle,
      isPublished: input.isPublished,
      publishedAt: input.isPublished ? (state.publishedAt ?? input.now) : null,
      updatedAt: input.now,
    },
  };
}

export function acknowledgeReplay(
  state: PlotState,
  slot: BuilderSlot,
  seenSeq: number,
  now: string,
): PlotState {
  const existingProfile = state.builders[slot];
  if (!existingProfile) {
    return state;
  }
  const clampedSeq = Math.max(existingProfile.lastSeenSeq, Math.min(seenSeq, state.latestSeq));
  if (clampedSeq === existingProfile.lastSeenSeq) {
    return state;
  }

  const updatedProfile: BuilderProfile = {
    ...existingProfile,
    lastSeenSeq: clampedSeq,
  };

  return {
    ...state,
    builders: {
      A: slot === 'A' ? updatedProfile : state.builders.A,
      B: slot === 'B' ? updatedProfile : state.builders.B,
    },
    updatedAt: now,
  };
}

export function incrementReactionCount(state: PlotState, kind: ReactionKind): PlotState {
  return {
    ...state,
    reactionCounts: {
      doorbell: state.reactionCounts.doorbell + (kind === 'doorbell' ? 1 : 0),
      snowSparkles: state.reactionCounts.snowSparkles + (kind === 'snow_sparkles' ? 1 : 0),
    },
  };
}

export function applyPlotCommand(
  state: PlotState,
  command: PlotCommand,
): DomainResult<PlotTransition> {
  switch (command.type) {
    case 'rewind_book':
    case 'finish_book':
      return editBook(state, command);
    case 'place_brick':
      return placeBrick(state, command);
    case 'remove_brick':
      return removeBrick(state, command);
    case 'recolor_brick':
      return recolorBrick(state, command);
    case 'place_surprise':
      return placeSurprise(state, command);
    case 'update_surprise':
      return updateSurprise(state, command);
    case 'delete_surprise':
      return deleteSurprise(state, command);
    case 'unwrap_surprise':
      return unwrapSurprise(state, command);
  }
}
