import { CLASSIC_STEPS } from './classicBook.js';
import { BUILD_STEPS } from './studBook.js';
import type {
  BlueprintTarget,
  BrickKind,
  BuilderSlot,
  PlacedBrick,
  PlotMode,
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

export const CANONICAL_BLUEPRINT: readonly BlueprintTarget[] = BUILD_STEPS.flatMap((s) => s.targets);

export const CLASSIC_BLUEPRINT = CLASSIC_STEPS.flatMap((step) => step.targets);

// Original saves use s1_ through s4_ IDs. Keep those builds on their original book.
function isClassic(bricks: readonly Pick<PlacedBrick, 'targetId'>[]) {
  return bricks.some((brick) => brick.targetId && /^s[1-4]_/.test(brick.targetId));
}

// Derive the page from saved bricks so older, partially built houses and removals work too.
export function getBuildStep(bricks: readonly Pick<PlacedBrick, 'targetId'>[], stage: StageNumber) {
  const placed = new Set(bricks.map((b) => b.targetId));
  const steps = isClassic(bricks) ? CLASSIC_STEPS : BUILD_STEPS;
  const index = steps.findIndex(({ targets }) =>
    targets.some((t) => t.stage === stage && !placed.has(t.targetId)),
  );
  const step = steps[index];
  if (!step) return null;

  function next(slot: BuilderSlot) {
    return step?.targets.find((t) => t.kit === slot && !placed.has(t.targetId)) ?? null;
  }

  return {
    number: index + 1,
    total: steps.length,
    title: step.title,
    A: next('A'),
    B: next('B'),
  };
}

export const BLUEPRINT_BY_TARGET_ID: Readonly<Record<string, BlueprintTarget>> = Object.fromEntries(
  [...CANONICAL_BLUEPRINT, ...CLASSIC_BLUEPRINT].map((target) => [target.targetId, target]),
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

  const book = isClassic(placedBricks) ? CLASSIC_BLUEPRINT : CANONICAL_BLUEPRINT;
  const stageTargets = book.filter((t) => t.stage === stage);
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
    totalTargets: book.length,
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
  const book = isClassic(placedBricks) ? CLASSIC_BLUEPRINT : CANONICAL_BLUEPRINT;
  return book.filter(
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
