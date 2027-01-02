// Wire format for the shared pilgrimage. Mirrors services/realtime/hyperion.mjs.
export const MODE = 'pilgrimage-v1';
export const NET = { seats: 7, lim: 99999, goal: 40, maxCount: 1_000_000, maxScene: 255 };
export const ACT = { idle: 0, move: 1, strike: 2, roll: 3, down: 4, talk: 5, aim: 6, crouch: 7 };
export const EV = { blow: 0, kill: 1 };

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export function actOf(g) {
  const p = g.p;
  if (g.failed) return ACT.down;
  if (g.talk) return ACT.talk;
  if (g.mode === 'flight') return g.evade > 0 ? ACT.roll : g.boosting ? ACT.strike : ACT.move;
  if (p.act === 'roll') return ACT.roll;
  if (p.act === 'strike') return ACT.strike;
  if (p.aimT > 0) return ACT.aim;
  if (p.crouch) return ACT.crouch;
  return p.speed > 0.5 ? ACT.move : ACT.idle;
}
export function encode(g, scene, n) {
  const p = g.p, L = NET.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const c = v => ci(v, 0, NET.maxCount);
  return { s: ci(scene, 0, NET.maxScene), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), g: ci(g.progress * 100, 0, 100), d: c(n.d), c: c(n.c), k: c(n.k), o: c(n.o) };
}
export const decode = s => ({ scene: s.s, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100 });
