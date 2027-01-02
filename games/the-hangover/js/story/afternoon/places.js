// Sets of the afternoon act. North is -Z.
import { plan, block, wall, fence, M, door } from './plan.js';
import { VIEWS } from './views.js';
const view = VIEWS;

// ---------------------------------------------------------------- outskirts
// 1.6 km north: strip malls, an underpass at z -420..-520, then walled estates up to the Champ's gate.
const outskirts = {
  view: view('outskirts'),
  // the kerb where the tiger wakes
  solids: [block(10.5, -700, 5, 0.12, 200, { tag: 'kerb', noCam: true })],
  marks: {
    underpass: M(5.5, -420, 'n'), underpass_mid: M(5.5, -470, 'n'), underpass_end: M(5.5, -520, 'n'),
    pull: M(6, -700, 'n'), push_to: M(6, -740, 'n'), side1: M(10, -716, 'w'), side2: M(10.8, -719, 'w'), side3: M(10.4, -722, 'w'),
    estates: M(5.5, -1250, 'n'), gate: M(5.5, -1560, 'n'),
  },
  variants: { night: {}, day: {}, dusk: { look: 'vegas_dusk', amb: 'strip_day' } },
};

// ---------------------------------------------------------------- Jade's apartment
// Walkway along z 0..2.6, x -16..8. Living room x -5..4, z -7.2..-0.2. Nursery x 4.2..8.
const apartment = plan({
  look: 'home_day', amb: 'apartment', ground: 'wood', bounds: [-20, -2, -10, 14, 8, 8], view: view('apartment'),
  rooms: [
    { id: 'living', r: [-5, -7.2, 4, -0.2], h: 2.8, doors: [{ side: 's', at: 1.6, w: 1.2 }, { side: 'e', at: -4.6, w: 1.1 }], style: 'home' },
    { id: 'nursery', r: [4.2, -7.2, 8, -2.4], h: 2.8, skip: 'w', style: 'nursery' },
  ],
  solids: [block(-2, 2.75, 28, 3, 0.1, { tag: 'rail', ghost: true }), ...fence(-16, -0.2, 12, 2.8).filter((_, i) => i > 1), block(-11, -4, 11.6, 3, 8, { tag: 'wing' }), block(6.1, -1.1, 3.8, 3, 2.2, { tag: 'wing' }), block(11, -4, 5.6, 3, 8, { tag: 'wing' })],
  props: [
    ['counter', 1.2, -6.85, 's', 3.6, 0.92, 0.65], ['fridge', 3.5, -6.8, 's', 0.85, 1.85, 0.75],
    ['island', 1.0, -5.1, 's', 2.0, 0.92, 0.7],
    ['sofa', -4.45, -2.3, 'e', 2.8, 0.85, 0.95, { color: '#b9a888' }],
    ['ctable', -2.9, -2.3, 'e', 1.3, 0.42, 0.7],
    ['armchair', -1.0, -1.5, 'w', 0.95, 0.9, 0.9, { color: '#7d8f86' }],
    ['shelf', -4.75, -5.6, 'e', 1.8, 1.9, 0.4],
    ['sidetable', -4.6, -0.55, 'e', 0.5, 0.6, 0.5], ['plant', -1.2, -6.8, 0, 0.6, 1.5, 0.6, { round: true }],
    ['swing', 3.4, -1.0, 'w', 0.7, 1.0, 0.8],
    ['crib', 7.4, -5.6, 'w', 1.4, 1.0, 0.8], ['dresser', 6, -6.9, 's', 1.4, 0.9, 0.5],
    ['planter', -8.5, 0.3, 0, 0.5, 0.9, 0.5, { round: true }], ['solid', -4.6, -4.1, 0, 0.4, 1.6, 0.4, { round: true }], ['solid', -0.3, -0.38, 0, 0.9, 0.8, 0.35], ['planter', 5.5, 0.3, 0, 0.5, 0.9, 0.5, { round: true }],
  ],
  things: { frontdoor: door(1.6, -0.1, 's', 1.2, { style: 'flat', num: '825' }), nurserydoor: door(4.1, -4.6, 'w', 1.1, { style: 'white', open: 1 }) },
  marks: {
    start: M(-14, 1.3, 'e'), s2: M(-14.8, 0.8, 'e'), s3: M(-14.9, 1.9, 'e'),
    d823: M(-10.4, 0.6, 'n'), d824: M(-6.6, 0.6, 'n'), d826: M(9.6, 0.6, 'n'),
    door: M(1.6, 0.9, 'n'), jade_door: M(1.6, 0.15, 's'), jade_in: M(1.6, -1.2, 's'),
    w1: M(0.9, 1.5, 2.6), w2: M(-0.3, 1.9, 2.2), w3: M(2.9, 1.6, -2.3), w4: M(-0.9, 1.1, 'e'), w5: M(0.4, 1.6, 'e'),
    cops: M(-9, 1.3, 'e'),
    inside: M(1.4, -1.6, 'n'), seat1: M(-4.3, -3.15, 'e'), seat2: M(-4.3, -2.3, 'e'), seat3: M(-4.3, -1.45, 'e'),
    chair: M(-1.1, -1.5, 'w'), jade: M(-1.9, -3.9, -0.9), kitchen: M(1.0, -4.2, 'n'),
    nursery: M(3.4, -4.6, 'e'), nursery_in: M(5.6, -4.8, 'e'), crib: M(6.6, -5.6, 'e'),
    poster: M(3.3, -2.6, 'e'), fridge: M(3.3, -5.9, 'n'), shelf: M(-4.0, -5.6, 'w'), toys: M(0.6, -3.3, 0.8), swing: M(2.6, -1.0, 'e'),
    f1: M(-3.6, -3.6, 1.9), f2: M(-3.7, -1.2, 1.2), f3: M(-1.6, -3.0, 1.0),
    cop1: M(1.2, -1.5, -1.8), cop2: M(2.2, -2.5, -1.6),
    photo: M(10.8, 2.2, 'w'), photo2: M(-3.8, -4.3, 'e'),
  },
  loops: [{ fx: 'dust_motes', pos: [-2, 1.5, -2.5], scale: 0.7 }],
});

// ---------------------------------------------------------------- police station
// Holding hall x -10..10, z 0..7. Interview room x -10..-3, z -7..-0.2. Briefing room x -1..13, z -11..-0.2.
const desks = [];
for (const z of [-5.6, -3.9, -2.2]) for (const x of [2.2, 6, 9.8]) desks.push(['desk', x, z, 'n', 2.6, 0.76, 0.7]);
const station = plan({
  indoor: true, look: 'office', amb: 'station', ground: 'tile', bounds: [-13, -2, -14, 16, 6, 10], view: view('station'),
  rooms: [
    { id: 'interview', r: [-10, -7, -3, -0.2], h: 3, doors: [{ side: 's', at: -4.2, w: 1.3 }], style: 'station' },
    { id: 'briefing', r: [-1, -11, 13, -0.2], h: 3.3, doors: [{ side: 's', at: 0.2, w: 1.4 }], style: 'station' },
    { id: 'hall', r: [-12, 0, 13, 7], h: 3.2, skip: 'n', style: 'station' },
  ],
  solids: [wall(-12.2, -0.1, -10, -0.1, 3.2), wall(-3, -0.1, -1, -0.1, 3.2)],
  props: [
    ['bench', -6, 6.6, 'n', 4.2, 0.46, 0.55], ['bench', 6, 6.6, 'n', 3, 0.46, 0.55],
    ['counter', 9.5, 1.6, 's', 5, 1.1, 0.8, { style: 'station' }],
    ['cabinet', -11.6, 1.5, 'e', 2.4, 1.4, 0.6], ['cooler', -1.8, 6.6, 'n', 0.4, 1.4, 0.4],
    ['plant', 12.4, 6.4, 0, 0.6, 1.4, 0.6, { round: true }],
    ['table', -6.5, -3.6, 's', 2.4, 0.76, 0.95, { style: 'station' }],
    ['cabinet', -3.4, -6.2, 'w', 1.2, 1.4, 0.6],
    ...desks,
    ['lectern', 10.5, -8.6, 's', 0.7, 1.2, 0.55], ['shelf', 12.7, -8.5, 'w', 3, 2.1, 0.45, { style: 'binders' }],
    ['shelf', -0.7, -8.5, 'e', 3, 2.1, 0.45, { style: 'binders' }], ['cabinet', -0.6, -4.5, 'e', 1.6, 1.3, 0.6],
  ],
  things: { door3: door(-4.2, -0.1, 's', 1.3, { style: 'station', num: '3', open: 1 }), classdoor: door(0.2, -0.1, 's', 1.4, { style: 'station', open: 1 }) },
  marks: {
    start: M(-6, 5.6, 'n'), b1: M(-7, 6.5, 'n'), b2: M(-6, 6.5, 'n'), b3: M(-5, 6.5, 'n'),
    tour_in: M(11, 4, 'w'), tour: M(-4.3, 3.9, -0.6), rec1: M(-5.6, 3.4, -0.3), rec2: M(-3.2, 3.6, -0.8), rec3: M(-3.8, 2.6, -0.6), rec4: M(-2.6, 2.6, -0.8), rec5: M(-6.9, 2.9, 0.2),
    tour_out: M(-11.2, 3.5, 'w'), summon: M(-4.2, 1.0, -0.4), knot: M(-6, 5.0, 'n'),
    hall_e: M(11.5, 4.5, 'w'), hall_w: M(-10.5, 4, 'e'),
    i1: M(-7.3, -4.45, 's'), i2: M(-6.5, -4.45, 's'), i3: M(-5.7, -4.45, 's'),
    o1: M(-7.0, -2.75, 'n'), o2: M(-6.0, -2.75, 'n'), o_stand: M(-7.9, -2.6, 2.6), idoor: M(-4.2, -1.0, 'n'),
    cdoor: M(0.2, -1.2, 'n'), front: M(6, -9.3, 's'), front2: M(4.6, -9.3, 's'), front3: M(7.4, -9.3, 's'),
    frank: M(8.8, -8.4, -0.6), garden: M(6, -6.6, 'n'), garden2: M(3.2, -8.4, 0.8), close: M(7.2, -8.6, -2.0),
    wait1: M(1.0, -9.9, 0.9), wait2: M(2.1, -10.3, 0.7), wait3: M(11.4, -9.8, -0.6),
    photo: M(-11.2, 6.2, 'e'), photo2: M(12.2, -0.9, 'w'),
  },
  loops: [{ fx: 'dust_motes', pos: [-6.5, 1.6, -5], scale: 0.6 }],
});

// ---------------------------------------------------------------- Tracy by the pool
const pool = plan({
  look: 'la_day', amb: 'pool', ground: 'hard', bounds: [-14, -2, -16, 14, 10, 10], view: view('pool'),
  solids: [...fence(-12, -1, 12, 8)],
  props: [
    ['lounger', -1.2, 1.5, 'n', 0.8, 0.4, 2.0], ['lounger', 1.2, 1.5, 'n', 0.8, 0.4, 2.0], ['lounger', 5, 1.5, 'n', 0.8, 0.4, 2.0],
    ['sidetable', 0, 2.2, 0, 0.5, 0.5, 0.5, { round: true }],
  ],
  marks: { start: M(0, 5, 'n'), tracy: M(-1.2, 1.7, 'n'), friend: M(1.2, 1.7, 'n'), friend2: M(5, 1.7, 'n') },
});

// ---------------------------------------------------------------- impound lot
// Office hut on the west, x -14..-8. Gate lane runs north at x 4.
const parked = [];
const LOT = ['sedan', 'pickup', 'sedan', 'suv', 'hybrid', 'sedan', 'luxury', 'pickup', 'van', 'sedan'];
const lot = (x, z, f, i, o = {}) => parked.push(['parked', x, z, f, 1.9, 1.5, 4.7, { car: LOT[i % 10], seed: i, ...o }]);
const jit = i => ((i * 7919) % 13 - 6) / 60;
for (let i = 0; i < 13; i++) { if (i !== 5) lot(13 + jit(i) * 3, -22.5 + i * 2.85, -Math.PI / 2 + jit(i + 3), i, { wreck: i % 4 === 2 }); lot(23, -22.5 + i * 2.85, Math.PI / 2 + jit(i), i + 20, { cheap: i % 2 === 1 }); }
for (let i = 0; i < 6; i++) lot(18, -21 + i * 2.85, Math.PI / 2 + jit(i + 5), i + 60, { wreck: i % 3 === 1, cheap: i % 2 === 0 });
for (let i = 0; i < 6; i++) lot(-18 + i * 2.9, -22.5 + jit(i) * 2, jit(i + 2), i + 42);
for (let i = 0; i < 4; i++) lot(-18 + i * 2.8, -17 + jit(i) * 2, Math.PI + jit(i), i + 80, { wreck: i === 1 });
for (let i = 0; i < 5; i++) lot(-4.5 + i * 2.9, 13 + jit(i) * 2, Math.PI + jit(i + 4), i + 100, { wreck: i === 3 });
for (let i = 0; i < 2; i++) lot(-17.6, -6 + i * 5.6, jit(i) * 2, i + 120, { wreck: true });
lot(-6.5, -16.5, 0.5, 131, { car: 'pickup', wreck: true }); lot(-2.2, -16.8, -0.25, 133, { car: 'van' });
lot(8.6, -14, 0.12, 134, { car: 'suv' }); lot(8.8, 8.5, 2.9, 136, { wreck: true });
const impound = plan({
  look: 'vegas_day', amb: 'impound', ground: 'dirt', bounds: [-24, -2, -50, 28, 15, 20], view: view('impound'),
  solids: [...fence(-20, -26, 26, 16)],
  props: [
    ['hut', -11, 0, 'e', 7, 3.2, 5], ['bench', -8.1, 1.6, 'e', 2.2, 0.46, 0.55, { style: 'wood' }],
    ['vending', -8.0, -5.2, 'e', 1.0, 1.9, 0.8], ['bin', -8.1, -6.6, 'e', 0.6, 1.0, 0.6, { round: true }],
    ['tires', -14, 8, 0, 1.6, 1.2, 1.6, { round: true }], ['crates', -4, -12, 0.3, 2, 1.4, 1.4],
    ['towtruck', -12, -12, 'e', 2.4, 2.6, 6.5], ['towtruck', 17.8, 4.6, 'n', 2.4, 2.6, 6.5, { color: '#b83020', load: 7 }],
    ['stack', -17.5, 13.5, 'e', 2.1, 2.4, 4.6, { n: 4, seed: 1 }], ['stack', -12.5, 13.8, 'e', 2.1, 1.8, 4.6, { n: 3, seed: 2 }],
    ['stack', -9.5, 10.5, 0.3, 2.1, 1.2, 4.6, { n: 2, seed: 3 }],
    ['drums', -8.2, -8.4, 0, 1.4, 1.0, 1.4, { round: true }], ['drums', 9.6, -4, 1, 1.4, 1.0, 1.4, { round: true }], ['drums', -9.3, 5.0, 2, 1.4, 1.0, 1.4, { round: true }],
    ['tires', -11.5, 6.5, 1, 1.6, 1.2, 1.6, { round: true }], ['tires', -1.2, -23.5, 0.4, 1.6, 1.2, 1.6, { round: true }], ['tires', 9.4, 3.5, 2, 1.6, 1.2, 1.6, { round: true }],
    ['jersey', 9.6, -0.5, 'w', 3, 0.85, 0.6], ['jersey', -1.5, 9.2, 0.1, 3, 0.85, 0.6], ['jersey', -1.4, -11.5, 'e', 3, 0.85, 0.6],
    ['dumpster', -11, -4.8, 'n', 2.2, 1.5, 1.5], ['dumpster', -18.6, 5.5, 'e', 2.2, 1.5, 1.5],
    ['scrap', -7.6, -11, 0.6, 2.2, 1.0, 1.6], ['scrap', 9.3, -20, 1.2, 2.0, 1.0, 1.6], ['scrap', 16.5, -2.2, 0.2, 2.4, 1.2, 1.8],
    ['camper', 17.9, 12.6, 'n', 2.4, 3.0, 6.0],
    ...parked,
  ],
  marks: {
    start: M(-6.2, 1.5, 'w'), seat1: M(-8.0, 1.1, 'e'), seat2: M(-8.0, 2.1, 'e'), pace1: M(-5.4, -0.6, 's'), pace2: M(-5.4, 3.5, 'n'),
    vend: M(-7.0, -5.2, 'w'), window: M(-7.6, -1.6, 'w'), clerk: M(-7.8, -2.6, 'e'),
    car_in: M(4, -46, 's'), car: M(2, 1, 's'),
    c_front: M(2, 4.4, 'n'), c_l: M(3.6, 1.2, 'w'), c_r: M(0.4, 1.2, 'e'), c_rl: M(3.6, -0.4, 'w'), c_rr: M(0.4, -0.4, 'e'), c_back: M(2, -2.4, 's'),
    g1: M(-3.5, 2.5, 1.6), g2: M(-3.8, 1.0, 1.5), g3: M(-3.4, 4, 1.9),
    photo: M(-16.5, 9.8, 'e'), photo2: M(19, -1.5, 's'),
  },
  loops: [{ fx: 'flies', pos: [-8.1, 1.3, -6.6], scale: 0.7 }, { fx: 'heat_haze', pos: [4, 1, -60] }],
});

// ---------------------------------------------------------------- roadside pull-off
// Road runs north-south at x -10. The car stops at the origin facing north.
const roadside = plan({
  look: 'desert_day', amb: 'desert', ground: 'dirt', bounds: [-40, -2, -60, 40, 20, 60], view: view('roadside'),
  solids: [...fence(-22, -30, 26, 30)],
  props: [['pole', 16, -14, 0, 0.4, 10, 0.4, { round: true }], ['pole', 16, 22, 0, 0.4, 10, 0.4, { round: true }], ['boulder', 12, 8, 0.4, 1.6, 0.9, 1.3], ['boulder', 9, -16, 1, 2.2, 1.1, 1.6], ['signpost', -3.5, -18, 's', 0.3, 2.6, 0.3, { round: true }]],
  marks: {
    start: M(2, 4, 'n'), car: M(0, 0, 'n'), car_in: M(-8, 55, 'n'), trunk: M(0, 3.6, 'n'),
    t1: M(0, 3.7, 'n'), t2: M(1.5, 4.6, -2.5), t3: M(-1.5, 4.7, 2.5), burst: M(0, 3.0, 's'),
    flee: M(24, -26, 2.4), flee1: M(10, -8, 2.4), arena: M(5, 5, 'w'),
    lie1: M(2.2, 1.5, 'e'), lie2: M(4.5, 4.5, -2.2), lie3: M(-1.2, 6.5, 2.8),
    g1: M(2.9, 4.4, 1.4), g2: M(6.0, 4.3, -1.5), g3: M(4.4, 3.5, 0.1),
    photo: M(13.5, 9.5, 'w'),
  },
  loops: [{ fx: 'heat_haze', pos: [0, 1, -40] }, { fx: 'tumbleweed', pos: [10, 0, -10] }],
});

// ---------------------------------------------------------------- the Champ's mansion
// House front at z 0. Foyer x -4..4, z -8..-0.2. Den x 4.2..16, z -12..-0.2.
// Grounds to the south: drive and fountain around (0, 16), pool to the west, enclosure to the east.
const mansion = plan({
  look: 'mansion_night', amb: 'mansion', ground: 'hard', bounds: [-40, -2, -16, 40, 20, 50], view: view('mansion'),
  rooms: [
    { id: 'foyer', r: [-4, -8, 4, -0.2], h: 4.5, doors: [{ side: 's', at: 0, w: 2.2, h: 3 }, { side: 'e', at: -4.5, w: 2.4, h: 3 }], style: 'mansion' },
    { id: 'den', r: [4.2, -12, 16, -0.2], h: 4, skip: 'w', style: 'den' },
  ],
  solids: [wall(4.1, -12.2, 4.1, -8, 4), wall(4.1, -0.2, 4.1, 0, 4), block(-14, -7, 19.6, 8, 14, { tag: 'wing' }), block(22, -7, 11.6, 8, 14, { tag: 'wing' }), ...fence(-34, 0, 34, 44)],
  props: [
    ['roundtable', 0, -4.6, 0, 1.4, 0.85, 1.4, { round: true }],
    ['sofa', 10, -3.0, 'n', 3.6, 0.85, 1.05, { style: 'leather' }], ['ctable', 10, -5.0, 'n', 1.8, 0.45, 0.9, { style: 'dark' }],
    ['armchair', 7.0, -5.2, 'e', 1.05, 0.95, 1.0, { style: 'leather' }], ['armchair', 13.0, -5.2, 'w', 1.05, 0.95, 1.0, { style: 'leather' }],
    ['media', 10, -11.6, 's', 4.4, 0.7, 0.6], ['trophies', 15.6, -6, 'w', 5, 2.6, 0.6],
    ['barcounter', 6.2, -11.4, 's', 3, 1.1, 0.8], ['plant', 15.2, -1.0, 0, 0.8, 2, 0.8, { round: true }], ['solid', 7.6, -2.9, 0, 0.5, 0.6, 0.5, { round: true }], ['solid', 12.4, -2.9, 0, 0.5, 0.6, 0.5, { round: true }], ['plant', -3.3, -7.3, 0, 0.8, 2, 0.8, { round: true }],
    ['fountain', 0, 17, 0, 7, 0.7, 7, { round: true }],
    ['poolbasin', -22, 16, 0, 9, 0.5, 16, { ghost: true }],
    ['enclosure', 24, 18, 'w', 14, 3.2, 10],
    ['urn', -3.0, 1.0, 0, 0.9, 1.4, 0.9, { round: true }], ['urn', 3.0, 1.0, 0, 0.9, 1.4, 0.9, { round: true }],
    ['column', -4.4, 3.2, 0, 0.8, 7, 0.8, { round: true }], ['column', 4.4, 3.2, 0, 0.8, 7, 0.8, { round: true }],
    ['lounger', -15.5, 12, 'w', 0.8, 0.4, 2], ['lounger', -15.5, 14.5, 'w', 0.8, 0.4, 2], ['lounger', -15.5, 20, 'w', 0.8, 0.4, 2],
  ],
  things: { frontdoor: door(0, -0.1, 's', 2.2, { h: 3, style: 'grand', double: true, swing: -1 }) },
  marks: {
    start: M(0, 6, 'n'), car: M(-8, 10, 2.6), steps: M(0, 1.6, 'n'), st1: M(0, 1.7, 'n'), st2: M(-1.2, 2.4, 2.8), st3: M(1.2, 2.5, -2.8),
    leo_door: M(0, -1.0, 's'), foyer: M(0, -2.2, 'n'), den_door: M(5.4, -4.5, 'e'),
    d1: M(9.0, -3.1, 'n'), d2: M(10, -3.1, 'n'), d3: M(11, -3.1, 'n'), champ: M(12.9, -5.2, 'w'), champ_tv: M(12.8, -9.6, -0.5), leo: M(6.2, -8.5, 0.9),
    out: M(-1.5, -3, 0.4), trophies: M(14.4, -7.4, 'e'),
    // grounds for the footage
    cruiser: M(12, 12, 2.2), drive1: M(-8, 26, 2.6), drive2: M(-6, 14, 2.8), drive3: M(6, 24, -2.4),
    fount_s: M(0, 21.6, 'n'), fount_in: M(0, 19.2, 's'), fount_e: M(4.8, 18, 'w'), fount_w: M(-4.6, 19, 'e'),
    pen: M(17.6, 18, 'e'), pen_in: M(22, 18, 'w'), lawn: M(11, 26, 'n'), lawn2: M(13, 27.5, -2),
    poolside: M(-16, 17, 'w'),
    photo: M(-12, 4, 'e'), photo2: M(17, 27, 'n'),
  },
  loops: [{ fx: 'fountain', pos: [0, 3.7, 17], scale: 1.2 }],
});

export const places = { outskirts, 'aft-apartment': apartment, 'aft-station': station, 'aft-pool': pool, 'aft-impound': impound, 'aft-roadside': roadside, 'aft-mansion': mansion };
