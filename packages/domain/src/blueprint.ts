import { BRICK_CATALOG_BY_KIND } from './bricks.js';
import type {
  BlueprintTarget,
  BrickKind,
  BuilderSlot,
  GridCoord,
  PlacedBrick,
  PlotMode,
  RotationDeg,
  StageNumber,
  StageProgressSummary,
  SurpriseAnchor,
} from './types.js';

export interface StageMetadata {
  readonly stage: StageNumber;
  readonly title: string;
  readonly shortTitle: string;
  readonly subtitle: string;
}

export const STAGE_METADATA: Readonly<Record<StageNumber, StageMetadata>> = {
  1: {
    stage: 1,
    title: 'Foundation, Floor & Cozy Interior',
    shortTitle: 'Foundation & Interior',
    subtitle: 'Lay the gingerbread floor and furnish the warm hearth room together.',
  },
  2: {
    stage: 2,
    title: 'Gingerbread Walls, Windows & Door',
    shortTitle: 'Walls & Windows',
    subtitle: 'Raise spiced walls, glowing sugar-glass windows, and the peppermint door.',
  },
  3: {
    stage: 3,
    title: 'Roof, Chimney & Piped Icing',
    shortTitle: 'Roof & Icing',
    subtitle: 'Snap on the Lift-off Roof, snow-capped chimney, and royal-icing ridges.',
  },
  4: {
    stage: 4,
    title: 'Candy, Fairy Lights & Snowy Yard',
    shortTitle: 'Yard & Lights',
    subtitle: 'String the fairy lights and decorate the snowy yard for the Lights On finale.',
  },
};

function makeTarget(
  targetId: string,
  stage: StageNumber,
  kit: BuilderSlot,
  brickKind: BrickKind,
  grid: GridCoord,
  requiredRotation: RotationDeg = 0,
  overrides?: {
    layer?: BlueprintTarget['layer'];
    category?: BlueprintTarget['category'];
    defaultColorVariant?: string;
  },
): BlueprintTarget {
  const def = BRICK_CATALOG_BY_KIND[brickKind];
  return {
    targetId,
    stage,
    kit,
    category: overrides?.category ?? def.category,
    layer: overrides?.layer ?? def.defaultLayer,
    brickKind,
    grid,
    requiredRotation,
    rotationSymmetry: def.rotationSymmetry,
    defaultColorVariant: overrides?.defaultColorVariant ?? def.defaultColorVariant,
  };
}

/**
 * Canonical 4-Stage Balanced Split Kit Blueprint (44 guided targets: 22 Kit A, 22 Kit B).
 *
 * Spatial guarantees on the 16x16 stud Plot baseplate (x: 0..15, z: 0..15):
 * - House footprint: x=4..11, z=4..11; front door faces +z (z=11).
 * - Base slabs: y=0 (layer 'base').
 * - Cozy interior: x=5..10, z=5..10, y=1..2 (layer 'interior').
 * - Perimeter walls + corner pillars + sills/wreath: y=1..3 (layer 'walls').
 * - Lift-off Roof assembly (ALL Stage 3 targets): strictly y>=4 on layer 'roof'.
 * - Snowy yard & eaves lights (Stage 4): surrounding yard & eaves outside walls/roof.
 *
 * ADR 0003 balance invariant per Stage:
 * - Stage 1 (8):  Structure A=1 B=1 (diff 0), Decor A=3 B=3 (diff 0) -> A=4, B=4
 * - Stage 2 (13): Structure A=3 B=3 (diff 0), Decor A=4 B=3 (diff 1) -> A=7, B=6
 * - Stage 3 (12): Structure A=4 B=4 (diff 0), Decor A=2 B=2 (diff 0) -> A=6, B=6
 * - Stage 4 (11): Structure A=2 B=2 (diff 0), Decor A=3 B=4 (diff 1) -> A=5, B=6
 */
const BUILD_STEPS = [
  { title: 'The first floor', targets: [
    makeTarget('s1_base_back', 1, 'A', 'gingerbread_base_slab', { x: 4, y: 0, z: 4 }, 0),
    makeTarget('s1_base_front', 1, 'B', 'gingerbread_base_slab', { x: 4, y: 0, z: 8 }, 0),
  ] },
  { title: 'By the fire', targets: [
    makeTarget('s1_fireplace', 1, 'B', 'hearth_fireplace', { x: 7, y: 1, z: 5 }, 0),
    makeTarget('s1_rug', 1, 'A', 'festive_rug', { x: 7, y: 1, z: 7 }, 0),
  ] },
  { title: 'A quiet corner', targets: [
    makeTarget('s1_mini_tree', 1, 'A', 'mini_christmas_tree', { x: 5, y: 1, z: 5 }, 0),
    makeTarget('s1_armchair', 1, 'B', 'cozy_armchair', { x: 5, y: 1, z: 8 }, 90),
  ] },
  { title: 'Cocoa for two', targets: [
    makeTarget('s1_cocoa_table', 1, 'B', 'cocoa_table', { x: 10, y: 1, z: 7 }, 0),
    makeTarget('s1_candlestick', 1, 'A', 'interior_candlestick', { x: 10, y: 1, z: 5 }, 0),
  ] },
  { title: 'The back walls', targets: [
    makeTarget('s2_back_wall', 2, 'A', 'gingerbread_back_wall', { x: 5, y: 1, z: 4 }, 0),
    makeTarget('s2_left_wall', 2, 'B', 'window_wall_long', { x: 4, y: 1, z: 5 }, 270),
  ] },
  { title: 'Sugar glass', targets: [
    makeTarget('s2_right_wall', 2, 'A', 'window_wall_long', { x: 11, y: 1, z: 5 }, 90),
    makeTarget('s2_front_left_win', 2, 'B', 'window_wall', { x: 5, y: 1, z: 11 }, 0),
  ] },
  { title: 'The front door', targets: [
    makeTarget('s2_front_door', 2, 'A', 'candy_door_wall', { x: 7, y: 1, z: 11 }, 0),
    makeTarget('s2_front_right_win', 2, 'B', 'window_wall', { x: 9, y: 1, z: 11 }, 0),
  ] },
  { title: 'Front corners', targets: [
    makeTarget('s2_corner_fl', 2, 'A', 'corner_icing_pillar', { x: 4, y: 1, z: 11 }, 0),
    makeTarget('s2_corner_fr', 2, 'B', 'corner_icing_pillar', { x: 11, y: 1, z: 11 }, 0),
  ] },
  { title: 'Back corners', targets: [
    makeTarget('s2_corner_bl', 2, 'B', 'corner_icing_pillar', { x: 4, y: 1, z: 4 }, 0),
    makeTarget('s2_corner_br', 2, 'A', 'corner_icing_pillar', { x: 11, y: 1, z: 4 }, 0),
  ] },
  { title: 'Frost the windows', targets: [
    makeTarget('s2_sill_left', 2, 'A', 'candy_window_sill', { x: 5, y: 1, z: 12 }, 0),
    makeTarget('s2_sill_right', 2, 'B', 'candy_window_sill', { x: 9, y: 1, z: 12 }, 0),
    makeTarget('s2_door_wreath', 2, 'A', 'door_wreath', { x: 7, y: 3, z: 12 }, 0),
  ] },
  { title: 'The first slopes', targets: [
    makeTarget('s3_roof_low_left', 3, 'A', 'roof_slope_panel', { x: 3, y: 4, z: 4 }, 0),
    makeTarget('s3_roof_low_right', 3, 'B', 'roof_slope_panel', { x: 11, y: 4, z: 4 }, 180),
  ] },
  { title: 'The gables', targets: [
    makeTarget('s3_gable_back', 3, 'B', 'roof_gable_wall', { x: 5, y: 4, z: 4 }, 0),
    makeTarget('s3_gable_front', 3, 'A', 'roof_gable_wall', { x: 5, y: 4, z: 11 }, 0),
  ] },
  { title: 'Snowy slopes', targets: [
    makeTarget('s3_roof_up_left', 3, 'B', 'roof_upper_panel', { x: 5, y: 5, z: 4 }, 0),
    makeTarget('s3_roof_up_right', 3, 'A', 'roof_upper_panel', { x: 9, y: 5, z: 4 }, 180),
  ] },
  { title: 'The chimney', targets: [
    makeTarget('s3_roof_peak', 3, 'A', 'roof_gable_peak', { x: 7, y: 5, z: 4 }, 0),
    makeTarget('s3_chimney', 3, 'B', 'brick_chimney', { x: 9, y: 6, z: 5 }, 0),
  ] },
  { title: 'Pipe the icing', targets: [
    makeTarget('s3_icing_back', 3, 'B', 'icing_ridge_trim', { x: 7, y: 7, z: 4 }, 0),
    makeTarget('s3_icing_front', 3, 'A', 'icing_ridge_trim', { x: 7, y: 7, z: 8 }, 0),
  ] },
  { title: 'Gumdrops', targets: [
    makeTarget('s3_gumdrop_left', 3, 'A', 'rooftop_gumdrop', { x: 3, y: 5, z: 10 }, 0, {
      defaultColorVariant: 'berry_glaze',
    }),
    makeTarget('s3_gumdrop_right', 3, 'B', 'rooftop_gumdrop', { x: 12, y: 5, z: 10 }, 0, {
      defaultColorVariant: 'mint_frost',
    }),
  ] },
  { title: 'The garden', targets: [
    makeTarget('s4_border_left', 4, 'B', 'gumdrop_garden_border', { x: 3, y: 0, z: 14 }, 0),
    makeTarget('s4_border_right', 4, 'A', 'gumdrop_garden_border', { x: 10, y: 0, z: 14 }, 0),
  ] },
  { title: 'Candy canes', targets: [
    makeTarget('s4_cane_left', 4, 'A', 'peppermint_candy_cane', { x: 6, y: 0, z: 13 }, 0),
    makeTarget('s4_cane_right', 4, 'B', 'peppermint_candy_cane', { x: 9, y: 0, z: 13 }, 180),
  ] },
  { title: 'A snowy grove', targets: [
    makeTarget('s4_pine_left', 4, 'B', 'snowy_pine_tree', { x: 1, y: 0, z: 5 }, 0),
    makeTarget('s4_pine_right', 4, 'B', 'snowy_pine_tree', { x: 13, y: 0, z: 5 }, 0),
    makeTarget('s4_snowman', 4, 'A', 'pixel_snowman', { x: 1, y: 0, z: 11 }, 0),
  ] },
  { title: 'The mailbox', targets: [
    makeTarget('s4_mailbox', 4, 'B', 'candy_mailbox', { x: 13, y: 0, z: 12 }, 0),
    makeTarget('s4_yard_lantern', 4, 'A', 'yard_lantern', { x: 13, y: 0, z: 9 }, 0),
  ] },
  { title: 'Lights on', targets: [
    makeTarget('s4_eaves_lights_front', 4, 'A', 'eaves_fairy_lights', { x: 5, y: 4, z: 12 }, 0),
    makeTarget('s4_eaves_lights_back', 4, 'B', 'eaves_fairy_lights', { x: 5, y: 4, z: 3 }, 0),
  ] },
];

export const CANONICAL_BLUEPRINT: readonly BlueprintTarget[] = BUILD_STEPS.flatMap((s) => s.targets);

// Derive the page from saved bricks so older, partially built houses and removals work too.
export function getBuildStep(bricks: readonly Pick<PlacedBrick, 'targetId'>[], stage: StageNumber) {
  const placed = new Set(bricks.map((b) => b.targetId));
  const index = BUILD_STEPS.findIndex(({ targets }) =>
    targets.some((t) => t.stage === stage && !placed.has(t.targetId)),
  );
  const step = BUILD_STEPS[index];
  if (!step) return null;

  function next(slot: BuilderSlot) {
    return step?.targets.find((t) => t.kit === slot && !placed.has(t.targetId)) ?? null;
  }

  return {
    number: index + 1,
    total: BUILD_STEPS.length,
    title: step.title,
    A: next('A'),
    B: next('B'),
  };
}

export const BLUEPRINT_BY_TARGET_ID: Readonly<Record<string, BlueprintTarget>> = Object.fromEntries(
  CANONICAL_BLUEPRINT.map((target) => [target.targetId, target]),
);

export const SURPRISE_ANCHORS: readonly SurpriseAnchor[] = [
  // Interior anchors (unlock in Stage 1 alongside the floor & cozy interior)
  {
    anchorId: 'anchor_interior_hearth_left',
    label: 'By the Hearth (Left)',
    layer: 'interior',
    grid: { x: 6, y: 1, z: 5 },
    defaultRotation: 0,
    allowedVessels: ['keepsake_box', 'folded_letter', 'photo_frame'],
    minStage: 1,
  },
  {
    anchorId: 'anchor_interior_hearth_right',
    label: 'By the Hearth (Right)',
    layer: 'interior',
    grid: { x: 9, y: 1, z: 5 },
    defaultRotation: 0,
    allowedVessels: ['photo_frame', 'keepsake_box', 'folded_letter'],
    minStage: 1,
  },
  {
    anchorId: 'anchor_interior_mantel',
    label: 'Fireplace Mantel',
    layer: 'interior',
    grid: { x: 7, y: 3, z: 5 },
    defaultRotation: 0,
    allowedVessels: ['photo_frame', 'folded_letter'],
    minStage: 1,
  },
  {
    anchorId: 'anchor_interior_cocoa_top',
    label: 'On the Cocoa Table',
    layer: 'interior',
    grid: { x: 10, y: 2, z: 7 },
    defaultRotation: 270,
    allowedVessels: ['folded_letter', 'photo_frame', 'keepsake_box'],
    minStage: 1,
  },
  {
    anchorId: 'anchor_interior_corner_fl',
    label: 'Front-Left Cozy Corner',
    layer: 'interior',
    grid: { x: 5, y: 1, z: 10 },
    defaultRotation: 0,
    allowedVessels: ['keepsake_box', 'folded_letter', 'photo_frame'],
    minStage: 1,
  },
  {
    anchorId: 'anchor_interior_corner_fr',
    label: 'Front-Right Cozy Corner',
    layer: 'interior',
    grid: { x: 10, y: 1, z: 10 },
    defaultRotation: 0,
    allowedVessels: ['keepsake_box', 'photo_frame', 'folded_letter'],
    minStage: 1,
  },

  // Exterior anchors (yard & mailbox spots)
  {
    anchorId: 'anchor_exterior_porch',
    label: 'Front Doorstep',
    layer: 'exterior',
    grid: { x: 7, y: 0, z: 12 },
    defaultRotation: 0,
    allowedVessels: ['keepsake_box', 'folded_letter'],
    minStage: 1,
  },
  {
    anchorId: 'anchor_exterior_snowman_side',
    label: 'Beside the Snowman',
    layer: 'exterior',
    grid: { x: 3, y: 0, z: 12 },
    defaultRotation: 0,
    allowedVessels: ['keepsake_box', 'photo_frame', 'folded_letter'],
    minStage: 1,
  },
  {
    anchorId: 'anchor_exterior_back_garden',
    label: 'Secret Backyard Nook',
    layer: 'exterior',
    grid: { x: 7, y: 0, z: 2 },
    defaultRotation: 180,
    allowedVessels: ['keepsake_box', 'folded_letter', 'photo_frame'],
    minStage: 1,
  },
  {
    anchorId: 'anchor_exterior_mailbox',
    label: 'Inside the Candy Mailbox',
    layer: 'exterior',
    grid: { x: 13, y: 2, z: 12 },
    defaultRotation: 0,
    allowedVessels: ['mailbox_note', 'folded_letter'],
    minStage: 4,
  },
] as const;

export const SURPRISE_ANCHORS_BY_ID: Readonly<Record<string, SurpriseAnchor>> = Object.fromEntries(
  SURPRISE_ANCHORS.map((anchor) => [anchor.anchorId, anchor]),
);

export function getStageTargets(stage: StageNumber): readonly BlueprintTarget[] {
  return CANONICAL_BLUEPRINT.filter((target) => target.stage === stage);
}

export function getStageKitTargets(
  stage: StageNumber,
  kit: BuilderSlot,
): readonly BlueprintTarget[] {
  return CANONICAL_BLUEPRINT.filter((target) => target.stage === stage && target.kit === kit);
}

export function getStageProgress(
  placedBricks: readonly PlacedBrick[],
  stage: StageNumber,
  mode: PlotMode,
): StageProgressSummary {
  const placedTargetIds = new Set<string>();
  for (const brick of placedBricks) {
    if (brick.targetId !== null) {
      placedTargetIds.add(brick.targetId);
    }
  }

  const stageTargets = getStageTargets(stage);
  let kitATotal = 0;
  let kitAPlaced = 0;
  let kitBTotal = 0;
  let kitBPlaced = 0;

  for (const target of stageTargets) {
    const isPlaced = placedTargetIds.has(target.targetId);
    if (target.kit === 'A') {
      kitATotal += 1;
      if (isPlaced) kitAPlaced += 1;
    } else {
      kitBTotal += 1;
      if (isPlaced) kitBPlaced += 1;
    }
  }

  return {
    stage,
    mode,
    kitA: {
      total: kitATotal,
      placed: kitAPlaced,
      remaining: kitATotal - kitAPlaced,
    },
    kitB: {
      total: kitBTotal,
      placed: kitBPlaced,
      remaining: kitBTotal - kitBPlaced,
    },
    totalPlaced: placedTargetIds.size,
    totalTargets: CANONICAL_BLUEPRINT.length,
  };
}

export function getRemainingTargetsForKit(
  placedBricks: readonly PlacedBrick[],
  stage: StageNumber,
  kit: BuilderSlot,
): readonly BlueprintTarget[] {
  const placedTargetIds = new Set<string>();
  for (const brick of placedBricks) {
    if (brick.targetId !== null) {
      placedTargetIds.add(brick.targetId);
    }
  }
  return CANONICAL_BLUEPRINT.filter(
    (target) => target.stage === stage && target.kit === kit && !placedTargetIds.has(target.targetId),
  );
}

export function getRemainingKitBrickCounts(
  placedBricks: readonly PlacedBrick[],
  stage: StageNumber,
  kit: BuilderSlot,
): Partial<Record<BrickKind, number>> {
  const counts: Partial<Record<BrickKind, number>> = {};
  for (const target of getRemainingTargetsForKit(placedBricks, stage, kit)) {
    counts[target.brickKind] = (counts[target.brickKind] ?? 0) + 1;
  }
  return counts;
}

export function getAvailableSurpriseAnchors(
  stage: StageNumber,
  mode: PlotMode,
): readonly SurpriseAnchor[] {
  if (mode === 'free_remix') {
    return SURPRISE_ANCHORS;
  }
  return SURPRISE_ANCHORS.filter((anchor) => stage >= anchor.minStage);
}
