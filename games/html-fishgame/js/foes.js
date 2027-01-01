// Behaviour of fish that have decided to stand up.
import { T, F } from './tuning.js';
import { STYLES, SPECIES, ZONES } from './content.js';
import { clamp, wrap, turn, sat, lerp } from './util.js';
import * as I from './island.js';

export const FOE_STATES = ['fly', 'flop', 'twitch', 'rise', 'chase', 'wind', 'act', 'rec', 'stun', 'dead', 'settle', 'flee'];
export const isFoe = f => f.st === 'rise' || f.st === 'chase' || f.st === 'wind' || f.st === 'act' || f.st === 'rec' || f.st === 'stun';
export const isAwake = f => isFoe(f) || f.st === 'twitch';

// Standing dimensions. `size` is the metres-per-model-unit used to draw it;
// model proportions: [height, radius, head height] in model units.
const PROP = { crab: [0.85, 0.5, 0.72], ball: [1.0, 0.4, 0.78], angler: [1.0, 0.4, 0.78], eel: [0.92, 0.24, 0.8], long: [0.95, 0.24, 0.8], lobster: [1.02, 0.3, 0.88], isopod: [1.02, 0.34, 0.88], disc: [1.05, 0.32, 0.85] };
const GROW = { crab: 1.25, ball: 1.3, angler: 1.3, eel: 1.05, long: 1.1, disc: 1.35 };
export function dims(sp, scale = 1) {
  const b = sp.look.body, [h, r, hy] = PROP[b] || [1.0, 0.3, 0.82];
  const size = sp.len * scale * (GROW[b] || 1.3);
  return { size, r: r * size, h: h * size, headY: hy * size };
}

// Attacks. wind/act/rec in seconds. shape drives both hit tests and telegraphs.
export const MOVES = {
  punch: { shape: 'arc', wind: 0.5, act: 0.22, rec: 0.65, reach: 2.6, arc: 1.1, dmg: 1, lunge: 13, melee: 1 },
  rush: { shape: 'lane', wind: 0.65, act: 0.5, rec: 0.8, len: 9, width: 1.5, speed: 17, dmg: 1, melee: 1 },
  bite: { shape: 'arc', wind: 0.45, act: 0.16, rec: 0.75, reach: 1.9, arc: 1.0, dmg: 1, lunge: 14, melee: 1 },
  burst: { shape: 'ring', wind: 1.15, act: 0.2, rec: 0.5, rad: 4.2, dmg: 1.5, melee: 1, selfDestruct: 1 },
  spit: { shape: 'aim', wind: 0.65, act: 0.5, rec: 1.0, dmg: 0.8, n: 3, speed: 18 },
  fan: { shape: 'aim', wind: 0.75, act: 0.3, rec: 1.1, dmg: 0.8, n: 5, speed: 15, fan: 0.2 },
  charge: { shape: 'lane', wind: 0.8, act: 0.75, rec: 1.2, len: 16, width: 1.6, speed: 22, dmg: 1.3, melee: 1 },
  zap: { shape: 'ring', wind: 0.85, act: 0.25, rec: 1.0, rad: 4.5, dmg: 1.1, melee: 1 },
  swipe: { shape: 'arc', wind: 0.75, act: 0.22, rec: 1.4, reach: 3.2, arc: 1.5, dmg: 1.3, lunge: 10, melee: 1 },
  leap: { shape: 'target', wind: 0.7, act: 0.75, rec: 1.3, rad: 3.2, dmg: 1.3, melee: 1, wave: 1 },
  quake: { shape: 'ring', wind: 0.9, act: 0.3, rec: 1.2, rad: 4, dmg: 1.2, melee: 1, wave: 1 },
  rain: { shape: 'rain', wind: 0.8, act: 1.2, rec: 1.0, rad: 2.4, n: 5, dmg: 1 },
  summon: { shape: 'self', wind: 1.0, act: 0.4, rec: 0.8, dmg: 0 },
  nova: { shape: 'aim', wind: 0.9, act: 0.3, rec: 1.0, dmg: 0.8, n: 14, speed: 11, nova: 1 },
};

const KIT = {
  brawler: ['punch', 'punch', 'rush'], swarm: ['bite'], bomber: ['burst'], spitter: ['spit'], charger: ['charge'],
  zapper: ['zap', 'zap', 'spit'], bruiser: ['swipe', 'rush'], slammer: ['leap'], boss: ['charge', 'quake', 'rain', 'leap', 'fan'],
};
const CHAMP_KIT = {
  champ0: ['punch', 'charge', 'punch', 'quake'],
  champ1: ['fan', 'nova', 'spit', 'summon'],
  champ2: ['zap', 'rain', 'charge', 'zap'],
  champ3: ['charge', 'charge', 'quake', 'summon'],
  champ4: ['leap', 'rain', 'nova', 'fan'],
};

export function makeFoe(g, f) {
  const sp = SPECIES[f.sp], st = STYLES[sp.style];
  f.kit = CHAMP_KIT[sp.id] || KIT[sp.style];
  f.style = st; f.speed = st.speed * (sp.champ ? 0.95 : 1) * (sp.boss ? 1.2 : 1);
  f.cd = g.R.range(0.1, 0.5); f.mi = 0; f.seen = 0; f.shots = 0; f.strafe = g.R.sign(); f.strafeT = 0;
  f.guard = sp.style === 'bruiser';
  f.big = !!(sp.champ || sp.boss);
  return f;
}

function setSt(f, st) { f.st = st; f.t = 0; }

function pickTarget(g, f) {
  let best = null, bd = 1e9;
  for (const a of g.targets()) {
    if (a.down) continue;
    let d = Math.hypot(a.x - f.x, a.z - f.z);
    if (a.id === f.owner) d *= 0.6;
    if (a.id === f.tgt) d *= 0.8;
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

function tokensFree(g, f, melee) {
  if (!F.attackTokens || f.big) return true;
  let n = 0;
  for (const o of g.fish) if (o !== f && !o.remote && (o.st === 'wind' || o.st === 'act') && o.tgt === f.tgt && !!MOVES[o.move].melee === !!melee) n++;
  const hurt = f.tgt === g.me && g.p.hp < g.st.maxHp * 0.3;
  const lim = (melee ? T.maxMeleeTokens : T.maxRangedTokens) - (hurt ? 1 : 0) + (f.style === STYLES.swarm ? 1 : 0);
  return n < Math.max(1, lim);
}

function chooseMove(g, f, d) {
  const reachK = Math.max(1, f.r / 0.6);
  for (let k = 0; k < f.kit.length; k++) {
    const id = f.kit[(f.mi + k) % f.kit.length], m = MOVES[id];
    let ok = true;
    if (m.shape === 'arc') ok = d < m.reach * reachK + f.r + 2.2;
    else if (m.shape === 'ring') ok = d < m.rad * (f.big ? 1.6 : 1) * 0.8 + f.r || (m.wave && d < 12);
    else if (id === 'rush') ok = d > 4.5 && d < 11;
    else if (m.shape === 'lane') ok = d > 3.5 - (f.big ? 3 : 0) && d < 20;
    else if (m.shape === 'target') ok = d < 16 + f.r;
    else if (m.shape === 'aim') ok = d < 26;
    else if (id === 'summon') ok = g.fish.filter(o => o.parent === f.id && isFoe(o)).length < 2;
    if (ok) { f.mi = (f.mi + k + 1) % f.kit.length; return id; }
  }
  return null;
}

export function moveScale(f) { return f.boss ? 2.2 : f.big ? 1.5 : clamp(f.r / 0.45, 0.85, 1.4); }

function startMove(g, f, id, tg) {
  const m = MOVES[id], k = moveScale(f);
  f.move = id; setSt(f, 'wind');
  const rage = f.big && f.hp < f.maxHp * 0.5 ? 0.85 : 1;
  f.wind = Math.max(0.4, m.wind * rage * (f.boss ? 1.15 : 1));
  f.yaw = Math.atan2(tg.x - f.x, tg.z - f.z);
  f.mk = k; f.hitDone = false; f.fired = 0;
  f.tx = tg.x; f.tz = tg.z; f.sx = f.x; f.sz = f.z;
  if (m.shape === 'rain') {
    f.marks = [];
    const n = m.n + (f.boss ? 3 : 0);
    for (let i = 0; i < n; i++) {
      const a = g.R() * 6.283, d = i === 0 ? 0 : g.R.range(2.5, 7);
      f.marks.push({ x: tg.x + Math.sin(a) * d, z: tg.z + Math.cos(a) * d, r: m.rad * (f.boss ? 1.3 : 1), at: i * 0.12, done: false });
    }
  } else f.marks = null;
  g.ev('wind', { f, move: id, x: f.x, z: f.z });
}

// Keep a walking fish on dry land (or the pier) and out of scenery.
export function walk(f, dx, dz) {
  const ox = f.x, oz = f.z;
  const ok = (x, z) => {
    const gy = I.ground(x, z);
    if (gy < -0.35) return false;
    if (Math.abs(gy - f.gy) > 0.9 && !(f.air > 0)) return gy < f.gy ? true : false;
    return true;
  };
  if (ok(ox + dx, oz + dz)) { f.x += dx; f.z += dz; }
  else if (ok(ox + dx, oz)) f.x += dx;
  else if (ok(ox, oz + dz)) f.z += dz;
  else return true;
  const hit = I.collide(f, Math.min(f.r, 1.2) * 0.8);
  if (I.ground(f.x, f.z) < -0.6) { f.x = ox; f.z = oz; return true; }
  return hit;
}

export function stepFoe(g, f, dt) {
  f.t += dt; f.age += dt;
  f.flash = Math.max(0, f.flash - dt);
  // knockback
  if (Math.abs(f.kx) + Math.abs(f.kz) > 0.01) {
    walk(f, f.kx * dt, f.kz * dt);
    const k = Math.exp(-T.knockDecay * dt); f.kx *= k; f.kz *= k;
  }
  f.gy = I.ground(f.x, f.z);
  f.y = f.gy + (f.air || 0);
  f.moving = 0;

  if (f.st === 'rise') { if (f.t >= (f.big ? T.riseS * 1.6 : T.riseS)) { setSt(f, 'chase'); } face(f, g.targetById(f.owner) || g.p, dt, 6); return; }
  if (f.st === 'flee') {
    const a = I.angOf(f.x, f.z); f.yaw = turn(f.yaw, a, 8 * dt);
    f.x += Math.sin(a) * 7 * dt; f.z += Math.cos(a) * 7 * dt; f.moving = 1;
    f.y = Math.max(I.ground(f.x, f.z), -1);
    if (f.t > 4 || I.height(f.x, f.z) < -1.5) { f.gone = true; g.ev('escape', { f, x: f.x, z: f.z }); }
    return;
  }
  if (f.st === 'stun') { if (f.t > (f.stunT || 0.6)) setSt(f, 'chase'); return; }

  const tg = pickTarget(g, f);
  if (!tg) { f.idle = (f.idle || 0) + dt; if (f.st !== 'chase') { setSt(f, 'chase'); f.air = 0; } if (f.idle > 6 && !f.keep) setSt(f, 'flee'); return; }
  f.idle = 0;
  if (f.st === 'chase') f.tgt = tg.id;
  const tgt = g.targetById(f.tgt) || tg;
  const dx = tgt.x - f.x, dz = tgt.z - f.z, d = Math.hypot(dx, dz) || 0.001;
  const ux = dx / d, uz = dz / d;
  const visible = tgt.id !== g.me || g.canSee(f);
  f.seen = visible ? f.seen + dt : 0;

  if (f.st === 'chase') {
    f.cd -= dt; f.strafeT -= dt;
    if (f.strafeT <= 0) { f.strafeT = g.R.range(1.2, 2.6); f.strafe = -f.strafe; }
    face(f, tgt, dt, f.guard ? 2.2 : 7);
    const st = f.style;
    let want = st.melee ? Math.min(st.range, 2.2) * 0.7 + f.r : 9;
    if (f.kit[0] === 'charge' || f.kit[0] === 'leap') want = 7;
    if (f.kit[0] === 'zap' || f.kit[0] === 'burst') want = 1.5 + f.r;
    if (f.boss) want = 8;
    let mv = 0, sv = 0;
    if (d > want + 0.5) mv = 1; else if (!st.melee && d < want - 4) mv = -0.7;
    if (!st.melee || f.cd > 0.2 || f.kit[0] === 'zap') sv = f.strafe * (f.kit[0] === 'zap' ? 0.9 : 0.5);
    if (f.kit[0] === 'burst') sv = 0.15 * f.strafe;
    const sp = f.speed * (d > 18 ? 1.5 : 1) * (g.slowFoes || 1);
    let vx = ux * mv - uz * sv, vz = uz * mv + ux * sv;
    // separation
    for (const o of g.fish) {
      if (o === f || !isFoe(o)) continue;
      const ox = f.x - o.x, oz = f.z - o.z, od = Math.hypot(ox, oz), min = f.r + o.r + 0.3;
      if (od < min && od > 1e-4) { vx += (ox / od) * 1.2; vz += (oz / od) * 1.2; }
    }
    const vl = Math.hypot(vx, vz);
    if (vl > 0.05) {
      const s = (sp * Math.min(1, vl)) / vl;
      if (walk(f, vx * s * dt, vz * s * dt)) { f.stuck = (f.stuck || 0) + dt; if (f.stuck > 0.4) { f.strafe = -f.strafe; f.stuck = 0; walk(f, -uz * f.strafe * sp * dt * 2, ux * f.strafe * sp * dt * 2); } }
      f.moving = Math.min(1, vl);
    }
    if (f.age > 90 && !f.big) { setSt(f, 'flee'); return; }
    if (f.cd <= 0) {
      const id = chooseMove(g, f, d);
      if (id) {
        const m = MOVES[id];
        const hidden = F.offscreenHold && !f.big && tgt.id === g.me && f.seen < T.offscreenGraceS && !(m.shape === 'arc' && f.t > 2.5);
        if (!hidden && tokensFree(g, f, m.melee)) startMove(g, f, id, tgt);
        else f.cd = 0.25;
      }
    }
    return;
  }

  const m = MOVES[f.move], k = f.mk;
  if (f.st === 'wind') {
    const u = f.t / f.wind;
    // track early in the wind-up, then commit
    if (u < (m.shape === 'lane' ? 0.6 : 0.7) && m.shape !== 'rain') {
      face(f, tgt, dt, m.shape === 'lane' ? 5 : 8);
      if (m.shape === 'target' || m.shape === 'aim') { f.tx = tgt.x; f.tz = tgt.z; }
    }
    if (f.move === 'burst') walk(f, ux * 1.2 * dt, uz * 1.2 * dt);
    if (f.t >= f.wind) {
      setSt(f, 'act'); f.sx = f.x; f.sz = f.z;
      if (m.shape === 'target') { const q = landable(f.tx, f.tz, f); f.tx = q[0]; f.tz = q[1]; }
      g.ev('act', { f, move: f.move, x: f.x, z: f.z });
      if (m.shape === 'ring') {
        const rad = m.rad * k;
        g.blast(f, f.x, f.z, rad, f.dmg * m.dmg);
        if (m.wave) g.wave(f, f.x, f.z, f.dmg * 0.8);
        if (m.selfDestruct) { g.ev('pop', { f, x: f.x, z: f.z, r: rad }); f.hp = 0; f.st = 'dead'; f.t = 0; f.popped = true; g.foeGone(f); return; }
      }
      if (f.move === 'summon') g.summon(f, 2);
    }
    return;
  }
  if (f.st === 'act') {
    const dur = m.shape === 'lane' ? (m.len * (f.big ? 1.3 : 1)) / m.speed : m.act;
    if (m.shape === 'arc') {
      const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
      if (d > f.r + 0.9) walk(f, fx * m.lunge * dt, fz * m.lunge * dt);
      if (!f.hitDone && f.t >= m.act * 0.4) {
        f.hitDone = true;
        for (const a of g.targets()) {
          if (a.down) continue;
          const ax = a.x - f.x, az = a.z - f.z, ad = Math.hypot(ax, az);
          if (ad < m.reach * k + f.r + T.hurtRadiusM && (ad < f.r + 0.5 || Math.abs(wrap(Math.atan2(ax, az) - f.yaw)) < m.arc)) g.hurt(a, f.dmg * m.dmg, f);
        }
      }
    } else if (m.shape === 'lane') {
      const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), s = m.speed * dt;
      const hitWall = walk(f, fx * s, fz * s); f.moving = 1;
      if (!f.hitDone) for (const a of g.targets()) {
        if (!a.down && Math.hypot(a.x - f.x, a.z - f.z) < (m.width * k) / 2 + f.r * 0.6 + T.hurtRadiusM) { if (g.hurt(a, f.dmg * m.dmg, f)) f.hitDone = true; }
      }
      if (hitWall && f.t > 0.1) { g.ev('bonk', { f, x: f.x, z: f.z }); if (!f.big) { setSt(f, 'stun'); f.stunT = 1.3; return; } f.t = dur; }
    } else if (m.shape === 'target') {
      const u = sat(f.t / dur);
      f.x = lerp(f.sx, f.tx, u); f.z = lerp(f.sz, f.tz, u); f.air = Math.sin(u * Math.PI) * (3 + f.r * 1.5);
      f.gy = I.ground(f.x, f.z); f.y = f.gy + f.air;
      if (u >= 1) { f.air = 0; f.y = f.gy; g.blast(f, f.x, f.z, m.rad * k, f.dmg * m.dmg); g.wave(f, f.x, f.z, f.dmg * 0.7); g.ev('slam', { f, x: f.x, z: f.z, r: m.rad * k }); }
    } else if (m.shape === 'aim') {
      const n = m.n + (f.big && !m.nova ? 2 : 0);
      if (m.fan || m.nova) {
        if (!f.fired) {
          f.fired = n;
          for (let i = 0; i < n; i++) g.shoot(f, tgt, m.nova ? f.yaw + (i / n) * 6.2832 : f.yaw + (i - (n - 1) / 2) * m.fan, m.speed, f.dmg * m.dmg, !!m.nova || i !== (n - 1) / 2);
        }
      } else {
        while (f.fired < n && f.t >= (f.fired * dur) / n) { f.fired++; face(f, tgt, 1, 10); g.shoot(f, tgt, f.yaw, m.speed, f.dmg * m.dmg, false); }
      }
    } else if (m.shape === 'rain') {
      for (const q of f.marks) if (!q.done && f.t >= q.at + 0.3) { q.done = true; g.blast(f, q.x, q.z, q.r, f.dmg * m.dmg); g.ev('splashHit', { f, x: q.x, z: q.z, r: q.r }); }
    }
    if (f.t >= dur) { setSt(f, 'rec'); f.air = 0; f.marks = null; }
    return;
  }
  if (f.st === 'rec') {
    const rage = f.big && f.hp < f.maxHp * 0.5 ? 0.7 : 1;
    if (f.t >= m.rec * rage) { setSt(f, 'chase'); f.cd = f.big ? g.R.range(0.4, 1.0) : g.R.range(0.3, 1.0); }
  }
}

function landable(x, z, f) {
  for (let i = 0; i <= 10; i++) {
    const px = lerp(x, f.x, i / 10), pz = lerp(z, f.z, i / 10);
    if (I.ground(px, pz) > -0.2 && !I.blocked(px, pz, 0.5)) return [px, pz];
  }
  return [f.x, f.z];
}
function face(f, t, dt, rate) { if (t) f.yaw = turn(f.yaw, Math.atan2(t.x - f.x, t.z - f.z), rate * dt); }

// Is a hit coming from direction (fromX, fromZ) soaked by frontal armour?
export function guarded(f, fromX, fromZ) {
  if (!f.guard || f.st === 'rec' || f.st === 'stun' || f.st === 'rise') return false;
  return Math.abs(wrap(Math.atan2(fromX - f.x, fromZ - f.z) - f.yaw)) < 1.0;
}
export const foeHp = (sp, zone = sp.zone) => ZONES[zone].hp * sp.hpK;
