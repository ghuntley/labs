// What belongs where. Pure data.
//
// Clutter layers (rates are items per 10 m of wall, per corner, or per 100 m2 of floor):
//   base    against wall bases          corner  tucked into inside corners
//   litter  small things on the floor, gathering toward walls
//   open    free-standing items in open floor
//   top     on tables, counters, shelves and ledges (per m2)
//   wall    mounted on walls, [name, weight, minH, maxH]
//   ceil    hung from ceilings (per 100 m2)
//   kerb    along kerbs and steps
//   runs    generated pipes, conduits and cables along walls and ceilings
// Decal layers: floor, road, fixtures, kerb, lines, path, edge, base, upper, mid, wallFix, ceil.
// `op` scales a layer's opacity and `scale` its size. `max` caps copies per item.
// `gather` is the share of a layer placed within `reach` of breakable props. `budget` limits the
// share of the triangle and decal budget a theme may use.
// `mute` (0..1, default 1) holds loud colours and bright whites back.
// A mix is 'name*weight name ...'.

const LITTER = 'can1_down*2 can2_down*2 can3_down cup_down*3 paper_ball*2 news_ball newspaper*2 news_folded flyer_ground*2 wrapper*3 butts*2 chips bottle_down pet_down can_crushed takeaway';
const ALLEY_LITTER = 'can1_down*2 can2_down can3_down can_crushed*2 bottle_down*2 pet_down cup_down newspaper*2 news_ball*2 cardboard_flat wrapper*2 butts*2 takeaway clamshell chips';
const BAGS = 'trash_bag*3 trash_bag2*3 trash_bag3*2 bag_lying*2';

export const THEMES = {
  street: {
    outdoor: true, grime: 0.3, wear: 0.6,
    base: { rate: 1.1, mix: 'news_bundle*1.5 litter_bin*2 news_box*1.5 a_board planter trash_bag*2 trash_bag2*1.5 box_m milk_crate cart*0.3', max: { litter_bin: 4, news_box: 3, a_board: 2, planter: 3, cart: 1, news_bundle: 5 } },
    corner: { rate: 0.35, mix: 'trash_bag*2 bag_heap news_bundle box_m' },
    litter: { rate: 5, mix: LITTER + ' leaves*2', clump: 3 },
    kerb: { rate: 0.7, mix: 'hydrant*2 litter_bin*2 mailbox bollard*2 news_bundle trash_bag*2 trash_bag2*2', max: { hydrant: 2, mailbox: 1, litter_bin: 5, bollard: 6 } },
    kerbLitter: { rate: 5, mix: 'leaves*4 leaf_pile can1_down cup_down newspaper wrapper*2 weeds' },
    top: { rate: 0.15, mix: 'cup*3 can1 bottle news_folded', max: 6 },
    wall: { rate: 0.5, list: [['meter', 1, 1.4, 1.6], ['junction_box', 1, 1.8, 2.4], ['wall_vent', 1.5, 2.4, 3.4], ['exhaust_hood', 1, 2.6, 3.6], ['ac_wall', 1.5, 3.2, 5.5], ['alarm_bell', 0.7, 3, 4], ['cctv', 0.6, 3, 3.8], ['gas_riser', 0.6, 0.85, 0.9]] },
    runs: { rate: 0.25, kinds: ['downpipe', 'conduit'] },
    decals: {
      floor: { rate: 5, mix: 'gum*4 stain*2 grime*2 crack*3 scraps*2 leaves grit' },
      road: { rate: 6, mix: 'oil*4 tyre*3 patch*4 pothole*1.5 crack*3 tar*2' },
      fixtures: { rate: 0.5, mix: 'manhole*3 cover*1.5 grate_walk', road: 'manhole*3 cover_plate' },
      kerb: { rate: 0.6, mix: 'drain1*3 grate2' },
      edge: { rate: 2.5, mix: 'grime_edge*3 leaves*2 grit' },
      base: { rate: 2.5, mix: 'damp*4 scuff*2 moss2*0.5' },
      upper: { rate: 1.4, mix: 'leak*4 leak_salt*0.6 rust*0.7' },
      mid: { rate: 1.4, mix: 'poster*2.5 flyers*1.5 flyer*1.5 poster_torn*2.5 tag1*0.8 tag2*0.5 buff*0.6 stencil*0.2 crack*2 peel*1 spall' },
      path: { rate: 2, mix: 'gum*3 scuff' },
    },
  },

  alley: {
    outdoor: true, grime: 0.45, wear: 0.8,
    base: { rate: 3.2, mix: BAGS + ' bag_heap*1.5 dumpster*0.8 trash_can*2 trash_can_open wheelie_bin*1.5 box_m*2 box_l box_open*2 box_stack cardboard_lean*2 pallet_lean*1.5 pallet milk_crates*1.5 milk_crate crate crate_s drum*0.5 drum_rust*1.5 tyre mattress*0.6 shopping_cart*0.5 bucket cinder_block planks_lean*0.6', max: { dumpster: 2, mattress: 1, shopping_cart: 1, bag_heap: 3, milk_crates: 3, milk_crate: 3, drum: 2 }, cluster: 2.5 },
    corner: { rate: 0.8, mix: 'bag_heap*3 trash_bag*2 box_stack drum_rust milk_crates tyres' },
    litter: { rate: 18, mix: ALLEY_LITTER + ' leaves weeds brick', clump: 4 },
    top: { rate: 0.3, mix: 'bottle*3 can1*2 can2 paint_tin paper_bag', max: 8 },
    wall: { rate: 1.6, list: [['meter', 1.5, 1.4, 1.6], ['junction_box', 2, 1.6, 2.4], ['fuse_board', 0.8, 1.5, 1.7], ['gas_riser', 1.2, 0.85, 0.9], ['wall_vent', 1.5, 2.2, 3.4], ['wall_vent_round', 1, 2.4, 3.6], ['exhaust_hood', 1.5, 2.4, 3.4], ['ac_wall', 2, 2.8, 5], ['ac_window', 1, 3.2, 5], ['pipe_valve', 1, 1.05, 1.1], ['alarm_bell', 0.5, 3, 3.8], ['cctv', 0.4, 3, 3.6]] },
    runs: { rate: 1.2, kinds: ['downpipe', 'conduit', 'pipe', 'cable', 'span'] },
    decals: {
      floor: { rate: 10, mix: 'stain*3 grime*4 oil*3 crack*3 scraps*3 grit*2 puddle*1.5 leaves pothole*0.7' },
      road: { rate: 8, mix: 'oil*3 patch*2 pothole*2 crack*3 puddle*2' },
      fixtures: { rate: 0.7, mix: 'drain2*2 manhole cover_plate' },
      edge: { rate: 4, mix: 'grime_edge*4 grit*2 scraps*2' },
      base: { rate: 4, mix: 'damp*5 moss2 grime' },
      upper: { rate: 3.5, mix: 'leak*5 leak_drip rust*2 leak_salt leak_wet' },
      mid: { rate: 3.2, mix: 'tag*4 graffiti*0.8 poster*1.5 posters poster_torn*2.5 flyers*0.7 stencil*0.4 buff crack*2.5 peel*1.5 peel3*0.7 spall mould' },
      wallFix: { rate: 0.4, mix: 'vent1*2 vent3 hatch1 sign_voltage*0.5' },
    },
  },

  office: {
    grime: 0.08, wear: 0.25, mute: 0.33,
    base: { rate: 0.9, mix: 'wastebasket*4 archive_box*3 archive_stack*1.5 filing_cabinet*1.2 pc_tower*1.5 water_jug*0.7 briefcase box_m*0.6 extinguisher*0.4', max: { filing_cabinet: 4, water_jug: 2, extinguisher: 1 } },
    corner: { rate: 0.5, mix: 'plant_tall*3 wastebasket*2 archive_stack umbrella_stand*0.5' },
    litter: { rate: 0.8, mix: 'paper_ball*3 sheet', clump: 1 },
    top: { rate: 1.6, mix: 'mug*4 paper_stack*4 folders*4 pen_cup*3 stapler*2 desk_phone*2 tray*2 binders*1.5 floppies*1.5 plant_small tissue_box desk_lamp*0.7 cup', max: 60 },
    wall: { rate: 0.6, list: [['socket', 4, 0.3, 0.35], ['corkboard', 1, 1.5, 1.6], ['whiteboard', 0.8, 1.5, 1.6], ['wall_clock', 0.7, 2.1, 2.3], ['fire_ext', 0.8, 1.0, 1.1], ['picture', 0.6, 1.55, 1.65]] },
    ceil: { rate: 3, mix: 'sprinkler*4' },
    decals: {
      floor: { rate: 1.5, mix: 'scuff*3 stain*1.5' },
      edge: { rate: 0.7, mix: 'grime_edge', op: 0.5 },
      base: { rate: 0.6, mix: 'scuff*3', op: 0.6 },
      mid: { rate: 0.5, mix: 'memo*3 notice' },
      ceil: { rate: 2.5, mix: 'diffuser*4 stain*1 access*0.7' },
      wallFix: { rate: 0.25, mix: 'vent2*2 access sign_exit*0.4 sign_nosmoking*0.5' },
    },
  },

  home: {
    grime: 0.15, wear: 0.35, mute: 0.67,
    base: { rate: 2, mix: 'shoes*3 backpack*1.5 laundry_basket wastebasket*1.5 box_m*1.5 box_s*1.5 box_open radiator*1.2 frame_lean broom*0.7 duffel*0.7 pizza_stack*0.6 stool*0.6 news_bundle*0.6', max: { laundry_basket: 1, radiator: 3, broom: 1, backpack: 1 } },
    corner: { rate: 0.5, mix: 'plant_tall*2 laundry_basket box_stack wastebasket umbrella_stand*0.6' },
    litter: { rate: 3, mix: 'clothes_pile*2 sheet*2 paper_ball news_folded can1_down*0.5', clump: 1 },
    top: { rate: 1.8, mix: 'mug*4 books*4 magazines*3 book_open*1.5 book_row*1.5 plant_small*2 vase glass_tumbler*2 ashtray alarm_clock tissue_box bowl*1.5 plate bottle can1 floppies*0.7 table_lamp*0.8', max: 40 },
    kitchen: 'jars*3 tins*3 cereal*2 kettle*1.5 pot*1.5 plates*2 bowl*2 mug*3 fruit_bowl wine_bottle paper_bag',
    wall: { rate: 0.9, list: [['socket', 4, 0.3, 0.35], ['picture', 2.5, 1.5, 1.7], ['shelf', 1.2, 1.5, 1.7], ['wall_clock', 0.6, 2.0, 2.2], ['coat_hooks', 0.6, 1.7, 1.75], ['corkboard', 0.5, 1.5, 1.6]] },
    decals: {
      floor: { rate: 2.5, mix: 'stain*3 scuff*2 dust*2 spill*0.7' },
      edge: { rate: 2, mix: 'grime_edge', op: 0.7 },
      base: { rate: 2, mix: 'scuff*3 damp*0.7', op: 0.7 },
      upper: { rate: 1, mix: 'leak*2 leak_drip*0.5', op: 0.7 },
      mid: { rate: 1.2, mix: 'crack*3 peel*1.5 smear*2 stain poster*0.4' },
      ceil: { rate: 2, mix: 'stain*3 crack*2 mould*0.5' },
      wallFix: { rate: 0.2, mix: 'vent2 access' },
    },
  },

  hotel: {
    grime: 0.3, wear: 0.5, mute: 0.67,
    base: { rate: 1, mix: 'radiator*3 suitcase*1.2 extinguisher*0.6 mop_bucket*0.4 wastebasket box_m*0.6 folding_chair*0.4 frame_lean*0.5', max: { radiator: 4, mop_bucket: 1, extinguisher: 2, suitcase: 2, folding_chair: 1 } },
    corner: { rate: 0.4, mix: 'plant_tall*1.5 umbrella_stand wastebasket box_m' },
    litter: { rate: 4, mix: 'plaster_debris*1.5 paper_ball*2 flyer_ground sheet news_folded butts*0.6', clump: 2 },
    top: { rate: 0.8, mix: 'ashtray*3 vase*2 glass_tumbler*2 towel_stack*2 magazines*2 books alarm_clock table_lamp desk_phone tissue_box', max: 16 },
    wall: { rate: 0.8, list: [['picture', 3, 1.55, 1.7], ['fire_ext', 1, 1.0, 1.1], ['socket', 2, 0.3, 0.35], ['wall_vent', 0.6, 2.3, 2.6], ['alarm_bell', 0.4, 2.4, 2.6], ['switch_box', 0.4, 1.3, 1.4]] },
    ceil: { rate: 1.5, mix: 'sprinkler' },
    decals: {
      floor: { rate: 4, mix: 'stain*4 scuff*3 grime*2 dust*2' },
      edge: { rate: 3, mix: 'grime_edge' },
      base: { rate: 2.5, mix: 'scuff*2 damp*3' },
      upper: { rate: 2.5, mix: 'leak*4 leak_drip' },
      mid: { rate: 2.5, mix: 'peel*4 peel3*0.6 crack*3 smear*2 stain*2 mould*0.8 notice*0.5' },
      ceil: { rate: 3, mix: 'stain*4 crack*3 mould' },
      wallFix: { rate: 0.3, mix: 'vent2*2 vent3 access sign_exit*0.6' },
      path: { rate: 1.5, mix: 'scuff stain*2 grime' },
    },
  },

  industrial: {
    grime: 0.4, wear: 0.8,
    base: { rate: 2.4, mix: 'drum*3 drum_rust*1.5 drum_down*0.6 pallet*2 pallets*1.5 pallet_loaded*1.5 pallet_lean crate*2 crate_l crate_s gas_cylinder*1.2 jerrycan*1.5 cable_spool*0.8 cable_coil*1.5 cargo_case*1.5 hard_case ibc_tank*0.5 ladder*0.5 bucket*1.5 cinder_blocks box_stack sandbag*0.6 power_unit*0.5', max: { ibc_tank: 2, ladder: 1, cable_spool: 2, power_unit: 1 }, cluster: 2 },
    corner: { rate: 0.7, mix: 'drum*3 gas_cylinder*2 crate_l cargo_cases box_stack' },
    litter: { rate: 6, mix: 'scrap_parts*2 cardboard_flat cable_floor*0.7 brick rubble_s*2 paper_ball can_crushed', clump: 2 },
    open: { rate: 0.5, mix: 'pallet_loaded*2 cable_spool cone*0.6 worklight*0.4 barrier*0.4', max: 4 },
    top: { rate: 0.6, mix: 'toolbox*3 paint_tin*3 scrap_parts*3 hard_case tin_mug jerrycan*0.5', max: 14 },
    wall: { rate: 1.8, list: [['junction_box', 3, 1.4, 2.2], ['fuse_board', 1.5, 1.5, 1.7], ['switch_box', 2, 1.3, 1.5], ['pipe_valve', 2, 1.05, 1.2], ['wall_vent', 2, 2.4, 3.6], ['wall_vent_round', 1, 2.5, 3.6], ['hose_reel', 1, 1.4, 1.5], ['fire_ext', 1, 1.0, 1.1], ['control_box', 0.8, 1.4, 1.5]] },
    ceil: { rate: 0.8, mix: 'hanging_cables', max: 3 },
    runs: { rate: 1.8, kinds: ['pipe', 'conduit', 'cable', 'ceilpipe', 'ceilpipe'] },
    decals: {
      floor: { rate: 7, mix: 'oil*4 tyre*2 stain*3 grime*3 crack*3 grit*2 scuff*2' },
      fixtures: { rate: 0.8, mix: 'grate1*2 grate2*2 drain2 cover_plate hatch2*0.5' },
      lines: { rate: 0.5, mix: 'tape_line*3 hazard keep_clear*0.4' },
      edge: { rate: 3, mix: 'grime_edge' },
      base: { rate: 3, mix: 'damp*3 scuff*3' },
      upper: { rate: 3, mix: 'leak*3 rust*3 leak_drip' },
      mid: { rate: 2, mix: 'st_danger*1.5 st_bay crack*2 corrode*2 scratches*2 grime*2 spall soot1*0.5 panel*1.5' },
      wallFix: { rate: 1, mix: 'vent*3 hatch1*1.5 hatch3 sign_voltage*1.5 sign_restricted sign_nosmoking*0.5' },
      ceil: { rate: 1, mix: 'stain*2 grate1*0.5' },
    },
  },

  ship: {
    grime: 0.4, wear: 0.8, tint: [0.86, 0.93, 0.96], slack: 0.08,
    base: { rate: 2, mix: 'cargo_case*4 hard_case*3 gas_cylinder*1.2 cable_coil*2.5 bedroll*0.6 power_unit*0.6 cargo_cases*0.8', max: { power_unit: 1, gas_cylinder: 2, cargo_cases: 1, bedroll: 1 } },
    corner: { rate: 0.6, mix: 'cargo_case*3 gas_cylinder cable_coil*2 cargo_cases' },
    litter: { rate: 5, mix: 'cable_floor*2 scrap_parts*2', clump: 1 },
    top: { rate: 0.8, mix: 'tin_mug*4 scrap_parts*4 ration_packs*2 toolbox*1.5', max: 10 },
    wall: { rate: 2.4, list: [['greeble1', 3, 0.8, 2.2], ['greeble2', 3, 0.9, 2.0], ['greeble3', 2, 1.8, 2.4], ['greeble_s', 4, 0.6, 2.3], ['control_box', 1.2, 1.35, 1.5], ['breaker_rack', 1.2, 1.3, 1.6], ['ship_hatch', 0.8, 1.1, 1.4], ['wall_tank', 0.8, 1.2, 1.5], ['pipe_valve', 1.2, 1.05, 1.1], ['junction_box', 1, 1.5, 2]] },
    ceil: { rate: 2.5, mix: 'hanging_cables', clear: 2.05, max: 4 },
    runs: { rate: 2.5, kinds: ['pipe', 'cable', 'conduit', 'ceilpipe', 'droop'] },
    decals: {
      floor: { rate: 6, mix: 'oil*3 grime*3 stain*2 scratches*2 scuff*2 corrode' },
      fixtures: { rate: 1.2, mix: 'grate1*3 grate2*2 hatch2 hatch4*0.5' },
      lines: { rate: 0.4, mix: 'hazard*2 st_nostep' },
      edge: { rate: 3, mix: 'grime_edge' },
      base: { rate: 3, mix: 'grime*2 scuff*2 damp' },
      upper: { rate: 3, mix: 'rust*4 leak_drip leak*2' },
      mid: { rate: 3, mix: 'stencil_ship*3 corrode*3 scratches*2 panel*3 seam_rivet*2 weld*2 grime*2' },
      wallFix: { rate: 1.5, mix: 'hatch2*2 hatch4*1.5 vent1*2 fan*1.5 sign_plate*2 sign_voltage' },
      ceil: { rate: 2, mix: 'grate1*2 panel*2 corrode' },
    },
  },

  subway: {
    grime: 0.45, wear: 0.7,
    base: { rate: 1, mix: 'litter_bin*2 trash_bag*2 trash_bag2*2 news_bundle*1.5 box_m*0.6 cardboard_lean*0.6', max: { litter_bin: 4, news_bundle: 3 } },
    corner: { rate: 0.6, mix: 'trash_bag*3 bag_heap litter_bin news_bundle' },
    litter: { rate: 12, mix: LITTER + ' newspaper*3 news_folded*2', clump: 3 },
    top: { rate: 0.3, mix: 'cup*3 news_folded*2 can1', max: 5 },
    wall: { rate: 0.8, list: [['junction_box', 2, 1.8, 2.6], ['fuse_board', 0.7, 1.6, 1.8], ['wall_vent', 1.5, 2.4, 3.2], ['fire_ext', 0.8, 1.1, 1.2], ['cctv', 0.6, 2.8, 3.2], ['hose_reel', 0.4, 1.4, 1.5]] },
    runs: { rate: 1.3, kinds: ['conduit', 'cable', 'pipe', 'ceilpipe', 'ceilpipe'] },
    decals: {
      floor: { rate: 9, mix: 'gum*6 stain*4 grime*3 scraps*3 crack*1.5 spill*1.5 puddle*0.6' },
      fixtures: { rate: 0.5, mix: 'drain2*2 grate2*2 cover_plate' },
      edge: { rate: 4, mix: 'grime_edge*4 scraps*2' },
      base: { rate: 3.5, mix: 'damp*4 scuff*1.5' },
      upper: { rate: 3, mix: 'leak*5 leak_drip rust*1.5 leak_wet leak_salt' },
      mid: { rate: 3, mix: 'posters*2 poster*3 tag*3 poster_torn*3.5 flyers graffiti*0.5 grime*2.5 crack smear*2' },
      wallFix: { rate: 0.4, mix: 'vent1*2 vent3*2 hatch1 sign_nosmoking sign_exit*0.5' },
      ceil: { rate: 2.5, mix: 'stain*3 grime*2 soot1 crack' },
      path: { rate: 3, mix: 'gum*4 scuff' },
    },
  },

  roof: {
    outdoor: true, grime: 0.35, wear: 0.7,
    open: { rate: 2.2, mix: 'ac_unit*4 roof_vent*3 turbine_vent*2 vent_stack*3 gooseneck*1.5 skylight*1.2 roof_hatch*0.8 hvac*0.8 duct_run*0.8 antenna*0.8 dish*0.8 chimney*0.8', max: { hvac: 2, skylight: 3, roof_hatch: 1, antenna: 2, dish: 2, chimney: 2, duct_run: 2 }, align: true },
    base: { rate: 1.2, mix: 'ac_unit*2 cinder_block*2 cinder_blocks bucket*2 crate_s planks*0.7 brick drum_rust*0.6 cable_coil pallet*0.5 sandbag*0.6', cluster: 1.5 },
    corner: { rate: 0.5, mix: 'cinder_blocks*2 ac_unit*2 bricks bucket drum_rust' },
    litter: { rate: 4, mix: 'leaves*3 brick*2 rubble_s*2 can1_down bottle_down weeds*2 wrapper newspaper*0.5', clump: 3 },
    top: { rate: 0.08, mix: 'bottle*2 can1 paint_tin', max: 4 },
    wall: { rate: 1, list: [['junction_box', 2, 1.2, 1.8], ['wall_vent', 2, 1.0, 2.4], ['exhaust_hood', 1.5, 1.2, 2.4], ['ac_wall', 1.5, 1.4, 2.4], ['pipe_valve', 1, 1.05, 1.1]] },
    runs: { rate: 0.8, kinds: ['conduit', 'pipe', 'floorpipe'] },
    decals: {
      floor: { rate: 9, mix: 'patch*4 tar*3 stain*4 puddle*3 crack*2 grime*3 leaves*1.5 grit moss1*0.6' },
      fixtures: { rate: 0.6, mix: 'drain2*4 hatch2*0.5' },
      edge: { rate: 3.5, mix: 'grime_edge*4 leaves*2 moss1' },
      base: { rate: 2.2, mix: 'damp*4 moss2' },
      upper: { rate: 3, mix: 'leak*4 rust*2 leak_salt' },
      mid: { rate: 1.5, mix: 'crack*3 tag*1.5 spall*2 peel corrode' },
    },
  },

  ruin: {
    grime: 0.55, wear: 1,
    base: { rate: 3, mix: 'rubble_m*4 brick_pile*3 bricks*3 rubble_l*1.2 slab*1.2 planks*2 planks_lean*1.5 cinder_blocks*1.5 cinder_block*2 rebar*1.5 scrap_metal*1.5 beam_fallen*0.7 drum_rust*0.7 drum_down*0.5', max: { rubble_l: 4, beam_fallen: 2 }, cluster: 2 },
    corner: { rate: 0.9, mix: 'rubble_m*3 brick_pile*2 rubble_l planks_lean' },
    litter: { rate: 22, mix: 'rubble_s*6 brick*5 plaster_debris*4 glass_shards*2 ceiling_tile weeds*2 leaves paper_ball', clump: 5 },
    open: { rate: 1.2, mix: 'rubble_m*3 bricks*3 planks*2 beam_fallen rebar scrap_metal*1.5', max: 10 },
    top: { rate: 0.5, mix: 'brick*3 rubble_s*2 bottle paint_tin', max: 10 },
    wall: { rate: 0.6, list: [['junction_box', 2, 1.4, 2.2], ['pipe_valve', 1, 1.05, 1.1], ['wall_vent', 1, 2, 3]] },
    ceil: { rate: 1.5, mix: 'hanging_cables', max: 3 },
    runs: { rate: 0.6, kinds: ['droop', 'pipe'] },
    decals: {
      floor: { rate: 12, mix: 'crack*5 grit*5 dust*4 grime*3 soot1*2 crack_impact*0.7 leaves*1.5 moss1 puddle*0.7' },
      edge: { rate: 4, mix: 'grime_edge*3 grit*3' },
      base: { rate: 4, mix: 'damp*4 moss2*2 soot2' },
      upper: { rate: 4, mix: 'leak*5 leak_drip rust*2' },
      mid: { rate: 5, mix: 'crack*4 crack_impact*1.5 peel*3 peel3*2 spall*3 soot1*2 soot2 mould*2 tag*0.8' },
      ceil: { rate: 4, mix: 'crack*4 stain*3 soot1*2 spall' },
    },
  },
};

// Quieter or narrower variants built on the ten themes.
const V = (base, o) => ({ ...THEMES[base], ...o, family: base, decals: { ...THEMES[base].decals, ...(o.decals || {}) } });
export const STYLES = {
  // grand public interior, kept clean
  lobby: V('office', { grime: 0.03, base: { rate: 0.15, mix: 'wastebasket extinguisher*0.3', max: { extinguisher: 1, wastebasket: 2 } }, corner: { rate: 0.3, mix: 'plant_tall' }, litter: null, top: { rate: 0.3, mix: 'folders paper_stack desk_phone mug', max: 6 },
    wall: { rate: 0.15, list: [['fire_ext', 1, 1.0, 1.1], ['cctv', 0.6, 3, 3.5]] }, ceil: { rate: 1.5, mix: 'sprinkler' },
    decals: { floor: { rate: 0.6, mix: 'scuff', op: 0.5 }, edge: null, base: { rate: 0.5, mix: 'scuff', op: 0.4 }, mid: null, ceil: { rate: 1, mix: 'diffuser' }, wallFix: { rate: 0.1, mix: 'vent3 sign_exit*0.5' } } }),
  // tidy, lived-in home
  tidy: V('home', { grime: 0.06, mute: 0.33, base: { rate: 0.8, mix: 'radiator*2 shoes wastebasket laundry_basket*0.5', max: { laundry_basket: 1, shoes: 1 } }, corner: { rate: 0.5, mix: 'plant_tall*3 umbrella_stand', max: { umbrella_stand: 1 } }, litter: null,
    top: { rate: 1.2, mix: 'books*4 vase*2 plant_small*3 magazines*2 mug*2 book_row*2 fruit_bowl tissue_box', max: 24 },
    decals: { floor: { rate: 1, mix: 'scuff stain', op: 0.6 }, base: { rate: 1, mix: 'scuff', op: 0.5 }, upper: null, mid: { rate: 0.4, mix: 'crack smear', op: 0.6 }, ceil: { rate: 0.8, mix: 'stain crack', op: 0.6 } } }),
  // hacker's bedsit
  den: V('home', { grime: 0.25, base: { rate: 3, mix: 'pizza_stack*2 box_m*2 box_open*2 box_s*2 pc_tower*1.5 shoes*2 backpack wastebasket*1.5 news_bundle duffel laundry_basket*0.6', max: { pc_tower: 2, laundry_basket: 1, backpack: 1 } },
    litter: { rate: 30, mix: 'sheet*4 sheets paper_ball*4 clothes_pile*2 can1_down*2 can2_down takeaway news_folded cable_floor*0.4', clump: 2 },
    top: { rate: 4, mix: 'mug*4 floppies*4 books*4 can1*3 can2*2 paper_stack*3 takeaway*2 ashtray cup*2 bottle*1.5 folders*2', max: 40 },
    decals: { mid: { rate: 1.6, mix: 'crack*3 peel*2 smear*2 poster*1.5 flyer notice*0.5' } } }),
  // nightclub in an old warehouse
  club: V('industrial', { grime: 0.35, base: { rate: 1, mix: 'milk_crates*2 milk_crate*2 drum*1.5 crate*1.5 cable_coil*1.5 cargo_case hard_case', cluster: 1.5 }, corner: { rate: 0.5, mix: 'milk_crates drum crate' },
    litter: { rate: 8, mix: 'cup_down*4 bottle_down*3 can1_down*2 butts*3 flyer_ground*3', clump: 3 }, open: null,
    top: { rate: 1, mix: 'bottle*4 bottle_green*3 glass_tumbler*3 can1*2 ashtray*2 cup', max: 24 },
    wall: { rate: 0.8, list: [['junction_box', 2, 1.8, 2.6], ['fuse_board', 0.6, 1.6, 1.8], ['wall_vent', 1.5, 2.6, 3.6], ['fire_ext', 0.6, 1.1, 1.2]] },
    decals: { floor: { rate: 7, mix: 'spill*4 stain*4 gum*2 scuff*1.5 grime*2' }, base: { rate: 2, mix: 'damp*3 scuff' }, lines: null, road: null, fixtures: { rate: 0.3, mix: 'drain2 grate2' }, mid: { rate: 3, mix: 'poster*5 posters*3 tag*3 flyers*2 poster_torn*2 graffiti' }, wallFix: { rate: 0.3, mix: 'vent1 vent3' } } }),
  // tenement hallway
  tenement: V('hotel', { grime: 0.45, mute: 1, base: { rate: 1.2, mix: 'radiator*1.5 trash_bag*1.5 trash_bag2 box_m*1.5 shoes*0.5 news_bundle*0.7 milk_crate*0.5 extinguisher*0.3 broom*0.4', max: { extinguisher: 1, radiator: 3, news_bundle: 2, broom: 1, shoes: 1, milk_crate: 1 } },
    corner: { rate: 0.6, mix: 'trash_bag*2 box_stack wastebasket' }, litter: { rate: 5, mix: 'flyer_ground*1.5 paper_ball*2 plaster_debris*2 news_folded*1.5 can1_down butts wrapper', clump: 2 },
    wall: { rate: 0.8, list: [['meter', 1, 1.4, 1.5], ['junction_box', 1.5, 1.6, 2.1], ['fuse_board', 0.5, 1.5, 1.6], ['fire_ext', 0.8, 1.0, 1.1], ['switch_box', 1, 1.3, 1.4]] },
    ceil: null, runs: { rate: 0.7, kinds: ['conduit', 'pipe', 'ceilpipe'] },
    decals: { mid: { rate: 3, mix: 'tag1*0.6 peel*3 crack*2.5 notice*1.2 flyer smear*2 peel3 mould' } } }),
  // street market
  market: V('street', { grime: 0.3, mute: 0.33, base: { rate: 2.5, mix: 'market_stack*2 fruit_crate_full*3 veg_crate_full*3 fruit_crate*3 milk_crates*1.5 box_m*2 box_open crate_s a_board*0.6 carrier_bag', cluster: 2, max: { a_board: 2 } },
    corner: { rate: 0.7, mix: 'market_stack*2 milk_crates box_stack' }, litter: { rate: 10, mix: 'leaves*4 flyer_ground*2 wrapper*3 cardboard_flat*1.5 cup_down paper_ball news_ball', clump: 3 },
    top: { rate: 0.5, mix: 'fruit_crate_full veg_crate_full paper_bag bottle', max: 10 } }),
  // repair shop
  workshop: V('home', { grime: 0.3, mute: 1, base: { rate: 2.5, mix: 'box_m*3 box_l*2 box_open*3 box_stack*2 pc_tower*1.5 cable_coil*1.5 hard_case stool crate_s wastebasket', max: { stool: 1 } },
    corner: { rate: 0.7, mix: 'box_stack*2 crate' }, litter: { rate: 3, mix: 'scrap_parts*3 cable_floor paper_ball*2 cardboard_flat', clump: 1 },
    top: { rate: 1.6, mix: 'scrap_parts*5 toolbox*2 tv_old*1.5 mug*2 folders*2 floppies fan_desk*0.6', max: 24 },
    wall: { rate: 0.8, list: [['corkboard', 1, 1.5, 1.6], ['wall_clock', 0.6, 2.1, 2.2], ['junction_box', 1, 1.6, 2], ['shelf', 1, 1.6, 1.8]] },
    decals: { floor: { rate: 4, mix: 'scuff*3 stain*3 dust*2 oil*0.5' }, mid: { rate: 1.5, mix: 'crack*2 peel*2 notice flyer poster*0.6 smear' } } }),
  // scorched wasteland
  waste: V('ruin', { grime: 0.5, tint: [0.8, 0.82, 0.85], base: { rate: 1.5, mix: 'ash_rocks*4 rubble_m*2 rebar scrap_metal' }, corner: { rate: 0.5, mix: 'ash_rocks rubble_m' },
    litter: { rate: 10, mix: 'rubble_s*5 brick', clump: 4 }, open: { rate: 2, mix: 'ash_rocks*5 rubble_m*2 rebar*1.5 scrap_metal*1.5 rubble_l*0.6 slab*0.5', max: 30 }, top: null, wall: null, ceil: null, runs: null,
    decals: { floor: { rate: 6, mix: 'soot1*3 grit*3 dust*2' }, edge: null, base: null, upper: null, mid: { rate: 1, mix: 'soot1 crack' }, ceil: null } }),
  // service void inside walls
  cavity: V('ruin', { base: { rate: 1.5, mix: 'rubble_m*3 bricks*3 planks*2 bucket' }, corner: { rate: 0.5, mix: 'rubble_m bricks' }, litter: { rate: 14, mix: 'plaster_debris*5 rubble_s*3 brick*2', clump: 4 }, open: null, top: null,
    wall: { rate: 1, list: [['pipe_valve', 2, 1.05, 1.2], ['junction_box', 1.5, 1.4, 2.2]] }, runs: { rate: 1.5, kinds: ['pipe', 'conduit', 'cable'] },
    decals: { floor: { rate: 8, mix: 'crack*3 grit*4 grime*4 puddle*2 dust*2' }, base: { rate: 4, mix: 'damp*4 moss2' }, mid: { rate: 4, mix: 'crack*4 spall*3 mould*3 peel*2 grime*2' }, ceil: { rate: 2, mix: 'crack*3 stain*3' } } }),
  // a stone-clad hall after a gunfight: shattered granite, dust and soot, gathered where it fell
  wreck: V('ruin', { grime: 0.2, wear: 0.3, mute: 0, damage: true, budget: 0.5, tone: { dust: '#c4ccc6' },
    base: { rate: 1.2, mix: 'granite_chunks*3 granite_heap*2 granite_slab*0.7', cluster: 1.5 }, corner: { rate: 0.4, mix: 'granite_heap granite_chunks' },
    litter: { rate: 18, mix: 'granite_chips*5 granite_shards*4 granite_grit*4 granite_chunks*1.2', clump: 3, radius: 0.8, spread: 0.6, gather: 0.65, reach: 3, scale: [0.9, 1.4], cap: 100 },
    open: { rate: 2, mix: 'granite_chunks*3 granite_heap*2 granite_slab*0.8', max: 14, clear: 0.5, gather: 0.9, reach: 2.2, pad: 0.1, scale: [0.85, 1.2] }, top: null, wall: null, ceil: null, runs: null,
    decals: { floor: { rate: 10, mix: 'soot1*5 dust*4 crack_impact*1.5 crack_web grime*1.5', gather: 0.5, reach: 3 }, edge: { rate: 3, mix: 'dust*3 soot1*2 grime_edge' },
      base: { rate: 2.5, mix: 'soot2*4 scuff', most: 0.2 }, upper: null, mid: { rate: 4, mix: 'soot1*4 crack_impact*2 crack_web*1.5 spall', h: [0.8, 2.8], most: 0.2 }, ceil: { rate: 1.5, mix: 'soot1*4 crack_web' } } }),
  // clean modern rooftop
  deck: V('roof', { grime: 0.2, wear: 0.4, open: { rate: 1, mix: 'ac_unit*2 roof_vent*3 turbine_vent hvac*0.6 duct_run*0.6 antenna*0.5', max: { ac_unit: 5, hvac: 1, duct_run: 1, antenna: 1 }, align: true, rim: 3.5 },
    base: { rate: 0.4, mix: 'ac_unit*3 cable_coil*0.5', max: { ac_unit: 3, cable_coil: 1 } }, corner: { rate: 0.2, mix: 'ac_unit', max: { ac_unit: 1 } }, litter: { rate: 0.6, mix: 'leaves', clump: 2 }, top: null,
    decals: { floor: { rate: 3, mix: 'stain*3 grime*2 crack puddle*0.6', op: 0.7 }, edge: { rate: 2, mix: 'grime_edge', op: 0.7 }, base: { rate: 1.5, mix: 'damp', op: 0.7 }, mid: { rate: 0.5, mix: 'crack st_nostep*0.3' } } }),
  // business district pavement
  plaza: V('street', { grime: 0.15, base: { rate: 0.5, mix: 'litter_bin*3 planter*2 news_box news_bundle', max: { litter_bin: 4, planter: 4, news_box: 2 } }, corner: null, litter: { rate: 1.2, mix: 'cup_down flyer_ground paper_ball leaves*2', clump: 1 },
    kerb: { rate: 0.5, mix: 'bollard*3 hydrant litter_bin*2 mailbox', max: { hydrant: 1, mailbox: 1 } }, kerbLitter: { rate: 1.5, mix: 'leaves*3' }, top: null, wall: { rate: 0.15, list: [['cctv', 1, 3, 3.6]] }, runs: null,
    decals: { floor: { rate: 2.5, mix: 'gum*4 stain crack', op: 0.8 }, road: { rate: 3, mix: 'oil*3 tyre*2 patch*2 crack*2', op: 0.8 }, upper: { rate: 0.6, mix: 'leak', op: 0.6 }, edge: { rate: 1.2, mix: 'grime_edge*2 leaves', op: 0.7 }, path: { rate: 1.5, mix: 'gum' }, mid: { rate: 0.3, mix: 'crack' }, base: { rate: 1.2, mix: 'damp scuff', op: 0.7 } } }),
  // bare minimum: faint wear only
  faint: { grime: 0.1, wear: 0.2, decals: { floor: { rate: 1, mix: 'scuff*2 stain', op: 0.5 }, edge: { rate: 1, mix: 'grime_edge', op: 0.5 }, base: { rate: 1, mix: 'scuff', op: 0.5 } } },
};
// upscale interior: almost nothing
STYLES.fine = { ...STYLES.tidy, grime: 0, base: null, corner: { rate: 0.4, mix: 'plant_tall' }, litter: null, top: null, kitchen: null, wall: { rate: 0.3, list: [['picture', 1, 1.6, 1.7]] }, decals: { edge: { rate: 0.6, mix: 'grime_edge', op: 0.35 } } };
