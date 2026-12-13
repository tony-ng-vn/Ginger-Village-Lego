export type BuilderSlot = 'A' | 'B';
export type StageNumber = 1 | 2 | 3 | 4;
export type PlotMode = 'guided' | 'free_remix';
export type RotationDeg = 0 | 90 | 180 | 270;
export type RotationSymmetry = 1 | 2 | 4;
export type BrickLayer = 'base' | 'interior' | 'walls' | 'roof' | 'exterior';
export type BrickCategory = 'structure' | 'decor';
export type SurpriseLayer = 'interior' | 'exterior';

export type SurpriseVessel =
  | 'photo_frame'
  | 'folded_letter'
  | 'keepsake_box'
  | 'mailbox_note';

export type ReactionKind = 'doorbell' | 'snow_sparkles';

export type EmoteKind = 'wave' | 'sparkle' | 'cheer' | 'heart' | 'cocoa';

export type BrickKind =
  | 'butter_brick'
  | 'biscuit_square'
  | 'icing_square'
  | 'icing_brick'
  | 'candy_square'
  | 'roof_beam'
  | 'heart_left'
  | 'heart_right'
  | 'sugar_pane'
  | 'door_panel'
  | 'door_latch'
  | 'light_strip'
  // Stage 1: Foundation, Floor & Cozy Interior
  | 'gingerbread_base_slab'
  | 'festive_rug'
  | 'hearth_fireplace'
  | 'mini_christmas_tree'
  | 'cocoa_table'
  | 'cozy_armchair'
  | 'interior_candlestick'
  // Stage 2: Gingerbread Walls, Windows & Door
  | 'gingerbread_back_wall'
  | 'window_wall_long'
  | 'window_wall'
  | 'candy_door_wall'
  | 'corner_icing_pillar'
  | 'candy_window_sill'
  | 'door_wreath'
  // Stage 3: Roof, Chimney & Piped Icing
  | 'roof_slope_panel'
  | 'roof_upper_panel'
  | 'roof_gable_wall'
  | 'roof_gable_peak'
  | 'brick_chimney'
  | 'icing_ridge_trim'
  | 'rooftop_gumdrop'
  // Stage 4: Candy, Fairy Lights & Snowy Yard
  | 'eaves_fairy_lights'
  | 'gumdrop_garden_border'
  | 'peppermint_candy_cane'
  | 'snowy_pine_tree'
  | 'pixel_snowman'
  | 'candy_mailbox'
  | 'yard_lantern'
  // Free Remix Extras
  | 'porch_step'
  | 'chocolate_fence'
  | 'gift_pile'
  | 'snow_bench'
  | 'star_topper'
  | 'peppermint_swirl_disc'
  | 'gumdrop_cluster';

export interface GridCoord {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface GridSize {
  readonly w: number;
  readonly h: number;
  readonly d: number;
}

export interface ColorVariantSpec {
  readonly key: string;
  readonly label: string;
  readonly primaryHex: string;
  readonly accentHex: string;
  readonly icingHex?: string;
  readonly emissiveHex?: string;
}

export interface BrickCatalogEntry {
  readonly brickKind: BrickKind;
  readonly label: string;
  readonly description: string;
  readonly category: BrickCategory;
  readonly defaultLayer: BrickLayer;
  readonly footprint: GridSize;
  readonly rotationSymmetry: RotationSymmetry;
  readonly colorVariants: readonly ColorVariantSpec[];
  readonly defaultColorVariant: string;
  readonly emissiveInNight?: boolean;
  readonly introducedInStage: StageNumber | 'free_remix';
  readonly availableInFreeRemix: boolean;
}

export interface BlueprintTarget {
  readonly targetId: string;
  readonly stage: StageNumber;
  readonly kit: BuilderSlot;
  readonly category: BrickCategory;
  readonly layer: BrickLayer;
  readonly brickKind: BrickKind;
  readonly grid: GridCoord;
  readonly requiredRotation: RotationDeg;
  readonly rotationSymmetry: RotationSymmetry;
  readonly defaultColorVariant: string;
}

export interface PlacedBrick {
  readonly brickId: string;
  readonly targetId: string | null;
  readonly brickKind: BrickKind;
  readonly layer: BrickLayer;
  readonly grid: GridCoord;
  readonly rotation: RotationDeg;
  readonly colorVariant: string;
  readonly placedBy: BuilderSlot;
  readonly placedAtSeq: number;
}

export interface SurpriseAnchor {
  readonly anchorId: string;
  readonly label: string;
  readonly layer: SurpriseLayer;
  readonly grid: GridCoord;
  readonly defaultRotation: RotationDeg;
  readonly allowedVessels: readonly SurpriseVessel[];
  readonly minStage: StageNumber;
}

export interface Surprise {
  readonly surpriseId: string;
  readonly authorSlot: BuilderSlot;
  readonly vessel: SurpriseVessel;
  readonly anchorId: string | null;
  readonly layer: SurpriseLayer;
  readonly grid: GridCoord;
  readonly rotation: RotationDeg;
  readonly note: string;
  readonly photoObjectKey: string | null;
  readonly sealedUntilLightsOn: boolean;
  readonly unwrappedAt: string | null;
  readonly createdAt: string;
}

export interface ProjectedSurprise {
  readonly surpriseId: string;
  readonly authorSlot: BuilderSlot;
  readonly vessel: SurpriseVessel;
  readonly anchorId: string | null;
  readonly layer: SurpriseLayer;
  readonly grid: GridCoord;
  readonly rotation: RotationDeg;
  readonly note: string | null;
  readonly photoObjectKey: string | null;
  readonly sealedUntilLightsOn: boolean;
  readonly isSealed: boolean;
  readonly isWrapped: boolean;
  readonly canUnwrap: boolean;
  readonly canEdit: boolean;
  readonly unwrappedAt: string | null;
  readonly createdAt: string;
}

export type PlotEvent =
  | {
      readonly seq: number;
      readonly actorSlot: BuilderSlot;
      readonly kind: 'brick_placed';
      readonly brick: PlacedBrick;
      readonly createdAt: string;
    }
  | {
      readonly seq: number;
      readonly actorSlot: BuilderSlot;
      readonly kind: 'brick_removed';
      readonly brickId: string;
      readonly removedBrick?: PlacedBrick;
      readonly createdAt: string;
    }
  | {
      readonly seq: number;
      readonly actorSlot: BuilderSlot;
      readonly kind: 'brick_recolored';
      readonly brickId: string;
      readonly colorVariant: string;
      readonly previousColorVariant?: string;
      readonly createdAt: string;
    }
  | {
      readonly seq: number;
      readonly actorSlot: BuilderSlot;
      readonly kind: 'stage_advanced';
      readonly toStage: StageNumber | 'free_remix';
      readonly createdAt: string;
    }
  | {
      readonly seq: number;
      readonly actorSlot: BuilderSlot;
      readonly kind: 'surprise_placed';
      readonly surpriseId: string;
      readonly layer: SurpriseLayer;
      readonly createdAt: string;
    }
  | {
      readonly seq: number;
      readonly actorSlot: BuilderSlot;
      readonly kind: 'surprise_unwrapped';
      readonly surpriseId: string;
      readonly createdAt: string;
    };

export interface BuilderProfile {
  readonly slot: BuilderSlot;
  readonly nickname: string;
  readonly claimedAt: string;
  readonly lastSeenSeq: number;
}

export interface ReactionCounts {
  readonly doorbell: number;
  readonly snowSparkles: number;
}

export interface PictureBook {
  readonly planId: string;
  // A move sent before a rewind must not put a discarded piece back.
  readonly edition: number;
  readonly readyBy: BuilderSlot | null;
}

export interface PlotState {
  readonly pictureBook?: PictureBook;
  // Older rooms predate revisions. A claim or a note edit need not create a replay event.
  readonly revision?: number;
  readonly plotId: string;
  readonly publicId: string;
  readonly pairKeyHash: string | null;
  readonly title: string;
  readonly isSoloDemo: boolean;
  readonly isPublished: boolean;
  readonly publishedAt: string | null;
  readonly stage: StageNumber;
  readonly mode: PlotMode;
  readonly lightsOnFinaleTriggered: boolean;
  readonly builders: {
    readonly A: BuilderProfile | null;
    readonly B: BuilderProfile | null;
  };
  readonly placedBricks: readonly PlacedBrick[];
  readonly surprises: readonly Surprise[];
  readonly events: readonly PlotEvent[];
  readonly latestSeq: number;
  readonly reactionCounts: ReactionCounts;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface KitStageProgress {
  readonly total: number;
  readonly placed: number;
  readonly remaining: number;
}

export interface StageProgressSummary {
  readonly stage: StageNumber;
  readonly mode: PlotMode;
  readonly kitA: KitStageProgress;
  readonly kitB: KitStageProgress;
  readonly totalPlaced: number;
  readonly totalTargets: number;
}

export interface BuilderPlotView {
  readonly pictureBook?: PictureBook;
  readonly revision?: number;
  readonly plotId: string;
  readonly publicId: string;
  readonly viewerSlot: BuilderSlot;
  readonly title: string;
  readonly isSoloDemo: boolean;
  readonly isPublished: boolean;
  readonly publishedAt: string | null;
  readonly stage: StageNumber;
  readonly mode: PlotMode;
  readonly lightsOnFinaleTriggered: boolean;
  readonly builders: {
    readonly A: BuilderProfile | null;
    readonly B: BuilderProfile | null;
  };
  readonly placedBricks: readonly PlacedBrick[];
  readonly surprises: readonly ProjectedSurprise[];
  readonly stageProgress: StageProgressSummary;
  readonly unseenReplayEvents: readonly PlotEvent[];
  readonly latestSeq: number;
  readonly reactionCounts: ReactionCounts;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PublicHouse {
  readonly picturePlan?: string;
  readonly publicId: string;
  readonly title: string;
  readonly creatorsLabel?: string;
  readonly isPublished: boolean;
  readonly isSeededSample: boolean;
  readonly stage: StageNumber;
  readonly mode: PlotMode;
  readonly lightsOnFinaleTriggered: boolean;
  readonly placedBricks: readonly PlacedBrick[];
  readonly reactionCounts: ReactionCounts;
  readonly publishedAt: string | null;
}

export type DomainErrorCode =
  | 'INVALID_BOOK'
  | 'BOOK_CHANGED'
  | 'FINISH_NOT_READY'
  | 'UNSUPPORTED_BRICK'
  | 'INVALID_BRICK_KIND'
  | 'INVALID_COLOR_VARIANT'
  | 'INVALID_ROTATION'
  | 'INVALID_GRID_BOUNDS'
  | 'CELL_OCCUPIED'
  | 'TARGET_REQUIRED'
  | 'TARGET_NOT_FOUND'
  | 'TARGET_WRONG_STAGE'
  | 'TARGET_WRONG_STEP'
  | 'TARGET_WRONG_KIT'
  | 'TARGET_OCCUPIED'
  | 'TARGET_BRICK_MISMATCH'
  | 'TARGET_GRID_MISMATCH'
  | 'BRICK_ID_IN_USE'
  | 'BRICK_NOT_FOUND'
  | 'BRICK_REMOVE_FORBIDDEN'
  | 'RECOLOR_ONLY_IN_FREE_REMIX'
  | 'INVALID_SURPRISE_NOTE'
  | 'INVALID_SURPRISE_VESSEL'
  | 'INVALID_SURPRISE_ANCHOR'
  | 'SURPRISE_ANCHOR_LOCKED'
  | 'SURPRISE_ANCHOR_OCCUPIED'
  | 'SURPRISE_NOT_FOUND'
  | 'SURPRISE_FORBIDDEN'
  | 'SURPRISE_ALREADY_UNWRAPPED'
  | 'SURPRISE_SEALED'
  | 'INVALID_NICKNAME'
  | 'SLOT_ALREADY_CLAIMED'
  | 'ALL_SLOTS_CLAIMED'
  | 'INVALID_TITLE'
  | 'SOLO_DEMO_PUBLISH_FORBIDDEN';

export interface DomainError {
  readonly code: DomainErrorCode;
  readonly message: string;
}

export type DomainResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: DomainError };
