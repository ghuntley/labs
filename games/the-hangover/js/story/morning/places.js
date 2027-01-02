// Collision and staging for the morning act. North is -Z.
import { room, block, post, wall, fence, mark as M } from '../../core/layout.js';

const view = name => () => import(`./view/${name}.js`);
const PI = Math.PI;
const prop = (model, x, z, heading = 0, o = {}) => ({ model, pos: [x, o.y || 0, z], heading, ...o });

// Wreckage that stays in the villa for every act that visits after the party.
const wreck = {
  marks: {
    chair: M(3.9, -3.0, 2.4), statue: M(-6.0, -0.9, 'w'), pins: M(1.9, -3.3, 'e'),
    cards: M(-1.5, 1.2, 'e'), swing: M(5.0, -1.4, 0.6), glasses: M(-0.6, 3.3, 'e'),
    couch: M(-3.0, 0.4, 'e'), philfloor: M(4.9, -1.3, 0.3), tiger: M(9.6, -3.4, -1.9),
    baby: M(-5.8, 4.5, 'n'), hide_photo: M(12.2, 5.3, 'n'), hide_photo2: M(-12.3, 4.3, 'n'),
  },
  things: {
    burntchair: prop('chair_burnt', 4.6, -3.9, -0.7, { solid: true }),
    emperor: prop('statue', -6.45, -1.0, PI / 2 + 0.3, { size: [0.8, 2.2, 0.8], solid: true, data: { scale: 0.72 } }),
    pins: prop('bottle_pins', 2.9, -3.6, 0.4),
    cardhouse: prop('cards_house', 0.35, 0.2, 0.3, { y: 0.45 }),
  },
};

const villa = {
  view: view('villa'),
  solids: [
    block(-3.3, 4.72, 1.8, 0.85, 0.5, { tag: 'console' }),
    block(-3.2, -1.55, 0.6, 0.6, 0.6, { tag: 'sidetable' }), block(3.2, 2.55, 0.6, 0.6, 0.6, { tag: 'sidetable' }),
    block(-12.7, -0.1, 0.5, 0.6, 0.6, { tag: 'nightstand' }), block(-12.7, 3.1, 0.5, 0.6, 0.6, { tag: 'nightstand' }),
    block(12.7, 1.8, 0.5, 0.6, 0.6, { tag: 'nightstand' }), block(12.7, 5.0, 0.5, 0.6, 0.6, { tag: 'nightstand' }),
    block(-7.5, 3.8, 0.5, 0.85, 1.8, { tag: 'dresser' }), block(9.6, 5.72, 1.8, 0.85, 0.5, { tag: 'dresser' }),
    block(-8.2, -1.1, 0.8, 0.9, 0.8, { tag: 'chair' }),
    block(7.9, -4.3, 1.3, 2.4, 1.3, { tag: 'shower' }),
  ],
  marks: {
    console: M(-3.3, 3.9, 's'), tv: M(3.0, 3.9, 's'), almonds: M(1.3, 0.9, 'w'),
    sofa_w3: M(-3.0, -0.5, 'e'), sofa_e3: M(3.0, 1.5, 'w'),
    hall_w: M(-5.2, 1.6, 'e'), hall_e: M(5.2, 2.4, 'w'),
    doug_far: M(-9.5, 4.0, 'n'), bed2_far: M(9.4, 4.6, 'n'), dresser: M(-8.3, 3.8, 'e'),
    tub: M(9.9, -3.8, 'e'), bath_in: M(7.8, -2.5, 'e'),
    window3: M(-2.5, -4.2, 'n'), window4: M(5.2, -4.3, 'n'),
    g1: M(-1.0, -2.0, 1.9), g2: M(1.0, -2.0, -1.9), g3: M(0, -3.2, 's'), g4: M(0.2, -1.0, 'n'),
  },
  things: {
    frontdoor: prop('mor-door', 0, 10.0, PI, { size: [1.8, 2.6, 0.1], data: { double: true, style: 'villa', swing: 1 } }),
    closetdoor: prop('mor-door', -5.8, 4.0, PI, { size: [1.8, 2.3, 0.06], data: { double: true, style: 'closet', swing: -1 } }),
  },
  loops: [{ fx: 'dust_motes', pos: [0, 1.6, -3] }],
  variants: {
    clean: {}, evening: {},
    wrecked: { ...wreck, loops: [{ fx: 'dust_motes', pos: [0, 1.6, -3] }, { fx: 'smoke', pos: [4.6, 0.9, -3.9], scale: 0.4 }] },
    night: { ...wreck, loops: [] },
  },
};

const corridor = {
  view: view('corridor'),
  marks: { far: M(0, -18, 's'), near: M(0, 10, 'n'), d: M(-0.6, -10.5, 'e'), alcove: M(-0.9, 0, 'e'), lift2: M(0.6, 18, 'n') },
  things: {
    villadoor: prop('mor-door', 1.36, -8, -PI / 2, { size: [1.8, 2.5, 0.1], data: { double: true, style: 'villa', number: '2806', swing: -1 } }),
    liftdoors: prop('mor-liftdoors', 0, 19.98, PI, { size: [1.4, 2.3, 0.1] }),
  },
};

const elevator = {
  view: view('elevator'),
  marks: { e: M(-0.75, -0.4, 2.6), panel: M(0.9, -0.7, 'n'), back: M(0, 0.8, 'n') },
};

const forecourt = {
  view: view('forecourt'),
  solids: [
    block(8, -6.6, 2.2, 0.5, 0.6, { tag: 'bench' }), block(-9, -6.6, 2.2, 0.5, 0.6, { tag: 'bench' }),
    post(-20, 22, 6, 0.7, { tag: 'basin' }),
    block(0, 34, 30, 0.8, 2, { tag: 'hedge' }),
  ],
  marks: {
    seat: M(8, -6.5, 's'), curb2: M(5, -1.6, 's'), valet_front: M(-4, -1.9, 'n'),
    car2: M(-9, 3, 'e'), car3: M(10, 3, 'e'), car_side: M(0.3, 1.4, 's'), car_back: M(-3.4, 3, 'e'),
    garden: M(2, 12, 0.8), statue_near: M(10.6, 19.5, 0.95), foreman: M(11.5, 17.5, -2.4), worker: M(17.5, 18.5, -0.6),
    crane: M(24, 16, -1.9), photo: M(-14, -8.5, 's'), photo2: M(-12.5, 24, 'e'), talk: M(-6, -5.5, 2.2),
  },
  loops: [{ fx: 'fountain', pos: [-20, 0.8, 22], scale: 2 }],
  variants: {
    mattress: { things: { crane: prop('mor-crane', 23, 15, -0.91, { size: [2.6, 3.5, 8], solid: true, data: { reach: [0, 8.6, 8.2] } }), cone1: prop('cone', 9.5, 16.5), cone2: prop('cone', 13, 15.5), cone3: prop('cone', 8.5, 21) } },
  },
};

const strip = { view: view('strip'), marks: { jam: M(6.1, -40, 'n'), walk: M(16, -20, 'w') } };

// ---------------------------------------------------------------- pool café
// Terrace x -10..10, z -2..10. Pool to the north.
const pool = {
  look: 'vegas_day', amb: 'pool', ground: 'hard', bounds: [-16, -2, -8, 16, 12, 14], view: view('pool'),
  solids: [
    ...fence(-13, -3, 13, 12),
    block(0, -3.4, 26, 0.9, 0.3, { tag: 'rail' }),
    post(0, 2, 0.65, 0.76, { tag: 'table' }),
    post(-6.5, 1, 0.6, 0.76, { tag: 'table2' }), post(6.5, 0.5, 0.6, 0.76, { tag: 'table2' }),
    post(-7, 7, 0.6, 0.76, { tag: 'table2' }), post(7, 6.5, 0.6, 0.76, { tag: 'table2' }),
    ...[[-3.6, -1.2], [4.2, -1.3], [10.5, 2.5], [-9.6, -1.0]].map(([x, z]) => post(x, z, 0.6, 0.76, { tag: 'table2' })),
    block(-11.5, 4, 1.2, 1.1, 5, { tag: 'buffet' }),
    post(11.8, -1.5, 0.6, 1.2, { tag: 'planter' }), post(-11.8, -1.5, 0.6, 1.2, { tag: 'planter' }),
    post(-3.5, 9.5, 0.5, 6, { tag: 'column' }), post(3.5, 9.5, 0.5, 6, { tag: 'column' }),
  ],
  marks: {
    start: M(0, 10.5, 'n'), door: M(0, 11.3, 'n'),
    // seats around the hero table
    s_w: M(-1.05, 2, 'e'), s_e: M(1.05, 2, 'w'), s_n: M(0, 0.95, 's'), s_s: M(0, 3.05, 'n'),
    approach: M(0.9, 4.2, 'n'), waiter: M(-3, 5, 'e'), buffet: M(-10.2, 4, 'w'), rail: M(1.8, -2.6, 'n'),
    o1: M(-7.5, 1, 'e'), o2: M(7.5, 0.5, 'w'), o3: M(-7, 8, 'n'), o4: M(8, 6.5, 'w'), o5: M(-5.5, 1, 'w'), o6: M(5.5, 0.5, 'e'),
    photo: M(11.5, 9.5, 'w'), photo2: M(-10, -2.2, 'e'),
  },
};

// ---------------------------------------------------------------- hospital
// Exam room x -3..3, z -3..3, door south at x 1.5. Corridor runs east-west z 3.2..6.2, x -6..34.
const hospital = {
  indoor: true, look: 'clinical', amb: 'hospital', ground: 'tile', bounds: [-8, -2, -5, 38, 5, 9], view: view('hospital'),
  solids: [
    ...room(-3, -3, 3, 3, 3, { doors: [{ side: 's', at: 1.5, w: 1.4 }] }),
    ...room(-6, 3.2, 36, 6.4, 3, { skip: 'n' }),
    wall(-6.2, 3.1, -3, 3.1), wall(3, 3.1, 36.2, 3.1),
    block(-1.6, -1.6, 1.0, 0.7, 2.1, { tag: 'bed' }),
    block(1.2, -2.75, 1.2, 0.9, 0.5, { tag: 'sink' }),
    block(2.7, -1.2, 0.5, 1.0, 1.4, { tag: 'cabinet' }),
    block(-2.7, 1.4, 0.5, 1.8, 1.0, { tag: 'shelf' }),
    block(8, 3.65, 2.0, 0.9, 0.8, { tag: 'gurney' }),
    block(15, 5.95, 2.4, 1.1, 0.8, { tag: 'station' }),
    block(22, 3.6, 1.4, 1.1, 0.7, { tag: 'cart' }),
    block(28, 6.0, 2.0, 0.9, 0.8, { tag: 'gurney' }),
    ...[[20.2, 3.45], [12.6, 6.15], [33, 3.45]].map(([x, z]) => block(x, z, 1.2, 1.9, 0.45, { tag: 'rack' })), block(25.5, 3.6, 0.9, 0.9, 0.7, { tag: 'wheelchair' }),
  ],
  marks: {
    start: M(1.5, 2.2, 'n'), bed: M(-1.05, -1.4, 'e'), doc: M(0.1, -1.3, 'w'), doc2: M(0.4, -0.4, 0.6),
    a: M(1.2, 0.6, -2.6), b: M(0.2, 1.2, 'n'), c: M(1.9, 1.5, -2.8), door: M(1.5, 2.5, 's'),
    hall: M(1.5, 4.7, 'e'), h1: M(11, 4.6, 'e'), h2: M(19, 4.8, 'e'), h3: M(26, 4.6, 'e'), end: M(34.5, 4.8, 'e'),
    nurse: M(15, 5.1, 'n'), photo: M(-5.2, 5.6, 'e'), photo2: M(24, 5.9, 'n'),
  },
};

// ---------------------------------------------------------------- chapel interior
// Nave x -5..5, z -8..8. Altar north, entrance south, office door east.
const chapel = {
  indoor: true, look: 'chapel_day', amb: 'chapel', ground: 'carpet', bounds: [-7, -2, -10, 11, 8, 10], view: view('chapel'),
  solids: [
    ...room(-5, -8, 5, 8, 4.5, { doors: [{ side: 'e', at: -4.5, w: 1.2 }] }),
    ...room(5.2, -7, 9.5, -2, 3, { skip: 'w' }),
    ...[-1.5, 0, 1.5, 3, 4.5].flatMap(z => [block(-2.9, z, 3.2, 0.9, 0.5, { tag: 'pew' }), block(2.9, z, 3.2, 0.9, 0.5, { tag: 'pew' })]),
    block(0, -6.6, 1.6, 1.0, 0.7, { tag: 'altar' }),
    block(-4.2, -5.5, 1.2, 0.8, 2.4, { tag: 'merch' }),
    block(8.9, -4.5, 0.9, 0.8, 2.2, { tag: 'desk' }),
    block(7, -6.7, 1.6, 1.4, 0.5, { tag: 'files' }),
    block(-3.8, 7.4, 1.6, 0.9, 0.6, { tag: 'guestbook' }),
  ],
  marks: {
    start: M(0, 7, 'n'), door: M(0, 7.5, 'n'), aisle: M(0, 2, 'n'), front: M(0, -3.4, 'n'),
    eddie: M(0, -5.2, 's'), a: M(-1.1, -3.3, 2.8), b: M(1.1, -3.3, -2.8), c: M(0.1, -2.6, 'n'),
    merch: M(-3.0, -5.3, 'w'), office_door: M(4.4, -4.5, 'e'), office: M(6.6, -4.5, 'e'),
    desk: M(7.9, -4.5, 'e'), files: M(7, -5.9, 'n'), assist: M(3.6, -6.2, -0.8), crib: M(8.6, -2.8, 'w'),
    guestbook: M(-3.8, 6.6, 's'), photo: M(4.4, 7.2, 'w'), pew: M(-2.2, 0.05, 'n'),
  },
  things: { officedoor: prop('mor-door', 5.1, -4.5, -PI / 2, { size: [1.2, 2.2, 0.06], open: 1, data: { style: 'chapel' } }) },
};

// ---------------------------------------------------------------- chapel car park
// Chapel building north (front at z -8). Lot z -6..22. Road along z 30. Back lane on the east at x 16.
const lot = {
  look: 'vegas_day', amb: 'strip_day', ground: 'hard', bounds: [-40, -2, -40, 45, 20, 45], view: view('lot'),
  solids: [
    block(0, -17, 12, 6, 18, { tag: 'chapel' }),
    post(-9, -1, 2.2, 0.7, { tag: 'fountain' }),
    block(9.5, -9, 3, 3, 3, { tag: 'gazebo' }),
    block(-20, 2, 0.3, 1.2, 14, { tag: 'pen' }),
    block(-4.5, -7.2, 3, 0.8, 0.8, { tag: 'planter' }), block(4.5, -7.2, 3, 0.8, 0.8, { tag: 'planter' }),
    ...fence(-30, -34, 40, 40),
  ],
  marks: {
    start: M(1.5, -4.5, 'n'), door: M(0, -7.2, 'n'), steps: M(0, -6, 's'),
    car: M(4, 4, 'w'), car_in: M(36, 30, 'w'), car_trunk: M(7.4, 4, 'w'), car_side: M(4, 2.3, 's'), car_side2: M(4.5, 5.7, 'n'),
    a: M(7.6, 2.8, 0.4), b: M(8.6, 4.6, -2.2), c: M(6.8, 5.6, 2.6),
    suv: M(-8, 9, 1.9), suv_in: M(-36, 30, 'e'), thug_a: M(0.6, 4.2, 'e'), thug_b: M(3.6, 6.0, 'n'), thug_from: M(-6, 8, 1.2),
    fountain: M(-6.2, -0.6, 'w'), splash: M(-8.2, -0.8, 'e'),
    out1: M(14, 10, 'e'), out2: M(20, -6, 'n'), back: M(12, -29, 'w'), backdoor: M(7, -24, 'e'), pickup: M(9.5, -26, 2.4),
    pen: M(-18.8, 2, 'w'), photo: M(-14, -6, 'e'), photo2: M(13, -12, 'w'),
  },
  loops: [{ fx: 'fountain', pos: [-9.7, 2.5, -1.2], scale: 0.6 }],
};

export const places = { villa, corridor, elevator, forecourt, strip, 'mor-pool': pool, 'mor-hospital': hospital, 'mor-chapel': chapel, 'mor-lot': lot };
