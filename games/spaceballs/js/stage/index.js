// Data for the rebuilt act sets. Pure data and simulation only.
// `sets[id]` replaces a set's data or adjusts it: an object is merged over the original (marks, props, shots and
// variants merge by name), a function `(def) => def` may rewrite it. Keep every mark, prop, state channel and shot.
export const sets = {
  vault: {
    look: { base: 'bridge', sun: 0xfff0e4, power: 1.0, el: 1.1, az: -0.9, exp: 1.0, amb: 0.7, hemi: 0.45, hemiC: 0xa8a49c, iblTint: [1.05, 1, 0.95], fog: 0x08080a, dens: 0.006, shadowR: 12, counter: 0.25, haze: 0.0015,
      fresh: true, shade: [1.01, 1, 0.98], high: [1.02, 1, 0.97], lift: [0, 0, 0.001], sat: 1.04, con: 1.08, rimC: 0xd8dce8, rim: 0.4 },
  },
};
// Extra or replaced model data: { id: { size, ground, st, marks } }.
export const models = {};
export const extra = {};
