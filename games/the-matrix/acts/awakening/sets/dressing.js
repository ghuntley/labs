// How the shared dressing (dress/) supplements the decals and clutter already modelled into each set.
// index.js puts these on `env.dress`; keys of the form 'set:variant' replace the set's entry for that variant.
// Keep-outs guard the places scenes are staged in and the routes players run.
import { ROUTE } from './roofs.js';
import { CELLS, NEO_CELL, HIDE_CELL, HIDE2_CELL } from './office.js';

const solid = (path, r) => ({ path, r, what: 'solid' });
const clear = (box, what = 'clutter') => ({ box, what });
const lane = (a, b, w) => ({ a, b, w });
const cell = i => [CELLS[i].x - 1.5, -1, CELLS[i].z - 1.5, CELLS[i].x + 1.5, 2, CELLS[i].z + 1.5];
// Things that look wrong in a grand, abandoned hotel.
const MODERN = ['wet_floor', 'mop_bucket', 'suitcase', 'sign_exit', 'sprinkler', 'plant_tall', 'fire_ext', 'extinguisher', 'folding_chair', 'radiator', 'wastebasket', 'box_m', 'towel_stack', 'tissue_box', 'desk_phone', 'alarm_clock', 'table_lamp', 'magazines', 'notice', 'flyer_ground', 'umbrella_stand', 'alarm_bell', 'switch_box', 'wall_vent'];
const salon = { replace: true, theme: 'hotel', density: 0.5, clutter: false, opacity: 0.7, avoid: MODERN, layers: { 'decals.wallFix': false, 'decals.mid': 0.5 },
  keepOut: [clear([-2.7, -1, -2.5, 2.7, 0.5, 1.5], 'all')] };

export const DRESSING = {
  'awk-code': false,
  'awk-interrogation': false,
  // Room 1313 takes only faint wear. The wings get a little more.
  lafayette: { ...salon, area: [-15.5, -1, -4.5, 13.5, 5, 9], budget: 5000,
    zones: [
      { area: [-15.5, -1, 4.1, 7.2, 4, 9], theme: 'hotel', density: 0.6, clutter: 0.6, share: 0.4, layers: { wall: false, top: false, base: false, corner: false, ceil: false, 'decals.wallFix': false }, avoid: MODERN },
      { area: [5.1, -1, -4.5, 13.5, 5, 4.1], theme: 'workshop', density: 0.6, clutter: 0.7, share: 0.6, layers: { wall: false, top: 0.4 }, avoid: ['tv_old', 'fan_desk', 'stool', 'poster', 'flyer', 'notice'] },
    ],
    keepOut: [...salon.keepOut, [7, 0, -2, 11.8, 2.5, 2.6], [-4.5, 0, 4.2, -1.5, 2.5, 6.8]] },
  'lafayette:day': salon,
  'lafayette:bricked': { ...salon, arenas: [[-5, -4, 5, 4]] },   // the only variant with a fight
  'awk-apartment': { replace: true, theme: 'den', density: 0.6, clutter: 0.7, opacity: 0.7, budget: 4000, area: [-3.6, -1, -3, 3.6, 3.2, 2.9], layers: { wall: false, top: 0.5, 'decals.wallFix': false },
    // The bed, the bedside table, the shelf with the book and the desk where Neo sleeps.
    keepOut: [[-3.4, 0.3, 0.5, -1.7, 1.2, 2.8], [-1.8, 0.8, 2.2, -0.6, 1.5, 2.8], [1.2, 0, -2.8, 3.2, 2.2, -2.2], [-2, 0.6, -2.8, -0.6, 1.6, -1.9], solid([[-1.3, 0, -0.6], [0.6, 0, 0.4], [1.8, 0, 2.2]], 0.5)] },
  'awk-street': { replace: true, theme: 'street', density: 0.6, clutter: 0.6, budget: 8000, maxDecals: 120, area: [-40, -1, -11, 40, 8, 11], avoid: ['cart', 'a_board', 'planter', 'cctv'], layers: { 'decals.mid': 0.6 },
    keepOut: [[-9, -1, 1, 10, 4, 10.2], clear([-7, 1.5, 8.5, 8, 14, 11], 'decals'), solid([[-40, 0, 0], [40, 0, 0]], 4)] },
  'awk-street:day': { replace: true, theme: 'plaza', density: 0.8, clutter: 0.8, budget: 6000, maxDecals: 100, area: [-40, -1, -11, 40, 8, 11],
    lanes: [lane([-45, 0, -8], [45, 0, -8], 2.4), lane([-45, 0, 8.3], [-6, 0, 8.3], 2), lane([7, 0, 8.3], [45, 0, 8.3], 2)],
    keepOut: [[-6, -1, 3, 7, 4, 10.2], solid([[-45, 0, -1.5], [45, 0, -1.5]], 2), solid([[-45, 0, -8], [45, 0, -8]], 1.3), solid([[-45, 0, 8.3], [45, 0, 8.3]], 1.1)] },
  'awk-street:lafayette': { replace: true, theme: 'street', density: 0.5, clutter: 0.4, budget: 5000, maxDecals: 80, area: [-30, -1, -11, 30, 8, 11], avoid: ['cart', 'a_board', 'planter'], keepOut: [[-10, -1, -6, 10, 4, 10.2]] },
  // Large plant is modelled with colliders, so only small debris and wear are added.
  'awk-roofs': { replace: true, theme: 'roof', density: 0.7, clutter: 0.6, reach: 14, corridor: 1.6, budget: 10000, maxDecals: 160,
    layers: { open: false, top: false, runs: false, wall: 0.4 }, avoid: ['ac_unit', 'ac_wall', 'pallet', 'drum_rust', 'cinder_blocks', 'exhaust_hood', 'skylight', 'hvac', 'duct_run', 'chimney'],
    keepOut: [solid(ROUTE, 2.4), solid([[2, -3, 180], [-3, -3, 182], [-3, -3, 196]], 2.4), solid([[-3, -3, 186], [3, -3, 186]], 2), [-3, -7, 207, 7, 5, 218], [-100, -10, 8, -95, 3, 16]] },
  'awk-booth': { replace: true, theme: 'street', density: 0.8, clutter: 0.6, budget: 9000, maxDecals: 140, area: [-16, -1, -12, 10, 8, 90], avoid: ['a_board', 'planter', 'cart', 'news_box'],
    keepOut: [solid([[7, 0, -2], [7, 0, 62]], 1.4), [6, -1, -3, 10, 3, 4], clear([0, -1, 54, 9.1, 3, 70]), solid([[-7, 0, 100], [-3, 0, 80], [5, 0, 64]], 3)] },
  'awk-club': { replace: true, theme: 'club', density: 0.6, clutter: 0.6, budget: 7000, maxDecals: 100, layers: { runs: false, ceil: false, 'decals.mid': 0.6 },
    keepOut: [{ at: [8.96, 0, 5.72], r: 2.2, h: 3 }, solid([[2.5, 0, 1.5], [8.5, 0, 5.4]], 1), solid([[-2, 0, 11], [-1, 0, 2]], 1.1), [-4, -1, 2, 1, 4, 3.6], [-9.3, -1, -3, -7.5, 2, 2]] },
  'awk-office': { replace: true, theme: 'office', density: 0.7, clutter: 0.7, budget: 9000, maxDecals: 100, area: [-20.5, -1, -12.5, 20.5, 4, 12.5],
    lanes: [lane([-10, 0, 7.4], [12, 0, 7.4], 1), lane([-13, 0, -3], [-13, 0, 7], 0.8), lane([-9, 0, -10.4], [10, 0, -10.4], 1)], layers: { 'decals.ceil': 0.4, ceil: false }, avoid: ['desk_lamp', 'desk_phone', 'filing_cabinet', 'sign_exit'],
    keepOut: [cell(NEO_CELL), cell(HIDE_CELL), cell(HIDE2_CELL), clear([-20.5, -1, -12.5, -11.9, 4, -3.9], 'all'), [14.4, -1, -12.5, 20.5, 4, -5.9], [-5, -1, 8, 5, 3, 12]] },
  'awk-bridge': { replace: true, theme: 'alley', density: 0.6, clutter: 0.5, budget: 10000, maxDecals: 140, area: [-11, -1, -20, 11, 8, 62], layers: { runs: 0.4, 'decals.mid': 0.6 }, avoid: ['mattress', 'shopping_cart', 'dumpster', 'pallet_lean', 'planks_lean', 'poster', 'bills', 'ac_wall', 'ac_window', 'cctv', 'alarm_bell', 'meter', 'fuse_board', 'gas_riser'],
    keepOut: [[-7.2, -1, -4, 0, 3, 8], solid([[-7.2, 0, 54], [-7, 0, 20], [-6.3, 0, 14], [-6.3, 0, -2]], 0.7), solid([[-3.6, 0, -20], [-3.6, 0, 14]], 2), { at: [7.5, 0, 40], r: 2 }, { at: [-9, 0, 30], r: 1.5 }] },
};

export function dressSets(list) {
  for (const d of list) {
    if (DRESSING[d.id] !== undefined) d.env = { ...d.env, dress: DRESSING[d.id] };
    for (const [v, def] of Object.entries(d.variants || {})) { const o = DRESSING[`${d.id}:${v}`]; if (o !== undefined) def.env = { ...def.env, dress: o }; }
  }
}
