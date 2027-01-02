// Wire format for the pack. Mirrors services/realtime/red-rising.mjs.
export const MODE = 'pack-v1';
export const BOARDS = { scene: 'scene-v1', cross: 'siege-v1' };
export const NET = { seats: 6, lim: 99999, goal: 40, maxCount: 1_000_000, maxScene: 255, crossing: 200 };
export const ACT = { idle: 0, move: 1, talk: 2, ride: 3, fight: 4, down: 5, air: 6, strike: 7 };
export const EV = { fury: 0, fell: 1, made: 2 };
export const COUNTERS = ['d', 'c', 'k', 'f'];

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
export function actOf(g) {
  const m = g.mode, p = g.p;
  if (g.failed) return ACT.down;
  if (g.talk || g.choice) return ACT.talk;
  if (p.horse) return ACT.ride;
  if (p.air || (g.L.course && g.L.course.axis !== 'ground')) return ACT.air;
  if (m?.k === 'fight') return p.act === 'strike' ? ACT.strike : ACT.fight;
  return p.speed > 0.5 ? ACT.move : ACT.idle;
}
// Which ground of a scene the player stands on: 0 for its own, then one per course.
export function phaseOf(g) {
  if (!g.L.course) return 0;
  let n = 0;
  for (const s of g.scene.steps) if (s.t === 'play' && s.k === 'run') { n++; if (s.course === g.L.course.id) return n; }
  return n;
}
export function encode(g, scene, n) {
  const p = g.p, L = NET.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const s = { s: ci(scene, 0, NET.maxScene), h: ci(phaseOf(g), 0, 15), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), g: ci(g.progress * 100, 0, 100) };
  for (const k of [...COUNTERS, 'o']) s[k] = ci(n[k], 0, NET.maxCount);
  return s;
}
export const decode = s => ({ scene: s.s, h: s.h, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100 });
