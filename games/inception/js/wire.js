// Wire format and the hub-side heist. Shared by browser and hub; no DOM.
import { World, LevelState, PH, FST } from './sim.js';
import { buildLevels } from './levels.js';
import { T, FOE_IDS, CONTRACTS, ROLES, TOTEMS } from './tuning.js';

export const MODE = 'heist-v1';
export const SEATS = 4;
export const MAX_OPS = 6;
export const ALONE_MS = 5000;
export const OP = { HIT: 0, USE: 1, STOP: 2, TOTEM: 3, CALL: 4, SKILL: 5, FELL: 6, BACK: 7, KICK: 8, PERFECT: 9, LEDGER: 10 };
export const MST = ['move', 'dash', 'strike', 'hurt', 'cast', 'use', 'dead', 'glide'];
const MODES = ['', 'melee', 'shoot', 'slash', 'lunge', 'knives', 'blink', 'rain'];
const Q = 20, XMIN = -100 * Q, XMAX = 900 * Q, YMIN = -150 * Q, YMAX = 150 * Q;

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const arr = (a, n) => Array.isArray(a) && a.length === n;
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
export const qx = v => ci(v * Q, XMIN, XMAX), qy = v => ci(v * Q, YMIN, YMAX);
const MASK = 0x3fffffff;

export function validLedger(a) {
  return arr(a, 11) && int(a[0], 0, CONTRACTS.length - 1) && int(a[1], 0, 2) && int(a[2], 0, 1000) && int(a[3], 0, T.maxScore) && int(a[4], 0, 7) && a.slice(5).every(v => int(v, 0, MASK));
}
export function validOp(c) {
  if (!Array.isArray(c) || !c.length) return false;
  switch (c[0]) {
    case OP.HIT: return c.length === 5 && int(c[1], 1, 1e7) && int(c[2], 1, 60) && int(c[3], 0, 14) && int(c[4], 0, 7);
    case OP.USE: return c.length === 2 && int(c[1], 0, 29);
    case OP.CALL: return c.length === 2 && int(c[1], 0, 3);
    case OP.SKILL: return c.length === 3 && int(c[1], XMIN, XMAX) && int(c[2], YMIN, YMAX);
    case OP.KICK: return c.length === 3 && int(c[1], -3000, 3000) && int(c[2], 1, T.kickTries);
    case OP.STOP: case OP.TOTEM: case OP.FELL: case OP.BACK: case OP.PERFECT: return c.length === 1;
    case OP.LEDGER: return c.length === 14 && validLedger(c.slice(1, 12)) && int(c[12], 0, 2) && int(c[13], XMIN, XMAX);
    default: return false;
  }
}
export function encodeOp(c) {
  switch (c.k) {
    case 'hit': return [OP.HIT, c.id, ci(c.dmg, 1, 60), ci(c.push, 0, 14), ci(c.n, 0, 2) | (c.sneak ? 4 : 0)];
    case 'use': return [OP.USE, c.id];
    case 'stop': return [OP.STOP];
    case 'totem': return [OP.TOTEM];
    case 'call': return [OP.CALL, ci(c.g, 0, 3)];
    case 'skill': return [OP.SKILL, qx(c.px), qy(c.py)];
    case 'fell': return [OP.FELL];
    case 'back': return [OP.BACK];
    case 'kick': return [OP.KICK, ci(c.off * 1000, -3000, 3000), c.n];
    case 'perfect': return [OP.PERFECT];
  }
  return null;
}
function decodeOp(c) {
  switch (c[0]) {
    case OP.HIT: return { k: 'hit', id: c[1], dmg: c[2], push: c[3], n: c[4] & 3, sneak: !!(c[4] & 4) };
    case OP.USE: return { k: 'use', id: c[1] };
    case OP.STOP: return { k: 'stop' };
    case OP.TOTEM: return { k: 'totem' };
    case OP.CALL: return { k: 'call', g: c[1] };
    case OP.SKILL: return { k: 'skill', px: c[1] / Q, py: c[2] / Q };
    case OP.FELL: return { k: 'fell' };
    case OP.BACK: return { k: 'back' };
    case OP.KICK: return { k: 'kick', off: c[1] / 1000, n: c[2] };
    case OP.PERFECT: return { k: 'perfect' };
  }
  return null;
}

// r: [role, totem, contract]   p: [x, y, g, face, st, act, actN, hp, maxHp, warp]
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 5) return false;
  for (const k of ['g', 'r', 'p', 'n', 'q']) if (!Object.hasOwn(s, k)) return false;
  const { r, p } = s;
  if (!int(s.g, 0, 1e6) || !arr(r, 3) || !int(r[0], 0, ROLES.length - 1) || !int(r[1], 0, TOTEMS.length - 1) || !int(r[2], 0, CONTRACTS.length - 1)) return false;
  if (!arr(p, 10) || !int(p[0], XMIN, XMAX) || !int(p[1], YMIN, YMAX) || !int(p[2], 0, 3) || !int(p[3], 0, 1) || !int(p[4], 0, MST.length - 1) ||
    !int(p[5], 0, 7) || !int(p[6], 0, 255) || !int(p[7], 0, 400) || !int(p[8], 1, 400) || !int(p[9], 0, 255)) return false;
  if (!Array.isArray(s.q) || s.q.length > MAX_OPS || !int(s.n, prev?.n ?? 0, 1e9) || s.n < s.q.length) return false;
  return s.q.every(validOp);
}
export const packBody = s => [qx(s.x), qy(s.y), s.g & 3, s.face > 0 ? 1 : 0, Math.max(0, MST.indexOf(s.st)), ci(s.act, 0, 7), s.actN & 255, ci(s.hp, 0, 400), ci(s.maxHp, 1, 400), s.warp & 255];
const unpackBody = p => ({ x: p[0] / Q, y: p[1] / Q, g: p[2], face: p[3] ? 1 : -1, st: MST[p[4]], act: p[5], actN: p[6], hp: p[7], maxHp: p[8], warp: p[9] });
// cosmetic ping: [kind]
export function validEvent(e, prev) {
  return e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 && Object.hasOwn(e, 'n') && Object.hasOwn(e, 'k') && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, 3);
}

// ---------------------------------------------------------------- snapshots
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
function slim(e) {
  const o = {};
  for (const k in e) { if (k === 't') continue; const v = e[k]; o[k] = typeof v === 'number' && !Number.isInteger(v) ? r2(v) : v; }
  return o;
}
export function encode(W) {
  const live = new Set(W.crew.filter(m => m.owner).map(m => m.lvl));
  return {
    c: W.contract, t: Math.round(W.t * 1000), ph: W.phase, pt: r1(W.phaseT), sd: r1(W.sedative), fr: W.front, tm: W.team, en: W.evN,
    k: [Math.round(W.kick.at * 1000), W.kick.n],
    res: W.result, st: W.stats,
    L: W.levels.map(l => [l.grp, l.done, Math.round(l.sus), Math.round(l.hold), r1(l.callCd), Math.ceil(l.steadyCd), l.boss | (l.revealed ? 4 : 0) | (l.open ? 8 : 0) | (l.revealT > 0 ? 16 : 0),
      l.rooms.reduce((a, g, i) => a | (g << (i * 2)), 0), l.prog.flatMap((p, i) => (p > 0 && p < 1 ? [i, Math.round(p * 100)] : [])), l.slabs.map(s => [qx(s.x), qy(s.y), s.g, r1(s.ttl), s.id])]),
    m: W.crew.map(m => [m.owner, m.lvl, qx(m.x), qy(m.y), m.g | (m.face > 0 ? 4 : 0) | (m.alive ? 8 : 0) | (m.limbo ? 16 : 0) | (m.guise > 0 ? 32 : 0), Math.max(0, MST.indexOf(m.st)), m.act, m.actN,
      Math.ceil(m.hp), Math.ceil(m.maxHp), m.warp, m.ch, m.score, m.kick, m.post, m.kills]),
    f: W.foes.filter(f => live.has(f.lvl)).slice(0, 40).map(f => {
      const a = [f.id, FOE_IDS.indexOf(f.k) | (f.lvl << 3) | (f.b.g << 5) | (f.face > 0 ? 128 : 0) | (f.aggro ? 256 : 0) | (f.exposed > 0 ? 512 : 0) | (f.guardDown > 0 ? 1024 : 0) | (f.ambush ? 2048 : 0) | (f.b.ground ? 4096 : 0),
        qx(f.x), qy(f.y), Math.ceil(f.hp), Math.ceil(f.max), FST.indexOf(f.st), Math.round(f.stT * 100), Math.max(0, MODES.indexOf(f.mode || ''))];
      if (f.ax !== undefined && (f.st === 'wind')) a.push(Math.round(f.ax * 100), Math.round(f.ay * 100), Math.round((f.windT || 0) * 100));
      return a;
    }),
    e: W.events.filter(e => W.t - e.t < 1.5 || e.type === 'end').slice(-40).map(slim),
  };
}

// The hub's world as seen from a browser.
export class Mirror {
  constructor(send) { this.out = send; this.first = true; this.events = []; this.evN = 0; this.foes = []; this.byId = new Map(); this.err = 0; this.crew = []; this.body = null; this.slot = -1; }
  get rate() { return 1 / T.dilation[this.front]; }
  get humans() { return this.crew.filter(m => m.owner); }
  get escapeLeft() { return Math.max(0, T.escapeS - this.phaseT); }
  scoreOf(m) { return Math.min(T.maxScore, Math.round((this.team + (m ? m.score : 0)) / 10) * 10); }
  anchorOf(l) { return this.crew.find(m => m.owner && m.lvl === l && m.alive) || this.crew.find(m => !m.owner && m.post === l) || null; }
  cmd(m, c) { const op = encodeOp(c); if (op) this.out(op); if (c.k === 'hit') { const f = this.byId.get(c.id); if (f) f.hp = Math.max(1, f.hp - c.dmg); } }
  report(m, s) { this.body = s; if (s.warp === m.warp) { m.x = s.x; m.y = s.y; m.g = s.g; m.face = s.face; m.st = s.st; if (m.alive) { m.hp = s.hp; m.maxHp = s.maxHp; } } }

  apply(s, mySlot) {
    const t = s.t / 1000; this.slot = mySlot;
    if (this.first) {
      this.contract = s.c; this.C = CONTRACTS[s.c]; this.maxSedative = this.C.sedativeS;
      this.levels = buildLevels(s.c).slice(0, 3).map(L => new LevelState(L));
      this.crew = ROLES.map((R, i) => ({ slot: i, role: i, name: R.who }));
      this.t = t; this.evN = s.en;
    } else { this.err = t - this.t; if (Math.abs(this.err) > 0.5) { this.t = t; this.err = 0; } }
    this.phase = s.ph; this.phaseT = s.pt; this.sedative = s.sd; this.front = s.fr; this.team = s.tm;
    this.kick = { at: s.k[0] / 1000, n: s.k[1] }; this.result = s.res; this.stats = s.st;
    s.L.forEach(([grp, done, sus, hold, cd, scd, fl, rooms, prog, slabs], i) => {
      const l = this.levels[i];
      if (l.grp !== grp) { l.grp = grp; l.applyGroups(); }
      Object.assign(l, { done, sus, hold, callCd: cd, steadyCd: scd, boss: fl & 3, revealed: !!(fl & 4), open: !!(fl & 8), revealT: fl & 16 ? 1 : 0 });
      l.whispers = l.L.whispers.filter(id => l.isDone(id)).length;
      l.rooms = l.rooms.map((_, k) => (rooms >> (k * 2)) & 3);
      l.prog = l.L.objs.map(o => (l.isDone(o.id) ? 1 : 0));
      for (let k = 0; k < prog.length; k += 2) l.prog[prog[k]] = prog[k + 1] / 100;
      l.setSlabs(slabs.map(([x, y, g, ttl, id]) => ({ x: x / Q, y: y / Q, g, ttl, id })));
    });
    s.m.forEach(([owner, lvl, x, y, fl, st, act, actN, hp, maxHp, warp, ch, score, kick, post, kills], i) => {
      const m = this.crew[i], jump = this.first || m.warp !== warp || m.lvl !== lvl || m.owner !== owner;
      const nx = x / Q, ny = y / Q;
      Object.assign(m, { owner, lvl, warp, ch, score, kick, post, kills, act, actN, alive: !!(fl & 8), limbo: !!(fl & 16), guise: fl & 32 ? 1 : 0 });
      if (i === mySlot && !jump && m.alive) return;
      Object.assign(m, { g: fl & 3, face: fl & 4 ? 1 : -1, st: MST[st], hp, maxHp, tx: nx, ty: ny });
      if (jump || i === mySlot || Math.hypot(nx - m.x, ny - m.y) > 8) { m.x = nx; m.y = ny; }
    });
    const next = new Map();
    this.foes = s.f.map(([id, b, x, y, hp, max, st, stT, mode, ax, ay, wt]) => {
      let f = this.byId.get(id);
      const nx = x / Q, ny = y / Q, S = FST[st];
      if (!f) f = { id, k: FOE_IDS[b & 7], lvl: (b >> 3) & 3, x: nx, y: ny, b: { g: 0, ground: true }, stT: 0 };
      if (f.st !== S || Math.abs(f.stT - stT / 100) > 0.25) f.stT = stT / 100;
      Object.assign(f, { tx: nx, ty: ny, hp, max, st: S, face: b & 128 ? 1 : -1, aggro: !!(b & 256), exposed: b & 512 ? 1 : 0, guardDown: b & 1024 ? 1 : 0, ambush: !!(b & 2048), mode: MODES[mode] });
      f.b.g = (b >> 5) & 3; f.b.ground = !!(b & 4096);
      if (ax !== undefined) { f.ax = ax / 100; f.ay = ay / 100; f.windT = wt / 100; }
      if (Math.hypot(nx - f.x, ny - f.y) > 6) { f.x = nx; f.y = ny; }
      next.set(id, f); return f;
    });
    this.byId = next;
    if (!this.first) for (const e of s.e) if (e.n > this.evN) { this.events.push(e); this.evN = e.n; }
    if (this.events.length > 120) this.events.splice(0, this.events.length - 120);
    this.first = false;
  }
  advance(dt) {
    const c = this.err * Math.min(1, dt * 5); this.t += c; this.err -= c;
    if (this.phase < PH.WON) { this.t += dt; if (this.phase === PH.HEIST) this.sedative = Math.max(0, this.sedative - dt * this.rate); }
    this.phaseT += dt;
    const k = 1 - Math.exp(-14 * dt);
    for (const f of this.foes) { f.x += (f.tx - f.x) * k; f.y += (f.ty - f.y) * k; f.stT += dt; }
    for (const m of this.crew) if (m.slot !== this.slot && m.tx !== undefined) { m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k; }
    for (const l of this.levels) { l.callCd = Math.max(0, l.callCd - dt); for (const s of l.slabs) s.ttl -= dt; }
  }
}

// ---------------------------------------------------------------- hub
const sims = new WeakMap();
export function initial(seed) {
  const w = { on: 0, gen: 0, own: 0, crew: [] };
  sims.set(w, { seed, seats: new Map(), world: null, last: 0, acc: 0, pub: 0, ledger: null, alone: 0 });
  return w;
}
const online = sim => [...sim.seats].filter(([, s]) => s.online);
const ready = sim => online(sim).filter(([, s]) => s.r);

function seatIn(sim, id, S) {
  const W = sim.world;
  if (W.crew.some(m => m.owner === id)) return;
  const m = W.join(id, S.r[0], null, S.r[1]);
  if (m) S.budget = 30;
}
function activate(w, sim, now) {
  const own = sim.seats.get(w.own), led = sim.ledger;
  const fresh = !led;
  const contract = fresh ? (own?.r?.[2] ?? 0) : led.a[0];
  w.gen++;
  const W = sim.world = new World({ contract, seed: ((sim.seed + w.gen * 7919) >>> 0) % 100000 });
  if (!fresh) W.restore(led.a, led.l === led.a[1] ? led.x : null);
  const order = ready(sim).sort((a, b) => (a[0] === w.own ? -1 : b[0] === w.own ? 1 : a[0] - b[0]));
  for (const [id, S] of order) {
    seatIn(sim, id, S);
    if (id === w.own && !fresh) {
      const m = W.crew.find(c => c.owner === id), l = Math.min(led.l, W.front);
      const p = l < W.front ? W.levels[l].L.anchor : W.checkNear(l, led.x);
      W.place(m, l, p); W.assign();
    }
  }
  sim.last = now; sim.acc = 0; sim.alone = 0; w.on = 1;
  publish(w, sim);
}
function deactivate(w, sim) {
  const rest = online(sim);
  w.on = 0; w.gen++; delete w.s; w.crew = [];
  sim.alone = 0; sim.world = null; sim.ledger = null;
  w.own = rest.length ? rest[0][0] : 0;
}
function publish(w, sim) {
  const W = sim.world;
  w.s = encode(W);
  w.crew = W.crew.filter(m => m.owner).map(m => [m.owner, m.slot]);
}

export function presence(w, seats, now) {
  const sim = sims.get(w);
  for (const id of [...sim.seats.keys()]) if (!seats.some(s => s.seatId === id)) { sim.seats.delete(id); sim.world?.leave(id); }
  for (const s of seats) {
    let S = sim.seats.get(s.seatId);
    if (!S) { sim.seats.set(s.seatId, S = { online: s.online, r: null, ack: 0, budget: 30, hits: 20 }); if (!w.own) w.own = s.seatId; }
    if (S.online && !s.online) sim.world?.leave(s.seatId);
    S.online = s.online;
    if (S.online && S.r && sim.world && sim.world.phase < PH.WON) seatIn(sim, s.seatId, S);
  }
  const n = online(sim).length;
  if (sim.world) {
    if (n === 0 || (sim.seats.size <= 1)) deactivate(w, sim);
    else { sim.alone = n <= 1 ? sim.alone || now : 0; publish(w, sim); }
  } else if (n >= 1 && !sim.seats.get(w.own)?.online) { w.own = online(sim)[0][0]; sim.ledger = null; }
  if (!sim.world && sim.ledger && ready(sim).length >= 2) activate(w, sim, now);
}

export function tick(w, now) {
  const sim = sims.get(w);
  if (!sim?.world) return false;
  if (sim.alone && now - sim.alone > ALONE_MS) { deactivate(w, sim); return true; }
  sim.acc += Math.min(250, Math.max(0, now - sim.last)) / 1000; sim.last = now;
  const dt = 1 / T.simHz; let n = 0;
  while (sim.acc >= dt && n < 5) {
    sim.world.step(dt); sim.acc -= dt; n++;
    for (const s of sim.seats.values()) { s.budget = Math.min(30, s.budget + dt * 10); s.hits = Math.min(20, s.hits + dt * 15); }
  }
  if (n >= 5) sim.acc = 0;
  const W = sim.world;
  const due = W.phase >= PH.WON ? w.s.ph !== W.phase : now - sim.pub >= 95;
  if (n && due) { sim.pub = now; publish(w, sim); return true; }
  return false;
}

export function reduce(w, s, prev, { seatId, now }) {
  const sim = sims.get(w), S = sim?.seats.get(seatId);
  if (!S) return w;
  S.r = s.r;
  const fresh = Math.min(s.q.length, s.n - S.ack);
  S.ack = Math.max(S.ack, s.n);
  const ops = fresh > 0 ? s.q.slice(s.q.length - fresh) : [];
  if (!sim.world) {
    for (const c of ops) if (c[0] === OP.LEDGER && seatId === w.own) sim.ledger = { a: c.slice(1, 12), l: c[12], x: c[13] / Q };
    if (sim.ledger && ready(sim).length >= 2) activate(w, sim, now);
    return w;
  }
  const W = sim.world, m = W.crew.find(c => c.owner === seatId);
  if (!m) {
    if (W.phase >= PH.WON) {
      // someone new walks in on a finished job: open the next one for them
      // and for anyone else still sending
      for (const c of W.crew) if (c.owner && sim.seats.has(c.owner)) sim.seats.get(c.owner).r = null;
      sim.ledger = null; w.own = seatId;
      activate(w, sim, now);
      return w;
    }
    seatIn(sim, seatId, S); publish(w, sim);
    return w;
  }
  if (s.g !== w.gen) return w;
  W.report(m, unpackBody(s.p));
  let acted = false;
  for (const c of ops) {
    if (c[0] === OP.LEDGER) continue;
    if (c[0] === OP.HIT) { if (S.hits < 1) continue; S.hits--; }
    else { if (S.budget < 1 && c[0] !== OP.BACK && c[0] !== OP.FELL) continue; S.budget = Math.max(0, S.budget - 1); acted = true; }
    W.cmd(m, decodeOp(c));
  }
  if (acted) publish(w, sim);
  return w;
}
