// Wire format for shared travel. Mirrors services/realtime/left-hand-of-darkness.mjs.
export const MODE = 'winter-v1';
export const BOARDS = { scene: 'scene-v1', cross: 'crossing-v1' };
export const NET = { seats: 6, lim: 99999, goal: 40, cache: 12, maxCount: 1_000_000, maxScene: 255, crossing: 200 };
export const ACT = { idle: 0, move: 1, talk: 2, ski: 3, kneel: 4, down: 5 };
export const EV = { call: 0, fell: 1, made: 2 };
export const COUNTERS = ['d', 'c', 'k', 'p', 'u'];

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
export function actOf(g) {
  if (g.failed) return ACT.down;
  if (g.talk || g.choice) return ACT.talk;
  if (g.mode?.k === 'ski') return ACT.ski;
  if (g.mode?.camp || g.p.pose === 'kneel') return ACT.kneel;
  return g.p.speed > 0.5 ? ACT.move : ACT.idle;
}
export function encode(g, scene, n) {
  const p = g.p, L = NET.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const s = { s: ci(scene, 0, NET.maxScene), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), g: ci(g.progress * 100, 0, 100) };
  for (const k of [...COUNTERS, 'o']) s[k] = ci(n[k], 0, NET.maxCount);
  return s;
}
export const decode = s => ({ scene: s.s, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100 });
