// Wire formats for the two live worlds. Shared with services/realtime/trainspotting.mjs, so no imports.
export const MODE = 'crew-v1', LIVE = 'fives-v1';
export const NET = { crew: 6, fives: 8, lim: 99999, max: 1_000_000, goal: 24, boostMs: 30000, aidMs: 12000, shoutEveryMs: 100000, shoutMs: 15000, matchSec: 120 };
export const ACT = { idle: 0, move: 1, sneak: 2, talk: 3, game: 4, hidden: 5, down: 6 };
export const CMD = { none: 0, kick: 1, pass: 2, tackle: 3 };

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const dm = v => ci(v * 10, -NET.lim, NET.lim), cm = v => ci(v * 100, -2000, 2000), cnt = v => ci(v, 0, NET.max);
const ang = r => ci((((r % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 100, 0, 628);
export const hashSet = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 65521; return h; };

// crew: c chapter, s scene, w set, x y z r a pose, d deeds, f scenes cleared, k help given, o shout answered
const CREW = ['c', 's', 'w', 'x', 'y', 'z', 'r', 'a', 'd', 'f', 'k', 'o'];
export const encodeCrew = (g, n) => ({ c: ci(g.ch, 0, 63), s: ci(g.sc, 0, 255), w: ci(g.set, 0, 65535), x: dm(g.x), y: dm(g.y), z: dm(g.z), r: ang(g.ry), a: ci(g.act, 0, 7), d: cnt(n.d), f: cnt(n.f), k: cnt(n.k), o: cnt(n.o) });
export const decodeCrew = s => ({ ch: s.c, sc: s.s, set: s.w, x: s.x / 10, y: s.y / 10, z: s.z / 10, ry: s.r / 100, act: s.a });
const up = (s, p, k) => int(s[k], p ? p[k] : 0, NET.max);
export const validCrew = (s, p) => exact(s, CREW) && int(s.c, 0, 63) && int(s.s, 0, 255) && int(s.w, 0, 65535) && int(s.x, -NET.lim, NET.lim) && int(s.y, -NET.lim, NET.lim) && int(s.z, -NET.lim, NET.lim) &&
  int(s.r, 0, 628) && int(s.a, 0, 7) && up(s, p, 'd') && up(s, p, 'f') && up(s, p, 'k') && int(s.o, 0, NET.max);

// fives: pose, v speed, w warp seen, n command counter, k command, i j direction, p power
const FIVES = ['x', 'z', 'r', 'v', 'w', 'n', 'k', 'i', 'j', 'p'];
export const encodeFives = (c, n, cmd = {}) => ({ x: cm(c.x), z: cm(c.z), r: ang(c.ry), v: ci(c.speed * 10, 0, 120), w: ci(c.warp, 0, 999), n: cnt(n), k: ci(cmd.k, 0, 3), i: ci((cmd.kx || 0) * 100, -100, 100), j: ci((cmd.kz || 0) * 100, -100, 100), p: ci((cmd.power || 0) * 100, 0, 100) });
export const validFives = (s, p) => exact(s, FIVES) && int(s.x, -2000, 2000) && int(s.z, -2000, 2000) && int(s.r, 0, 628) && int(s.v, 0, 120) && int(s.w, 0, 999) && up(s, p, 'n') && int(s.k, 0, 3) && int(s.i, -100, 100) && int(s.j, -100, 100) && int(s.p, 0, 100);
export function decodeFives(s, prev) {
  const c = { x: s.x / 100, z: s.z / 100, ry: s.r / 100, speed: s.v / 10, warp: s.w };
  if (s.n > (prev ? prev.n : 0) && s.k) Object.assign(c, { kick: s.k === CMD.kick, pass: s.k === CMD.pass, tackle: s.k === CMD.tackle, kx: s.i / 100, kz: s.j / 100, power: s.p / 100 });
  return c;
}
export const validEvent = (e, p) => exact(e, ['n', 'k']) && int(e.n, (p?.n ?? 0) + 1, 1e9) && int(e.k, 0, 3);

export const crewName = name => `Mate ${String(name || '').replace(/^Guest-/, '').slice(0, 4)}`.trim();
