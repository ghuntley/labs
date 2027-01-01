// Enemy brains, boss patterns, telegraphs and AI crewmates.
import { T } from './tuning.js';
import { wrap, turn, dist, angleTo, TAU, rng } from './util.js';
import { moveBy, los, clearPath, flowDir, flowField, nearestOpen, walkable, solidAt } from './level.js';
import { STATUS } from './stats.js';
import { emit, hurtPlayer, damageFoe, wake, releaseToken, spawnFoe, foesIn, addStatus, foeScale, checkClear } from './sim.js';
import { hurtMinion, allyShoot, applyBuff } from './skills.js';
import { CLASSES } from './classes.js';
import { NAMES } from './content.js';
import { randomLook } from './hero.js';

// ---------- telegraphs ----------
export function tele(g, o) {
  const t = { uid: g.uid++, t: 0, shape: 'circle', el: 'phys', ...o };
  g.teles.push(t);
  return t;
}
export function inTele(t, x, z, pad = 0) {
  const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
  if (t.shape === 'circle') return d < t.r + pad;
  if (t.shape === 'ring') return d < t.r + pad && d > t.r0 - pad;
  const along = dx * Math.sin(t.dir) + dz * Math.cos(t.dir);
  if (t.shape === 'line') return along > -pad && along < t.len + pad && Math.abs(dx * Math.cos(t.dir) - dz * Math.sin(t.dir)) < t.w + pad;
  if (t.shape === 'cone') return d < t.r + pad && (d < 0.6 || Math.abs(wrap(Math.atan2(dx, dz) - t.dir)) < t.arc / 2 + pad / Math.max(1, d));
  return false;
}
function blast(g, t) {
  const p = g.p;
  if (t.dmg > 0) {
    if (inTele(t, p.x, p.z, 0.1)) {
      const hurt = hurtPlayer(g, t.dmg, t.src, { el: t.el, heavy: t.heavy, knock: t.knock, name: t.src?.name });
      if (hurt && t.st === 'chill') applyBuff(g, 'chilled', { moveSpd: -0.3 }, 1.5, 'Chilled');
    }
    for (const m of g.minions) if (!m.pet && m.hp > 0 && inTele(t, m.x, m.z, m.r * 0.5)) hurtMinion(g, m, t.dmg * (m.fly ? 0.5 : 1));
    for (const a of g.allies) if (!a.remote && !a.dead && inTele(t, a.x, a.z)) hurtAlly(g, a, t.dmg);
  }
  emit(g, 'blast', { shape: t.shape, x: t.x, z: t.z, r: t.r, r0: t.r0, dir: t.dir, len: t.len, w: t.w, arc: t.arc, el: t.el, fx: t.fx, heavy: t.heavy });
  t.then?.(t);
}
export function updateTeles(g, dt) {
  for (const t of g.teles) {
    if (t.src && t.cancel && (t.src.hp <= 0 || t.src.tele !== t)) { t.dead = true; continue; }
    t.t += dt;
    if (t.track && t.src && t.shape === 'cone') { t.x = t.src.x; t.z = t.src.z; }
    if (t.track && t.t < t.dur * 0.6 && t.src) { // follow the target early, then lock
      const q = t.track, lead = t.aim ? Math.min(0.5, Math.hypot(q.x - t.x, q.z - t.z) / 16) * 0.7 : 0;
      t.dir = turn(t.dir, Math.atan2(q.x + (q.vx || 0) * lead - t.x, q.z + (q.vz || 0) * lead - t.z), 5 * dt); t.src.face = t.dir;
    }
    if (t.t >= t.dur) { t.dead = true; if (!t.harmless) blast(g, t); else t.then?.(t); }
  }
  if (g.teles.some(t => t.dead)) g.teles = g.teles.filter(t => !t.dead);
}

function foeShot(g, e, dir, o = {}) {
  const sp = o.sp || 13;
  g.shots.push({ uid: g.uid++, foe: true, src: e, name: e.name, x: e.x + Math.sin(dir) * e.r, z: e.z + Math.cos(dir) * e.r, vx: Math.sin(dir) * sp, vz: Math.cos(dir) * sp, sp, left: o.left || 18, trav: 0, r: o.r || 0.3, dmg: o.dmg ?? e.dmg, el: e.d.el, fx: o.fx || e.d.proj || 'bullet', st: e.d.st });
}

// ---------- targeting ----------
function targetOf(g, e) {
  if (e.taunter) { if (e.taunter.hp > 0 && !e.taunter.dead && e.st.taunt) return e.taunter; e.taunter = null; }
  if (e.st.taunt) return g.p.dead ? null : g.p;
  let best = g.p.dead || g.waiting ? null : g.p, bd = best ? dist(e, best) : 1e9;
  for (const a of g.allies) { if (a.dead || a.away) continue; const d = dist(e, a) + (a.remote ? 1 : 2.5); if (d < bd) { bd = d; best = a; } }
  if (!best || bd > 3) for (const m of g.minions) if (!m.pet && !m.fly && m.hp > 0) { const d = dist(e, m) + 2; if (d < bd) { bd = d; best = m; } }
  return best;
}
function takeToken(g, e, kind, tgt) {
  if (!T.switches.tokens || tgt !== g.p || e.elite) return true;
  const E = T.enemy; let cap = kind === 'melee' ? E.meleeTokens : E.rangedTokens;
  if (g.diff.dmg > 1) cap++;
  if (g.tokens[kind] >= cap) return false;
  g.tokens[kind]++; e.token = kind; return true;
}

function walk(g, e, tx, tz, sp, dt) {
  let dx = tx - e.x, dz = tz - e.z; const d = Math.hypot(dx, dz);
  if (d < 0.05) return;
  dx /= d; dz /= d;
  if ((e.losT = (e.losT || 0) - dt) <= 0) { e.losT = 0.25 + (e.uid % 5) * 0.03; e.direct = clearPath(g.lv, e.x, e.z, tx, tz, Math.min(0.5, e.r * 0.8)); }
  if (!e.direct && g.flow) {
    let f = Math.hypot(tx - g.p.x, tz - g.p.z) < 3 ? flowDir(g.lv, g.flow, e.x, e.z) : null;
    if (!f && g.net?.live) for (const a of g.allies) if (a.remote && Math.hypot(tx - a.x, tz - a.z) < 3) {
      if (!a.flow || g.t > a.flowT) { a.flow = flowField(g.lv, a.x, a.z, a.flow, 40); a.flowT = g.t + 0.8; }
      f = flowDir(g.lv, a.flow, e.x, e.z); break;
    }
    if (f) [dx, dz] = f;
  }
  moveBy(g.lv, e, dx * sp * dt, dz * sp * dt, Math.min(e.r, 0.6));
  e.face = turn(e.face, Math.atan2(dx, dz), 10 * dt); e.mv = sp;
}

export function updateFoes(g, dt) {
  const E = T.enemy, p = g.p;
  const puppet = g.net?.live && !g.net.authority;
  for (const e of g.foes) {
    if (e.hp <= 0) continue;
    e.flash -= dt; e.anim += dt; e.mv = 0;
    // statuses
    let slow = 1, stopped = false, feared = false, rooted = false;
    for (const k in e.st) {
      const s = e.st[k], S = STATUS[k];
      s.t -= dt;
      if (S.dot && (s.tick -= dt) <= 0) { s.tick += T.combat.dotTickSec; damageFoe(g, e, s.dps * s.n * T.combat.dotTickSec, { dot: true, el: k === 'burn' ? 'fire' : k === 'poison' ? 'toxic' : 'phys' }); if (e.hp <= 0) break; }
      if (S.slow) slow = Math.min(slow, 1 - S.slow);
      if (S.stop) stopped = true; if (S.fear) feared = true; if (S.root) rooted = true;
      if (s.t <= 0) delete e.st[k];
    }
    if (e.hp <= 0) continue;
    if (e.kx || e.kz) {
      moveBy(g.lv, e, e.kx * dt, e.kz * dt, Math.min(e.r, 0.6));
      const k = Math.exp(-T.combat.knockDecayPerSec * dt); e.kx *= k; e.kz *= k;
      if (Math.abs(e.kx) + Math.abs(e.kz) < 0.2) e.kx = e.kz = 0;
    }
    // Remote-driven foes glide to reported positions between their own attacks.
    if (puppet && e.net && e.i >= 0) {
      const fresh = g.t - e.net.t < 1.5;
      if (fresh) {
        if (!e.awake && e.net.awake) { e.awake = true; e.state = 'chase'; if (e.boss) emit(g, 'boss', { name: e.name, title: e.d.title, uid: e.uid, line: e.d.bark[0] }); }
        if (e.state === 'chase' || e.state === 'idle') {
          const dx = e.net.x - e.x, dz = e.net.z - e.z, d = Math.hypot(dx, dz);
          if (d > 8) { e.x = e.net.x; e.z = e.net.z; }
          else if (d > 0.05) { const k = Math.min(1, dt * 8); e.x += dx * k; e.z += dz * k; if (d > 0.25) { e.mv = e.speed; e.face = turn(e.face, Math.atan2(dx, dz), 10 * dt); } }
        }
      }
    }
    const tgt = targetOf(g, e);
    if (!e.awake) {
      if ((e.lookT = (e.lookT || (e.uid % 10) * 0.03) - dt) > 0) continue;
      e.lookT = 0.25;
      if (tgt && !(puppet && e.net && g.t - e.net.t < 1.5)) { const d = dist(e, tgt); if (d < E.aggroM * (e.boss ? 1.1 : 1) && los(g.lv, e.x, e.z, tgt.x, tgt.z)) wake(g, e); }
      continue;
    }
    if (stopped && !e.boss) continue;
    if (!tgt) { if (e.state !== 'chase') { releaseToken(g, e); e.state = 'chase'; e.tele = null; e.under = false; } continue; }
    const d = dist(e, tgt), sp = rooted ? 0 : e.speed * slow;
    e.seenT += dt; e.cd -= dt * e.haste * (slow < 1 ? 0.75 : 1);
    const driven = puppet && e.net && g.t - e.net.t < 1.5 && e.i >= 0;

    if (e.elite) eliteTick(g, e, tgt, d, dt);
    if (feared && !e.boss) { const a = angleTo(tgt, e); walk(g, e, e.x + Math.sin(a) * 3, e.z + Math.cos(a) * 3, sp * 0.8, dt); continue; }

    if (e.state === 'stagger' || e.state === 'recover') { if ((e.t -= dt) <= 0) e.state = 'chase'; continue; }
    if (e.state === 'windup') {
      e.t -= dt;
      if (e.t <= 0) { const fn = e.fire; e.fire = null; e.tele = null; e.state = 'recover'; e.t = e.rec ?? E.recoverSec; releaseToken(g, e); fn?.(); }
      continue;
    }
    if (e.state === 'rush') { rush(g, e, dt); continue; }
    if (e.state === 'under') { if ((e.t -= dt) <= 0) { e.under = false; e.state = 'recover'; e.t = 0.4; } continue; }

    // chase
    if (!driven && d > E.leashM && !e.boss && !g.coop) { e.awake = false; e.state = 'idle'; continue; }
    if (e.boss) { bossThink(g, e, tgt, d, sp, dt, driven); continue; }
    const D = e.d, can = e.cd <= 0 && (!T.switches.offscreenHold || (e.seenT > E.onscreenGraceSec && (tgt !== p || d < E.engageM)));
    const go = (x, z, k = 1) => { if (!driven && sp > 0) walk(g, e, x, z, sp * k, dt); };
    switch (D.ai) {
      case 'melee': case 'swarm': case 'tank': case 'bomb': {
        const reach = D.reach + 0.5 + (tgt.r || 0.4) * 0.5 + (e.elite ? 0.3 : 0);
        if (d > reach) {
          // Gap closer: some melee foes pounce on anyone keeping their distance.
          if (can && D.ai !== 'tank' && D.ai !== 'bomb' && d > 3.5 && d < 9 && (e.uid % 2 === 0 || e.elite) && g.t > (e.pounceAt || 0) && g.t > (g.pounceAt || 0) && los(g.lv, e.x, e.z, tgt.x, tgt.z) && takeToken(g, e, 'melee', tgt)) { e.pounceAt = g.t + 7; g.pounceAt = g.t + 2.2; startRush(g, e, tgt, 0.6, d + 1.5, 17, 0.9); }
          else go(tgt.x, tgt.z);
        }
        else {
          e.face = turn(e.face, angleTo(e, tgt), 12 * dt);
          if (can && (D.ai === 'bomb' || takeToken(g, e, 'melee', tgt))) meleeAttack(g, e, tgt);
          else if (!driven && D.ai !== 'tank' && d < reach * 0.7) circle(g, e, tgt, sp * 0.4, dt);
        }
        if (d <= reach + 1.5 && d > reach && !driven && g.tokens.melee >= E.meleeTokens && tgt === p && T.switches.tokens) circle(g, e, tgt, sp * 0.5, dt);
        break;
      }
      case 'charge': {
        if (can && d < D.reach && d > 2.5 && los(g.lv, e.x, e.z, tgt.x, tgt.z) && takeToken(g, e, 'melee', tgt)) startRush(g, e, tgt, D.windup, Math.min(13, d + 4), 20);
        else if (can && d <= 2.5 && takeToken(g, e, 'melee', tgt)) meleeAttack(g, e, tgt, 0.6);
        else if (d > 2) go(tgt.x, tgt.z);
        break;
      }
      default: { // ranged family
        const see = d < D.reach + 2 && los(g.lv, e.x, e.z, tgt.x, tgt.z);
        if (D.ai === 'heal' && can) {
          const hurt = g.foes.filter(f => f !== e && f.hp > 0 && f.hp < f.maxHp * 0.75 && !f.boss && dist(f, e) < 10);
          if (hurt.length && !g.net?.live) {
            windup(g, e, D.windup, () => { for (const f of hurt) if (f.hp > 0) { f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.25); emit(g, 'foeheal', { x: e.x, z: e.z, x2: f.x, z2: f.z }); } });
            e.cd = D.cd; break;
          }
        }
        if (D.ai === 'summon' && can && see) {
          const mine = g.foes.filter(f => f.owner === e.uid && f.hp > 0).length;
          if (mine < 4 && (!g.net?.live || g.foes.length < 80)) {
            windup(g, e, D.windup, () => { for (let i = 0; i < 2; i++) { const q = nearestOpen(g.lv, e.x + g.R.range(-2, 2), e.z + g.R.range(-2, 2)); const c = spawnFoe(g, D.adds, q.x, q.z); c.owner = e.uid; wake(g, c); emit(g, 'spawn', { x: q.x, z: q.z }); } });
            e.cd = D.cd; e.sumT = g.t; break;
          }
        }
        if (!see || d > D.reach) { go(tgt.x, tgt.z); break; }
        e.face = turn(e.face, angleTo(e, tgt), 10 * dt);
        if (can && takeToken(g, e, 'ranged', tgt)) { rangedAttack(g, e, tgt); break; }
        if (D.speed && !driven) {
          if (d < 4.5 && D.ai !== 'turret') { const a = angleTo(tgt, e); if ((e.fleeT = (e.fleeT ?? 1.5) - dt) > 0) walk(g, e, e.x + Math.sin(a) * 2, e.z + Math.cos(a) * 2, sp * 0.8, dt); else if (e.fleeT < -2) e.fleeT = 1.5; }
          else if (e.cd > 0.3) circle(g, e, tgt, sp * 0.35, dt);
        }
      }
    }
  }
  // separation
  const act = g.foes.filter(f => f.awake && f.hp > 0);
  for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
    const a = act[i], b = act[j], m = (a.r + b.r) * E.separationM, dx = b.x - a.x, dz = b.z - a.z;
    if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
    const d = Math.hypot(dx, dz) || 0.01; if (d >= m) continue;
    const push = (m - d) * 0.5, ux = d > 0.011 ? dx / d : Math.cos(i), uz = d > 0.011 ? dz / d : Math.sin(i);
    const fa = a.boss || !a.d.speed ? 0 : 1, fb = b.boss || !b.d.speed ? 0 : 1;
    if (fa) moveBy(g.lv, a, -ux * push * 0.5, -uz * push * 0.5, 0.4);
    if (fb) moveBy(g.lv, b, ux * push * 0.5, uz * push * 0.5, 0.4);
  }
}
function circle(g, e, tgt, sp, dt) {
  if (sp <= 0) return;
  const a = angleTo(tgt, e) + e.strafe * 0.5, d = dist(e, tgt);
  const x = tgt.x + Math.sin(a) * d, z = tgt.z + Math.cos(a) * d;
  if (!walkable(g.lv, x, z, 0.4)) { e.strafe *= -1; return; }
  const l = Math.hypot(x - e.x, z - e.z) || 1;
  moveBy(g.lv, e, (x - e.x) / l * sp * dt, (z - e.z) / l * sp * dt, 0.4);
  e.face = turn(e.face, angleTo(e, tgt), 8 * dt); e.mv = sp;
}
function windup(g, e, dur, fire, t, rec) {
  dur = Math.max(T.enemy.minWindupSec, dur / (e.haste > 1 ? 1.1 : 1));
  e.state = 'windup'; e.t = e.wt = dur; e.fire = fire; e.rec = rec ?? T.enemy.recoverSec; e.tele = null;
  if (t) { t.dur = dur; t.src = e; t.cancel = true; e.tele = tele(g, t); }
  emit(g, 'windup', { uid: e.uid, x: e.x, z: e.z, heavy: !!(t && t.heavy), ai: e.d.ai, boss: e.boss });
  return e.tele;
}

function meleeAttack(g, e, tgt, k = 1) {
  const D = e.d, dir = angleTo(e, tgt); e.face = dir; e.cd = D.cd * g.R.range(0.85, 1.2) + D.windup;
  const sc = e.elite ? 1.25 : 1;
  if (D.ai === 'bomb') {
    windup(g, e, D.windup, () => { g.zones.push({ uid: g.uid++, foe: true, x: e.x, z: e.z, r: 2.6, t: 3, dur: 3, tick: 0.5, acc: 0.5, dmg: e.dmg * 0.15, el: 'toxic', name: e.name }); e.hp = 0; e.dead = true; if (e.i >= 0) { g.killed++; g.net?.hit(e, 1); } emit(g, 'kill', { x: e.x, z: e.z, uid: e.uid, id: e.id, el: 'toxic', kx: 0, kz: 0, face: e.face, r: e.r, gib: true }); checkClear(g); },
      { shape: 'circle', x: e.x, z: e.z, r: D.slam, dmg: e.dmg, el: D.el, heavy: true, fx: 'goo' });
    return;
  }
  if (D.slam) {
    const x = e.x + Math.sin(dir) * 1.4, z = e.z + Math.cos(dir) * 1.4;
    windup(g, e, D.windup, null, { shape: 'circle', x, z, r: D.slam * sc * 0.85, dmg: e.dmg, el: D.el, heavy: true, knock: 1.2, fx: 'slam' }, 0.8);
    return;
  }
  const r = (D.ai === 'charge' ? 2.8 : D.reach + 1.3) * sc;
  const t = windup(g, e, D.windup, () => { moveBy(g.lv, e, Math.sin(t.dir) * 0.6, Math.cos(t.dir) * 0.6, 0.4); e.swing = g.t; },
    { shape: 'cone', x: e.x, z: e.z, dir, r, arc: 1.9, dmg: e.dmg * k, el: D.el, fx: 'swipe', track: tgt }, D.ai === 'swarm' ? 0.3 : 0.45);
}

function startRush(g, e, tgt, w, len, sp, dmgK = 1) {
  const dir = angleTo(e, tgt); e.face = dir; e.cd = (e.d.cd || 3) + w;
  const t = windup(g, e, w, () => { e.state = 'rush'; e.rush = { dir: t.dir, left: len, sp, hit: new Set(), dmg: e.dmg * dmgK }; emit(g, 'rush', { x: e.x, z: e.z, uid: e.uid }); },
    { shape: 'line', x: e.x, z: e.z, dir, len, w: e.r + 0.4, dmg: 0, harmless: true, heavy: true, track: tgt, el: e.d.el });
}
function rush(g, e, dt) {
  const R = e.rush, s = R.sp * dt, ox = e.x, oz = e.z;
  moveBy(g.lv, e, Math.sin(R.dir) * s, Math.cos(R.dir) * s, Math.min(e.r, 0.6));
  R.left -= s; e.mv = R.sp; e.face = R.dir;
  const hitR = e.r + 0.45;
  if (!R.hit.has(g.p) && dist(e, g.p) < hitR + 0.2) { if (hurtPlayer(g, R.dmg, e, { heavy: true, knock: 1.5, el: e.d.el }) || g.p.iframe > 0) R.hit.add(g.p); }
  for (const m of g.minions) if (!m.pet && !R.hit.has(m) && dist(e, m) < hitR + m.r) { R.hit.add(m); hurtMinion(g, m, R.dmg); }
  for (const a of g.allies) if (!a.remote && !a.dead && !R.hit.has(a) && dist(e, a) < hitR) { R.hit.add(a); hurtAlly(g, a, R.dmg); }
  const stuck = Math.hypot(e.x - ox, e.z - oz) < s * 0.3;
  if (R.left <= 0 || stuck) {
    e.state = 'recover'; e.t = stuck ? 1.3 : 0.7; e.rush = null;
    if (stuck) { emit(g, 'blast', { shape: 'circle', x: e.x, z: e.z, r: 1.5, el: 'phys', fx: 'slam' }); if (!e.boss) emit(g, 'status', { x: e.x, z: e.z, k: 'stun', uid: e.uid }); }
  }
}

function rangedAttack(g, e, tgt) {
  const D = e.d; let dir = angleTo(e, tgt);
  e.cd = (D.ai === 'summon' || D.ai === 'heal' ? 2.4 : D.cd) * g.R.range(0.85, 1.25) + D.windup;
  const miss = T.switches.firstShotMiss && e.shotsFired === 0 && tgt === g.p && !e.elite;
  e.shotsFired++;
  if (D.ai === 'lob') {
    const lead = 0.35, x = tgt.x + (tgt.vx || 0) * lead + (miss ? 2.5 : 0), z = tgt.z + (tgt.vz || 0) * lead;
    const n = e.elite ? 3 : 1;
    windup(g, e, 0.45, () => {
      for (let i = 0; i < n; i++) {
        const tx = x + (i ? g.R.range(-3, 3) : 0), tz = z + (i ? g.R.range(-3, 3) : 0);
        lobAt(g, e, tx, tz, D.slam, 1.0, e.dmg);
      }
    });
    return;
  }
  if (D.ai === 'blink' && g.R() < 0.4) {
    const a = g.R() * TAU, q = nearestOpen(g.lv, tgt.x + Math.cos(a) * 6, tgt.z + Math.sin(a) * 6);
    if (los(g.lv, q.x, q.z, tgt.x, tgt.z)) { emit(g, 'blink', { x: e.x, z: e.z, x2: q.x, z2: q.z, el: D.el }); e.x = q.x; e.z = q.z; dir = angleTo(e, tgt); e.face = dir; }
  }
  const n = (D.n || 1) + (e.elite ? 2 : 0), off = miss ? (T.enemy.firstShotMissM / Math.max(3, dist(e, tgt))) * (g.R() < 0.5 ? 1 : -1) : 0;
  const burst = D.proj === 'bullet' || D.proj === 'laser';
  const t = windup(g, e, D.windup, () => {
    const base = t.dir + off;
    emit(g, 'foeshoot', { x: e.x, z: e.z, el: D.el, fx: D.proj });
    for (let i = 0; i < n; i++) {
      if (burst && !e.elite) g.timers.push({ t: i * 0.13, fn: () => { if (e.hp > 0) foeShot(g, e, base + g.R.range(-0.06, 0.06), { sp: 17 }); } });
      else foeShot(g, e, base + (n > 1 ? (i - (n - 1) / 2) * 0.22 : 0), { sp: D.proj === 'goo' ? 12 : 15 });
    }
  }, { shape: 'line', x: e.x, z: e.z, dir, len: Math.min(14, dist(e, tgt) + 2), w: 0.12, dmg: 0, harmless: true, track: tgt, el: D.el, aim: true });
}
function lobAt(g, e, tx, tz, r, dur, dmg, extra = {}) {
  g.shots.push({ uid: g.uid++, lob: true, foe: true, x: e.x, z: e.z, sx: e.x, sz: e.z, tx, tz, t: 0, dur, el: e.d.el, fx: 'foelob', y: 1.5 });
  tele(g, { shape: 'circle', x: tx, z: tz, r, dur, dmg, el: e.d.el, src: e, heavy: true, fx: 'boom', ...extra });
}

function eliteTick(g, e, tgt, d, dt) {
  e.modT = (e.modT ?? 2) - dt;
  if (e.modT > 0) return;
  e.modT = 1;
  e.modN = (e.modN || 0) + 1;
  for (const m of e.mods) {
    if (m.trail && d < 12 && e.modN % 2 === 0) g.zones.push({ uid: g.uid++, foe: true, x: e.x, z: e.z, r: 1.5, t: 3, dur: 3, tick: 0.5, acc: 0.6, dmg: e.dmg * 0.2, el: 'fire', name: e.name });
    if (m.zap && e.modN % 4 === 0 && d < 10) tele(g, { shape: 'circle', x: tgt.x, z: tgt.z, r: 2, dur: 1.1, dmg: e.dmg * 0.8, el: 'shock', src: e, fx: 'zap' });
    if (m.nova && e.modN % 5 === 0 && d < 6) tele(g, { shape: 'circle', x: e.x, z: e.z, r: 4.5, dur: 1.2, dmg: e.dmg * 0.8, el: 'frost', src: e, fx: 'nova', st: 'chill' });
  }
}

// ---------- bosses ----------
function bossThink(g, e, tgt, d, sp, dt, driven) {
  const frac = e.hp / e.maxHp, ph = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
  if (ph > e.phase) {
    e.phase = ph; emit(g, 'phase', { n: ph, name: e.name, line: e.d.bark[1], x: e.x, z: e.z });
    e.cd = 1.2; e.queue = 'adds';
    tele(g, { shape: 'circle', x: e.x, z: e.z, r: 6, dur: 1.0, dmg: e.dmg * 0.8, el: e.d.el, src: e, heavy: true, knock: 2, fx: 'nova' });
    windup(g, e, 1.0, null); return;
  }
  const melee = e.d.reach < 5;
  if (e.cd > 0 || d > 16) {
    if (!driven && d > (melee ? 3 : 7)) walk(g, e, tgt.x, tgt.z, sp, dt);
    else e.face = turn(e.face, angleTo(e, tgt), 6 * dt);
    return;
  }
  const moves = e.d.moves.filter(m => m !== 'adds');
  let mv = e.queue || moves[e.moveI++ % moves.length]; e.queue = null;
  if (mv === 'slam' && d > 7) mv = moves.includes('charge') ? 'charge' : 'rain';
  if (mv === 'sweep' && d > 6) mv = 'charge';
  const k = [1, 1, 0.88, 0.78][ph], W = w => Math.max(0.6, w * k);
  e.cd = [0, 1.5, 1.2, 0.9][ph] + 0.5;
  const dir = angleTo(e, tgt); e.face = dir;
  const el = e.d.el;
  e.mvName = mv; emit(g, 'bossmove', { mv, uid: e.uid, x: e.x, z: e.z });
  switch (mv) {
    case 'slam': {
      const x = e.x + Math.sin(dir) * 2.5, z = e.z + Math.cos(dir) * 2.5;
      windup(g, e, W(1.0), () => { if (ph > 1) tele(g, { shape: 'ring', x, z, r0: 4, r: 8, dur: 0.7, dmg: e.dmg * 0.8, el, src: e, heavy: true, fx: 'ring' }); },
        { shape: 'circle', x, z, r: 4.2, dmg: e.dmg * 1.3, el, heavy: true, knock: 1.5, fx: 'slam' }, 0.9);
      break;
    }
    case 'sweep':
      windup(g, e, W(0.85), null, { shape: 'cone', x: e.x, z: e.z, dir, r: 7, arc: 2.2, dmg: e.dmg * 1.1, el, heavy: true, knock: 1.5, fx: 'sweep' }, 0.7);
      if (ph > 2) tele(g, { shape: 'cone', x: e.x, z: e.z, dir: dir + Math.PI, r: 7, arc: 2.2, dur: W(0.85) + 0.5, dmg: e.dmg, el, src: e, heavy: true, fx: 'sweep' });
      break;
    case 'charge':
      startRush(g, e, tgt, W(0.95), 16, 24, 1.2); e.cd = 2.2 * k + 0.8;
      if (ph > 2) e.queue = g.R() < 0.5 ? 'charge' : null;
      break;
    case 'rain': case 'pools': {
      const n = 4 + ph * 2;
      windup(g, e, 0.6, () => {
        for (let i = 0; i < n; i++) g.timers.push({ t: i * 0.16, fn: () => {
          if (e.hp <= 0) return;
          const a = g.R() * TAU, r = i === 0 ? 0 : g.R.range(2, 7), x = tgt.x + Math.cos(a) * r, z = tgt.z + Math.sin(a) * r;
          if (solidAt(g.lv, x, z)) return;
          lobAt(g, e, x, z, 2.4, 1.15, e.dmg * 0.9, mv === 'pools' ? { then: t => g.zones.push({ uid: g.uid++, foe: true, x: t.x, z: t.z, r: 2.2, t: 4, dur: 4, tick: 0.5, acc: 0.5, dmg: e.dmg * 0.18, el: 'toxic', name: e.name }) } : {});
        } });
      });
      e.cd += 0.8; break;
    }
    case 'ring': {
      const waves = ph + 1;
      windup(g, e, W(0.9), () => {
        for (let w = 0; w < waves; w++) g.timers.push({ t: w * 0.55, fn: () => {
          if (e.hp <= 0) return;
          const n = 14 + ph * 2, gap = Math.floor(g.R() * n);
          emit(g, 'foeshoot', { x: e.x, z: e.z, el, big: true });
          for (let i = 0; i < n; i++) if ((i + n - gap) % n > 2) foeShot(g, e, (i / n) * TAU + w * 0.2, { sp: 8.5, dmg: e.dmg * 0.6, r: 0.4, left: 22, fx: 'orb' });
        } });
      }, { shape: 'circle', x: e.x, z: e.z, r: 3, dmg: e.dmg, el, heavy: true, knock: 2, fx: 'nova' }, 0.6 + waves * 0.4);
      e.cd += waves * 0.4; break;
    }
    case 'beam': {
      const n = ph + 1 - (ph === 1 ? 1 : 0) + 1, base = dir;
      const fire = (off, delay) => { for (let i = 0; i < n; i++) tele(g, { shape: 'line', x: e.x, z: e.z, dir: base + off + (i - (n - 1) / 2) * (n > 2 ? 0.9 : 0.7) + (n === 2 && !off ? 0.35 : 0), len: 20, w: 1.1, dur: delay, dmg: e.dmg * 1.1, el: el === 'phys' ? 'fire' : el, src: e, heavy: true, fx: 'beam' }); };
      fire(0, W(1.15));
      if (ph > 1) g.timers.push({ t: 0.9, fn: () => e.hp > 0 && fire(0.4, W(1.0)) });
      windup(g, e, W(1.15), null, null, ph > 1 ? 1.4 : 0.6);
      e.cd += 1; break;
    }
    case 'blink': {
      const q = nearestOpen(g.lv, tgt.x + Math.sin(dir) * -3, tgt.z + Math.cos(dir) * -3);
      emit(g, 'blink', { x: e.x, z: e.z, x2: q.x, z2: q.z, el });
      e.x = q.x; e.z = q.z;
      windup(g, e, W(1.0), null, { shape: 'circle', x: e.x, z: e.z, r: 5, dmg: e.dmg, el: 'frost', heavy: true, fx: 'nova', st: 'chill' }, 0.8);
      break;
    }
    case 'mines': {
      windup(g, e, 0.6, () => {
        for (let i = 0; i < 6 + ph * 2; i++) {
          const a = (i / (6 + ph * 2)) * TAU, r = i % 2 ? 4 : 7.5, x = tgt.x + Math.cos(a) * r, z = tgt.z + Math.sin(a) * r;
          if (!solidAt(g.lv, x, z)) tele(g, { shape: 'circle', x, z, r: 2.6, dur: 1.3 + (i % 2) * 0.7, dmg: e.dmg, el: 'shock', src: e, heavy: true, fx: 'zap' });
        }
      });
      e.cd += 1; break;
    }
    case 'adds': {
      windup(g, e, 0.8, () => {
        const alive = g.foes.filter(f => f.add && f.hp > 0).length;
        const n = Math.min(8 - alive, e.d.adds === 'vac' || e.d.adds === 'fiend' ? 4 : 2 + (ph > 2 ? 1 : 0));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + g.R(), q = nearestOpen(g.lv, e.x + Math.cos(a) * 5, e.z + Math.sin(a) * 5);
          const c = spawnFoe(g, e.d.adds, q.x, q.z, { weak: 0.7 }); wake(g, c); c.cd = 1.5; emit(g, 'spawn', { x: q.x, z: q.z });
        }
      });
      break;
    }
  }
}

// ---------- AI crewmates ----------
export function addAlly(g, i) {
  const R = rng(g.seed + i * 31 + 5);
  const cls = (g.hero.cls + 1 + i + (g.seed % 4)) % CLASSES.length;
  const C = CLASSES[cls], sc = foeScale(g.L);
  const a = { uid: g.uid++, ally: true, cls, name: NAMES[(g.hero.name + 5 + i * 7) % NAMES.length], look: randomLook(R, cls), x: g.p.x + 1.5 - i * 3, z: g.p.z + 1, face: 0, r: 0.4,
    maxHp: 300 * sc.dmg ** 0.9, hp: 1, dmg: T.coop.allyDmg * sc.hp, cd: 0, skCd: 3 + i, mv: 0, dead: false, revive: 0, ranged: C.basic.kind !== 'arc', el: C.branches[0].skills[0].el, buffT: 0, slot: i, swingT: 0 };
  a.hp = a.maxHp;
  const q = nearestOpen(g.lv, a.x, a.z); a.x = q.x; a.z = q.z;
  g.allies.push(a); return a;
}
export function hurtAlly(g, a, dmg) {
  if (a.dead || a.remote) return;
  a.hp -= dmg * 0.6; a.hurtAt = g.t;
  if (a.hp <= 0) { a.hp = 0; a.dead = true; a.revive = 0; a.downT = 0; emit(g, 'allydown', { name: a.name, x: a.x, z: a.z }); }
}
export function updateAllies(g, dt) {
  const p = g.p;
  for (const a of g.allies) {
    if (a.remote) continue;
    a.mv = 0; a.cd -= dt; a.skCd -= dt; a.buffT -= dt; a.swingT -= dt;
    if (a.dead) {
      a.downT += dt;
      const near = (!p.dead && dist(a, p) < T.death.reviveM) || g.allies.some(o => o !== a && !o.dead && dist(o, a) < T.death.reviveM);
      if (near) a.revive += dt / T.death.reviveSec;
      if (a.revive >= 1 || a.downT > T.death.bleedSec) { a.dead = false; a.hp = a.maxHp * 0.6; if (a.revive < 1) { a.x = p.x; a.z = p.z; } emit(g, 'allyup', { name: a.name, x: a.x, z: a.z }); }
      continue;
    }
    if (g.t - (a.hurtAt || -9) > 4) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.05 * dt);
    const far = dist(a, p);
    if (far > 26) { a.x = p.x; a.z = p.z; continue; }
    let gx = null, gz = null, sp = 5.4;
    // step out of telegraphs most of the time
    const danger = g.teles.find(t => !t.harmless && t.t > 0.35 && inTele(t, a.x, a.z, 0.3));
    const downed = p.dead ? p : g.allies.find(o => o !== a && o.dead && !o.remote);
    if (downed && (p.dead ? g.allies.find(o => !o.dead && !o.remote) === a : true)) { if (dist(a, downed) > 1.5) { gx = downed.x; gz = downed.z; sp = 6.5; } }
    else if (danger && (a.uid + danger.uid) % 4) { const side = danger.shape === 'line' ? danger.dir + Math.PI / 2 : Math.atan2(a.x - danger.x, a.z - danger.z); gx = a.x + Math.sin(side) * 3; gz = a.z + Math.cos(side) * 3; }
    else {
      if (!a.tgt || a.tgt.hp <= 0 || (a.retT = (a.retT || 0) - dt) <= 0) { a.retT = 0.6; a.tgt = g.foes.filter(f => f.awake && f.hp > 0 && !f.under && dist(f, p) < 14).sort((m, n) => dist(m, a) - dist(n, a))[0] || null; }
      const t = a.tgt;
      if (t) {
        const reach = a.ranged ? 8 : 1.8 + t.r, d = dist(a, t);
        if (d > reach || !los(g.lv, a.x, a.z, t.x, t.z)) { gx = t.x; gz = t.z; }
        else {
          a.face = turn(a.face, angleTo(a, t), 12 * dt);
          const mult = a.buffT > 0 ? 1.3 : 1;
          if (a.skCd <= 0) {
            a.skCd = 5 + g.R() * 3; a.swingT = 0.35;
            const cx = a.ranged ? t.x : a.x, cz = a.ranged ? t.z : a.z;
            emit(g, 'nova', { x: cx, z: cz, r: 3.5, el: a.el, ally: true });
            for (const f of foesIn(g, cx, cz, 3.5)) { damageFoe(g, f, a.dmg * 2.2 * mult, { ally: true, el: a.el, fx: cx, fz: cz, knock: 0.6 }); if (f.hp > 0 && g.R() < 0.5) addStatus(g, f, a.el === 'fire' ? 'burn' : a.el === 'sonic' ? 'daze' : 'bleed', 3, a.dmg); }
          } else if (a.cd <= 0) {
            a.cd = 0.7; a.swingT = 0.3;
            if (a.ranged) allyShoot(g, a, angleTo(a, t), { raw: a.dmg * mult, el: a.el, o: { ally: true }, fx: CLASSES[a.cls].basic.icon });
            else { emit(g, 'swing', { x: a.x, z: a.z, dir: a.face, r: 2.4, arc: 120, el: 'phys', ally: true, hit: 1 }); for (const f of foesIn(g, a.x, a.z, 2.6).slice(0, 3)) damageFoe(g, f, a.dmg * mult, { ally: true, el: 'phys', fx: a.x, fz: a.z, knock: 0.3 }); }
          }
        }
      } else {
        const an = p.face + 2.3 + a.slot * 1.7; const tx = p.x + Math.sin(an) * 2.4, tz = p.z + Math.cos(an) * 2.4;
        if (Math.hypot(tx - a.x, tz - a.z) > 1.5) { gx = tx; gz = tz; if (solidAt(g.lv, gx, gz)) { gx = p.x; gz = p.z; } }
      }
    }
    if (gx !== null) {
      if (far > 9) sp = 7.5;
      let dx = gx - a.x, dz = gz - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if ((a.losT = (a.losT || 0) - dt) <= 0) { a.losT = 0.3; a.direct = clearPath(g.lv, a.x, a.z, gx, gz, 0.3); }
      if (!a.direct && g.flow && Math.hypot(gx - p.x, gz - p.z) < 6) { const f = flowDir(g.lv, g.flow, a.x, a.z); if (f) [dx, dz] = f; }
      moveBy(g.lv, a, dx * sp * dt, dz * sp * dt, 0.38);
      a.face = turn(a.face, Math.atan2(dx, dz), 12 * dt); a.mv = sp / 5.6;
    }
  }
}
