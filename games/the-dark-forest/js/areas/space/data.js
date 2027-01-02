// space: layout, lighting and surface data. Pure, with no three.js or DOM. See tests/the-dark-forest/tools/README.md.
export const sets = {};
// Hard sunlight, deep shadow and a probe with structure for polished hulls to reflect.
const hard = (env, o = {}) => ({ env: 'space/' + env, envK: 1.6, envMix: 1, envSat: 0.8, envT: [1, 1, 1], amb: 1, hemi: 0.25, power: 4.2, exp: 1.15, rimW: 0.1, bounceK: 0.5, bloom: 0.1, streak: 0.35, vig: 0.45, con: 1.08, ...o });
export const looks = {
  fleet: hard('env_void', { az: 0.9, el: 0.4, neb1: [0.02, 0.03, 0.07], neb2: [0.05, 0.03, 0.04], gain: 0.8 }),
  'fleet.battle': hard('env_battle', { az: 2.4, el: 0.35, power: 3.4, sun: 0xffe8d8, hemi: 0.2, hemiC: 0x807888, bounce: 0x40180c, neb1: [0.05, 0.02, 0.015], neb2: [0.03, 0.025, 0.05], gain: 0.7, dens: 0, bloom: 0.11 }),
  jupiter: hard('env_jupiter', { az: 2.3, el: 0.45, hemiC: 0xa89888, bounce: 0x503828, neb1: [0.03, 0.03, 0.05], neb2: [0.05, 0.035, 0.03], gain: 0.8 }),
  title: hard('env_jupiter', { az: 2.2, el: 0.4, glowK: 1.2, neb1: [0.02, 0.03, 0.07], neb2: [0.05, 0.03, 0.04], gain: 0.8 }),
  deep: hard('env_void', { az: 0.6, el: 0.5, envK: 2.4, hemi: 0.5, neb1: [0.02, 0.03, 0.07], neb2: [0.04, 0.03, 0.05], gain: 0.85 }),
};
export const solids = {};
export const surfaces = {};
export const skies = {};
export const extras = [];
export function after(L, o, b, H) {}
