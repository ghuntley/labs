// Wire format for the shared system. Mirrors services/realtime/live-free-or-die.mjs.
export const MODE = 'troy-v1', FREE_BOARD = 'frontier-v1';
export const NET = { seats: 6, lim: 99999, goal: 40, maxCount: 1_000_000, maxPlace: 255 };
export const EV = { deed: 0, cheer: 1 };
// Places: 0..127 a scene's story, 128..254 a mission, 255 the Open Frontier.
export const FREE = 255, placeOf = (scene, mission = -1) => (mission >= 0 ? 128 + mission : scene);
const PEER = [[0.4, 0.9, 0.8], [1, 0.6, 0.8], [0.65, 0.7, 1], [1, 0.8, 0.45], [0.7, 0.95, 0.5], [1, 0.6, 0.45]];
export const peerColor = id => PEER[(id || 0) % PEER.length];
export const css = c => `rgb(${c.map(v => Math.round(v * 255)).join(',')})`;

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
// src: { pose(), progress, beams, firing }
export function encode(src, place, n) {
  const p = src.pose(), L = NET.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const c = v => ci(v, 0, NET.maxCount);
  return { s: ci(place, 0, NET.maxPlace), x: ci(p.x, -L, L), y: ci(p.y, -L, L), z: ci(p.z, -L, L), r: ci(yaw * 100, 0, 628), g: ci(src.progress * 100, 0, 100), b: ci(src.beams || 0, 0, 63) + (src.firing ? 64 : 0), d: c(n.d), c: c(n.c), k: c(n.k), o: c(n.o) };
}
export const decode = s => ({ place: s.s, x: s.x, y: s.y, z: s.z, yaw: s.r / 100, g: s.g / 100, b: s.b & 63, firing: s.b >= 64 });
