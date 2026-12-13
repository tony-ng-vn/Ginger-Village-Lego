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

function extra(
  idSuffix: string, brickKind: BrickKind, [x, y, z]: [number, number, number],
  colorVariant: string, rotation: RotationDeg = 0, layer?: BrickLayer,
): SampleExtraSpec {
  return { idSuffix, brickKind, grid: { x, y, z }, colorVariant, rotation, layer };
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

function houseColors(dough: string, icing: string, candy: string) {
  return {
    butter_brick: dough, biscuit_square: dough, heart_left: dough, heart_right: dough,
    icing_square: icing, icing_brick: icing,
    door_panel: candy, door_latch: candy, candy_window_sill: candy, rooftop_gumdrop: candy,
  };
}

function winterGarden(candy: string, pine: string) {
  return {
    gumdrop_garden_border: candy, peppermint_candy_cane: candy,
    snowy_pine_tree: pine, mini_christmas_tree: pine, door_wreath: pine,
    light_strip: 'mint_berry_twinkle',
  };
}

const published = {
  isPublished: true,
  isSeededSample: true,
  stage: 4,
  mode: 'free_remix',
  lightsOnFinaleTriggered: true,
} as const;

export const SEEDED_SAMPLE_HOUSES: readonly PublicHouse[] = [
  {
    publicId: 'sample-peppermint-hearth',
    title: 'Peppermint Hearth Cottage',
    creatorsLabel: 'Clara & Theo',
    ...published,
    placedBricks: buildSampleBricks(
      'peppermint',
      {
        candy_window_sill: 'peppermint_red',
        rooftop_gumdrop: 'peppermint_red',
        light_strip: 'festive_multicolor',
      },
      [
        extra('porch_step', 'porch_step', [7, 0, 12], 'classic_gingerbread'),
        extra('swirl_left', 'peppermint_swirl_disc', [6, 0, 14], 'peppermint_red'),
        extra('swirl_right', 'peppermint_swirl_disc', [9, 0, 14], 'peppermint_red'),
        extra('gift_left', 'gift_pile', [4, 0, 12], 'peppermint_red'),
        extra('fence_back_l', 'chocolate_fence', [4, 0, 1], 'frosted_cocoa'),
        extra('fence_back_r', 'chocolate_fence', [10, 0, 1], 'frosted_cocoa'),
      ],
    ),
    reactionCounts: { doorbell: 18, snowSparkles: 27 },
    publishedAt: '2026-12-01T10:00:00.000Z',
  },
  {
    publicId: 'sample-starlight-bakery',
    title: 'Starlight Gingerbread Bakery',
    creatorsLabel: 'Mina & Lucas',
    ...published,
    placedBricks: buildSampleBricks(
      'starlight',
      {
        ...houseColors('golden_caramel', 'starlight_gold', 'golden_caramel'),
        light_strip: 'warm_starlight',
        festive_rug: 'golden_caramel',
        cozy_armchair: 'golden_caramel',
      },
      [
        extra('porch_step', 'porch_step', [7, 0, 12], 'golden_caramel'),
        extra('star_topper', 'star_topper', [7, 9, 10], 'starlight_gold', 0, 'roof'),
        extra('snow_bench', 'snow_bench', [13, 0, 14], 'golden_caramel'),
        extra('gift_front_r', 'gift_pile', [11, 0, 12], 'golden_caramel'),
        extra('gumdrop_l', 'gumdrop_cluster', [3, 0, 13], 'golden_caramel'),
      ],
    ),
    reactionCounts: { doorbell: 24, snowSparkles: 39 },
    publishedAt: '2026-12-02T14:30:00.000Z',
  },
  {
    publicId: 'sample-cocoa-lodge',
    title: 'Cocoa & Gumdrop Lodge',
    creatorsLabel: 'Sam & Priya',
    ...published,
    placedBricks: buildSampleBricks(
      'cocoa',
      {
        ...houseColors('frosted_cocoa', 'mint_frost', 'mint_frost'),
        ...winterGarden('mint_frost', 'frosted_spruce'),
      },
      [
        extra('porch_step', 'porch_step', [7, 0, 12], 'frosted_cocoa'),
        extra('fence_side_l', 'chocolate_fence', [1, 0, 8], 'frosted_cocoa', 90),
        extra('fence_back_c', 'chocolate_fence', [7, 0, 1], 'frosted_cocoa'),
        extra('gumdrop_l', 'gumdrop_cluster', [2, 0, 9], 'mint_frost'),
        extra('gumdrop_r', 'gumdrop_cluster', [12, 0, 13], 'frosted_cocoa'),
        extra('snow_bench_l', 'snow_bench', [1, 0, 14], 'frosted_cocoa'),
      ],
    ),
    reactionCounts: { doorbell: 15, snowSparkles: 31 },
    publishedAt: '2026-12-03T18:15:00.000Z',
  },
  {
    publicId: 'sample-sugarplum-villa',
    title: 'Frosted Sugar-Plum Villa',
    creatorsLabel: 'Hana & Owen',
    ...published,
    placedBricks: buildSampleBricks(
      'sugarplum',
      {
        ...houseColors('sugarplum_spice', 'berry_glaze', 'berry_glaze'),
        ...winterGarden('berry_glaze', 'sugarplum_pine'),
        candy_mailbox: 'berry_glaze',
        pixel_snowman: 'berry_glaze',
        festive_rug: 'berry_glaze',
        cozy_armchair: 'berry_glaze',
      },
      [
        extra('porch_step', 'porch_step', [7, 0, 12], 'sugarplum_spice'),
        extra('star_topper', 'star_topper', [7, 9, 10], 'berry_glaze', 0, 'roof'),
        extra('gift_l', 'gift_pile', [5, 0, 13], 'berry_glaze'),
        extra('gift_r', 'gift_pile', [10, 0, 13], 'mint_frost'),
        extra('swirl_l', 'peppermint_swirl_disc', [6, 0, 14], 'berry_glaze'),
        extra('swirl_r', 'peppermint_swirl_disc', [9, 0, 14], 'berry_glaze'),
      ],
    ),
    reactionCounts: { doorbell: 21, snowSparkles: 44 },
    publishedAt: '2026-12-04T20:00:00.000Z',
  },
] as const;

export function getSeededSampleHouse(publicId: string): PublicHouse | undefined {
  return SEEDED_SAMPLE_HOUSES.find((house) => house.publicId === publicId);
}
