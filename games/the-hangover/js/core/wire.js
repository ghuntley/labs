// What travels between players in a live pack. Mirrors services/realtime/the-hangover.mjs.
import { CHAPTERS } from './chapters.js';
import { PEOPLE } from './catalog.js';
import { hash } from './math.js';

export const MODE = 'pack-v1', BOARD = 'chapter-v1', SIDE_BOARD = 'side-v1';
export const NET = { seats: 4, maxScene: 511, sideBase: 400, lim: 99999, pot: 24, streakMs: 20000, backMs: 12000, betEveryMs: 90000, betMs: 45000, finds: 48, maxCount: 1e6, maxScore: 20000 };
export const ACT = { idle: 0, walk: 1, run: 2, talk: 3, busy: 4, drive: 5, away: 6, down: 7 };
export const GESTURES = ['wave', 'fist_pump', 'laugh', 'point'];
export const CAST = Object.keys(PEOPLE);
export const NICKS = ['Ace', 'Deuce', 'Jackpot', 'Lucky', 'Snake Eyes', 'High Roller', 'Maverick', 'Chip'];

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const dm = v => ci(v * 10, -NET.lim, NET.lim);
const n31 = s => hash(s) & 0x7fffffff;

export const findId = key => n31(key);
export const placeId = (id, variant = '') => hash(`${id}/${variant}`) & 0xffff;
export function sceneId(chapter, index, sides = []) {
  const c = CHAPTERS.findIndex(k => k.id === chapter);
  if (c >= 0) return c * 16 + ci(index, 0, 15);
  const s = sides.indexOf(chapter);
  return s >= 0 ? Math.min(NET.maxScene - 1, NET.sideBase + s * 16 + ci(index, 0, 15)) : NET.maxScene;
}
export function sceneOf(s, sides = []) {
  if (s < CHAPTERS.length * 16) return { chapter: CHAPTERS[s >> 4].id, index: s & 15 };
  const side = sides[(s - NET.sideBase) >> 4];
  return s >= NET.sideBase && s < NET.maxScene && side ? { chapter: side, index: s & 15 } : null;
}
export const nick = (seat, name) => `${NICKS[(Math.max(1, seat) - 1) % NICKS.length]} ${String(name || '').replace(/^Guest-/, '').slice(0, 4)}`.trim();

export function actOf(g) {
  if (g.state === 'failed') return ACT.down;
  const a = g.me;
  if (g.state !== 'play' || g.loading || !a || !a.visible) return ACT.away;
  if (a.ride) return a.ride.host.vehicle ? ACT.drive : ACT.away;
  if (g.cine || a.fixed) return ACT.talk;
  if (g.ui.game && !g.free) return ACT.busy;
  if (!g.free) return ACT.talk;
  return a.speed > 3.8 ? ACT.run : a.speed > 0.3 ? ACT.walk : ACT.idle;
}
export const roaming = act => act <= ACT.run;

export function encode(p, n) {
  const turn = ((p.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return {
    s: ci(p.scene, 0, NET.maxScene), p: ci(p.place, 0, 65535), w: ci(Math.max(0, CAST.indexOf(p.who)), 0, 63),
    x: dm(p.pos[0]), y: dm(p.pos[1]), z: dm(p.pos[2]), r: ci(turn * 100, 0, 628), a: ci(p.act, 0, 7),
    f: ci(n.f ?? p.scene, 0, NET.maxScene), h: (n.h || []).slice(-3), d: ci(n.d, 0, NET.maxCount), c: ci(n.c, 0, NET.maxCount), k: ci(n.k, 0, NET.maxCount),
  };
}
export const decode = s => ({ scene: s.s, place: s.p, who: CAST[s.w] || 'man', pos: [s.x / 10, s.y / 10, s.z / 10], heading: s.r / 100, act: s.a });
export const gesture = (n, k, pos = [0, 0, 0]) => ({ n, k, x: dm(pos[0]), z: dm(pos[2]) });
