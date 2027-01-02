// Data for the rebuilt act sets. Pure data and simulation only.
// `sets[id]` replaces a set's data or adjusts it: an object is merged over the original (marks, props, shots and
// variants merge by name), a function `(def) => def` may rewrite it. Keep every mark, prop, state channel and shot.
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
};
// Extra or replaced model data: { id: { size, ground, st, marks } }.
export const models = {};
export const extra = {};
