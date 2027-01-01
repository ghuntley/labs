// The shared realm of Carmora. The live hub and offline play run this same
// simulation: mobs, threat, telegraphs, the boss, parties, pacts and the AI
// adventurers. No imports, no browser globals, bounded state throughout.

export const TICK = 0.1;
export const MAX_LEVEL = 10;
export const PARTY_MAX = 4;
export const BOT_BASE = 5000000;
export const MAX_BOTS = 14;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const scale = (lvl) => 1 + 0.24 * (lvl - 1) + 0.02 * (lvl - 1) ** 2;
export const baseHp = (lvl) => Math.round(260 * scale(lvl));
export const baseDps = (lvl) => 24 * scale(lvl);

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- geography
// x grows east, z grows south. The cathedral stands at the northern head.
export const AREAS = [
  { id: 'town', name: 'Providence', sub: 'Sanctuary of the Provided', x: 8, z: 92, r: 27, lv: [1, 10] },
  { id: 'wood', name: 'The Borrowed Wood', sub: 'Levels 1–3', x: -62, z: 50, r: 40, lv: [1, 3] },
  { id: 'fen', name: 'The Catchment', sub: 'Levels 3–6', x: 60, z: 2, r: 40, lv: [3, 6] },
  { id: 'reach', name: 'Forkspire Heights', sub: 'Levels 6–8', x: -34, z: -58, r: 42, lv: [6, 8] },
  { id: 'sanctum', name: 'Cathedral of Proofs', sub: 'Level 8+ · Group', x: 14, z: -128, r: 30, lv: [8, 10] },
  { id: 'hollow', name: 'Ouroboros Hollow', sub: 'A place that ends where it began', x: 92, z: -82, r: 20, lv: [1, 10] },
];
export const ARENA = { x: 14, z: -128, r: 23 };
export const SPAWN = { x: 8, z: 96, yaw: Math.PI };

// Waystones double as respawn points and fast travel.
export const CAMPS = [
  { id: 'town', name: 'Providence', x: 8, z: 96 },
  { id: 'wood', name: 'Lender’s Rest', x: -27, z: 74 },
  { id: 'fen', name: 'Catchwell Landing', x: 22, z: 26 },
  { id: 'reach', name: 'Scopewatch', x: -2, z: -24 },
  { id: 'gate', name: 'Gate of Proofs', x: 10, z: -94 },
];

export const ROADS = [
  [[8, 92], [4, 70], [-27, 74], [-52, 58], [-70, 44]],
  [[4, 70], [10, 46], [22, 26], [50, 10], [70, -6]],
  [[-52, 58], [-30, 40], [10, 46]],
  [[22, 26], [12, 0], [-2, -24], [-30, -52], [-8, -80], [10, -94], [14, -106]],
  [[50, 10], [30, -14], [-2, -24]],
  [[70, -6], [84, -44], [92, -70]],
];

export function roadDist(x, z) {
  let best = 1e9;
  for (const road of ROADS) for (let i = 1; i < road.length; i++) {
    const [ax, az] = road[i - 1], [bx, bz] = road[i];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// Walkable region: union of discs and road corridors.
const LOBES = [[8, 92, 34], [-62, 50, 46], [60, 2, 46], [-34, -58, 48], [14, -128, 25], [92, -82, 22], [0, 30, 40], [10, -90, 16], [30, 52, 26], [8, -62, 30], [-20, 0, 34], [30, -40, 26]];
export function openness(x, z) {
  // >0 inside the valley (metres from the rim), <0 outside.
  let best = -1e9;
  for (const [cx, cz, r] of LOBES) best = Math.max(best, r - Math.hypot(x - cx, z - cz));
  if (best < 14) best = Math.max(best, 13 - roadDist(x, z));
  return best;
}
export function areaAt(x, z) {
  let best = null, score = 1e9;
  for (const a of AREAS) {
    const d = Math.hypot(x - a.x, z - a.z) / a.r;
    if (d < score) { score = d; best = a; }
  }
  return score < 1.35 ? best : null;
}
export const BOUNDS = { minX: -120, maxX: 125, minZ: -160, maxZ: 135 };

// ---------------------------------------------------------------- bestiary
// hp in seconds of one player's damage; hit as a fraction of player health.
export const KINDS = {
  wolf: { name: 'Bramble Gorefang', hp: 5, hit: 0.045, swing: 1.8, speed: 7.5, range: 2.6, r: 0.9, aggro: 7 },
  husk: { name: 'Dangling Husk', hp: 7, hit: 0.05, swing: 2.4, speed: 4.6, range: 3, r: 1.1, aggro: 7,
    special: { kind: 'slam', every: 9, dur: 1.8, r: 4.5, dmg: 0.18 } },
  stag: { name: 'Gnarlhorn, Twice-Freed', hp: 15, hit: 0.06, swing: 2.2, speed: 6.5, range: 3.8, r: 1.8, aggro: 8, elite: true,
    special: { kind: 'charge', every: 8, dur: 1.5, r: 3, len: 20, dmg: 0.24 } },
  leech: { name: 'Propagating Leech', hp: 4.5, hit: 0.04, swing: 1.5, speed: 6.5, range: 2.5, r: 0.9, aggro: 7, leech: 1.5 },
  acolyte: { name: 'Unhandled Acolyte', hp: 6, hit: 0.05, swing: 2.6, speed: 5.5, range: 17, r: 0.8, aggro: 10, ranged: true,
    special: { kind: 'hex', every: 8, dur: 2.4, dmg: 0.22, interrupt: true } },
  maw: { name: 'Old Swallowall', hp: 17, hit: 0.065, swing: 2.4, speed: 5, range: 4.2, r: 2.4, aggro: 9, elite: true,
    special: { kind: 'pool', every: 7, dur: 1.7, r: 4.5, dmg: 0.24 } },
  revenant: { name: 'Orphaned Revenant', hp: 6.5, hit: 0.055, swing: 2, speed: 6.5, range: 2.8, r: 0.9, aggro: 8,
    special: { kind: 'charge', every: 10, dur: 1.3, r: 2.2, len: 14, dmg: 0.16 } },
  golem: { name: 'Deadlock Colossus', hp: 9, hit: 0.075, swing: 2.8, speed: 4.2, range: 3.6, r: 1.5, aggro: 8,
    special: { kind: 'slam', every: 8, dur: 1.7, r: 6, dmg: 0.24 } },
  seer: { name: 'Racer Seer', hp: 6, hit: 0.055, swing: 2.6, speed: 5.5, range: 17, r: 0.8, aggro: 10, ranged: true,
    special: { kind: 'hex', every: 8, dur: 2.3, dmg: 0.24, interrupt: true } },
  twins: { name: 'Livelock, the Spinning', hp: 19, hit: 0.065, swing: 2.2, speed: 6, range: 4, r: 2, aggro: 9, elite: true,
    special: { kind: 'ring', every: 8, dur: 2, r: 13, r2: 5, dmg: 0.28 } },
  shard: { name: 'Forked Echo', hp: 7, hit: 0.05, swing: 2, speed: 6, range: 2.8, r: 1, aggro: 60, add: true },
  boss: { name: 'Valdris, the Unhandled', hp: 400, hit: 0.16, swing: 2.4, speed: 6, range: 6, r: 3.2, aggro: 0, boss: true },
  dummy: { name: 'Training Effigy', hp: 40, hit: 0, swing: 9, speed: 0, range: 0, r: 0.8, aggro: 0, dummy: true },
};
export const KIND_IDS = Object.keys(KINDS);

function spawns() {
  const out = [];
  const add = (kind, lvl, x, z) => out.push({ kind, lvl, x, z });
  add('dummy', 1, 19, 86);
  // Borrowed Wood
  [[-44, 52], [-50, 70], [-60, 62], [-58, 40], [-72, 66], [-40, 38], [-76, 56]].forEach(([x, z], i) => add('wolf', i < 4 ? 1 : 2, x, z));
  [[-70, 30], [-80, 30], [-82, 68], [-64, 80], [-52, 26]].forEach(([x, z]) => add('husk', 3, x, z));
  add('stag', 4, -94, 48);
  // The Catchment
  [[38, 22], [44, 0], [40, 34], [56, 28], [58, -14], [70, 22]].forEach(([x, z], i) => add('leech', i < 3 ? 4 : 5, x, z));
  [[48, -18], [66, 8], [76, 30], [74, 14], [62, 38], [74, -22]].forEach(([x, z], i) => add('acolyte', i < 3 ? 5 : 6, x, z));
  add('maw', 6, 94, 6);
  // Forkspire Heights
  [[-16, -40], [-30, -36], [-22, -62], [-44, -44], [-40, -68], [-14, -70]].forEach(([x, z], i) => add('revenant', i < 3 ? 6 : 7, x, z));
  [[-54, -56], [-56, -74], [-36, -84], [4, -62]].forEach(([x, z]) => add('golem', 7, x, z));
  [[-48, -30], [-64, -44], [-26, -88], [-6, -48]].forEach(([x, z]) => add('seer', 8, x, z));
  add('twins', 8, -68, -66);
  add('boss', 10, ARENA.x, ARENA.z - 6);
  for (let i = 0; i < 3; i++) add('shard', 9, ARENA.x, ARENA.z);
  return out;
}
export const SPAWNS = spawns();
export const BOSS = SPAWNS.findIndex((s) => s.kind === 'boss');
export const ADDS = SPAWNS.map((s, i) => (s.kind === 'shard' ? i : -1)).filter((i) => i >= 0);

export const MOB_HP = 1.9, MOB_DMG = 1.9;
export const mobMaxHp = (kind, lvl) => Math.round(KINDS[kind].hp * baseDps(lvl) * (KINDS[kind].boss ? 1.0 : KINDS[kind].add ? 1.3 : MOB_HP));

// ---------------------------------------------------------------- classes in the realm
export const ROLES = ['tank', 'ranged', 'melee', 'healer'];
export const BOT_NAMES = ['Brannoc', 'Ysolde', 'Kestrel', 'Morrow', 'Tamsin', 'Corvane', 'Odile', 'Rook', 'Sabetha', 'Vey', 'Ilsabet', 'Grimm', 'Nettle', 'Osric', 'Perrin', 'Wren'];

// ---------------------------------------------------------------- commands
export const OP = { HIT: 1, HEAL: 2, JOIN: 3, LEAVE: 4, INVITE: 5, MUSTER: 6, PACT: 7, WARD: 8, DISMISS: 9 };
export const HIT = { NORMAL: 0, HEAVY: 1, TAUNT: 2, KICK: 3, STUN: 4, DOT: 5 };
export const SHAPES = ['circle', 'cone', 'ring', 'line', 'soak', 'pool'];
export const CASTS = ['', 'slam', 'charge', 'hex', 'pool', 'ring', 'cleave', 'rain', 'burden', 'unhandled', 'collapse', 'fork', 'enrage'];
export const PACT_SEC = 12, PACT_CD = 40;

// ---------------------------------------------------------------- state
export function createRealm(seed = 1, opts = {}) {
  const r = {
    t: 0, rand: rng(seed), heroes: new Map(), parties: new Map(), mobs: [], teles: [], kills: [], invites: [],
    seq: 0, teleSeq: 0, killSeq: 0, nextParty: 1, nextBot: 0, fx: [], fxSeq: 0,
    boss: { phase: 0, start: 0, next: 0, step: 0, size: 0, enraged: false, lastKill: 0, shield: false },
    roamers: opts.roamers ?? 4, localDodge: !!opts.localDodge,
  };
  r.mobs = SPAWNS.map((s, i) => makeMob(i));
  balanceRoamers(r);
  return r;
}

function makeMob(i) {
  const s = SPAWNS[i], k = KINDS[s.kind];
  const max = mobMaxHp(s.kind, s.lvl);
  return {
    i, kind: s.kind, k, lvl: s.lvl, x: s.x, z: s.z, hx: s.x, hz: s.z, yaw: (i * 2.4) % 6.28,
    hp: k.add ? 0 : max, max, gen: 0, state: k.add ? 'gone' : 'idle', target: 0, threat: new Map(), tag: new Set(),
    swing: 1, spec: 4, cast: null, stun: 0, dead: 0, wander: 2 + (i % 5), wx: s.x, wz: s.z, taunt: 0, combat: 0, lock: 0,
  };
}

export function addHero(r, id, o = {}) {
  const h = {
    id, bot: !!o.bot, cls: o.cls ?? 0, lvl: o.lvl ?? 1, x: o.x ?? SPAWN.x, z: o.z ?? SPAWN.z, yaw: o.yaw ?? Math.PI,
    hp: 1000, alive: true, target: -1, party: 0, hurt: 0, hurtBy: -1, mend: 0, ward: 0, wardLeft: 0, wardT: 0,
    name: o.name ?? 0, owner: o.owner ?? 0, roam: !!o.roam, budget: 0, budgetT: 0, act: 0, actSeq: 0, cd: [0, 0, 0, 0], gcd: 0,
    evade: false, flags: 0, home: o.home ?? 0, think: 0, goal: null, rest: 0, online: true, look: o.look ?? 0, lastHit: -99,
  };
  r.heroes.set(id, h);
  if (!h.bot) balanceRoamers(r);
  return h;
}

export function removeHero(r, id) {
  const h = r.heroes.get(id);
  if (!h) return;
  leaveParty(r, h);
  r.heroes.delete(id);
  dropThreat(r, id);
  r.invites = r.invites.filter((v) => v.from !== id && v.to !== id);
  if (!h.bot) balanceRoamers(r);
}

function dropThreat(r, id) {
  for (const m of r.mobs) {
    m.threat.delete(id);
    m.tag.delete(id);
    if (m.target === id) m.target = 0;
  }
}

const humans = (r) => [...r.heroes.values()].filter((h) => !h.bot);

function newBot(r, cls, lvl, x, z, extra) {
  let n = 0;
  for (const h of r.heroes.values()) if (h.bot) n++;
  if (n >= MAX_BOTS) return null;
  const idx = r.nextBot++;
  return addHero(r, BOT_BASE + (idx % 90000), { bot: true, cls, lvl, x, z, name: idx % BOT_NAMES.length, ...extra });
}

function balanceRoamers(r) {
  const want = Math.max(0, r.roamers - Math.max(0, humans(r).length - 1));
  const have = [...r.heroes.values()].filter((h) => h.roam);
  while (have.length > want) {
    const b = have.pop();
    r.heroes.delete(b.id);
    dropThreat(r, b.id);
  }
  const spots = [[-40, 62, 2], [36, 14, 5], [-14, -34, 7], [14, 86, 4]];
  for (let n = have.length; n < want; n++) {
    const slot = [0, 1, 2, 3].find((s) => !have.some((b) => b.home === s)) ?? 0;
    const [x, z, lvl] = spots[slot];
    const b = newBot(r, (slot + 1 + (r.nextBot >> 2)) % 4, lvl, x, z, { roam: true, home: slot });
    if (!b) break;
    have.push(b);
  }
}

// ---------------------------------------------------------------- parties
export function members(r, h) {
  if (!h.party) return [h];
  const p = r.parties.get(h.party);
  return p ? p.members.map((id) => r.heroes.get(id)).filter(Boolean) : [h];
}
function makeParty(r, h) {
  if (h.party) return r.parties.get(h.party);
  const p = { id: r.nextParty++, members: [h.id], pact: 0, pactCd: 0, pactBy: 0 };
  r.parties.set(p.id, p);
  h.party = p.id;
  return p;
}
function leaveParty(r, h) {
  const p = r.parties.get(h.party);
  h.party = 0;
  if (!p) return;
  p.members = p.members.filter((id) => id !== h.id);
  const left = p.members.map((id) => r.heroes.get(id)).filter(Boolean);
  const people = left.filter((m) => !m.bot);
  if (!people.length || left.length < 2) {
    for (const m of left) {
      m.party = 0;
      if (m.bot) { r.heroes.delete(m.id); dropThreat(r, m.id); }
    }
    r.parties.delete(p.id);
  } else for (const m of left) if (m.bot && m.owner === h.id) m.owner = people[0].id;
}
function joinParty(r, h, other) {
  if (!other || other === h || other.bot || h.bot) return false;
  if (h.party && h.party === other.party) return false;
  const existing = r.parties.get(other.party);
  if (existing) {
    const list = members(r, other);
    if (list.filter((m) => !m.bot).length >= PARTY_MAX) return false;
    if (list.length >= PARTY_MAX) {
      const bot = list.filter((m) => m.bot).pop();
      existing.members = existing.members.filter((id) => id !== bot.id);
      r.heroes.delete(bot.id); dropThreat(r, bot.id);
    }
  }
  leaveParty(r, h);
  const p = makeParty(r, other);
  p.members.push(h.id);
  h.party = p.id;
  r.invites = r.invites.filter((v) => v.to !== h.id);
  return true;
}
function muster(r, h) {
  const p = makeParty(r, h);
  const order = [0, 3, 1, 2];
  let guard = 0;
  while (p.members.length < PARTY_MAX && guard++ < 8) {
    const list = members(r, h);
    const cls = order.find((c) => !list.some((m) => m.cls === c)) ?? order[guard % 4];
    const a = (p.members.length * 2.1);
    const b = newBot(r, cls, h.lvl, h.x + Math.cos(a) * 2.5, h.z + Math.sin(a) * 2.5, { owner: h.id });
    if (!b) {
      // Borrow a roamer's slot when the realm is crowded.
      const roamer = [...r.heroes.values()].find((m) => m.roam);
      if (!roamer) break;
      r.heroes.delete(roamer.id); dropThreat(r, roamer.id);
      continue;
    }
    b.party = p.id;
    p.members.push(b.id);
  }
  if (p.members.length < 2) { r.parties.delete(p.id); h.party = 0; }
}
export const pactOn = (r, h) => { const p = r.parties.get(h.party); return !!p && p.pact > r.t; };

// ---------------------------------------------------------------- input
export function setPose(r, id, s) {
  const h = r.heroes.get(id);
  if (!h) return;
  h.x = clamp(s.x, BOUNDS.minX, BOUNDS.maxX);
  h.z = clamp(s.z, BOUNDS.minZ, BOUNDS.maxZ);
  h.yaw = s.yaw;
  h.cls = s.cls; h.lvl = s.lvl;
  h.hp = s.hp;
  h.target = s.target;
  h.flags = s.flags || 0;
  h.look = s.look || 0;
  h.evade = !!(h.flags & 1);
  const alive = s.hp > 0;
  if (h.alive && !alive) dropThreat(r, id);
  h.alive = alive;
}

function fx(r, kind, a, b, v = 0) {
  r.fx.push([++r.fxSeq, kind, a, b, Math.round(v)]);
  if (r.fx.length > 14) r.fx.shift();
}
export const FX = { SWING: 1, BOLT: 2, BOT: 3, BOTHEAL: 4, KICKED: 5, PACT: 6, TAUNT: 7, BURST: 8 };

export function command(r, id, op, a = 0, b = 0, c = 0) {
  const h = r.heroes.get(id);
  if (!h) return false;
  switch (op) {
    case OP.HIT: {
      const m = r.mobs[a >> 4];
      if (!m || !h.alive || (m.gen & 15) !== (a & 15) || m.hp <= 0 || m.state === 'evade') return false;
      if (dist(h, m) > 48 + m.k.r) return false;
      // Casual authority with a ceiling: a burst allowance refilled over time.
      const cap = baseDps(h.lvl) * 9;
      h.budget = Math.min(cap * 1.6, h.budget + (r.t - h.budgetT) * cap * 0.6 + (h.budgetT ? 0 : cap));
      h.budgetT = r.t || 0.001;
      const dmg = Math.min(b, cap, Math.max(0, h.budget));
      h.budget -= dmg;
      if (dmg <= 0 && c !== HIT.TAUNT && c !== HIT.KICK) return false;
      hitMob(r, h, m, dmg, c);
      return true;
    }
    case OP.HEAL: case OP.WARD: {
      const t = r.heroes.get(a);
      if (!t || !t.alive || !h.alive || dist(h, t) > 50) return false;
      if (t !== h && (!h.party || t.party !== h.party)) return false;
      const amt = clamp(b, 0, 600);
      if (op === OP.HEAL) healHero(r, t, amt); else wardHero(r, t, amt);
      // Healing draws a little attention from whatever fights the target.
      for (const m of r.mobs) if (m.threat.has(t.id) && m.hp > 0) addThreat(m, h, amt * 0.004 * baseHp(h.lvl) * 0.5);
      return true;
    }
    case OP.JOIN: return joinParty(r, h, r.heroes.get(a));
    case OP.LEAVE: leaveParty(r, h); return true;
    case OP.INVITE: {
      const t = r.heroes.get(a);
      if (!t || t.bot || t === h || (h.party && t.party === h.party)) return false;
      r.invites = r.invites.filter((v) => v.from !== h.id && !(v.to === t.id && r.t - v.t > 20));
      if (r.invites.length < 8) r.invites.push({ from: h.id, to: t.id, t: r.t });
      return true;
    }
    case OP.MUSTER: muster(r, h); return true;
    case OP.DISMISS: {
      const p = r.parties.get(h.party);
      if (!p) return false;
      for (const m of members(r, h)) if (m.bot) { r.heroes.delete(m.id); dropThreat(r, m.id); }
      p.members = p.members.filter((mid) => r.heroes.has(mid));
      if (p.members.length < 2) { r.parties.delete(p.id); h.party = 0; }
      balanceRoamers(r);
      return true;
    }
    case OP.PACT: {
      const p = r.parties.get(h.party);
      if (!p || !h.alive || p.pactCd > r.t) return false;
      p.pact = r.t + PACT_SEC; p.pactCd = r.t + PACT_CD; p.pactBy = h.id;
      fx(r, FX.PACT, h.id, p.id);
      return true;
    }
  }
  return false;
}

function addThreat(m, h, v) { m.threat.set(h.id, (m.threat.get(h.id) || 0) + v); }

function healHero(r, t, permille) {
  if (t.bot) t.hp = Math.min(1000, t.hp + permille);
  else t.mend += Math.round(permille);
}
function wardHero(r, t, permille) {
  if (t.bot) { t.wardLeft = Math.max(t.wardLeft, permille); t.wardT = r.t + 8; }
  else t.ward += Math.round(permille);
}

function engage(r, m, h) {
  if (m.state === 'idle') {
    m.state = 'fight';
    m.swing = 1.2;
    m.spec = m.k.special ? 3 + r.rand() * 2 : 0;
    m.combat = r.t;
    if (!m.threat.has(h.id)) addThreat(m, h, 1);
    m.target = h.id;
    if (m.k.boss) startBoss(r, m);
    // Packs of the same kind close by answer the call, sparingly.
    if (!m.k.boss && !m.k.add && !m.k.elite && !m.k.dummy) {
      let pulled = 0;
      for (const o of r.mobs) if (o !== m && o.state === 'idle' && !o.k.elite && !o.k.boss && !o.k.dummy && dist(o, m) < 7 && pulled < 1) {
        pulled++; engage(r, o, h);
      }
    }
  }
}

export function hitMob(r, h, m, dmg, kind = HIT.NORMAL) {
  if (m.hp <= 0 || m.state === 'evade' || m.state === 'gone') return;
  engage(r, m, h);
  if (m.k.boss && r.boss.shield) dmg *= 0.25;
  dmg = Math.round(dmg);
  m.hp -= dmg;
  h.lastHit = r.t;
  const mult = (h.cls === 0 ? 3.2 : 1) * (kind === HIT.HEAVY ? 1.8 : 1);
  addThreat(m, h, dmg * mult + 1);
  if (!h.bot) m.tag.add(h.id);
  else if (h.party) for (const o of members(r, h)) if (!o.bot) m.tag.add(o.id);
  if (kind === HIT.TAUNT) {
    let top = 0;
    for (const v of m.threat.values()) top = Math.max(top, v);
    m.threat.set(h.id, top * 1.1 + 10);
    m.target = h.id; m.taunt = r.t + 3;
    fx(r, FX.TAUNT, h.id, m.i);
  }
  if ((kind === HIT.KICK || kind === HIT.STUN) && m.cast?.interrupt) {
    m.cast = null; m.lock = r.t + 1.5;
    fx(r, FX.KICKED, h.id, m.i);
    if (m.k.boss) m.exposed = r.t + 5;
  }
  if (kind === HIT.STUN && !m.k.boss && !m.k.elite) {
    m.stun = r.t + 1.5;
    if (m.cast) { r.teles = r.teles.filter((t) => t.src !== m.i || t.live); m.cast = null; }
  }
  if (m.k.boss && m.exposed > r.t) m.hp -= Math.round(dmg * 0.3);
  if (pactOn(r, h) && h.bot) healHero(r, h, (dmg / baseHp(h.lvl)) * 150);
  if (m.k.dummy) { if (m.hp < m.max * 0.2) m.hp = m.max; m.combat = r.t; return; }
  if (m.hp <= 0) killMob(r, m);
}

function killMob(r, m) {
  m.hp = 0; m.state = 'dead'; m.dead = r.t; m.cast = null; m.target = 0;
  r.teles = r.teles.filter((t) => t.src !== m.i);
  const credit = new Set();
  for (const id of m.tag) {
    const h = r.heroes.get(id);
    if (!h) continue;
    for (const o of members(r, h)) if (!o.bot && (o === h || dist(o, m) < 70)) credit.add(o.id);
  }
  let extra = 0;
  if (m.k.boss) {
    extra = Math.round((r.t - r.boss.start) * 10);
    r.boss.phase = 0; r.boss.shield = false; r.boss.lastKill = extra;
    for (const i of ADDS) { const a = r.mobs[i]; a.hp = 0; a.state = 'gone'; a.threat.clear(); a.cast = null; }
    r.teles = [];
  }
  if (credit.size) {
    r.kills.push([++r.killSeq, m.i, [...credit].slice(0, 8), extra]);
    if (r.kills.length > 10) r.kills.shift();
  }
  m.threat.clear(); m.tag.clear();
}

function resetMob(r, m) {
  m.threat.clear(); m.tag.clear(); m.target = 0; m.cast = null; m.stun = 0; m.exposed = 0;
  r.teles = r.teles.filter((t) => t.src !== m.i);
  if (m.k.add) { m.hp = 0; m.state = 'gone'; return; }
  m.state = 'evade';
  if (m.k.boss) {
    r.boss.phase = 0; r.boss.shield = false; r.boss.enraged = false;
    r.teles = [];
    for (const i of ADDS) { const a = r.mobs[i]; a.hp = 0; a.state = 'gone'; a.threat.clear(); a.tag.clear(); a.target = 0; }
  }
}

// Damage to a hero, in absolute points.
function hurtHero(r, h, dmg, src, kind = 0) {
  if (!h.alive || dmg <= 0) return;
  if (h.evade) return;
  const p = r.parties.get(h.party);
  if (p && p.pact > r.t) {
    const others = members(r, h).filter((o) => o !== h && o.alive && dist(o, h) < 45);
    if (others.length) {
      const share = dmg * 0.4;
      dmg -= share;
      // Shared blood is thinned: the pact absorbs a third of what it spreads.
      for (const o of others) applyHurt(r, o, (share * 0.66) / others.length, src);
    }
  }
  applyHurt(r, h, dmg, src, kind);
}
function applyHurt(r, h, dmg, src, kind = 0) {
  if (!h.bot) { h.hurt += Math.max(1, Math.round(dmg)); h.hurtBy = src; h.hurtKind = kind; return; }
  let pm = (dmg / (baseHp(h.lvl) * (h.cls === 0 ? 1.7 : 1.15))) * 1000;
  if (h.wardT > r.t && h.wardLeft > 0) { const a = Math.min(h.wardLeft, pm); h.wardLeft -= a; pm -= a; }
  h.hp -= pm;
  if (h.hp <= 0) {
    h.hp = 0; h.alive = false; h.rest = r.t + (h.roam ? 8 : 10);
    dropThreat(r, h.id);
  }
}

// ---------------------------------------------------------------- telegraphs
function tele(r, m, shape, o) {
  if (r.teles.length >= 12) r.teles.shift();
  const t = { id: ++r.teleSeq, src: m.i, shape, x: o.x ?? m.x, z: o.z ?? m.z, yaw: o.yaw ?? m.yaw, r: o.r, r2: o.r2 ?? 0,
    t0: r.t, dur: o.dur, dmg: o.dmg, kind: o.kind, live: 0, until: 0 };
  r.teles.push(t);
  return t;
}
// yaw 0 faces +z; forward = (sin yaw, cos yaw).
export function inShape(t, x, z, pad = 0) {
  const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
  switch (t.shape) {
    case 'circle': case 'pool': case 'soak': return d <= t.r + pad;
    case 'ring': return d <= t.r + pad && d >= t.r2 - pad;
    case 'cone': return d <= t.r + pad && (d < 1.5 || Math.abs(wrap(Math.atan2(dx, dz) - t.yaw)) <= t.r2 + pad / Math.max(d, 2));
    case 'line': {
      const fx_ = Math.sin(t.yaw), fz = Math.cos(t.yaw);
      const along = dx * fx_ + dz * fz, side = Math.abs(dx * fz - dz * fx_);
      return along >= -pad && along <= t.r2 + pad && side <= t.r + pad;
    }
  }
  return false;
}

function stepTeles(r) {
  for (const t of r.teles) {
    const m = r.mobs[t.src];
    if (!t.live && r.t - t.t0 >= t.dur) {
      t.live = 1;
      const inside = [...r.heroes.values()].filter((h) => h.alive && inShape(t, h.x, h.z, h.bot ? 0 : t.shape === 'soak' ? 0.6 : -0.35));
      if (t.shape === 'soak') {
        const fighters = [...r.heroes.values()].filter((h) => h.alive && m.threat.has(h.id));
        if (!inside.length) for (const h of fighters) hurtHero(r, h, t.dmg * 0.45, t.src, CASTS.indexOf(t.kind));
        else for (const h of inside) hurtHero(r, h, t.dmg / Math.max(1, inside.length) * (inside.length === 1 ? 0.6 : 1), t.src, CASTS.indexOf(t.kind));
      } else {
        for (const h of inside) {
          if (h.roam && !m.threat.has(h.id)) continue;
          if (!h.bot && r.localDodge) continue;
          hurtHero(r, h, t.dmg, t.src, CASTS.indexOf(t.kind));
        }
      }
      if (t.kind === 'charge') {
        m.x = clamp(t.x + Math.sin(t.yaw) * t.r2, BOUNDS.minX, BOUNDS.maxX);
        m.z = clamp(t.z + Math.cos(t.yaw) * t.r2, BOUNDS.minZ, BOUNDS.maxZ);
      }
      fx(r, FX.BURST, t.src, t.id);
      t.until = r.t + (t.shape === 'pool' ? 6 : 0.5);
      t.tickAt = r.t + 1;
    } else if (t.live && t.shape === 'pool' && r.t >= t.tickAt) {
      t.tickAt = r.t + 1;
      for (const h of r.heroes.values()) if (h.alive && !h.roam && inShape(t, h.x, h.z)) {
        if (!h.bot && r.localDodge) continue;
        hurtHero(r, h, t.dmg * 0.35, t.src, CASTS.indexOf(t.kind));
      }
    }
  }
  if (r.teles.some((t) => t.live && r.t >= t.until)) r.teles = r.teles.filter((t) => !(t.live && r.t >= t.until));
}

// ---------------------------------------------------------------- mobs
function moveTo(e, x, z, speed, dt, stop = 0) {
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
  if (d <= stop + 0.01) return true;
  const s = Math.min(d - stop, speed * dt);
  e.x += (dx / d) * s; e.z += (dz / d) * s;
  e.yaw = Math.atan2(dx, dz);
  return d - s <= stop + 0.05;
}
const face = (e, o) => { e.yaw = Math.atan2(o.x - e.x, o.z - e.z); };

function pickTarget(r, m) {
  let cur = r.heroes.get(m.target);
  if (cur && (!cur.alive || !cur.online)) cur = null;
  let best = null, top = -1;
  for (const [id, v] of m.threat) {
    const h = r.heroes.get(id);
    if (!h || !h.alive) { m.threat.delete(id); continue; }
    if (!h.online) continue;
    if (v > top) { top = v; best = h; }
  }
  if (!best) return null;
  if (cur && m.threat.has(cur.id)) {
    if (m.taunt > r.t) return cur;
    // The classic rule: pull aggro at 110% in melee, 130% at range.
    const need = (m.threat.get(cur.id) || 0) * (dist(best, m) < 8 ? 1.1 : 1.3);
    if (best !== cur && top < need) return cur;
  }
  m.target = best.id;
  return best;
}

const mobHit = (m, frac) => frac * baseHp(m.lvl) * (m.k.boss || m.k.add ? 1.0 : MOB_DMG);

function stepMob(r, m, dt) {
  const k = m.k;
  if (m.state === 'gone') return;
  if (m.state === 'dead') {
    const wait = k.boss ? 45 : k.add ? 1e9 : k.elite ? 30 : 22;
    if (k.add) { if (r.t - m.dead > 3) m.state = 'gone'; return; }
    if (r.t - m.dead > wait) {
      const gen = (m.gen + 1) & 15;
      Object.assign(m, makeMob(m.i), { gen });
    }
    return;
  }
  if (k.dummy) {
    if (m.state === 'fight' && r.t - m.combat > 6) { m.state = 'idle'; m.hp = m.max; m.threat.clear(); m.tag.clear(); m.target = 0; }
    return;
  }
  if (m.state === 'evade') {
    m.hp = Math.min(m.max, m.hp + m.max * dt * 0.5);
    if (moveTo(m, m.hx, m.hz, 14, dt, 0.2)) {
      m.state = 'idle';
      if (k.boss) { m.max = mobMaxHp('boss', m.lvl); m.yaw = 0; }
      m.hp = m.max; m.gen = (m.gen + 1) & 15;
    }
    return;
  }
  if (m.state === 'idle') {
    if (k.boss) {
      m.yaw = 0;
      for (const h of r.heroes.values()) if (!h.bot && h.alive && h.online && Math.hypot(h.x - ARENA.x, h.z - ARENA.z) < ARENA.r - 7) { engage(r, m, h); break; }
      return;
    }
    for (const h of r.heroes.values()) {
      if (h.bot || !h.alive || !h.online) continue;
      const reach = k.aggro * clamp(0.85 + (m.lvl - h.lvl) * 0.15, 0.4, 1.25);
      if (Math.abs(h.x - m.x) < reach && Math.abs(h.z - m.z) < reach && dist(h, m) < reach) { engage(r, m, h); return; }
    }
    if (!k.elite) {
      m.wander -= dt;
      if (m.wander <= 0) {
        m.wander = 5 + r.rand() * 6;
        const a = r.rand() * 6.283, d = r.rand() * 3.5;
        m.wx = m.hx + Math.cos(a) * d; m.wz = m.hz + Math.sin(a) * d;
      }
      moveTo(m, m.wx, m.wz, 1.4, dt, 0.1);
    }
    return;
  }
  // fighting
  const tgt = pickTarget(r, m);
  if (!tgt) { resetMob(r, m); return; }
  if (k.boss) {
    if (Math.hypot(tgt.x - ARENA.x, tgt.z - ARENA.z) > ARENA.r + 8) {
      m.threat.delete(tgt.id); m.target = 0;
      if (!pickTarget(r, m)) resetMob(r, m);
      return;
    }
  } else if (!k.add && Math.hypot(m.x - m.hx, m.z - m.hz) > 36) { resetMob(r, m); return; }
  if (m.stun > r.t) return;

  if (k.boss) stepBoss(r, m, tgt, dt);
  if (m.state !== 'fight') return;

  if (m.cast) {
    if (r.t >= m.cast.t0 + m.cast.dur) {
      const c = m.cast; m.cast = null;
      if (c.kind === 'hex') {
        const v = r.heroes.get(c.on) || tgt;
        if (v.alive) { hurtHero(r, v, mobHit(m, k.special.dmg), m.i, CASTS.indexOf('hex')); fx(r, FX.BOLT, m.i, v.id, 1); }
      } else if (c.kind === 'unhandled') {
        for (const h of r.heroes.values()) if (h.alive && m.threat.has(h.id)) hurtHero(r, h, mobHit(m, 0.5), m.i, CASTS.indexOf('unhandled'));
        fx(r, FX.BURST, m.i, 0);
      }
    }
    return;
  }
  if (m.lock > r.t) return;

  const d = dist(m, tgt);
  if (k.special) {
    m.spec -= dt;
    if (m.spec <= 0 && d < (k.special.kind === 'slam' || k.special.kind === 'ring' ? k.special.r : 22)) {
      const s = k.special;
      m.spec = s.every * (0.85 + r.rand() * 0.3);
      face(m, tgt);
      m.cast = { kind: s.kind, t0: r.t, dur: s.dur, interrupt: !!s.interrupt, on: tgt.id };
      const dmg = mobHit(m, s.dmg);
      if (s.kind === 'slam') tele(r, m, 'circle', { r: s.r, dur: s.dur, dmg, kind: 'slam' });
      if (s.kind === 'ring') tele(r, m, 'ring', { r: s.r, r2: s.r2, dur: s.dur, dmg, kind: 'ring' });
      if (s.kind === 'pool') tele(r, m, 'circle', { x: tgt.x, z: tgt.z, r: s.r, dur: s.dur, dmg, kind: 'pool' });
      if (s.kind === 'charge') tele(r, m, 'line', { r: s.r, r2: Math.max(8, Math.min(s.len, d + 5)), dur: s.dur, dmg, kind: 'charge' });
      return;
    }
  }
  const reachM = k.range + (k.ranged ? 0 : 0.4);
  if (d > reachM) moveTo(m, tgt.x, tgt.z, k.speed * (k.boss && r.boss.enraged ? 1.3 : 1), dt, k.ranged ? k.range - 3 : k.range * 0.85);
  else face(m, tgt);
  m.swing -= dt;
  if (m.swing <= 0 && d <= reachM + 0.8) {
    m.swing = k.swing * (k.boss && r.boss.enraged ? 0.75 : 1);
    let dmg = mobHit(m, k.hit) * (0.9 + r.rand() * 0.2);
    if (k.boss && r.boss.enraged) dmg *= 1.3;
    hurtHero(r, tgt, dmg, m.i);
    if (k.leech) m.hp = Math.min(m.max, m.hp + dmg * k.leech);
    fx(r, k.ranged ? FX.BOLT : FX.SWING, m.i, tgt.id, dmg);
  }
}

// ---------------------------------------------------------------- the boss
function bossCrowd(r) {
  return [...r.heroes.values()].filter((h) => h.alive && !h.roam && h.online && Math.hypot(h.x - ARENA.x, h.z - ARENA.z) < ARENA.r + 14);
}
function startBoss(r, m) {
  const crowd = bossCrowd(r);
  const n = clamp(crowd.length, 1, 10);
  // Tuned for a party of four; a lone challenger faces a thinner king.
  const f = n >= 4 ? 1 + (n - 4) * 0.22 : [0.6, 0.6, 0.72, 0.86][n];
  m.max = m.hp = Math.round(mobMaxHp('boss', m.lvl) * f);
  Object.assign(r.boss, { phase: 1, start: r.t, next: r.t + 5, step: 0, size: n, enraged: false, shield: false });
  for (const h of crowd) if (!m.threat.has(h.id)) addThreat(m, h, 1);
}
export const ROTATION = {
  1: ['cleave', 'rain', 'burden', 'unhandled', 'cleave', 'rain'],
  2: ['collapse', 'rain', 'unhandled', 'burden', 'cleave'],
  3: ['collapse', 'rain', 'burden', 'unhandled', 'cleave', 'rain'],
};
function stepBoss(r, m, tgt, dt) {
  const b = r.boss, frac = m.hp / m.max;
  for (const h of bossCrowd(r)) if (!m.threat.has(h.id) && Math.hypot(h.x - ARENA.x, h.z - ARENA.z) < ARENA.r) addThreat(m, h, 1);
  if (b.phase === 1 && frac < 0.65) {
    b.phase = 2; b.step = 0; b.shield = true;
    m.cast = { kind: 'fork', t0: r.t, dur: 2, interrupt: false };
    b.next = r.t + 6;
    const n = b.size >= 3 ? 3 : 2;
    const crowd = bossCrowd(r);
    for (let j = 0; j < n; j++) {
      const a = r.mobs[ADDS[j]], ang = (j / n) * 6.283 + 0.6;
      Object.assign(a, makeMob(a.i), { gen: (a.gen + 1) & 15 });
      a.x = a.hx = ARENA.x + Math.cos(ang) * 13; a.z = a.hz = ARENA.z + Math.sin(ang) * 13;
      a.max = a.hp = Math.round(mobMaxHp('shard', a.lvl) * (b.size >= 4 ? 1.6 : 1));
      a.state = 'fight'; a.combat = r.t;
      const v = crowd[j % Math.max(1, crowd.length)] || tgt;
      addThreat(a, v, 5); a.target = v.id;
    }
    return;
  }
  if (b.shield && ADDS.every((i) => r.mobs[i].hp <= 0)) { b.shield = false; m.exposed = r.t + 6; }
  if (b.phase === 2 && frac < 0.3) {
    b.phase = 3; b.step = 0; b.enraged = true;
    m.cast = { kind: 'enrage', t0: r.t, dur: 2, interrupt: false };
    b.next = r.t + 4;
    return;
  }
  if (m.cast || r.t < b.next) return;
  const rot = ROTATION[b.phase];
  const kind = rot[b.step++ % rot.length];
  b.next = r.t + (b.phase === 3 ? 6 : b.phase === 2 ? 7.5 : 8);
  const crowd = [...m.threat.keys()].map((id) => r.heroes.get(id)).filter((h) => h && h.alive);
  const pickOne = () => {
    const people = crowd.filter((h) => !h.bot);
    const pool = people.length && r.rand() < 0.6 ? people : crowd;
    return pool[Math.floor(r.rand() * pool.length)] || tgt;
  };
  const cast = (dur, interrupt = false) => { m.cast = { kind, t0: r.t, dur, interrupt, on: tgt.id }; };
  switch (kind) {
    case 'cleave':
      face(m, tgt); cast(1.8);
      tele(r, m, 'cone', { r: 15, r2: 0.75, dur: 1.8, dmg: mobHit(m, 0.38), kind });
      break;
    case 'rain': {
      cast(1.2);
      const chosen = crowd.slice().sort((p, q) => (p.bot - q.bot) || r.rand() - 0.5).slice(0, 4);
      for (const h of chosen) tele(r, m, b.phase > 1 ? 'pool' : 'circle', { x: h.x, z: h.z, r: 4.2, dur: 2.2, dmg: mobHit(m, 0.3), kind });
      break;
    }
    case 'burden': {
      cast(1.2);
      const a = r.rand() * 6.283;
      tele(r, m, 'soak', { x: ARENA.x + Math.cos(a) * 9, z: ARENA.z + Math.sin(a) * 9, r: 5, dur: 4.5, dmg: mobHit(m, b.size >= 3 ? 1.0 : 0.6), kind });
      b.next += 1.5;
      break;
    }
    case 'unhandled':
      cast(3.2, true);
      break;
    case 'collapse':
      cast(2.6);
      tele(r, m, 'ring', { r: 30, r2: 7.5, dur: 2.6, dmg: mobHit(m, 0.4), kind });
      break;
  }
}

// ---------------------------------------------------------------- adventurers
const inDanger = (r, x, z, pad = 0.8) => r.teles.find((t) => t.shape !== 'soak' && (!t.live || t.shape === 'pool') && inShape(t, x, z, pad));

function safeSpot(r, b, t) {
  let best = null, bd = 1e9;
  for (let ring = 3; ring <= 18; ring += 3) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283, x = b.x + Math.cos(a) * ring, z = b.z + Math.sin(a) * ring;
      if (inDanger(r, x, z, 1.2)) continue;
      if (r.boss.phase && Math.hypot(x - ARENA.x, z - ARENA.z) > ARENA.r - 1) continue;
      const d = ring + Math.hypot(x - t.x, z - t.z) * 0.01;
      if (d < bd) { bd = d; best = { x, z }; }
    }
    if (best) return best;
  }
  return { x: b.x, z: b.z };
}

function botAct(r, b, m, mult, kind = HIT.NORMAL, slot = 0) {
  const dmg = baseDps(b.lvl) * mult * (pactOn(r, b) ? 1.25 : 1) * (b.roam ? 0.8 : 0.7);
  b.act = slot; b.actSeq = (b.actSeq + 1) & 255;
  face(b, m);
  fx(r, FX.BOT, b.id, m.i, dmg);
  hitMob(r, b, m, dmg, kind);
}

function stepBot(r, b, dt) {
  if (!b.alive) {
    if (r.t < b.rest) return;
    const owner = r.heroes.get(b.owner);
    if (!b.roam && r.boss.phase && r.mobs[BOSS].state === 'fight' && r.t < b.rest + 15) return;
    b.alive = true; b.hp = 700;
    if (owner) { b.x = owner.x + 1.5; b.z = owner.z + 1.5; }
    else { const c = CAMPS[Math.min(3, [1, 2, 3, 0][b.home])]; b.x = c.x; b.z = c.z; }
    return;
  }
  b.gcd -= dt;
  for (let i = 0; i < 4; i++) b.cd[i] -= dt;
  const owner = b.roam ? null : r.heroes.get(b.owner);
  if (!b.roam && !owner) return;
  if (owner) {
    b.lvl = Math.max(...members(r, b).filter((h) => !h.bot).map((h) => h.lvl), 1);
    if (dist(b, owner) > 60) { b.x = owner.x + 2; b.z = owner.z + 1; dropThreat(r, b.id); }
  }
  const group = b.roam ? [b] : members(r, b);

  // choose a foe
  let foe = null;
  if (b.roam) {
    foe = r.mobs.find((m) => m.state === 'fight' && m.threat.has(b.id)) || null;
    if (!foe && b.target >= 0) { const m = r.mobs[b.target]; if (m.state === 'idle' || (m.state === 'fight' && m.threat.has(b.id))) foe = m; }
    if (!foe) {
      b.target = -1;
      b.think -= dt;
      if (b.think <= 0 && b.hp > 600) {
        b.think = 6 + r.rand() * 8;
        const opts = r.mobs.filter((m) => m.state === 'idle' && !m.k.elite && !m.k.boss && !m.k.dummy && Math.abs(m.lvl - b.lvl) <= 1 && dist(m, b) < 45 &&
          !humans(r).some((h) => dist(h, m) < 14));
        if (opts.length && b.home !== 3) { foe = opts[Math.floor(r.rand() * opts.length)]; b.target = foe.i; }
        else {
          const c = b.home === 3 ? { x: 8, z: 90 } : CAMPS[b.home + 1];
          b.goal = { x: c.x + (r.rand() - 0.5) * 16, z: c.z + (r.rand() - 0.5) * 12 };
        }
      }
    }
  } else {
    let bestScore = 1e9;
    for (const m of r.mobs) {
      if (m.state !== 'fight' || m.hp <= 0) continue;
      if (m.k.dummy && !(owner.target === m.i && r.t - owner.lastHit < 4)) continue;
      if (!group.some((g) => m.threat.has(g.id))) continue;
      if (dist(m, owner) > 45) continue;
      let s = dist(m, b);
      if (owner.target === m.i) s -= 15;
      if (m.k.add) s -= 40;
      if (s < bestScore) { bestScore = s; foe = m; }
    }
  }
  b.target = foe ? foe.i : -1;

  // healer duties, in or out of combat
  if (b.cls === 3 && b.gcd <= 0) {
    const hurtOnes = group.filter((g) => g.alive && g.hp < 720 && dist(g, b) < 35).sort((p, q) => p.hp - q.hp);
    const low = hurtOnes[0];
    if (low) {
      if (b.cd[1] <= 0 && low.hp < 450) { wardHero(r, low, 220); b.cd[1] = 12; }
      healHero(r, low, b.cd[0] <= 0 ? 200 : 110);
      if (b.cd[0] <= 0) b.cd[0] = 5;
      b.gcd = 1.8; b.act = 1; b.actSeq = (b.actSeq + 1) & 255;
      face(b, low);
      fx(r, FX.BOTHEAL, b.id, low.id, 150);
      if (foe) addThreat(foe, b, baseDps(b.lvl) * 0.8);
    }
  }

  // mechanics first
  const soak = !b.roam && r.teles.find((t) => t.shape === 'soak' && !t.live);
  if (soak && foe) {
    const a = b.id * 1.7;
    moveTo(b, soak.x + Math.cos(a) * 2, soak.z + Math.sin(a) * 2, 9, dt, 0.3);
  } else {
    const danger = inDanger(r, b.x, b.z, 0.5);
    // Roamers are fallible; companions mostly are not. Tanks hold a cleave.
    const holds = danger && danger.shape === 'cone' && foe && foe.target === b.id;
    if (danger && !holds && !(b.roam && b.id % 2)) {
      if (!b.goal || !b.fleeing || inDanger(r, b.goal.x, b.goal.z, 0.5)) b.goal = safeSpot(r, b, danger);
      b.fleeing = true;
    } else if (b.fleeing && (!b.goal || moveTo(b, b.goal.x, b.goal.z, 9, dt, 0.3) || !r.teles.length)) {
      if (!r.teles.some((t) => !t.live && t.shape !== 'soak')) { b.fleeing = false; b.goal = null; }
    }
    if (b.fleeing && b.goal) {
      moveTo(b, b.goal.x, b.goal.z, 9.5, dt, 0.3);
      if (danger && b.cls !== 1 && b.cls !== 3) return;
    } else if (foe) {
      const ranged = b.cls === 1 || b.cls === 3;
      const want = ranged ? 13 : foe.k.r + 1.6;
      const d = dist(b, foe);
      if (d > want + (ranged ? 6 : 0.8)) moveTo(b, foe.x, foe.z, 9, dt, want);
      else if (!ranged && foe.target !== b.id && foe.k.boss) {
        // flank the king
        const a = foe.yaw + (b.id % 2 ? 2.2 : -2.2);
        moveTo(b, foe.x + Math.sin(a) * want, foe.z + Math.cos(a) * want, 7, dt, 0.5);
      }
      face(b, foe);
    } else if (owner) {
      const idx = Math.max(0, group.filter((g) => g.bot).indexOf(b));
      const a = owner.yaw + [1.9, -1.9, 2.45][idx % 3], rr = idx === 2 ? 5.6 : 3.4;
      const gx = owner.x + Math.sin(a) * rr, gz = owner.z + Math.cos(a) * rr;
      const d = Math.hypot(gx - b.x, gz - b.z);
      if (d > 1.5 || b.moving) b.moving = !moveTo(b, gx, gz, clamp(d * 1.6, 4, 16), dt, 0.6);
      b.hp = Math.min(1000, b.hp + 60 * dt);
    } else {
      if (b.goal && moveTo(b, b.goal.x, b.goal.z, 4.5, dt, 0.5)) b.goal = null;
      b.hp = Math.min(1000, b.hp + 80 * dt);
    }
  }
  if (!foe) return;
  const ranged = b.cls === 1 || b.cls === 3;
  const d = dist(b, foe);
  // Tanks open with a challenge from range.
  if (b.cls === 0 && b.cd[0] <= 0 && d < 25 && !b.roam) {
    const loose = r.mobs.find((m) => m.state === 'fight' && !m.k.dummy && m.target !== b.id && dist(m, b) < 25 &&
      group.some((g) => g.id === m.target && g.cls !== 0));
    if (loose) { b.cd[0] = 6; botAct(r, b, loose, 1, HIT.TAUNT, 1); b.gcd = 0.8; return; }
  }
  if (d > (ranged ? 26 : foe.k.r + 3.5)) return;
  // interrupts
  const casting = r.mobs.find((m) => m.cast?.interrupt && r.t - m.cast.t0 > 1.3 && dist(m, b) < (ranged ? 28 : m.k.r + 5) && group.some((g) => m.threat.has(g.id)));
  if (casting && b.cd[2] <= 0 && b.cls !== 3) {
    b.cd[2] = 14;
    // Leave the player the first chance; companions cover most of the rest.
    if (r.rand() < 0.75) { botAct(r, b, casting, 0.5, HIT.KICK, 2); return; }
  }
  if (b.gcd > 0) return;
  b.gcd = 1.3 + r.rand() * 0.3;
  if (b.cls === 0 && b.cd[1] <= 0 && b.hp < 700) { wardHero(r, b, 250); b.cd[1] = 12; }
  if (b.cls !== 3 && b.cd[3] <= 0 && b.hp < 500) { healHero(r, b, 200); b.cd[3] = 15; }
  const ownerTank = group.some((g) => !g.bot && g.cls === 0);
  let mult = [1.0, 1.45, 1.5, 0.8][b.cls];
  if (ownerTank && b.cls !== 0 && (foe.threat.get(b.id) || 0) > (foe.threat.get(foe.target) || 0) * 0.9 && foe.target !== b.id) mult *= 0.5;
  if (b.cd[1] <= 0 && b.cls !== 0 && b.cls !== 3) { b.cd[1] = 7; botAct(r, b, foe, mult * 2, HIT.NORMAL, 3); }
  else botAct(r, b, foe, mult, HIT.NORMAL, 0);
}

// ---------------------------------------------------------------- step
export function step(r, dt = TICK) {
  r.t += dt;
  for (const m of r.mobs) stepMob(r, m, dt);
  stepTeles(r);
  for (const h of r.heroes.values()) if (h.bot) stepBot(r, h, dt);
  if (r.invites.length) r.invites = r.invites.filter((v) => r.t - v.t < 20);
}

// ---------------------------------------------------------------- wire view
const q = (v) => Math.round(v * 10);
const qa = (a) => ((Math.round((a / 6.2832) * 64) % 64) + 64) % 64;
const STATES = ['idle', 'fight', 'evade', 'dead', 'gone'];

export function encode(r) {
  const cs = (t) => Math.max(0, Math.round(t * 10));
  return {
    t: cs(r.t),
    // mob: [x, z, hp, max, target, packed(state|gen|yaw), cast, castLeft, castDur]
    m: r.mobs.map((m) => {
      const packed = STATES.indexOf(m.state) | (m.gen << 3) | (qa(m.yaw) << 7) | ((m.stun > r.t) << 13) | ((m.exposed > r.t) << 14);
      const row = [q(m.x), q(m.z), Math.ceil(m.hp), packed];
      if (m.state === 'fight' || m.max !== mobMaxHp(m.kind, m.lvl)) {
        row.push(m.target, Math.round(m.max));
        if (m.cast) row.push(CASTS.indexOf(m.cast.kind) * 2 + (m.cast.interrupt ? 1 : 0), cs(m.cast.t0 + m.cast.dur - r.t), cs(m.cast.dur));
      }
      return row;
    }),
    // per-human ledgers and threat on their target
    h: humans(r).map((h) => {
      const m = r.mobs[h.target];
      let th = 0;
      if (m && m.state === 'fight' && m.threat.has(h.id)) {
        const top = m.threat.get(m.target) || 1;
        th = m.target === h.id ? 100 : clamp(Math.round(((m.threat.get(h.id) || 0) / top) * 100), 1, 99);
      }
      return [h.id, h.party, h.hurt, h.hurtBy, h.mend, h.ward, th, h.hurtKind || 0];
    }),
    b: [...r.heroes.values()].filter((h) => h.bot).map((h) => [h.id, q(h.x), q(h.z), Math.ceil(h.hp / 10), h.cls | (h.lvl << 2) | (qa(h.yaw) << 6) | ((h.roam ? 1 : 0) << 12), h.party, h.name, h.target, h.act | (h.actSeq << 3)]),
    p: [...r.parties.values()].map((p) => [p.id, cs(p.pact - r.t), cs(p.pactCd - r.t), p.pactBy]),
    g: r.teles.map((t) => [t.id, t.src, SHAPES.indexOf(t.shape), q(t.x), q(t.z), Math.round(t.yaw * 100), q(t.r), t.shape === 'cone' ? Math.round(t.r2 * 100) : q(t.r2), Math.round((r.t - t.t0) * 100), cs(t.dur), Math.round(t.dmg), CASTS.indexOf(t.kind)]),
    k: r.kills,
    f: r.fx,
    i: r.invites.map((v) => [v.from, v.to]),
    B: [r.boss.phase, r.boss.shield ? 1 : 0, r.boss.phase ? cs(r.t - r.boss.start) : 0, r.boss.size],
  };
}

export function decode(w) {
  const da = (a) => (a / 64) * 6.2832;
  return {
    t: w.t / 10,
    mobs: w.m.map((row, i) => {
      const s = SPAWNS[i], p = row[3];
      return {
        i, kind: s.kind, k: KINDS[s.kind], lvl: s.lvl, x: row[0] / 10, z: row[1] / 10, hp: row[2],
        state: STATES[p & 7], gen: (p >> 3) & 15, yaw: da((p >> 7) & 63), stun: !!((p >> 13) & 1), exposed: !!((p >> 14) & 1),
        target: row[4] ?? 0, max: row[5] ?? mobMaxHp(s.kind, s.lvl),
        cast: row[6] ? { kind: CASTS[row[6] >> 1], interrupt: !!(row[6] & 1), left: row[7] / 10, dur: row[8] / 10 } : null,
      };
    }),
    heroes: new Map(w.h.map(([id, party, hurt, hurtBy, mend, ward, threat, hk]) => [id, { id, party, hurt, hurtBy, mend, ward, threat, hurtKind: CASTS[hk] || '' }])),
    bots: w.b.map(([id, x, z, hp, p, party, name, target, act]) => ({
      id, x: x / 10, z: z / 10, hp: hp * 10, cls: p & 3, lvl: (p >> 2) & 15, yaw: da((p >> 6) & 63), roam: !!((p >> 12) & 1),
      party, name: BOT_NAMES[name] || 'Stranger', target, act: act & 7, actSeq: act >> 3,
    })),
    parties: new Map(w.p.map(([id, pact, cd, by]) => [id, { id, pact: pact / 10, cd: cd / 10, by }])),
    teles: w.g.map(([id, src, sh, x, z, yaw, rr, r2, age, dur, dmg, kind]) => ({
      id, src, shape: SHAPES[sh], x: x / 10, z: z / 10, yaw: yaw / 100, r: rr / 10, r2: SHAPES[sh] === 'cone' ? r2 / 100 : r2 / 10,
      age: age / 100, dur: dur / 10, dmg, kind: CASTS[kind],
    })),
    kills: w.k, fx: w.f, invites: w.i,
    boss: { phase: w.B[0], shield: !!w.B[1], time: w.B[2] / 10, size: w.B[3] },
  };
}
