import type {
  BrickCatalogEntry,
  BrickKind,
  ColorVariantSpec,
  GridCoord,
  GridSize,
  PlacedBrick,
  RotationDeg,
  RotationSymmetry,
} from './types.js';

export const PLOT_GRID_SIZE = 16;
export const MAX_PLOT_HEIGHT = 12;

export const VALID_ROTATIONS: readonly RotationDeg[] = [0, 90, 180, 270] as const;

function color(
  key: string, label: string, primaryHex: string, accentHex: string,
  finish: Pick<ColorVariantSpec, 'icingHex' | 'emissiveHex'>,
): ColorVariantSpec {
  return { key, label, primaryHex, accentHex, ...finish };
}

export const GINGERBREAD_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  color('classic_gingerbread', 'Classic Gingerbread', '#B66B36', '#8E4B20', { icingHex: '#FFF8EC' }),
  color('frosted_cocoa', 'Frosted Cocoa', '#6E3F24', '#4E2A16', { icingHex: '#F7EFE6' }),
  color('golden_caramel', 'Golden Caramel', '#D18B3E', '#A76522', { icingHex: '#FFF6DE' }),
  color('sugarplum_spice', 'Sugar-Plum Spice', '#8F5A6E', '#663B4D', { icingHex: '#FCECF6' }),
];

export const CANDY_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  color('peppermint_red', 'Peppermint Red', '#D93644', '#FFFDF9', { icingHex: '#FFF8F0' }),
  color('mint_frost', 'Mint Frost', '#46C29B', '#E9FFF7', { icingHex: '#F4FFF9' }),
  color('berry_glaze', 'Berry Glaze', '#A83B7A', '#FFD9EE', { icingHex: '#FFF0F8' }),
  color('golden_caramel', 'Golden Caramel', '#E8A534', '#FFF3C4', { icingHex: '#FFF8E2' }),
  color('frosted_cocoa', 'Frosted Cocoa', '#6A3B23', '#F4DFC8', { icingHex: '#FFF7EE' }),
];

export const ICING_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  color('snow_white', 'Snow White Icing', '#FFFDF8', '#DCEBF5', { icingHex: '#FFFFFF' }),
  color('mint_frost', 'Mint Frost Icing', '#BCEFD9', '#46C29B', { icingHex: '#E9FFF7' }),
  color('berry_glaze', 'Berry Pink Icing', '#F8C6DE', '#C94D8B', { icingHex: '#FFF0F8' }),
  color('starlight_gold', 'Starlight Gold Icing', '#F9DF8B', '#D8961C', { icingHex: '#FFF9DF' }),
];

export const EVERGREEN_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  color('holly_green', 'Holly Pine', '#2F7D4E', '#D93644', { icingHex: '#F4FAFF' }),
  color('frosted_spruce', 'Frosted Spruce', '#3B8A7E', '#F2C14E', { icingHex: '#F4FAFF' }),
  color('sugarplum_pine', 'Sugar-Plum Pine', '#6C5482', '#F7C6DF', { icingHex: '#FDF5FF' }),
];

export const WARM_GLOW_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  color('cozy_amber', 'Cozy Amber', '#B66B36', '#FFAF38', { icingHex: '#FFF8EC', emissiveHex: '#FFAE33' }),
  color('frosted_cocoa', 'Cocoa Amber', '#6E3F24', '#FFBE4F', { icingHex: '#F7EFE6', emissiveHex: '#FFB63A' }),
  color('golden_caramel', 'Caramel Starlight', '#D18B3E', '#FFD56B', { icingHex: '#FFF6DE', emissiveHex: '#FFC947' }),
  color('sugarplum_spice', 'Sugar-Plum Glow', '#8F5A6E', '#FFBA5A', { icingHex: '#FCECF6', emissiveHex: '#FFB44C' }),
];

export const FAIRY_LIGHT_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  color('festive_multicolor', 'Festive Multicolor', '#2F6F4E', '#FF5252', { emissiveHex: '#FFD15C' }),
  color('warm_starlight', 'Warm Starlight', '#3A4A3E', '#FFD97D', { emissiveHex: '#FFCF5C' }),
  color('mint_berry_twinkle', 'Mint & Berry Twinkle', '#2D6B62', '#FF7BB6', { emissiveHex: '#70F3C8' }),
];

export const COZY_FABRIC_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  color('peppermint_red', 'Cranberry Plaid', '#C8323E', '#2F7D4E', { icingHex: '#F8EFE0' }),
  color('holly_green', 'Evergreen Plaid', '#2D7349', '#D93644', { icingHex: '#F8EFE0' }),
  color('berry_glaze', 'Sugar-Plum Velvet', '#8E3A6A', '#F3B6D4', { icingHex: '#FFF3F8' }),
  color('golden_caramel', 'Honey Hearth', '#C67E2C', '#F7D78C', { icingHex: '#FFF8E7' }),
];

type Part = {
  stage: BrickCatalogEntry['introducedInStage'];
  layer: BrickCatalogEntry['defaultLayer'];
  category: BrickCatalogEntry['category'];
  size: [width: number, height: number, depth: number];
  symmetry: RotationSymmetry;
  colors: readonly ColorVariantSpec[];
  defaultColor?: string;
  glow?: boolean;
};

function part(brickKind: BrickKind, label: string, description: string, spec: Part): BrickCatalogEntry {
  const { category, layer, size: [w, h, d], symmetry, colors, stage } = spec;
  return {
    brickKind, label, description, category, defaultLayer: layer,
    footprint: { w, h, d }, rotationSymmetry: symmetry,
    colorVariants: colors, defaultColorVariant: spec.defaultColor ?? colors[0]!.key,
    ...(spec.glow && { emissiveInNight: true }),
    introducedInStage: stage, availableInFreeRemix: true,
  };
}

function smallPart(
  brickKind: BrickKind,
  label: string,
  width: number,
  colorVariants: readonly ColorVariantSpec[],
  defaultLayer: BrickCatalogEntry['defaultLayer'],
  introducedInStage: BrickCatalogEntry['introducedInStage'],
  directional = false,
): BrickCatalogEntry {
  return {
    brickKind, label, description: label, defaultLayer, introducedInStage,
    footprint: { w: width, d: 1, h: 1 },
    rotationSymmetry: directional ? 1 : width === 1 ? 4 : 2,
    colorVariants, defaultColorVariant: colorVariants[0]!.key,
    category: 'structure', availableInFreeRemix: true,
  };
}

const interior = { stage: 1, layer: 'interior', category: 'decor' } as const;
const wall = { stage: 2, layer: 'walls', category: 'structure' } as const;
const wallTrim = { stage: 2, layer: 'walls', category: 'decor' } as const;
const roof = { stage: 3, layer: 'roof', category: 'structure' } as const;
const roofTrim = { stage: 3, layer: 'roof', category: 'decor' } as const;
const yard = { stage: 4, layer: 'exterior', category: 'decor' } as const;
const yardStructure = { stage: 4, layer: 'exterior', category: 'structure' } as const;
const yardExtra = { stage: 'free_remix', layer: 'exterior', category: 'decor' } as const;

export const BRICK_CATALOG: readonly BrickCatalogEntry[] = [
  // === Stage 1: Foundation, Floor & Cozy Interior ===
  part('gingerbread_base_slab', 'Gingerbread Base Slab',
    'Chunky baked gingerbread foundation plate with frosted edge trim.', {
      stage: 1, layer: 'base', category: 'structure', size: [8, 1, 4], symmetry: 2,
      colors: GINGERBREAD_COLOR_VARIANTS,
    }),
  part('festive_rug', 'Checkered Festive Rug',
    'Woven holiday checkered rug laid right in front of the hearth.',
    { ...interior, size: [2, 1, 2], symmetry: 2, colors: COZY_FABRIC_COLOR_VARIANTS }),
  part('hearth_fireplace', 'Hearth Fireplace',
    'Warm gingerbread brick fireplace with crackling embers that glow in Cozy Night.',
    { ...interior, size: [2, 2, 1], symmetry: 1, colors: WARM_GLOW_COLOR_VARIANTS,
      glow: true }),
  part('mini_christmas_tree', 'Mini Christmas Tree',
    'Cozy corner Christmas tree dotted with tiny candy ornaments.',
    { ...interior, size: [1, 2, 1], symmetry: 4, colors: EVERGREEN_COLOR_VARIANTS,
      glow: true }),
  part('cozy_armchair', 'Cozy Armchair',
    'Plush fireside armchair made for sipping hot cocoa.',
    { ...interior, size: [1, 2, 1], symmetry: 1, colors: COZY_FABRIC_COLOR_VARIANTS,
      defaultColor: 'holly_green' }),
  part('cocoa_table', 'Hot Cocoa Table',
    'Wafer-wood side table set with two steaming mugs of marshmallow cocoa.',
    { ...interior, size: [1, 1, 2], symmetry: 2, colors: GINGERBREAD_COLOR_VARIANTS,
      defaultColor: 'frosted_cocoa' }),
  part('interior_candlestick', 'Glowing Candlestick',
    'Tall brass-and-icing candlestick casting a soft flicker indoors.',
    { ...interior, size: [1, 1, 1], symmetry: 4, colors: WARM_GLOW_COLOR_VARIANTS,
      defaultColor: 'golden_caramel', glow: true }),
  // === Stage 2: Gingerbread Walls, Windows & Door ===
  part('gingerbread_back_wall', 'Gingerbread Back Wall',
    'Sturdy spiced gingerbread wall panel with piped frosting mortar lines.',
    { ...wall, size: [6, 3, 1], symmetry: 2, colors: GINGERBREAD_COLOR_VARIANTS }),
  part('window_wall_long', 'Side Window Wall',
    'Six-stud gingerbread side wall with a glowing paned sugar-glass window.',
    { ...wall, size: [6, 3, 1], symmetry: 1, colors: WARM_GLOW_COLOR_VARIANTS,
      glow: true }),
  part('window_wall', 'Amber Window Wall',
    'Paned sugar-glass window wall that radiates warm amber light in Cozy Night.',
    { ...wall, size: [2, 3, 1], symmetry: 1, colors: WARM_GLOW_COLOR_VARIANTS,
      glow: true }),
  part('candy_door_wall', 'Arched Candy Front Door',
    'Inviting arched gingerbread front door trimmed in swirled peppermint icing.',
    { ...wall, size: [2, 3, 1], symmetry: 1, colors: CANDY_COLOR_VARIANTS,
      glow: true }),
  part('corner_icing_pillar', 'Corner Icing Pillar',
    'Swirled piped-icing corner column studded with candy beads.',
    { ...wallTrim, size: [1, 3, 1], symmetry: 4, colors: ICING_COLOR_VARIANTS }),
  part('candy_window_sill', 'Candy Window Sill',
    'Frosted window box packed with colorful jellybeans and winter berries.',
    { ...wallTrim, size: [2, 1, 1], symmetry: 1, colors: CANDY_COLOR_VARIANTS,
      defaultColor: 'mint_frost' }),
  part('door_wreath', 'Front Door Wreath',
    'Evergreen holly wreath tied with a bright peppermint bow above the door.',
    { ...wallTrim, size: [2, 1, 1], symmetry: 1, colors: EVERGREEN_COLOR_VARIANTS }),
  // === Stage 3: Roof, Chimney & Piped Icing (ALL layer: 'roof') ===
  part('roof_slope_panel', 'Lower Roof Slope',
    'Chunky sloped gingerbread eaves panel dusted with powdered snow.',
    { ...roof, size: [2, 1, 8], symmetry: 1, colors: GINGERBREAD_COLOR_VARIANTS }),
  part('roof_upper_panel', 'Upper Roof Slope',
    'Upper pitched gingerbread roof panel frosted with scalloped icing.',
    { ...roof, size: [2, 1, 8], symmetry: 1, colors: GINGERBREAD_COLOR_VARIANTS }),
  part('roof_gable_wall', 'Gable End Wall',
    'Frosted gingerbread gable trim closing the roof eaves.',
    { ...roof, size: [6, 1, 1], symmetry: 2, colors: GINGERBREAD_COLOR_VARIANTS }),
  part('roof_gable_peak', 'Gable Roof Peak',
    'Pitched gingerbread roof ridge beam crowning the Lift-off Roof.',
    { ...roof, size: [2, 2, 8], symmetry: 2, colors: GINGERBREAD_COLOR_VARIANTS }),
  part('brick_chimney', 'Snow-Capped Chimney',
    'Chunky wafer-brick chimney crowned with a thick icing snow cap.',
    { ...roof, size: [2, 2, 2], symmetry: 4, colors: CANDY_COLOR_VARIANTS }),
  part('icing_ridge_trim', 'Piped Icing Ridge',
    'Scalloped royal-icing ridge frosting piped along the rooftop crest.',
    { ...roofTrim, size: [2, 1, 4], symmetry: 2, colors: ICING_COLOR_VARIANTS }),
  part('rooftop_gumdrop', 'Rooftop Gumdrop Stud',
    'Sugar-dusted gumdrop perched brightly along the snowy roof eaves.',
    { ...roofTrim, size: [1, 1, 1], symmetry: 4, colors: CANDY_COLOR_VARIANTS,
      defaultColor: 'berry_glaze' }),
  // === Stage 4: Candy, Fairy Lights & Snowy Yard ===
  part('eaves_fairy_lights', 'Eaves Fairy Lights',
    'Festive string of pixel fairy lights that twinkle brightly in Cozy Night.',
    { ...yardStructure, size: [6, 1, 1], symmetry: 2, colors: FAIRY_LIGHT_COLOR_VARIANTS,
      glow: true }),
  part('gumdrop_garden_border', 'Gumdrop Garden Border',
    'Row of colorful sugar-coated gumdrops lining the snowy front walk.',
    { ...yardStructure, size: [3, 1, 1], symmetry: 2, colors: CANDY_COLOR_VARIANTS,
      defaultColor: 'mint_frost' }),
  part('peppermint_candy_cane', 'Peppermint Candy Cane',
    'Giant striped peppermint candy cane framing the gingerbread doorstep.',
    { ...yard, size: [1, 3, 1], symmetry: 1, colors: CANDY_COLOR_VARIANTS }),
  part('snowy_pine_tree', 'Snowy Pine Tree',
    'Chunky layered evergreen pine dusted with fresh pixel snowflakes.',
    { ...yard, size: [2, 4, 2], symmetry: 4, colors: EVERGREEN_COLOR_VARIANTS }),
  part('pixel_snowman', 'Cheerful Pixel Snowman',
    'Friendly three-tier snowman wearing a knitted scarf and tiny top hat.',
    { ...yard, size: [2, 3, 2], symmetry: 1, colors: CANDY_COLOR_VARIANTS }),
  part('candy_mailbox', 'Candy-Striped Mailbox',
    'Festive yard mailbox ready to hold holiday notes and mailbox Surprises.',
    { ...yard, size: [1, 2, 1], symmetry: 1, colors: CANDY_COLOR_VARIANTS }),
  part('yard_lantern', 'Glowing Yard Lantern',
    'Classic frosted lamp post casting a warm golden pool across the snow.',
    { ...yard, size: [1, 3, 1], symmetry: 4, colors: WARM_GLOW_COLOR_VARIANTS,
      defaultColor: 'golden_caramel', glow: true }),
  // === Free Remix Extras ===
  part('porch_step', 'Frosted Porch Step',
    'Wafer-cookie welcome step frosted with icing snow.', {
      stage: 'free_remix', layer: 'base', category: 'structure', size: [2, 1, 1], symmetry: 2,
      colors: GINGERBREAD_COLOR_VARIANTS,
    }),
  part('chocolate_fence', 'Chocolate Fence Post',
    'Rich dark-chocolate picket section topped with snowy icing.', {
      stage: 'free_remix', layer: 'exterior', category: 'structure', size: [2, 1, 1], symmetry: 2,
      colors: GINGERBREAD_COLOR_VARIANTS, defaultColor: 'frosted_cocoa',
    }),
  part('gift_pile', 'Stacked Gift Pile',
    'Tower of colorfully ribboned Christmas parcels.',
    { ...yardExtra, size: [1, 2, 1], symmetry: 4, colors: CANDY_COLOR_VARIANTS,
      defaultColor: 'berry_glaze' }),
  part('snow_bench', 'Snow-Dusted Bench',
    'Cozy gingerbread garden bench dusted with light winter snow.',
    { ...yardExtra, size: [2, 1, 1], symmetry: 2, colors: GINGERBREAD_COLOR_VARIANTS,
      defaultColor: 'golden_caramel' }),
  part('star_topper', 'Golden Star Topper',
    'Shining pixel star ornament that gleams atop the roof peak in Cozy Night.', {
      stage: 'free_remix', layer: 'roof', category: 'decor', size: [1, 2, 1], symmetry: 4,
      colors: ICING_COLOR_VARIANTS, defaultColor: 'starlight_gold', glow: true,
    }),
  part('peppermint_swirl_disc', 'Peppermint Swirl Disc',
    'Chunky round candy swirl stud for decorating yards or gables.',
    { ...yardExtra, size: [1, 1, 1], symmetry: 4, colors: CANDY_COLOR_VARIANTS }),
  part('gumdrop_cluster', 'Sugar Gumdrop Cluster',
    'Trio of jewel-bright gumdrops in mint, berry, caramel, or cocoa.',
    { ...yardExtra, size: [1, 1, 1], symmetry: 4, colors: CANDY_COLOR_VARIANTS,
      defaultColor: 'mint_frost' }),
  smallPart('butter_brick', 'Gingerbread brick 1 x 2', 2, GINGERBREAD_COLOR_VARIANTS, 'base', 1),
  smallPart('biscuit_square', 'Gingerbread brick 1 x 1', 1, GINGERBREAD_COLOR_VARIANTS, 'walls', 2),
  smallPart('icing_square', 'Icing brick 1 x 1', 1, ICING_COLOR_VARIANTS, 'walls', 2),
  smallPart('icing_brick', 'Icing brick 1 x 2', 2, ICING_COLOR_VARIANTS, 'roof', 3),
  smallPart('candy_square', 'Candy brick 1 x 1', 1, CANDY_COLOR_VARIANTS, 'walls', 2),
  smallPart('heart_left', 'Left window half', 2, GINGERBREAD_COLOR_VARIANTS, 'roof', 3, true),
  smallPart('heart_right', 'Right window half', 2, GINGERBREAD_COLOR_VARIANTS, 'roof', 3, true),
  smallPart('roof_beam', 'Rafter 1 x 4', 4, GINGERBREAD_COLOR_VARIANTS, 'roof', 3),
  smallPart('sugar_pane', 'Sugar glass 1 x 2', 2, WARM_GLOW_COLOR_VARIANTS, 'walls', 2, true),
  smallPart('door_panel', 'Door panel 1 x 2', 2, CANDY_COLOR_VARIANTS, 'walls', 2, true),
  smallPart('door_latch', 'Door handle 1 x 2', 2, CANDY_COLOR_VARIANTS, 'walls', 2, true),
  smallPart('light_strip', 'String lights 1 x 2', 2, FAIRY_LIGHT_COLOR_VARIANTS, 'exterior', 4, true),
] as const;

export const BRICK_CATALOG_BY_KIND: Readonly<Record<BrickKind, BrickCatalogEntry>> =
  Object.fromEntries(BRICK_CATALOG.map((entry) => [entry.brickKind, entry])) as Record<
    BrickKind,
    BrickCatalogEntry
  >;

export const BRICK_KINDS: readonly BrickKind[] = BRICK_CATALOG.map((entry) => entry.brickKind);

export function getBrickDefinition(brickKind: unknown): BrickCatalogEntry | undefined {
  if (typeof brickKind !== 'string' || !Object.hasOwn(BRICK_CATALOG_BY_KIND, brickKind)) return undefined;
  return BRICK_CATALOG_BY_KIND[brickKind as BrickKind];
}

export function isValidRotation(rotation: number): rotation is RotationDeg {
  return rotation === 0 || rotation === 90 || rotation === 180 || rotation === 270;
}

export function normalizeRotation(deg: number): RotationDeg {
  const mod = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  return mod as RotationDeg;
}

export function isRotationEquivalent(
  submitted: RotationDeg,
  required: RotationDeg,
  symmetry: RotationSymmetry,
): boolean {
  if (!isValidRotation(submitted) || !isValidRotation(required)) {
    return false;
  }
  if (symmetry === 4) {
    return true;
  }
  const diff = ((submitted - required) % 360 + 360) % 360;
  if (symmetry === 2) {
    return diff === 0 || diff === 180;
  }
  return diff === 0;
}

export function getRotatedFootprint(footprint: GridSize, rotation: RotationDeg): GridSize {
  if (rotation === 90 || rotation === 270) {
    return { w: footprint.d, h: footprint.h, d: footprint.w };
  }
  return footprint;
}

export function isIntegerGridCoord(grid: GridCoord): boolean {
  return Number.isInteger(grid.x) && Number.isInteger(grid.y) && Number.isInteger(grid.z);
}

export function isWithinPlotBounds(
  grid: GridCoord,
  footprint: GridSize,
  rotation: RotationDeg,
): boolean {
  if (!isIntegerGridCoord(grid)) {
    return false;
  }
  const rotated = getRotatedFootprint(footprint, rotation);
  return (
    grid.x >= 0 &&
    grid.y >= 0 &&
    grid.z >= 0 &&
    grid.x + rotated.w <= PLOT_GRID_SIZE &&
    grid.y + rotated.h <= MAX_PLOT_HEIGHT &&
    grid.z + rotated.d <= PLOT_GRID_SIZE
  );
}

export function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

// Each immutable board owns one 16-bit row along z for every x and height.
// The preview and the save must agree even with the roof hidden.
const boards = new WeakMap<readonly PlacedBrick[], Uint16Array>();

export function firstOccupiedCell(bricks: readonly PlacedBrick[], grid: GridCoord, size: GridSize) {
  let rows = boards.get(bricks);
  if (!rows) {
    rows = new Uint16Array(MAX_PLOT_HEIGHT * PLOT_GRID_SIZE);
    for (const brick of bricks) {
      const def = BRICK_CATALOG_BY_KIND[brick.brickKind];
      if (!def) continue;
      const { x, y, z } = brick.grid;
      const { w, h, d } = getRotatedFootprint(def.footprint, brick.rotation);
      const mask = ((1 << d) - 1) << z;
      for (let j = y; j < y + h; j++) {
        for (let i = x; i < x + w; i++) {
          const row = j * PLOT_GRID_SIZE + i;
          rows[row] = rows[row]! | mask;
        }
      }
    }
    boards.set(bricks, rows);
  }
  const mask = ((1 << size.d) - 1) << grid.z;
  for (let x = grid.x; x < grid.x + size.w; x++) {
    for (let y = grid.y; y < grid.y + size.h; y++) {
      const hit = rows[y * PLOT_GRID_SIZE + x]! & mask;
      if (hit) return cellKey(x, y, 31 - Math.clz32(hit & -hit));
    }
  }
  return null;
}

export function getOccupiedCells(
  grid: GridCoord,
  footprint: GridSize,
  rotation: RotationDeg,
): string[] {
  const rotated = getRotatedFootprint(footprint, rotation);
  const cells: string[] = [];
  for (let dx = 0; dx < rotated.w; dx += 1) {
    for (let dy = 0; dy < rotated.h; dy += 1) {
      for (let dz = 0; dz < rotated.d; dz += 1) {
        cells.push(cellKey(grid.x + dx, grid.y + dy, grid.z + dz));
      }
    }
  }
  return cells;
}

export function isColorVariantValid(brickKind: BrickKind, colorVariant: string): boolean {
  const def = BRICK_CATALOG_BY_KIND[brickKind];
  if (!def) return false;
  return def.colorVariants.some((variant) => variant.key === colorVariant);
}

export function getColorVariantSpec(
  brickKind: BrickKind,
  colorVariant: string,
): ColorVariantSpec | undefined {
  const def = BRICK_CATALOG_BY_KIND[brickKind];
  if (!def) return undefined;
  return def.colorVariants.find((variant) => variant.key === colorVariant);
}
