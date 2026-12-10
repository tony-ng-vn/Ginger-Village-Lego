import { CANONICAL_BLUEPRINT } from './blueprint.js';
import { BRICK_CATALOG_BY_KIND } from './bricks.js';
import type {
  BrickKind,
  BrickLayer,
  GridCoord,
  PlacedBrick,
  PublicHouse,
  RotationDeg,
} from './types.js';

interface SampleExtraSpec {
  readonly idSuffix: string;
  readonly brickKind: BrickKind;
  readonly grid: GridCoord;
  readonly rotation: RotationDeg;
  readonly colorVariant: string;
  readonly layer?: BrickLayer;
}

function buildSampleBricks(
  prefix: string,
  colorOverrides: Partial<Record<BrickKind, string>>,
  extras: readonly SampleExtraSpec[],
): PlacedBrick[] {
  const bricks: PlacedBrick[] = CANONICAL_BLUEPRINT.map((target, idx) => ({
    brickId: `${prefix}_${target.targetId}`,
    targetId: target.targetId,
    brickKind: target.brickKind,
    layer: target.layer,
    grid: { ...target.grid },
    rotation: target.requiredRotation,
    colorVariant: colorOverrides[target.brickKind] ?? target.defaultColorVariant,
    placedBy: target.kit,
    placedAtSeq: idx + 1,
  }));

  let seq = bricks.length;
  for (const extra of extras) {
    seq += 1;
    const def = BRICK_CATALOG_BY_KIND[extra.brickKind];
    bricks.push({
      brickId: `${prefix}_extra_${extra.idSuffix}`,
      targetId: null,
      brickKind: extra.brickKind,
      layer: extra.layer ?? def.defaultLayer,
      grid: { ...extra.grid },
      rotation: extra.rotation,
      colorVariant: extra.colorVariant,
      placedBy: seq % 2 === 0 ? 'B' : 'A',
      placedAtSeq: seq,
    });
  }

  return bricks;
}

export const SEEDED_SAMPLE_HOUSES: readonly PublicHouse[] = [
  {
    publicId: 'sample-peppermint-hearth',
    title: 'Peppermint Hearth Cottage',
    creatorsLabel: 'Clara & Theo',
    isPublished: true,
    isSeededSample: true,
    stage: 4,
    mode: 'free_remix',
    lightsOnFinaleTriggered: true,
    placedBricks: buildSampleBricks(
      'peppermint',
      {
        gingerbread_base_slab: 'classic_gingerbread',
        gingerbread_back_wall: 'classic_gingerbread',
        roof_slope_panel: 'classic_gingerbread',
        roof_upper_panel: 'classic_gingerbread',
        roof_gable_wall: 'classic_gingerbread',
        roof_gable_peak: 'classic_gingerbread',
        candy_door_wall: 'peppermint_red',
        candy_window_sill: 'peppermint_red',
        rooftop_gumdrop: 'peppermint_red',
        eaves_fairy_lights: 'festive_multicolor',
      },
      [
        {
          idSuffix: 'porch_step',
          brickKind: 'porch_step',
          grid: { x: 7, y: 0, z: 12 },
          rotation: 0,
          colorVariant: 'classic_gingerbread',
        },
        {
          idSuffix: 'swirl_left',
          brickKind: 'peppermint_swirl_disc',
          grid: { x: 6, y: 0, z: 14 },
          rotation: 0,
          colorVariant: 'peppermint_red',
        },
        {
          idSuffix: 'swirl_right',
          brickKind: 'peppermint_swirl_disc',
          grid: { x: 9, y: 0, z: 14 },
          rotation: 0,
          colorVariant: 'peppermint_red',
        },
        {
          idSuffix: 'gift_left',
          brickKind: 'gift_pile',
          grid: { x: 4, y: 0, z: 12 },
          rotation: 0,
          colorVariant: 'peppermint_red',
        },
        {
          idSuffix: 'fence_back_l',
          brickKind: 'chocolate_fence',
          grid: { x: 4, y: 0, z: 1 },
          rotation: 0,
          colorVariant: 'frosted_cocoa',
        },
        {
          idSuffix: 'fence_back_r',
          brickKind: 'chocolate_fence',
          grid: { x: 10, y: 0, z: 1 },
          rotation: 0,
          colorVariant: 'frosted_cocoa',
        },
      ],
    ),
    reactionCounts: {
      doorbell: 18,
      snowSparkles: 27,
    },
    publishedAt: '2026-12-01T10:00:00.000Z',
  },
  {
    publicId: 'sample-starlight-bakery',
    title: 'Starlight Gingerbread Bakery',
    creatorsLabel: 'Mina & Lucas',
    isPublished: true,
    isSeededSample: true,
    stage: 4,
    mode: 'free_remix',
    lightsOnFinaleTriggered: true,
    placedBricks: buildSampleBricks(
      'starlight',
      {
        gingerbread_base_slab: 'golden_caramel',
        gingerbread_back_wall: 'golden_caramel',
        window_wall_long: 'golden_caramel',
        window_wall: 'golden_caramel',
        roof_slope_panel: 'golden_caramel',
        roof_upper_panel: 'golden_caramel',
        roof_gable_wall: 'golden_caramel',
        roof_gable_peak: 'golden_caramel',
        corner_icing_pillar: 'starlight_gold',
        icing_ridge_trim: 'starlight_gold',
        candy_door_wall: 'golden_caramel',
        candy_window_sill: 'golden_caramel',
        rooftop_gumdrop: 'golden_caramel',
        eaves_fairy_lights: 'warm_starlight',
        festive_rug: 'golden_caramel',
        cozy_armchair: 'golden_caramel',
      },
      [
        {
          idSuffix: 'porch_step',
          brickKind: 'porch_step',
          grid: { x: 7, y: 0, z: 12 },
          rotation: 0,
          colorVariant: 'golden_caramel',
        },
        {
          idSuffix: 'star_topper',
          brickKind: 'star_topper',
          grid: { x: 7, y: 8, z: 10 },
          rotation: 0,
          colorVariant: 'starlight_gold',
          layer: 'roof',
        },
        {
          idSuffix: 'snow_bench',
          brickKind: 'snow_bench',
          grid: { x: 13, y: 0, z: 14 },
          rotation: 0,
          colorVariant: 'golden_caramel',
        },
        {
          idSuffix: 'gift_front_r',
          brickKind: 'gift_pile',
          grid: { x: 11, y: 0, z: 12 },
          rotation: 0,
          colorVariant: 'golden_caramel',
        },
        {
          idSuffix: 'gumdrop_l',
          brickKind: 'gumdrop_cluster',
          grid: { x: 3, y: 0, z: 13 },
          rotation: 0,
          colorVariant: 'golden_caramel',
        },
      ],
    ),
    reactionCounts: {
      doorbell: 24,
      snowSparkles: 39,
    },
    publishedAt: '2026-12-02T14:30:00.000Z',
  },
  {
    publicId: 'sample-cocoa-lodge',
    title: 'Cocoa & Gumdrop Lodge',
    creatorsLabel: 'Sam & Priya',
    isPublished: true,
    isSeededSample: true,
    stage: 4,
    mode: 'free_remix',
    lightsOnFinaleTriggered: true,
    placedBricks: buildSampleBricks(
      'cocoa',
      {
        gingerbread_base_slab: 'frosted_cocoa',
        gingerbread_back_wall: 'frosted_cocoa',
        window_wall_long: 'frosted_cocoa',
        window_wall: 'frosted_cocoa',
        hearth_fireplace: 'frosted_cocoa',
        roof_slope_panel: 'frosted_cocoa',
        roof_upper_panel: 'frosted_cocoa',
        roof_gable_wall: 'frosted_cocoa',
        roof_gable_peak: 'frosted_cocoa',
        corner_icing_pillar: 'mint_frost',
        icing_ridge_trim: 'mint_frost',
        candy_door_wall: 'mint_frost',
        candy_window_sill: 'mint_frost',
        gumdrop_garden_border: 'mint_frost',
        peppermint_candy_cane: 'mint_frost',
        rooftop_gumdrop: 'mint_frost',
        snowy_pine_tree: 'frosted_spruce',
        mini_christmas_tree: 'frosted_spruce',
        door_wreath: 'frosted_spruce',
        eaves_fairy_lights: 'mint_berry_twinkle',
      },
      [
        {
          idSuffix: 'porch_step',
          brickKind: 'porch_step',
          grid: { x: 7, y: 0, z: 12 },
          rotation: 0,
          colorVariant: 'frosted_cocoa',
        },
        {
          idSuffix: 'fence_side_l',
          brickKind: 'chocolate_fence',
          grid: { x: 1, y: 0, z: 8 },
          rotation: 90,
          colorVariant: 'frosted_cocoa',
        },
        {
          idSuffix: 'fence_back_c',
          brickKind: 'chocolate_fence',
          grid: { x: 7, y: 0, z: 1 },
          rotation: 0,
          colorVariant: 'frosted_cocoa',
        },
        {
          idSuffix: 'gumdrop_l',
          brickKind: 'gumdrop_cluster',
          grid: { x: 2, y: 0, z: 9 },
          rotation: 0,
          colorVariant: 'mint_frost',
        },
        {
          idSuffix: 'gumdrop_r',
          brickKind: 'gumdrop_cluster',
          grid: { x: 12, y: 0, z: 13 },
          rotation: 0,
          colorVariant: 'frosted_cocoa',
        },
        {
          idSuffix: 'snow_bench_l',
          brickKind: 'snow_bench',
          grid: { x: 1, y: 0, z: 14 },
          rotation: 0,
          colorVariant: 'frosted_cocoa',
        },
      ],
    ),
    reactionCounts: {
      doorbell: 15,
      snowSparkles: 31,
    },
    publishedAt: '2026-12-03T18:15:00.000Z',
  },
  {
    publicId: 'sample-sugarplum-villa',
    title: 'Frosted Sugar-Plum Villa',
    creatorsLabel: 'Hana & Owen',
    isPublished: true,
    isSeededSample: true,
    stage: 4,
    mode: 'free_remix',
    lightsOnFinaleTriggered: true,
    placedBricks: buildSampleBricks(
      'sugarplum',
      {
        gingerbread_base_slab: 'sugarplum_spice',
        gingerbread_back_wall: 'sugarplum_spice',
        window_wall_long: 'sugarplum_spice',
        window_wall: 'sugarplum_spice',
        hearth_fireplace: 'sugarplum_spice',
        roof_slope_panel: 'sugarplum_spice',
        roof_upper_panel: 'sugarplum_spice',
        roof_gable_wall: 'sugarplum_spice',
        roof_gable_peak: 'sugarplum_spice',
        corner_icing_pillar: 'berry_glaze',
        icing_ridge_trim: 'berry_glaze',
        candy_door_wall: 'berry_glaze',
        candy_window_sill: 'berry_glaze',
        gumdrop_garden_border: 'berry_glaze',
        peppermint_candy_cane: 'berry_glaze',
        brick_chimney: 'berry_glaze',
        candy_mailbox: 'berry_glaze',
        pixel_snowman: 'berry_glaze',
        rooftop_gumdrop: 'berry_glaze',
        snowy_pine_tree: 'sugarplum_pine',
        mini_christmas_tree: 'sugarplum_pine',
        door_wreath: 'sugarplum_pine',
        festive_rug: 'berry_glaze',
        cozy_armchair: 'berry_glaze',
        eaves_fairy_lights: 'mint_berry_twinkle',
      },
      [
        {
          idSuffix: 'porch_step',
          brickKind: 'porch_step',
          grid: { x: 7, y: 0, z: 12 },
          rotation: 0,
          colorVariant: 'sugarplum_spice',
        },
        {
          idSuffix: 'star_topper',
          brickKind: 'star_topper',
          grid: { x: 7, y: 8, z: 10 },
          rotation: 0,
          colorVariant: 'berry_glaze',
          layer: 'roof',
        },
        {
          idSuffix: 'gift_l',
          brickKind: 'gift_pile',
          grid: { x: 5, y: 0, z: 13 },
          rotation: 0,
          colorVariant: 'berry_glaze',
        },
        {
          idSuffix: 'gift_r',
          brickKind: 'gift_pile',
          grid: { x: 10, y: 0, z: 13 },
          rotation: 0,
          colorVariant: 'mint_frost',
        },
        {
          idSuffix: 'swirl_l',
          brickKind: 'peppermint_swirl_disc',
          grid: { x: 6, y: 0, z: 14 },
          rotation: 0,
          colorVariant: 'berry_glaze',
        },
        {
          idSuffix: 'swirl_r',
          brickKind: 'peppermint_swirl_disc',
          grid: { x: 9, y: 0, z: 14 },
          rotation: 0,
          colorVariant: 'berry_glaze',
        },
      ],
    ),
    reactionCounts: {
      doorbell: 21,
      snowSparkles: 44,
    },
    publishedAt: '2026-12-04T20:00:00.000Z',
  },
] as const;

export function getSeededSampleHouse(publicId: string): PublicHouse | undefined {
  return SEEDED_SAMPLE_HOUSES.find((house) => house.publicId === publicId);
}
