// Data for the rebuilt act sets. Pure data and simulation only.
// `sets[id]` replaces a set's data or adjusts it: an object is merged over the original (marks, props, shots and
// variants merge by name), a function `(def) => def` may rewrite it. Keep every mark, prop, state channel and shot.
const box = (x0, z0, x1, z1, h = 20, o = {}) => ({ box: [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0], y0: -1, y1: h, ...o });

export const sets = {
  vault: {
    look: { base: 'bridge', sun: 0xfff0e4, power: 1.0, el: 1.1, az: -0.9, exp: 1.0, amb: 0.7, hemi: 0.45, hemiC: 0xa8a49c, iblTint: [1.05, 1, 0.95], fog: 0x08080a, dens: 0.006, shadowR: 12, counter: 0.25, haze: 0.0015,
      fresh: true, shade: [1.01, 1, 0.98], high: [1.02, 1, 0.97], lift: [0, 0, 0.001], sat: 1.04, con: 1.08, rimC: 0xd8dce8, rim: 0.4 },
  },
  temple: def => ({
    ...def, emitters: [],
    // two more piers a side close up the rear bays of the colonnade
    walls: [...def.walls, ...[-11, -5].flatMap(z => [-1, 1].map(s => ({ cyl: [s * 6.5, z, 0.8], y0: -1, y1: 8 })))],
    look: { base: 'temple', fresh: true, sun: 0xffe4cc, power: 1.0, el: 1.0, az: -0.9, exp: 1.0, amb: 0.8, hemi: 0.45, hemiC: 0xa09888, iblTint: [1.05, 1, 0.95], iblSat: 0.3, fill: 0.16, fog: 0x0a0806, dens: 0.008, vol: 0.0015, haze: 0.002,
      shadowR: 16, counter: 0.25, shade: [1, 1, 1], high: [1.02, 1, 0.97], lift: [0.001, 0.001, 0.001], sat: 1.0, con: 1.06, rimC: 0xc0c8e0, rim: 0.45 },
    variants: { night: { look: { base: 'temple', fresh: true, sun: 0xffc090, power: 0.5, el: 1.0, az: -0.9, exp: 1.0, amb: 0.5, hemi: 0.35, hemiC: 0x807888, iblTint: [1, 1, 1.05], iblSat: 0.3, fill: 0.12, fog: 0x060506, dens: 0.01, vol: 0.001, haze: 0.002,
      shadowR: 14, counter: 0.2, shade: [1, 1, 1.02], high: [1.03, 1, 0.96], lift: [0.001, 0.001, 0.002], sat: 1.0, con: 1.06, rimC: 0xa0b0e0, rim: 0.4 } } },
  }),
  yard: def => ({
    ...def,
    // the shell of the sphere and the galleries either side of it; the kerbs stay where they were
    walls: [...def.walls.filter(w => w.soft), box(-2.6, 18, 2.6, 20), ...[-1, 1].flatMap(s => [[2.6, 15.2, 6, 40], [6, 16.8, 10, 40], [10, 19.4, 40, 26]].map(([a, b, c, d]) => box(Math.min(s * a, s * c), b, Math.max(s * a, s * c), d))),
      // the kerb that turns off, the name stone and two stacks of stores
      box(-24, 3.1, -13, 3.9, 0.6, { cam: false, soft: true }), { box: [-11, 1.75, 0.8, 5.3], yaw: -0.85, y0: -1, y1: 0.6, cam: false, soft: true },
      { box: [-18.5, 8.5, 9, 2.8], yaw: Math.PI + 0.25, y0: -1, y1: 2.6 }, box(18.6, 9.2, 22.9, 12.8, 2.3, { cam: false }), box(-23.6, -23.6, -18.4, -20.2, 2.3, { cam: false })],
    look: { base: 'city', fresh: true, sky: 'grad', zen: 0x010102, hor: 0x07080b, stars: 0, starfield: 1.2, horGlow: [0.004, 0.004, 0.005], sun: 0xc4ccf0, power: 0.9, el: 0.7, az: -2.2, exp: 1.1, amb: 1.0, hemi: 0.6, hemiC: 0x8890a8, fog: 0x0a0b0e, dens: 0.004, fall: 0.01, fogMax: 0.8, shadowR: 26, vol: 0.001, sat: 1.0 },
  }),
};
// Extra or replaced model data: { id: { size, ground, st, marks } }.
export const models = {};
export const extra = {};
