// Wire format for the shared improbability field. Mirrors services/realtime/hitchhikers-guide.mjs.
export const MODE = 'hitch-v1';
export const NET = { seats: 6, lim: 99999, goal: 42, maxCount: 1_000_000, maxScene: 89 };
export const ACT = { idle: 0, move: 1, talk: 2, play: 3 };
export const EV = { aid: 0, wave: 1 };
const PEER = [0x70e0c0, 0xffa0d0, 0xa0b0ff, 0xffd070, 0xb0f080, 0xff9070];
export const peerColor = id => PEER[(id || 0) % PEER.length];

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export const actOf = g => (g.talk ? ACT.talk : g.game ? ACT.play : g.p.speed > 0.5 ? ACT.move : ACT.idle);
export function encode(g, scene, n) {
  const p = g.p, L = NET.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const c = v => ci(v, 0, NET.maxCount);
  return { s: ci(scene, 0, NET.maxScene), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), g: ci(g.progress * 100, 0, 100), d: c(n.d), c: c(n.c), k: c(n.k), o: c(n.o) };
}
export const decode = s => ({ scene: s.s, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100 });
