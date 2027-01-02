// Wire formats for the three live worlds. Mirrors services/realtime/enders-game.mjs.
export const MODE = 'school-v1';
export const MODES = { school: MODE, skirmish: 'skirmish-v1', jeesh: 'jeesh-v1' };
export const NET = { seats: 8, lim: 99999, goal: 30, maxCount: 1_000_000, maxScene: 119, matchSeats: 8, matchS: 150, toWin: 25, bots: 6, jeeshSeats: 4, waves: 5, groups: 6 };
export const ACT = { idle: 0, move: 1, talk: 2, play: 3 };
export const EV = { aid: 0, wave: 1 };
export const LAYOUTS = ['grid', 'scatter', 'few', 'maze'];
const PEER = [0x70e0c0, 0xffa0d0, 0xa0b0ff, 0xffd070, 0xb0f080, 0xff9070, 0x80d8ff, 0xe0b0ff];
export const peerColor = id => PEER[(id || 0) % PEER.length];

export const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
export const cnt = v => ci(v, 0, NET.maxCount);
const yaw100 = yaw => ci((((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 100, 0, 628);

export const actOf = g => (g.talk ? ACT.talk : g.game ? ACT.play : g.p.speed > 0.5 ? ACT.move : ACT.idle);
export function encode(g, scene, n) {
  const p = g.p, L = NET.lim;
  return { s: ci(scene, 0, NET.maxScene), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: yaw100(p.yaw), a: actOf(g), g: ci(g.progress * 100, 0, 100), d: cnt(n.d), c: cnt(n.c), k: cnt(n.k), o: cnt(n.o) };
}
export const decode = s => ({ scene: s.s, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100 });

// Several small fields in one safe integer. widths are the number of values each field can take.
export const pack = (vals, widths) => vals.reduce((acc, v, i) => acc * widths[i] + ci(v, 0, widths[i] - 1), 0);
export function unpack(n, widths) { const o = []; for (let i = widths.length - 1; i >= 0; i--) { o[i] = n % widths[i]; n = Math.floor(n / widths[i]); } return o; }

// A bot: position in 0.4 m steps, heading, and what it is doing (0 idle, 1 frozen, 2 absent, 3+ firing at slot n-3).
const BW = [128, 128, 160, 32, 32];
export const packBot = (x, y, z, yaw, st) => pack([(x + 25) * 2.5, (y + 25) * 2.5, (z + 32) * 2.5, ((((yaw / (Math.PI * 2)) % 1) + 1) % 1) * 32 % 32, st], BW);
export function unpackBot(n) { const [x, y, z, r, st] = unpack(n, BW); return { x: x / 2.5 - 25, y: y / 2.5 - 25, z: z / 2.5 - 32, yaw: r / 32 * Math.PI * 2, st }; }

export const FLAG = { fire: 1, out: 2, shield: 4, spin: 8 };
export function encodeMatch(G, n) {
  const m = G.me, t = G.firing && G.lock ? (G.lock.seat || (G.lock.bot !== undefined ? -(G.lock.bot + 1) : 0)) : 0;
  return { m: cnt(n.m), x: ci(m.x * 10, -400, 400), y: ci(m.y * 10, -400, 400), z: ci(m.z * 10, -400, 400), r: yaw100(G.yaw), p: ci(G.pitch * 100, -160, 160), h: ci(m.hp * 100, 0, 100),
    f: (G.firing ? 1 : 0) | (m.out ? 2 : 0) | (G.shield ? 4 : 0) | (G.spinT > 0 ? 8 : 0), t: ci(t, -8, 1e9), d: cnt(n.d), b: ci(n.b, 0, 1e9), i: cnt(n.i), j: cnt(n.j), c: ci(n.c, 0, 1e9), o: (n.o || []).slice(0, 8) };
}
export const decodeMatch = s => ({ scene: s.m, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, pitch: s.p / 100, hp: s.h / 100, f: s.f, t: s.t, o: s.o, a: 3, g: 0 });

// A squadron or an enemy group: position in half metres, ships left, a tag and an id.
const FW = [256, 256, 64, 16, 64];
export const packGroup = (x, z, n, tag, id = 0) => pack([(x + 64) * 2, (z + 64) * 2, n, tag, id % 64], FW);
export function unpackGroup(v) { const [x, z, n, tag, id] = unpack(v, FW); return { x: x / 2 - 64, z: z / 2 - 64, n, tag, id }; }
const half = v => ci(v * 10, -700, 700);
export const encodeJeesh = n => ({ m: cnt(n.m), q: ci(n.q, 0, 3), x: half(n.x), z: half(n.z), t: ci(n.t, 0, 255), n: cnt(n.n), f: cnt(n.f), s: cnt(n.s), d: cnt(n.d), u: half(n.u), v: half(n.v), w: ci(n.w, 0, NET.waves + 1), e: ci(n.e, 0, 2), o: (n.o || []).slice(0, 10) });
export const decodeJeesh = s => ({ scene: s.m, x: s.x / 10, y: 0, z: s.z / 10, yaw: 0, a: 3, g: 0, raw: s });
