// Wire format for the shared company. Mirrors services/realtime/howling-dark.mjs.
import { PLACES } from './places.js';

export const MODE = 'company-v1';
export const NET = { seats: 8, lim: 9999, goal: 40, maxCount: 1_000_000, maxChapter: 127, maxPlace: 127 };
export const ACT = { idle: 0, move: 1, strike: 2, roll: 3, down: 4, talk: 5, crouch: 6 };
export const EV = { blow: 0, kill: 1 };
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export function actOf(g) {
  const p = g.p;
  if (g.failed) return ACT.down;
  if (g.talk) return ACT.talk;
  if (p.act === 'roll') return ACT.roll;
  if (p.act === 'strike' || p.act === 'shoot' || p.act === 'parry') return ACT.strike;
  if (p.crouch) return ACT.crouch;
  return p.speed > 0.5 ? ACT.move : ACT.idle;
}
export const placeOf = g => Math.max(0, PLACES.indexOf(g.L.id));
export function encode(g, n) {
  const p = g.p, L = NET.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const c = v => ci(v, 0, NET.maxCount);
  return { s: ci(g.ch.i, 0, NET.maxChapter), l: ci(placeOf(g), 0, NET.maxPlace), x: ci(p.x * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), g: ci(g.progress * 100, 0, 100), d: c(n.d), c: c(n.c), k: c(n.k), o: c(n.o) };
}
export const decode = s => ({ scene: s.s, place: s.l, x: s.x / 10, y: 0, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100 });
