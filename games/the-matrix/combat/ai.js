// Enemy, ally and bystander behaviour, plus the director that hands out attack tokens.
import { WEAPONS } from '../core/vocab.js';
import { clamp, damp, dampAngle, dist, dist2, yawTo, wrap, approach, turnTo } from '../core/util.js';
import { TUNE, SMITH_PHASES, ARCH } from './tuning.js';
import { live, isGun, gunOf, dirTo, flat, setState, play, stopOwn, ownAct, safeMove, slideMove, fall, knockback, clearSpot, safeGround, wallAhead, clipInfo, followRoot, authored, adaptive } from './body.js';
import { startMove, updateMove, endMove, foeMove, wallSlam, knockDown, targetable, react, isDuelist, startRagdoll } from './melee.js';
import { eyeFrom, shields } from './cover.js';
import { bestWay, ringSpotFor, escapeSpot, shapeKnock } from './ring.js';
import { fireAt, aimClip, idleClip, reloadClip } from './guns.js';

const AI = TUNE.ai, M = TUNE.melee, FF = TUNE.firefight;
const trading = (a, t) => a.team === 'foe' && a.f.arch.role === 'gunner' && !!t?.f?.hero && isGun(t.weapon);

// ---------------------------------------------------------------- director
export class Director {
  constructor(c) { this.c = c; this.reset(); }
  reset() { this.melee = new Set(); this.ranged = new Set(); this.gap = AI.firstAttackSec; this.rgap = 0.6; this.cover = null; this.coverWorld = null; this.claims = new Map(); }
  update(dt) {
    this.gap -= dt; this.rgap -= dt;
    for (const s of [this.melee, this.ranged]) for (const a of s) if (!live(a) || !a.f?.token) { s.delete(a); if (a.f) a.f.token = null; }
  }
  limit(kind) {
    const c = this.c, d = c.diff, p = c.g.player, spec = c.enc?.spec || {};
    let n = kind === 'melee' ? (spec.meleeTokens ?? d.meleeTokens) : (spec.rangedTokens ?? d.rangedTokens);
    if (kind === 'ranged' && spec.rangedTokens === undefined && c.g.difficulty > 0 && p && isGun(p.weapon) && c.enemies.length >= FF.extraTokensFrom) n += FF.extraTokens;
    if (p && p.hp < p.maxHp * 0.3 && c.g.difficulty < 2) n = Math.max(1, n - 1);
    return n + Math.max(0, c.heroes().length - 1);
  }
  ask(a, kind, target) {
    if (a.f.token) return true;
    if (!target?.f?.hero) return true;                       // fights between AI need no token
    const s = this[kind], solo = a.f.arch.boss || a.f.def.aggressive;
    if (!solo) {
      if (s.size >= this.limit(kind)) return false;
      if ((kind === 'melee' ? this.gap : this.rgap) > 0) return false;
      if (TUNE.on.offscreenMercy && target === this.c.g.player && this.c.g.difficulty < 2 && !this.c.g.auto && (a.f.seenT || 0) < AI.offscreenDelaySec && (a.f.waitT || 0) < 3) return false;
    }
    if (target.f.state === 'down' || target.f.finishing || target.f.state === 'grabbed') return false;
    s.add(a); a.f.token = kind; a.f.waitT = 0;
    const gap = AI.attackGapSec * this.c.diff.gapMul / this.c.pressure;
    if (kind === 'melee') this.gap = gap * this.c.g.rand.range(0.7, 1.3); else this.rgap = gap * (trading(a, target) ? FF.tokenGapMul : 0.6);
    return true;
  }
  free(a) { if (!a.f) return; this.melee.delete(a); this.ranged.delete(a); a.f.token = null; }

  // Cover points derived once per world from collider faces.
  coverPoints() {
    const w = this.c.g.world; if (this.coverWorld === w && this.coverN === w.cols.length) return this.cover;
    const pts = [];
    for (const col of w.cols) {
      if (col.off || !col.walk || !col.shot || col.tag === 'ceiling' || col.tag === 'floor' || col.type === 'ramp') continue;
      const tagged = col.tag === 'cover';
      const add = (x, z, nx, nz) => {
        const gr = w.ground(x, col.y0 + 0.3, z, 0.5); if (!gr || Math.abs(gr.y - col.y0) > 0.8) return;
        const h = col.y1 - gr.y; if (h < (tagged ? 0.6 : 0.85)) return;
        const q = [x, gr.y, z]; if (w.collide(q, 0.3, 1.6)) return;
        pts.push({ pos: q, n: [nx, 0, nz], low: h < 1.6, col });
      };
      if (col.type === 'cyl') { if (col.r < 0.25 && !tagged) continue; for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3, nx = Math.sin(an), nz = Math.cos(an); add(col.x + nx * (col.r + 0.5), col.z + nz * (col.r + 0.5), nx, nz); } continue; }
      if (Math.max(col.hx, col.hz) > 30 && !tagged) continue;
      for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const half = ax ? col.hz : col.hx, depth = ax ? col.hx : col.hz; if (half < 0.3 && !tagged) continue;
        const n = clamp(Math.floor(half / 1.5), 0, 3), offs = n === 0 ? [0] : Array.from({ length: n + 1 }, (_, i) => -half + 0.4 + (2 * half - 0.8) * i / n);
        for (const o of offs) {
          const lx = ax ? ax * (depth + 0.55) : o, lz = ax ? o : az * (depth + 0.55);
          add(col.x + lx * col.cos + lz * col.sin, col.z - lx * col.sin + lz * col.cos, ax * col.cos + az * col.sin, -ax * col.sin + az * col.cos);
        }
      }
      if (pts.length > 600) break;
    }
    this.cover = pts; this.coverWorld = w; this.coverN = w.cols.length; return pts;
  }
  findCover(a, t, o = {}) {
    const A = a.f.arch, [r0, r1] = a.f.range || A.range; let best = null, bs = Infinity;
    for (const [k, v] of this.claims) if (!live(v) || v.f.cover !== k) this.claims.delete(k);
    for (const p of this.coverPoints()) {
      if (p.col.off || (this.claims.has(p) && this.claims.get(p) !== a)) continue;
      const da = dist2(a.pos, p.pos); if (da > (o.max || AI.coverSearchM)) continue;
      const dt_ = dist2(t.pos, p.pos); if (dt_ < r0 * 0.7 || dt_ > r1 * 1.3) continue;
      const to = dirTo(p.pos, t.pos), facing = -(to[0] * p.n[0] + to[2] * p.n[2]); if (facing < 0.5) continue;
      let s = da + Math.abs(dt_ - (r0 + r1) / 2) * 0.4 - facing * 2 + (p.col.tag === 'cover' ? -4 : 0) + (p.low ? -1 : 0);
      if (o.flank) s -= (1 - Math.abs(to[0] * o.flank[0] + to[2] * o.flank[2])) * 8;
      if (o.flank && t.f?.shelter && shields(t, p.pos)) s += 8;
      if (p === a.f.lastCover) s += 6;
      if (s < bs) { bs = s; best = p; }
    }
    if (best) this.claims.set(best, a);
    return best;
  }
}

// ---------------------------------------------------------------- locomotion
function steer(c, a, goal, speed, dt, o = {}) {
  const g = c.g, f = a.f;
  let wp = goal; const d = dist2(a.pos, goal);
  if (d < (o.within ?? 0.15)) { halt(a, dt); return true; }
  f.repath = (f.repath || 0) - dt;
  if (f.repath <= 0 || !f.goalP || dist2(f.goalP, goal) > 2.5) {
    if (c.pathBudget > 0 || !f.goalP) {
      f.repath = AI.repathSec * g.rand.range(0.8, 1.3); f.goalP = [...goal];
      if (d < 1.2 || g.world.walkable(a.pos, goal, a.radius)) f.path = null;
      else { c.pathBudget--; f.path = g.world.path(a.pos, goal, a.radius); }
    }
  }
  if (f.path) { while (f.path.length > 1 && dist2(a.pos, f.path[0]) < 0.4) f.path.shift(); wp = f.path[0] || goal; if (f.path.length === 1 && dist2(a.pos, wp) < 0.3) wp = goal; }
  moveDir(c, a, dirTo(a.pos, wp), Math.min(speed, o.exact ? speed : Math.max(1, d * 4)), dt, o.face);
  // stuck detection
  f.stuckT = (f.stuckT || 0) + dt;
  if (f.stuckT > 1) { const moved = f.stuckP ? dist2(f.stuckP, a.pos) : 9; f.stuck = moved < 0.25 ? (f.stuck || 0) + 1 : 0; f.stuckP = [...a.pos]; f.stuckT = 0; if (f.stuck) f.repath = 0; }
  return false;
}
function moveDir(c, a, dir, speed, dt, face) {
  a.speed = approach(a.speed, speed, AI.accelMps2 * dt * (speed < a.speed ? 1.5 : 1));
  const cur = a.moveDir; const k = Math.min(1, dt * 12);
  a.moveDir = flat(cur[0] + (dir[0] - cur[0]) * k, cur[2] + (dir[2] - cur[2]) * k); if (!a.moveDir[0] && !a.moveDir[2]) a.moveDir = dir;
  const hit = safeMove(c.g, a, a.moveDir[0] * a.speed * dt, a.moveDir[2] * a.speed * dt);
  if (hit?.edge) a.speed = 0;
  a.vel[0] = a.moveDir[0] * a.speed; a.vel[2] = a.moveDir[2] * a.speed;
  if (face === undefined) { if (a.speed > 0.3) a.yaw = dampAngle(a.yaw, Math.atan2(a.moveDir[0], a.moveDir[2]), AI.turnK, dt); }
  else a.yaw = dampAngle(a.yaw, face, AI.turnK, dt);
}
function halt(a, dt) { a.speed = approach(a.speed, 0, 30 * dt); a.vel[0] = a.vel[2] = 0; }

// ---------------------------------------------------------------- main update
export function updateFoe(c, a, dt) {
  const g = c.g, f = a.f;
  if (!a.alive) { updateDead(c, a, dt); return true; }
  if (f.ragOwn) { if (a.ragdoll === f.ragOwn) a.ragdoll = null; f.ragOwn = null; }
  if (f.puppet) return true;
  if (a.goal) { if (f.mv || f.tele) c.interrupt(a); return false; }
  if (f.stop > 0) return true;
  if (g.cine || f.passive || g.state !== 'play' && !(g.state === 'failed')) {
    if (f.mv || f.tele || f.token) c.interrupt(a);
    if (!f.passive || g.cine) halt(a, dt); else a.speed = 0;
    if (a.mode === 'ground' && !g.cine) fall(g, a, dt);
    return a.faceTarget === null || a.faceTarget === undefined;
  }
  if (a.mode === 'fixed' && !f.def.turret) return true;
  f.st += dt; f.t -= dt; f.age = (f.age || 0) + dt;
  for (const k of ['inv', 'open', 'flinchT', 'armor', 'dodgeCool', 'evadeCool']) if (f[k] > 0) f[k] -= dt;
  f.guardT += dt; f.stringT = (f.stringT || 0) + dt; f.seenT = c.onScreen(a) ? (f.seenT || 0) + dt : 0;
  if (f.stringT > 1.5) f.string = 0;
  if (f.guardMax && f.guardT > M.guardRegenDelaySec && f.state !== 'broken') f.guard = Math.min(f.guardMax, f.guard + M.guardRegenPerSec * dt);
  if (f.poise > 0) f.poise = Math.max(0, f.poise - M.poiseDecayPerSec * dt);
  if (f.arch.bulletDodge) updateStamina(c, a, dt);

  if (a.mode === 'ground') {
    const hit = (f.root && followRoot(g, a, dt)) || knockback(g, a, dt); if (hit) wallSlam(c, a, hit);
    if (!a.alive) return true;
    if (f.thrownBy) thrownSplash(c, a);
    if (!f.mv?.lifted && f.state !== 'leap') {
      const v = fall(g, a, dt, f.state === 'air' && !f.spiked ? M.juggleGravityMul : 1);
      if (v && f.state === 'air') landed(c, a, v);
      if (a.pos[1] < g.world.killY) { c.kill(a, f.lastSrc || g.player); return true; }
    }
  }
  if (f.thud > 0 && (f.thud -= dt) <= 0) { c.sfx('body_fall', a, { vol: 0.7 }); g.fx('land_dust', { pos: [...a.pos], scale: 0.6 }); }

  switch (f.state) {
    case 'hurt': halt(a, dt); if (f.st >= f.dur) { toIdle(c, a, 0.25); if (isDuelist(f) && a.team === 'foe') f.t = Math.min(f.t, 0.5); } return true;
    case 'broken': halt(a, dt); if (f.st > 0.7 && !ownAct(a)) a.base = 'stunned'; if (f.st >= f.dur) { f.guard = f.guardMax; a.base = f.stance; toIdle(c, a, 0.3); } return true;
    case 'held': halt(a, dt); if (f.st >= f.dur || !live(f.heldBy)) { f.heldBy = null; f.ghost = false; if (f.pair) { if (a.act === f.pair.act) a.stopAnim(); f.pair = null; } toIdle(c, a, 0.4); } return true;
    case 'air': a.speed = 0;
      // hold the airborne part of the clip for as long as the juggle lasts
      if (a.act?.clip === 'launched' && adaptive(g)) a.act.t = Math.min(a.act.t, 0.6);
      else if (a.act?.clip === 'launched' && authored(g)) a.act.t = Math.min(a.act.t, f.spiked ? M.airPoseSec * 2.4 : M.airPoseSec + 0.04 * Math.sin(f.st * 5));
      if (f.st > 4 || (a.grounded && f.st > 0.2)) landed(c, a, 5); return true;
    case 'down': halt(a, dt); if (f.st >= f.dur && a.grounded) { f.thrownBy = null; setState(a, 'getup', M.getUpSec); const quick = f.arch.role !== 'brawler' && f.arch.role !== 'gunner'; play(a, quick ? 'kip_up' : 'get_up', { dur: quick ? M.getUpSec : M.getUpSec * 1.5 }); if (!quick) f.dur = M.getUpSec * 1.5; } return true;
    case 'getup': halt(a, dt); if (f.st >= f.dur) { toIdle(c, a, 0.3); f.armor = f.arch.boss ? 0.8 : 0; if (isDuelist(f) && a.team === 'foe') rally(c, a); } return true;
    case 'evade': { const u = f.st / f.dur; if (f.evadeDir) safeMove(g, a, f.evadeDir[0] * 5 * (1 - u) * dt * 1.5, f.evadeDir[2] * 5 * (1 - u) * dt * 1.5); if (f.st >= f.dur) toIdle(c, a, 0.1); return true; }
    case 'grabbing': halt(a, dt); if (!live(f.grabbing) || f.grabbing.f.state !== 'grabbed') { a.base = f.stance; toIdle(c, a, 0.8); } return true;
    case 'recover': halt(a, dt); if (f.st >= f.dur) toIdle(c, a, 0); return true;
    case 'phase': halt(a, dt); if (f.st >= f.dur) { f.inv = 0; toIdle(c, a, 0.2); } return true;
    case 'yield': halt(a, dt); return true;
    case 'leap': updateLeap(c, a, dt); return true;
    case 'windup': updateWindup(c, a, dt); return true;
    case 'attack':
      if (f.tele && f.mv) f.tele.left = Math.max(0, f.mv.hits[0] - f.mv.t);
      updateMove(c, a, dt);
      if (!f.mv && f.state !== 'attack' && f.state === 'idle') afterAttack(c, a);
      else if (!f.mv && f.state === 'attack') toIdle(c, a, 0.5);
      return true;
    case 'bdodge': updateBulletDodge(c, a, dt); return true;
  }
  if (g.state !== 'play') { halt(a, dt); return true; }
  if (f.reel) { if (a.act !== f.reel) f.reel = null; else if (a.speed > 0.5) { a.stopAnim(); f.reel = f.root = null; } }

  const role = f.arch.role;
  if (role === 'civilian' || a.team === 'neutral' && !f.def.hostile) { updateCivilian(c, a, dt); return true; }
  f.think = (f.think || 0) - dt;
  if (f.think <= 0 || (f.target && !live(f.target))) { f.think = AI.thinkSec * g.rand.range(0.8, 1.2); f.target = chooseTarget(c, a); if (f.target) f.seen = g.world.clear(a.eye, f.target.f?.shelter ? eyeFrom(f.target) : f.target.chest); }
  const t = f.target;
  if (f.delay > 0) { f.delay -= dt; halt(a, dt); return true; }
  if (!live(t)) {
    c.dir.free(a); a.aim = null;
    if (role === 'ally' || a.team === 'hero') followLeader(c, a, dt); else { halt(a, dt); if (f.state !== 'idle') setState(a, 'idle'); }
    return true;
  }
  a.lookAt = t;
  if (role === 'chaser') updateChaser(c, a, t, dt);
  else if (role === 'agent') updateAgent(c, a, t, dt);
  else if (isGun(a.weapon)) updateGunner(c, a, t, dt);
  else updateBrawler(c, a, t, dt);
  return true;
}

function toIdle(c, a, wait) { const f = a.f; setState(a, 'idle'); f.t = Math.max(f.t, wait); if (a.base === 'stunned' || a.base === 'choke') a.base = f.stance; }

function landed(c, a, v) {
  const f = a.f; c.sfx('body_fall', a); c.g.fx('land_dust', { pos: [...a.pos], scale: f.spiked ? 1.4 : 0.8 });
  if (f.spiked) { c.g.fx('ground_crack', { pos: [...a.pos], scale: 0.5 }); c.g.shake(0.25); }
  f.spiked = false; f.juggle = 0; setState(a, 'down', M.downSec * 0.8);
  const held = ownAct(a) && a.act.clip === 'launched';
  if (!held || (authored(c.g) && !(adaptive(c.g) && a.act.t > 0.45))) play(a, 'knockdown', { hold: true, from: authored(c.g) ? 0.45 : 0.6 });
}
function thrownSplash(c, a) {
  const f = a.f; if (f.root ? f.root.t > f.root.meta.dur * 0.8 : Math.hypot(f.kv[0], f.kv[2]) < 2) { f.thrownBy = null; return; }
  for (const e of c.foes(f.thrownBy)) if (e !== a && targetable(e) && !e.f.puppet && dist2(e.pos, a.pos) < M.throwSplashM * 0.7) {
    const by = f.thrownBy, d = f.root ? f.root.to || [-Math.sin(a.yaw), 0, -Math.cos(a.yaw)] : flat(f.kv[0], f.kv[2]); f.thrownBy = null;
    c.damage(e, M.throwSplashDmg * (by.f?.perks?.melee || 1), by, { kind: 'melee', move: 'throw_hip', dir: d });
    if (live(e)) react(c, e, by, { react: 'down', knock: 6, tier: 'heavy', dmg: 20, breaks: false }, d, 30);
    c.sfx('punch_heavy', e); break;
  }
}

export function updateDead(c, a, dt) {
  const f = a.f, g = c.g; if (f.puppet) return;
  f.deadT = (f.deadT || 0) + dt; a.speed = 0;
  if (f.rag && f.deadT >= f.rag.at) startRagdoll(a);
  if (f.ragOwn) {
    // a script that animates or moves the body takes it back
    if (a.ragdoll !== f.ragOwn) f.ragOwn = null;
    else if (a.act !== f.ragAct || a.teleported !== f.ragTp || a.alive) { a.ragdoll = f.ragOwn = null; }
    else f.ragOwn.t += dt;
  }
  if (f.settled) return;
  if (a.mode === 'ground') {
    const hit = (f.root && followRoot(g, a, dt)) || knockback(g, a, dt); if (hit) wallSlam(c, a, hit);
    if (f.thrownBy) thrownSplash(c, a);
    fall(g, a, dt);
  }
  if (f.thud > 0 && (f.thud -= dt) <= 0) { c.sfx('body_fall', a, { vol: 0.8 }); g.fx('land_dust', { pos: [...a.pos], scale: 0.7 }); }
  if (f.deadT > 2.5 && a.grounded) f.settled = true;
  if (a.pos[1] < g.world.killY) { f.settled = true; a.visible = false; }
}

function chooseTarget(c, a) {
  const g = c.g, f = a.f;
  if (f.def.target) { const t = g.actor(f.def.target); if (live(t)) return t; }
  if (f.forceTarget && live(f.forceTarget)) return f.forceTarget;
  const list = c.foes(a).filter(e => e.visible && !e.f?.hidden && !e.f?.yielded);
  if (!list.length) { if (a.team === 'foe' && live(g.player) && g.player.f && !c.fighters.includes(g.player) && f.def.hunt !== false) return g.player; return null; }
  if (a.team === 'hero') {
    // allies take someone the player is not fighting
    const p = g.player, mine = p?.f?.target || p?.f?.lock;
    let best = null, bs = Infinity;
    for (const e of list) {
      if (e.f?.arch?.role === 'chaser' && !isGun(a.weapon)) continue;
      if (e.f?.state === 'held' && e.f.heldBy?.f?.hero) continue;
      let s = dist2(a.pos, e.pos) + (p ? Math.max(0, dist2(p.pos, e.pos) - AI.allyLeashM) * 2 : 0);
      if (e === mine) s += 8; if (e === f.target) s -= 3; if (e.f?.claimedBy && e.f.claimedBy !== a && live(e.f.claimedBy)) s += 6;
      if (e.hp <= Math.max(e.hpFloor, e.maxHp * AI.allyLeaveHpFrac) + 0.5 && !c.enc?.spec.alliesKill) s += 10;
      if (s < bs) { bs = s; best = e; }
    }
    if (best?.f) best.f.claimedBy = a; return best;
  }
  let best = null, bs = Infinity;
  for (const e of list) {
    let s = dist2(a.pos, e.pos);
    if (e.f?.hero) s -= f.arch.boss || f.arch.role === 'chaser' ? 100 : 6; else s += (1 - AI.allyAggroFrac) * 8 * ((f.index % 4) ? 1 : -0.6);
    if (e === f.target) s -= 2.5;
    if (s < bs) { bs = s; best = e; }
  }
  return best;
}

// ---------------------------------------------------------------- melee attackers
function ringSpot(c, a, t, r) {
  const f = a.f, g = c.g;
  f.orbitT = (f.orbitT || 0) - AI.thinkSec * 0.1;
  let an = yawTo(t.pos, a.pos) + (f.orbit || 0) * 0.5;
  // prefer the half in front of the camera so threats stay visible
  if (t === g.player && !f.arch.boss && g.cam.mode === 'follow') {
    const rel = wrap(an - g.cam.yaw), lim = 1.9;
    if (Math.abs(rel) > lim && !f.token) an = g.cam.yaw + Math.sign(rel) * lim;
  }
  let out = [...t.pos];
  for (const k of [1, 0.7, 0.45]) { const p = [t.pos[0] + Math.sin(an) * r * k, t.pos[1], t.pos[2] + Math.cos(an) * r * k]; const gr = safeGround(g, p[0], p[1], p[2]); if (gr && !g.world.collide([p[0], gr.y, p[2]], 0.3)) { out = [p[0], gr.y, p[2]]; break; } }
  return ringSpotFor(c, a, t, r, out);
}

function phaseDef(a) { return a.type === 'boss_smith' || a.f.arch.role === 'boss' ? SMITH_PHASES[Math.min(a.f.phase || 0, SMITH_PHASES.length - 1)] : null; }

function chooseAttack(c, a, t, d) {
  const g = c.g, f = a.f, A = f.arch, P = phaseDef(a);
  const heavies = f.def.heavies || P?.heavies || A.heavies, moves = f.def.moves || A.moves;
  const usable = heavies.filter(h => { const m = foeMove(h); if (m.grab && (!t.f?.hero || (f.grabCool || 0) > g.time)) return false; if (d > AI.engageM + 0.6) return (m.lunge || 0) >= d - 1; return !(m.clash); });
  if (d > AI.engageM + 0.6) return usable.length ? g.rand.pick(usable) : null;
  const hc = f.def.heavyChance ?? (A.role === 'brawler' ? 0.22 : A.boss ? 0.35 : 0.28) + (t.f?.blocking ? 0.35 : 0) + (f.phase || 0) * 0.08;
  if (usable.length && g.rand() < hc && f.lastAtk !== 'H') { f.lastAtk = 'H'; return g.rand.pick(usable); }
  f.lastAtk = 'L';
  let m = g.rand.pick(moves); if (m === f.lastMove && moves.length > 1) m = moves[(moves.indexOf(m) + 1) % moves.length];
  f.lastMove = m; return m;
}

export function beginAttack(c, a, t, id, o = {}) {
  const g = c.g, f = a.f, A = f.arch, P = phaseDef(a), m = foeMove(id);
  let wind = (m.heavy ? AI.windupHeavySec : AI.windupLightSec) * A.windup * (P?.windupMul || 1) * (t.f?.hero ? c.diff.windupMul : 0.7) * (f.def.windupMul || 1);
  if (o.chained) wind *= 0.62;
  if (t.f?.hero) wind = Math.max(wind, o.chained ? 0.26 : 0.36);
  if (m.grab) f.grabCool = g.time + 9;
  const contact = Math.min(0.22, wind * 0.4);
  f.pending = { id, m, t, contact, chained: o.chained };
  if (!o.chained) f.chainLeft = Math.max(0, Math.round(g.rand.range(0, (P?.combo || A.combo || 1) - 1 + 0.49)));
  if (m.heavy) f.chainLeft = 0;
  setState(a, 'windup', Math.max(0.05, wind - contact));
  f.tele = { kind: m.grab ? 'grab' : m.unblockable ? 'heavy' : 'light', unblockable: !!m.unblockable, target: t, left: wind, dur: wind, move: id, range: (m.lunge || 0) + 2, lunge: !!m.lunge };
  // skilled opponents commit to their attacks: trading blows into a wind-up does not stop it
  if ((A.boss && m.heavy) || f.rally > g.time || (t.f?.hero && isDuelist(f) && (A.punish || A.boss || m.heavy) && (f.def.block ?? A.block) > 0.3)) f.armor = Math.max(f.armor || 0, wind + 0.3);
  a.speed = 0;
  if (!o.chained || f.dur > 0.2) play(a, m.heavy ? 'windup_heavy' : 'windup_light', { dur: f.dur + 0.05, fade: 0.08 });
  if (m.clash && t === g.player) c.hintOnce('clash', 'He is leaping at you. Strike with {attack} to meet him in mid-air, or {dodge}.', 3);
  if (t === g.player) { c.sfx(m.unblockable ? 'riser' : 'cloth', a, { vol: m.unblockable ? 0.5 : 0.6, rate: m.unblockable ? 1.6 : 1 }); if (m.heavy) c.sfx('grunt', a, { vol: 0.7 }); }
  g.event('telegraph', { actor: a, target: t, kind: f.tele.kind, dur: wind, move: id });
  if (m.heavy && g.rand() < 0.3) c.bark(a, 'attack');
}

function updateWindup(c, a, dt) {
  const f = a.f, p = f.pending, t = p?.t;
  if (!p || !live(t)) { c.interrupt(a); return; }
  halt(a, dt);
  f.tele.left = Math.max(0, f.dur - f.st) + p.contact;
  a.yaw = turnTo(a.yaw, yawTo(a.pos, t.pos), 10 * dt);
  const d = dist2(a.pos, t.pos);
  if (!p.m.lunge && d > 1.3) safeMove(c.g, a, Math.sin(a.yaw) * 2.5 * dt, Math.cos(a.yaw) * 2.5 * dt);
  if (f.st < f.dur) return;
  const lunge = p.m.lunge || 0;
  const contact = lunge && d > 2.5 ? clamp(d / 16, 0.22, 0.5) : p.contact;
  const P = phaseDef(a);
  const mv = startMove(c, a, p.id, { def: p.m, target: t, contact, lungeLeft: lunge ? lunge + 1 : 1.0, lungeMps: lunge ? 20 : 7, power: P?.dmgMul || 1, track: !p.m.heavy || !!lunge, air: lunge && d > 2.5 ? 0.6 : 0 });
  mv.aimedAt = t; f.pending = null;
  if (p.m.clash) c.g.event('clash', { actor: a, target: t });
}

function afterAttack(c, a) {
  const f = a.f, t = f.target, A = f.arch;
  f.tele = null;
  if (f.chainLeft > 0 && live(t) && dist2(a.pos, t.pos) < 3 && t.f?.state !== 'down') {
    f.chainLeft--; const moves = f.def.moves || A.moves; let id = c.g.rand.pick(moves); if (id === f.lastMove) id = moves[(moves.indexOf(id) + 1) % moves.length]; f.lastMove = id;
    beginAttack(c, a, t, id, { chained: true }); return;
  }
  c.dir.free(a);
  const P = phaseDef(a);
  f.t = (f.def.gap ?? (a.team === 'hero' ? AI.allyGapSec : A.gap)) * (P?.gapMul || 1) * c.diff.gapMul * c.g.rand.range(0.7, 1.3) * (f.phase && !P ? 0.8 : 1);
  setState(a, 'recover', AI.recoverSec * (A.role === 'brawler' ? 1.2 : A.boss ? 0.8 : 1));
  f.open = Math.max(f.open || 0, A.role === 'duelist' || A.role === 'agent' || A.boss ? 0.45 : 0);
}

function updateBrawler(c, a, t, dt) {
  const g = c.g, f = a.f, A = f.arch, d = dist2(a.pos, t.pos), face = yawTo(a.pos, t.pos);
  const duel = A.role === 'duelist' || A.role === 'agent' || A.role === 'boss';
  // brawlers sprint through gunfire
  const speed = (f.def.speed || A.mps) * (f.phase ? 1.1 : 1) * (!duel && d > 4 && a.team === 'foe' && t.f?.hero && isGun(t.weapon) ? FF.rushMul : 1);
  if (a.base !== f.stance && !f.keepBase) a.base = f.stance;
  a.aim = null;
  if (f.def.hold || f.anchored) { halt(a, dt); a.yaw = dampAngle(a.yaw, face, 8, dt); if (f.t <= 0 && d < AI.engageM + 0.5 && c.dir.ask(a, 'melee', t)) beginAttack(c, a, t, chooseAttack(c, a, t, d)); return; }

  if (c.ring?.on) { const out = escapeSpot(c, a, t); if (out) { leapTo(c, a, out, { dur: 0.6, arc: 1.3 }); g.event('escape', { actor: a, target: t }); return; } }

  // Smith's signature: spring back, then meet the hero in mid-air
  if (A.role === 'boss' && t.f?.hero && !c.can(t, 'onehand')) {
    if (f.clashNext) { f.clashNext = false; f.inv = 0; if (d > 2.5 && c.dir.ask(a, 'melee', t)) { beginAttack(c, a, t, 'clash'); f.armor = 1.6; return; } }
    f.clashT ??= g.time + AI.clashFirstSec;
    if (g.time > f.clashT && d < 3.5 && a.grounded && (f.def.heavies || phaseDef(a)?.heavies || []).includes('clash')) {
      f.clashT = g.time + AI.clashGapSec;
      const away = dirTo(t.pos, a.pos), y0 = Math.atan2(away[0], away[2]);
      for (const o of [0, 0.5, -0.5, 1, -1]) {
        const q = [t.pos[0] + Math.sin(y0 + o) * AI.clashBackM, t.pos[1], t.pos[2] + Math.cos(y0 + o) * AI.clashBackM];
        if (!g.world.walkable(a.pos, q, 0.4) || g.world.ceiling(q[0], q[1] + 0.5, q[2]) < q[1] + 3 || (c.ring?.on && c.ring.at(q[0], q[2]) < 1)) continue;
        c.dir.free(a); leapTo(c, a, q, { dur: 0.5, arc: 0.8 }); a.yaw = yawTo(q, t.pos); f.clashNext = true; f.inv = 0.6; g.fx('land_dust', { pos: [...a.pos] }); return;
      }
      f.clashT = g.time + 4;
    }
  }
  if (A.boss && c.can(t, 'onehand')) {
    // he keeps swinging, if only to be turned aside
    f.t = Math.min(f.t, TUNE.one.bossGapSec);
    if (f.t <= 0 && d < 7 && c.dir.ask(a, 'melee', t)) f.token = 'melee';
    if (f.token && d < AI.engageM + 0.4) { beginAttack(c, a, t, g.rand.pick(f.def.moves || A.moves)); f.armor = 1.2; f.chainLeft = 1; return; }
  }

  // punish a whiffed or sloppy hero
  if (A.punish && t.f?.whiff > 0 && d < 3 && f.t < 1) f.t = 0;

  if (f.t <= 0 || f.token) {
    const maxL = Math.max(0, ...(f.def.heavies || phaseDef(a)?.heavies || A.heavies).map(h => foeMove(h).lunge || 0));
    if (!f.token && d < Math.max(!duel && a.team === 'foe' && isGun(t.weapon) ? FF.rushM : 7, maxL) && Math.abs(t.pos[1] - a.pos[1]) < 2) {
      f.waitT = (f.waitT || 0) + dt;
      if (c.dir.ask(a, 'melee', t)) { f.closing = 0; f.wantLunge = d > 3.5 && maxL >= d && g.rand() < (A.boss ? 0.7 : 0.4); if (!t.f?.hero) f.token = 'free'; }
    }
    if (f.token) {
      f.closing = (f.closing || 0) + dt;
      if (d <= AI.engageM || (f.wantLunge && f.seen !== false)) {
        const id = chooseAttack(c, a, t, d); f.wantLunge = false;
        if (id) { beginAttack(c, a, t, id); return; }
      }
      if (f.closing > AI.stuckSec * 1.6) { c.dir.free(a); f.t = 0.8; if ((f.stuck || 0) > 1 || Math.abs(t.pos[1] - a.pos[1]) > 1.5) unstick(c, a, t); return; }
      steer(c, a, t.pos, speed * 1.1, dt, { within: 1.2 }); return;
    }
  }
  // waiting: hold a place on the ring
  const r = (duel ? AI.duelRingM + 0.4 : AI.ringM) + (f.ringJ || 0) + (a.team === 'hero' ? -1 : 0);
  f.orbitT = (f.orbitT ?? 0) - dt;
  if (f.orbitT <= 0) {
    f.orbitT = g.rand.range(1.2, 3); f.orbit = g.rand.pick([-1, 0, 1, 1, -1]) * (duel ? 0.8 : 0.6);
    if (!duel && d < 6 && g.rand() < AI.tauntChance * 0.4 && !a.act) { play(a, g.rand.pick(['taunt', 'come_on', 'beckon'])); c.bark(a, 'taunt'); }
    else if (duel && f.age > 3 && g.rand() < 0.12 && !a.act && d > 2.5) { play(a, a.cast === 'morpheus' ? 'come_on' : 'taunt'); c.bark(a, 'taunt'); }
  }
  if (d > r + 2.5) { steer(c, a, t.pos, speed, dt, { within: r }); if ((f.stuck || 0) > AI.stuckSec) unstick(c, a, t); return; }
  if ((f.slotT = (f.slotT || 0) - dt) <= 0 || !f.slot) { f.slotT = 0.3; f.slot = ringSpot(c, a, t, duel && f.orbit === 0 ? r - 0.5 : r); }
  if (dist2(a.pos, f.slot) > 0.35 && !(ownAct(a) && !a.act.upper)) moveDir(c, a, dirTo(a.pos, f.slot), AI.strafeMps * (duel ? 1.1 : 1.2) * (d > r + 1 ? 1.8 : 1), dt, face);
  else { halt(a, dt); a.yaw = dampAngle(a.yaw, face, AI.turnK, dt); }
}

// A fighter that cannot path to its target leaps or relocates so a fight can always finish.
function unstick(c, a, t) {
  const f = a.f, g = c.g; f.stuck = 0;
  const A = f.arch, superhuman = A.role === 'agent' || A.role === 'boss' || A.role === 'chaser' || A.role === 'duelist' || f.def.leap;
  const d = dirTo(t.pos, a.pos), spot = clearSpot(g, [t.pos[0] + d[0] * 2, t.pos[1], t.pos[2] + d[2] * 2]);
  if (superhuman) return leapTo(c, a, spot);
  f.unstuck = (f.unstuck || 0) + 1;
  if (f.unstuck >= 3 && (g.auto || !c.onScreen(a))) { a.place(spot); f.unstuck = 0; f.path = null; f.goalP = null; }
}
export function leapTo(c, a, to, o = {}) {
  const f = a.f, d = dist(a.pos, to); c.interrupt(a);
  f.leap = { from: [...a.pos], to: [...to], dur: o.dur || clamp(d / 16, 0.5, 1.3), arc: o.arc ?? Math.max(1.5, d * 0.25) };
  setState(a, 'leap', f.leap.dur); a.yaw = yawTo(a.pos, to); a.grounded = false;
  play(a, 'leap', { dur: f.leap.dur }); c.sfx('jump', a); c.sfx('whoosh_heavy', a, { vol: 0.6 });
}
function updateLeap(c, a, dt) {
  const f = a.f, L = f.leap, u = clamp(f.st / L.dur, 0, 1);
  for (let i = 0; i < 3; i++) a.pos[i] = L.from[i] + (L.to[i] - L.from[i]) * u;
  a.pos[1] += L.arc * 4 * u * (1 - u);
  if (u >= 1) { a.grounded = true; a.vel = [0, 0, 0]; f.leap = null; f.ghost = false; f.slot = null; f.path = null; f.goalP = null; c.g.fx('land_dust', { pos: [...a.pos] }); c.sfx('land', a); toIdle(c, a, 0.3); if (f.clashNext) { f.t = 0; c.dir.gap = 0; } }
}

// Defence against an incoming hero strike. Returns 'evade' | 'block' | null.
export function defend(c, e, src, m) {
  const g = c.g, f = e.f, A = f.arch; if (!A || f.passive || g.cine) return null;
  const skilled = isDuelist(f) && e.team === 'foe' && (f.def.block ?? A.block) > 0;
  if (skilled && !(f.open > 0)) {
    if (f.state === 'getup') return 'evade';
    if (f.rally > g.time && (f.state === 'idle' || f.state === 'windup')) return f.guardMax && f.state === 'idle' ? 'block' : null;
    if (f.state === 'hurt') {
      const lim = (A.punish || A.boss ? M.duelStringMax : M.duelStringMaxEasy) + (g.difficulty === 0 ? 2 : 0);
      if ((f.string || 0) >= lim) {
        f.string = 0; rally(c, e);
        if (A.evade && g.rand() < 0.5) return evade(c, e, src);
        c.interrupt(e); setState(e, 'idle'); return f.guardMax ? 'block' : null;
      }
      return null;
    }
  }
  if (['hurt', 'broken', 'down', 'air', 'held', 'getup', 'recover', 'yield'].includes(f.state) && !(f.state === 'hurt' && A.punish)) {
    return null;
  }
  // the same cold heavy again and again is read and answered
  if (skilled && m.heavy && src.f.mv?.o.opener && (src.f.repeat || 0) >= M.repeatReadAt && g.difficulty > 0 && !(f.open > 0) && (f.state === 'idle' || f.state === 'recover')) {
    rally(c, e); if (A.evade || g.rand() < 0.5) return evade(c, e, src);
    c.interrupt(e); setState(e, 'idle'); return f.guardMax ? 'block' : null;
  }
  if (f.open > 0) return null;
  if (f.state === 'phase') return 'evade';
  if (f.state === 'evade') return 'evade';
  const duel = A.role === 'duelist' || A.role === 'agent' || A.role === 'boss';
  // duelists slip out of long strings
  if (f.state === 'hurt') {
    const lim = A.boss ? 4 : 5;
    if ((f.string || 0) >= lim && !m.heavy) { f.string = 0; if (g.rand() < 0.5) return evade(c, e, src); f.t = 0; c.interrupt(e); setState(e, 'idle'); return f.guardMax ? 'block' : null; }
    if ((f.string || 0) >= lim + 2) { f.string = 0; return evade(c, e, src); }
    return null;
  }
  if (f.state === 'attack' || (f.state === 'windup' && !duel)) return null;
  if (f.state === 'windup') return null;
  if (Math.abs(wrap(yawTo(e.pos, src.pos) - e.yaw)) > 1.9) return null;     // caught from behind
  const tired = f.tired > 0 ? 0.4 : 1;
  if (A.evade && !(f.evadeCool > 0) && g.rand() < A.evade * tired * (m.heavy ? 1.5 : 0.7)) return evade(c, e, src);
  let p = (f.def.block ?? A.block) * tired;
  if (!p || !f.guardMax) return null;
  if (f.blocking > 0) p = 1;
  if ((src.f.repeat || 0) > 3 && duel) p += 0.25;                             // reads repeated strings
  if (m.unblockLow && !A.boss) p *= 0.4;
  if (g.difficulty === 0) p *= 0.7;
  if (g.rand() < p) { f.guardHold = 0.6; if (duel && A.punish && (f.blocks || 0) >= 3) { f.blocks = 0; f.t = Math.min(f.t, 0.15); } return 'block'; }
  return null;
}
// A skilled opponent who has taken enough resets and answers at once.
function rally(c, e) { const f = e.f; f.rally = c.g.time + M.duelRiseArmorSec; f.armor = Math.max(f.armor || 0, M.duelRiseArmorSec); f.t = Math.min(f.t, M.duelCounterGapSec); f.string = 0; f.poise = 0; c.dir.gap = Math.min(c.dir.gap, 0); }
function evade(c, e, src) {
  const g = c.g, f = e.f; c.interrupt(e);
  const d = dirTo(src.pos, e.pos), s = g.rand() < 0.5 ? 1 : -1, back = g.rand() < 0.4;
  const side = [-d[2] * s, 0, d[0] * s], other = [d[2] * s, 0, -d[0] * s];
  f.evadeDir = bestWay(c, e, back ? [d, side, other] : [side, other, d], 1.5); f.evadeCool = 1.5;
  const isBack = f.evadeDir === d;
  setState(e, 'evade', 0.4); e.yaw = yawTo(e.pos, src.pos);
  // moving along (-d.z, d.x)*s ...
  const right = [-Math.cos(e.yaw), 0, Math.sin(e.yaw)], rs = right[0] * f.evadeDir[0] + right[2] * f.evadeDir[2];
  play(e, isBack ? 'dodge_back' : rs > 0 ? 'dodge_r' : 'dodge_l', { dur: 0.45 });
  c.sfx('whoosh', e, { vol: 0.6 }); g.event('evade', { actor: e, src });
  f.t = Math.min(f.t, 0.3);
  return 'evade';
}

// ---------------------------------------------------------------- gunners
const runClip = a => { const k = gunOf(a.weapon).cls; return k === 'rifle' ? 'rifle_run' : k === 'pistol' || !authored(a.g) ? 'pistol_run' : idleClip(a.weapon, a); };
function updateGunner(c, a, t, dt) {
  const g = c.g, f = a.f, A = f.arch, d = dist2(a.pos, t.pos), face = yawTo(a.pos, t.pos), H = gunOf(a.weapon), W = WEAPONS[a.weapon];
  const [r0, r1] = f.range || A.range, speed = f.def.speed || A.mps;
  const anchored = f.def.hold || f.def.turret || f.anchored, trade = trading(a, t);
  if (trade && !f.traded) { f.traded = true; if (f.def.wait === undefined) f.t = Math.min(f.t, FF.waitSec + g.rand() * FF.waitJitterSec); if (c.dir.rgap > FF.openGapSec) c.dir.rgap = FF.openGapSec; }

  // close quarters
  if (d < 1.9 && !anchored && f.state !== 'burst' && Math.abs(t.pos[1] - a.pos[1]) < 1.5) {
    if (f.t <= 0.6 && c.dir.ask(a, 'melee', t)) { a.crouch = false; a.aim = null; f.cover = null; beginAttack(c, a, t, g.rand.pick(A.meleeMoves || ['pistol_whip', 'kick_front'])); return; }
  }

  if (f.state === 'aim' || f.state === 'burst') {
    if (A.advance && d > r0 && !anchored) moveDir(c, a, dirTo(a.pos, t.pos), speed * 0.5, dt, face);
    else if (f.strafe && !anchored && !f.cover) { const to = dirTo(a.pos, t.pos); moveDir(c, a, [-to[2] * f.strafe, 0, to[0] * f.strafe], FF.strafeMps, dt, face); }
    else { halt(a, dt); a.yaw = dampAngle(a.yaw, face, 12, dt); }
    a.base = aimClip(a.weapon, a); a.crouch = false;
    const dy = t.chest[1] - a.eye[1]; a.aim = { yaw: face, pitch: Math.atan2(dy, Math.max(d, 0.5)), w: 1 };
    if (f.state === 'aim') {
      if (f.tele) f.tele.left = Math.max(0, f.dur - f.st);
      if (f.st >= f.dur) { f.tele = null; setState(a, 'burst'); f.left = f.burstN || H.burst; f.shotT = 0; }
      return;
    }
    f.shotT -= dt;
    if (f.shotT <= 0) {
      if (!g.world.clear(a.eye, t.f?.shelter ? eyeFrom(t) : t.chest) && !f.suppress) f.left = 0;
      else { fireAt(c, a, t, f.suppress && g.rand() < 0.7 ? { hit: false } : {}); f.left--; f.mag = (f.mag ?? W.mag) - 1; f.shotT = H.burstGapSec * (a.team === 'hero' ? 1.3 : 1); }
    }
    if (f.left <= 0) {
      c.dir.free(a); f.suppress = false;
      f.t = (f.def.gap ?? AI.burstGapSec * (A.role === 'agent' ? 0.8 : trade ? FF.gapMul : 1)) * c.diff.gapMul * g.rand.range(0.7, 1.4);
      setState(a, 'idle'); f.peek = 0;
      if (f.mag <= 0 || (g.rand() < 0.15 && f.cover)) { f.mag = Math.min(W.mag, 12); setState(a, 'reload', 1.5); reloadClip(a, 1.4); c.sfx('reload', a, { vol: 0.5 }); if (g.rand() < 0.5) c.bark(a, 'reload'); }
    }
    return;
  }
  if (f.state === 'reload') { halt(a, dt); a.aim = null; if (f.cover?.low) a.crouch = true; if (f.st >= f.dur) setState(a, 'idle'); return; }

  // choose a position
  f.coverT = (f.coverT || 0) - dt;
  if (t.f?.shelter?.age > TUNE.cover.campSec && !f.flanking && f.coverT > 1 && !A.advance && f.campSeen !== t.f.shelter) { f.campSeen = t.f.shelter; f.coverT = g.rand() * 1.5; }
  if (!anchored && (f.coverT <= 0)) {
    f.flanking = false;
    f.coverT = AI.coverHoldSec * g.rand.range(0.7, 1.4);
    const exposed = f.cover && (() => { const to = dirTo(f.cover.pos, t.pos); return -(to[0] * f.cover.n[0] + to[2] * f.cover.n[2]) < 0.3 || dist2(f.cover.pos, t.pos) < r0 * 0.6; })();
    // a hero who stays put behind one piece of cover gets flanked
    const camped = t.f?.shelter && t.f.shelter.age > TUNE.cover.campSec && shields(t, a.pos);
    const flank = (A.flank && g.rand() < A.flank) || (camped && !A.advance && g.rand() < TUNE.cover.campFlankFrac);
    if (f.cover && (exposed || f.cover.col.off || g.rand() < 0.3 || flank && (camped || g.rand() < 0.5))) { f.lastCover = f.cover; f.cover = null; }
    if (!f.cover && !A.advance && !(camped && flank && g.rand() < 0.5) && g.rand() < (f.def.cover ?? A.cover ?? 0)) {
      // in a firefight the first burst comes before a long run to cover
      f.cover = c.dir.findCover(a, t, trade && !f.volley && f.seen && !camped ? { max: FF.coverFirstM } : flank ? { flank: dirTo(t.pos, a.pos), max: AI.coverSearchM * 1.3 } : trade && f.seen ? { max: FF.coverLaterM } : {});
      if (f.cover && flank) { c.bark(a, 'flank'); g.event('flank', { actor: a }); }
    }
    if (!f.cover) {
      f.spot = null;
      if (camped && flank) {
        // come around the nearer end of the hero's cover
        const C = t.f.shelter, side = (a.pos[0] - C.pos[0]) * C.t[0] + (a.pos[2] - C.pos[2]) * C.t[2] >= 0 ? 1 : -1, base = Math.atan2(-C.n[0], -C.n[2]);
        for (const s of [side, -side]) for (const k of [1.7, 2.1, 1.4]) {
          if (f.spot) break;
          const an = base - s * k, rr = Math.max(5, r0 + 1), p = [t.pos[0] + Math.sin(an) * rr, t.pos[1], t.pos[2] + Math.cos(an) * rr], gr = safeGround(g, p[0], p[1], p[2], 3);
          if (!gr) continue; p[1] = gr.y;
          if (!g.world.collide([...p], 0.35) && g.world.clear([p[0], p[1] + 1.6, p[2]], eyeFrom(t))) { f.spot = p; f.flanking = true; f.coverT = 6; g.event('flank', { actor: a }); }
        }
      }
      if (f.flanking) { /* on the way */ }
      else if (trade && !f.volley && f.seen && !camped && d < r1 * 1.5) f.coverT = 1.5;
      else if (d > r1 || d < r0 || !f.seen || flank || g.rand() < 0.35) {
        const want = g.rand.range(r0, r1) * (A.advance ? 0.6 : 0.85);
        let an = yawTo(t.pos, a.pos) + (flank ? (g.rand() < 0.5 ? -1 : 1) * 1.1 : g.rand.range(-0.5, 0.5));
        for (let i = 0; i < 6; i++, an += 0.9) {
          const p = [t.pos[0] + Math.sin(an) * want, a.pos[1], t.pos[2] + Math.cos(an) * want], gr = safeGround(g, p[0], Math.max(p[1], t.pos[1]), p[2], 3);
          if (!gr) continue; p[1] = gr.y;
          if (!g.world.collide([...p], 0.35) && g.world.clear([p[0], p[1] + 1.6, p[2]], t.f?.shelter ? eyeFrom(t) : t.chest) && !(camped && i < 4 && shields(t, p))) { f.spot = p; break; }
        }
        if (!f.spot && !f.seen) f.spot = [...t.pos];
      }
    }
  }
  if (f.cover && d < Math.max(r0 * 0.5, Math.min(AI.retreatM, r0))) { f.lastCover = f.cover; f.cover = null; f.coverT = 1; }

  const goal = f.cover ? f.cover.pos : f.spot;
  let moving = false;
  if (goal && !anchored && dist2(a.pos, goal) > 0.4) {
    const gd = dist2(a.pos, goal);
    // stop advancing on the target once in range with sight
    if (!f.cover && !f.flanking && f.seen && d < r1 && d > r0 && f.t <= 0 && gd > 3 && !A.advance) f.spot = null;
    else {
      moving = true; a.crouch = false;
      const run = gd > 4;
      a.base = run ? runClip(a) : aimClip(a.weapon, a);
      steer(c, a, goal, run ? speed : speed * 0.55, dt, run ? {} : { face });
      if ((f.stuck || 0) > 2) { f.stuck = 0; f.lastCover = f.cover; f.cover = null; f.spot = null; f.coverT = 2; }
    }
  } else if (!f.cover && !anchored && !f.flanking && (d > r1 * 1.2 || (!f.seen && !goal))) { moving = true; a.base = runClip(a); steer(c, a, t.pos, speed, dt, { within: r0 }); if ((f.stuck || 0) > AI.stuckSec) unstick(c, a, t); }
  if (moving) { a.aim = null; if (!(A.advance && f.seen && d < r1)) return; }
  else { halt(a, dt); a.yaw = dampAngle(a.yaw, face, AI.turnK, dt); f.spot = null; }

  const inCover = f.cover && !moving;
  if (inCover) { a.crouch = f.cover.low; a.base = f.cover.low ? 'cover_idle' : idleClip(a.weapon, a); }
  else if (!moving) { a.crouch = false; a.base = aimClip(a.weapon, a); }
  a.aim = inCover ? null : { yaw: face, pitch: 0, w: 0.8 };

  if (f.t <= 0 && d < Math.min(AI.sightM, Math.max(r1 * 2, 30))) {
    const sees = f.seen || (inCover && g.world.clear([a.pos[0], a.pos[1] + 1.65, a.pos[2]], t.f?.shelter ? eyeFrom(t) : t.chest));
    if (!sees) {
      if (inCover && !f.cover.low) { // step out sideways from tall cover
        const side = [-f.cover.n[2], 0, f.cover.n[0]];
        for (const s of [1, -1]) for (const k of [1, 1.8]) { const p = [a.pos[0] + side[0] * s * k, a.pos[1], a.pos[2] + side[2] * s * k]; if (g.world.walkable(a.pos, p) && g.world.clear([p[0], p[1] + 1.6, p[2]], t.chest)) { f.hide = f.cover; f.lastCover = f.cover; f.cover = null; f.spot = p; f.coverT = AI.peekSec * 1.4; return; } }
        f.lastCover = f.cover; f.cover = null; f.coverT = 0;
      }
      f.t = 0.4; return;
    }
    f.waitT = (f.waitT || 0) + dt;
    // most gunners hold fire at a ducked hero; some keep their head down
    if (t.f?.shelter && !t.f.shelter.peek && shields(t, a.pos) && !A.suppress && g.rand() > TUNE.cover.suppressFrac * (t.f.shelter.age < 3 ? 1 : 0.5)) { f.t = g.rand.range(0.6, 1.2); return; }
    if (c.dir.ask(a, 'ranged', t)) startAim(c, a, t);
  }
}

export function startAim(c, a, t, o = {}) {
  const f = a.f, A = f.arch, H = gunOf(a.weapon);
  let dur = (o.dur ?? AI.aimSec) * (t.f?.hero ? c.diff.windupMul : 0.6) * (H.heavy ? 1.25 : 1);
  f.strafe = 0;
  if (trading(a, t) && o.dur === undefined) {
    dur = Math.max(FF.minAimSec, dur * FF.aimMul);
    if (!f.cover && !A.advance && c.g.rand() < 0.5) { const s = c.g.rand() < 0.5 ? 1 : -1, to = dirTo(a.pos, t.pos); if (c.g.world.walkable(a.pos, [a.pos[0] - to[2] * s * 2, a.pos[1], a.pos[2] + to[0] * s * 2])) f.strafe = s; }
  }
  setState(a, 'aim', dur); a.crouch = false;
  f.suppress = !!A.suppress && !o.n && c.g.rand() < 0.3;
  f.burstN = o.n || (f.suppress ? H.burst * 2 : Math.max(1, Math.round(H.burst * c.g.rand.range(0.7, 1.2))));
  if (f.mag === undefined) f.mag = Math.min(WEAPONS[a.weapon].mag, 12);
  f.tele = { kind: 'shot', target: t, left: dur, dur, unblockable: true };
  c.g.event('telegraph', { actor: a, target: t, kind: 'shot', dur });
  if (t === c.g.player && H.heavy) c.sfx('cock', a, { vol: 0.6 });
  if (c.g.rand() < 0.12) c.bark(a, 'attack');
}

// ---------------------------------------------------------------- agents
function updateStamina(c, a, dt) {
  const f = a.f;
  if (f.tired > 0) { f.tired -= dt; if (f.tired <= 0) { f.stam = f.stamMax; f.tired = 0; } }
  else if (f.state !== 'bdodge') f.stam = Math.min(f.stamMax, f.stam + AI.agentTireRegenPerSec * dt * 0.5);
}
// True when the round is dodged.
export function dodgeBullet(c, e, src, r) {
  const f = e.f, A = f.arch, g = c.g; if (!A) return false;
  if (f.def.bulletDodge === false || !(A.bulletDodge || f.def.bulletDodge)) return false;
  if (f.noDodge || f.tired > 0 || f.passive) return false;
  if (['hurt', 'broken', 'down', 'air', 'held', 'getup', 'grabbing'].includes(f.state)) return false;
  if (r.weapon === 'lightning_rifle') return false;
  const d = src ? dist2(src.pos, e.pos) : 99;
  if (d < AI.agentCloseM && r.weapon !== 'minigun') return false;                       // point blank
  if (f.state === 'attack' && f.mv && f.mv.hi > 0) return false;
  // wear accrues with time under fire, so a fast gun is not an instant answer
  const cost = clamp(60 / (WEAPONS[r.weapon]?.rpm || 300) * AI.agentWearPerSec, 0.12, 1.5);
  f.stam -= cost * (g.difficulty === 0 ? 1.5 : 1);
  if (f.state !== 'bdodge') {
    c.interrupt(e); setState(e, 'bdodge', AI.agentDodgeSec); f.flipT = 0; a0(e);
    g.event('bulletDodge', { actor: e, src });
    if (src === g.player) { c.count('dodgedBy'); c.hintOnce('agentdodge', 'Agents slip past gunfire. Keep shooting to wear them down, or close in and fight hand to hand.'); }
  }
  f.dur = Math.max(f.dur, f.st + 0.45); f.dodgeSrc = src;
  if (f.stam <= 0) {
    f.tired = AI.agentTireSec * (g.difficulty === 2 ? 0.75 : 1); setState(e, 'recover', 0.9); f.open = 1.2; e.effect('ghost', 0);
    play(e, 'stagger', { speed: 1.1 }); g.event('worn', { actor: e, src });
    if (src === g.player) { c.callout('Worn down', 'break'); c.count('worn'); }
  }
  return true;
}
const a0 = e => { e.speed = 0; e.aim = null; };
function updateBulletDodge(c, a, dt) {
  const f = a.f, g = c.g; f.flipT -= dt;
  if (live(f.dodgeSrc)) a.yaw = yawTo(a.pos, f.dodgeSrc.pos);
  if (f.flipT <= 0) {
    f.flipT = 0.32; f.dn = (f.dn || 0) + 1;
    play(a, ['agent_dodge', 'sway', 'agent_dodge', 'dodge_l', 'sway', 'dodge_r'][f.dn % 6], { speed: 1.8, fade: 0.05 });
    a.effect('ghost', 0.7); c.sfx('whoosh', a, { vol: 0.5, rate: 1.4 });
    const s = f.dn % 2 ? 1 : -1; f.kv = [-Math.cos(a.yaw) * 2.2 * s, 0, Math.sin(a.yaw) * 2.2 * s];
  }
  if (f.st >= Math.min(f.dur, 4)) { a.effect('ghost', 0); toIdle(c, a, 0.2); }
}

function updateAgent(c, a, t, dt) {
  const g = c.g, f = a.f, d = dist2(a.pos, t.pos);
  f.modeT = (f.modeT ?? 0) - dt;
  const armed = isGun(a.weapon);
  if (!f.mode || f.modeT <= 0) {
    const prev = f.mode;
    let mode = f.def.style || (!armed ? 'melee' : d < 4.5 ? 'melee' : isGun(t.weapon) ? (g.rand() < 0.65 ? 'gun' : 'melee') : (d > 9 && g.rand() < 0.6 ? 'gun' : 'melee'));
    if (!armed) mode = 'melee';
    if (f.phase > 0 && !f.def.style && g.rand() < 0.6) mode = 'melee';
    f.mode = mode; f.modeT = g.rand.range(3.5, 6);
    if (prev !== mode) { c.dir.free(a); if (f.state === 'aim' || f.state === 'burst') { setState(a, 'idle'); f.tele = null; } showGun(c, a, mode === 'gun'); }
  }
  if (f.mode === 'gun' && d < 3.5 && !f.def.style && f.state === 'idle') { f.mode = 'melee'; f.modeT = 5; c.dir.free(a); showGun(c, a, false); }
  if (f.mode === 'gun' && armed) updateGunner(c, a, t, dt);
  else {
    if (d > 14 && f.t <= 0 && !(f.leapCool > g.time) && a.grounded) { f.leapCool = g.time + 6; const k = dirTo(t.pos, a.pos); leapTo(c, a, clearSpot(g, [t.pos[0] + k[0] * 2.5, t.pos[1], t.pos[2] + k[2] * 2.5])); return; }
    updateBrawler(c, a, t, dt);
  }
}
function showGun(c, a, on) {
  if (!isGun(a.weapon)) return; const m = a.weapon.replace('dual_', '');
  a.hold(on ? m : null, 'handR'); if (a.weapon.startsWith('dual_')) a.hold(on ? m : null, 'handL');
  a.f.holstered = !on; if (on) c.sfx('cock', a, { vol: 0.4 });
}

// ---------------------------------------------------------------- phases
export function checkPhase(c, a) {
  const f = a.f, ph = f.phases; if (!ph || !a.alive) return;
  const i = f.phase || 0; if (i >= ph.length) return;
  const at = typeof ph[i] === 'number' ? ph[i] : ph[i].at;
  if (a.hp > a.maxHp * at + 1e-6) return;
  f.phase = i + 1;
  const g = c.g, P = phaseDef(a), custom = typeof ph[i] === 'object' ? ph[i] : {};
  if (f.grabbing) { const h = f.grabbing; c.interrupt(h); }
  c.interrupt(a);
  if (!a.grounded) { a.vel[1] = 0; }
  setState(a, 'phase', custom.dur ?? 1.4); f.inv = custom.dur ?? 1.4; f.guard = f.guardMax; f.tired = 0; f.stam = f.stamMax; f.kv = [0, 0, 0];
  a.base = f.stance;
  if (custom.weapon) c.arm(a, custom.weapon);
  Object.assign(f, custom.set || {});
  play(a, custom.clip || (a.cast === 'morpheus' ? 'come_on' : f.phase > 1 ? 'power_up' : 'wipe_blood'), { dur: 1.3 });
  g.fx('shockwave', { pos: [...a.pos], scale: 0.8 }); c.sfx('boom_low', a, { vol: 0.8 }); g.shake(0.35);
  for (const h of c.foes(a)) if (h.f?.hero && !h.invulnerable && dist2(h.pos, a.pos) < 3.5) { const d = dirTo(a.pos, h.pos); c.interrupt(h); h.f.kv = [d[0] * 9, 0, d[2] * 9]; shapeKnock(c, h); }
  if (P?.unmask && a.cast === 'smith' && f.def.costumeShift !== false) { a.glasses = false; if (P.blood) a.effect('blood', P.blood); }
  a.emote(a.cast === 'morpheus' ? 'focus' : 'rage', 0.8);
  c.bark(a, 'phase', true);
  g.event('phase', { actor: a, phase: f.phase, name: custom.name || P?.name || '' });
  if (g.ui.boss?.actor === a) g.ui.boss.phase = f.phase;
  custom.start?.(g, a, c.enc); f.def.onPhase?.(g, a, f.phase);
}

// ---------------------------------------------------------------- allies, civilians, chasers
function followLeader(c, a, dt) {
  const L = c.g.player, f = a.f; if (!live(L) || f.def.hold) { halt(a, dt); return; }
  a.lookAt = null;
  const d = dist2(a.pos, L.pos);
  if (d > 30) { a.place(clearSpot(c.g, L.at(1.2, 0, -1.5))); return; }
  if (d > AI.allyFollowM) { a.base = isGun(a.weapon) ? idleClip(a.weapon, a) : 'idle'; steer(c, a, L.at((f.index % 2 ? 1.5 : -1.5), 0, -1.5), d > 8 ? 6.5 : Math.max(2, L.speed), dt, { within: 1 }); }
  else { halt(a, dt); a.base = f.stance; }
}

function updateCivilian(c, a, dt) {
  const g = c.g, f = a.f;
  if (!f.panic) {
    const danger = c.alarmAt && dist2(c.alarmAt, a.pos) < AI.panicM ? c.alarmAt : null;
    const near = danger || (c.enc && f.def.calm !== true && c.fighters.some(e => live(e) && e.team === 'foe' && dist2(e.pos, a.pos) < 10) ? (c.nearest(a, 12)?.pos || g.player?.pos) : null);
    if (!near || f.def.calm) { halt(a, dt); return; }
    panic(c, a, near);
  }
  f.panicT += dt;
  if (f.cower) { halt(a, dt); a.base = 'cower'; if (f.panicT > 6 && !f.def.cower && g.rand() < dt) { f.cower = false; f.fleeTo = null; } return; }
  if (!f.fleeTo) {
    const away = f.def.fleeTo ? g.where(f.def.fleeTo).pos : null;
    if (away) f.fleeTo = [...away];
    else {
      const base = yawTo(f.panic, a.pos);
      for (let i = 0; i < 8; i++) { const an = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.6; for (const r of [AI.fleeM, 12, 6]) { const p = [a.pos[0] + Math.sin(an) * r, a.pos[1], a.pos[2] + Math.cos(an) * r]; if (g.world.walkable(a.pos, p, 0.3)) { f.fleeTo = p; break; } } if (f.fleeTo) break; }
      if (!f.fleeTo) { f.cower = true; return; }
    }
  }
  a.base = 'idle'; a.lookAt = null;
  if (steer(c, a, f.fleeTo, f.def.speed || AI.fleeMps, dt, { within: 0.6 }) || (f.stuck || 0) > 2) {
    if (f.def.vanish || (f.def.fleeTo && f.def.vanish !== false)) { g.event('fled', { actor: a }); c.removeFighter(a); a.remove(); return; }
    f.cower = true; f.panicT = 0;
  }
}
export function panic(c, a, from) {
  const f = a.f; if (f.panic || !from) return;
  f.panic = [...from]; f.panicT = 0; f.cower = f.def.cower ?? c.g.rand() < (dist2(from, a.pos) < AI.cowerM ? 0.4 : 0.2);
  a.emote('fear', 1); c.bark(a, f.cower ? 'cower' : 'flee'); c.g.event('panic', { actor: a });
  if (!f.cower) play(a, 'startle', { upper: true });
}

function updateChaser(c, a, t, dt) {
  const g = c.g, f = a.f, A = f.arch, d = dist2(a.pos, t.pos), dy = t.pos[1] - a.pos[1];
  const base = f.def.speed || A.mps, gapWant = f.def.keepAway ?? AI.chaseGapM;
  // relentless but rubber-banded, so a chase stays tense and fair
  let mul = d > gapWant * 1.8 ? AI.chaseMaxMul : d < gapWant * 0.6 ? AI.chaseMinMul : 1 + (d - gapWant) / gapWant * 0.2;
  if (f.def.relentless || f.def.keepAway === 0) mul = 1;
  const sp = base * clamp(mul, AI.chaseMinMul, AI.chaseMaxMul) * (g.difficulty === 0 ? 0.92 : 1);
  // record the quarry's trail to follow across gaps
  f.trail ||= [];
  const lastT = f.trail[f.trail.length - 1];
  if (t.grounded && (!lastT || dist(lastT, t.pos) > 1.5)) { f.trail.push([...t.pos]); if (f.trail.length > 60) f.trail.shift(); }

  if (d < AI.chaseCatchM + 0.4 && Math.abs(dy) < 1.5) {
    halt(a, dt); a.yaw = yawTo(a.pos, t.pos);
    if (f.t <= 0) {
      f.t = 1.4; g.event('caught', { actor: a, target: t });
      if ((f.def.catchKills || c.enc?.spec.catchKills) && !t.invulnerable) { c.kill(t, a); return; }
      f.dmg = f.def.dmg || AI.chaseDmg; beginAttack(c, a, t, 'tackle'); f.dur *= 0.6;
    }
    return;
  }
  // gunfire on the run
  f.shootT = (f.shootT ?? 2) - dt;
  if (isGun(a.weapon) && f.def.shoot !== false && f.shootT <= 0 && d < AI.chaseShootM && d > 4 && f.seen) {
    f.burstLeft = (f.burstLeft || 0) > 0 ? f.burstLeft : 2; fireAt(c, a, t); f.burstLeft--;
    f.shootT = f.burstLeft > 0 ? 0.35 : g.rand.range(2.2, 3.8) * c.diff.gapMul;
  } else if (f.shootT < 1) a.aim = null;

  if ((f.chk = (f.chk || 0) - dt) <= 0) { f.chk = 0.4; f.direct = Math.abs(dy) < 1.5 && g.world.walkable(a.pos, t.pos, a.radius); }
  a.base = 'idle';
  if (d > (f.def.leash || AI.leashM) && t.grounded) { const p = f.trail[Math.max(0, f.trail.length - 12)] || t.pos; if (dist(p, t.pos) > 6) { a.place(p); f.trail = []; return; } }
  if (f.direct) { moveDir(c, a, dirTo(a.pos, t.pos), sp, dt); while (f.trail.length > 1) f.trail.shift(); return; }
  // follow breadcrumbs, leaping where the quarry leapt
  while (f.trail.length > 1 && dist2(a.pos, f.trail[0]) < 1) f.trail.shift();
  const wp = f.trail[0];
  if (wp && f.def.leap !== false) {
    const wd = dist2(a.pos, wp);
    if ((f.chk2 = (f.chk2 || 0) - dt) <= 0) { f.chk2 = 0.3; f.wpOk = Math.abs(wp[1] - a.pos[1]) < 1.2 && g.world.walkable(a.pos, wp, a.radius); }
    if (!f.wpOk && (wd > 2.5 || Math.abs(wp[1] - a.pos[1]) > 1.2) && wd < AI.chaseLeapM * 2.5) {
      let k = 0; while (k + 1 < f.trail.length - 3 && dist2(a.pos, f.trail[k + 1]) < AI.chaseLeapM * 0.8) k++;
      const to = f.trail[k]; f.trail.splice(0, k + 1); leapTo(c, a, to); return;
    }
    if (f.wpOk) { moveDir(c, a, dirTo(a.pos, wp), sp, dt); return; }
  }
  steer(c, a, t.pos, sp, dt, { within: 1 });
  if ((f.stuck || 0) > 1 && t.grounded) { f.stuck = 0; const k = dirTo(t.pos, a.pos); leapTo(c, a, clearSpot(g, [t.pos[0] + k[0] * 5, t.pos[1], t.pos[2] + k[2] * 5])); }
}
