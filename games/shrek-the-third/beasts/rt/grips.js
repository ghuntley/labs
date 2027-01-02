// How each held item is carried. Held items have their origin at the grip and +Z along the handle or blade.
import * as THREE from '../../vendor/three.module.min.js';
import { C, SIDE, arm, pole, wrist, grip } from './pose.js';

const reach = (P, R, s, w, x, y, z) => { const a = R.at(s, w, x, y, z); arm(P, s, a[0], a[1], a[2]); P[SIDE[s].aw] = 1; };
const o = s => (s === 'L' ? 'R' : 'L');
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

const G = {
  blade: { pose: (P, s) => { arm(P, s, 0.22, -0.72, 0.38); pole(P, s, 0.4, -0.3, -1); wrist(P, s, 0, 0.2, 0.5); }, w: 0.85 },
  heavy: { two: true, pose: (P, s, R) => { reach(P, R, s, 'mid', 0.15, -0.55, 0.45); reach(P, R, o(s), 'mid', -0.12, -0.68, 0.36); pole(P, s, 0.6, -1, -0.3); pole(P, o(s), 0.6, -1, -0.3); grip(P, o(s), 0.8); wrist(P, s, 0, 0, 0.3); } },
  pole: { upright: 0.9, pose: (P, s) => { arm(P, s, 0.3, -0.5, 0.42); pole(P, s, 0.5, -0.6, -1); wrist(P, s, 0, 0, 0); } },
  torch: { upright: 0.85, pose: (P, s) => { arm(P, s, 0.28, -0.3, 0.55); pole(P, s, 0.5, -1, -0.3); } },
  cup: { upright: 1, curl: 0.7, pose: (P, s) => { arm(P, s, 0.05, -0.48, 0.55); pole(P, s, 0.4, -1, -0.5); } },
  hang: { upright: 1, pose: (P, s) => { arm(P, s, 0.3, -0.85, 0.15); } },
  small: { curl: 0.65, pose: (P, s) => { arm(P, s, 0.08, -0.55, 0.5); pole(P, s, 0.4, -1, -0.5); wrist(P, s, 0, -0.6); } },
  food: { curl: 0.6, upright: 0.6, pose: (P, s) => { arm(P, s, 0.05, -0.45, 0.55); pole(P, s, 0.4, -1, -0.5); } },
  read: { curl: 0.5, pose: (P, s, R) => { reach(P, R, s, 'mid', 0.18, -0.42, 0.6); pole(P, s, 0.5, -1, -0.4); wrist(P, s, -0.2, -1.0); } },
  tray: { two: true, upright: 1, curl: 0.3, pose: (P, s, R) => { for (const k of ['L', 'R']) { reach(P, R, k, 'mid', 0.3, -0.55, 0.6); pole(P, k, 0.5, -1, -0.5); wrist(P, k, 0, -1.4); grip(P, k, 0.3); } } },
  load: { two: true, upright: 1, curl: 0.5, pose: (P, s, R) => { for (const k of ['L', 'R']) { reach(P, R, k, 'mid', 0.45, -0.6, 0.55); pole(P, k, 0.7, -1, -0.4); wrist(P, k, 0, -0.3); grip(P, k, 0.5); } } },
  shield: { pose: (P, s) => { arm(P, s, 0.15, -0.45, 0.55); pole(P, s, 1, -0.6, -0.3); wrist(P, s, 0, 0.3); } },
  aim: { two: true, pose: (P, s, R) => { reach(P, R, s, 'mid', 0.2, -0.4, 0.4); reach(P, R, o(s), 'mid', -0.1, -0.35, 0.85); grip(P, o(s), 0.7); pole(P, s, 0.6, -1, -0.5); pole(P, o(s), 0.6, -1, 0); } },
  wand: { pose: (P, s) => { arm(P, s, 0.25, -0.4, 0.55); pole(P, s, 0.5, -1, -0.4); wrist(P, s, -0.2, 0, 0.2); } },
  mic: { upright: 0.7, pose: (P, s, R) => { reach(P, R, s, 'chin', 0.3, -0.5, 0.9); pole(P, s, 0.5, -1, -0.2); } },
  horn: { pose: (P, s, R) => { reach(P, R, s, 'mid', 0.15, -0.4, 0.5); pole(P, s, 0.6, -1, -0.3); } },
  drum: { two: true, upright: 1, pose: (P, s, R) => { for (const k of ['L', 'R']) { reach(P, R, k, 'mid', 0.3, -0.6, 0.5); pole(P, k, 0.7, -1, -0.4); } } },
  sign: { upright: 1, pose: (P, s) => { arm(P, s, 0.3, -0.1, 0.45); pole(P, s, 0.6, -1, 0); } },
  pom: { curl: 0.8, w: 0.5, pose: (P, s) => { arm(P, s, 0.4, -0.6, 0.3); } },
  shoulder: { pose: (P, s) => { arm(P, s, 0.1, -0.15, 0.35); pole(P, s, 0.4, -1, 0.2); wrist(P, s, 0, 0, -0.6); } },
};
const MAP = {
  blade: 'sword rapier cutlass axe club hammer stick slipper', heavy: 'greatsword', pole: 'halberd spear lance staff broom mop paddle', torch: 'torch scepter',
  cup: 'mug goblet tankard bottle champagne cocktail teacup gourd', hang: 'lantern bucket chain coinpurse net rope', small: 'key quill ticket rattle pacifier duck_call coconuts diaper mirror telescope',
  food: 'drumstick skewer apple onion lollipop tomato flowers', read: 'book scroll newspaper poster letter script', tray: 'tray cake pie crown', load: 'crate barrel chest chair log baby_bundle',
  shield: 'shield', aim: 'crossbow', wand: 'wand baton paintbrush', mic: 'microphone megaphone', horn: 'horn flute', drum: 'drum tuba', sign: 'sign hobbyhorse', pom: 'pompom',
};
const BY = {}; for (const k in MAP) for (const id of MAP[k].split(' ')) BY[id] = G[k];
export const GRIPS = G;
export function gripFor(id) { return BY[id] || (/sword|blade|knife|dagger/.test(id) ? G.blade : /staff|spear|pole/.test(id) ? G.pole : /cup|glass|mug/.test(id) ? G.cup : G.small); }
export { Q as gripQ };
