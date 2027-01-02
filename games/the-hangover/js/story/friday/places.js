// Collision and staging for the friday act. North is -Z.
import { room, block, post, wall, fence, mark as M } from '../../core/layout.js';

const view = name => () => import(`./view/${name}.js`);
const PI = Math.PI;
const prop = (model, x, z, heading = 0, o = {}) => ({ model, pos: [x, o.y || 0, z], heading, ...o });

const roof = {
  view: view('roof'),
  solids: [
    post(-10.5, -5.5, 1.6, 1.0, { tag: 'skylight' }),
    block(11.5, -7.5, 1.5, 1.2, 1.5, { tag: 'vent' }),
    block(8.5, 0.5, 0.5, 1.05, 1.4, { tag: 'ledge' }),
    block(-12.5, 10.5, 2, 1.5, 2, { tag: 'vent' }),
  ],
  marks: {
    prep: M(7.8, 0.5, 'e'), prep_view: M(5.6, 1.2, 'e'),
    w1: M(-1.1, -5.6, 2.0), w2: M(1.1, -5.6, -2.0), w3: M(-0.9, -7.2, 1.1), w4: M(0.9, -7.2, -1.1),
    v1: M(-1.8, -8.8, 'n'), v2: M(-0.6, -9.0, 'n'), v3: M(0.7, -8.9, 'n'), v4: M(1.9, -8.7, 'n'),
    trip: M(5, 3, -2.4), shade: M(-5.4, 5.2, 'e'), shade2: M(11.9, 0.5, 'e'), south: M(2, 10.5, 's'), west: M(-12.5, 0, 'w'), east: M(12.5, -4, 'e'),
  },
  things: { roofdoor: prop('mor-door', 8, 6.93, PI, { size: [1.2, 2.2, 0.08], data: { style: 'steel', swing: -1 } }) },
};

const lobby = {
  view: view('lobby'),
  solids: [
    block(-12.6, 2, 1.0, 0.85, 3.2, { tag: 'sofa' }), block(-10.8, 2, 1.0, 0.45, 1.6, { tag: 'ctable' }),
    block(-11, -9.5, 3, 1.1, 1, { tag: 'concierge' }),
    post(-12.5, 12.5, 0.8, 1.4, { tag: 'planter' }), post(12.5, 12.5, 0.8, 1.4, { tag: 'planter' }),
    block(10.5, 9, 0.8, 1.8, 4, { tag: 'slots' }), post(12.6, 1.3, 0.4, 2.2, { tag: 'directory' }),
    block(-10.5, 10.5, 3, 0.85, 1.0, { tag: 'sofa2' }), block(-10.5, 9, 1.6, 0.45, 0.9, { tag: 'ctable2' }),
    ...[-0.4, 4.4].map(z => block(-10.8, z, 0.9, 0.9, 0.9, { tag: 'armchair' })),
    block(9.5, -9.6, 2.4, 1.1, 0.8, { tag: 'bell' }), block(11.2, -8.2, 1.2, 1.9, 0.7, { tag: 'cart' }), block(-7.6, -8.4, 1.2, 1.9, 0.7, { tag: 'cart' }),
    block(5.2, 11.6, 1.2, 1.9, 0.7, { tag: 'cart' }), block(-5.4, 11.8, 2.4, 0.6, 0.8, { tag: 'planter' }),
    ...[[-7, 0.2], [7, -4.2], [-7, 8.2], [7, 8.2]].map(([x, z]) => post(x, z, 0.55, 1.2, { tag: 'planter' })),
  ],
  marks: {
    clerk2: M(3.5, -9.3, 's'), desk2: M(3.5, -6.6, 'n'), clerk3: M(-3.5, -9.3, 's'),
    sofa: M(-12.4, 2, 'e'), concierge: M(-11, -8.3, 'n'), concierge_in: M(-11, -10.6, 's'),
    gym: M(-13, -4.5, 'w'), casino: M(13, 4, 'e'), slots: M(11.6, 9, 'w'), slots2: M(9.4, 8.2, 'e'),
    lifts2: M(12.5, -1, 'w'), fountain_s: M(0, 6, 'n'), west: M(-4.5, 3, 'n'), east: M(4.5, 3, 'n'),
    photo: M(-12.8, 7, 'e'), photo2: M(7.4, -11.2, 's'),
  },
  loops: [{ fx: 'fountain', pos: [0, 1.2, 3], scale: 0.8, style: 'ring', radius: 1.8, water: 0.56 }],
};

const driveway = {
  view: view('driveway'),
  solids: [block(-6, -9.4, 6, 0.9, 1, { tag: 'bed' }), block(6, -9.4, 6, 0.9, 1, { tag: 'bed' }), post(-1.5, -9, 0.2, 3.5, { tag: 'portico' }), post(1.5, -9, 0.2, 3.5, { tag: 'portico' }),
    ...[-1, 1].flatMap(s => [-6, 0, 6].map(z => post(s * 9.8, z + (s > 0 ? 1 : 0) + (z === 0 && s < 0 ? 1.5 : 0), 0.5, 1.2, { tag: 'urn' }))),
    post(-13, -5, 1.6, 0.8, { tag: 'fountain' }), block(12, -9.6, 2.0, 1.5, 4.6, { tag: 'parked' }), block(-10.2, 14, 2, 0.9, 0.6, { tag: 'bench' })],
  marks: {
    hybrid: M(-4, 4, 's'), car_door: M(3.5, 2, 'w'), trunk: M(2, -1.2, 's'), e: M(-1.5, -3, 0.8), f: M(0.5, -3.5, 's'),
    lawn: M(-8, 4, 'e'), gate: M(2, 24, 'n'), street: M(2, 32, 'e'),
  },
};

const highway = { view: view('highway') };

// ---------------------------------------------------------------- garden being dressed
// House to the south (z 16). Aisle runs north to the arbor at z -12.
const garden = {
  look: 'la_day', amb: 'garden', ground: 'grass', bounds: [-24, -2, -22, 24, 15, 20], view: view('garden'),
  solids: [
    block(0, 19, 34, 8, 6, { tag: 'house' }), ...fence(-20, -18, 20, 16),
    block(-5, -2, 6.5, 0.9, 10, { tag: 'chairs' }), block(5, -2, 6.5, 0.9, 10, { tag: 'chairs' }),
    post(-1.8, -12, 0.3, 3, { tag: 'arbor' }), post(1.8, -12, 0.3, 3, { tag: 'arbor' }),
    block(-14, 6, 1.2, 0.9, 4, { tag: 'flowers' }),
    post(13, -6, 0.9, 0.8, { tag: 'round' }), post(14, 1, 0.9, 0.8, { tag: 'round' }), post(13, 8, 0.9, 0.8, { tag: 'round' }),
    block(-14, -8, 1, 1.1, 4, { tag: 'bar' }), block(-16.3, 11.6, 5.2, 2.3, 2, { tag: 'van' }),
    post(16, -11, 0.9, 0.8, { tag: 'round' }), post(16.2, -2.5, 0.9, 0.8, { tag: 'round' }), post(16.2, 4.6, 0.9, 0.8, { tag: 'round' }),
    block(-15.5, -1.5, 1.0, 0.9, 3.5, { tag: 'gifts' }), block(8, 14.6, 3.5, 0.9, 0.9, { tag: 'welcome' }),
    post(-6.5, 13.2, 0.7, 0.8, { tag: 'cafe' }), post(11.5, 12.5, 0.7, 0.8, { tag: 'cafe' }),
    block(12.6, -11.5, 1.6, 0.8, 0.8, { tag: 'cake' }), block(-16.4, -8, 0.4, 1.9, 3, { tag: 'backbar' }),
    ...[-1, 1].flatMap(s => [5.5, 10].map(x => block(s * x, 10, 2.4, 0.5, 0.6, { tag: 'planter' }))),
    post(-11.5, -13.5, 0.5, 4, { tag: 'tree' }), post(10.5, -13.5, 0.5, 4, { tag: 'tree' }),
    block(0, -17, 40, 2.6, 1.2, { tag: 'hedge' }), block(-19.5, 0, 1.2, 2.6, 34, { tag: 'hedge' }), block(19.5, 0, 1.2, 2.6, 34, { tag: 'hedge' }),
  ],
  marks: {
    start: M(0, 13.5, 'n'), patio: M(-4, 12, 2.6), aisle: M(0, 5, 'n'), mid: M(0, -3, 'n'), arbor: M(0, -10, 'n'),
    florist: M(-12.6, 6, 'w'), florist_at: M(-11.4, 7.2, -2), caterer: M(11.4, 1, 'e'), caterer_at: M(10.2, 1.8, 2),
    crew1: M(-9.2, -4, 'e'), crew2: M(9.2, 0, 'w'), crew3: M(2.6, -11, -0.6), crew4: M(-12.8, -8, 'w'),
    linda: M(3, 9, -2.4), linda_meet: M(1.6, 7.6, 0.8), call: M(-3, -10.5, 0.5), van: M(-16, 12, 'e'),
  },
};

// ---------------------------------------------------------------- Sid's study / fitting room
const study = {
  indoor: true, look: 'la_interior', amb: 'interior', ground: 'wood', bounds: [-7, -2, -6, 7, 5, 7], view: view('study'),
  solids: [
    ...room(-5, -4, 5, 4, 3.4),
    block(-4.75, -0.5, 0.5, 3, 6, { tag: 'shelves' }),
    block(2.8, -3.0, 2.2, 0.8, 1.0, { tag: 'desk' }),
    block(-1.5, 3.4, 2.6, 0.85, 0.9, { tag: 'sofa' }),
    block(4.5, 1.0, 0.6, 1.8, 2.0, { tag: 'rack' }),
    post(-3.4, -3.0, 0.35, 0.7, { tag: 'lamp' }),
    block(-2.6, 1.2, 0.9, 0.9, 0.9, { tag: 'armchair' }),
    block(-4.2, 3.3, 1.0, 0.95, 0.9, { tag: 'barcart' }), post(-3.7, -0.6, 0.3, 1.6, { tag: 'form' }),
  ],
  marks: {
    start: M(1.2, 1.2, -2.4), alan: M(-0.6, -0.8, 0.5), tailor: M(-1.3, -0.2, 2.0), doug: M(0.9, 0.2, -2.2),
    door: M(2.6, 3.5, 'n'), door2: M(3.4, 3.2, -2.6), sid: M(2.2, 1.6, -2.4), tracy: M(1.4, 1.3, -2.6),
    mirror: M(-0.8, -3.2, 'n'), rack: M(3.6, 1.0, 'e'), desk: M(2.8, -1.9, 'n'), away: M(-2.8, -1.6, 1.2),
    bag: M(3.8, -0.8, 'e'),
  },
};

// ---------------------------------------------------------------- school
// Classroom x -5..5, z -14..-6 with door south at x 3. Breezeway and lawn to the curb at z 14.
// Extra desks squeezed into the classroom around the students' paths.
export const DESKS = [[-2.4, -13], [1.6, -13], [3.6, -13], [-1.0, -9.3], [2.9, -9.5], [3.6, -11.4], [-2.9, -9.2]];
const school = {
  look: 'la_day', amb: 'school', ground: 'hard', bounds: [-22, -2, -16, 22, 12, 26], view: view('school'),
  solids: [
    ...room(-5, -14, 5, -6, 3.2, { doors: [{ side: 's', at: 3.5, w: 1.6 }] }),
    block(-13, -10, 15.6, 4, 8.4, { tag: 'wing' }), block(13, -10, 15.6, 4, 8.4, { tag: 'wing' }),
    block(-1.5, -7.4, 1.8, 0.78, 0.8, { tag: 'tdesk' }),
    ...[-13, -11.4].flatMap(z => [-3.4, -1.4, 0.6, 2.6].map(x => block(x, z, 0.7, 0.75, 0.5, { tag: 'sdesk' }))),
    ...DESKS.map(([x, z]) => block(x, z, 0.7, 0.75, 0.5, { tag: 'sdesk' })),
    ...[-15, -9, -3, 9, 15].map(x => post(x, -2.5, 0.2, 3.2, { tag: 'pillar' })),
    block(-8, 5, 6, 0.9, 1.2, { tag: 'hedge' }), block(9, 4, 5, 0.9, 1.2, { tag: 'hedge' }),
    block(-2, 9, 2, 0.5, 0.6, { tag: 'bench' }), block(8, 10.5, 2, 0.5, 0.6, { tag: 'bench' }), block(-8, 1.2, 2, 0.5, 0.6, { tag: 'bench' }),
    block(-8.6, -5.5, 5, 1.9, 0.45, { tag: 'lockers' }), block(13.5, -5.5, 5, 1.9, 0.45, { tag: 'lockers' }), post(10, 0.8, 1.0, 0.8, { tag: 'picnic' }), post(-15, 2.5, 1.0, 0.8, { tag: 'picnic' }),
    post(12, 10, 0.15, 9, { tag: 'flag' }), post(-8, 10.8, 1.1, 2.7, { tag: 'sign' }),
    ...[[-12, -0.2], [13, 0.5], [16, 9], [-12, 10]].map(([x, z]) => post(x, z, 0.3, 4, { tag: 'tree' })),
    ...fence(-20, -5.8, 20, 22).slice(1),
  ],
  marks: {
    start: M(-1.5, -6.6, 'n'), tdesk: M(0, -7.2, 'w'), door_in: M(3.5, -6.8, 's'), door_out: M(3.5, -4.8, 's'),
    k1: M(-2.4, -10.3, 's'), k2: M(-0.4, -12.2, 's'), k3: M(1.6, -10.3, 's'), k4: M(3.9, -12.2, -0.5), max: M(-4.2, -9.0, 1.2),
    walk1: M(3, -1, 's'), walk2: M(1.5, 5, 's'), walk3: M(2, 11, 's'),
    q1: M(-4, -3.8, 'e'), q1b: M(8, -3.8, 'w'), q2: M(-3, 3, 'e'), q2b: M(5.5, 3, 'w'), q3: M(6, 8, 'w'), q3b: M(-5, 7.5, 'e'),
    curb: M(2, 13.2, 's'), car: M(2, 16, 'e'), car_out: M(60, 16, 'e'),
  },
};

// ---------------------------------------------------------------- Stu and Melissa's home
// Living room x -5..2, bedroom x 2.2..7. Street window on the north wall.
const home = {
  indoor: true, look: 'home_day', amb: 'interior', ground: 'wood', bounds: [-7, -2, -6, 9, 5, 6], view: view('home'),
  solids: [
    ...room(-5, -4, 7, 4, 2.9),
    wall(2.1, -4, 2.1, 0.2, 2.9), wall(2.1, 1.8, 2.1, 4, 2.9),
    block(-1.8, 2.6, 2.6, 0.85, 1.0, { tag: 'sofa' }),
    block(-1.8, 1.0, 1.3, 0.45, 0.7, { tag: 'ctable' }),
    block(5.6, -1.6, 2.4, 0.6, 2.0, { tag: 'bed' }),
    block(4.5, 3.7, 2.0, 0.9, 0.55, { tag: 'dresser' }),
    block(-4.7, -0.5, 0.5, 1.8, 2.2, { tag: 'shelf' }),
    block(0.8, -3.7, 1.6, 0.9, 0.5, { tag: 'sideboard' }),
    block(6.7, 1.8, 0.55, 2.2, 1.8, { tag: 'wardrobe' }),
    block(1.7, -1.6, 0.6, 0.92, 2.8, { tag: 'kitchen' }), block(-3.9, 1.6, 0.8, 0.8, 0.8, { tag: 'armchair' }),
    post(-1.7, -2.5, 0.55, 0.76, { tag: 'table' }), block(2.4, -2.0, 0.4, 0.57, 1.6, { tag: 'tvstand' }),
  ],
  marks: {
    start: M(3.6, 0.6, 2.6), bag: M(3.9, -1.4, 'e'), mel: M(3.2, 2.4, 2.6), mel2: M(-0.4, -0.6, -1.2),
    dresser: M(4.5, 2.9, 's'), wardrobe: M(5.9, 1.8, 'e'), shelf: M(-3.9, -0.5, 'w'), sideboard: M(0.8, -2.9, 'n'), ctable: M(-1.8, 0.1, 's'),
    s1: M(-2.4, 2.45, 'n'), s2: M(-1.3, 2.45, 'n'), talk: M(-1.6, -0.8, 1.4),
    door: M(-3.6, -3.4, 'n'), window: M(-1.8, -3.3, 'n'),
  },
};

// ---------------------------------------------------------------- gas station
// Canopy over x -6..6, z -4..4. Shop to the north x -7..7, z -18..-10.
const gas = {
  look: 'desert_day', amb: 'gas_station', ground: 'hard', bounds: [-30, -2, -22, 30, 15, 24], view: view('gas'),
  solids: [
    ...room(-7, -18, 7, -10, 3.4, { doors: [{ side: 's', at: 0, w: 1.8 }] }),
    block(-3, 0, 1.0, 1.8, 4, { tag: 'pump' }), block(4, 0, 1.0, 1.8, 4, { tag: 'pump' }),
    block(4.5, -12.5, 1.0, 1.05, 3.4, { tag: 'counter' }),
    block(-3.5, -13.5, 4, 1.5, 0.8, { tag: 'aisle' }), block(-3.5, -15.8, 4, 1.5, 0.8, { tag: 'aisle' }),
    block(0, -17.6, 12, 2.2, 0.7, { tag: 'fridge' }),
    block(-5, -9.3, 1.8, 1.2, 0.8, { tag: 'ice' }), block(6.6, -15.7, 0.8, 1, 1.6, { tag: 'stock' }), block(-6.8, -11.6, 0.4, 2, 2.4, { tag: 'shelf' }),
    block(-5.9, -10.6, 1.6, 0.85, 0.7, { tag: 'freezer' }), block(-4.1, -11.0, 1.9, 1.0, 0.4, { tag: 'cases' }), block(5.6, -16.6, 0.9, 1.0, 0.4, { tag: 'cases' }),
    block(2.8, -9.4, 1.0, 1.9, 0.75, { tag: 'vending' }), post(11, 6, 0.5, 1.4, { tag: 'air' }), post(-11, 3, 1.0, 0.8, { tag: 'picnic' }),
    ...fence(-26, -20, 26, 20),
  ],
  marks: {
    start: M(0.6, 2.8, 'n'), car: M(-0.8, 0, 'n'), pump: M(-2.1, 1.6, 'w'), guard: M(0.8, -0.6, 'e'),
    old_from: M(12, 8, -2), old: M(2.4, 3.2, -2.6), old_out: M(-14, 12, -1.6), other: M(6.4, 0.5, 's'),
    talk1: M(1.2, -5.5, 'e'), talk2: M(2.6, -5.6, 'w'),
    door: M(0, -9, 'n'), inside: M(0, -11.5, 'n'), fridge: M(1, -16.6, 'n'), counter: M(3.4, -12.5, 'e'), cashier: M(5.8, -12.5, 'w'),
    g1: M(2.6, -14.6, 1.2), g2: M(2.2, -11.4, 2.2), car_out: M(-0.8, -8, 'w'),
  },
};

// ---------------------------------------------------------------- back of house to the roof stair
const service = {
  indoor: true, look: 'office', amb: 'corridor', ground: 'hard', bounds: [-10, -2, -26, 10, 6, 8], view: view('service'),
  solids: [
    ...room(-8, -24, 8, 6, 3.4),
    block(-4, 0, 3, 2.2, 1.2, { tag: 'shelf' }), block(3.5, -3, 3.5, 2.2, 1.2, { tag: 'shelf' }),
    block(-1, -8, 1.4, 1.6, 1.4, { tag: 'crates' }), block(-5.5, -11, 2.5, 1.4, 1.2, { tag: 'laundry' }),
    block(4.5, -12, 1.2, 2.2, 4, { tag: 'shelf' }), block(0.5, -16, 4, 1.8, 1.0, { tag: 'crates' }),
    block(-6.5, -19, 2.5, 2.4, 3, { tag: 'boiler' }),
    wall(2, -20, 8, -20, 3.4), wall(2, -20, 2, -21.5, 3.4),
    block(-7.75, 0.2, 0.5, 1.9, 2.4, { tag: 'lockers' }), block(7.4, 2, 0.6, 1.6, 1.2, { tag: 'cart' }), block(-7.4, 3, 0.6, 1.6, 1.2, { tag: 'cart' }),
    block(7.3, -3.4, 1.0, 1.1, 1.2, { tag: 'pallet' }), block(7.3, 0.2, 1.0, 1.0, 1.2, { tag: 'pallet' }), block(-7.3, 4.9, 1.2, 0.8, 1.0, { tag: 'pallet' }), block(-7.3, -16.4, 1.0, 0.8, 1.2, { tag: 'pallet' }),
    block(-7.5, -12.6, 0.5, 1.8, 1.8, { tag: 'garments' }), block(7.5, -8.7, 0.5, 1.3, 1.1, { tag: 'chairs' }), block(-7.7, -2.3, 0.4, 1.5, 1.5, { tag: 'tables' }),
  ],
  marks: {
    start: M(0, 4.8, 'n'), a: M(-1, 5.2, 'n'), b: M(1, 5.2, 'n'), c: M(0.4, 4, 'n'),
    w1a: M(-6.5, -4.5, 'e'), w1b: M(6.5, -6, 'w'), w2a: M(6.8, -17.8, 'w'), w2b: M(-3.5, -13.5, 'e'),
    hide1: M(-4, 1.3, 'n'), hide2: M(-1, -6.6, 'n'), hide3: M(6, -12, 'n'),
    wedge: M(-3.8, -20.5, 'w'), stair: M(0.5, -22.5, 'e'), exit: M(5.5, -22.5, 'e'),
  },
};

export const places = { roof, lobby, driveway, highway, 'fri-garden': garden, 'fri-study': study, 'fri-school': school, 'fri-home': home, 'fri-gas': gas, 'fri-service': service };
