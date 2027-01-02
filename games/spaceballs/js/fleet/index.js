// Shared models: sizes and attachment points the simulation relies on. Pure data.
// size is [width, height, length] in metres. marks are in model space: +x is the model's left, +y up, +z forward.
// Vehicles are centred on their origin unless `ground` is set, in which case the origin is on the floor beneath them.
// st lists the state channels the view answers, with defaults.
// ride: height of the origin above the floor when a centred craft is parked. A craft placed exactly on the floor is lifted by it.
import { POINTS } from './points.js';

export const models = {
  spaceball1: { size: [220, 160, 1600], st: { thrust: 1, jam: 0, bay: 0, morph: 0, hyper: 0, lights: 1 }, marks: { nose: [0, 0, 800], tail: [0, 0, -800], radar: [0, 70, 500], bay: [0, -55, 450], bridge: [0, 60, 650] } },
  megamaid: { size: [420, 900, 300], st: { morph: 1, vacuum: 0, bag: 0, sw: 0, damage: 0, explode: 0, glow: 0, lights: 1, look: 0, nod: 0 }, marks: { head: [0, 330, 0], earL: [70, 330, 0], earR: [-70, 330, 0], switch: [-180, -60, 160], nozzle: [-180, -420, 260], bag: [-150, -150, 60], chest: [0, 150, 80] } },
  maidHead: { size: [60, 80, 60], ground: 1, st: { rope: 0, noArm: 0 }, marks: { nose: [0, 30, 32], ear: [30, 35, 0] } },
  eagle5: { size: [10, 3.6, 9.4], ride: 1.62, st: { thrust: 1, lights: 1, hyper: 0, door: 0, hatch: 0, ladder: 0, married: 0, damage: 0, gear: 0 }, marks: { door: [-1.3, -0.6, 0.5], hatch: [0, -1.7, -0.5], nose: [0, 0, 4.5], tail: [0, 0, -4.5], jetL: [1.6, -0.8, -4.2], jetR: [-1.6, -0.8, -4.2], cab: [0, 0.4, 3.8] } },
  mercedes: { size: [2.1, 1.5, 5.6], ride: 0.72, st: { thrust: 1, door: 0, doorR: 0, roof: 0, doorOff: 0, lights: 1 }, marks: { roof: [0, 0.75, -0.2], door: [1, 0, 0.2], nose: [0, 0, 2.6], tail: [0, 0, -2.6] } },
  cruiser: { size: [2.9, 1.8, 6], ground: 1, st: { thrust: 0, lights: 1 }, marks: { driver: [0.5, 0.5, 1.2], seat: [-0.5, 0.5, 1.2], back: [0, 0.7, -0.8] } },
  pod: { size: [2.4, 2.4, 4], ride: 1.15, st: { thrust: 1, door: 0, lights: 1 }, marks: {} },
  fighter: { size: [8, 3, 9], ride: 1.5, st: { thrust: 1, lights: 1 }, marks: { gun: [0, 0, 4.5] } },
  // druidia: `hatch` is the square door in the air shield, facing along `hatchDir`; `surface` lies beneath it.
  druidia: { size: [2000, 2000, 2000], shieldR: 1.12, hatchDir: [0, 0.6, -0.8], st: { shield: 1, open: 0, air: 1 }, marks: { hatch: [0, 672, -896], surface: [0, 600, -800], top: [0, 1000, 0] } },
  spaceballWorld: { size: [2000, 2000, 2000], st: { lights: 1 }, marks: { top: [0, 1000, 0] } },
  vega: { size: [2000, 2000, 2000], st: {}, marks: { top: [0, 1000, 0] } },
  // comb: troopers push from 0.4 m behind each grip, just outside the ends.
  comb: { size: [6, 2.7, 0.5], ground: 1, st: {}, marks: { gripL: [3, 1, -0.5], gripR: [-3, 1, -0.5] } },
  // luggage and merch: `kind` picks a look; 0 chooses one from the prop's id or the collectible's name.
  luggage: { size: [0.7, 0.5, 0.25], ground: 1, st: { kind: 0 }, marks: {} },
  trunk: { size: [1.4, 0.9, 0.8], ground: 1, st: { open: 0 }, marks: {} },
  cart: { size: [0.9, 1.6, 1.2], ground: 1, st: {}, marks: {} },
  statue: { size: [5, 9, 5], ground: 1, st: { door: 0, eyes: 0 }, marks: { eyeL: [0.6, 7, 1.6], eyeR: [-0.6, 7, 1.6], earL: [1.8, 7, 0], earR: [-1.8, 7, 0], door: [0, 0, 2.6] } },
  horse: { size: [0.8, 2, 2.4], ground: 1, st: { gallop: 0 }, marks: { saddle: [0, 1.5, 0] } },
  merch: { size: [0.5, 0.5, 0.5], ground: 1, st: { kind: 0 }, marks: { centre: [0, 0.75, 0] } },
};
for (const [id, pts] of Object.entries(POINTS)) if (models[id]) models[id].marks = { ...models[id].marks, ...pts };
