// The shared rules of the live world: who is linked with whom, the battles
// the hub runs for linked parties, and the Echo raid everyone fights together.
// Pure and bounded. The hub owns one world per room; clients only read it.
import { T, clamp } from './tuning.js';
import { HEROES, FIGHTS, FIGHT, SKILLS, ITEMS, RELICS, AEONS, MAX_LEVEL, GEAR_MAX, ELEMENTS, xpStep } from './data.js';
import * as B from './battle.js';

export const MODE = 'ages-v1';
export const MAX_SEATS = 8;
export const OP = { none: 0, ask: 1, accept: 2, unlink: 3, fight: 4, cmd: 5, quit: 6, raid: 7, join: 8 };
export const BUSY = { free: 0, busy: 1, fight: 2 };
export const EMOTES = ['♥', '!', '?', '♪', '★', 'Hi!', 'Go!', 'GG'];
export const RAID = { minLv: 10, minGear: 3, pool: 10000, perParty: 0.85, lingerMs: 60000, maxSec: 240, joinSec: 40 };
const MAX_FIGHTS = 4, KEEP_MS = 8000, FIGHT_MAX_SEC = 600, ASK_MS = 20000;

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const arr = (a, n) => Array.isArray(a) && a.length === n;
const NONCE = 1e8;

// p: [map, x, y, dir, moving, hero, level, busy]
// k: [aeon+1, relic, spells, gear, second hero+1, third hero+1, flags]
// c: [nonce, op, a, b, c, d]
export function validState(s, prev) {
  if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 3) return false;
  const { p, k, c } = s;
  if (!arr(p, 8) || !arr(k, 7) || !arr(c, 6)) return false;
  if (!int(p[0], 0, 15) || !int(p[1], 0, 2047) || !int(p[2], 0, 2047) || !int(p[3], 0, 3) || !int(p[4], 0, 1) || !int(p[5], 0, HEROES.length - 1) || !int(p[6], 1, MAX_LEVEL) || !int(p[7], 0, 2)) return false;
  if (!int(k[0], 0, AEONS.length) || !int(k[1], 0, RELICS.length - 1) || !int(k[2], 0, 0xfff) || !int(k[3], 0, GEAR_MAX) || !int(k[4], 0, 5) || !int(k[5], 0, 5) || !int(k[6], 0, 7)) return false;
  if (!int(c[0], prev ? prev.c[0] : 0, NONCE) || !int(c[1], 0, 8) || !c.slice(2).every(v => int(v, 0, NONCE))) return false;
  if (prev && c[0] === prev.c[0] && c.some((v, i) => v !== prev.c[i])) return false;
  return true;
}
export const validEvent = (e, prev) => !!e && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 && int(e.n, (prev?.n ?? 0) + 1, NONCE) && int(e.e, 0, EMOTES.length - 1);

// flags in k[6]
export const FL = { plus: 1, assist: 2, open: 4 };

// ---------------------------------------------------------------- world
export function createWorld(seed = 1) {
  const w = { seats: {}, fights: [], raid: { n: 1, hp: RAID.pool, max: RAID.pool, hits: {}, won: 0, at: 0 }, asks: [] };
  Object.defineProperty(w, '_', { value: { seed: seed >>> 0, sims: new Map(), next: 1, last: 0, push: 0, info: {}, idleSince: 0 } });
  return w;
}
const kind0 = a => a & 15;
const rnd = w => (w._.seed = (Math.imul(w._.seed, 1664525) + 1013904223) >>> 0);
const group = (w, g) => Object.keys(w.seats).map(Number).filter(id => g && w.seats[id].g === g);

export function presence(w, seats, now) {
  const here = new Set(seats.map(s => s.seatId));
  for (const id of Object.keys(w.seats).map(Number)) if (!here.has(id)) { dropFromFight(w, id); unlink(w, id); delete w.seats[id]; delete w._.info[id]; delete w.raid.hits[id]; }
  for (const { seatId, online } of seats) {
    const s = (w.seats[seatId] ??= { g: 0, f: 0, ack: 0, on: 1 });
    s.on = online ? 1 : 0;
    const sim = w._.sims.get(s.f);
    if (sim) for (const u of sim.b.units) if (u.side === 0 && u.owner === seatId) u.auto = online ? (sim.auto[seatId] ?? 0) : 1;
  }
  w.asks = w.asks.filter(a => here.has(a[0]) && here.has(a[1]));
}
function unlink(w, id) {
  const s = w.seats[id]; if (!s?.g) return;
  const g = s.g; s.g = 0;
  const rest = group(w, g);
  if (rest.length === 1) w.seats[rest[0]].g = 0;
  else if (g === id && rest.length) for (const r of rest) w.seats[r].g = rest[0];
}
function link(w, a, b) {
  const A = w.seats[a], Bs = w.seats[b];
  if (!A || !Bs || a === b) return false;
  if (A.g && A.g === Bs.g) return true;
  const g = Bs.g || b;
  if (group(w, g).length >= 3) return false;
  unlink(w, a);
  Bs.g = g; A.g = g;
  w.asks = w.asks.filter(q => q[0] !== a);
  return true;
}

// ---------------------------------------------------------------- building a party
function heroFor(w, id, taken, lv, gear) {
  const { p, k } = w._.info[id];
  const prefs = [p[5], k[4] - 1, k[5] - 1, 0, 1, 2, 3, 4].filter(h => h >= 0);
  const h = prefs.find(h => !taken.includes(h));
  taken.push(h);
  // Everyone fights at the host's level so friends at different chapters can share a road.
  return { h, lv, aeon: k[0] - 1, relic: k[1], spells: h === p[5] ? k[2] : 0, gear: Math.min(GEAR_MAX, Math.max(gear, Math.min(k[3], gear + 1))), owner: id, human: 1 };
}
// Raids lend every party a fair kit, whatever chapter they come from.
export const RAID_ITEMS = [5, 3, 3, 3, 1, 2];
export function raidKit(party) {
  const used = new Set(party.map(p => p.aeon));
  for (const p of party) {
    p.lv = Math.max(RAID.minLv, p.lv); p.hp = 1; p.mp = 1;
    if (!(p.aeon >= 0)) { p.aeon = [5, 0, 2, 1, 4, 3].find(a => !used.has(a)); used.add(p.aeon); }
  }
  return party;
}
function startFight(w, host, fi, members, now, o = {}) {
  if (w._.sims.size >= MAX_FIGHTS) { for (const [id, sim] of w._.sims) if (sim.b.over) endFight(w, id); }
  if (w._.sims.size >= MAX_FIGHTS) return 0;
  const F = FIGHTS[fi], { p, k } = w._.info[host];
  const lv = F.raid ? clamp(Math.round(members.reduce((a, m) => a + w._.info[m].p[6], 0) / members.length), RAID.minLv, MAX_LEVEL) : p[6];
  const gear = F.raid ? Math.max(RAID.minGear, k[3]) : k[3], taken = [];
  const party = members.map(m => heroFor(w, m, taken, lv, gear));
  // Remaining seats: the host's other heroes, under the host's command (or on autopilot in a public raid).
  const size = Math.max(...members.map(m => 1 + w._.info[m].k.slice(4, 6).filter(Boolean).length));
  const fill = [...new Set(members.flatMap(m => [w._.info[m].p[5], w._.info[m].k[4] - 1, w._.info[m].k[5] - 1]))].filter(h => h >= 0 && !taken.includes(h));
  const want = F.raid ? 3 : Math.max(party.length, Math.min(3, size));
  for (const h of [...fill, ...(F.raid ? [3, 2, 0, 4, 1] : [])]) {
    if (party.length >= want) break;
    if (taken.includes(h)) continue;
    taken.push(h);
    party.push({ h, lv, gear, aeon: -1, relic: 0, spells: 0, owner: F.raid ? 0 : host, human: F.raid ? 0 : 1, auto: F.raid ? 1 : 0 });
  }
  if (F.raid) raidKit(party);
  const b = B.createBattle({ fight: fi, seed: rnd(w), party, gear, plus: k[6] & FL.plus, assist: !F.raid && !!(k[6] & FL.assist), ease: (o.ease ?? 0) / 100, items: F.raid ? RAID_ITEMS : [5, 2, 3, lv >= 8 ? 3 : 0, 0, lv >= 10 ? 1 : 0] });
  b.coop = true; b.hold = 1; b.busy = 1.2;
  if (F.raid) { b.raid.shared = 1; b.raid.dealt = 0; b.raid.n = w.raid.n; syncRaid(w, b); }
  const id = w._.next++;
  w._.sims.set(id, { id, b, host, map: p[0], x: p[1], y: p[2], seats: members.slice(), auto: {}, endAt: 0, sent: -1, raid: !!F.raid });
  for (const m of members) w.seats[m].f = id;
  publish(w);
  return id;
}
function takeSeat(w, sim, id) {
  // Drop in: take over a hero nobody else is steering.
  const b = sim.b;
  if (b.over || sim.seats.length >= 3 || sim.seats.includes(id)) return false;
  const hs = b.units.filter(u => u.side === 0);
  const want = w._.info[id].p[5];
  // each player keeps their first hero; spares and unclaimed heroes are up for grabs
  const free = hs.filter(u => !u.owner || hs.find(v => v.owner === u.owner) !== u);
  const u = free.find(u => u.h === want && u.hp > 0) ?? free.filter(u => u.hp > 0).pop() ?? free[0];
  if (!u) return false;
  u.owner = id; u.human = 1; u.auto = 0; u.idle = 0;
  sim.seats.push(id); w.seats[id].f = sim.id;
  return true;
}
function dropFromFight(w, id) {
  const s = w.seats[id], sim = s && w._.sims.get(s.f);
  if (s) s.f = 0;
  if (!sim) return;
  sim.seats = sim.seats.filter(m => m !== id);
  for (const u of sim.b.units) if (u.side === 0 && u.owner === id) { u.owner = 0; u.human = 0; u.auto = 1; }
  if (!sim.seats.length) endFight(w, sim.id);
}
function endFight(w, id) {
  w._.sims.delete(id);
  for (const s of Object.values(w.seats)) if (s.f === id) s.f = 0;
}
function syncRaid(w, b) { const boss = b.units.find(u => u.side === 1); boss.hp = Math.max(w.raid.hp > 0 ? 1 : 0, Math.round((boss.mhp * w.raid.hp) / w.raid.max)); }

// ---------------------------------------------------------------- input
export function reduce(w, st, prev, { seatId, now }) {
  const s = w.seats[seatId];
  if (!s) return w;
  w._.info[seatId] = st;
  const [n, op, a, b, c, d] = st.c;
  if (n <= s.ack) return w;
  s.ack = n;
  const sim = w._.sims.get(s.f);
  const idle = m => w.seats[m]?.on && w._.info[m] && !w.seats[m].f && w._.info[m].p[7] === BUSY.free;
  switch (op) {
    case OP.ask: {
      const t = w.seats[a];
      if (!t || a === seatId || !t.on) break;
      // mutual asks, or a host who opened their door, link at once
      if (w.asks.some(q => q[0] === a && q[1] === seatId) || (w._.info[a]?.k[6] & FL.open)) { link(w, seatId, a); w.asks = w.asks.filter(q => !(q[0] === a && q[1] === seatId)); }
      else if (!w.asks.some(q => q[0] === seatId && q[1] === a)) { w.asks = w.asks.filter(q => q[0] !== seatId); w.asks.push([seatId, a, now + ASK_MS]); if (w.asks.length > 8) w.asks.shift(); }
      break;
    }
    case OP.accept:
      if (w.asks.some(q => q[0] === a && q[1] === seatId)) { if (b) link(w, a, seatId); w.asks = w.asks.filter(q => !(q[0] === a && q[1] === seatId)); }
      break;
    case OP.unlink: unlink(w, seatId); break;
    case OP.fight: {
      const F = FIGHTS[a];
      if (sim || !F || F.raid || F.strider) break;
      const others = group(w, s.g).filter(m => m !== seatId && idle(m));
      if (!others.length) break; // the client falls back to a local battle
      startFight(w, seatId, a, [seatId, ...others].slice(0, 3), now, { ease: clamp(b, 0, 36) });
      break;
    }
    case OP.cmd: {
      if (!sim || (kind0(a) !== B.K.timing && d !== sim.id)) break;
      const [uid, kind] = [a >> 4, a & 15], u = sim.b.units[uid];
      if (!u || u.side !== 0 || u.owner !== seatId) break;
      if (kind === B.K.timing) { if (d) B.command(sim.b, uid, kind, b, d); break; }
      if (kind === B.K.auto) { sim.auto[seatId] = b ? 1 : 0; for (const v of sim.b.units) if (v.side === 0 && v.owner === seatId) v.auto = b ? 1 : 0; break; }
      if (kind === B.K.skill && b >= SKILLS.length || kind === B.K.item && b >= ITEMS.length || c >= sim.b.units.length) break;
      if (kind === B.K.flee && seatId !== sim.host) break;
      B.command(sim.b, uid, kind, kind === B.K.skill || kind === B.K.item ? b : 0, c);
      break;
    }
    case OP.quit: if (sim && (!a || a === sim.id)) dropFromFight(w, seatId); break;
    case OP.raid: {
      if (sim) break;
      if (w.raid.hp <= 0) newRaid(w);
      const mates = group(w, s.g).filter(m => m !== seatId && idle(m)).slice(0, 2);
      if (!mates.length) {
        const open = [...w._.sims.values()].find(q => q.raid && !q.b.over && q.seats.length < 3 && q.b.t < RAID.joinSec && q.b.raid.n === w.raid.n);
        if (open && takeSeat(w, open, seatId)) break;
      }
      startFight(w, seatId, FIGHT.raid.i, [seatId, ...mates], now);
      break;
    }
    case OP.join: {
      const q = w._.sims.get(a);
      if (sim || !q) break;
      if (q.raid || (s.g && q.seats.some(m => w.seats[m]?.g === s.g))) takeSeat(w, q, seatId);
      break;
    }
  }
  publish(w);
  return w;
}
function newRaid(w) { w.raid = { n: w.raid.n + 1, hp: RAID.pool, max: RAID.pool, hits: {}, won: w.raid.won, at: 0 }; }

// ---------------------------------------------------------------- clock
export function tick(w, now) {
  const I = w._;
  if (!I.last) I.last = now;
  const el = now - I.last;
  if (el < T.hubTickMs) return false;
  I.last = now;
  const dt = Math.min(0.25, el / 1000);
  let dirty = false, urgent = false;
  if (w.asks.some(q => q[2] < now)) { w.asks = w.asks.filter(q => q[2] >= now); urgent = true; }
  let raiding = false;
  for (const sim of [...I.sims.values()]) {
    const b = sim.b;
    if (!b.over) {
      try { B.step(b, dt); } catch { endFight(w, sim.id); urgent = true; continue; }
      dirty = true;
      if (sim.raid) {
        raiding = true;
        if (b.raid.n === w.raid.n && b.raid.dealt > 0 && w.raid.hp > 0) {
          const dmg = Math.min(w.raid.hp, Math.max(1, Math.round(b.raid.dealt * RAID.perParty * w.raid.max)));
          b.raid.dealt = 0; w.raid.hp -= dmg;
          for (const m of sim.seats) w.raid.hits[m] = (w.raid.hits[m] ?? 0) + Math.round(dmg / sim.seats.length);
          if (w.raid.hp <= 0) { w.raid.won++; w.raid.at = now; urgent = true; }
        }
        if (b.raid.n !== w.raid.n || w.raid.hp <= 0) { const boss = b.units.find(u => u.side); boss.hp = 0; boss.charge = 0; b.over = 1; b.q = []; }
        else { syncRaid(w, b); if (b.t > RAID.maxSec) b.over = 3; }
      } else if (b.t > FIGHT_MAX_SEC) b.over = 3;
      if (b.evn !== sim.sent || b.over) urgent = true;
    }
    // A finished fight lingers for late viewers but never holds its players.
    if (b.over) {
      if (!sim.endAt) { sim.endAt = now; urgent = true; for (const s of Object.values(w.seats)) if (s.f === sim.id) s.f = 0; }
      if (now - sim.endAt > KEEP_MS) { endFight(w, sim.id); urgent = true; }
    }
  }
  // An abandoned Echo mends itself.
  if (raiding) I.idleSince = 0;
  else if (w.raid.hp < w.raid.max) { I.idleSince ||= now; if (now - I.idleSince > (w.raid.hp <= 0 ? 15000 : RAID.lingerMs)) { newRaid(w); I.idleSince = 0; urgent = true; } }
  if (urgent || (dirty && now - I.push >= T.hubPushMs)) { I.push = now; publish(w); return true; }
  return false;
}

// ---------------------------------------------------------------- compact projection
const STS = ['haste', 'shell', 'regen', 'ascend', 'guard', 'cover', 'ward'];
const stBits = st => STS.reduce((m, k, i) => m | (st[k] ? 1 << i : 0), 0);
const bitsSt = m => { const o = {}; STS.forEach((k, i) => { if (m & (1 << i)) o[k] = 1; }); return o; };
const elBits = a => a.reduce((m, e) => m | (1 << ELEMENTS.indexOf(e)), 0);
const bitsEl = m => ELEMENTS.filter((_, i) => m & (1 << i));
const r1 = v => Math.round(v * 10) / 10;

export function pack(b) {
  return {
    f: b.f, lv: b.lv, t: r1(b.t), o: b.over, n: b.evn, bz: b.busy > 0 ? 1 : 0, cd: Math.ceil(b.cd ?? 0), it: b.items, as: b.assist ? 1 : 0, rd: b.raid ? b.raid.n : 0,
    s: [b.stats.combos, b.stats.perfects, b.stats.kos, b.stats.breaks, b.stats.reso, Math.round(b.stats.dmg), b.stats.heaves ?? 0],
    q: b.q.map(c => [c.u, c.k, c.i, ...(c.with ?? [])]),
    ev: b.ev.slice(-8),
    u: b.units.map(u => u.side === 0
      ? [u.h, u.lv, u.hp, u.mhp, u.mp, u.mmp, Math.floor(u.atb), Math.floor(u.rv), stBits(u.st), u.owner, (u.human ? 1 : 0) | (u.auto ? 2 : 0) | (u.summoned ? 4 : 0) | (u.ascended ? 8 : 0), u.aeon, u.relic, u.spells, u.str, u.mag, u.def, u.res, r1(u.spd), u.x, u.y]
      : [u.e, u.hp, u.mhp, r1(u.x), r1(u.y), stBits(u.st), r1(u.charge), r1(u.cmax ?? 0), u.cs ?? 0, u.ct ?? 0, u.brkHp ?? 0, r1(u.broken), elBits(u.weak), u.def, u.res, u.stolen]),
    nh: b.units.filter(u => !u.side).length,
  };
}
export function unpack(p, into) {
  const b = into ?? { units: [], ev: [], used: ITEMS.map(() => 0), loot: [] };
  Object.assign(b, { f: p.f, lv: p.lv, t: p.t, over: p.o, evn: p.n, busy: p.bz, items: p.it, assist: !!p.as, ease: 0, cd: p.cd, coop: true, raid: p.rd ? { shared: 1, n: p.rd } : null });
  const [combos, perfects, kos, breaks, reso, dmg, heaves] = p.s;
  b.stats = { combos, perfects, kos, breaks, reso, dmg, heaves };
  b.q = p.q.map(([u, k, i, ...w]) => ({ u, k, i, with: w.length ? w : undefined }));
  p.u.forEach((a, id) => {
    const u = (b.units[id] ??= { id });
    if (id < p.nh) {
      const [h, lv, hp, mhp, mp, mmp, atb, rv, st, owner, fl, aeon, relic, spells, str, mag, def, res, spd, x, y] = a;
      Object.assign(u, { side: 0, h, lv, hp, mhp, mp, mmp, atb, rv, st: bitsSt(st), owner, human: fl & 1, auto: fl & 2 ? 1 : 0, summoned: fl & 4 ? 1 : 0, ascended: fl & 8 ? 1 : 0, aeon, relic, spells, str, mag, def, res, spd, x, y, strider: 0 });
    } else {
      const [e, hp, mhp, x, y, st, charge, cmax, cs, ct, brkHp, broken, weak, def, res, stolen] = a;
      Object.assign(u, { side: 1, e, lv: p.lv, hp, mhp, mp: 0, mmp: 0, x, y, st: bitsSt(st), charge, cmax, cs, ct, brkHp, broken, weak: bitsEl(weak), def, res, stolen, atb: 0 });
    }
  });
  const last = b.ev.length ? b.ev[b.ev.length - 1].n : 0;
  for (const e of p.ev) if (e.n > last) b.ev.push(e);
  if (b.ev.length > 24) b.ev.splice(0, b.ev.length - 24);
  return b;
}
function publish(w) {
  w.fights = [...w._.sims.values()].map(sim => { sim.sent = sim.b.evn; return { id: sim.id, host: sim.host, m: sim.map, x: sim.x, y: sim.y, seats: sim.seats, b: pack(sim.b) }; });
}

// Rewards for a guest are measured against the guest's own level.
export function guestReward(b, lv) {
  const F = FIGHTS[b.f];
  return { xp: Math.round(xpStep(lv) * (F.raid ? 0.6 : F.boss ? 0.45 : 0.25)), gold: Math.round((14 + 9 * lv) * (F.boss ? 6 : 2.5)) };
}
export function raidScore(b, share) {
  return clamp(Math.round(1500 + Math.min(1, share) * 6000 + b.stats.combos * 60 + b.stats.reso * 150 + b.stats.perfects * 30 + b.stats.breaks * 100 + Math.max(0, 1500 - b.t * 10) - b.stats.kos * 100), 100, 100000);
}
