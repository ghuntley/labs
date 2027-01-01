// Projection of one side's knowledge, plus the compact order codec.
// Offline play and the online referee both feed the client through project().
import { R } from './rules.js';
import { UNITS, POWERS, BUILDINGS } from './data.js';
import { N } from './map.js';
import { FOG, O_IDLE, O_HOLD } from './sim.js';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const IDX = Object.fromEntries([...A].map((c, i) => [c, i]));
const q = v => Math.round(v * 10);
const enc2 = v => { v = Math.max(0, Math.min(4095, Math.round(v))); return A[v >> 6] + A[v & 63]; };
const dec2 = (s, i) => (IDX[s[i]] << 6) | IDX[s[i + 1]];
const enc1 = v => A[Math.max(0, Math.min(63, Math.round(v)))];

// ---------- orders ----------
export const OPS = ['move', 'attack', 'gather', 'stop', 'hold', 'retreat', 'build', 'scrap', 'train', 'cancel', 'rally', 'auto', 'steward', 'power', 'doctrine', 'surrender', 'research'];
const WITH_UNITS = new Set(['move', 'attack', 'gather', 'stop', 'hold', 'retreat']);

function mask(slots) {
  const bits = new Array(16).fill(0);
  for (const s of slots) if (s >= 0 && s < R.maxUnits) bits[(s / 6) | 0] |= 1 << (s % 6);
  return bits.map(b => A[b]).join('').replace(/A+$/, '') || 'A';
}
function unmask(m) {
  const out = [];
  for (let i = 0; i < m.length; i++) for (let b = 0; b < 6; b++) if (IDX[m[i]] & (1 << b)) out.push(i * 6 + b);
  return out;
}
const n36 = v => Math.max(0, Math.round(v || 0)).toString(36);
const pos = v => n36(Math.max(0, Math.min(N * 10, v * 10)));

export function encodeCmd(c) {
  const f = [OPS.indexOf(c.t).toString(36)];
  if (WITH_UNITS.has(c.t)) f.push(mask(c.u || []));
  switch (c.t) {
    case 'move': f.push(pos(c.x), pos(c.z), n36((c.a ? 1 : 0) | (c.q ? 2 : 0))); break;
    case 'attack': f.push(n36(c.id), c.q ? '1' : '0'); break;
    case 'gather': case 'scrap': f.push(n36(c.id)); break;
    case 'build': f.push(n36(c.b), pos(c.x), pos(c.z)); break;
    case 'train': f.push(n36(c.r), n36(c.id)); break;
    case 'cancel': f.push(n36(c.id), n36(c.i ?? 9)); break;
    case 'rally': f.push(n36(c.id), pos(c.x), pos(c.z)); break;
    case 'auto': f.push(n36(c.r), c.on ? '1' : '0'); break;
    case 'steward': f.push(n36(c.v)); break;
    case 'power': f.push(n36(c.p), pos(c.x), pos(c.z), pos(c.x2 ?? c.x), pos(c.z2 ?? c.z)); break;
    case 'doctrine': case 'research': f.push(n36(c.i)); break;
  }
  return f.join('.');
}
const ARITY = { move: 3, attack: 2, gather: 1, stop: 0, hold: 0, retreat: 0, build: 3, scrap: 1, train: 2, cancel: 2, rally: 3, auto: 2, steward: 1, power: 5, doctrine: 1, surrender: 0, research: 1 };

export function decodeCmd(s) {
  if (typeof s !== 'string' || s.length > 60) return null;
  const f = s.split('.');
  if (!/^[0-9a-g]$/.test(f[0])) return null;
  const t = OPS[parseInt(f[0], 36)];
  let i = 1; const c = { t };
  if (WITH_UNITS.has(t)) {
    if (!/^[A-Za-z0-9_-]{1,16}$/.test(f[1] || '')) return null;
    c.u = unmask(f[1]); i = 2;
  }
  if (f.length - i !== ARITY[t]) return null;
  const v = [];
  for (; i < f.length; i++) { if (!/^[0-9a-z]{1,5}$/.test(f[i])) return null; v.push(parseInt(f[i], 36)); }
  const P = k => v[k] <= N * 10, p = k => v[k] / 10;
  switch (t) {
    case 'move': if (!P(0) || !P(1) || v[2] > 3) return null; Object.assign(c, { x: p(0), z: p(1), a: !!(v[2] & 1), q: !!(v[2] & 2) }); break;
    case 'attack': if (v[1] > 1) return null; Object.assign(c, { id: v[0], q: !!v[1] }); break;
    case 'gather': if (v[0] > 15) return null; c.id = v[0]; break;
    case 'scrap': c.id = v[0]; break;
    case 'build': if (v[0] < 1 || v[0] >= BUILDINGS.length || !P(1) || !P(2)) return null; Object.assign(c, { b: v[0], x: p(1), z: p(2) }); break;
    case 'train': if (v[0] > 5) return null; Object.assign(c, { r: v[0], id: v[1] }); break;
    case 'cancel': if (v[1] > 9) return null; Object.assign(c, { id: v[0], i: v[1] }); break;
    case 'rally': if (!P(1) || !P(2)) return null; Object.assign(c, { id: v[0], x: p(1), z: p(2) }); break;
    case 'auto': if (v[0] < 1 || v[0] > 5 || v[1] > 1) return null; Object.assign(c, { r: v[0], on: v[1] }); break;
    case 'steward': if (v[0] > 2) return null; c.v = v[0]; break;
    case 'power': if (v[0] > 3 || !P(1) || !P(2) || !P(3) || !P(4)) return null; Object.assign(c, { p: v[0], x: p(1), z: p(2), x2: p(3), z2: p(4) }); break;
    case 'doctrine': if (v[0] > 2) return null; c.i = v[0]; break;
    case 'research': if (v[0] > 1) return null; c.i = v[0]; break;
  }
  return c;
}

export const MAX_BATCH = 8;
// { n: number of the last order in c, f: faction 0-3 (3 random), s: steward, c: orders joined by ',' }
export function validPacket(m) {
  if (m === null || typeof m !== 'object' || Array.isArray(m)) return false;
  const keys = Object.keys(m);
  if (keys.length !== 4 || !['n', 'f', 's', 'c'].every(k => Object.hasOwn(m, k))) return false;
  if (!Number.isSafeInteger(m.n) || m.n < 0 || m.n > 1e7 || !Number.isInteger(m.f) || m.f < 0 || m.f > 3 || !Number.isInteger(m.s) || m.s < 0 || m.s > 2) return false;
  if (typeof m.c !== 'string' || m.c.length > 200) return false;
  if (m.c === '') return true;
  const list = m.c.split(',');
  return list.length <= MAX_BATCH && list.length <= m.n && list.every(s => decodeCmd(s) !== null);
}

// ---------- events ----------
export const EVENTS = ['atk', 'die', 'razed', 'place', 'built', 'scrap', 'trained', 'cast', 'impact', 'sunk', 'wind', 'rank', 'chain', 'loot', 'dry', 'capped', 'lost', 'tide', 'offer', 'doctrine', 'end', 'upgrade'];
const REASONS = ['citadel', 'dominion', 'time', 'surrender'];
const PRIVATE = new Set(['place', 'built', 'trained', 'offer', 'scrap', 'dry', 'upgrade']);
const PUBLIC = new Set(['wind', 'capped', 'lost', 'tide', 'end', 'doctrine']);

export function packEvent(sim, side, e) {
  const code = EVENTS.indexOf(e.e);
  if (code < 0) return null;
  if (e.side !== side && !sim.reveal) {
    if (PRIVATE.has(e.e)) return null;
    if (!PUBLIC.has(e.e)) {
      let vis = sim.visible(side, e.x, e.z);
      if (!vis && e.e === 'atk') { const s = sim.byId.get(e.id); vis = !!s && sim.visible(side, s.x, s.z); }
      if (!vis && e.x2 !== undefined) vis = sim.visible(side, e.x2, e.z2);
      if (!vis) return null;
    }
  }
  const k = e.e === 'end' ? REASONS.indexOf(e.k) : (e.k || 0);
  const out = [code, e.side, k, q(e.x || 0), q(e.z || 0), e.id || 0];
  if (e.e === 'atk') out.push(e.to);
  else if (e.e === 'loot') out.push(e.c);
  else if (e.x2 !== undefined) out.push(q(e.x2), q(e.z2));
  return out;
}
export function unpackEvent(a) {
  const e = { e: EVENTS[a[0]], side: a[1], k: a[2], x: a[3] / 10, z: a[4] / 10, id: a[5] };
  if (e.e === 'atk') e.to = a[6];
  else if (e.e === 'loot') e.c = a[6];
  else if (a.length > 7) { e.x2 = a[6] / 10; e.z2 = a[7] / 10; }
  if (e.e === 'end') e.k = REASONS[a[2]];
  return e;
}

// ---------- snapshot ----------
export const F_MOVE = 1, F_FIGHT = 2, F_CARRY = 4, F_IDLE = 8, F_SLOW = 16, F_HASTE = 32;
const ULEN = 16;

function packFog(vis) {
  // run lengths over the visibility grid
  let out = '', cur = 0, run = 0;
  const flush = () => { while (run >= 63) { out += A[63]; run -= 63; } out += A[run]; };
  for (let i = 0; i < vis.length; i++) { if (vis[i] === cur) run++; else { flush(); cur = vis[i]; run = 1; } }
  flush();
  return out;
}
function unpackFog(s, vis) {
  let i = 0, cur = 0;
  for (let k = 0; k < s.length; k++) { const r = IDX[s[k]]; vis.fill(cur, i, i + r); i += r; if (r < 63) cur ^= 1; }
}

export function project(sim, side, events = []) {
  const S = sim.sides[side], E = sim.sides[1 - side];
  const over = sim.winner >= 0;
  let u = '';
  const tg = [];
  for (const o of sim.units) {
    const mine = o.side === side;
    if (!mine && !over && !sim.canSee(side, o)) continue;
    let fl = 0;
    if (o.moving) fl |= F_MOVE;
    if (sim.t - o.atkT < Math.max(0.5, o.def.cd + 0.2) && (o.tgt || o.role === 0)) fl |= F_FIGHT;
    if (o.carry > 0) fl |= F_CARRY;
    if (mine && (o.o.k === O_IDLE || o.o.k === O_HOLD) && !o.tgt) fl |= F_IDLE;
    if (o.slow > 0) fl |= F_SLOW;
    if (o.haste > 0) fl |= F_HASTE;
    const ang = ((Math.round(o.face / (Math.PI * 2) * 64) % 64) + 64) % 64;
    u += enc2(o.id >> 12) + enc2(o.id & 4095) + enc1(o.side * 8 + o.role) + enc2(o.x * 40) + enc2(o.z * 40) +
      enc1(Math.max(1, Math.ceil(o.hp / o.max * 63))) + enc1(o.def.shield ? o.sh / o.def.shield * 63 : 0) + enc1(fl) + enc1(ang) +
      enc1(o.rank * 16 + (o.o.k & 15) * (mine ? 1 : 0)) + enc2(mine ? o.slot + Math.min(40, Math.round(o.max / 50)) * 100 : Math.min(40, Math.round(o.max / 50)) * 100);
    if (mine && o.tgt && o.tgt.hp > 0) tg.push(o.slot, o.tgt.id);
  }
  const b = [];
  for (const o of sim.blds) {
    const mine = o.side === side;
    if (!mine && !over && !sim.canSee(side, o)) {
      const g = S.ghosts.get(o.id);
      if (g) b.push([o.id, o.side, o.type, q(o.x), q(o.z), Math.round(g.hp * 100), 100, 1]);
      continue;
    }
    const row = [o.id, o.side, o.type, q(o.x), q(o.z), Math.max(1, Math.round(o.hp / o.max * 100)), Math.floor(o.built * 100), 0];
    if (mine) row.push(o.max, Math.round(o.prog * 100), o.queue.join(''), o.rally ? q(o.rally.x) : -1, o.rally ? q(o.rally.z) : -1, sim.t - o.hurtT < 3 ? 1 : 0);
    b.push(row);
  }
  // remembered buildings that have since fallen
  if (!over) for (const g of S.ghosts.values()) if (!sim.byId.has(g.id)) b.push([g.id, g.side, g.type, q(g.x), q(g.z), Math.round(g.hp * 100), 100, 1]);

  const snap = {
    k: sim.tick, m: sim.map.index, me: side, f: [sim.sides[0].f, sim.sides[1].f], L: sim.limit,
    w: sim.winner, why: sim.reason,
    s: [Math.floor(S.gold), Math.floor(S.aether), S.supply, S.cap, sim.queued(side), S.steward, S.auto.reduce((a, v, i) => a | (v << i), 0),
      Math.ceil(Math.max(0, S.windT)), S.wind ? 1 : 0, Math.ceil(Math.max(0, S.retreatCd))],
    cd: S.cds.map(q),
    d: [Math.floor(sim.sides[0].dom), Math.floor(sim.sides[1].dom)],
    doc: [sim.sides[0].doc, sim.sides[1].doc],
    ew: Math.ceil(Math.max(0, E.windT)),
    up: [S.up[0], S.up[1], S.res ? S.res.i : -1, S.res ? Math.round(S.res.t / S.res.time * 100) : 0],
    in: (S.intel || [0, 0, 0, 0, 0, 0]).map(Math.round),
    u, tg, b,
    sp: sim.spires.map(s => [s.owner, Math.round(s.cap * 100), s.contested ? 1 : 0]),
    ld: sim.lodes.map(l => Math.ceil(l.gold / l.max * 100)),
    z: sim.zones.filter(z => z.side === side || over || z.p !== 0 || sim.visible(side, z.x, z.z)).map(z => [z.id, z.side, z.p, q(z.x), q(z.z), q(z.x2), q(z.z2), q(z.r), Math.round(z.t * 100), q(z.dur)]),
    r: sim.roads.map(r => [r.id, r.side, q(r.x), q(r.z), q(r.x2), q(r.z2), Math.ceil(r.life)]),
    l: sim.loot.filter(l => l.cache || over || sim.visible(side, l.x, l.z)).map(l => [l.id, q(l.x), q(l.z), l.gold, l.cache ? 1 : 0]),
    fog: packFog(S.vis),
    ev: events,
  };
  if (S.rally) snap.ry = [q(S.rally.x), q(S.rally.z)];
  if (S.offer) snap.of = [...S.offer, Math.ceil(R.doctrineAutoSec - (sim.t - S.offerT))];
  if (over) snap.st = sim.sides.map(s => ({ ...s.stats, mined: Math.round(s.stats.mined), salvage: Math.round(s.stats.salvage), tl: s.timeline }));
  return snap;
}

// Decode into a reusable client-side world.
export function makeView() {
  return { tick: -1, t: 0, me: 0, units: new Map(), blds: new Map(), vis: new Uint8Array(FOG * FOG), seen: new Uint8Array(FOG * FOG), spireState: [], lodeLeft: [], zones: [], roads: [], loot: [], winner: -1 };
}
export function applySnap(v, s) {
  v.prevTick = v.tick;
  v.tick = s.k; v.t = s.k / R.tickHz; v.map = s.m; v.me = s.me; v.factions = s.f; v.limit = s.L; v.winner = s.w; v.reason = s.why;
  const [gold, aether, supply, cap, queued, steward, auto, windT, wind, retreatCd] = s.s;
  Object.assign(v, { gold, aether, supply, cap, queued, steward, windT, wind: !!wind, retreatCd });
  v.auto = [0, 1, 2, 3, 4, 5].map(i => (auto >> i) & 1);
  v.up = [s.up[0], s.up[1]]; v.res = s.up[2] >= 0 ? { i: s.up[2], p: s.up[3] / 100 } : null;
  v.cds = s.cd.map(c => c / 10); v.dom = s.d; v.docs = s.doc; v.doc = s.doc[s.me]; v.foeWindT = s.ew; v.intel = s.in;
  v.rally = s.ry ? { x: s.ry[0] / 10, z: s.ry[1] / 10 } : null;
  v.offer = s.of ? s.of.slice(0, 3) : null; v.offerLeft = s.of ? s.of[3] : 0;
  const live = new Set();
  const str = s.u;
  for (let i = 0; i + ULEN <= str.length; i += ULEN) {
    const id = dec2(str, i) * 4096 + dec2(str, i + 2), code = IDX[str[i + 4]];
    let o = v.units.get(id);
    const x = dec2(str, i + 5) / 40, z = dec2(str, i + 7) / 40;
    if (!o) {
      const side = code >> 3, role = code & 7;
      o = { id, b: false, side, role, def: UNITS[s.f[side]][role], x, z, fresh: true };
      o.r = o.def.r;
      v.units.set(id, o);
    }
    live.add(id);
    o.px = o.x; o.pz = o.z; o.x = x; o.z = z;
    o.hp = IDX[str[i + 9]] / 63; o.sh = IDX[str[i + 10]] / 63; o.fl = IDX[str[i + 11]];
    o.face = IDX[str[i + 12]] / 64 * Math.PI * 2;
    const ro = IDX[str[i + 13]]; o.rank = ro >> 4; o.order = ro & 15;
    const sm = dec2(str, i + 14); o.slot = o.side === s.me ? sm % 100 : -1; o.max = Math.floor(sm / 100) * 50 || o.def.hp;
    o.tgt = 0;
  }
  for (const id of v.units.keys()) if (!live.has(id)) v.units.delete(id);
  v.slots = new Map();
  for (const o of v.units.values()) if (o.slot >= 0) v.slots.set(o.slot, o);
  for (let i = 0; i < s.tg.length; i += 2) { const o = v.slots.get(s.tg[i]); if (o) o.tgt = s.tg[i + 1]; }
  const lb = new Set();
  for (const r of s.b) {
    let o = v.blds.get(r[0]);
    if (!o) { o = { id: r[0], b: true, side: r[1], type: r[2], x: r[3] / 10, z: r[4] / 10, def: BUILDINGS[r[2]], r: BUILDINGS[r[2]].r, fresh: true, queue: [] }; v.blds.set(o.id, o); }
    lb.add(o.id);
    o.hp = r[5] / 100; o.built = r[6] / 100; o.ghost = !!r[7];
    if (r.length > 8) { o.max = r[8]; o.prog = r[9] / 100; o.queue = [...r[10]].map(Number); o.rally = r[11] >= 0 ? { x: r[11] / 10, z: r[12] / 10 } : null; o.hurt = !!r[13]; }
    else o.max = o.def.hp;
  }
  for (const id of v.blds.keys()) if (!lb.has(id)) v.blds.delete(id);
  v.spireState = s.sp.map(([owner, cap, c]) => ({ owner, cap: cap / 100, contested: !!c }));
  v.lodeLeft = s.ld.map(x => x / 100);
  v.zones = s.z.map(z => ({ id: z[0], side: z[1], p: z[2], key: POWERS[s.f[z[1]]][z[2]].key, x: z[3] / 10, z: z[4] / 10, x2: z[5] / 10, z2: z[6] / 10, r: z[7] / 10, t: z[8] / 100, dur: z[9] / 10, delay: POWERS[s.f[z[1]]][z[2]].delay }));
  v.roads = s.r.map(r => ({ id: r[0], side: r[1], x: r[2] / 10, z: r[3] / 10, x2: r[4] / 10, z2: r[5] / 10, life: r[6] }));
  v.loot = s.l.map(l => ({ id: l[0], x: l[1] / 10, z: l[2] / 10, gold: l[3], cache: !!l[4] }));
  unpackFog(s.fog, v.vis);
  if (v.winner >= 0) v.vis.fill(1);
  for (let i = 0; i < v.vis.length; i++) v.seen[i] |= v.vis[i];
  if (s.st) v.stats = s.st;
  return v;
}
