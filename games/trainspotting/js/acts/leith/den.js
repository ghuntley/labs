// The light and air of Swanney's room (sets/swanney.py), shared by the chapters set there.
import { air, levels, setBeams, setLights, tintSet } from './look.js';

// Sickly daylight through two windows, and one corner burning red.
export const DEN = { set: 'swanney', look: 'overcast', inside: 'squalid', amb: 'flat', grade: { haze: 0.1, grain: 0.2 },
  ins: { bake: [1.0, 0.97, 0.8], bakeI: 1.2, lamp: [1.0, 0.1, 0.1], lampI: 1.3, pane: [1.25, 1.22, 1.05], amb: 0.08, sun: 0, shape: 0.25, pool: 0.2, aim: -4.9,
    air: 1.0, grime: 0.6, sat: 0.95, con: 1.08, shade: [0.95, 1.02, 0.98], high: [1.04, 1.0, 0.92], vig: 1.0, rim: [0.06, 0.07, 0.06], rim2: [0.12, 0.03, 0.02],
    rig: { fill: 0.6, lift: 0.5, color: [1, 0.95, 0.82], rimColor: [1, 0.9, 0.75] } } };
// Later, when the red has taken over.
export const DEN_RED = { ...DEN, ins: { ...DEN.ins, bake: [0.82, 0.92, 0.95], bakeI: 1.1, lamp: [1.0, 0.14, 0.14], lampI: 1.1, pane: [0.9, 0.9, 0.88], aim: -5.1, sat: 0.85, rig: { fill: 0.7, lift: 0.5, color: [1, 0.75, 0.68], rimColor: [1, 0.15, 0.1] } } };
// Grey first light.
export const DEN_COLD = { ...DEN, ins: { ...DEN.ins, bake: [0.78, 0.88, 1.05], bakeI: 1.1, lamp: [0.8, 0.85, 1.0], lampI: 0.25, pane: [0.9, 1.0, 1.15], aim: -4.9, sat: 0.7, shade: [0.94, 1.0, 1.06], high: [0.98, 1.0, 1.03],
  rim: [0.05, 0.06, 0.08], rim2: [0.03, 0.04, 0.05], rig: { fill: 0.6, lift: 0.5, color: [0.82, 0.9, 1.05], rimColor: [0.75, 0.88, 1.1] } } };

export const DAYKEY = { color: [1, 0.95, 0.82], rimColor: [1, 0.92, 0.78] };
export const REDKEY = { color: [1, 0.55, 0.45], rimColor: [1, 0.12, 0.08], rim: 1.4 };
export const REDRIM = { color: [1, 0.9, 0.78], rimColor: [1, 0.12, 0.08], rim: 1.6 };
export const COLDKEY = { color: [0.82, 0.9, 1.05], rimColor: [0.75, 0.88, 1.1] };

// Fills the room with dusty air. Returns the levels of its light, to be moved as the scene runs.
// red, day: strength of the light hanging in the air from each window. cold: no red light at all.
export function den(g, { red = 1, day = 1, cold = false } = {}) {
  const L = levels(g, {});
  L.air = air(g, [-3, 0.8, -3.6, 3, 2.6, 2.5], { n: 14, k: 0.8, size: 3 });
  setBeams(g, (e, i) => (i === 1 ? (cold ? 0 : red * (L.lamp ?? 1)) : day * (L.day ?? 1)));
  if (cold) {
    setLights(g, l => (l.k === 'window' ? { c: '#b8c8e0' } : null));
    tintSet(g, 'n_glaze', (x, y, z) => (x < -1.2 && z > -5 ? [0.3, 0.3, 0.3] : null));
    tintSet(g, 'glow', () => [0.03, 0.03, 0.03]);
    g.light([-1.6, 2.5, -3.2], '#b8c8e0', 0.35, 5, { to: [-3.2, 0.8, -2.2], angle: 0.9, soft: 0.9 });
  }
  return L;
}
