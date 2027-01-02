// Layouts of places that more than one act visits. `owner` builds the look.
// Owners may add marks, things and solids, but keep these marks where they are
// (within about half a metre) and keep them reachable.
import { room, block, post, wall, fence, mark as M } from './layout.js';

const PI = Math.PI;
// A long road running north (-Z) from z = 0. Lanes are listed as x offsets; traffic heading north keeps to +x.
const road = (o) => ({
  floor: 0, ground: 'hard', bounds: [-60, -5, -(o.length + 200), 60, 60, 200],
  road: { from: [0, 0, 0], to: [0, 0, -o.length], length: o.length, lanes: o.lanes, oncoming: o.oncoming, width: o.width, laneWidth: o.laneWidth ?? 3.6, shoulder: o.shoulder ?? 3, kind: o.kind },
  marks: { start: M(o.lanes[0], 0, 'n'), finish: M(o.lanes[0], -o.length, 'n'), a: M(o.width / 2 + 2, -4, 'w'), b: M(o.width / 2 + 3, -6, 'w'), c: M(o.width / 2 + 2, -8, 'w'), d: M(o.width / 2 + 4, -5, 'w') },
  solids: [], ...o.def,
});

export default {
  // ------------------------------------------------------------ the villa
  // Living room x -7..7, z -5..5 with windows on the north wall. Foyer and front door to the south.
  // Doug's bedroom west, second bedroom and bathroom east.
  villa: {
    owner: 'morning', indoor: true, look: 'villa_day', amb: 'villa', ground: 'carpet', bounds: [-16, -2, -8, 17, 8, 12],
    solids: [
      ...room(-7, -5, 7, 5, 3.6, { doors: [{ side: 's', at: 0, w: 3, h: 3 }, { side: 'w', at: 1.5, w: 1.4 }, { side: 'e', at: 2.5, w: 1.4 }, { side: 'e', at: -2.5, w: 1.4 }] }),
      ...room(-1.5, 5.2, 1.5, 10, 3.2, { skip: 'n' }),                         // foyer
      ...room(-13, -2, -7.2, 5, 3.2, { skip: 'e' }),                           // Doug's room
      ...room(7.2, 0.2, 13, 6, 3.2, { skip: 'w' }),                            // second bedroom
      ...room(7.2, -5, 12, -0.2, 3.2, { skip: 'w' }),                          // bathroom
      wall(7.1, 5, 7.1, 6.2, 3.2),
      block(-3.2, 0.5, 1.1, 0.8, 3.4, { tag: 'sofa' }), block(3.2, 0.5, 1.1, 0.8, 3.4, { tag: 'sofa' }),
      block(0, 0.5, 1.6, 0.45, 1.6, { tag: 'table' }),
      block(-5, -3.4, 1.6, 1, 2, { tag: 'piano' }), block(5.6, 4.3, 2.4, 1.1, 0.8, { tag: 'bar' }),
      block(-11.6, 1.5, 2.4, 0.6, 2.2, { tag: 'bed' }), block(11.6, 3.4, 2.4, 0.6, 2.2, { tag: 'bed' }),
      block(11.2, -3.6, 1.4, 0.6, 2.4, { tag: 'tub' }), block(9, -0.6, 2.4, 0.9, 0.6, { tag: 'vanity' }),
      block(-5.8, 4.4, 2, 2.4, 0.8, { tag: 'closet' }),
    ],
    marks: {
      start: M(0, 8.5, 'n'), door: M(0, 9.3, 'n'), foyer: M(0, 7, 'n'), entry: M(0, 4, 'n'),
      center: M(0, -2.2, 's'), window: M(0, -4.2, 'n'), window2: M(2.5, -4.2, 'n'),
      a: M(-1.6, -2.2, 'e'), b: M(1.6, -2.2, 'w'), c: M(0, -3.4, 's'), d: M(1.8, 3, 'n'), e: M(-1.8, 3, 'n'), f: M(4.8, -0.6, 'w'),
      sofa_w: M(-3.0, 0.5, 'e'), sofa_w2: M(-3.0, 1.5, 'e'), sofa_e: M(3.0, 0.5, 'w'), sofa_e2: M(3.0, -0.5, 'w'),
      table: M(0, 1.9, 'n'), piano: M(-5, -1.9, 'n'), bar: M(5.6, 3.3, 's'), closet: M(-5.8, 3.4, 's'),
      floor1: M(-1.4, 2.8, 0.6), floor2: M(4.8, 1.6, -1.2),
      doug_door: M(-6.4, 1.5, 'w'), doug_room: M(-9.2, 1.5, 'w'), doug_bed: M(-11.6, 1.5, 'e'),
      bed2_door: M(6.4, 2.5, 'e'), bed2_room: M(9.2, 2.5, 'e'), bed2: M(11.6, 3.4, 'w'),
      bath_door: M(6.4, -2.5, 'e'), bath: M(8.6, -2.5, 'e'), bath_far: M(10.2, -2.2, 'w'), mirror: M(9, -1.5, 's'),
    },
    things: { bathdoor: { model: 'door', pos: [7.1, 0, -2.5], heading: PI / 2, size: [1.4, 2.2, 0.08], open: 1 } },
    variants: {
      clean: { look: 'villa_day' }, evening: { look: 'villa_night' },
      wrecked: { look: 'villa_wreck' }, night: { look: 'villa_night', env: { wrecked: true } },
    },
  },
  corridor: {
    owner: 'morning', indoor: true, look: 'villa_day', amb: 'corridor', ground: 'carpet', bounds: [-3, -2, -22, 3, 5, 22],
    solids: room(-1.4, -20, 1.4, 20, 3),
    marks: { start: M(0, 16, 'n'), lift: M(0, 19, 'n'), door: M(0.6, -8, 'e'), a: M(-0.5, -7, 'e'), b: M(-0.4, -9.2, 'e'), c: M(0, -5.5, 'n'), mid: M(0, 4, 'n') },
  },
  elevator: {
    owner: 'morning', indoor: true, look: 'lobby', amb: 'elevator', ground: 'tile', bounds: [-3, -2, -6, 3, 5, 3],
    solids: [...room(-1.3, -1.2, 1.3, 1.2, 2.7, { doors: [{ side: 'n', at: 0, w: 1.4 }] }), ...room(-2.5, -5, 2.5, -1.4, 3, { skip: 's' })],
    marks: { start: M(0, 0.5, 'n'), a: M(-0.7, 0.6, 'n'), b: M(0.7, 0.6, 'n'), c: M(0, -0.3, 'n'), d: M(0.8, -0.5, 'w'), out: M(0, -3.5, 's'), out2: M(1, -4, 's'), out3: M(-1, -4, 's') },
    things: { doors: { model: 'liftdoors', pos: [0, 0, -1.3], size: [1.4, 2.2, 0.1], open: 0 } },
  },
  // ------------------------------------------------------------ hotel roof. The Strip lies to the north.
  roof: {
    owner: 'friday', look: 'vegas_night', amb: 'rooftop_night', bounds: [-16, -2, -12, 16, 10, 14],
    solids: [...fence(-14, -10, 14, 12), block(0, -10.2, 28, 1.1, 0.4, { tag: 'parapet' }), block(-14.2, 1, 0.4, 1.1, 22, { tag: 'parapet' }), block(14.2, 1, 0.4, 1.1, 22, { tag: 'parapet' }),
      block(8, 9, 4, 3, 4, { tag: 'stairhouse' }), block(-8, 5, 4, 2.2, 3, { tag: 'hvac' }), block(-3, 8, 3, 1.8, 2, { tag: 'hvac' }), block(10, 0, 2.5, 2, 4, { tag: 'hvac' })],
    marks: {
      start: M(8, 6.2, 'n'), door: M(8, 6.6, 'n'), center: M(0, -3, 'n'), edge: M(0, -9, 'n'), edge2: M(-6, -9, 'n'), edge3: M(6, -9, 'n'),
      a: M(-1.2, -5, 'e'), b: M(1.2, -5, 'w'), c: M(0, -6.2, 's'), d: M(0, -3.8, 'n'), aside: M(5, -1, 'w'),
      hide: M(-11, 5, 'e'), hide2: M(-3, 10, 's'), mattress: M(-4, -4, 'e'),
    },
    variants: { night: { look: 'vegas_night', amb: 'rooftop_night' }, day: { look: 'vegas_day', amb: 'rooftop_day' } },
  },
  // ------------------------------------------------------------ lobby. Front desk north, entrance south.
  lobby: {
    owner: 'friday', indoor: true, look: 'lobby', amb: 'lobby', ground: 'tile', bounds: [-16, -2, -14, 16, 12, 16],
    solids: [...room(-14, -12, 14, 14, 8), block(0, -8, 12, 1.1, 1.2, { tag: 'desk' }), post(-7, -2, 0.7, 8), post(7, -2, 0.7, 8), post(-7, 6, 0.7, 8), post(7, 6, 0.7, 8), post(0, 3, 2, 1, { tag: 'fountain' })],
    marks: { start: M(0, 12, 'n'), entrance: M(0, 13, 'n'), desk: M(0, -6.6, 'n'), clerk: M(0, -9.3, 's'), a: M(-1.2, -6.4, 'n'), b: M(1.2, -6.4, 'n'), c: M(2.4, -6, 'n'), d: M(-2.4, -5.6, 'n'), lifts: M(12.5, -4, 'w'), lounge: M(-10, 2, 'e'), center: M(4, 0, 'n') },
  },
  // ------------------------------------------------------------ forecourt and valet. Doors north, drive runs east-west along z = 4.
  forecourt: {
    owner: 'morning', look: 'vegas_day', amb: 'strip_day', bounds: [-40, -2, -12, 40, 30, 40],
    solids: [block(0, -11, 80, 12, 2, { tag: 'facade' }), block(-4, -3, 1.2, 1.2, 0.7, { tag: 'valet' }), post(-12, -1, 0.8, 9), post(12, -1, 0.8, 9), post(-24, -1, 0.8, 9), post(24, -1, 0.8, 9), post(14, 22, 3, 2, { tag: 'plinth' }), ...fence(-38, -10, 38, 38)],
    marks: {
      start: M(0, -8, 's'), doors: M(0, -9, 's'), valet: M(-4, -4.2, 's'), curb: M(0, -1.5, 's'),
      a: M(-1.3, -1.8, 's'), b: M(1.3, -1.8, 's'), c: M(2.6, -2.4, 's'), d: M(-2.6, -2.6, 's'), bench: M(8, -6, 's'),
      car: M(0, 3, 'e'), car_in: M(-36, 3, 'e'), car_out: M(36, 3, 'e'), statue: M(14, 22, 'w'), statue_view: M(8, 12, 0.54),
    },
    variants: { day: {}, evening: { look: 'vegas_dusk' }, night: { look: 'vegas_night', amb: 'strip_night' }, mattress: { env: { mattress: true } } },
  },
  // ------------------------------------------------------------ casino floor
  casino: {
    owner: 'homecoming', indoor: true, look: 'casino', amb: 'casino', ground: 'carpet', bounds: [-20, -2, -20, 20, 10, 20],
    solids: [...room(-18, -18, 18, 18, 6), block(0, 0, 2.6, 0.95, 1.4, { tag: 'blackjack' }), block(-8, -4, 1.8, 0.95, 4, { tag: 'craps' }), block(8, -4, 2.6, 0.95, 1.4, { tag: 'blackjack2' }),
      block(-10, 8, 8, 1.8, 1.2, { tag: 'slots' }), block(10, 8, 8, 1.8, 1.2, { tag: 'slots' }), block(0, -14, 8, 1.2, 1.2, { tag: 'cage' })],
    marks: {
      start: M(0, 15, 'n'), entrance: M(0, 16.5, 'n'), center: M(0, 6, 'n'),
      seat1: M(-0.9, 1.3, 'n'), seat2: M(0, 1.4, 'n'), seat3: M(0.9, 1.3, 'n'), dealer: M(0, -1.3, 's'), pit: M(3, -5, -0.5),
      a: M(-2.2, 2.2, 2.4), b: M(2.2, 2.2, -2.4), c: M(0, 3.4, 'n'), d: M(4, 4, 'w'),
      craps1: M(-6.5, -4, 'w'), craps2: M(-6.5, -5.2, 'w'), craps3: M(-9.5, -3.4, 'e'), craps4: M(-8, -1.4, 'n'), cage: M(0, -12.6, 'n'), cashier: M(0, -15.3, 's'), table2: M(8, -2.6, 'n'),
    },
  },
  // ------------------------------------------------------------ the dry lake bed
  lakebed: {
    owner: 'homecoming', look: 'desert_dawn', amb: 'desert', ground: 'dirt', bounds: [-150, -2, -150, 150, 40, 150],
    solids: [post(-60, -90, 18, 25, { tag: 'bigrock' })],
    marks: {
      start: M(0, 12, 'n'), car: M(0, 8, 'n'), car_far: M(0, 140, 'n'), suv: M(0, -10, 's'), suv_far: M(30, -140, 's'), suv_back: M(0, -13.5, 's'),
      meet: M(0, -1, 'n'), a: M(-1.2, 3.5, 'n'), b: M(0, 3.2, 'n'), c: M(1.2, 3.5, 'n'), d: M(2.6, 5, 'n'),
      x: M(0, -5.5, 's'), y: M(-1.8, -6.2, 's'), z: M(1.8, -6.2, 's'), call: M(14, 10, 'e'), wait: M(3, 9, 'w'),
    },
    variants: { dawn: { look: 'desert_dawn' }, day: { look: 'desert_day' } },
  },
  // ------------------------------------------------------------ the Garner house driveway. House to the north.
  driveway: {
    owner: 'friday', look: 'la_day', amb: 'suburb', bounds: [-25, -2, -16, 25, 20, 30],
    solids: [block(0, -13, 30, 8, 6, { tag: 'house' }), ...fence(-22, -10, 22, 28), block(-14, 6, 6, 1.2, 10, { tag: 'hedge' }), block(14, 6, 6, 1.2, 10, { tag: 'hedge' })],
    marks: { start: M(0, -8, 's'), door: M(0, -9.3, 's'), car: M(2, 2, 's'), car_out: M(2, 27, 's'), a: M(-0.5, 1, 'e'), b: M(-0.8, 2.6, 'e'), c: M(4.5, 1.5, 'w'), d: M(4.6, 3.2, 'w'), steps: M(0, -6, 's'), side: M(-8, -4, 'e') },
    variants: { day: {}, wedding: { look: 'golden', env: { wedding: true } } },
  },
  // ------------------------------------------------------------ roads
  highway: road({ length: 3000, lanes: [3.6, 7.2], oncoming: [-3.6, -7.2], width: 20, kind: 'highway', def: { owner: 'friday', look: 'desert_day', amb: 'highway', variants: { day: {}, dawn: { look: 'desert_dawn' }, dusk: { look: 'vegas_dusk' } } } }),
  strip: road({ length: 1600, lanes: [2.5, 6.1, 9.7], oncoming: [-2.5, -6.1, -9.7], width: 24, shoulder: 6, kind: 'city', def: { owner: 'morning', look: 'vegas_day', amb: 'strip_day', variants: { day: {}, night: { look: 'vegas_night', amb: 'strip_night' } } } }),
  outskirts: road({ length: 1600, lanes: [1.9, 5.5], oncoming: [-1.9, -5.5], width: 15, kind: 'suburb', def: { owner: 'afternoon', look: 'vegas_night', amb: 'strip_night', variants: { night: {}, day: { look: 'vegas_day', amb: 'strip_day' } } } }),
};
