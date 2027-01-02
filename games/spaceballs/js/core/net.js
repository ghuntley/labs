// Wire format of the live studio audience. Mirrors services/realtime/spaceballs.mjs.
import { hashStr } from './util.js';
export const MODE = 'audience-v1', BOARD = 'boxoffice-v1';
export const NET = { seats: 8, lim: 99999, goal: 30, max: 1_000_000, cheerS: 6.5 };
export const ACT = { away: 0, idle: 1, move: 2, run: 3, act: 4, down: 5 };
export const EV = { perfect: 0, wave: 1, jump: 2, laugh: 3 };
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
export const setKey = g => (g.setId ? hashStr(g.setId + '|' + (g.set?.variant || '')) & 65535 : 0);
export function actOf(g) {
  const p = g.player;
  if (!p || g.cutscene || !p.visible || g.set?.floor === null || p.attach) return ACT.away;
  if (g.failed) return ACT.down;
  if (p.act) return ACT.act;
  return p.speed > 3 ? ACT.run : p.speed > 0.4 ? ACT.move : ACT.idle;
}
export function encode(g, n) {
  const p = g.player || { x: 0, y: 0, z: 0, yaw: 0 }, L = NET.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), c = v => ci(v, 0, NET.max);
  return { c: ci(g.ch.i, 0, 63), m: setKey(g), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), j: c(n.j), w: c(n.w), h: c(n.h), b: c(n.b), o: c(n.o) };
}
export const decode = s => ({ ch: s.c, set: s.m, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a });
