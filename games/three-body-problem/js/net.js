// Wire format for the shared observatory. Mirrors services/realtime/three-body-problem.mjs.
export const MODE = 'observatory-v1';
export const NET = { seats: 8, lim: 99999, goal: 30, maxCount: 100_000, maxScene: 127, maxChoice: 96 };
export const ACT = { idle: 0, move: 1, talk: 2, use: 3, down: 4, choose: 5 };
export const SOLVED = 32;

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export function actOf(g) {
  if (g.failed) return ACT.down;
  if (g.line) return ACT.talk;
  const m = g.beat?.mode;
  if (m === 'menu' || m === 'code') return ACT.choose;
  if (m === 'act' || m === 'play' || m === 'aim' || m === 'hold') return ACT.use;
  return g.p.speed > 0.5 ? ACT.move : ACT.idle;
}
export const vote = (n, i) => (n >= 0 && n < NET.maxChoice && i >= 0 && i < 8 ? 1 + n * 8 + i : 0);
export const unvote = v => ({ n: (v - 1) >> 3, i: (v - 1) & 7 });
// What observers other than `me` chose at decision n.
export const votesAt = (w, n, me) => (w?.votes || []).filter(q => q[0] !== me).map(q => ({ seat: q[0], ...unvote(q[1]) })).filter(q => q.n === n);

export function encode(g, scene, n) {
  const p = g.p, L = NET.lim, yaw = ((p.a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const c = v => ci(v, 0, NET.maxCount);
  return { s: ci(scene, 0, NET.maxScene), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), g: ci(g.progress * 100, 0, 100), d: c(n.d), c: c(n.c), k: c(n.k), o: c(n.o), v: ci(n.v, 0, NET.maxChoice * 8) };
}
export const decode = s => ({ scene: s.s, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100 });
