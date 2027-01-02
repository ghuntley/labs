// Sets used only in the second act.
const PI = Math.PI, E = PI / 2, W = -PI / 2;
const box = (x, z, w, d, h = 6, o = {}) => ({ box: [x, z, w, d], y0: -1, y1: h, ...o });
const cyl = (x, z, r, h = 8) => ({ cyl: [x, z, r], y0: -1, y1: h });

// Yogurt's temple: a stair down, a pillared hall and the great statue.
export const PILLARS = []; for (let z = -14; z <= 10; z += 6) for (const s of [-1, 1]) PILLARS.push([s * 6.5, z]);
const temple = {
  look: { base: 'temple', iblTint: [1.1, 1, 0.9], sun: 0xffd0a0, hemiC: 0x908878 }, amb: 'temple', bounds: [-10, -30, 10, 18], room: [-10, 0.2, -30, 10, 13, 18], cam: { dist: 5 },
  walls: [...PILLARS.map(([x, z]) => cyl(x, z, 0.9)), box(-6.5, -24, 7, 12, 13), box(6.5, -24, 7, 12, 13), box(0, 16.5, 20, 3, 1, { cam: false }),
    ...[-1, 1].flatMap(s => [cyl(s * 4.6, 9, 0.6, 1.4), cyl(s * 4.6, -16, 0.6, 1.4), ...[-11, -5, 1, 7, 13].filter(z => !(s > 0 && z === 1)).map(z => cyl(s * 9, z, 0.8, 3))])],
  floors: [{ box: [0, -26, 6, 8], h: 0, h1: 4, yaw: PI }],
  marks: { top: [0, 3.6, -29.2, 0], stairs: [0, 0, -21, 0], hall: [0, 0, -10, 0], mid: [0, 0, 0, 0], statue: [0, 0, 12, PI], door: [0, 0, 9.2, PI],
    hero: [0.6, 0, 4.5, 0], p2: [-1.2, 0, 4, 0.2], p3: [2.2, 0, 3.8, -0.3], p4: [-2.8, 0, 3.2, 0.4], sage: [0.3, 0, 6.6, PI],
    side: [9, 0, 1, E], train: [0, 0, 0, 0], coach: [1.6, 0, 0.6, -0.6], under: [-1.2, 0, 9.3, PI],
    bed1: [-4, 0, -6, E], bed2: [-4, 0, -3.5, E], bed3: [4, 0, -6, W], bed4: [4, 0, -3.5, W] },
  props: { gate: { at: [9.9, 0, 1, W], size: [4, 4, 0.5], st: { open: 0 } } },
  emitters: PILLARS.flatMap(([x, z]) => [{ fx: 'fire', at: [x - Math.sign(x) * 1.25, 3.3, z], scale: 0.35 }]).concat([-1, 1].flatMap(s => [9, -16].map(z => ({ fx: 'fire', at: [s * 4.6, 1.35, z], scale: 0.6 })))),
  shots: { est: { pos: [0, 3, -20], at: [0, 4.5, 12], fov: 55 }, statue: { pos: [2.5, 1.4, 1], at: [0, 5, 13], fov: 55 }, face: { pos: [0, 6.5, 4], at: [0, 7, 12], fov: 40 }, back: { pos: [3, 4, 9], at: [0, 1.5, -12], fov: 55 }, gate: { pos: [3.5, 2, 0.2], at: [10, 2.2, 1], fov: 55 } },
  variants: { night: { look: { base: 'temple', iblTint: [0.9, 0.95, 1.1], power: 0.5, exp: 1.2, sun: 0xff9050, hemiC: 0x605080 } } },
};

// The merchandising showroom behind the secret door.
export const STALLS = { shirt: [-5, 4], book: [-5, 0], lunch: [-5, -4], cereal: [5, 4], flamer: [5, 0], doll: [0, 6.5] };
const shop = {
  look: { base: 'temple', iblTint: [1.15, 1.05, 0.95], sun: 0xffe0c0, power: 1.5, exp: 1.5, dens: 0.01, shadowR: 12 }, amb: 'crowd', bounds: [-7, -8, 7, 8], room: [-7, 0.2, -8, 7, 4.5, 8], cam: { dist: 3.6 },
  walls: [...Object.values(STALLS).map(([x, z]) => (x ? box(x + Math.sign(x) * 0.8, z, 1, 3, 1) : box(x, z + 0.6, 3, 1, 1)))],
  marks: { entry: [0, 0, -7, 0], mid: [0, 0, -1, 0], ...Object.fromEntries(Object.entries(STALLS).map(([k, [x, z]]) => [k, x ? [x - Math.sign(x) * 0.6, 0, z, x < 0 ? W : E] : [x, 0, z - 0.8, 0]])) },
  shots: { est: { pos: [0, 2.6, -7.6], at: [0, 1.3, 4], fov: 60 } },
};

// President Skroob's bedroom.
const bedroom = {
  look: { base: 'control', sun: 0xd0d8ff, power: 1.1 }, amb: 'office', bounds: [-6, -5, 6, 5], room: [-6, 0.2, -5, 6, 4, 5], cam: { dist: 3.5 },
  walls: [box(0, 3.4, 3.4, 3, 0.6, { cam: false }), box(-2.8, 4.5, 0.8, 0.7, 0.7), box(2.8, 4.5, 0.8, 0.7, 0.7)],
  marks: { bed: [0, 0.22, 3.9, PI], bed2: [1.05, 0.22, 3.9, PI], bed3: [-1.05, 0.22, 3.9, PI], side: [2.4, 0, 2.4, W], mid: [0, 0, -1, 0], door: [-5.5, 0, -2, E] },
  shots: { est: { pos: [3.5, 2.4, -4], at: [0, 1, 3], fov: 55 }, feed: { pos: [0, 2, -0.8], at: [0, 2, -4.9], fov: 42 }, bed: { pos: [0, 1.8, 0], at: [0, 1.1, 3.6], fov: 45 } },
};
export const sets = { temple, shop, bedroom };
