// Ability execution, projectiles, ground zones, traps, orbits and minions.
import { T } from './tuning.js';
import { clamp, wrap, turn, dist, angleTo, TAU } from './util.js';
import { moveBy, los, walkable, solidAt, flowDir, clearPath } from './level.js';
import { emit, hitFoe, damageFoe, foesIn, nearestFoe, addStatus, heal, addBarrier, stat, has, hurtPlayer, dropScrip, calcHit } from './sim.js';
import { PETS } from './content.js';
import { hurtAlly } from './ai.js';

const DEG = Math.PI / 180;
const later = (g, t, fn) => g.timers.push({ t, fn });

export function applyBuff(g, id, mods, dur, name) {
  const p = g.p;
  p.buffs = p.buffs.filter(b => b.id !== id);
  p.buffs.push({ id, mods, t: dur, dur, name });
}

export function hurtArea(g, x, z, r, mult, el, o = {}) {
  const list = foesIn(g, x, z, r);
  for (const e of list) hitFoe(g, e, mult, el, { fx: x, fz: z, ...o });
  hitBarrels(g, x, z, r);
  return list;
}
export function hitBarrels(g, x, z, r) {
  for (const b of g.barrels) if (b.hp > 0 && Math.hypot(b.x - x, b.z - z) < r + 0.4) blowBarrel(g, b);
}
export function blowBarrel(g, b) {
  if (b.hp <= 0) return;
  b.hp = 0;
  later(g, 0.12, () => {
    const el = g.lv.stratum === 'spa' ? 'frost' : g.lv.stratum === 'server' ? 'shock' : 'fire';
    emit(g, 'boom', { x: b.x, z: b.z, r: 3.6, el, big: true, barrel: b.i });
    for (const e of foesIn(g, b.x, b.z, 3.6)) {
      const { dmg } = calcHit(g, e, 3, el, { proc: true });
      damageFoe(g, e, Math.max(dmg, e.boss ? 0 : e.maxHp * (e.elite ? 0.15 : 0.6)), { el, fx: b.x, fz: b.z, knock: 1.5, heavy: true });
      addStatus(g, e, el === 'fire' ? 'burn' : el === 'frost' ? 'freeze' : 'stun', el === 'fire' ? 3 : 1.2, dmg * 0.5);
    }
    hitBarrels(g, b.x, b.z, 3);
  });
}

// ---------- aiming ----------
export function aimFor(g, sk) {
  const p = g.p, I = g.input, C = T.combat;
  const melee = sk.kind === 'arc';
  const reach = melee ? Math.max(C.magnetRangeM, sk.range) + 0.5 : Math.max(sk.range || 8, 6);
  const aim = I.aimOnce || I.aim;
  let dir = p.face, tgt = null, tx, tz;
  const stick = Math.hypot(I.mx, I.mz) > 0.2;
  if (aim) {
    dir = Math.atan2(aim.x - p.x, aim.z - p.z); tx = aim.x; tz = aim.z;
    tgt = aim.e && aim.e.hp > 0 ? aim.e : null;
    if (!tgt && melee && T.switches.magnet) tgt = pickTarget(g, dir, reach, 40 * DEG);
    if (!tgt && !melee) { const n = nearestFoe(g, aim.x, aim.z, 1.5); if (n) tgt = n; }
  } else {
    if (stick) dir = Math.atan2(I.mx, I.mz);
    if (T.switches.autoAim || !stick) {
      const R = melee ? (stick ? reach : reach + 2.5) : Math.max(reach, C.aimAssistM) ;
      tgt = (stick && pickTarget(g, dir, R, (melee ? C.magnetConeDeg : C.aimConeDeg) * DEG)) || pickTarget(g, dir, melee && stick ? sk.range : R, Math.PI);
    }
    if (tgt) dir = angleTo(p, tgt);
  }
  if (tgt && (!aim || aim.e || melee)) { tx = tgt.x; tz = tgt.z; dir = angleTo(p, tgt); }
  if (tx === undefined) { const d = melee ? sk.range : Math.min(sk.range || 7, 7); tx = p.x + Math.sin(dir) * d; tz = p.z + Math.cos(dir) * d; }
  const d = Math.hypot(tx - p.x, tz - p.z), max = sk.range || 8;
  if (d > max) { tx = p.x + (tx - p.x) / d * max; tz = p.z + (tz - p.z) / d * max; }
  return { dir, tgt, x: tx, z: tz };
}
function pickTarget(g, dir, reach, cone) {
  const p = g.p; let best = null, bs = 1e9;
  for (const e of g.foes) {
    if (e.hp <= 0 || e.under) continue;
    const d = dist(e, p) - e.r; if (d > reach) continue;
    const off = Math.abs(wrap(angleTo(p, e) - dir)); if (off > cone && d > 0.8) continue;
    if (!los(g.lv, p.x, p.z, e.x, e.z)) continue;
    const sc = d + off * 3 + (e.awake ? 0 : 2);
    if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
// Furthest open point along a line.
function reachPoint(g, x, z, dir, d) {
  let px = x, pz = z;
  for (let s = 0.4; s <= d + 0.01; s += 0.4) {
    const nx = x + Math.sin(dir) * s, nz = z + Math.cos(dir) * s;
    if (solidAt(g.lv, nx, nz)) break;
    if (walkable(g.lv, nx, nz, 0.4)) { px = nx; pz = nz; }
  }
  return { x: px, z: pz };
}

const opts = (g, sk, extra) => ({ st: sk.st, stc: sk.stc, std: sk.std, st2: sk.st2, knock: sk.knock, basic: !!sk.basic, healHit: sk.healHit, moxieHit: sk.moxieHit, barrierHit: sk.barrierHit, exec: sk.exec, mom: sk.mom, ...extra });

// ---------- casting ----------
export function castSkill(g, sk0, slot) {
  const p = g.p, s = p.s, C = T.combat;
  const sk = { ...sk0, slot };
  sk.radius = (sk.radius || 2) * (1 + (sk.kind === 'bolt' ? 0 : s.area));
  if (!sk.basic && has(g, 'momentum')) { sk.mom = p.momentum * 0.4; p.momentum = 0; }
  const aim = aimFor(g, sk);
  const selfCast = ['nova', 'whirl', 'buff', 'orbit'].includes(sk.kind) && sk.at !== 'target' || sk.at === 'self' || (sk.kind === 'summon' && !isStatic(sk.minion));
  if (!selfCast || aim.tgt) p.face = aim.dir;
  const spd = 1 + stat(g, 'atkSpd') + (p.rampageT > 0 ? 0.3 : 0);
  let heavy = !sk.basic;
  if (sk.basic) {
    p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0;
    p.comboT = C.comboResetSec + sk.rate;
    sk.combo = p.combo;
    if (p.combo === 2) { sk.dmg *= C.comboFinisherMult; heavy = true; sk.finisher = true; if (sk.kind === 'arc') { sk.knock = (sk.knock || 0.3) + 0.8; sk.range *= 1.15; } if (sk.id === 'x0') sk.forceCrit = true; }
  }
  const dur = sk.basic ? sk.rate / spd : 0.32 / Math.min(1.5, spd);
  const A = { kind: 'cast', t: 0, dur, hitAt: Math.min(C.startupSec, dur * 0.3), fired: false, basic: !!sk.basic, skill: sk, heavy, move: sk.basic && sk.kind !== 'arc' ? 0.55 : 0.1 };
  if (sk.kind === 'arc' && aim.tgt && T.switches.magnet) {
    const gap = dist(aim.tgt, p) - aim.tgt.r - sk.range * 0.55;
    if (gap > 0) A.slide = Math.min(C.magnetSlideM, gap);
  }
  emit(g, 'cast', { id: sk.id, kind: sk.kind, el: sk.el, x: p.x, z: p.z, dir: p.face, basic: !!sk.basic, combo: sk.combo || 0, dur, slot, tx: aim.x, tz: aim.z });
  A.fire = () => {
    execute(g, sk, aim, A);
    if (!sk.basic && has(g, 'echo') && !['dash', 'leap', 'whirl', 'buff'].includes(sk.kind) && g.R() < 0.25) {
      emit(g, 'proc', { text: 'Echo!' });
      later(g, 0.25, () => { if (!p.dead) execute(g, { ...sk, echo: true }, aim, { ...A, ghost: true }); });
    }
  };
  p.act = A;
  // Movement skills start on the same frame.
  if (sk.kind === 'dash' || sk.kind === 'leap') { A.fired = true; A.fire(); }
}

function gainMoxie(g, n = 1) { const p = g.p; p.moxie = Math.min(p.s.maxMoxie, p.moxie + T.combat.moxiePerBasic * n * (1 + p.s.moxieRegen * 0.5)); }

function sideEffects(g, sk) {
  const p = g.p;
  if (sk.buff && sk.kind !== 'buff') giveBuff(g, sk, sk.buff.dur || sk.dur || 6);
  if (sk.refund) p.dodgeN = p.s.dodges;
  if (sk.healNow) heal(g, p.s.maxHp * sk.healNow, false);
  if (sk.moxieNow) p.moxie = Math.min(p.s.maxMoxie, p.moxie + sk.moxieNow);
  if (sk.hatch) for (let i = 0; i < sk.hatch; i++) spawnMinion(g, { id: 'hatch', minion: 'pigeon', dmg: 0.3, dur: 10, cap: 4, el: 'phys' }, p.x, p.z);
}
function giveBuff(g, sk, dur) {
  const { barrier, heal: h, ...mods } = sk.buff, k = sk.buffScale || 1;
  delete mods.dur;
  for (const m in mods) mods[m] *= k;
  if (barrier) addBarrier(g, barrier * k, Math.max(dur, 6));
  if (h) heal(g, g.p.s.maxHp * h * k, false);
  if (Object.keys(mods).length) applyBuff(g, sk.id, mods, dur, sk.name);
  if (sk.share) { for (const a of g.allies) if (!a.remote && dist(a, g.p) < 10) { a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.3); a.buffT = dur; } g.net?.share?.(sk); }
}

function execute(g, sk, aim, A) {
  const p = g.p, s = p.s;
  sideEffects(g, sk);
  const o = opts(g, sk, { heavy: A.heavy, fx: p.x, fz: p.z });
  switch (sk.kind) {
    case 'arc': {
      const half = sk.arc * DEG / 2; let n = 0;
      for (const e of foesIn(g, p.x, p.z, sk.range + T.combat.enemyHitPadM)) {
        const d = dist(e, p);
        if (sk.arc < 360 && d > e.r + 0.4 && Math.abs(wrap(angleTo(p, e) - p.face)) > half + Math.atan2(e.r, d)) continue;
        hitFoe(g, e, sk.dmg, sk.el, { ...o, melee: true, crit: sk.forceCrit }); n++;
      }
      hitBarrels(g, p.x + Math.sin(p.face) * 1.5, p.z + Math.cos(p.face) * 1.5, sk.arc >= 360 ? 0 : 1.2);
      if (sk.arc >= 360) hitBarrels(g, p.x, p.z, sk.range);
      if (n && sk.basic) gainMoxie(g, 1 + Math.min(2, n - 1) * 0.3);
      emit(g, 'swing', { x: p.x, z: p.z, dir: p.face, r: sk.range, arc: sk.arc, el: sk.el, heavy: A.heavy, hit: n, id: sk.id });
      if (sk.wave) shoot(g, { ...sk, n: 1, speed: 18, range: 7 * sk.wave, pierce: 99, size: 1.3, dmg: sk.dmg * 0.35, st: null, wave: 0, fx: 'wave' }, p.face, { ...o, melee: true });
      break;
    }
    case 'bolt': {
      const n = sk.n + (sk.spread === 360 ? s.proj * 3 : s.proj);
      const spread = sk.spread === 360 ? 360 : (sk.spread || 0) + (n > sk.n ? 8 * (n - sk.n) + (sk.n === 1 ? 6 : 0) : 0);
      for (let i = 0; i < n; i++) {
        const a = n === 1 ? 0 : spread >= 360 ? (i / n) * TAU : ((i / (n - 1)) - 0.5) * spread * DEG;
        shoot(g, sk, p.face + a, { ...o, knock: sk.knock ?? (sk.basic ? 0.15 : 0.3) });
      }
      break;
    }
    case 'lob': {
      const n = sk.n + s.proj;
      for (let i = 0; i < n; i++) {
        let tx = aim.x, tz = aim.z;
        if (i > 0) { const a = (i / n) * TAU + g.R(); tx += Math.cos(a) * 2.6; tz += Math.sin(a) * 2.6; }
        lob(g, sk, tx, tz, o);
      }
      break;
    }
    case 'nova': {
      const x = sk.at === 'target' ? aim.x : p.x, z = sk.at === 'target' ? aim.z : p.z;
      const go = () => {
        if (sk.pull) pullIn(g, x, z, sk.radius * 1.3, 1);
        const hit = hurtArea(g, x, z, sk.radius, sk.dmg, sk.el, { ...o, fx: x, fz: z, melee: sk.radius < 5 });
        if (sk.taunt) for (const e of foesIn(g, x, z, sk.taunt)) { addStatus(g, e, 'taunt', 4); e.taunter = null; }
        emit(g, 'nova', { x, z, r: sk.radius, el: sk.el, id: sk.id, hit: hit.length });
      };
      go();
      if (sk.repeat) later(g, 0.4, go);
      if (sk.zone) addZone(g, sk, x, z, { dmg: 0.3, st: sk.el === 'frost' ? 'chill' : sk.st, dur: sk.dur || 4 });
      break;
    }
    case 'zone': {
      const x = sk.at === 'self' ? p.x : aim.x, z = sk.at === 'self' ? p.z : aim.z;
      addZone(g, sk, x, z, {});
      break;
    }
    case 'rain': {
      const n = sk.n, cx = aim.x, cz = aim.z;
      emit(g, 'rain', { x: cx, z: cz, r: sk.radius, dur: sk.big ? 0.6 : sk.dur, el: sk.el, fx: sk.fx, id: sk.id });
      for (let i = 0; i < n; i++) later(g, sk.big ? 0.5 : 0.15 + (i / n) * sk.dur, () => {
        let x = cx, z = cz;
        if (!sk.big) {
          const near = foesIn(g, cx, cz, sk.radius);
          if (near.length && (sk.seek || g.R() < 0.4)) { const e = g.R.pick(near); x = e.x; z = e.z; }
          else { const a = g.R() * TAU, r = Math.sqrt(g.R()) * sk.radius; x += Math.cos(a) * r; z += Math.sin(a) * r; }
        }
        const r = sk.big ? sk.radius : 1.9 * (1 + s.area);
        emit(g, 'strike', { x, z, r, el: sk.el, fx: sk.fx || 'blast', big: !!sk.big });
        const hit = hurtArea(g, x, z, r, sk.dmg, sk.el, { ...o, fx: x, fz: z, heavy: !!sk.big || i % 4 === 0 });
        if (sk.steal && hit.length && g.R() < 0.3) dropScrip(g, x, z, 0.5);
      });
      break;
    }
    case 'chain': {
      let tgt = aim.tgt && aim.tgt.hp > 0 ? aim.tgt : nearestFoe(g, aim.x, aim.z, 5) || nearestFoe(g, p.x, p.z, sk.range, null, true);
      if (!tgt) { emit(g, 'zap', { x: p.x, z: p.z, x2: aim.x, z2: aim.z, el: sk.el }); break; }
      chainFrom(g, p, tgt, sk.bounce + (sk.bounce ? s.bounce : 0), sk, o);
      break;
    }
    case 'dash': {
      if (sk.proxy) { stampede(g, sk, o); break; }
      const seen = new Set(); let first = true, trailD = 0;
      const len = aim.tgt && sk.id === 'x1' ? clamp(dist(aim.tgt, p) + 2.5, 4, sk.range) : sk.range;
      const dur = clamp(len / 30, 0.16, 0.34);
      p.iframe = Math.max(p.iframe, dur + 0.1);
      p.act = { kind: 'dash', t: 0, dur, dx: Math.sin(p.face), dz: Math.cos(p.face), sp: len / dur, fired: true, skill: sk,
        tick(dt) {
          for (const e of foesIn(g, p.x, p.z, sk.radius)) if (!seen.has(e)) {
            seen.add(e);
            hitFoe(g, e, sk.dmg, sk.el, { ...o, fx: p.x, fz: p.z, melee: true, heavy: true, crit: first && !!sk.firstCrit, ka: sk.knock ? p.face + (seen.size % 2 ? 0.7 : -0.7) : undefined });
            first = false;
            if (e.hp <= 0 && sk.resetOnKill) { p.cds[sk.slot] = 0; }
          }
          hitBarrels(g, p.x, p.z, sk.radius);
          if (sk.trail && (trailD -= this.sp * dt) <= 0) { trailD = 3; addZone(g, sk, p.x, p.z, { dmg: 0.3, radius: 1.7, dur: 3, st: sk.el === 'fire' ? 'burn' : 'daze', small: 1 }); }
        },
        end() { if (sk.finale) finale(g, sk, o); } };
      emit(g, 'dash', { x: p.x, z: p.z, dir: p.face, len, el: sk.el, id: sk.id, dur });
      break;
    }
    case 'leap': {
      const d = dist(aim, p), q = reachPoint(g, p.x, p.z, p.face, Math.max(0.5, d));
      const sx = p.x, sz = p.z, dur = 0.42;
      p.iframe = Math.max(p.iframe, dur + 0.15);
      emit(g, 'leap', { x: q.x, z: q.z, r: sk.radius, dur });
      p.act = { kind: 'leap', t: 0, dur, fired: true, skill: sk,
        tick() { const u = Math.min(1, this.t / dur); p.x = sx + (q.x - sx) * u; p.z = sz + (q.z - sz) * u; p.y = Math.sin(u * Math.PI) * 3; },
        end() {
          p.x = q.x; p.z = q.z; p.vx = p.vz = 0;
          if (sk.pull) pullIn(g, p.x, p.z, sk.radius * 1.8, 1);
          hurtArea(g, p.x, p.z, sk.radius, sk.dmg, sk.el, { ...o, fx: p.x, fz: p.z, melee: true, heavy: true });
          emit(g, 'slam', { x: p.x, z: p.z, r: sk.radius, el: sk.el });
          if (sk.zone) addZone(g, sk, p.x, p.z, { dmg: 0.35, dur: 4, st: 'burn', pull: 0 });
        } };
      break;
    }
    case 'whirl': case 'cone': case 'beam': {
      const whirl = sk.kind === 'whirl';
      let tick = 0, sprayT = 0;
      const run = { kind: whirl ? 'whirl' : 'chan', t: 0, dur: sk.dur, fired: true, skill: sk, move: whirl ? 0.95 : 0.45, dir: p.face,
        tick(dt) {
          if (!whirl) {
            const I = g.input, am = I.aim;
            let want = this.dir;
            if (am) want = Math.atan2(am.x - p.x, am.z - p.z);
            else { const e = nearestFoe(g, p.x, p.z, sk.range + 2, null, true); if (e) want = angleTo(p, e); }
            this.dir = turn(this.dir, want, 5 * dt); if (!this.ghost) p.face = this.dir;
          }
          if (whirl && sk.pull) pullIn(g, p.x, p.z, sk.radius * 1.8, 2.5 * dt * 10, true);
          if ((tick -= dt) > 0) return;
          tick += sk.tick; if (tick < 0) tick = sk.tick;
          const oo = { ...o, fx: p.x, fz: p.z, heavy: false, melee: whirl, tick: true };
          if (whirl) {
            hurtArea(g, p.x, p.z, sk.radius, sk.dmg, sk.el, oo);
            if (sk.spray && (sprayT -= 1) <= 0) { sprayT = 1; for (let i = 0; i < 3; i++) shoot(g, { ...sk, kind: 'bolt', speed: 18, range: 8, dmg: 0.6, pierce: 0, bounce: 0, fx: 'coin', size: 0.4 }, g.R() * TAU, oo); }
          } else for (let i = 0; i < sk.n; i++) {
            const dir = this.dir + (sk.n > 1 ? ((i / (sk.n - 1)) - 0.5) * 2 * sk.spread * DEG : 0);
            for (const e of g.foes) {
              if (e.hp <= 0 || e.under) continue;
              const dx = e.x - p.x, dz = e.z - p.z, along = dx * Math.sin(dir) + dz * Math.cos(dir);
              if (along < -0.5 || along > sk.range + e.r) continue;
              const side = Math.abs(dx * Math.cos(dir) - dz * Math.sin(dir));
              const w = sk.kind === 'cone' ? Math.tan(sk.arc * DEG / 2) * along + 0.4 : sk.radius;
              if (side < w + e.r && los(g.lv, p.x, p.z, e.x, e.z)) hitFoe(g, e, sk.dmg, sk.el, oo);
            }
            hitBarrels(g, p.x + Math.sin(dir) * sk.range * 0.5, p.z + Math.cos(dir) * sk.range * 0.5, 1.5);
          }
        },
        end() { if (sk.finale) finale(g, sk, o); } };
      if (A.ghost) { const z = { ghostRun: run, t: sk.dur, x: p.x, z: p.z, r: 0 }; g.zones.push(z); }
      else p.act = run;
      emit(g, 'channel', { id: sk.id, kind: sk.kind, el: sk.el, dur: sk.dur });
      break;
    }
    case 'summon': {
      for (let i = 0; i < sk.n; i++) {
        let x = p.x, z = p.z;
        if (isStatic(sk.minion)) { const q = reachPoint(g, p.x, p.z, p.face + (i - (sk.n - 1) / 2) * 0.7, clamp(dist(aim, p) * 0.6, 1.5, sk.range)); x = q.x; z = q.z; }
        spawnMinion(g, sk, x, z);
      }
      break;
    }
    case 'buff': {
      giveBuff(g, sk, sk.dur);
      if (sk.taunt) for (const e of foesIn(g, p.x, p.z, sk.taunt)) { addStatus(g, e, 'taunt', 4); e.taunter = null; }
      if (sk.aura) addZone(g, sk, p.x, p.z, { dmg: sk.aura, radius: 3.5, follow: true, st: 'burn', stc: 0.5, el: 'fire', tick: 0.5 });
      if (sk.orbit) addOrbit(g, { ...sk, n: sk.orbit, dmg: 0.7, radius: 2.6, el: 'phys', fx: 'birds' });
      emit(g, 'buff', { x: p.x, z: p.z, id: sk.id, el: sk.el, r: sk.taunt || 3 });
      break;
    }
    case 'orbit': addOrbit(g, sk); break;
    case 'trap': {
      for (let i = 0; i < sk.n; i++) {
        const a = (i / sk.n) * TAU + g.R(), r = i === 0 ? 0 : 2.2;
        let x = aim.x + Math.cos(a) * r, z = aim.z + Math.sin(a) * r;
        if (!walkable(g.lv, x, z, 0.3)) { x = aim.x; z = aim.z; }
        g.traps.push({ uid: g.uid++, x, z, sx: p.x, sz: p.z, t: 0, arm: 0.45 + i * 0.05, dur: sk.dur, sk, o });
      }
      if (g.traps.length > 18) g.traps.splice(0, g.traps.length - 18);
      break;
    }
  }
}

function finale(g, sk, o) {
  const p = g.p;
  hurtArea(g, p.x, p.z, 4, sk.finale, sk.el, { ...o, fx: p.x, fz: p.z, st: 'stun', stc: 1, std: 1.2, heavy: true, knock: 1, melee: true });
  emit(g, 'slam', { x: p.x, z: p.z, r: 4, el: sk.el });
}
export function pullIn(g, x, z, r, k, gentle) {
  for (const e of foesIn(g, x, z, r)) {
    if (e.boss || !e.d.speed) continue;
    const d = dist(e, { x, z }); if (d < 1) continue;
    if (gentle) moveBy(g.lv, e, (x - e.x) / d * k * 0.12, (z - e.z) / d * k * 0.12, 0.4);
    else { const a = Math.atan2(x - e.x, z - e.z), v = Math.min(22, d * 5) * k * (e.elite ? 0.5 : 1); e.kx = Math.sin(a) * v; e.kz = Math.cos(a) * v; }
  }
}

function chainFrom(g, from, tgt, n, sk, o) {
  const seen = new Set(); let cur = tgt, src = { x: from.x, z: from.z }, i = 0;
  const hop = () => {
    if (!cur) return;
    seen.add(cur);
    emit(g, 'zap', { x: src.x, z: src.z, x2: cur.x, z2: cur.z, el: sk.el });
    hitFoe(g, cur, sk.dmg * (1 - Math.min(0.4, i * 0.06)), sk.el, { ...o, fx: src.x, fz: src.z });
    src = { x: cur.x, z: cur.z }; i++;
    if (i > n) return;
    cur = nearestFoe(g, src.x, src.z, 7, seen);
    if (cur) later(g, 0.06, hop);
  };
  hop();
}

// ---------- projectiles ----------
function shoot(g, sk, dir, o, from = g.p) {
  const s = g.p.s, sp = sk.speed || 22;
  g.shots.push({ uid: g.uid++, x: from.x + Math.sin(dir) * 0.5, z: from.z + Math.cos(dir) * 0.5, vx: Math.sin(dir) * sp, vz: Math.cos(dir) * sp, sp, left: (sk.range || 10) + 1.5, trav: 0,
    r: sk.size || 0.4, dmg: sk.dmg, el: sk.el, pierce: (sk.pierce || 0) + (o.minion || o.ally ? 0 : s.pierce), bounce: (sk.bounce || 0) + (sk.bounce ? s.bounce : 0),
    hit: new Set(), o, fx: sk.fx || sk.icon || 'bolt', back: sk.back, basic: sk.basic, id: sk.id });
}
export function allyShoot(g, from, dir, d) { g.shots.push({ uid: g.uid++, x: from.x, z: from.z, vx: Math.sin(dir) * (d.sp || 20), vz: Math.cos(dir) * (d.sp || 20), sp: d.sp || 20, left: d.range || 12, trav: 0, r: d.r || 0.4, pierce: d.pierce || 0, bounce: 0, hit: new Set(), ...d }); }

function lob(g, sk, tx, tz, o) {
  const p = g.p, d = Math.hypot(tx - p.x, tz - p.z), dur = clamp(d / 20, 0.22, 0.55);
  g.shots.push({ uid: g.uid++, lob: true, x: p.x, z: p.z, sx: p.x, sz: p.z, tx, tz, t: 0, dur, el: sk.el, fx: sk.icon, y: 1.5, sk, o });
}
function stampede(g, sk, o) {
  const p = g.p;
  const mk = (dir, x, z, back) => g.shots.push({ uid: g.uid++, x, z, vx: Math.sin(dir) * 16, vz: Math.cos(dir) * 16, sp: 16, left: sk.range, trav: 0, r: sk.radius, dmg: sk.dmg, el: sk.el, pierce: 999, bounce: 0, hit: new Set(), o: { ...o, ka: dir }, fx: 'geese', ghost: true, again: back ? sk : null });
  mk(p.face, p.x, p.z, sk.back);
}

export function updateShots(g, dt) {
  const p = g.p;
  for (const s of g.shots) {
    if (s.dead) continue;
    if (s.lob) {
      s.t += dt; const u = Math.min(1, s.t / s.dur);
      s.x = s.sx + (s.tx - s.sx) * u; s.z = s.sz + (s.tz - s.sz) * u; s.y = 1.4 * (1 - u) + Math.sin(u * Math.PI) * (1.5 + s.dur * 3);
      if (u >= 1) {
        s.dead = true;
        if (s.foe) { s.land?.(); continue; }
        const sk = s.sk;
        emit(g, 'boom', { x: s.x, z: s.z, r: sk.radius, el: sk.el, small: !!sk.basic, id: sk.id });
        const hit = hurtArea(g, s.x, s.z, sk.radius, sk.dmg, sk.el, { ...s.o, fx: s.x, fz: s.z });
        if (sk.basic && hit.length) gainMoxie(g);
        if (sk.zone) addZone(g, sk, s.x, s.z, { dmg: sk.dmg * 0.14, dur: sk.dur || 4 });
      }
      continue;
    }
    const step = s.sp * dt;
    if (s.home) { const a = turn(Math.atan2(s.vx, s.vz), angleTo(s, s.home), 3 * dt); s.vx = Math.sin(a) * s.sp; s.vz = Math.cos(a) * s.sp; }
    if (s.ret) { const a = angleTo(s, p); s.vx = Math.sin(a) * s.sp; s.vz = Math.cos(a) * s.sp; if (dist(s, p) < 0.8) { s.dead = true; continue; } }
    s.x += s.vx * dt; s.z += s.vz * dt; s.left -= step; s.trav += step;
    const wall = !s.ghost && solidAt(g.lv, s.x, s.z);
    if (wall || s.left <= 0) {
      if (s.back && !s.ret) { s.ret = true; s.left = 20; s.hit.clear(); s.x -= s.vx * dt; s.z -= s.vz * dt; continue; }
      if (s.again) { const k = s.again; g.shots.push({ ...s, vx: -s.vx, vz: -s.vz, left: k.range, hit: new Set(), again: null, o: { ...s.o, ka: undefined } }); }
      s.dead = true; if (wall) emit(g, 'fizz', { x: s.x - s.vx * dt, z: s.z - s.vz * dt, el: s.el });
      continue;
    }
    if (s.foe) {
      if (!p.dead && Math.hypot(p.x - s.x, p.z - s.z) < s.r + T.move.hurtRadiusM) {
        if (p.iframe > 0) { hurtPlayer(g, s.dmg, s.src); continue; }
        hurtPlayer(g, s.dmg, s.src || s, { el: s.el, name: s.name });
        if (s.st === 'chill') applyBuff(g, 'chilled', { moveSpd: -0.3 }, 1.5, 'Chilled');
        if (s.st === 'daze') applyBuff(g, 'dazed', { dmgPct: -0.2 }, 2.5, 'Fined');
        s.dead = true; emit(g, 'fizz', { x: s.x, z: s.z, el: s.el }); continue;
      }
      for (const m of g.minions) if (!m.pet && !m.fly && m.hp > 0 && Math.hypot(m.x - s.x, m.z - s.z) < s.r + m.r) { hurtMinion(g, m, s.dmg); s.dead = true; break; }
      if (!s.dead) for (const a of g.allies) if (!a.remote && !a.dead && Math.hypot(a.x - s.x, a.z - s.z) < s.r + 0.4) { hurtAlly(g, a, s.dmg); s.dead = true; break; }
      continue;
    }
    if (!s.cosmetic) for (const b of g.barrels) if (b.hp > 0 && Math.abs(b.x - s.x) < 0.7 && Math.abs(b.z - s.z) < 0.7) blowBarrel(g, b);
    for (const e of g.foes) {
      if (e.hp <= 0 || e.under || s.hit.has(e)) continue;
      const rr = s.r + e.r + 0.15;
      if (Math.abs(e.x - s.x) > rr || Math.abs(e.z - s.z) > rr || Math.hypot(e.x - s.x, e.z - s.z) > rr) continue;
      s.hit.add(e);
      if (s.cosmetic) { emit(g, 'fizz', { x: s.x, z: s.z, el: s.el }); s.dead = true; break; }
      if (s.raw) damageFoe(g, e, s.raw, { ...s.o, el: s.el, fx: s.x - s.vx, fz: s.z - s.vz });
      else hitFoe(g, e, s.dmg, s.el, { ...s.o, fx: s.x - s.vx * 0.1, fz: s.z - s.vz * 0.1 });
      if (s.basic && !s.paid) { s.paid = true; gainMoxie(g, s.id === 'c0' ? 0.55 : 1); }
      if (!s.split && !s.o.minion && !s.raw && !s.ghost && s.fx !== 'wave' && has(g, 'splitShot')) {
        s.split = true; const a = Math.atan2(s.vx, s.vz);
        for (const k of [-0.5, 0.5]) g.shots.push({ ...s, uid: g.uid++, vx: Math.sin(a + k) * s.sp, vz: Math.cos(a + k) * s.sp, dmg: s.dmg * 0.5, hit: new Set([e]), left: 7, pierce: 0, bounce: 0, back: 0 });
      }
      if (s.bounce > 0) {
        const n = nearestFoe(g, s.x, s.z, 8, s.hit);
        if (n) { s.bounce--; const a = angleTo(s, n); s.vx = Math.sin(a) * s.sp; s.vz = Math.cos(a) * s.sp; s.left = 10; break; }
      }
      if (s.pierce-- <= 0) { s.dead = true; break; }
    }
  }
  if (g.shots.some(s => s.dead)) g.shots = g.shots.filter(s => !s.dead);
}

// ---------- zones, traps, orbits ----------
// A crewmate's shared buff landing on this survivor.
export const receiveBuff = (g, sk) => giveBuff(g, { ...sk, share: 0 }, sk.dur || 6);

export function addZone(g, sk, x, z, ov) {
  const k = { ...sk, ...ov };
  const zn = { uid: g.uid++, x, z, r: k.radius, t: k.dur || 4, dur: k.dur || 4, tick: k.tick || 0.5, acc: 0.05, dmg: k.dmg, el: k.el, fx: k.small ? null : k.fx || k.icon, follow: k.follow, creep: k.creep, pull: k.pull, slow: k.slow,
    o: opts(g, k, { heavy: false, knock: 0, stc: k.stc ?? 1 }) };
  g.zones.push(zn);
  if (g.zones.length > 40) g.zones.shift();
  return zn;
}
export function updateZones(g, dt) {
  const p = g.p;
  for (const z of g.zones) {
    z.t -= dt;
    if (z.ghostRun) { z.ghostRun.tick(dt); continue; }
    if (z.follow) { z.x = p.x; z.z = p.z; }
    if (z.creep) { const e = nearestFoe(g, z.x, z.z, 10); if (e) { const d = dist(e, z); if (d > 0.5) { z.x += (e.x - z.x) / d * 2.5 * dt; z.z += (e.z - z.z) / d * 2.5 * dt; } } }
    if (z.pull) pullIn(g, z.x, z.z, z.r * 1.4, 3, true);
    if ((z.acc -= dt) > 0) continue;
    z.acc += z.tick;
    if (z.foe) {
      if (Math.hypot(p.x - z.x, p.z - z.z) < z.r) hurtPlayer(g, z.dmg, z.src, { dot: true, hazard: true, el: z.el, name: z.name });
      for (const a of g.allies) if (!a.remote && !a.dead && Math.hypot(a.x - z.x, a.z - z.z) < z.r) hurtAlly(g, a, z.dmg);
      continue;
    }
    for (const e of foesIn(g, z.x, z.z, z.r)) {
      hitFoe(g, e, z.dmg, z.el, { ...z.o, fx: z.x, fz: z.z, zone: true });
      if (z.slow && e.hp > 0) addStatus(g, e, 'chill', 0.8);
    }
  }
  if (g.zones.some(z => z.t <= 0)) g.zones = g.zones.filter(z => z.t > 0);
  for (const t of g.traps) {
    t.t += dt;
    if (t.t < t.arm) continue;
    if (t.t > t.dur || nearestFoe(g, t.x, t.z, 1.6)) {
      t.dead = true;
      if (t.t <= t.dur) later(g, 0.1, () => { emit(g, 'boom', { x: t.x, z: t.z, r: t.sk.radius, el: t.sk.el }); hurtArea(g, t.x, t.z, t.sk.radius, t.sk.dmg, t.sk.el, { ...t.o, fx: t.x, fz: t.z, heavy: true, knock: 0.8 }); });
    }
  }
  if (g.traps.some(t => t.dead)) g.traps = g.traps.filter(t => !t.dead);
}

function addOrbit(g, sk) {
  g.orbs = g.orbs.filter(o => o.id !== sk.id);
  g.orbs.push({ id: sk.id, n: sk.n, r: sk.radius, t: sk.dur, dur: sk.dur, a: 0, dmg: sk.dmg, el: sk.el, fx: sk.fx || sk.icon, spiral: sk.spiral, cd: new Map(), o: opts(g, sk, { heavy: false, melee: true, tick: true }), perm: sk.perm, pts: [] });
}
export function updateOrbs(g, dt) {
  const p = g.p;
  const perm = has(g, 'orbitBlades');
  if (perm && !g.orbs.some(o => o.perm)) addOrbit(g, { id: 'perm', n: 2, radius: 2.2, dur: 1e9, dmg: 0.5, el: 'phys', fx: 'saw', perm: true });
  for (const o of g.orbs) {
    o.t -= dt; o.a += dt * 4.2;
    if (o.perm && !perm) o.t = 0;
    const r = o.spiral ? o.r * (0.6 + 1.2 * Math.abs(Math.sin(o.t * 1.6))) : o.r;
    o.pts.length = 0;
    for (let i = 0; i < o.n; i++) {
      const a = o.a + (i / o.n) * TAU, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      o.pts.push(x, z);
      if (p.dead) continue;
      for (const e of g.foes) {
        if (e.hp <= 0 || e.under || Math.abs(e.x - x) > 2.5 || Math.hypot(e.x - x, e.z - z) > e.r + 0.7) continue;
        if ((o.cd.get(e.uid) || 0) > g.t) continue;
        o.cd.set(e.uid, g.t + 0.4);
        hitFoe(g, e, o.dmg, o.el, { ...o.o, fx: p.x, fz: p.z });
      }
    }
  }
  if (g.orbs.some(o => o.t <= 0)) g.orbs = g.orbs.filter(o => o.t > 0);
}

export function tickPowers(g, dt) {
  const p = g.p, P = p.s.powers; if (!P.size) return;
  g.powT = (g.powT || 0) - dt;
  if (g.powT > 0) return;
  g.powT = 1;
  if (P.has('staticField')) { const e = nearestFoe(g, p.x, p.z, 8, null, true); if (e && e.awake) { emit(g, 'zap', { x: p.x, z: p.z, x2: e.x, z2: e.z, el: 'shock' }); hitFoe(g, e, 0.8, 'shock', { proc: true }); } }
  if (P.has('pyromaniac') && p.moving > 0.3) addZone(g, { el: 'fire', radius: 1.4, st: 'burn', stc: 0.5 }, p.x, p.z, { dmg: 0.3, dur: 2.5, small: 1 });
}

// ---------- minions ----------
const MIN = {
  pigeon: { hp: 0.18, r: 0.3, speed: 9, rate: 0.7, reach: 1.2, fly: 1 },
  raccoon: { hp: 0.6, r: 0.45, speed: 7, rate: 0.9, reach: 1.5 },
  turret: { hp: 0.5, r: 0.5, speed: 0, rate: 0.45, reach: 11, static: 1, shoot: 1 },
  decoy: { hp: 0.9, r: 0.5, speed: 0, rate: 1, reach: 4, static: 1, pulse: 1 },
  shelter: { hp: 1.4, r: 0.9, speed: 0, rate: 1, reach: 4, static: 1, pulse: 1 },
};
const isStatic = k => !!MIN[k]?.static;

export function makePet(g) {
  const P = PETS[g.hero.pet]; if (!P || P.id === 'none') return null;
  return { uid: g.uid++, pet: true, kind: P.id, def: P, x: g.p.x + 1.2, z: g.p.z + 0.8, face: 0, r: 0.35, hp: 1, maxHp: 1, t: 1e9, cd: 0, speed: 7.5, rate: P.rate, reach: P.ranged ? 8 : 1.4,
    dmg: P.dmg * (1 + 0.15 * (g.hero.petLv - 1)), fly: P.fly || P.ranged, el: P.ranged ? 'shock' : 'phys', st: P.st, stc: 0.35, mv: 0, atk: 0 };
}

export function spawnMinion(g, sk, x, z) {
  const D = MIN[sk.minion], s = g.p.s, plus = D.static && has(g, 'turretPlus');
  const cap = (sk.cap || 3) + s.minionCap + (plus ? 1 : 0);
  const mine = g.minions.filter(m => m.src === sk.id && m.hp > 0);
  if (mine.length >= cap) { mine[0].hp = 0; mine[0].gone = true; }
  const a = g.R() * TAU;
  let mx = x, mz = z;
  if (!D.static) { mx += Math.cos(a) * 1.2; mz += Math.sin(a) * 1.2; if (!walkable(g.lv, mx, mz, 0.3)) { mx = x; mz = z; } }
  const hp = s.maxHp * D.hp * (sk.mhp || 1) * (1 + s.minionHp) * (sk.power || 1);
  const m = { uid: g.uid++, kind: sk.minion, src: sk.id, x: mx, z: mz, face: a, r: D.r * (sk.big ? 1.7 : 1), big: !!sk.big, hp, maxHp: hp, t: sk.dur * (plus ? 1.5 : 1), dur: sk.dur,
    cd: g.R() * 0.4, speed: D.speed * (sk.mspd || 1), rate: D.rate, reach: D.reach, dmg: sk.dmg, el: sk.el, st: sk.st, stc: sk.stc, std: sk.std,
    fly: D.fly, static: D.static, shoot: D.shoot, pulse: D.pulse, mode: sk.mkind, taunt: sk.mtaunt, boom: sk.boom, steal: sk.steal, siphon: sk.siphon, mv: 0, atk: 0, seed: g.R() * 10 };
  if (m.mode === 'flame') { m.reach = 6; m.rate = 0.3; m.dmg *= 0.6; }
  if (m.mode === 'tesla') { m.reach = 9; m.rate = 0.9; }
  g.minions.push(m);
  emit(g, 'summon', { x: mx, z: mz, kind: m.kind, el: m.el });
  return m;
}
export function hurtMinion(g, m, dmg) { if (m.pet || m.hp <= 0) return; m.hp -= dmg; m.flash = 0.08; }

export function updateMinions(g, dt) {
  const p = g.p;
  for (const m of g.minions) {
    if (m.hp <= 0 && !m.pet) { m.dead = true; }
    m.t -= dt; m.atk -= dt; m.flash = (m.flash || 0) - dt;
    if (m.t <= 0) m.dead = true;
    if (m.dead) {
      if (!m.gone) {
        const boom = (m.boom || 0) + (has(g, 'minionBoom') ? 1.5 : 0);
        if (boom) { emit(g, 'boom', { x: m.x, z: m.z, r: 3.5, el: m.el }); hurtArea(g, m.x, m.z, 3.5, boom * (m.boom ? 1 : Math.max(0.6, m.dmg)), m.el, { minion: true, st: m.st, stc: 1, std: m.std, knock: 1 }); }
      }
      emit(g, 'unsummon', { x: m.x, z: m.z, kind: m.kind });
      continue;
    }
    const spdK = 1 + stat(g, 'minionSpd');
    m.cd -= dt * spdK;
    const o = { minion: true, pet: m.pet, st: m.st, stc: m.stc, std: m.std, fx: m.x, fz: m.z };
    if (m.taunt) { m.tt = (m.tt || 0) - dt; if (m.tt <= 0) { m.tt = 0.5; for (const e of foesIn(g, m.x, m.z, 8)) if (!e.boss && e.awake) { e.taunter = m; addStatus(g, e, 'taunt', 1); } } }
    if (m.pulse) {
      if (m.cd <= 0) {
        m.cd = m.rate;
        const near = foesIn(g, m.x, m.z, m.reach);
        for (const e of near) hitFoe(g, e, m.dmg, m.el, o);
        if (m.siphon) p.moxie = Math.min(p.s.maxMoxie, p.moxie + near.length * 2);
        if (m.mode === 'clinic' && dist(m, p) < 6) heal(g, p.s.maxHp * 0.04);
        if (near.length || m.mode) emit(g, 'pulse', { x: m.x, z: m.z, r: m.reach, el: m.el, heal: m.mode === 'clinic' });
      }
      continue;
    }
    if (m.pet && m.def.heal && !p.dead && p.hp < p.s.maxHp) heal(g, p.s.maxHp * m.def.heal * 0.5 * dt * (1 + p.s.pet));
    // choose target
    if (!m.tgt || m.tgt.hp <= 0 || m.tgt.under || (m.retT = (m.retT || 0) - dt) <= 0) {
      m.retT = 0.5;
      const from = m.static ? m : p;
      let t = nearestFoe(g, m.static ? m.x : (m.x + p.x) / 2, m.static ? m.z : (m.z + p.z) / 2, m.static ? m.reach : 11, null, !!m.static);
      if (t && (!t.awake && (t.boss || dist(t, from) > 7))) t = null;
      if (t && p.dead && !m.static) t = null;
      m.tgt = t;
    }
    const t = m.tgt;
    let gx = null, gz = null, stopAt = 0.2;
    if (t) {
      const d = dist(t, m) - t.r;
      if (d > m.reach) { gx = t.x; gz = t.z; }
      else {
        m.face = turn(m.face, angleTo(m, t), 14 * dt);
        if (m.cd <= 0) {
          m.cd = m.rate; m.atk = 0.25;
          const dir = angleTo(m, t);
          if (m.mode === 'tesla') chainFrom(g, m, t, 3, { dmg: m.dmg, el: m.el }, o);
          else if (m.mode === 'flame') { emit(g, 'flame', { x: m.x, z: m.z, dir, r: m.reach }); for (const e of foesIn(g, m.x, m.z, m.reach)) if (Math.abs(wrap(angleTo(m, e) - dir)) < 0.5) hitFoe(g, e, m.dmg, m.el, o); }
          else if (m.shoot || (m.pet && m.def.ranged)) { shoot(g, { speed: 26, range: m.reach + 2, dmg: m.dmg, el: m.el, fx: m.pet ? 'spark' : 'nail', size: 0.3 }, dir, o, m); emit(g, 'mshoot', { x: m.x, z: m.z }); }
          else {
            hitFoe(g, t, m.dmg, m.el, { ...o, melee: true });
            if (m.steal && g.R() < 0.08) dropScrip(g, t.x, t.z, 0.4);
            if (!t.taunter && !m.pet && !m.fly && g.R() < 0.3 && !t.boss) { t.taunter = m; addStatus(g, t, 'taunt', 2); }
          }
        }
      }
    } else if (!m.static) {
      const a = m.uid * 2.4, rr = m.pet ? 1.6 : 1.8 + (m.uid % 3) * 0.6;
      gx = p.x + Math.cos(a) * rr; gz = p.z + Math.sin(a) * rr; stopAt = 0.8;
      if (!m.fly && solidAt(g.lv, gx, gz)) { gx = p.x; gz = p.z; stopAt = 1.5; }
    }
    m.mv = 0;
    if (gx !== null && !m.static) {
      const d = Math.hypot(gx - m.x, gz - m.z), far = dist(m, p);
      if (far > 22) { m.x = p.x; m.z = p.z; continue; }
      if (d > stopAt) {
        let dx = (gx - m.x) / d, dz = (gz - m.z) / d;
        if (!m.fly && !t && g.flow && !clearPath(g.lv, m.x, m.z, gx, gz, 0.25)) { const f = flowDir(g.lv, g.flow, m.x, m.z); if (f) [dx, dz] = f; }
        const sp = m.speed * spdK * (far > 8 ? 1.6 : 1);
        if (m.fly) { m.x += dx * sp * dt; m.z += dz * sp * dt; } else moveBy(g.lv, m, dx * sp * dt, dz * sp * dt, 0.3);
        m.face = turn(m.face, Math.atan2(dx, dz), 12 * dt); m.mv = 1;
      }
    }
  }
  if (g.minions.some(m => m.dead)) g.minions = g.minions.filter(m => !m.dead);
}
