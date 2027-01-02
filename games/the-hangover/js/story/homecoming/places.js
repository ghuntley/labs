// Sets of the homecoming act. North is -Z.
import { plan, block, fence, M, PI, door } from '../afternoon/plan.js';
import { VIEWS as view } from './views.js';

// ---------------------------------------------------------------- casino
// Main table at the origin, craps west, cage north, entrance south.
const casino = plan({
  view: view('casino'),
  props: [
    ['bjtable', 8, 2.5, 's', 2.6, 0.95, 1.4], ['bjtable', -13.5, 2, 'e', 2.6, 0.95, 1.4], ['bjtable', 13.5, -9, 'w', 2.6, 0.95, 1.4],
    ['roulette', -3.5, -8.5, 's', 3.2, 0.95, 1.6], ['crapstable', 13.5, 1, 's', 1.8, 0.95, 4],
    ['podium', 4.2, -6.2, -0.5, 1.0, 1.15, 0.7],
    ['slots', -16.8, -9, 'e', 10, 1.9, 1.0], ['slots', -11, -16.8, 's', 8, 1.9, 1.0], ['slots', 11, -16.8, 's', 8, 1.9, 1.0],
    ['slots', -11, 13.5, 'n', 7, 1.9, 1.2, { both: true }], ['slots', 11, 13.5, 'n', 7, 1.9, 1.2, { both: true }], ['slots', 17, 8, 'w', 6, 1.9, 1.0],
    ['column', -5, -11, 0, 1.1, 6, 1.1, { round: true }], ['column', 5, -11, 0, 1.1, 6, 1.1, { round: true }],
    ['column', -5, 10.5, 0, 1.1, 6, 1.1, { round: true }], ['column', 5, 10.5, 0, 1.1, 6, 1.1, { round: true }],
    ['column', -12.5, -11, 0, 1.1, 6, 1.1, { round: true }], ['column', -12.5, 5, 0, 1.1, 6, 1.1, { round: true }],
    ['column', 12.5, -13, 0, 1.1, 6, 1.1, { round: true }], ['column', 12.5, 5.2, 0, 1.1, 6, 1.1, { round: true }],
    ['barcounter', -16.8, 11, 'e', 6, 1.1, 1.0, { style: 'casino' }],
    ['cagewall', -4.1, -16.3, 0, 0.2, 3, 3.4], ['cagewall', 4.1, -16.3, 0, 0.2, 3, 3.4],
    ['solid', -2.4, -11.1, 0, 0.15, 0.9, 3.1, { ghost: true }], ['solid', 2.4, -11.1, 0, 0.15, 0.9, 3.1, { ghost: true }],
    ['solid', -3.4, 16.8, 0, 0.8, 1.3, 0.8, { round: true }], ['solid', 3.4, 16.8, 0, 0.8, 1.3, 0.8, { round: true }],
    // a fuller floor
    ['bjtable', -8.4, 3.2, 's', 2.6, 0.95, 1.4], ['bjtable', -13.6, -4.6, 'e', 2.6, 0.95, 1.4], ['bjtable', 8.6, -13.6, 's', 2.6, 0.95, 1.4], ['bjtable', -8.6, -13.4, 's', 2.6, 0.95, 1.4],
    ['slots', -4.6, 14.2, 'e', 3.2, 1.9, 1.2, { both: true, hero: true }], ['slots', 4.6, 14.2, 'w', 3.2, 1.9, 1.2, { both: true, hero: true }],
    ['slots', 17.2, -3.6, 'w', 5, 1.9, 1.0], ['slots', -17.2, 5.6, 'e', 2.4, 1.9, 1.0], ['slots', 9, 17.3, 'n', 8, 1.9, 1.0], ['slots', -10, 17.3, 'n', 8, 1.9, 1.0],
    ['slots', 11.0, -7.6, 'w', 3.2, 1.9, 1.2, { both: true }], ['slots', 10.6, 5.4, 'n', 2.4, 1.9, 1.2, { both: true, hero: true }],
    ['bigwheel', 16.6, -14.5, -0.8, 1.8, 3, 0.8], ['kiosk', -6.6, -9.6, 0.6, 0.8, 2, 0.7], ['kiosk', 6.8, 5.6, -1.2, 0.8, 2, 0.7],
  ],
  marks: {
    walk1: M(0, 11, 'n'), walk2: M(-1.1, 11.8, 'n'), walk3: M(1.1, 11.8, 'n'),
    tumble: M(4.6, 1.6, -1.2), tumble_by: M(5.6, 0.4, -0.7), tumble_stu: M(3.6, 2.6, 2.3),
    pit2: M(1.8, -3.2, -0.4), pit3: M(5.5, -7.5, -0.6), guard1: M(-5.5, -6, 0.8), guard2: M(6.5, -10, 'w'), guard3: M(-7, -10.5, 'e'),
    sneak1: M(-11.5, -6.5, 'n'), sneak2: M(-9, -13.5, 'e'),
    craps_d: M(-9.5, -4.8, 'e'), crowd1: M(-3.2, 0.4, 1.7), crowd2: M(3.0, -0.2, -1.6), crowd3: M(-1.4, 3.6, 2.8), crowd4: M(1.3, 3.8, -2.8), crowd5: M(-3.0, -1.6, 1.1),
    g_t2: M(8, 3.9, 'n'), g_t2b: M(8.9, 3.8, 'n'), d_t2: M(8, -5.3, 's'), d_t3: M(8, 1.2, 's'),
    photo: M(-15, -15, 0.8), photo2: M(16, 16, -2.4), bar: M(-15.4, 11, 'w'),
  },
  variants: { main: {}, flashback: { look: 'casino', env: { flashback: true } } },
});

// ---------------------------------------------------------------- lakebed
// Keep the middle clear: the cold open stages its call around (4..20, 8..16).
const lakebed = plan({
  view: view('lakebed'),
  props: [
    ...Array.from({ length: 22 }, (_, i) => ['fencepost', -15 + (i % 2) * 0.15, -40 + i * 5, 0, 0.2, 1.3, 0.2, { round: true, ghost: true, seed: i }]),
    ['pole', -27, 4, 0, 0.4, 10, 0.4, { round: true }], ['pole', -27, 44, 0, 0.4, 10, 0.4, { round: true }], ['pole', -27, -36, 0, 0.4, 10, 0.4, { round: true }],
    ['boulder', -40, 30, 0.5, 3, 1.6, 2.4], ['boulder', 70, -40, 1.2, 4, 2.2, 3], ['boulder', -42, -50, 2, 2.2, 1.1, 1.8],
    ['signpost', -13, 48, 'e', 0.3, 2.4, 0.3, { round: true }],
  ],
  marks: {
    car_stop: M(0, 34, 'n'), meet_car: M(-0.2, 7.0, PI + 0.4), walk_mid: M(0.5, 18, 'n'), trip: M(1.4, 12, 'n'),
    call_car: M(4, 12, 2.4), call_stu: M(7.5, 9.5, 1.2), call_alan: M(6.5, 14.5, 1.8), call_other: M(8.6, 12.2, -1.6),
    hostage: M(0.9, -6.6, 's'), toss_at: M(0, -4.2, 's'), chase: M(1.5, -7, 'n'),
    photo: M(-13, 20, 'e'), photo2: M(-36, 28, 'e'),
  },
  loops: [{ fx: 'heat_haze', pos: [0, 1.5, -80], k: 0.25 }],
  variants: { dawn: {}, day: {} },
});

// ---------------------------------------------------------------- crash intersection
// Main road north-south, cross road east-west. Strip mall on the north-east corner.
const crash = plan({
  look: 'vegas_night', amb: 'strip_night', ground: 'hard', bounds: [-50, -2, -60, 60, 20, 60], view: view('crash'),
  solids: [...fence(-26, -30, 30, 30)],
  props: [
    ['mall', 30, -24, 's', 30, 5.5, 10], ['mall', -30, -24, 's', 24, 5, 10, { seed: 2 }], ['mall', -30, 26, 'n', 24, 5, 10, { seed: 3 }],
    ['signal', 10, -10, 0, 0.4, 6, 0.4, { round: true }], ['signal', -10, 10, PI, 0.4, 6, 0.4, { round: true }], ['signal', 10, 10, -PI / 2, 0.4, 6, 0.4, { round: true }],
    ['pylon', 14, -13, -0.8, 1.2, 9, 0.6], ['hydrant', 12, 11.5, 0, 0.4, 0.8, 0.4, { round: true }],
    ['parked', 22, -15, 'n', 1.9, 1.5, 4.7, { car: 'sedan', seed: 3 }], ['parked', 28, -15, 'n', 1.9, 1.5, 4.7, { car: 'pickup', seed: 5 }],
    ['newsbox', -12, -12, 's', 1.2, 1.1, 0.6],
  ],
  marks: {
    start: M(0, 6, 'n'), car_in: M(3.5, 50, 'n'), car_hit: M(3.5, 2, 'n'), car: M(1.5, -1, 2.3),
    suv_in: M(55, 1, 'w'), suv_hit: M(7, 1.5, 'w'), suv: M(9, 4, -1.9), suv2: M(12, -3, -1.2), suv2_in: M(58, -4, 'w'), suv_out: M(-48, 6, 'w'),
    f1: M(2.7, 4.4, 1.35), f2: M(2.4, 5.6, 1.6), f3: M(2.8, 6.8, 1.9),
    chow: M(5.0, 5.6, 'w'), th1: M(5.5, 4.1, -1.25), th2: M(5.6, 7.2, -1.95),
    window: M(7.6, 5.4, 'w'), block: M(3.5, 9.5, 'e'), dive: M(3.5, 13, 's'),
    photo: M(13, -11.5, 's'),
  },
});

// ---------------------------------------------------------------- wedding garden
// Ceremony: aisle along x 0 from the house (south, z 22) to the arbor at z -6.
// Reception to the east around (30, 4).
// Seat i (0 nearest the aisle) of row j on side s.
// A cross aisle after the fifth row holds the two great drapes that frame the ceremony.
export const seatAt = (s, j, i) => [s * (2.0 + i * 0.7), 0, -1.5 + j * 1.6 + (j > 4 ? 1.8 : 0), PI];
export const DRAPE = { x: 4.4, z: 6.6, top: 5.6, tie: 1.35 };
export const PER_ROW = 6;
const rows = [];
for (let i = 0; i < 7; i++) for (const s of [-1, 1]) rows.push(['chairrow', s * 3.75, seatAt(s, i, 0)[2], 'n', 4.3, 0.9, 0.5, { row: i, side: s }]);
export const TABLES = [[22.3, 13.2], [37.5, -6.5], [37.8, 12.5], [30, 15], [40.5, 3.5], [26, 16], [34, 16], [41, -2.5]];
// The stone garden house west of the dance floor, where Stu is cornered. Its front faces east at x.
export const LOGGIA = { x: 19.5, z: -7, w: 11, d: 4, h: 4.2 };
const garden = plan({
  look: 'golden', amb: 'garden', ground: 'grass', bounds: [-20, -2, -22, 52, 20, 28], view: view('garden'),
  solids: [block(10, 28, 64, 9, 8, { tag: 'house' }), ...fence(-16, -18, 48, 23)],
  props: [
    ...rows,
    ['arborpost', -2.75, -7.6, 0, 0.5, 3.4, 0.5, { round: true }], ['arborpost', 2.75, -7.6, 0, 0.5, 3.4, 0.5, { round: true }],
    ['hedge', 0, -14, 0, 30, 3, 1.4], ['hedge', -14, 2, 'e', 32, 3, 1.4],
    ['flowers', -1.8, 11.6, 0, 0.6, 0.9, 0.6, { round: true }], ['flowers', 1.8, 11.6, 0, 0.6, 0.9, 0.6, { round: true }],
    ...[-1, 1].map(s => ['drape', s * DRAPE.x, DRAPE.z, 0, 1.0, 1.6, 0.6, { side: s }]),
    ['flowers', -6.2, -6.5, 0, 0.6, 1.8, 0.6, { round: true }], ['flowers', 6.2, -6.5, 0, 0.6, 1.8, 0.6, { round: true }],
    ['stage', 30, -9, 's', 9, 0.5, 4],
    ...TABLES.map(([x, z], i) => ['banquet', x, z, 0, 1.9, 0.78, 1.9, { round: true, seed: i }]),
    ['barcounter', 20.6, 4.5, 'e', 5, 1.1, 0.9, { style: 'wedding' }], ['caketable', 36.5, -11.5, 0, 1.4, 0.8, 1.4, { round: true }],
    ['gifts', 23.2, -12.2, 's', 2.4, 0.8, 0.9],
    ['loggia', LOGGIA.x - LOGGIA.d / 2, LOGGIA.z, 'e', LOGGIA.w, LOGGIA.h, LOGGIA.d],
    ...[[25, -2.2], [36, -2.6], [24.2, 10], [36.2, 11]].map(([x, z]) => ['tentpost', x, z, 0, 0.3, 5, 0.3, { round: true }]),
  ],
  marks: {
    start: M(0, 16, 'n'), groom: M(0.65, -5.2, 'w'), bride: M(-0.65, -5.2, 'e'), minister: M(0, -6.6, 's'),
    gm1: M(2.3, -5.5, -0.9), gm2: M(3.3, -5.1, -0.8), gm3: M(4.3, -4.7, -0.7), bm1: M(-2.3, -5.5, 0.9), bm2: M(-3.3, -5.1, 0.8), bm3: M(-4.3, -4.7, 0.7),
    aisle0: M(0, 14, 'n'), aisle1: M(0, 4, 'n'), aisle2: M(-0.4, -3.6, 'n'), prep: M(-8.8, 4.0, 1.0), prep2: M(-7.7, 4.7, -2.1), prep3: M(-9.6, 5.4, 1.2),
    linda: seatAt(-1, 0, 0), sid_seat: seatAt(-1, 0, 1),
    r_start: M(24.2, 6.4, 1.9), floor: M(30, 4, 'n'), fl1: M(27.4, 1.6, 0.8), fl2: M(32.4, 1.4, -0.8), fl3: M(29.5, 6, 2.6), fl4: M(32, 6.5, -2.4), fl5: M(26.6, 4.6, 1.2), fl6: M(33.6, 4.4, -1),
    singer: [30.5, 0.5, -8.0, 0],
    steph: M(36.6, 9.0, -1.5), son: M(36.2, 10.1, -1.9), fam: M(34.2, 9.3, 1.6),
    mel: M(23.9, -5.6, -1.75), mel_stu: M(22.4, -5.9, 1.4), mel_alan: M(22.9, -7.6, 0.9),
    bar: M(22.2, 4.5, 'w'), cake: M(36.5, -10, 'n'), gifts: M(23.2, -11, 'n'), couple: M(33, -3.4, -0.5), couple2: M(34, -3.0, -0.9),
    photo: M(-10.5, -8.5, 0.8), photo2: M(44, 16, -2.4),
  },
  variants: { vows: { loops: [{ fx: 'dust_motes', pos: [-2, 1.8, -3], radius: 5 }] }, party: { look: 'golden', amb: 'reception', env: { party: true }, loops: [{ fx: 'bubbles', pos: [27, 1.6, 0], scale: 1.2 }] } },
});

// ---------------------------------------------------------------- Sid's study
const study = plan({
  indoor: true, look: 'la_interior', amb: 'interior', ground: 'wood', bounds: [-8, -2, -7, 8, 6, 8], view: view('study'),
  rooms: [{ id: 'study', r: [-5, -4.5, 5, 4.5], h: 3.4, doors: [{ side: 's', at: 2.5, w: 1.3 }], style: 'study' }, { id: 'hall', r: [0.5, 4.7, 4.5, 7], h: 3.2, skip: 'n', style: 'hall' }],
  props: [
    ['bookcase', -4.75, 0, 'e', 7, 3.1, 0.45], ['bookcase', -1.5, -4.25, 's', 5, 3.1, 0.45],
    ['bigdesk', 1.5, -1.8, 's', 2.4, 0.8, 1.1], ['armchair', -2.6, 1.2, 1.2, 1.0, 1.0, 1.0, { style: 'leather' }], ['armchair', -2.4, -1.2, 1.9, 1.0, 1.0, 1.0, { style: 'leather' }],
    ['sidetable', -3.4, 0, 0, 0.6, 0.6, 0.6, { round: true }], ['globe', 4.2, -3.7, 0, 0.7, 1.2, 0.7, { round: true }], ['hearth', -2, 4.3, 'n', 2.6, 1.4, 0.4], ['sideboard', 4.7, 1, 'w', 2.4, 0.95, 0.5],
  ],
  things: { studydoor: door(2.5, 4.6, 's', 1.3, { style: 'dark' }) },
  loops: [{ fx: 'dust_motes', pos: [2.2, 1.4, -2.8], radius: 1.4 }, { fx: 'embers', pos: [-2, 0.25, 3.95], scale: 0.5 }],
  marks: { start: M(2.2, 6.4, 'n'), door: M(2.5, 5.4, 'n'), in: M(2.3, 3.2, 'n'), sid: M(1.5, -3.0, 's'), sid2: M(0.0, 0.3, 0.9), doug: M(1.4, 1.4, -2.25), desk: M(1.5, -0.6, 'n'), photo: M(-4, 3.8, 'e') },
});

// ---------------------------------------------------------------- patio at dusk
const patio = plan({
  look: 'wedding_night', amb: 'garden', ground: 'hard', bounds: [-16, -2, -16, 16, 12, 12], view: view('patio'),
  solids: [block(0, 15, 40, 8, 6, { tag: 'house' }), ...fence(-12, -10, 12, 8)],
  props: [
    ['patiosofa', 0, -2.3, 's', 2.5, 0.8, 0.9], ['patiosofa', -1.85, -0.6, 1.0, 1.25, 0.8, 0.9], ['patiosofa', 1.85, -0.6, -1.0, 1.25, 0.8, 0.9],
    ['firebowl', 0, -0.5, 0, 1.3, 0.4, 0.8],
    ['urn', -5.2, -4.6, 0, 1, 1.5, 1, { round: true }], ['urn', 5.2, -4.6, 0, 1, 1.5, 1, { round: true }],
  ],
  marks: {
    start: M(0, 5, 'n'), p1: M(-0.62, -2.15, 's'), p2: M(0.62, -2.15, 's'), p3: M(-1.74, -0.53, 1.0), p4: M(1.74, -0.53, -1.0),
    h1: M(-0.9, 2.6, 'n'), h2: M(0, 2.4, 'n'), h3: M(0.9, 2.6, 'n'), h4: M(1.8, 3.0, -2.6), huddle: M(0, 3.2, 's'),
    photo: M(9, -7, 'w'),
  },
});

export const places = { casino, lakebed, 'hom-crash': crash, 'hom-garden': garden, 'hom-study': study, 'hom-patio': patio };
