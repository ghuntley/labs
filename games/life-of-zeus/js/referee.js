// Pantheon referee. The hub runs this for live rooms; the browser runs the same
// code offline with allied bots. Plain JSON, bounded lists, times in ms.
// Foes move on fixed paths so every client can place them without streaming.

export const R = {
  seats: 6, W: 1600, hearthX: 800, maxScore: 200_000, maxRows: 10, maxOps: 6, maxFoes: 18, maxDrops: 8, maxLog: 12,
  waves: 3, waveMs: 24_000, restMs: 4_000, titanMs: 70_000, podiumMs: 12_000, countMs: 3_000,
  hearth: 100, concordMs: 1_600, concordK: 0.5, wrathBase: 110, wrathPer: 70,
  dmgPerSec: 420, dmgBurst: 500, reviveR: 260, downMs: 9_000, dropLifeMs: 12_000,
};
// speed u/s, hp, hearth damage, glory, stop distance from hearth (0 = marches in)
export const KINDS = [
  { id: 'shade', hp: 90, sp: 120, hit: 6, pts: 100, air: 0 },
  { id: 'harpy', hp: 70, sp: 150, hit: 5, pts: 120, air: 300 },
  { id: 'hoplite', hp: 160, sp: 90, hit: 9, pts: 160, air: 0 },
  { id: 'brute', hp: 600, sp: 55, hit: 20, pts: 450, air: 0 },
  { id: 'serpent', hp: 130, sp: 130, hit: 0, pts: 160, air: 0, post: 480 },
  { id: 'ember', hp: 45, sp: 190, hit: 8, pts: 90, air: 160 },
];
export const TITANS = ['cronus', 'typhon', 'kampe'];
export const OP = { hit: 1, titan: 2, claim: 3, revive: 4 };
export const EV = { kill: 1, concord: 2, wrath: 3, slam: 4, breach: 5, revive: 6, wave: 7, titan: 8, volley: 9, sweep: 10, claim: 11 };
export const DROP = { nectar: 0, charge: 1, glory: 2 };

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const KEYS = ['r', 'x', 'y', 'f', 'g', 'h', 'o'];
export const FLAG = { left: 1, air: 2, dash: 4, down: 8, act: 16, raise: 32 };

export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.r, 0, 1e9) || !int(s.x, 0, R.W) || !int(s.y, 0, 1000) || !int(s.f, 0, 63) || !int(s.g, 0, 5) || !int(s.h, 0, 20)) return false;
  if (!Array.isArray(s.o) || s.o.length > R.maxOps) return false;
  let last = 0;
  for (const op of s.o) {
    if (!Array.isArray(op) || op.length !== 4 || !int(op[0], last + 1, 1e9) || !int(op[1], 1, 4) || !int(op[2], 0, 1e9) || !int(op[3], 0, 1000)) return false;
    last = op[0];
  }
  return !prev || s.r >= prev.r;
}
// Cosmetic bolt for other screens: [counter, x, y, angle in centiradians, heavy].
export function validEvent(e, prev) {
  return e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 5 && ['n', 'x', 'y', 'a', 'k'].every(k => Object.hasOwn(e, k)) &&
    int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.x, -200, R.W + 200) && int(e.y, -200, 1400) && int(e.a, -400, 400) && int(e.k, 0, 3);
}

function rand(w) {
  w.q = (w.q + 0x6d2b79f5) >>> 0; let t = w.q;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (w, a, b) => Math.round(a + (b - a) * rand(w));
const here = w => w.rows.filter(r => w.live.includes(r.id));
const count = w => Math.max(1, w.live.length);
function log(w, kind, a, b, c, now) { w.log.push([++w.seq, kind, a, b, c, now]); if (w.log.length > R.maxLog) w.log.shift(); }

// foe: [id, kind, born, side(-1|1), hp, maxHp, lastBy, lastAt, lane, volleys, concordAt]
export function foePos(f, now) {
  const K = KINDS[f[1]], t = Math.max(0, (now - f[2]) / 1000), side = f[3];
  const start = R.W / 2 + 60, stopAt = K.post || 0;
  const d = Math.max(stopAt, start - K.sp * t);
  const x = R.hearthX + side * d;
  let y = 0;
  if (K.air) y = Math.max(40, K.air * Math.min(1, 0.25 + d / 500) + Math.sin(t * 2.4 + f[8]) * 40 + (f[8] % 5) * 18);
  return [x, y, d <= stopAt];
}
export const titanPos = (w, now) => [R.hearthX + Math.sin((now - w.tAt) / 4000) * 260, [230, 150, 200][w.titan]];

export function initial(seed) {
  return { q: seed >>> 0, round: 0, start: 0, end: 0, next: 0, done: false, won: false, wave: 0, waveAt: 0, spawnAt: 0, hearth: R.hearth,
    foes: [], drops: [], log: [], rows: [], live: [], nid: 1, seq: 0, wrath: 0, goal: 60, titan: 0, thp: 0, tmax: 0, tAt: 0, atkAt: 0, atk: 0, tBy: 0, tByAt: 0, tcAt: 0, wAcc: 0 };
}
const fresh = r => ({ ...r, s: 0, k: 0, c: 0, dn: 0, rvAt: 0 });
function setGoal(w) { w.goal = R.wrathBase + R.wrathPer * count(w); }
function open(w, now, delay) {
  w.round++; w.start = now + delay; w.end = w.start + R.waves * (R.waveMs + R.restMs) + R.titanMs; w.next = 0;
  Object.assign(w, { done: false, won: false, wave: 0, waveAt: w.start, spawnAt: w.start + 1500, hearth: R.hearth, foes: [], drops: [], log: [], wrath: 0, thp: 0, tmax: 0, tAt: 0, atkAt: 0, atk: 0, tBy: 0, tByAt: 0, tcAt: 0, wAcc: 0 });
  w.titan = (w.titan + w.round) % TITANS.length;
  w.rows = w.rows.filter(r => w.live.includes(r.id)).map(fresh);
  setGoal(w);
}

// The hub's copy waits at the threshold until two gods are present.
export function hubInitial(seed) { return { ...initial(seed), hold: true, on: false, eng: [] }; }

export function presence(w, seats, now) {
  const before = w.live.length;
  w.live = seats.filter(s => s.online).map(s => s.seatId).slice(0, R.seats);
  const held = id => seats.some(s => s.seatId === id);
  if (w.hold && w.on && !w.eng.some(held)) w.on = false;
  if (w.hold) w.eng = w.on ? [...new Set([...w.eng.filter(held), ...w.live])].slice(-12) : [];
  if (!w.round) open(w, now, 0);
  else if (!w.rows.some(r => held(r.id)) && now > w.start + 3000) { w.rows = []; open(w, now, 0); }
  else if ((w.done || w.wave > R.waves) && !w.rows.some(r => w.live.includes(r.id))) open(w, now, R.countMs);
  if (w.hold && !w.on && w.live.length >= 2) { w.on = true; w.eng = [...w.live]; open(w, now, 1500); }
  // A Titan already standing grows or shrinks with the pantheon.
  if (w.thp > 0 && before && w.live.length && before !== w.live.length) {
    const max = titanHp(w); w.thp = Math.max(1, Math.round((w.thp / w.tmax) * max)); w.tmax = max;
  }
  setGoal(w);
}
const scale = w => 0.6 + 0.4 * count(w);
const titanHp = w => Math.round(1500 + 2700 * count(w));

function row(w, id) {
  let r = w.rows.find(r => r.id === id);
  if (!r) {
    if (w.rows.length >= R.maxRows) { const i = w.rows.findIndex(r => !w.live.includes(r.id)); if (i < 0) return null; w.rows.splice(i, 1); }
    r = { id, s: 0, k: 0, c: 0, g: 0, x: 800, ack: 0, bud: R.dmgBurst, bAt: 0, dn: 0, rv: 0, rvAt: 0 };
    w.rows.push(r);
  }
  return r;
}
const give = (r, n) => { r.s = Math.min(R.maxScore, r.s + Math.round(n)); };
function drop(w, kind, x, now) {
  if (w.drops.length >= R.maxDrops) w.drops.shift();
  w.drops.push([w.nid++, kind, Math.round(Math.min(R.W - 80, Math.max(80, x))), now]);
}
function spawn(w, kind, now, side) {
  if (w.foes.length >= R.maxFoes) return;
  const hp = Math.round(KINDS[kind].hp * (0.7 + 0.3 * count(w)) * (1 + Math.min(3, Math.max(0, w.wave - 1)) * 0.12));
  w.foes.push([w.nid++, kind, now, side ?? (rand(w) < 0.5 ? -1 : 1), hp, hp, 0, 0, between(w, 0, 99), 0, 0]);
}
const MENU = [[0, 0, 1, 0, 5, 2], [2, 0, 3, 1, 4, 5, 0], [2, 3, 1, 4, 5, 0, 2, 1], [0, 1, 5, 2]];

function addWrath(w, n, now) {
  w.wrath += n;
  if (w.wrath < w.goal) return;
  w.wrath = 0; log(w, EV.wrath, 0, 0, 0, now);
  for (const f of w.foes) { const [x] = foePos(f, now); for (const r of here(w)) give(r, KINDS[f[1]].pts / 2); log(w, EV.kill, f[0], f[1], 0, now); if (rand(w) < 0.15) drop(w, DROP.nectar, x, now); }
  w.foes = []; w.hearth = Math.min(R.hearth, w.hearth + 10);
  if (w.thp > 0) hurtTitan(w, Math.round(w.tmax * 0.08), null, now);
}
function finish(w, won, now) {
  w.done = true; w.won = won; w.end = now; w.next = now + R.podiumMs; w.foes = []; w.drops = [];
  if (won) for (const r of here(w)) give(r, 2000 + w.hearth * 20);
  w.rows.sort((a, b) => b.s - a.s || a.id - b.id);
}
function hurtTitan(w, dmg, r, now) {
  if (w.thp <= 0) return;
  dmg = Math.min(w.thp, dmg); w.thp -= dmg;
  if (r) give(r, dmg * 0.6);
  if (w.thp <= 0) { if (r) give(r, 1000); finish(w, true, now); }
}

export function tick(w, now) {
  if (!w.round || (w.hold && !w.on)) return false;
  if (w.done) { if (now >= w.next) { open(w, now, R.countMs); return true; } return false; }
  if (now < w.start) return false;
  let ch = false;
  // waves
  const idx = Math.floor((now - w.start) / (R.waveMs + R.restMs));
  if (idx + 1 > w.wave && w.wave <= R.waves) {
    w.wave = Math.min(R.waves + 1, idx + 1); w.waveAt = now; ch = true;
    if (w.wave > R.waves) { w.tmax = w.thp = titanHp(w); w.tAt = now; w.atkAt = now + 3500; w.end = now + R.titanMs; log(w, EV.titan, w.titan, 0, 0, now); }
    else { log(w, EV.wave, w.wave, 0, 0, now); if (w.wave > 1) drop(w, DROP.nectar, between(w, 300, 1300), now); drop(w, DROP.glory, between(w, 200, 1400), now); }
  }
  const inWave = w.wave > R.waves || now - w.start - (w.wave - 1) * (R.waveMs + R.restMs) < R.waveMs;
  if (inWave && now >= w.spawnAt) {
    const menu = MENU[Math.min(MENU.length, w.wave) - 1];
    const base = w.wave > R.waves ? 3400 : 1750 - w.wave * 280;
    w.spawnAt = now + Math.round((base / scale(w) ** 0.75) * (0.6 + rand(w) * 0.8));
    let k = menu[Math.floor(rand(w) * menu.length)];
    if (k === 3 && w.foes.some(f => f[1] === 3)) k = 0;
    if (k === 4 && w.foes.filter(f => f[1] === 4).length >= 2) k = 1;
    spawn(w, k, now); ch = true;
  }
  // marching and posted casters
  for (const f of [...w.foes]) {
    const K = KINDS[f[1]], [x, , arrived] = foePos(f, now);
    if (!arrived) continue;
    if (K.post) {
      const since = now - f[2] - ((R.W / 2 + 60 - K.post) / K.sp) * 1000, n = Math.floor(since / 3200);
      if (n > f[9]) {
        f[9] = n; ch = true;
        const t = pickTarget(w); if (t) log(w, EV.volley, f[0], t.x, Math.round(x), now);
        if (n >= 6) { w.foes.splice(w.foes.indexOf(f), 1); }
      }
      continue;
    }
    w.foes.splice(w.foes.indexOf(f), 1); w.hearth = Math.max(0, w.hearth - K.hit); ch = true;
    log(w, EV.breach, f[0], f[1], K.hit, now);
    if (w.hearth <= 0) { finish(w, false, now); return true; }
  }
  // Stray fire from the besiegers keeps every god moving.
  if (w.wave <= R.waves && inWave && w.wave >= 1 && now >= w.atkAt) {
    w.atkAt = now + Math.round((w.wave === 1 ? 4200 : 3000) / Math.sqrt(count(w)));
    const t = now - w.waveAt > 5000 && pickTarget(w);
    if (t) { log(w, EV.slam, t.x, 0, 1, now); ch = true; }
  }
  // the Titan
  if (w.thp > 0 && now >= w.atkAt) {
    ch = true; w.atk++;
    const hot = w.thp < w.tmax / 2, targets = here(w).filter(r => !r.dn);
    w.atkAt = now + (hot ? 2300 : 3000);
    if (w.atk % 4 === 0) log(w, EV.sweep, rand(w) < 0.5 ? 0 : 1, w.atk % 8 === 0 ? 1 : 0, 0, now);
    else {
      const n = Math.min(4, 1 + Math.ceil(targets.length / 2) + (hot ? 1 : 0));
      for (let i = 0; i < n; i++) { const t = targets[(w.atk + i) % Math.max(1, targets.length)]; log(w, EV.slam, i < targets.length && t ? t.x : between(w, 150, 1450), i * 250, 0, now); }
    }
  }
  if (w.wave > R.waves && now >= w.end) { finish(w, false, now); return true; }
  const nd = w.drops.length; w.drops = w.drops.filter(d => now - d[3] < R.dropLifeMs); if (nd !== w.drops.length) ch = true;
  for (const r of w.rows) if (r.dn && now - r.dn > R.downMs) { r.dn = 0; r.rv++; r.rvAt = now; log(w, EV.revive, r.id, 0, 0, now); ch = true; }
  return ch;
}
function pickTarget(w) { const t = here(w).filter(r => !r.dn); return t.length ? t[Math.floor(rand(w) * t.length)] : null; }

function spend(r, n, now) {
  r.bud = Math.min(R.dmgBurst, r.bud + (Math.max(0, now - r.bAt) / 1000) * R.dmgPerSec); r.bAt = now;
  const v = Math.max(0, Math.min(n, Math.floor(r.bud))); r.bud -= v; return v;
}
function act(w, r, op, a, b, now) {
  if (op === OP.hit) {
    const i = w.foes.findIndex(f => f[0] === a); if (i < 0) return;
    const f = w.foes[i]; let dmg = spend(r, b, now); if (!dmg) return;
    const other = f[6] && f[6] !== r.id && now - f[7] < R.concordMs ? w.rows.find(q => q.id === f[6]) : null;
    let wrath = 0;
    if (other) {
      dmg = Math.round(dmg * (1 + R.concordK)); wrath += 1;
      if (now - f[10] > 1500) { f[10] = now; r.c++; other.c++; give(r, 50); give(other, 50); wrath += 3; log(w, EV.concord, f[0], other.id, r.id, now); }
    }
    f[6] = r.id; f[7] = now;
    const dealt = Math.min(f[4], dmg); f[4] -= dealt; give(r, dealt * 0.3);
    if (f[4] <= 0) {
      const K = KINDS[f[1]], [x] = foePos(f, now);
      w.foes.splice(i, 1); r.k++; give(r, K.pts); if (other) give(other, K.pts / 2);
      log(w, EV.kill, f[0], f[1], r.id, now);
      const q = rand(w); if (q < 0.1 || f[1] === 3) drop(w, DROP.nectar, x, now); else if (q < 0.24) drop(w, DROP.charge, x, now); else if (q < 0.32) drop(w, DROP.glory, x, now);
      wrath += f[1] === 3 ? 10 : 4;
    }
    if (wrath) addWrath(w, wrath, now);
  } else if (op === OP.titan) {
    if (w.thp <= 0) return;
    let dmg = spend(r, b, now); if (!dmg) return;
    let wrath = dmg / 60;
    if (w.tBy && w.tBy !== r.id && now - w.tByAt < R.concordMs) {
      dmg = Math.round(dmg * 1.25);
      const other = w.rows.find(q => q.id === w.tBy);
      if (other && now - w.tcAt > 4000) { w.tcAt = now; r.c++; other.c++; give(r, 50); give(other, 50); wrath += 3; log(w, EV.concord, 0, other.id, r.id, now); }
    }
    w.tBy = r.id; w.tByAt = now;
    if (rand(w) < 0.03) drop(w, rand(w) < 0.5 ? DROP.nectar : DROP.charge, between(w, 200, 1400), now);
    hurtTitan(w, dmg, r, now);
    if (!w.done) { w.wAcc += wrath; const n = Math.floor(w.wAcc); w.wAcc = Math.round((w.wAcc - n) * 100) / 100; if (n) addWrath(w, n, now); }
  } else if (op === OP.claim) {
    const i = w.drops.findIndex(d => d[0] === a); if (i < 0 || r.dn) return;
    const d = w.drops[i]; if (Math.abs(d[2] - r.x) > 300) return;
    w.drops.splice(i, 1); if (d[1] === DROP.glory) give(r, 300);
    log(w, EV.claim, d[0], d[1], r.id, now);
  } else if (op === OP.revive) {
    const v = w.rows.find(q => q.id === a);
    if (!v || v === r || !v.dn || r.dn || Math.abs(v.x - r.x) > R.reviveR) return;
    v.dn = 0; v.rv++; v.rvAt = now; give(r, 400); log(w, EV.revive, v.id, r.id, 0, now); addWrath(w, 5, now);
  }
}

export function reduce(w, s, prev, { seatId, now }) {
  tick(w, now);
  if (!w.live.includes(seatId)) return w;
  const r = row(w, seatId); if (!r) return w;
  r.x = s.x; r.g = s.g;
  const live = s.r === w.round && !w.done && now >= w.start && (!w.hold || w.on);
  if (live) {
    const down = !!(s.f & FLAG.down);
    // `rv` counts revivals; a client still reporting the old fall is ignored until it catches up.
    if (down && !r.dn && !(r.rvAt && now - r.rvAt < 2500)) r.dn = now;
    if (!down && r.dn) r.dn = 0;
  }
  for (const [seq, op, a, b] of s.o) {
    if (seq <= r.ack) continue;
    r.ack = seq;
    if (live && !w.done) act(w, r, op, a, b, now);
  }
  return w;
}
