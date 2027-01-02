// Wire format for abiding-v1. Mirrors services/realtime/big-lebowski.mjs.
export const MODE = 'abiding-v1';
export const NET = { seats: 6, lim: 99999, goal: 24, max: 1000000 };
export const ACT = { idle: 0, move: 1, talk: 2, act: 3, hidden: 4 };
export const EV = { wave: 0, cheer: 1, shrug: 2 };
export const BUDDIES = ['donny', 'walter', 'smokey', 'marty', 'bowler2', 'brandt'];
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const dm = v => ci(v * 10, -NET.lim, NET.lim), c = v => ci(v, 0, NET.max);
export const sceneKey = (ch, sc) => ch * 64 + sc;
export const actOf = g => (g.mode !== 'play' || g.me.hidden || g.me.ride ? ACT.hidden : g.talking || g.ask ? ACT.talk : g.game ? ACT.act : g.me.b.speed > 0.3 ? ACT.move : ACT.idle);
export function encode(g, n) {
  const b = g.me.b, T2 = Math.PI * 2;
  return { s: ci(sceneKey(g.ch.i, g.si), 0, 4095), i: ci(g.markAt + 1, 0, 255), m: g.free ? ci(g.used, 0, 65535) : 0, x: dm(b.x), y: dm(b.y), z: dm(b.z), r: ci(((b.ry % T2) + T2) % T2 * 100, 0, 628), a: actOf(g), d: c(n.d), c: c(n.c), k: c(n.k), o: c(n.o) };
}
export const decode = s => ({ scene: s.s, ch: Math.floor(s.s / 64), sc: s.s % 64, mark: s.i, mask: s.m, x: s.x / 10, y: s.y / 10, z: s.z / 10, ry: s.r / 100, act: s.a });
export const buddyName = name => String(name || 'Guest').slice(0, 24);
