import { makeTarget } from './target.js';

/**
 * Original 4-Stage Balanced Split Kit Blueprint (44 guided targets: 22 Kit A, 22 Kit B).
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
export const CLASSIC_STEPS = [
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
