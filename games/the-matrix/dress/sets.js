// Dressing chosen for each existing set. `env.dress` on a set or its variant overrides this.
// false leaves a set alone. `variants` adjusts one variant.
// `arenas` adds fighting floors to those recorded in traces.js: bounds the chapters enforce and
// staged confrontations that run outside a combat encounter.

// Old, neglected hotels have no housekeeping on show.
const DERELICT = ['mop_bucket', 'flyer_ground', 'sign_exit', 'sprinkler', 'plant_tall', 'umbrella_stand', 'towel_stack', 'tissue_box', 'table_lamp', 'desk_phone'];
const lane = (a, b, w) => ({ a, b, w });
const Y = 0.12;

export const SETS = {
  // core
  void: false,
  greybox: false,

  // awakening
  'awk-code': false,
  'awk-interrogation': false,
  lafayette: { theme: 'hotel', density: 0.7, clutter: 0.7, avoid: [...DERELICT, 'suitcase', 'fire_ext', 'extinguisher', 'folding_chair', 'alarm_bell', 'switch_box', 'wall_vent', 'notice', 'alarm_clock', 'box_m'],
    add: { base: 'books*1.5 frame_lean*1.5' }, variants: { bricked: { arenas: [[-5, -4, 5, 4]] } } },
  'awk-street': { theme: 'street', density: 1, avoid: ['planter'],
    variants: { day: { theme: 'plaza', density: 1, lanes: [lane([-45, 0, -8], [45, 0, -8], 2.4), lane([-45, 0, 8.3], [-6, 0, 8.3], 2), lane([7, 0, 8.3], [45, 0, 8.3], 2)] } } },
  'awk-roofs': { theme: 'roof', density: 0.8, reach: 14, corridor: 1.6, avoid: ['skylight', 'hvac', 'duct_run', 'chimney'],
    zones: [{ area: [-130, -60, -20, 60, -20, 240], theme: 'alley', density: 0.8, share: 0.15 }] },
  'awk-booth': { theme: 'street', density: 1.1, avoid: ['planter', 'a_board'] },
  'awk-apartment': { theme: 'den', density: 1, clutter: 1.3,
    zones: [{ area: [-9, 2.95, 9, 8], theme: 'tenement', density: 0.7, clutter: 0.5, share: 0.3, avoid: ['radiator', 'shoes', 'tag', 'extinguisher', 'fire_ext'], layers: { runs: false } }] },
  'awk-club': { theme: 'club', density: 0.9 },
  'awk-office': { theme: 'office', density: 0.9, area: [-21, -1, -13, 21, 4, 13],
    lanes: [lane([-10, 0, 7.4], [12, 0, 7.4], 1), lane([-13, 0, -3], [-13, 0, 7], 0.8), lane([-9, 0, -10.4], [10, 0, -10.4], 1)] },
  'awk-bridge': { theme: 'alley', density: 0.8, clutter: 0.7, avoid: ['mattress', 'shopping_cart', 'dumpster', 'poster', 'bills', 'ac_wall', 'ac_window', 'cctv', 'alarm_bell', 'meter', 'fuse_board', 'gas_riser'], layers: { base: 0.6, 'decals.mid': 0.8 } },

  // training
  construct: false,
  dojo: false,
  'tr-pods': false,
  'tr-drain': false,
  'tr-fields': false,
  'tr-infirmary': { theme: 'ship', density: 0.7, clutter: 0.7 },
  'tr-desert': { theme: 'waste', density: 0.8 },
  // a bare training roof: a little low plant at the edges
  'tr-jump': { theme: 'deck', density: 0.9, clutter: 0.6, avoid: ['cable_coil', 'antenna', 'hvac', 'duct_run', 'ac_wall', 'junction_box'], layers: { runs: false, wall: 0.5 }, keepOut: [{ box: [-6, -30, 6, 65], what: 'solid' }] },
  'tr-street': { theme: 'plaza', density: 1, clutter: 0.6, arenas: [[-3, 16, 3.5, 27]] },
  'tr-restaurant': { theme: 'fine', density: 0.6 },
  'neb-mess': { theme: 'ship', density: 0.9, clutter: 0.8 },
  'neb-core': { theme: 'ship', density: 0.8, clutter: 0.8, variants: { wrecked: { density: 1.1, add: { litter: 'scrap_parts*3 rubble_s', 'decals.floor': 'soot1*3' } } } },
  'neb-quarters': { theme: 'ship', density: 0.8, layers: { wall: 0.7 } },
  'neb-cockpit': { theme: 'ship', density: 0.7, clutter: 0.5 },

  // betrayal
  'btr-drive': false,
  'btr-alley': { theme: 'alley', density: 1.1 },
  'btr-tenement': { theme: 'tenement', density: 0.9, clutter: 0.8, layers: { 'decals.mid': 0.7 }, avoid: ['radiator', 'tag', 'extinguisher', 'fire_ext', 'milk_crate', 'shoes', 'flyer_ground'] },
  'btr-oracle': { theme: 'tidy', density: 0.8, clutter: 0.8, avoid: ['coat_hooks', 'corkboard', 'shelf', 'radiator', 'laundry_basket', 'tissue_box'] },
  'btr-stairs': { theme: 'hotel', density: 0.8, clutter: 0.6, avoid: [...DERELICT, 'suitcase', 'picture', 'fire_ext', 'extinguisher', 'switch_box', 'alarm_bell', 'folding_chair', 'frame_lean', 'notice'] },
  'btr-eighth': { theme: 'hotel', density: 0.9, clutter: 0.8, avoid: [...DERELICT, 'fire_ext', 'extinguisher', 'notice', 'alarm_bell', 'switch_box', 'folding_chair'] },
  'btr-walls': { theme: 'cavity', density: 0.8, clutter: 0.7, avoid: ['leaves', 'moss'], arenas: [[-9, -0.5, -8, 16, 2, 8], [0.8, 13.5, -3.8, 8.5, 16, 3.8]],
    zones: [{ area: [0.8, 12, -10, 18, 20, 10], theme: 'hotel', density: 0.8, clutter: 0.3, share: 0.25, avoid: [...DERELICT, 'picture', 'fire_ext', 'notice', 'suitcase', 'extinguisher'] }] },
  'btr-streets': { theme: 'street', density: 1, avoid: ['planter', 'a_board', 'cart'], variants: { chase: { corridor: 1.5 } } },
  'btr-tvshop': { theme: 'workshop', density: 0.9, avoid: ['pc_tower', 'floppies'] },

  // rescue
  'gov-shaft': false,
  'gov-air': false,
  'gov-office': { theme: 'office', density: 0.6, clutter: 0.6, decals: 0.6, avoid: ['corkboard', 'whiteboard', 'memo', 'notice', 'flyer', 'pc_tower', 'archive_stack', 'water_jug'] },
  'gov-lobby': { theme: 'lobby', density: 0.6, clutter: 0.6, arenas: [[-8.5, -38, 8.5, 10]],
    // seen only from a distance once the fight is over; the lift doors are blown down the bank
    variants: { wrecked: { theme: 'wreck', density: 1, clutter: 1, aftermath: true, arenas: false, area: [-9, -38.5, 9, 11], keepOut: [{ box: [-2.5, -38.5, 2.5, -24], what: 'solid' }] } } },
  'gov-roof': { theme: 'deck', density: 0.9, arenas: [[-12, -0.5, -12, 12, 0.5, 12], [-13, 0.8, -32, 13, 2, -12]] },

  // finale
  'fin-city': false,
  sewer: false,
  'fin-street': { theme: 'street', density: 1, corridor: 1.2, arenas: [[5.5, -61.5, 14.5, -48], [25.8, -91, 32.2, -75]],
    // the market fills x 3..17 between its stalls; covered passages lead in from the avenue and out to the yard
    zones: [{ area: [2.5, -97, 17.3, -26], theme: 'market', density: 1, share: 0.3 }, { area: [6.5, -26, 13.5, -12.5], theme: 'alley', density: 0.7, share: 0.1 }, { area: [17.3, -98, 33, -72], theme: 'alley', density: 0.9, share: 0.2 }],
    lanes: [lane([6.8, Y, -30], [6.8, Y, -93], 1.6), lane([13.2, Y, -30], [13.2, Y, -93], 1.6), lane([8.5, Y, -28], [11.5, Y, -38], 4), lane([8.5, Y, -75], [11.5, Y, -93], 5), lane([8, Y, -53], [12, Y, -56.5], 3),
      lane([6, Y, -31], [6, Y, -92], 0.4), lane([14, Y, -31], [14, Y, -78], 0.4),
      lane([-70, Y, 8.6], [60, Y, 8.6], 1), lane([-40, Y, 10.6], [55, Y, 10.6], 1.2), lane([-70, Y, -10], [60, Y, -10], 2.4), lane([-36, Y, 9.6], [-12, Y, 9.6], 2.6), lane([-14, Y, -9.6], [16, Y, -9.6], 2.6), lane([26, Y, 9.6], [50, Y, 9.6], 2.6), lane([-14, 0, -6.5], [-14, 0, 6.5], 3.5), lane([30, 0, -6.5], [30, 0, 6.5], 3.5)] },
  'fin-subway': { theme: 'subway', density: 1, avoid: ['fire_ext', 'cctv', 'hose_reel', 'box_m'], arenas: [[-5.2, -0.3, -31, 4.2, 2, 34], [4, -1.5, -42, 7.4, 0, 40]],
    keepOut: [{ box: [-5.3, 0, -6.4, -4.2, 3.2, -3.2], what: 'all' }, { box: [-5.3, 0, 14.8, -4.2, 3.4, 18.2], what: 'all' }] },
  'fin-tenement': { theme: 'tenement', density: 0.9, outside: { theme: 'alley', density: 0.6 },
    zones: [{ area: [16, 6, 9.2, 29, 11, 15.5], theme: 'tidy', density: 1, share: 0.2 }] },
  hotel: { theme: 'hotel', density: 1, clutter: 0.8, avoid: [...DERELICT, 'fire_ext', 'extinguisher', 'notice', 'suitcase'], outside: 'none',
    variants: {
      night: { arenas: [[1.5, -0.3, -2.6, 9, 2, 4.6]] },
      day: { arenas: [[-1.5, -0.3, -14, 1.5, 2, 14]] },
      // the alley behind the hotel already has its own graffiti; rubbish and crates only
      escape: { outside: { theme: 'alley', density: 0.7, avoid: ['drum', 'box_l', 'wheelie_bin', 'dumpster', 'mattress', 'shopping_cart', 'bucket', 'tyre', 'tyres', 'cctv', 'fuse_board', 'alarm_bell', 'graffiti', 'poster', 'bills', 'stencil'] } },
    } },
};

// Guess for sets this table does not know.
export function guessTheme(def = {}) {
  const env = def.env || {}, look = def.look || '', id = `${def.id || ''} ${def.ambience || ''}`.toLowerCase();
  if (env.void || env.infinite || /^(construct|code|interrogation|dojo|pod)$/.test(look)) return null;
  if (!def.view) return null;
  const by = [[/alley|yard|backlot/, 'alley'], [/subway|metro|station|tunnel/, 'subway'], [/roof/, 'roof'], [/office|cubicle/, 'office'], [/hotel|motel|corridor|hall/, 'hotel'],
    [/ship|neb|deck|engine/, 'ship'], [/ruin|wreck|rubble/, 'ruin'], [/warehouse|factory|garage|industrial|plant|basement|sewer/, 'industrial'],
    [/apartment|flat|home|house|kitchen|bedroom|room/, 'home'], [/street|city|road|plaza/, 'street']];
  for (const [re, t] of by) if (re.test(id)) return t;
  const look2 = { rooftop: 'roof', office: 'office', lobby: 'lobby', subway: 'subway', 'real-world': 'ship', wasteland: 'waste', club: 'club', oracle: 'tidy', 'warm-interior': 'tidy', 'matrix-interior': 'home', 'matrix-noir': 'hotel', alarm: 'industrial' }[look];
  if (look2) return look2;
  return env.interior ? 'industrial' : 'street';
}
