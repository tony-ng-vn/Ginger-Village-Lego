import { CLASSIC_STEPS } from './classicBook.js';
import { BUILD_STEPS } from './studBook.js';
import type {
  BlueprintTarget,
  BuilderSlot,
  PlacedBrick,
  PlotMode,
  StageNumber,
  StageProgressSummary,
  SurpriseAnchor,
} from './types.js';

export const CANONICAL_BLUEPRINT: readonly BlueprintTarget[] = BUILD_STEPS.flatMap((s) => s.targets);

export const CLASSIC_BLUEPRINT = CLASSIC_STEPS.flatMap((step) => step.targets);

type SavedPiece = Pick<PlacedBrick, 'targetId'>;

const order = CANONICAL_BLUEPRINT.map(target => target.targetId);
const stages = new Map<StageNumber, { start: number; end: number }>();
for (const [i, page] of BUILD_STEPS.entries()) {
  const stage = page.targets[0]!.stage;
  const range = stages.get(stage);
  if (range) range.end = i + 1;
  else stages.set(stage, { start: i, end: i + 1 });
}

// Each page in the stud book has one A and one B piece, in either save order.
// Check the pairs before using their count. An undo can leave an earlier gap.
function orderedPage(bricks: readonly SavedPiece[], stage: StageNumber) {
  const range = stages.get(stage);
  if (!range || bricks.length > order.length) return null;
  const pairs = Math.floor(bricks.length / 2);
  const last = bricks[2 * pairs]?.targetId;
  if (bricks.length % 2 && last !== order[2 * pairs] && last !== order[2 * pairs + 1]) return null;
  for (let i = 2 * pairs - 2; i >= 0; i -= 2) {
    const a = bricks[i]!.targetId;
    const b = bricks[i + 1]!.targetId;
    if (a === order[i] && b === order[i + 1]) continue;
    if (a !== order[i + 1] || b !== order[i]) return null;
  }

  const { start, end } = range;
  const index = Math.max(start, Math.min(end, pairs));
  const half = index === pairs && index < end ? last : undefined;
  return { index, start, end, half };
}

// Original saves use s1_ through s4_ IDs. Keep those builds on their original book.
function indexTargets(bricks: readonly SavedPiece[]) {
  const placed = new Set<string>();
  let classic = false;
  for (const { targetId } of bricks) {
    if (targetId === null) continue;
    if (targetId?.[0] === 's' && /^s[1-4]_/.test(targetId)) classic = true;
    placed.add(targetId);
  }
  return { placed, classic };
}

// Derive the page from saved bricks so older, partially built houses and removals work too.
export function getBuildStep(bricks: readonly SavedPiece[], stage: StageNumber) {
  const page = orderedPage(bricks, stage);
  if (page) {
    if (page.index === page.end) return null;
    const { title, targets } = BUILD_STEPS[page.index]!;
    const a = targets[0]!;
    const b = targets[1]!;
    return {
      number: page.index + 1, total: BUILD_STEPS.length, title,
      A: page.half === a.targetId ? null : a,
      B: page.half === b.targetId ? null : b,
    };
  }

  const { placed, classic } = indexTargets(bricks);
  const steps = classic ? CLASSIC_STEPS : BUILD_STEPS;
  const index = steps.findIndex(({ targets }) => targets[0]!.stage === stage &&
    targets.some(t => !placed.has(t.targetId)));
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
  const page = orderedPage(placedBricks, stage);
  if (page) {
    const total = page.end - page.start;
    const pairs = page.index - page.start;
    const a = pairs + Number(page.half !== undefined && page.half === order[page.index * 2]);
    const b = pairs + Number(page.half !== undefined && page.half === order[page.index * 2 + 1]);
    return {
      stage, mode,
      kitA: { total, placed: a, remaining: total - a },
      kitB: { total, placed: b, remaining: total - b },
      totalPlaced: placedBricks.length, totalTargets: order.length,
    };
  }

  const { placed, classic } = indexTargets(placedBricks);
  const book = classic ? CLASSIC_BLUEPRINT : CANONICAL_BLUEPRINT;
  let kitATotal = 0;
  let kitAPlaced = 0;
  let kitBTotal = 0;
  let kitBPlaced = 0;

  for (const target of book) {
    if (target.stage !== stage) continue;
    const isPlaced = placed.has(target.targetId);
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
    totalPlaced: placed.size,
    totalTargets: book.length,
  };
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
