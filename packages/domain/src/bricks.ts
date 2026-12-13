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

export const GINGERBREAD_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  {
    key: 'classic_gingerbread',
    label: 'Classic Gingerbread',
    primaryHex: '#B66B36',
    accentHex: '#8E4B20',
    icingHex: '#FFF8EC',
  },
  {
    key: 'frosted_cocoa',
    label: 'Frosted Cocoa',
    primaryHex: '#6E3F24',
    accentHex: '#4E2A16',
    icingHex: '#F7EFE6',
  },
  {
    key: 'golden_caramel',
    label: 'Golden Caramel',
    primaryHex: '#D18B3E',
    accentHex: '#A76522',
    icingHex: '#FFF6DE',
  },
  {
    key: 'sugarplum_spice',
    label: 'Sugar-Plum Spice',
    primaryHex: '#8F5A6E',
    accentHex: '#663B4D',
    icingHex: '#FCECF6',
  },
] as const;

export const CANDY_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  {
    key: 'peppermint_red',
    label: 'Peppermint Red',
    primaryHex: '#D93644',
    accentHex: '#FFFDF9',
    icingHex: '#FFF8F0',
  },
  {
    key: 'mint_frost',
    label: 'Mint Frost',
    primaryHex: '#46C29B',
    accentHex: '#E9FFF7',
    icingHex: '#F4FFF9',
  },
  {
    key: 'berry_glaze',
    label: 'Berry Glaze',
    primaryHex: '#A83B7A',
    accentHex: '#FFD9EE',
    icingHex: '#FFF0F8',
  },
  {
    key: 'golden_caramel',
    label: 'Golden Caramel',
    primaryHex: '#E8A534',
    accentHex: '#FFF3C4',
    icingHex: '#FFF8E2',
  },
  {
    key: 'frosted_cocoa',
    label: 'Frosted Cocoa',
    primaryHex: '#6A3B23',
    accentHex: '#F4DFC8',
    icingHex: '#FFF7EE',
  },
] as const;

export const ICING_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  {
    key: 'snow_white',
    label: 'Snow White Icing',
    primaryHex: '#FFFDF8',
    accentHex: '#DCEBF5',
    icingHex: '#FFFFFF',
  },
  {
    key: 'mint_frost',
    label: 'Mint Frost Icing',
    primaryHex: '#BCEFD9',
    accentHex: '#46C29B',
    icingHex: '#E9FFF7',
  },
  {
    key: 'berry_glaze',
    label: 'Berry Pink Icing',
    primaryHex: '#F8C6DE',
    accentHex: '#C94D8B',
    icingHex: '#FFF0F8',
  },
  {
    key: 'starlight_gold',
    label: 'Starlight Gold Icing',
    primaryHex: '#F9DF8B',
    accentHex: '#D8961C',
    icingHex: '#FFF9DF',
  },
] as const;

export const EVERGREEN_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  {
    key: 'holly_green',
    label: 'Holly Pine',
    primaryHex: '#2F7D4E',
    accentHex: '#D93644',
    icingHex: '#F4FAFF',
  },
  {
    key: 'frosted_spruce',
    label: 'Frosted Spruce',
    primaryHex: '#3B8A7E',
    accentHex: '#F2C14E',
    icingHex: '#F4FAFF',
  },
  {
    key: 'sugarplum_pine',
    label: 'Sugar-Plum Pine',
    primaryHex: '#6C5482',
    accentHex: '#F7C6DF',
    icingHex: '#FDF5FF',
  },
] as const;

export const WARM_GLOW_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  {
    key: 'cozy_amber',
    label: 'Cozy Amber',
    primaryHex: '#B66B36',
    accentHex: '#FFAF38',
    icingHex: '#FFF8EC',
    emissiveHex: '#FFAE33',
  },
  {
    key: 'frosted_cocoa',
    label: 'Cocoa Amber',
    primaryHex: '#6E3F24',
    accentHex: '#FFBE4F',
    icingHex: '#F7EFE6',
    emissiveHex: '#FFB63A',
  },
  {
    key: 'golden_caramel',
    label: 'Caramel Starlight',
    primaryHex: '#D18B3E',
    accentHex: '#FFD56B',
    icingHex: '#FFF6DE',
    emissiveHex: '#FFC947',
  },
  {
    key: 'sugarplum_spice',
    label: 'Sugar-Plum Glow',
    primaryHex: '#8F5A6E',
    accentHex: '#FFBA5A',
    icingHex: '#FCECF6',
    emissiveHex: '#FFB44C',
  },
] as const;

export const FAIRY_LIGHT_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  {
    key: 'festive_multicolor',
    label: 'Festive Multicolor',
    primaryHex: '#2F6F4E',
    accentHex: '#FF5252',
    emissiveHex: '#FFD15C',
  },
  {
    key: 'warm_starlight',
    label: 'Warm Starlight',
    primaryHex: '#3A4A3E',
    accentHex: '#FFD97D',
    emissiveHex: '#FFCF5C',
  },
  {
    key: 'mint_berry_twinkle',
    label: 'Mint & Berry Twinkle',
    primaryHex: '#2D6B62',
    accentHex: '#FF7BB6',
    emissiveHex: '#70F3C8',
  },
] as const;

export const COZY_FABRIC_COLOR_VARIANTS: readonly ColorVariantSpec[] = [
  {
    key: 'peppermint_red',
    label: 'Cranberry Plaid',
    primaryHex: '#C8323E',
    accentHex: '#2F7D4E',
    icingHex: '#F8EFE0',
  },
  {
    key: 'holly_green',
    label: 'Evergreen Plaid',
    primaryHex: '#2D7349',
    accentHex: '#D93644',
    icingHex: '#F8EFE0',
  },
  {
    key: 'berry_glaze',
    label: 'Sugar-Plum Velvet',
    primaryHex: '#8E3A6A',
    accentHex: '#F3B6D4',
    icingHex: '#FFF3F8',
  },
  {
    key: 'golden_caramel',
    label: 'Honey Hearth',
    primaryHex: '#C67E2C',
    accentHex: '#F7D78C',
    icingHex: '#FFF8E7',
  },
] as const;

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

export const BRICK_CATALOG: readonly BrickCatalogEntry[] = [
  // === Stage 1: Foundation, Floor & Cozy Interior ===
  {
    brickKind: 'gingerbread_base_slab',
    label: 'Gingerbread Base Slab',
    description: 'Chunky baked gingerbread foundation plate with frosted edge trim.',
    category: 'structure',
    defaultLayer: 'base',
    footprint: { w: 8, h: 1, d: 4 },
    rotationSymmetry: 2,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'classic_gingerbread',
    introducedInStage: 1,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'festive_rug',
    label: 'Checkered Festive Rug',
    description: 'Woven holiday checkered rug laid right in front of the hearth.',
    category: 'decor',
    defaultLayer: 'interior',
    footprint: { w: 2, h: 1, d: 2 },
    rotationSymmetry: 2,
    colorVariants: COZY_FABRIC_COLOR_VARIANTS,
    defaultColorVariant: 'peppermint_red',
    introducedInStage: 1,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'hearth_fireplace',
    label: 'Hearth Fireplace',
    description: 'Warm gingerbread brick fireplace with crackling embers that glow in Cozy Night.',
    category: 'decor',
    defaultLayer: 'interior',
    footprint: { w: 2, h: 2, d: 1 },
    rotationSymmetry: 1,
    colorVariants: WARM_GLOW_COLOR_VARIANTS,
    defaultColorVariant: 'cozy_amber',
    emissiveInNight: true,
    introducedInStage: 1,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'mini_christmas_tree',
    label: 'Mini Christmas Tree',
    description: 'Cozy corner Christmas tree dotted with tiny candy ornaments.',
    category: 'decor',
    defaultLayer: 'interior',
    footprint: { w: 1, h: 2, d: 1 },
    rotationSymmetry: 4,
    colorVariants: EVERGREEN_COLOR_VARIANTS,
    defaultColorVariant: 'holly_green',
    emissiveInNight: true,
    introducedInStage: 1,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'cozy_armchair',
    label: 'Cozy Armchair',
    description: 'Plush fireside armchair made for sipping hot cocoa.',
    category: 'decor',
    defaultLayer: 'interior',
    footprint: { w: 1, h: 2, d: 1 },
    rotationSymmetry: 1,
    colorVariants: COZY_FABRIC_COLOR_VARIANTS,
    defaultColorVariant: 'holly_green',
    introducedInStage: 1,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'cocoa_table',
    label: 'Hot Cocoa Table',
    description: 'Wafer-wood side table set with two steaming mugs of marshmallow cocoa.',
    category: 'decor',
    defaultLayer: 'interior',
    footprint: { w: 1, h: 1, d: 2 },
    rotationSymmetry: 2,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'frosted_cocoa',
    introducedInStage: 1,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'interior_candlestick',
    label: 'Glowing Candlestick',
    description: 'Tall brass-and-icing candlestick casting a soft flicker indoors.',
    category: 'decor',
    defaultLayer: 'interior',
    footprint: { w: 1, h: 1, d: 1 },
    rotationSymmetry: 4,
    colorVariants: WARM_GLOW_COLOR_VARIANTS,
    defaultColorVariant: 'golden_caramel',
    emissiveInNight: true,
    introducedInStage: 1,
    availableInFreeRemix: true,
  },

  // === Stage 2: Gingerbread Walls, Windows & Door ===
  {
    brickKind: 'gingerbread_back_wall',
    label: 'Gingerbread Back Wall',
    description: 'Sturdy spiced gingerbread wall panel with piped frosting mortar lines.',
    category: 'structure',
    defaultLayer: 'walls',
    footprint: { w: 6, h: 3, d: 1 },
    rotationSymmetry: 2,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'classic_gingerbread',
    introducedInStage: 2,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'window_wall_long',
    label: 'Side Window Wall',
    description: 'Six-stud gingerbread side wall with a glowing paned sugar-glass window.',
    category: 'structure',
    defaultLayer: 'walls',
    footprint: { w: 6, h: 3, d: 1 },
    rotationSymmetry: 1,
    colorVariants: WARM_GLOW_COLOR_VARIANTS,
    defaultColorVariant: 'cozy_amber',
    emissiveInNight: true,
    introducedInStage: 2,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'window_wall',
    label: 'Amber Window Wall',
    description: 'Paned sugar-glass window wall that radiates warm amber light in Cozy Night.',
    category: 'structure',
    defaultLayer: 'walls',
    footprint: { w: 2, h: 3, d: 1 },
    rotationSymmetry: 1,
    colorVariants: WARM_GLOW_COLOR_VARIANTS,
    defaultColorVariant: 'cozy_amber',
    emissiveInNight: true,
    introducedInStage: 2,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'candy_door_wall',
    label: 'Arched Candy Front Door',
    description: 'Inviting arched gingerbread front door trimmed in swirled peppermint icing.',
    category: 'structure',
    defaultLayer: 'walls',
    footprint: { w: 2, h: 3, d: 1 },
    rotationSymmetry: 1,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'peppermint_red',
    emissiveInNight: true,
    introducedInStage: 2,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'corner_icing_pillar',
    label: 'Corner Icing Pillar',
    description: 'Swirled piped-icing corner column studded with candy beads.',
    category: 'decor',
    defaultLayer: 'walls',
    footprint: { w: 1, h: 3, d: 1 },
    rotationSymmetry: 4,
    colorVariants: ICING_COLOR_VARIANTS,
    defaultColorVariant: 'snow_white',
    introducedInStage: 2,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'candy_window_sill',
    label: 'Candy Window Sill',
    description: 'Frosted window box packed with colorful jellybeans and winter berries.',
    category: 'decor',
    defaultLayer: 'walls',
    footprint: { w: 2, h: 1, d: 1 },
    rotationSymmetry: 1,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'mint_frost',
    introducedInStage: 2,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'door_wreath',
    label: 'Front Door Wreath',
    description: 'Evergreen holly wreath tied with a bright peppermint bow above the door.',
    category: 'decor',
    defaultLayer: 'walls',
    footprint: { w: 2, h: 1, d: 1 },
    rotationSymmetry: 1,
    colorVariants: EVERGREEN_COLOR_VARIANTS,
    defaultColorVariant: 'holly_green',
    introducedInStage: 2,
    availableInFreeRemix: true,
  },

  // === Stage 3: Roof, Chimney & Piped Icing (ALL layer: 'roof') ===
  {
    brickKind: 'roof_slope_panel',
    label: 'Lower Roof Slope',
    description: 'Chunky sloped gingerbread eaves panel dusted with powdered snow.',
    category: 'structure',
    defaultLayer: 'roof',
    footprint: { w: 2, h: 1, d: 8 },
    rotationSymmetry: 1,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'classic_gingerbread',
    introducedInStage: 3,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'roof_upper_panel',
    label: 'Upper Roof Slope',
    description: 'Upper pitched gingerbread roof panel frosted with scalloped icing.',
    category: 'structure',
    defaultLayer: 'roof',
    footprint: { w: 2, h: 1, d: 8 },
    rotationSymmetry: 1,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'classic_gingerbread',
    introducedInStage: 3,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'roof_gable_wall',
    label: 'Gable End Wall',
    description: 'Frosted gingerbread gable trim closing the roof eaves.',
    category: 'structure',
    defaultLayer: 'roof',
    footprint: { w: 6, h: 1, d: 1 },
    rotationSymmetry: 2,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'classic_gingerbread',
    introducedInStage: 3,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'roof_gable_peak',
    label: 'Gable Roof Peak',
    description: 'Pitched gingerbread roof ridge beam crowning the Lift-off Roof.',
    category: 'structure',
    defaultLayer: 'roof',
    footprint: { w: 2, h: 2, d: 8 },
    rotationSymmetry: 2,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'classic_gingerbread',
    introducedInStage: 3,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'brick_chimney',
    label: 'Snow-Capped Chimney',
    description: 'Chunky wafer-brick chimney crowned with a thick icing snow cap.',
    category: 'structure',
    defaultLayer: 'roof',
    footprint: { w: 2, h: 2, d: 2 },
    rotationSymmetry: 4,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'peppermint_red',
    introducedInStage: 3,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'icing_ridge_trim',
    label: 'Piped Icing Ridge',
    description: 'Scalloped royal-icing ridge frosting piped along the rooftop crest.',
    category: 'decor',
    defaultLayer: 'roof',
    footprint: { w: 2, h: 1, d: 4 },
    rotationSymmetry: 2,
    colorVariants: ICING_COLOR_VARIANTS,
    defaultColorVariant: 'snow_white',
    introducedInStage: 3,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'rooftop_gumdrop',
    label: 'Rooftop Gumdrop Stud',
    description: 'Sugar-dusted gumdrop perched brightly along the snowy roof eaves.',
    category: 'decor',
    defaultLayer: 'roof',
    footprint: { w: 1, h: 1, d: 1 },
    rotationSymmetry: 4,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'berry_glaze',
    introducedInStage: 3,
    availableInFreeRemix: true,
  },

  // === Stage 4: Candy, Fairy Lights & Snowy Yard ===
  {
    brickKind: 'eaves_fairy_lights',
    label: 'Eaves Fairy Lights',
    description: 'Festive string of pixel fairy lights that twinkle brightly in Cozy Night.',
    category: 'structure',
    defaultLayer: 'exterior',
    footprint: { w: 6, h: 1, d: 1 },
    rotationSymmetry: 2,
    colorVariants: FAIRY_LIGHT_COLOR_VARIANTS,
    defaultColorVariant: 'festive_multicolor',
    emissiveInNight: true,
    introducedInStage: 4,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'gumdrop_garden_border',
    label: 'Gumdrop Garden Border',
    description: 'Row of colorful sugar-coated gumdrops lining the snowy front walk.',
    category: 'structure',
    defaultLayer: 'exterior',
    footprint: { w: 3, h: 1, d: 1 },
    rotationSymmetry: 2,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'mint_frost',
    introducedInStage: 4,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'peppermint_candy_cane',
    label: 'Peppermint Candy Cane',
    description: 'Giant striped peppermint candy cane framing the gingerbread doorstep.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 1, h: 3, d: 1 },
    rotationSymmetry: 1,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'peppermint_red',
    introducedInStage: 4,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'snowy_pine_tree',
    label: 'Snowy Pine Tree',
    description: 'Chunky layered evergreen pine dusted with fresh pixel snowflakes.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 2, h: 4, d: 2 },
    rotationSymmetry: 4,
    colorVariants: EVERGREEN_COLOR_VARIANTS,
    defaultColorVariant: 'holly_green',
    introducedInStage: 4,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'pixel_snowman',
    label: 'Cheerful Pixel Snowman',
    description: 'Friendly three-tier snowman wearing a knitted scarf and tiny top hat.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 2, h: 3, d: 2 },
    rotationSymmetry: 1,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'peppermint_red',
    introducedInStage: 4,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'candy_mailbox',
    label: 'Candy-Striped Mailbox',
    description: 'Festive yard mailbox ready to hold holiday notes and mailbox Surprises.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 1, h: 2, d: 1 },
    rotationSymmetry: 1,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'peppermint_red',
    introducedInStage: 4,
    availableInFreeRemix: true,
  },
  {
    brickKind: 'yard_lantern',
    label: 'Glowing Yard Lantern',
    description: 'Classic frosted lamp post casting a warm golden pool across the snow.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 1, h: 3, d: 1 },
    rotationSymmetry: 4,
    colorVariants: WARM_GLOW_COLOR_VARIANTS,
    defaultColorVariant: 'golden_caramel',
    emissiveInNight: true,
    introducedInStage: 4,
    availableInFreeRemix: true,
  },

  // === Free Remix Extras ===
  {
    brickKind: 'porch_step',
    label: 'Frosted Porch Step',
    description: 'Wafer-cookie welcome step frosted with icing snow.',
    category: 'structure',
    defaultLayer: 'base',
    footprint: { w: 2, h: 1, d: 1 },
    rotationSymmetry: 2,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'classic_gingerbread',
    introducedInStage: 'free_remix',
    availableInFreeRemix: true,
  },
  {
    brickKind: 'chocolate_fence',
    label: 'Chocolate Fence Post',
    description: 'Rich dark-chocolate picket section topped with snowy icing.',
    category: 'structure',
    defaultLayer: 'exterior',
    footprint: { w: 2, h: 1, d: 1 },
    rotationSymmetry: 2,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'frosted_cocoa',
    introducedInStage: 'free_remix',
    availableInFreeRemix: true,
  },
  {
    brickKind: 'gift_pile',
    label: 'Stacked Gift Pile',
    description: 'Tower of colorfully ribboned Christmas parcels.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 1, h: 2, d: 1 },
    rotationSymmetry: 4,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'berry_glaze',
    introducedInStage: 'free_remix',
    availableInFreeRemix: true,
  },
  {
    brickKind: 'snow_bench',
    label: 'Snow-Dusted Bench',
    description: 'Cozy gingerbread garden bench dusted with light winter snow.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 2, h: 1, d: 1 },
    rotationSymmetry: 2,
    colorVariants: GINGERBREAD_COLOR_VARIANTS,
    defaultColorVariant: 'golden_caramel',
    introducedInStage: 'free_remix',
    availableInFreeRemix: true,
  },
  {
    brickKind: 'star_topper',
    label: 'Golden Star Topper',
    description: 'Shining pixel star ornament that gleams atop the roof peak in Cozy Night.',
    category: 'decor',
    defaultLayer: 'roof',
    footprint: { w: 1, h: 2, d: 1 },
    rotationSymmetry: 4,
    colorVariants: ICING_COLOR_VARIANTS,
    defaultColorVariant: 'starlight_gold',
    emissiveInNight: true,
    introducedInStage: 'free_remix',
    availableInFreeRemix: true,
  },
  {
    brickKind: 'peppermint_swirl_disc',
    label: 'Peppermint Swirl Disc',
    description: 'Chunky round candy swirl stud for decorating yards or gables.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 1, h: 1, d: 1 },
    rotationSymmetry: 4,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'peppermint_red',
    introducedInStage: 'free_remix',
    availableInFreeRemix: true,
  },
  {
    brickKind: 'gumdrop_cluster',
    label: 'Sugar Gumdrop Cluster',
    description: 'Trio of jewel-bright gumdrops in mint, berry, caramel, or cocoa.',
    category: 'decor',
    defaultLayer: 'exterior',
    footprint: { w: 1, h: 1, d: 1 },
    rotationSymmetry: 4,
    colorVariants: CANDY_COLOR_VARIANTS,
    defaultColorVariant: 'mint_frost',
    introducedInStage: 'free_remix',
    availableInFreeRemix: true,
  },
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
