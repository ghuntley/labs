// Shared sortie rules. This exact module runs in the browser (offline play and
// prediction) and on the realtime hub, which owns the sortie clock, enemy
// health, kill credit and the squadron overdrive. No imports, no I/O.

export const R = {
  seats: 4,
  introMs: 4000,
  combatMs: 64000,
  outroMs: 9000,
  bossAtMs: 16000,
  bossLimitMs: 150000,
  victoryMs: 14000,
  graceMs: 1500,          // late hits accepted around an enemy's window
  crossfireMs: 1500,
  crossfireMul: 1.5,
  overdriveMs: 10000,
  linkMax: 1000,
  linkPerKill: 10,
  linkPerCross: 25,
  linkPerSave: 100,
  linkPerTick: 8,
  saveGapMs: 2500,
  maxHit: 400,
  hitBudget: 900,         // damage per second per pilot
  hitBurst: 1600,
  objective: 0.6,
  claimMs: 8000,
  maxStage: 49,
  maxCmds: 6,
  maxEnemies: 200,
};

// hp in damage points (one missile = 40). r = hit radius in metres.
export const KINDS = {
  raider: { hp: 40, pts: 100, r: 13, name: 'Raider' },
  dart: { hp: 30, pts: 150, r: 12, name: 'Dart' },
  striker: { hp: 30, pts: 200, r: 12, name: 'Striker' },
  hunter: { hp: 80, pts: 300, r: 14, name: 'Hunter' },
  bomber: { hp: 400, pts: 1500, r: 30, name: 'Gunship', heavy: true },
  ace: { hp: 280, pts: 2500, r: 15, name: 'Ace', heavy: true },
  battery: { hp: 60, pts: 300, r: 16, name: 'Battery', ground: true },
  cruiser: { hp: 280, pts: 1500, r: 34, name: 'Cruiser', ground: true, heavy: true },
  turret: { hp: 1100, pts: 3000, r: 26, name: 'Turret', boss: true, heavy: true },
  core: { hp: 4000, pts: 20000, r: 32, name: 'Reactor', boss: true, heavy: true },
};
export const KIND_IDS = Object.keys(KINDS);

export const STAGES = [
  { id: 'coral', name: 'Coral Run', sub: 'Meridian Archipelago', ground: 'sea', lane: 1, mix: { raider: 6, dart: 2, striker: 2, hunter: 1, battery: 2 }, boss: 'bomber', gap: 2.5 },
  { id: 'canyon', name: 'Ember Canyon', sub: 'Red Mesa Badlands', ground: 'land', lane: 0.7, mix: { raider: 4, dart: 3, striker: 2, hunter: 2, battery: 4 }, boss: 'ace', gap: 2.4 },
  { id: 'alpine', name: 'Frostfjord', sub: 'Skarv Pass', ground: 'sea', mix: { raider: 4, dart: 3, striker: 3, hunter: 2, battery: 2, cruiser: 1 }, boss: 'bomber', gap: 2.3 },
  { id: 'storm', name: 'Thunderhead', sub: 'Above the Tempest', ground: 'sky', mix: { raider: 4, dart: 4, striker: 3, hunter: 3, battery: 1 }, boss: 'ace', gap: 2.2 },
  { id: 'volcanic', name: 'Cinder Reach', sub: 'The Caldera', ground: 'sea', mix: { raider: 4, dart: 3, striker: 3, hunter: 3, battery: 2 }, boss: 'fortress', gap: 3.0 },
];

export const CRUISE = 290; // metres per second along the rail

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(a, b = 0, c = 0) {
  let h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13) ^ Math.imul(c + 1, 0x27d4eb2f), 0x165667b1);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  return h >>> 0;
}

export const stageOf = n => n % STAGES.length;
export const loopOf = n => Math.floor(n / STAGES.length);
export const isFinal = n => STAGES[stageOf(n)].boss === 'fortress';

// Boss layout: offsets from the fortress centre, in formation metres.
export const BOSS_SCALE = 1.35;
export const BOSS_PITCH = 0.14; // nose up, baring the underside to pursuers
const bs = ([x, y, z]) => { const c = Math.cos(BOSS_PITCH), s = Math.sin(BOSS_PITCH); return [x * BOSS_SCALE, (y * c + z * s) * BOSS_SCALE, (z * c - y * s) * BOSS_SCALE]; };
export const BOSS_PARTS = [[-78, -10, -10], [78, -10, -10], [-40, -18, -34], [40, -18, -34]].map(bs);
export const BOSS_CORE = bs([0, -8, -56]);

const cache = new Map();

// Deterministic spawn list for sortie stage n (n >= 5 is a harder loop).
// Times in seconds from stage start.
export function schedule(seed, n) {
  const key = seed + ':' + n;
  let list = cache.get(key);
  if (list) return list;
  const st = STAGES[stageOf(n)], loop = loopOf(n);
  const r = rng(hash(seed, n, 77));
  const range = (a, b) => a + (b - a) * r();
  list = [];
  const add = (kind, t, life, o = {}) => {
    if (list.length >= R.maxEnemies) return;
    const e = { id: list.length, kind, t, life, x: 0, y: 0, z: 300, side: 1, ph: r() * 6.283, amp: 1, wave: 0, calm: false, ...o };
    e.lane = st.lane || 1;
    e.hp = Math.round(KINDS[kind].hp * (1 + 0.25 * Math.min(loop, 4)));
    list.push(e);
    return e;
  };
  let wave = 0;
  const W = {
    raider(t, calm = false) {
      const cnt = 4 + Math.floor(r() * 3), cx = range(-70, 70), cy = range(5, 45), z = range(170, 260);
      const form = Math.floor(r() * 3), side = r() < 0.5 ? -1 : 1, ph = r() * 6.283;
      for (let i = 0; i < cnt; i++) {
        const k = i - (cnt - 1) / 2;
        const ox = k * 38, oy = form === 0 ? Math.abs(k) * 12 : form === 1 ? k * 9 : (i % 2) * 22 - 8;
        add('raider', t + i * 0.12, 8.5, { x: cx + ox, y: cy + oy, z: z + Math.abs(k) * 25, side, ph, form, wave, calm });
      }
    },
    dart(t) {
      const cnt = 3 + Math.floor(r() * 2), side = r() < 0.5 ? -1 : 1, cy = range(5, 40), z = range(190, 280);
      for (let i = 0; i < cnt; i++) add('dart', t + i * 0.55, 6.5, { x: 0, y: cy + (i % 2) * 18, z: z + i * 30, side, wave });
    },
    striker(t) {
      const cnt = 2 + Math.floor(r() * 2);
      for (let i = 0; i < cnt; i++) add('striker', t + i * 0.7, 4.2, { x: range(-20, 20), y: range(-8, 10), z: 1500, side: r() < 0.5 ? -1 : 1, wave });
    },
    hunter(t) {
      const cnt = r() < 0.5 ? 1 : 2, side = r() < 0.5 ? -1 : 1;
      for (let i = 0; i < cnt; i++) add('hunter', t + i * 0.6, 11, { x: (i ? -side : side) * range(30, 80), y: range(5, 35), z: range(220, 290), side: i ? -side : side, wave });
    },
    battery(t) {
      const cnt = 2 + Math.floor(r() * 2);
      for (let i = 0; i < cnt; i++) add('battery', t + i * 0.8, 6, { x: (i % 2 ? 1 : -1) * range(20, 90), y: 0, z: 1500, wave });
    },
    cruiser(t) { add('cruiser', t, 6.5, { x: (r() < 0.5 ? -1 : 1) * range(40, 80), z: 1650, wave }); },
    bomber(t, x = 0) { add('bomber', t, 16, { x, y: range(20, 40), z: 380, side: r() < 0.5 ? -1 : 1, wave }); },
    ace(t, x = 0) { add('ace', t, 16, { x, y: 20, z: 280, side: r() < 0.5 ? -1 : 1, wave }); },
  };
  const bag = Object.entries(st.mix).flatMap(([k, c]) => Array(c).fill(k));
  const pick = last => { let k; for (let i = 0; i < 4; i++) { k = bag[Math.floor(r() * bag.length)]; if (k !== last) break; } return k; };
  const start = R.introMs / 1000, end = (R.introMs + R.combatMs) / 1000;

  if (st.boss === 'fortress') {
    let t = start, last = '';
    while (t < R.bossAtMs / 1000 - 4) { wave++; last = pick(last); W[last](t); t += 2.6; }
    const bt = R.bossAtMs / 1000, life = R.bossLimitMs / 1000 - bt;
    wave++;
    BOSS_PARTS.forEach((p, i) => add('turret', bt, life, { x: p[0], y: p[1], z: p[2], part: i, wave }));
    add('core', bt, life, { x: BOSS_CORE[0], y: BOSS_CORE[1], z: BOSS_CORE[2], part: 4, wave });
    for (t = bt + 14; t < R.bossLimitMs / 1000 - 12; t += 11) {
      wave++;
      const k = ['raider', 'dart', 'striker', 'hunter'][Math.floor(r() * 4)];
      W[k](t);
    }
  } else {
    // Opening: the first stage teaches locks on a harmless formation.
    wave++;
    W.raider(start, n === 0);
    let t = start + (n === 0 ? 4 : 3), last = 'raider';
    const script = n === 0 ? ['dart', 'battery', 'striker', 'raider', 'hunter'] : [];
    let mid = false, fin = false;
    const gap = st.gap * (1 - 0.08 * Math.min(loop, 3));
    while (t < end - 9) {
      wave++;
      if (!mid && t > start + 24) {
        mid = true;
        if (st.boss === 'ace' || n === 0) W.bomber(t); else if (st.ground === 'sea') { W.cruiser(t); W.raider(t + 2); } else W.ace(t);
        t += 7;
        continue;
      }
      if (!fin && t > end - 22) {
        fin = true;
        if (st.boss === 'ace') { W.ace(t, -40); if (n >= 3) W.ace(t + 1, 50); }
        else { W.bomber(t, -50); W.bomber(t + 1.5, 60); }
        W.raider(t + 3);
        t += 9;
        continue;
      }
      const k = script.length ? script.shift() : pick(last);
      last = k;
      W[k](t);
      if (k === 'battery' || k === 'cruiser') { wave++; W[r() < 0.6 ? 'raider' : 'dart'](t + 1); }
      else if (k === 'striker' && n > 0) { wave++; W.battery(t + 0.5); }
      else if ((k === 'hunter' || k === 'dart') && t > 15) { wave++; W.raider(t + 1.2); }
      t += gap * range(0.8, 1.25) + (k === 'hunter' ? 1 : 0);
    }
  }
  list.total = list.filter(e => !KINDS[e.kind].boss).length;
  if (cache.size > 24) cache.delete(cache.keys().next().value);
  cache.set(key, list);
  return list;
}

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// Fortress centre at stage time t.
export function bossPos(t, out = [0, 0, 0]) {
  const a = t - R.bossAtMs / 1000;
  const enter = sm(0, 9, a);
  out[0] = Math.sin(a * 0.21) * 30 * enter;
  out[1] = mix(300, 95, enter) + Math.sin(a * 0.33) * 10;
  out[2] = mix(2200, 430, enter) + Math.sin(a * 0.17) * 30;
  return out;
}

// Formation-space position of an enemy at stage time t (seconds).
// For ground kinds y is an offset above the surface.
const tmp = [0, 0, 0];
export function enemyPos(e, t, out = [0, 0, 0]) {
  flightPath(e, t, out);
  if (!KINDS[e.kind].ground) out[0] *= e.lane;
  return out;
}
function flightPath(e, t, out) {
  const a = t - e.t, u = a / e.life;
  switch (e.kind) {
    case 'raider': {
      const enter = 1 - (1 - Math.min(1, Math.max(0, a) / 2.4)) ** 2.5, leave = sm(e.life - 2.2, e.life, a);
      out[0] = e.x * 0.8 + Math.sin(a * 0.9 + e.ph) * 60 + (1 - enter) * e.side * 160 + leave * leave * -e.side * 260;
      out[1] = e.y + Math.sin(a * 1.1 + e.ph) * 10 + (1 - enter) * 90 + leave * leave * 120;
      out[2] = e.z + (1 - enter) * 700 + Math.sin(a * 0.5 + e.ph) * 30 + leave * 200;
      break;
    }
    case 'dart': {
      out[0] = e.side * mix(230, -230, u) + Math.sin(a * 2.2) * 18;
      out[1] = e.y + Math.sin(a * 1.6 + e.ph) * 22;
      out[2] = e.z + 260 * (1 - u) * (1 - u) - 60 * Math.sin(u * 3.14);
      break;
    }
    case 'striker': {
      const k = Math.max(0, 1 - u * 1.25);
      out[0] = e.x + e.side * 90 * k * k;
      out[1] = e.y + 40 * k * k;
      out[2] = mix(e.z, -150, u);
      break;
    }
    case 'hunter': {
      const enter = 1 - (1 - Math.min(1, a / 3.2)) ** 3, leave = sm(e.life - 2, e.life, a);
      out[0] = mix(e.side * 75, e.x, enter * enter) + Math.sin(a * 0.9 + e.ph) * 40 * enter + leave * e.side * 200;
      out[1] = mix(30, e.y, enter) + Math.sin(a * 1.3 + e.ph) * 12 * enter + leave * 160;
      out[2] = mix(-120, e.z, enter) + leave * 500;
      break;
    }
    case 'bomber': {
      const enter = sm(0, 4, a), leave = sm(e.life - 3, e.life, a);
      out[0] = e.x + Math.sin(a * 0.35 + e.ph) * 50;
      out[1] = e.y + Math.sin(a * 0.5) * 8 + (1 - enter) * 120 + leave * 200;
      out[2] = e.z + (1 - enter) * 1100 + leave * leave * 900;
      break;
    }
    case 'ace': {
      const enter = 1 - (1 - Math.min(1, a / 2.5)) ** 3, leave = sm(e.life - 2, e.life, a);
      out[0] = mix(e.side * 80, e.x * 0.5 + Math.sin(a * 1.05 + e.ph) * 95 + Math.sin(a * 2.3) * 15, enter * enter);
      out[1] = e.y + Math.sin(a * 1.7 + e.ph * 2) * 32 + leave * 200 + (1 - enter) * 20;
      out[2] = mix(-100, e.z, enter) + Math.sin(a * 0.6 + e.ph) * 70 + leave * 600;
      break;
    }
    case 'battery': case 'cruiser':
      out[0] = e.x; out[1] = 0; out[2] = e.z - a * CRUISE;
      break;
    default: {
      bossPos(t, tmp);
      out[0] = tmp[0] + e.x; out[1] = tmp[1] + e.y; out[2] = tmp[2] + e.z;
    }
  }
  return out;
}

// Aces throw flares on a fixed rhythm; missiles arriving then are decoyed.
export const flaring = (e, t) => e.kind === 'ace' && t - e.t > 3 && ((t - e.t + e.ph) % 5) < 1.6;

// ------------------------------------------------------------------ ledger
// w.e: damaged enemies [id, hp, maxHp, hitMask, lastSlot, lastMs, killerSlot+1]
// w.p: pilots {s: seat, c: slot, on, k, a, x, v, r, b, bt, sv, lt}
//   k kills, a assists, x crossfires, v saves made, r times rescued,
//   b damage budget, bt budget time, sv last save, lt last link tick.
// Bots use negative seats and are flown by the lone human.

export const OP = { HIT: 0, SAVE: 1, LINK: 2, CLAIM: 3, BOTHIT: 4, BOTSAVE: 5, CARRY: 6 };

export function initial(seed = 1, n = 0) {
  return { seed: seed >>> 0, n, t0: 0, end: endOf(n), fresh: 1, down: 0, won: 0, link: 0, od: 0, e: [], p: [], boss: 0, cv: 1 };
}
const endOf = n => (isFinal(n) ? R.bossLimitMs : R.introMs + R.combatMs);
export const outroOf = n => (isFinal(n) ? R.victoryMs : R.outroMs);

const pilot = (s, c) => ({ s, c, on: 1, k: 0, a: 0, x: 0, v: 0, r: 0, b: R.hitBurst, bt: 0, sv: 0, lt: 0 });
const freeSlot = w => [0, 1, 2, 3].find(c => !w.p.some(p => p.c === c));

export function presence(w, seats, now) {
  if (!w.t0) w.t0 = now;
  const humans = w.p.filter(p => p.s > 0 && seats.some(s => s.seatId === p.s));
  for (const p of humans) p.on = seats.find(s => s.seatId === p.s).online ? 1 : 0;
  const bots = w.p.filter(p => p.s < 0);
  w.p = humans;
  for (const s of seats) if (!humans.some(p => p.s === s.seatId)) {
    if (w.p.length) w.fresh = 0;
    w.p.push(pilot(s.seatId, freeSlot(w)));
  }
  if (w.p.length > 1) w.fresh = 0;
  crew(w, bots);
}

// Fill up to three seats with bots while a single pilot flies.
function crew(w, bots) {
  const here = w.p.filter(p => p.on);
  if (here.length !== 1) return;
  for (let i = 1; i <= 2; i++) {
    let b = bots.find(p => p.s === -i);
    if (b && w.p.some(p => p.c === b.c)) b.c = freeSlot(w);
    if (!b) { const c = freeSlot(w); if (c === undefined) break; b = pilot(-i, c); }
    w.p.push(b);
  }
}

function nextStage(w, at) {
  w.n = w.n + 1 >= 50 ? 5 : w.n + 1;
  w.t0 = at; w.end = endOf(w.n); w.down = 0; w.won = 0; w.e = []; w.boss = 0; w.fresh = 0;
}

export function tick(w, now) {
  if (!w.t0) return false;
  let changed = false;
  if (w.fresh && now - w.t0 > R.claimMs) { w.fresh = 0; changed = true; }
  for (let i = 0; i < 60 && now - w.t0 >= w.end + outroOf(w.n); i++) { nextStage(w, w.t0 + w.end + outroOf(w.n)); changed = true; }
  if (now - w.t0 >= w.end + outroOf(w.n)) { nextStage(w, now); changed = true; }
  if (w.e.length) {
    const list = schedule(w.seed, w.n), t = (now - w.t0 - R.graceMs) / 1000;
    const keep = w.e.filter(r => { const e = list[r[0]]; return e && (KINDS[e.kind].boss || t < e.t + e.life); });
    if (keep.length !== w.e.length) { w.e = keep; changed = true; }
  }
  return changed;
}

export const find = (w, id) => w.e.find(r => r[0] === id);
export const overdrive = (w, now) => now < w.od;

export function maxHp(w, e) {
  const humans = Math.max(1, w.p.filter(p => p.s > 0 && p.on).length);
  const k = KINDS[e.kind];
  const per = k.boss ? 0.6 : k.heavy ? 0.45 : 0.15;
  return Math.round(e.hp * (1 + per * (humans - 1)));
}

// The core stays shielded until the turrets fall.
export function shielded(w, e, t) {
  if (!KINDS[e.kind].boss) return false;
  if (t < e.t + 6) return true;
  return e.kind === 'core' && w.boss < BOSS_PARTS.length;
}

function charge(w, amt, now) {
  if (now < w.od) return;
  w.link = Math.min(R.linkMax, w.link + amt);
  if (w.link >= R.linkMax) { w.link = 0; w.od = now + R.overdriveMs; }
}

function hit(w, p, id, dmg, now) {
  const list = schedule(w.seed, w.n), e = list[id];
  if (!e || dmg <= 0) return;
  const ms = now - w.t0;
  if (ms > w.end + R.graceMs) return;
  if (ms < e.t * 1000 - R.graceMs || ms > (e.t + e.life) * 1000 + R.graceMs) return;
  if (shielded(w, e, (ms + R.graceMs) / 1000)) return;
  // damage budget
  p.b = Math.min(R.hitBurst, p.b + Math.max(0, now - p.bt) * R.hitBudget / 1000);
  p.bt = now;
  dmg = Math.min(dmg, Math.floor(p.b));
  if (dmg <= 0) return;
  p.b -= dmg;
  let r = find(w, id);
  if (!r) { const m = maxHp(w, e); r = [id, m, m, 0, p.c, -1e9, 0]; w.e.push(r); }
  if (r[1] <= 0) return;
  const bit = 1 << p.c;
  if (r[4] !== p.c && ms - r[5] < R.crossfireMs) {
    dmg = Math.round(dmg * R.crossfireMul);
    if (!(r[3] & bit) || KINDS[e.kind].heavy && ms - r[5] > 400) { p.x++; charge(w, R.linkPerCross, now); }
  }
  r[1] = Math.max(0, r[1] - dmg);
  r[3] |= bit; r[4] = p.c; r[5] = ms;
  if (r[1] > 0) return;
  r[6] = p.c + 1;
  p.k++;
  for (const q of w.p) if (q !== p && r[3] & (1 << q.c)) q.a++;
  const k = KINDS[e.kind];
  charge(w, k.heavy ? R.linkPerKill * 5 : R.linkPerKill, now);
  if (e.kind === 'turret') w.boss++;
  else if (e.kind === 'core') { w.won = 1; w.end = Math.min(w.end, Math.max(0, Math.round(ms))); }
  else {
    w.down++;
    if (!k.boss && !isFinal(w.n) && w.down >= Math.ceil(list.total * R.objective)) w.won = 1;
  }
}

function save(w, p, q, now) {
  if (!p || !q || p === q || !q.on || now - p.sv < R.saveGapMs) return;
  p.sv = now; p.v++; q.r++;
  charge(w, R.linkPerSave, now);
}

// Apply one command from seat. `n` is the stage the client believed it was in.
export function act(w, seat, n, [op, a, b], now) {
  const p = w.p.find(q => q.s === seat);
  if (!p || op === OP.CARRY) return;
  if (op === OP.CLAIM) {
    if (w.fresh && w.p.filter(q => q.s > 0).length === 1 && !w.e.length && !w.down) {
      w.n = a; w.end = endOf(w.n);
      w.t0 = now - claimAt(w.n, b);
      w.fresh = 0;
      tick(w, now);
      return true;
    }
    return;
  }
  if (n !== w.n) return;
  w.fresh = 0;
  const bySlot = c => w.p.find(q => q.c === c);
  const bot = c => { const q = bySlot(c); return q && q.s < 0 ? q : null; };
  switch (op) {
    case OP.HIT: hit(w, p, a, b, now); break;
    case OP.SAVE: save(w, p, bySlot(b), now); break;
    case OP.LINK:
      if (now - p.lt >= 400 && w.p.length > 1) { p.lt = now; charge(w, R.linkPerTick, now); }
      break;
    case OP.BOTHIT: { const q = bot(b >> 9); if (q) hit(w, q, a, b & 511, now); break; }
    case OP.BOTSAVE: save(w, bot(a), bySlot(b), now); break;
  }
}

const claimAt = (n, tenths) => Math.min(tenths * 100, endOf(n) + outroOf(n) - 1000);

// ------------------------------------------------------------------ carry-over
// Pausing releases the seat and an empty sortie dissolves, so a lone pilot
// who reopens one brings the state of their stage along. CARRY commands count
// only directly after a successful CLAIM in the same batch. Nothing carried
// earns credit. [CARRY, tag, packed]: tags below 200 are the first enemy id of
// a 48-bit mask of destroyed enemies.
const CARRY = { HEAD: 200, CLOCK: 201, HURT: 202 };
const CARRY_MAX = 2 ** 48 - 1, MASK = 48;
const HEAD = [2 ** 32, 256, 16, 2];          // seed, down, turrets destroyed, fortress destroyed
const CLOCK = [R.linkMax, 128, 2048];        // link, overdrive left and victory time in tenths
const HURT = [256, 256, 256, 256, 256, 256]; // three pairs of enemy id and health left in 255ths
const pack = (vals, sizes) => { let v = 0, m = 1; sizes.forEach((s, i) => { v += Math.max(0, Math.min(s - 1, Math.round(vals[i] || 0))) * m; m *= s; }); return v; };
const unpack = (v, sizes) => sizes.map(s => { const x = v % s; v = Math.floor(v / s); return x; });
const inWindow = (e, ms) => ms >= e.t * 1000 - R.graceMs && ms <= (e.t + e.life) * 1000 + R.graceMs;
const fortOpen = (n, ms) => isFinal(n) && ms + R.graceMs >= R.bossAtMs + 6000;

// Commands that reopen ledger `w` as it stands at `now` in a fresh sortie.
export function claimFor(w, now, carry = true) {
  const tenths = Math.max(0, Math.min(1700, Math.round((now - w.t0) / 100) || 0));
  const out = [[OP.CLAIM, w.n, tenths]];
  if (!carry) return out;
  const ms = claimAt(w.n, tenths), list = schedule(w.seed, w.n);
  const won = isFinal(w.n) && w.won ? 1 : 0;
  let turrets = 0;
  const gone = [], hurt = [];
  for (const r of w.e) {
    const e = list[r[0]];
    if (!e) continue;
    if (r[1] <= 0) {
      if (e.kind === 'turret') turrets |= 1 << e.part;
      else if (!KINDS[e.kind].boss && inWindow(e, ms)) gone.push(e.id);
    } else if (r[1] < r[2] && inWindow(e, ms) && ms <= w.end) hurt.push(r);
  }
  out.push([OP.CARRY, CARRY.HEAD, pack([w.seed >>> 0, w.down, turrets, won], HEAD)]);
  const od = Math.max(0, Math.round((w.od - now) / 100));
  if (w.link || od || won) out.push([OP.CARRY, CARRY.CLOCK, pack([w.link, od, won ? Math.floor(w.end / 100) : 0], CLOCK)]);
  gone.sort((a, b) => a - b);
  for (let i = 0; i < gone.length && out.length < R.maxCmds;) {
    const base = gone[i];
    let mask = 0;
    for (; i < gone.length && gone[i] - base < MASK; i++) mask += 2 ** (gone[i] - base);
    out.push([OP.CARRY, base, mask]);
  }
  hurt.sort((a, b) => (b[2] - b[1]) - (a[2] - a[1]));
  for (let i = 0; i < hurt.length && out.length < R.maxCmds; i += 3) {
    out.push([OP.CARRY, CARRY.HURT, pack(hurt.slice(i, i + 3).flatMap(r => [r[0], Math.max(1, Math.round(r[1] / r[2] * 255))]), HURT)]);
  }
  return out;
}

function carryCmd(w, c, [, tag, v], now) {
  const ms = now - w.t0;
  const put = (e, frac) => {
    if (find(w, e.id)) return false;
    const m = maxHp(w, e);
    w.e.push([e.id, frac ? Math.max(1, Math.round(m * frac)) : 0, m, 0, 0, -1e9, 0]);
    return true;
  };
  if (tag === CARRY.HEAD) {
    if (c.head) return;
    const [seed, down, turrets, won] = unpack(v, HEAD);
    Object.assign(c, { head: true, down, won: !!won && fortOpen(w.n, ms), put });
    w.seed = seed;
    if (fortOpen(w.n, ms)) for (const e of schedule(w.seed, w.n)) {
      if (e.kind === 'turret' && (c.won || turrets & (1 << e.part))) { put(e, 0); w.boss++; }
      if (e.kind === 'core' && c.won) put(e, 0);
    }
    return;
  }
  if (!c.head) return;
  const list = schedule(w.seed, w.n);
  if (tag === CARRY.CLOCK) {
    if (c.clock) return;
    c.clock = true;
    const [link, od, at] = unpack(v, CLOCK);
    w.link = link;
    if (od) w.od = now + Math.min(od * 100, R.overdriveMs);
    c.at = at * 100;
  } else if (tag === CARRY.HURT) {
    const f = unpack(v, HURT);
    for (let i = 0; i < 6; i += 2) {
      const e = list[f[i]];
      if (f[i + 1] && e && inWindow(e, ms) && !shielded(w, e, (ms + R.graceMs) / 1000)) put(e, f[i + 1] / 255);
    }
  } else if (tag < R.maxEnemies) {
    for (let i = 0; i < MASK; i++) {
      const bit = v % 2; v = Math.floor(v / 2);
      const e = list[tag + i];
      if (bit && e && !KINDS[e.kind].boss && inWindow(e, ms) && put(e, 0)) c.gone++;
    }
  }
}

function settleCarry(w, c, now) {
  if (!c.head) return;
  const ms = now - w.t0, list = schedule(w.seed, w.n);
  const seen = list.filter(e => !KINDS[e.kind].boss && e.t * 1000 <= ms + R.graceMs).length;
  w.down = Math.max(c.gone, Math.min(c.down, seen));
  if (c.won) {
    w.won = 1;
    w.end = Math.max(R.bossAtMs, Math.min(c.at ?? ms, ms, R.bossLimitMs));
  } else if (!isFinal(w.n) && w.down >= Math.ceil(list.total * R.objective)) w.won = 1;
  tick(w, now);
}

// Apply a batch of commands in order.
export function apply(w, seat, n, cmds, now) {
  let c = null;
  for (const cmd of cmds) {
    if (cmd[0] === OP.CARRY) { if (c) carryCmd(w, c, cmd, now); continue; }
    if (c) { settleCarry(w, c, now); c = null; }
    if (act(w, seat, n, cmd, now)) c = { gone: 0 };
  }
  if (c) settleCarry(w, c, now);
}

export function validCmd(c) {
  if (!Array.isArray(c) || c.length !== 3) return false;
  const [op, a, b] = c;
  const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
  switch (op) {
    case OP.HIT: return int(a, 0, R.maxEnemies - 1) && int(b, 1, R.maxHit);
    case OP.SAVE: return a === 0 && int(b, 0, 3);
    case OP.LINK: return a === 0 && b === 0;
    case OP.CLAIM: return int(a, 0, 49) && int(b, 0, 1700);
    case OP.BOTHIT: return int(a, 0, R.maxEnemies - 1) && int(b, 1, 2047) && (b & 511) >= 1 && (b & 511) <= R.maxHit;
    case OP.BOTSAVE: return int(a, 0, 3) && int(b, 0, 3);
    case OP.CARRY: return int(a, 0, CARRY.HURT) && int(b, 0, CARRY_MAX);
  }
  return false;
}

// Pose: x,y in decimetres, z surge in metres, r roll in centiradians,
// f flags, g target id+1, s score, k stage, n command serial, q commands.
export const FLAG = { FIRE: 1, BOOST: 2, ROLL: 4, DOWN: 8, THREAT: 16, LINK: 32 };

const KEYS = ['x', 'y', 'z', 'r', 'f', 'g', 's', 'k', 'n', 'q'];
export function validState(s, prev) {
  const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  if (Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!Array.isArray(s.q) || s.q.length > R.maxCmds) return false;
  const last = prev ? prev.n : 0;
  return int(s.x, -2000, 2000) && int(s.y, -2000, 2000) && int(s.z, -100, 300) && int(s.r, -400, 400) &&
    int(s.f, 0, 63) && int(s.g, 0, R.maxEnemies) && int(s.s, 0, 99_999_999) && int(s.k, 0, 60) &&
    int(s.n, Math.max(last, s.q.length), last + s.q.length) && s.q.every(validCmd);
}

// n is the serial of the last command in q; only unseen commands apply.
export function reduce(w, s, prev, { seatId, now }) {
  tick(w, now);
  const last = prev ? prev.n : 0;
  apply(w, seatId, s.k, s.q.slice(Math.max(0, last - s.n + s.q.length)), now);
  return w;
}
