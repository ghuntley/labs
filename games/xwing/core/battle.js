// The shared battle: enemy flight, objectives, health and credit.
// The same code runs in the browser for solo play and on the realtime hub
// once two or more pilots share a squadron. No I/O.
import { T } from './tuning.js';
import { SECTORS, HULLS, subsOf, rocksOf, groundAt, hullSpan, toWorld } from './world.js';

export const R = {
  seats: 4, maxEnemies: 16, maxId: 4095, subBase: 4000, maxHit: 600, maxCmds: 6,
  hitBudget: 700, hitBurst: 1400, introS: 4, gapS: 5, outroS: 14, limitS: 600, maxStage: 29,
};

export const KINDS = [
  { id: 'fighter', name: 'TIE Fighter', hp: 60, pts: 100, r: 7, speed: 125, turn: 1.05, dmg: 1 },
  { id: 'interceptor', name: 'TIE Interceptor', hp: 50, pts: 150, r: 7, speed: 160, turn: 1.4, dmg: 1 },
  { id: 'bomber', name: 'TIE Bomber', hp: 160, pts: 400, r: 9, speed: 95, turn: 0.6, dmg: 0.6, heavy: true },
  { id: 'ace', name: 'TIE Ace', hp: 550, pts: 2000, r: 9, speed: 155, turn: 1.45, dmg: 1.4, heavy: true },
];
export const KIND = Object.fromEntries(KINDS.map((k, i) => [k.id, i]));
export const SUBS = {
  turret: { name: 'Turbolaser', hp: 220, pts: 300 },
  dome: { name: 'Shield Generator', hp: 1100, pts: 2500 },
  bridge: { name: 'Command Bridge', hp: 600, pts: 1500 },
};
export const subInfo = s => (s.heavy && s.kind === 'bridge') ? { name: 'Command Bridge', hp: 1800, pts: 8000 } : (s.heavy && s.kind === 'turret') ? { name: 'Heavy Turbolaser', hp: 220, pts: 400 } : SUBS[s.kind];

export const ST = { INTRO: 0, FIGHT: 1, GAP: 2, WON: 3, LOST: 4 };
export const AI = { ENTER: 0, ATTACK: 1, EXTEND: 2, EVADE: 3, BOMB: 4, CIRCLE: 5 };
export const OP = { HIT: 0, DOWN: 1 };

export const sectorOf = n => n % SECTORS.length;
export const tierOf = n => Math.min(3, Math.floor(n / SECTORS.length));

// ---------------------------------------------------------------- state
export function createBattle(seed = 1, n = 0) {
  const b = { seed: seed >>> 0, rs: (seed >>> 0) || 1, n, time: 0, pilots: [], nextId: 1, link: 0, oc: 0, kills: [], serial: 0 };
  startStage(b, n);
  return b;
}
function rand(b) { // mulberry step kept in the state
  b.rs = (b.rs + 0x6d2b79f5) >>> 0;
  let t = b.rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const range = (b, a, c) => a + (c - a) * rand(b);

export function addPilot(b, seat) {
  let p = b.pilots.find(q => q.seat === seat);
  if (p) { p.on = true; return p; }
  let slot = 0; while (b.pilots.some(q => q.slot === slot)) slot++;
  const S = SECTORS[sectorOf(b.n)];
  p = { seat, slot, on: true, alive: false, x: S.spawn[0], y: S.spawn[1], z: S.spawn[2], vx: 0, vy: 0, vz: 0, score: 0, kills: 0, assists: 0, saves: 0, downs: 0, budget: R.hitBurst, bt: b.time, hurt: false, seen: false };
  b.pilots.push(p); return p;
}
export function removePilot(b, seat) {
  b.pilots = b.pilots.filter(p => p.seat !== seat);
  for (const e of b.en) if (e.tgt === seat) { e.tgt = 0; e.mode = AI.CIRCLE; e.mt = 0; }
}
const crew = b => Math.max(1, b.pilots.filter(p => p.on).length);
const hpScale = (b, heavy) => (1 + (heavy ? 0.6 : 0.2) * (crew(b) - 1)) * (1 + 0.2 * tierOf(b.n));

export function startStage(b, n, phase = 0, prog = 0) {
  b.n = n; b.si = sectorOf(n); b.stageT = 0; b.en = []; b.dead = 0; b.ally = 100; b.kills = []; b.serial++;
  b.subs = subsOf(b.si).map(s => { const m = Math.round(subInfo(s).hp * hpScale(b, true)); return { hp: m, max: m, by: 0, last: -1, lt: -9 }; });
  b.lives = T.livesPerBattle + 2 * (crew(b) - 1);
  for (const p of b.pilots) { p.score = 0; p.kills = 0; p.assists = 0; p.saves = 0; p.downs = 0; }
  const S = SECTORS[b.si];
  phase = Math.max(0, Math.min(S.phases.length - 1, phase));
  // subsystems of earlier phases are already gone
  subsOf(b.si).forEach((s, i) => { if (s.phase >= 0 && s.phase < phase) b.subs[i].hp = 0; });
  sinkWrecks(b);
  enterPhase(b, phase);
  b.prog = Math.min(prog, Math.max(0, b.goal - 1));
  if (S.phases[phase].kind === 'strike') b.prog = 0;
  b.st = ST.INTRO; b.stT = R.introS;
}

function enterPhase(b, i) {
  const ph = SECTORS[b.si].phases[i];
  b.ph = i; b.prog = 0; b.spawnT = 1; b.wave = 0; b.spawned = 0; b.bombT = 0;
  const extra = crew(b) - 1;
  if (ph.kind === 'strike') b.goal = subsOf(b.si).filter(s => s.phase === i).length;
  else if (ph.kind === 'hunt') b.goal = ph.n + Math.min(extra, 2);
  else b.goal = ph.n + Math.ceil(ph.n * 0.4 * extra);
  b.st = ST.FIGHT; b.stT = 0;
  // rescale untouched subsystems for the current crew
  subsOf(b.si).forEach((s, k) => { const u = b.subs[k]; if (u.hp === u.max) u.hp = u.max = Math.round(subInfo(s).hp * hpScale(b, true)); });
}

function sinkWrecks(b) {
  const S = SECTORS[b.si], subs = subsOf(b.si);
  S.caps.forEach((c, ci) => {
    if (c.side !== 1 || b.dead & (1 << ci)) return;
    const req = subs.filter(s => s.cap === ci && s.phase >= 0);
    if (req.length && req.every(s => b.subs[s.i].hp <= 0)) {
      b.dead |= 1 << ci;
      for (const s of subs) if (s.cap === ci) b.subs[s.i].hp = 0;
    }
  });
}

export const subOpen = (b, i) => { const s = subsOf(b.si)[i]; return !!s && b.subs[i].hp > 0 && (s.phase < 0 || s.phase === b.ph) && b.st === ST.FIGHT; };

// ---------------------------------------------------------------- spawning
function anchor(b) {
  const live = b.pilots.filter(p => p.on && p.alive);
  if (live.length) return live[Math.floor(rand(b) * live.length)];
  const S = SECTORS[b.si]; return { x: S.spawn[0], y: S.spawn[1], z: S.spawn[2], vx: 0, vy: 0, vz: -1 };
}

function spawnPoint(b, near, dist) {
  const S = SECTORS[b.si];
  // prefer launching from a surviving enemy capital ship
  const homes = S.caps.filter((c, i) => c.side === 1 && !(b.dead & (1 << i)));
  let x, y, z;
  if (homes.length && rand(b) < 0.6) {
    const c = homes[Math.floor(rand(b) * homes.length)];
    [x, y, z] = toWorld(c, [range(b, -60, 60), c.kind === 'destroyer' ? -160 : -70, range(b, -100, 100)]);
    if (Math.hypot(x - near.x, z - near.z) < 500) x += 700;
  } else {
    // ahead of the pilot, off to one side
    const h = Math.atan2(near.vx, near.vz) + range(b, -1.1, 1.1);
    x = near.x + Math.sin(h) * dist; z = near.z + Math.cos(h) * dist; y = near.y + range(b, -150, 200);
  }
  return clampIn(S, x, y, z);
}
function clampIn(S, x, y, z) {
  const dx = x - S.center[0], dz = z - S.center[2], d = Math.hypot(dx, dz), m = S.radius * 0.85;
  if (d > m) { x = S.center[0] + dx / d * m; z = S.center[2] + dz / d * m; }
  const lo = S.air ? groundAt(x, z) + 220 : S.floor + 300;
  return [x, Math.max(lo, Math.min(S.ceil - 250, y)), z];
}

export function spawn(b, kind, x, y, z, tx, ty, tz) {
  if (b.en.length >= R.maxEnemies) return null;
  const K = KINDS[kind], hp = Math.round(K.hp * hpScale(b, K.heavy));
  let dx = tx - x, dy = ty - y, dz = tz - z; const l = Math.hypot(dx, dy, dz) || 1;
  const e = { id: b.nextId, k: kind, x, y, z, dx: dx / l, dy: dy / l, dz: dz / l, sp: K.speed, hp, max: hp, mode: AI.ENTER, mt: range(b, 2, 4), tgt: 0,
    wx: tx, wy: ty, wz: tz, by: 0, last: -1, lt: -9, ph: rand(b) * 6.28, bank: 0, fire: 0, age: 0, obj: 0 };
  b.nextId = b.nextId >= R.subBase - 1 ? 1 : b.nextId + 1;
  b.en.push(e); return e;
}

function pickKind(b, mix) {
  let tot = 0; for (const k in mix) tot += mix[k];
  let r = rand(b) * tot;
  for (const k in mix) { r -= mix[k]; if (r <= 0) return KIND[k]; }
  return 0;
}

function director(b, dt) {
  const S = SECTORS[b.si], ph = S.phases[b.ph];
  b.spawnT -= dt;
  if (b.spawnT > 0) return;
  b.spawnT = 2.5;
  const extra = crew(b) - 1, a = anchor(b);
  const fighters = b.en.filter(e => !e.obj).length;
  let cap = ph.cap + extra * 2 + tierOf(b.n);
  if (ph.kind === 'clear') cap = Math.min(cap, b.goal - b.prog + 1);
  const objs = b.en.filter(e => e.obj).length;
  if (ph.kind === 'defend' && objs < 3 + extra && b.prog + objs < b.goal && (objs === 0 || b.time >= (b.bombT || 0))) {
    b.bombT = b.time + T.bomberWaveGapS;
    const ally = S.caps.find(c => c.side === 0);
    const [x, y, z] = clampIn(S, ally.x + range(b, -1800, 600), ally.y + 150, ally.z - 2600);
    const n = Math.min(2, b.goal - b.prog - objs);
    for (let i = 0; i < n; i++) { const e = spawn(b, KIND.bomber, x + i * 60, y + i * 15, z + i * 50, ally.x, ally.y, ally.z); if (e) { e.obj = 1; e.mode = AI.BOMB; } }
  }
  if (ph.kind === 'hunt' && b.spawned < b.goal && objs < 2 + (extra ? 1 : 0)) {
    const [x, y, z] = spawnPoint(b, a, 1600);
    const e = spawn(b, KIND.ace, x, y, z, a.x, a.y, a.z); if (e) { e.obj = 1; b.spawned++; }
  }
  if (ph.ace && b.spawned < ph.ace) {
    const [x, y, z] = spawnPoint(b, a, 1500);
    if (spawn(b, KIND.ace, x, y, z, a.x, a.y, a.z)) b.spawned++;
  }
  if (fighters < cap - 1 || (fighters === 0 && cap > 0)) {
    const n = Math.min(3, cap - fighters), kind = pickKind(b, ph.mix);
    let [x, y, z] = spawnPoint(b, a, 1000);
    const first = b.wave++ === 0 && b.ph === 0;
    if (first) { // opening flight crosses in front of the squadron
      const h = S.spawn[3]; [x, y, z] = clampIn(S, a.x - Math.sin(h) * 1100 + 250, a.y + 40, a.z - Math.cos(h) * 1100);
    }
    for (let i = 0; i < n; i++) {
      const e = spawn(b, kind, x + (i - 1) * 45, y + (i % 2) * 20, z + i * 40, a.x, a.y, a.z);
      if (e && first) { e.mode = AI.EXTEND; e.mt = 7; e.wx = a.x - 500; e.wy = a.y + 60; e.wz = a.z - 300; }
    }
  }
}

// ---------------------------------------------------------------- AI flight
const span = { t: 0, b: 0 };
function steer(b, e, tx, ty, tz, dt, turnMul = 1) {
  const S = SECTORS[b.si], K = KINDS[e.k];
  let wx = tx - e.x, wy = ty - e.y, wz = tz - e.z; let l = Math.hypot(wx, wy, wz) || 1;
  wx /= l; wy /= l; wz /= l;
  // avoidance
  const look = e.sp * 1.6, ax = e.x + e.dx * look, ay = e.y + e.dy * look, az = e.z + e.dz * look;
  let ox = 0, oy = 0, oz = 0;
  if (S.air) {
    const g = Math.max(groundAt(ax, az), groundAt(e.x + e.dx * look * 2, e.z + e.dz * look * 2), groundAt(e.x, e.z)) + 120;
    if (ay < g) oy += 1 + (g - ay) / 60;
    if (e.y < g - 40) oy += 2;
  } else if (ay < S.floor + 200) oy += 1.5;
  if (ay > S.ceil - 150) oy -= 1.5;
  for (let i = 0; i < S.caps.length; i++) {
    if (b.dead & (1 << i)) continue;
    const c = S.caps[i], rr = HULLS[c.kind].r + 300;
    if (Math.abs(c.x - e.x) > rr || Math.abs(c.z - e.z) > rr) continue;
    for (const f of [0.3, 1, 1.8]) {
      const px = e.x + e.dx * look * f, py = e.y + e.dy * look * f, pz = e.z + e.dz * look * f;
      if (hullSpan(c, px, pz, span) && py < span.t + 70 && py > span.b - 70) { oy += (e.y > (span.t + span.b) / 2 ? 1 : -1) * 2.5; break; }
    }
  }
  for (const o of rocksOf(b.si)) {
    const rx = o.x - e.x, ry = o.y - e.y, rz = o.z - e.z, R2 = o.r + 80;
    const along = rx * e.dx + ry * e.dy + rz * e.dz;
    if (along < -o.r || along > look * 2 + o.r) continue;
    const cx = rx - e.dx * along, cy = ry - e.dy * along, cz = rz - e.dz * along, d = Math.hypot(cx, cy, cz);
    if (d < R2) { const k = 3 / (d || 1); ox -= cx * k; oy -= cy * k + (d < 1 ? -3 : 0); oz -= cz * k; }
  }
  const cx = e.x - S.center[0], cz = e.z - S.center[2], cd = Math.hypot(cx, cz);
  if (cd > S.radius * 0.9) { ox -= cx / cd * 2; oz -= cz / cd * 2; }
  const avoid = ox || oy || oz;
  wx += ox; wy += oy; wz += oz; l = Math.hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l;

  const dot = Math.max(-1, Math.min(1, wx * e.dx + wy * e.dy + wz * e.dz));
  const ang = Math.acos(dot), maxA = K.turn * turnMul * (avoid ? 1.8 : 1) * dt;
  // turn axis
  let px = wx - e.dx * dot, py = wy - e.dy * dot, pz = wz - e.dz * dot; l = Math.hypot(px, py, pz);
  if (l < 1e-4) { if (dot > 0) { e.bank *= 0.95; return; } px = -e.dz; py = 0.2; pz = e.dx; l = Math.hypot(px, py, pz) || 1; }
  px /= l; py /= l; pz /= l;
  const a = Math.min(ang, maxA), c = Math.cos(a), s = Math.sin(a);
  // bank from the sideways component of the turn
  const side = (px * -e.dz + pz * e.dx);
  const want = Math.max(-1.2, Math.min(1.2, -side * Math.min(1, ang * 3) * 1.2));
  e.bank += (want - e.bank) * Math.min(1, dt * 3);
  e.dx = e.dx * c + px * s; e.dy = e.dy * c + py * s; e.dz = e.dz * c + pz * s;
  l = Math.hypot(e.dx, e.dy, e.dz); e.dx /= l; e.dy /= l; e.dz /= l;
}

function chooseTarget(b, e) {
  let best = null, bs = 1e9;
  for (const p of b.pilots) {
    if (!p.on || !p.alive) continue;
    let n = 0; for (const o of b.en) if (o !== e && o.tgt === p.seat && o.mode === AI.ATTACK) n++;
    const lim = (p.hurt ? T.attackTokensHurt : T.attackTokens) + (tierOf(b.n) > 0 ? 1 : 0);
    if (n >= lim && e.k !== KIND.ace) continue;
    const s = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z) + n * 800;
    if (s < bs) { bs = s; best = p; }
  }
  return best;
}

function wander(b, e, near, r0, r1) {
  const S = SECTORS[b.si], a = rand(b) * 6.283, r = range(b, r0, r1);
  [e.wx, e.wy, e.wz] = clampIn(S, near.x + Math.cos(a) * r, near.y + range(b, -200, 250), near.z + Math.sin(a) * r);
}

function flyEnemy(b, e, dt) {
  const S = SECTORS[b.si], K = KINDS[e.k];
  e.age += dt; e.mt -= dt; e.fire = 0;
  let p = e.tgt ? b.pilots.find(q => q.seat === e.tgt && q.on && q.alive) : null;
  let speed = K.speed, turn = 1, tx = e.wx, ty = e.wy, tz = e.wz;
  switch (e.mode) {
    case AI.ENTER: case AI.EXTEND: case AI.CIRCLE:
      if (e.mode === AI.EXTEND) speed *= 1.15;
      if (e.mt <= 0 || Math.hypot(tx - e.x, ty - e.y, tz - e.z) < 150) {
        p = b.st === ST.FIGHT ? chooseTarget(b, e) : null;
        if (p) { e.tgt = p.seat; e.mode = AI.ATTACK; e.mt = range(b, 7, 11); }
        else { e.tgt = 0; e.mode = AI.CIRCLE; e.mt = range(b, 3, 5); wander(b, e, anchor(b), 200, 550); }
        tx = e.wx; ty = e.wy; tz = e.wz;
      }
      break;
    case AI.ATTACK: {
      if (!p || b.st !== ST.FIGHT) { e.tgt = 0; e.mode = AI.CIRCLE; e.mt = 0; break; }
      const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, d = Math.hypot(dx, dy, dz) || 1;
      const lead = Math.min(1.5, d / T.enemyBoltSpeedMps);
      tx = p.x + p.vx * lead; ty = p.y + p.vy * lead; tz = p.z + p.vz * lead;
      const facing = (dx * e.dx + dy * e.dy + dz * e.dz) / d;
      const ps = Math.hypot(p.vx, p.vy, p.vz);
      if (d > 900) speed *= 1.3; else if (d < 400) speed = Math.max(K.speed * 0.7, Math.min(K.speed * 1.2, ps * (d < 220 ? 0.9 : 1.05)));
      if (d < T.enemyRangeM && facing > Math.cos(T.enemyFireConeDeg * Math.PI / 180 * 1.5)) e.fire = 1;
      if (d < 110 || e.mt <= 0) {
        e.mode = AI.EXTEND; e.mt = range(b, 2.5, 4); e.tgt = 0;
        const s = rand(b) < 0.5 ? -1 : 1;
        [e.wx, e.wy, e.wz] = clampIn(S, e.x + e.dx * 600 - e.dz * 450 * s, e.y + range(b, -150, 200), e.z + e.dz * 600 + e.dx * 450 * s);
      }
      break;
    }
    case AI.EVADE: {
      speed *= 1.25; turn = 1.25;
      const w = Math.sin(e.age * 2.2 + e.ph);
      tx = e.x + e.dx * 300 - e.dz * 260 * w; ty = e.y + e.dy * 200 + Math.cos(e.age * 1.7 + e.ph) * 160; tz = e.z + e.dz * 300 + e.dx * 260 * w;
      if (e.mt <= 0) { e.mode = AI.EXTEND; e.mt = 2.5; wander(b, e, e, 700, 1000); }
      break;
    }
    case AI.BOMB: {
      const c = S.caps.find(q => q.side === 0);
      const a = e.age * 0.15 + e.ph;
      tx = c.x + Math.cos(a) * 520; ty = c.y + 260; tz = c.z + Math.sin(a) * 520;
      const d = Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z);
      if (d > 1200) speed *= 1.9;
      if (d < 800 && b.st === ST.FIGHT) {
        e.fire = 2;
        b.ally = Math.max(0, b.ally - dt * T.bomberDamagePerS * (1 + 0.15 * tierOf(b.n)) / (1 + 0.3 * (crew(b) - 1)));
        // the cruiser's guns wear bombers down, so a straggler is easier to finish
        e.hp = Math.max(1, e.hp - dt * T.cruiserFlakPerS * e.max / K.hp);
      }
      break;
    }
  }
  // gentle weave so straight flight isn't robotic
  if (e.mode !== AI.ATTACK || !e.fire) { ty += Math.sin(e.age * 0.9 + e.ph) * 25; }
  e.sp += (speed - e.sp) * Math.min(1, dt * 1.5);
  steer(b, e, tx, ty, tz, dt, turn);
  e.x += e.dx * e.sp * dt; e.y += e.dy * e.sp * dt; e.z += e.dz * e.sp * dt;
  if (S.air) { const g = groundAt(e.x, e.z) + 30; if (e.y < g) e.y = g; }
}

// ---------------------------------------------------------------- damage
function charge(b, n) {
  if (b.oc > 0) return;
  b.link = Math.min(T.linkMax, b.link + n);
  if (b.link >= T.linkMax) { b.link = 0; b.oc = T.overchargeS; }
}

function credit(b, rec, p, pts) {
  p.kills++; p.score += pts;
  for (const q of b.pilots) if (q !== p && rec.by & (1 << q.slot)) { q.assists++; q.score += Math.round(pts * T.assistShare); }
}
function applyHit(b, rec, p, dmg) {
  if (rec.last >= 0 && rec.last !== p.slot && b.time - rec.lt < T.crossfireWindowS) {
    dmg *= T.crossfireMul;
    if (!(rec.by & (1 << p.slot))) charge(b, T.linkPerCrossfire);
  }
  rec.hp = Math.max(0, rec.hp - Math.round(dmg)); rec.by |= 1 << p.slot; rec.last = p.slot; rec.lt = b.time;
  return rec.hp <= 0;
}
function logKill(b, id, p, saved) {
  b.kills.push([id, p.slot, saved]); if (b.kills.length > 12) b.kills.shift();
}

export function damage(b, p, id, dmg) {
  if (b.st !== ST.FIGHT || dmg <= 0) return false;
  p.budget = Math.min(R.hitBurst, p.budget + (b.time - p.bt) * R.hitBudget); p.bt = b.time;
  dmg = Math.min(dmg, Math.floor(p.budget)); if (dmg <= 0) return false;
  p.budget -= dmg;
  if (b.oc > 0) dmg *= T.overchargeMul;
  const ph = SECTORS[b.si].phases[b.ph];
  if (id >= R.subBase) {
    const i = id - R.subBase; if (!subOpen(b, i)) return false;
    const s = subsOf(b.si)[i], u = b.subs[i];
    p.score += Math.round(Math.min(dmg, u.hp) * 0.5);
    if (applyHit(b, u, p, dmg)) {
      credit(b, u, p, subInfo(s).pts); logKill(b, id, p, -1); charge(b, T.linkPerKill * 2);
      if (s.phase === b.ph) b.prog++;
      sinkWrecks(b);
    }
    return true;
  }
  const i = b.en.findIndex(e => e.id === id); if (i < 0) return false;
  const e = b.en[i], K = KINDS[e.k];
  if (applyHit(b, e, p, dmg)) {
    b.en.splice(i, 1);
    credit(b, e, p, K.pts); charge(b, K.heavy ? T.linkPerKill * 3 : T.linkPerKill);
    let saved = -1;
    const victim = e.tgt && e.tgt !== p.seat ? b.pilots.find(q => q.seat === e.tgt) : null;
    if (victim && Math.hypot(victim.x - e.x, victim.y - e.y, victim.z - e.z) < 900) { saved = victim.slot; p.saves++; p.score += T.saveBonus; charge(b, T.linkPerSave); }
    logKill(b, id, p, saved);
    if ((ph.kind === 'clear' && !e.obj) || e.obj) b.prog++;
  } else if (e.mode !== AI.BOMB && e.mode !== AI.EVADE && e.k !== KIND.bomber) {
    // shake off a pursuer
    const behind = ((p.x - e.x) * e.dx + (p.y - e.y) * e.dy + (p.z - e.z) * e.dz) < 0;
    if (behind && (e.k !== KIND.fighter || rand(b) < 0.25)) { e.mode = AI.EVADE; e.mt = range(b, 1.5, 3); e.tgt = 0; }
  }
  return true;
}

export function command(b, seat, cmd) {
  const p = b.pilots.find(q => q.seat === seat); if (!p) return;
  const [op, a, c] = cmd;
  if (op === OP.HIT) damage(b, p, a, c);
  else if (op === OP.DOWN && b.st === ST.FIGHT) { p.downs++; b.lives = Math.max(0, b.lives - 1); }
}

// ---------------------------------------------------------------- step
export function step(b, dt) {
  b.time += dt; b.stageT += dt;
  if (b.oc > 0) b.oc = Math.max(0, b.oc - dt);
  const S = SECTORS[b.si];
  b.stT -= dt;
  switch (b.st) {
    case ST.INTRO:
      if (b.stT <= 0) { b.st = ST.FIGHT; b.spawnT = 0; }
      else if (b.stT < 2.5 && !b.en.length && b.ph === 0) { b.spawnT = 0; director(b, 0); }
      break;
    case ST.FIGHT:
      director(b, dt);
      if (b.prog >= b.goal) {
        if (b.ph + 1 < S.phases.length) { b.st = ST.GAP; b.stT = R.gapS; }
        else { b.st = ST.WON; b.stT = R.outroS; for (const p of b.pilots) p.score += 2000 + b.lives * 300; }
        for (const e of b.en) { e.tgt = 0; e.obj = 0; if (e.mode !== AI.EXTEND) { e.mode = AI.EXTEND; e.mt = 4; wander(b, e, e, 800, 1200); } }
      } else if (b.lives <= 0 || b.ally <= 0 || b.stageT > R.limitS) { b.st = ST.LOST; b.stT = R.outroS; }
      break;
    case ST.GAP:
      if (b.stT <= 0) { enterPhase(b, b.ph + 1); b.lives = Math.max(b.lives, Math.min(9, b.lives + 1)); }
      break;
    default:
      if (b.stT <= 0) startStage(b, b.st === ST.WON ? (b.n + 1) % (R.maxStage + 1) : b.n);
      return;
  }
  for (const e of b.en) flyEnemy(b, e, dt);
}

// ---------------------------------------------------------------- wire format
const q = v => Math.round(v);
export function pack(b) {
  return {
    n: b.n, g: b.serial, st: b.st, tt: Math.round(b.stT * 10), ph: b.ph, pr: b.prog, go: b.goal, dd: b.dead, al: Math.ceil(b.ally), lv: b.lives,
    lk: Math.round(b.link), oc: Math.round(b.oc * 10), tm: Math.round(b.time * 100),
    e: b.en.map(e => [e.id, e.k, q(e.x), q(e.y), q(e.z), q(e.dx * 100), q(e.dy * 100), q(e.dz * 100), q(e.sp), Math.ceil(e.hp / e.max * 100), e.tgt, e.fire, q(e.bank * 50), e.obj]),
    s: b.subs.map(u => Math.ceil(u.hp / u.max * 100)),
    p: b.pilots.map(p => [p.seat, p.slot, p.on ? 1 : 0, p.score, p.kills, p.assists, p.saves]),
    k: b.kills,
  };
}

// Rebuild a runnable battle from a snapshot (used when the hub hands back control).
export function unpack(w, seed = 7) {
  const b = createBattle(seed, w.n);
  for (const [seat, slot, on, score, kills, assists, saves] of w.p) Object.assign(addPilot(b, seat), { slot, on: !!on, score, kills, assists, saves });
  const keep = b.pilots.map(p => ({ ...p }));
  startStage(b, w.n, w.ph, 0);
  b.pilots.forEach((p, i) => Object.assign(p, keep[i]));
  Object.assign(b, { serial: w.g, st: w.st, stT: w.tt / 10, prog: w.pr, goal: w.go, dead: w.dd, ally: w.al, lives: w.lv, link: w.lk, oc: w.oc / 10, time: w.tm / 100, kills: w.k.map(k => k.slice()) });
  w.s.forEach((v, i) => { if (b.subs[i]) b.subs[i].hp = Math.round(b.subs[i].max * v / 100); });
  for (const a of w.e) {
    const e = spawn(b, a[1], a[2], a[3], a[4], a[2] + a[5], a[3] + a[6], a[4] + a[7]); if (!e) break;
    Object.assign(e, { id: a[0], sp: a[8], hp: Math.max(1, Math.round(e.max * a[9] / 100)), tgt: a[10], fire: a[11], bank: a[12] / 50, obj: a[13] });
    e.mode = e.k === KIND.bomber && e.obj ? AI.BOMB : e.tgt ? AI.ATTACK : AI.CIRCLE; e.mt = e.tgt ? 6 : 0;
    b.nextId = Math.max(b.nextId, (a[0] % (R.subBase - 2)) + 1);
  }
  if (SECTORS[b.si].phases[b.ph].kind === 'hunt' || SECTORS[b.si].phases[b.ph].ace) b.spawned = b.prog + b.en.filter(e => e.k === KIND.ace).length;
  for (const p of b.pilots) p.bt = b.time;
  return b;
}
