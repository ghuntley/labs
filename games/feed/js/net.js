// Wire format for the shared feednet. Mirrors services/realtime/feed.mjs.
export const MODE = 'feednet-v1';
export const BOARDS = { scene: 'scene-v1', rush: 'rush-v1' };
export const NET = { seats: 6, lim: 99999, goal: 40, cats: 5, maxCount: 1_000_000, maxScene: 255, rush: 200 };
export const ACT = { idle: 0, move: 1, talk: 2, air: 3, dance: 4, down: 5 };
export const EV = { wave: 0, buy: 1, crash: 2 };
export const COUNTERS = ['d', 'c', 'k', 'b', 'n'];
export const GROUP = [
  { kicker: 'Group buy', title: 'Flash sale!', verb: 'Join in', won: 'Group discount unlocked', lost: 'The sale ended without you' },
  { kicker: 'Feed outage', title: 'Reboot together', verb: 'Reboot', won: 'The feed is back', lost: 'The outage drags on' },
];

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
export function actOf(g) {
  if (g.failed) return ACT.down;
  if (g.talk || g.choice) return ACT.talk;
  const k = g.live?.k;
  if (k === 'fly' || (k === 'bounce' && !g.p.ground)) return ACT.air;
  if (k === 'dance') return ACT.dance;
  return g.p.speed > 0.5 ? ACT.move : ACT.idle;
}
export function encode(g, scene, n) {
  const p = g.p, L = NET.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const s = { s: ci(scene, 0, NET.maxScene), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), g: ci(g.progress * 100, 0, 100) };
  for (const k of [...COUNTERS, 'o']) s[k] = ci(n[k], 0, NET.maxCount);
  s.t = ci(n.t, 0, NET.cats - 1);
  return s;
}
export const decode = s => ({ scene: s.s, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100 });
