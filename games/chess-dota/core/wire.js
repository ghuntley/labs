// Orders and snapshots between browsers and the referee. Offline play reads
// the same snapshots, so both paths draw from one shape of state.
import { R, DT } from './rules.js';
import { HEROES, ITEMS, UNITS, U } from './data.js';
import { W, H, MAP } from './map.js';
import { K, S, statusBits } from './sim.js';
import { LADDER } from './ladder.js';

export const LIVE_MODE = 'blitz-v2', ROOM_MODE = 'court-v2';
export const MAX_BATCH = 6;
const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const QX = W * 20, QZ = H * 20;
const q = v => Math.round(v * 20);
const uq = v => v / 20;
const cx = v => Math.max(0, Math.min(QX, q(v))), cz = v => Math.max(0, Math.min(QZ, q(v)));

// ---------- orders: small integer tuples ----------
// [name, ...arg kinds] x/z = coordinate, others = max value
const OPS = [
  ['attack', 1e7], ['stop', 1], ['cast', 3, 'x', 'z'], ['leap', W - 1, H - 1], ['use', R.maxItems - 1], ['recall'],
  ['buy', ITEMS.length - 1], ['sell', R.maxItems - 1], ['learn', 2], ['talent', 1], ['auto', 1], ['autobuy', 1],
  ['ping', 3, 'x', 'z'], ['side'],
];
const OP = Object.fromEntries(OPS.map((o, i) => [o[0], i]));
export function encodeCmd(c) {
  const op = OP[c.t];
  if (op === undefined) return null;
  switch (c.t) {
    case 'attack': return [op, c.id];
    case 'stop': return [op, c.hold ? 1 : 0];
    case 'cast': case 'ping': return [op, c.i, cx(c.x), cz(c.z)];
    case 'leap': return [op, c.i, c.j];
    case 'recall': case 'side': return [op];
    default: return [op, c.i | 0];
  }
}
export function decodeCmd(a) {
  if (!Array.isArray(a) || !int(a[0], 0, OPS.length - 1)) return null;
  const [t, ...kinds] = OPS[a[0]];
  if (a.length !== kinds.length + 1) return null;
  for (let i = 0; i < kinds.length; i++) {
    const k = kinds[i], max = k === 'x' ? QX : k === 'z' ? QZ : k;
    if (!int(a[i + 1], 0, max)) return null;
  }
  switch (t) {
    case 'attack': return { t, id: a[1] };
    case 'stop': return { t, hold: !!a[1] };
    case 'cast': case 'ping': return { t, i: a[1], x: uq(a[2]), z: uq(a[3]) };
    case 'leap': return { t, i: a[1], j: a[2] };
    case 'recall': case 'side': return { t };
    default: return { t, i: a[1] };
  }
}

// r: match serial, h: wanted hero (5 = any), o: options, n: number of last order,
// p: pose [x, z, face, epoch, flags], c: orders
const KEYS = ['r', 'h', 'o', 'n', 'p', 'c'];
export const OPT = { versus: 1, manual: 2, autobuy: 4, coop: 8 };
// A private host's chosen ladder rival rides above the option bits.
export const withStage = (o, stage) => (o & 15) | ((stage >= 0 && stage < LADDER.length ? stage + 1 : 0) << 4);
export const stageOf = o => (o >> 4) - 1;
const MAX_OPT = (LADDER.length << 4) | 15;
export const POSE = { moving: 1, idle: 2 };
export function validPacket(m) {
  if (!exact(m, KEYS)) return false;
  if (!int(m.r, 0, 1e6) || !int(m.h, 0, HEROES.length) || !int(m.o, 0, MAX_OPT) || !int(m.n, 0, 1e7)) return false;
  const p = m.p;
  if (!Array.isArray(p) || p.length !== 5 || !int(p[0], 0, QX) || !int(p[1], 0, QZ) || !int(p[2], 0, 255) || !int(p[3], 0, 1e7) || !int(p[4], 0, 3)) return false;
  return Array.isArray(m.c) && m.c.length <= MAX_BATCH && m.c.length <= m.n && m.c.every(c => decodeCmd(c) !== null);
}
export const packFace = f => ((Math.round(f / (Math.PI * 2) * 256) % 256) + 256) % 256;
export const unpackFace = f => f / 256 * Math.PI * 2;
export const packPose = (x, z, f, e, fl) => [cx(x), cz(z), packFace(f), e, fl];
export const unpackPose = p => ({ x: uq(p[0]), z: uq(p[1]), face: unpackFace(p[2]), epoch: p[3], moving: !!(p[4] & 1), idle: !!(p[4] & 2) });

// ---------- events ----------
export const EVENTS = ['aegis', 'arrive', 'blast', 'bless', 'boss', 'bossup', 'burst', 'buy', 'capture', 'cast', 'check', 'collapse', 'die', 'end', 'exposed',
  'forked', 'gambit', 'gold', 'heal', 'hit', 'item', 'kill', 'kstep', 'land', 'level', 'net', 'ping', 'poof', 'recall', 'respawn', 'ride', 'roar', 'rune',
  'runes', 'summon', 'swing', 'tower', 'trouble', 'unrecall', 'wave', 'joined', 'left', 'inc', 'sudden'];
const EV = Object.fromEntries(EVENTS.map((e, i) => [e, i]));
export const REASONS = ['mate', 'time', 'resign'];

export function makeLog() { return { seq: 0, list: [] }; }
export function record(log, sim, keep = 16) {
  for (const e of sim.events) {
    const code = EV[e[0]];
    if (code === undefined) continue;
    const row = [++log.seq, code];
    for (let i = 1; i < e.length; i++) { const v = e[i]; row.push(Number.isInteger(v) ? v : Math.round(v * 10) / 10); }
    log.list.push({ k: sim.tick, row });
  }
  sim.events.length = 0;
  let drop = 0;
  while (drop < log.list.length && (sim.tick - log.list[drop].k > keep || log.list.length - drop > 160)) drop++;
  if (drop) log.list.splice(0, drop);
}
export const unpackEvent = row => { const e = row.slice(1); e[0] = EVENTS[e[0]]; return e; };

// ---------- snapshots ----------
const ds = v => (v > 0 ? Math.ceil(v * 10) : 0); // deciseconds
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const IX = new Uint8Array(128); for (let i = 0; i < 64; i++) IX[A.charCodeAt(i)] = i;
const e1 = v => A[v < 0 ? 0 : v > 63 ? 63 : v | 0];
const e2 = v => { v = v < 0 ? 0 : v > 4095 ? 4095 : Math.round(v); return A[v >> 6] + A[v & 63]; };
const e3 = v => { v = v % 262144; return A[(v >> 12) & 63] + A[(v >> 6) & 63] + A[v & 63]; };
const d1 = (s, i) => IX[s.charCodeAt(i)];
const d2 = (s, i) => (IX[s.charCodeAt(i)] << 6) | IX[s.charCodeAt(i + 1)];
const d3 = (s, i) => (IX[s.charCodeAt(i)] << 12) | (IX[s.charCodeAt(i + 1)] << 6) | IX[s.charCodeAt(i + 2)];

export function encode(sim, log, serial = 1) {
  // creeps and neutrals: 14 chars each
  let c = '';
  for (const u of sim.units) {
    if (u.dead || (u.k !== K.creep && u.k !== K.neutral)) continue;
    const fl = (u.moving ? 1 : 0) | (u.elite ? 2 : 0) | (u.stun > 0 || u.root > 0 ? 4 : 0) | (u.slow > 0 ? 8 : 0) | (u.shield > 0 ? 16 : 0) | (u.burn > 0 ? 32 : 0);
    c += e3(u.id) + e1(u.type * 3 + u.team) + e2(u.x * 40) + e2(u.z * 40) + e1(Math.ceil(u.hp / u.max * 63)) + e1(packFace(u.face) >> 2) + e1(fl) + e1(u.swings & 63) + e2(u.max / 4);
  }
  const h = sim.heroes.map(u => {
    const row = [u.type, q(u.x), q(u.z), packFace(u.face), Math.ceil(u.hp), u.max, Math.floor(u.mana), u.maxMana, u.lvl, Math.floor(u.xp), Math.floor(u.gold),
      statusBits(u) | (sim.teamBuff[u.team] > 0 ? S.boss : 0), Math.round(u.shield), u.swings, u.castN * 4 + u.lastCast,
      u.ranks[0] | u.ranks[1] << 3 | u.ranks[2] << 6 | u.ranks[3] << 9 | u.points << 12 | u.talents << 16,
      ds(u.cds[0]), ds(u.cds[1]), ds(u.cds[2]), ds(u.cds[3]),
      u.charges | u.maxCharges << 3, Math.round(u.chargeT / u.recharge * 100), ds(u.recallCd), ds(u.respawn),
      u.kills, u.deaths, u.assists, u.lh,
      u.items.map(i => i + 1 + (u.itemCd[i] > 0 ? Math.ceil(u.itemCd[i]) * 32 : 0)),
      u.seat, u.name, (u.bot ? 1 : 0) | (u.pilot ? 2 : 0) | (u.auto ? 4 : 0) | (u.autoBuy ? 8 : 0) | u.lane << 4,
      u.epoch, u.ack, Math.round(sim.speedOf(u) * 100), Math.round(u.range * 100),
      (u.target || u.autoT)?.id || 0, Math.round(u.atk), ds(u.recall), u.killer, Math.round(u.cdr * 100), Math.round(u.earned)];
    if (u.dash) row.push(q(u.dash.sx), q(u.dash.sz), q(u.dash.tx), q(u.dash.tz), Math.round(u.dash.t * 100), Math.round(u.dash.dur * 100), u.dash.kind === 'leap' ? 1 : 0);
    return row;
  });
  const t = sim.towers.map(u => [u.dead ? 0 : Math.ceil(u.hp), u.max, (sim.warded(u) ? 1 : 0), u.target ? u.target.id : 0, u.swings]);
  const k = sim.kings.map(u => [Math.ceil(u.hp), u.max, q(u.x), q(u.z), u.ci, u.cj, (u.exposed ? 1 : 0) | (u.check ? 2 : 0) | (u.fall ? 4 : 0) | (u.dead ? 8 : 0),
    Math.round(u.net * 100), u.cover, u.alive, u.escapes, u.checkers, u.target ? u.target.id : 0, u.swings]);
  let s = '';
  for (const p of sim.shots) {
    const homing = !!p.tgt;
    s += e3(p.id) + e1(p.kind) + e1(p.team) + e2(p.x * 40) + e2(p.z * 40) + e1(p.sp) + (homing ? e3(p.tgt.id) + 'A' : e1(packFace(Math.atan2(p.dz, p.dx)) >> 2) + e2(p.left * 20) + 'B');
  }
  const z = sim.zones.map(o => [o.id, o.code, o.shape, o.team, q(o.x), q(o.z), q(o.r), q(o.w || 0), Math.round(o.t * 100), Math.round(o.delay * 100), Math.round(o.dur * 100), o.follow ? o.follow.id : 0]);
  const out = {
    s: serial, k: sim.tick, w: sim.winner, y: Math.max(0, REASONS.indexOf(sim.reason)), sc: sim.score, tr: sim.trouble ? 1 : 0,
    // clocks in centiseconds, bases, increment, tempo holder and its time, flags, trouble threshold, ladder rung, time banked
    ck: [Math.ceil(sim.clock[0] * 100), Math.ceil(sim.clock[1] * 100), sim.base[0], sim.base[1], sim.inc, sim.holder(), ds(sim.tempoT),
      (sim.sudden ? 1 : 0) | (sim.t >= R.clockStartSec && sim.winner < 0 ? 2 : 0), sim.troubleSec, sim.stage, Math.round(sim.banked[0]), Math.round(sim.banked[1])],
    b: [Math.ceil(sim.teamBuff[0]), Math.ceil(sim.teamBuff[1]), sim.boss.unit ? 0 : Math.max(1, Math.ceil(sim.boss.next - sim.t))],
    r: sim.runes.map(r => r.kind), h, t, g: k, c, p: s, z, e: log ? log.list.map(l => l.row) : [],
  };
  if (sim.winner >= 0) out.f = { st: sim.heroes.map(u => [Math.round(u.dmgDone), Math.round(u.towerDmg), Math.round(u.healDone), u.checks, Math.round(u.timeWon)]), tl: sim.timeline.slice(-80) };
  return out;
}

// ---------- view ----------
export function makeView() {
  return { serial: -1, tick: 0, t: 0, winner: -1, reason: '', score: [0, 0], trouble: false, clock: [R.clockSec, R.clockSec], base: [R.clockSec, R.clockSec], inc: R.incSec, tempo: -1, tempoT: 0, sudden: false, ticking: false, troubleSec: R.troubleSec, stage: -1, banked: [0, 0], buff: [0, 0], bossIn: 0,
    runes: [-1], heroes: [], towers: [], kings: [], creeps: new Map(), shots: new Map(), zones: new Map(), byId: new Map(), final: null, seen: 0, events: [], fresh: true };
}
function track(o, x, z, snap) {
  if (snap || o.x === undefined) { o.px = o.x = x; o.pz = o.z = z; }
  else { o.px = o.rx ?? o.x; o.pz = o.rz ?? o.z; }
  o.x = x; o.z = z;
}

// Fixed ids: towers 1..12, kings 13..14, heroes 15..20 (creation order in Sim).
export function apply(v, m, { all = false } = {}) {
  const fresh = v.serial !== m.s;
  // The first snapshot of a match is a baseline: old events are not replayed.
  if (fresh) { Object.assign(v, makeView()); v.serial = m.s; v.seen = all || !m.e.length ? 0 : m.e[m.e.length - 1][0]; }
  v.fresh = fresh;
  const moved = m.k !== v.tick;
  v.gap = fresh ? 0 : (m.k - v.tick) * DT;
  v.tick = m.k; v.t = m.k * DT; v.winner = m.w; v.reason = m.w >= 0 ? REASONS[m.y] : '';
  v.score = m.sc; v.trouble = !!m.tr;
  const ck = m.ck;
  if (ck) { v.clock = [ck[0] / 100, ck[1] / 100]; v.base = [ck[2], ck[3]]; v.inc = ck[4]; v.tempo = ck[5]; v.tempoT = ck[6] / 10; v.sudden = !!(ck[7] & 1); v.ticking = !!(ck[7] & 2); v.troubleSec = ck[8]; v.stage = ck[9]; v.banked = [ck[10], ck[11]]; } v.buff = [m.b[0], m.b[1]]; v.bossIn = m.b[2]; v.runes = m.r;
  const place = (o, x, z) => { if (moved || fresh) track(o, x, z, fresh || Math.abs(x - o.x) + Math.abs(z - o.z) > 6); else { o.x = x; o.z = z; } };
  const nT = MAP.towers.length;
  m.t.forEach((r, i) => {
    let o = v.towers[i];
    if (!o) { const d = MAP.towers[i]; o = v.towers[i] = { id: i + 1, k: K.tower, type: U.tower, ...d, r: UNITS[U.tower].r, range: UNITS[U.tower].range, swings: r[4] }; v.byId.set(o.id, o); }
    o.hp = r[0]; o.max = r[1]; o.dead = r[0] <= 0; o.ward = !!r[2]; o.target = r[3]; o.swings = r[4];
  });
  m.g.forEach((r, i) => {
    let o = v.kings[i];
    if (!o) { o = v.kings[i] = { id: nT + 1 + i, k: K.king, type: U.king, team: i, r: UNITS[U.king].r, range: UNITS[U.king].range }; v.byId.set(o.id, o); }
    o.hp = r[0]; o.max = r[1]; place(o, uq(r[2]), uq(r[3])); o.ci = r[4]; o.cj = r[5];
    o.exposed = !!(r[6] & 1); o.ward = !o.exposed; o.check = !!(r[6] & 2); o.fall = !!(r[6] & 4); o.dead = !!(r[6] & 8);
    o.net = r[7] / 100; o.cover = r[8]; o.alive = r[9]; o.escapes = r[10]; o.checkers = r[11]; o.target = r[12]; o.swings = r[13];
  });
  m.h.forEach((r, i) => {
    let o = v.heroes[i];
    if (!o) { o = v.heroes[i] = { id: nT + 3 + i, k: K.hero, slot: i, team: i < R.teamSize ? 0 : 1, r: 0.38, ranks: [1, 1, 1, 0], cds: [0, 0, 0, 0], items: [], itemCd: [] }; v.byId.set(o.id, o); }
    const wasDead = o.dead;
    o.type = r[0]; o.hp = r[4]; o.max = r[5]; o.dead = r[23] > 0 || r[4] <= 0;
    if (wasDead && !o.dead) track(o, uq(r[1]), uq(r[2]), true); else place(o, uq(r[1]), uq(r[2]));
    o.face = unpackFace(r[3]); o.mana = r[6]; o.maxMana = r[7]; o.lvl = r[8]; o.xp = r[9]; o.gold = r[10]; o.st = r[11]; o.shield = r[12];
    o.swings = r[13]; o.castN = r[14] >> 2; o.lastCast = r[14] & 3;
    const b = r[15]; o.ranks[0] = b & 7; o.ranks[1] = (b >> 3) & 7; o.ranks[2] = (b >> 6) & 7; o.ranks[3] = (b >> 9) & 7; o.points = (b >> 12) & 15; o.talents = (b >> 16) & 15;
    for (let n = 0; n < 4; n++) o.cds[n] = r[16 + n] / 10;
    o.charges = r[20] & 7; o.maxCharges = r[20] >> 3; o.charge = r[21] / 100; o.recallCd = r[22] / 10; o.respawn = r[23] / 10;
    o.kills = r[24]; o.deaths = r[25]; o.assists = r[26]; o.lh = r[27];
    o.items = r[28].map(n => (n & 31) - 1); o.itemCd = r[28].map(n => n >> 5);
    o.seat = r[29]; o.name = r[30]; o.bot = !!(r[31] & 1); o.pilot = !!(r[31] & 2); o.auto = !!(r[31] & 4); o.autoBuy = !!(r[31] & 8); o.lane = (r[31] >> 4) & 3;
    o.epoch = r[32]; o.ack = r[33]; o.speed = r[34] / 100; o.range = r[35] / 100; o.target = r[36]; o.atk = r[37]; o.recall = r[38] / 10; o.killer = r[39]; o.cdr = r[40] / 100; o.earned = r[41];
    o.dash = r.length > 42 ? { sx: uq(r[42]), sz: uq(r[43]), tx: uq(r[44]), tz: uq(r[45]), t: r[46] / 100, dur: r[47] / 100, leap: !!r[48] } : null;
  });
  // creeps
  const c = m.c, stamp = (v.stamp = (v.stamp || 0) + 1);
  for (let i = 0; i < c.length; i += 14) {
    const id = d3(c, i);
    let o = v.creeps.get(id);
    const isNew = !o;
    if (isNew) { const tt = d1(c, i + 3), type = (tt / 3) | 0; o = { id, type, team: tt % 3, k: type >= U.imp ? K.neutral : K.creep, r: UNITS[type].r, range: UNITS[type].range, dead: false }; v.creeps.set(id, o); v.byId.set(id, o); }
    o.stamp = stamp;
    place(o, d2(c, i + 4) / 40, d2(c, i + 6) / 40);
    o.max = d2(c, i + 12) * 4; o.hp = d1(c, i + 8) / 63 * o.max; o.face = unpackFace(d1(c, i + 9) << 2);
    const fl = d1(c, i + 10); o.elite = !!(fl & 2); o.burn = !!(fl & 32);
    o.st = (fl & 1 ? S.moving : 0) | (fl & 4 ? S.stun : 0) | (fl & 8 ? S.slow : 0) | (fl & 16 ? S.shield : 0);
    o.swings = d1(c, i + 11);
  }
  for (const [id, o] of v.creeps) if (o.stamp !== stamp) { o.dead = true; v.creeps.delete(id); v.byId.delete(id); }
  const p = m.p;
  for (let i = 0; i < p.length; i += 14) {
    const id = d3(p, i);
    let o = v.shots.get(id);
    if (!o) { o = { id, kind: d1(p, i + 3), team: d1(p, i + 4), sp: d1(p, i + 9), born: true }; v.shots.set(id, o); }
    o.stamp = stamp; o.x = d2(p, i + 5) / 40; o.z = d2(p, i + 7) / 40;
    if (p[i + 13] === 'A') o.tgt = d3(p, i + 10); else { o.tgt = 0; o.face = unpackFace(d1(p, i + 10) << 2); o.left = d2(p, i + 11) / 20; }
  }
  for (const [id, o] of v.shots) if (o.stamp !== stamp) v.shots.delete(id);
  for (const r of m.z) {
    let o = v.zones.get(r[0]);
    if (!o) { o = { id: r[0], code: r[1], shape: r[2], team: r[3], r: uq(r[6]), w: uq(r[7]), delay: r[9] / 100, dur: r[10] / 100, follow: r[11] }; v.zones.set(o.id, o); }
    o.stamp = stamp; o.x = uq(r[4]); o.z = uq(r[5]); o.t = r[8] / 100;
  }
  for (const [id, o] of v.zones) if (o.stamp !== stamp) v.zones.delete(id);
  for (const row of m.e) if (row[0] > v.seen) { v.seen = row[0]; v.events.push(unpackEvent(row)); }
  if (m.f) v.final = m.f;
  return v;
}

// Seconds lost per second, as the simulation drains them.
export const drainOf = (v, team) => (!v.ticking || v.winner >= 0 ? 0 : v.tempo < 0 ? 1 : v.tempo === team ? 0 : R.pressDrain);

// Shared helpers over a view hero.
export const talentPending = h => { for (let t = 0; t < 2; t++) if (h.lvl >= R.talentLevels[t] && !(h.talents & (3 << (t * 2)))) return t; return -1; };
export const canLearn = (h, i) => i < 3 && h.points > 0 && h.ranks[i] < R.maxRank && h.ranks[i] < 1 + Math.ceil(h.lvl / 2.5);
