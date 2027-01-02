// Time dilation, the staged and in-combat bullet dodge, and the powers of the One.
import { clamp, damp, dist, dist2, lerp, norm, sub, madd, len, dot, yawTo, wrap, easeInOut, smooth, mix3 } from '../core/util.js';
import { TUNE, MOVES } from './tuning.js';
import { live, isGun, dirTo, setState, play, stopOwn, ownAct, clipInfo, clearSpot } from './body.js';
import { dropBullet, muzzle, fireClip, aimClip } from './guns.js';
import { strike, targetable, pickTarget, hold, releaseHeld, impact } from './melee.js';

const B = TUNE.bulletTime, O = TUNE.one, FO = TUNE.focus;
const RAD = Math.PI / 180;

// ---------------------------------------------------------------- time control
// All global time scaling from combat passes through here so `noSlow` can veto it.
export const time = {
  slow(scale, dur = 0, o = {}) {
    const g = this.g; if (this.noSlow) return false;
    if (this.focusing && !o.force) { if (o.hero) return false; if (scale > FO.scale) return false; }
    this.slowmo = { scale, left: dur || Infinity, hero: o.hero || 0, force: !!o.force };
    this.setScale(scale, o.now); return true;
  },
  setScale(s, now) { const g = this.g; if (this.noSlow && s !== 1) return; g.slowmo(s, 0, { now }); this.ownScale = s === 1 ? null : s; this.ramp = now ? null : { v: g.scale, to: s }; },
  endSlow() { this.slowmo = null; if (this.ownScale != null) this.setScale(this.focusing ? FO.scale : 1); },
  hitStop(sec, ...who) {
    if (!TUNE.on.hitStop || sec <= 0) return;
    for (const a of who) if (a?.f && !a.f.puppet) { a.f.stop = Math.max(a.f.stop || 0, sec); }
  },
  setFocus(on) {
    const g = this.g, p = g.player;
    if (on === this.focusing) return this.focusing;
    if (on) {
      if (this.focus < FO.minStart) { this.sfx('ui_error', p, { vol: 0.3 }); g.event('refused', { actor: p, action: 'focus' }); return false; }
      this.focusing = true; this.slowmo = null; this.setScale(FO.scale); g.sfx('slow_in');
      if (p) { g.fx('sound_rings', { pos: p.chest, scale: 1.2 }); this.count('focus'); }
    } else { this.focusing = false; this.focusRest = 0; if (!this.slowmo) this.setScale(1); g.sfx('slow_out'); }
    g.event('focus', { on: this.focusing });
    return this.focusing;
  },
  focusOf(a) { return !a || a === this.g.player ? this.focus : (a.f.focus ?? 1); },
  addFocus(n, a, raw) {
    const v = n > 0 && !raw ? n * this.diff.focusMul * ((a || this.g.player)?.f?.perks?.focus || 1) : n;
    if (!a || a === this.g.player) this.focus = clamp(this.focus + v, 0, 1); else if (a.f) a.f.focus = clamp((a.f.focus ?? 1) + v, 0, 1);
  },
  updateTime(dt, rdt) {
    const g = this.g, p = g.player;
    // someone else took over the clock
    if (this.ownScale != null && Math.abs(g.scaleTarget - this.ownScale) > 1e-6) { this.ownScale = null; this.slowmo = null; if (this.focusing) { this.focusing = false; g.event('focus', { on: false }); } }
    if (this.noSlow && this.ownScale != null) { this.slowmo = null; g.slowmo(1, 0, { now: true }); this.ownScale = null; }
    if (this.focusing) {
      this.focus = Math.max(0, this.focus - FO.drainPerSec * rdt * (this.enc?.spec.focusDrain ?? 1));
      if (this.focus <= 0 || !live(p) || g.cine || !g.can('focus')) this.setFocus(false);
    } else {
      this.focusRest = (this.focusRest || 0) + rdt;
      if (this.focusRest > FO.regenDelaySec) this.focus = Math.min(1, this.focus + FO.regenPerSec * dt * this.diff.focusMul);
    }
    if (this.slowmo) { this.slowmo.left -= rdt; if (this.slowmo.left <= 0) this.endSlow(); }
    // combat eases its own clock: quick to drop in, slower to come back
    if (this.ramp) {
      if (this.ramp.to !== g.scaleTarget || rdt <= 0) this.ramp = null;
      else {
        g.scale = this.ramp.v = damp(this.ramp.v, g.scaleTarget, g.scaleTarget < this.ramp.v ? FO.rampInK : FO.rampOutK, rdt);
        if (Math.abs(g.scale - g.scaleTarget) < 0.003) { g.scale = g.scaleTarget; this.ramp = null; }
      }
    }
    for (const a of this.fighters) this.applyScale(a, rdt);
    if (p && !this.fighters.includes(p)) this.applyScale(p, rdt);
  },
  applyScale(a, rdt) {
    const f = a.f; if (!f || f.puppet) return;
    let s = 1;
    if (f.hero && a === this.g.player) {
      const k = clamp(this.g.scale, 0.05, 1);
      if (this.focusing && this.ownScale != null) s = Math.max(1, lerp(1, FO.playerScale, clamp((1 - k) / (1 - FO.scale), 0, 1)) / k);
      else if (this.slowmo?.hero) s = Math.min(this.slowmo.hero, 1 / k);
      if (f.cineScale) s = f.cineScale;
    }
    if (f.haste) s *= f.haste;
    if (f.stop > 0) { f.stop -= rdt; s = 0.02; if (f.stop <= 0) { f.stop = 0; } }
    if (s !== 1 || f.scaled) { a.timeScale = s; f.scaled = s !== 1; }
  },
};

// ---------------------------------------------------------------- staged bullet time
function shooterPoint(g, p, from) {
  const src = from ? g.where(from) : { pos: p.at(0, 0, 10) };
  return { actor: src.actor || null, pos: src.actor ? (isGun(src.actor.weapon) ? muzzle(src.actor) : src.actor.at(0.2, 1.45, 0.5)) : [src.pos[0], src.pos[1] + 1.45, src.pos[2]] };
}

// Pick an orbit sweep that stays out of walls.
function fitOrbit(g, center, base, a0, sweep, r) {
  const free = (s0, sw, rad) => { let ok = rad; for (let i = 0; i <= 8; i++) { const an = base + s0 + sw * i / 8, d = [Math.sin(an), 0, Math.cos(an)], h = g.world.raycast(center, d, rad + 0.3, 'cam'); if (h) ok = Math.min(ok, h.t - 0.3); } return ok; };
  let best = null;
  for (const [s0, sw] of [[a0, sweep], [-a0, -sweep], [a0 * 0.6, sweep * 0.7], [-a0 * 0.6, -sweep * 0.7], [Math.PI * 0.75, -sweep * 0.5], [-Math.PI * 0.75, sweep * 0.5], [0.3, 0.8], [-0.3, -0.8]]) {
    const ok = free(s0, sw, r); const score = Math.min(ok, r) / r * Math.abs(sw);
    if (ok >= r - 0.01 && Math.abs(sw) === Math.abs(sweep)) return { a0: s0, sweep: sw, r };
    if (!best || score > best.score) best = { a0: s0, sweep: sw, r: Math.max(1.1, ok), score };
  }
  return best;
}

export async function bulletTime(c, o = {}) {
  const g = c.g, p = g.actor(o.actor || 'player'); if (!p) return false;
  const gen = g.gen, { actor: shooter, pos: from } = shooterPoint(g, p, o.from);
  const keepCam = { ...(g.cam.followOpts || {}) }, prev = g.ctrl, clip = o.clip || 'matrix_dodge', count = o.count ?? B.count;
  const dur = g.quick ? 0.2 : o.dur || B.durSec, scale = o.scale || B.scale;
  const staged = [];
  if (c.focusing) c.setFocus(false);
  c.slowmo = null; c.ramp = null;
  if (p.f) { c.interrupt(p); setState(p, 'cine'); p.f.cineInv = true; }
  g.control('none'); p.turn(from, true); p.vel = [0, 0, 0]; p.speed = 0;
  if (shooter) { if (shooter.f && !shooter.f.hero) { c.interrupt(shooter); } shooter.turn(p, true); if (isGun(shooter.weapon)) { shooter.hold(shooter.weapon.replace('dual_', ''), 'handR'); shooter.f && (shooter.f.holstered = false); shooter.base = aimClip(shooter.weapon, shooter); } }
  const sPrevPassive = shooter?.f?.passive; if (shooter?.f && !shooter.f.hero) shooter.f.passive = true;
  g.event('bulletTime', { actor: p, from: shooter, phase: 'start' });
  const cleanup = () => {
    for (const b of staged) b.alive = false;
    if (p.f) { p.f.cineInv = false; p.f.cineScale = 0; if (p.f.state === 'cine') setState(p, 'idle'); p.timeScale = 1; p.f.scaled = false; }
    if (shooter?.f && !shooter.f.hero) { shooter.f.passive = sPrevPassive; shooter.f.t = 1.2; }
  };
  c.staged = cleanup;

  let result = 'good';
  if (o.qte !== false) {
    if (shooter && isGun(shooter.weapon)) shooter.anim('quickdraw', { upper: true });
    result = await g.qte({ action: o.action || 'dodge', label: o.label || 'Dodge', slow: c.noSlow ? 0 : B.qteScale, window: o.window || B.qteWindowSec, ...(typeof o.qte === 'object' ? o.qte : {}) });
    if (result === 'miss' && o.onMiss !== 'continue') { cleanup(); c.staged = null; g.slowmo(1); g.control(prev); g.event('bulletTime', { actor: p, phase: 'miss' }); return o.result ? 'miss' : false; }
  }

  // Fire, then ramp down.
  const info = clipInfo(g, clip), D = dist(from, p.chest), dir = norm(sub(p.chest, from));
  const side = norm([-dir[2], 0, dir[0]]);
  const apparent = o.bulletSpeed || B.bulletMps;                 // metres per real second on screen
  const simSpeed = c.noSlow ? apparent : apparent / scale;
  const lead = Math.min(D - 0.5, apparent * dur * 0.55 + 0.5);
  for (let i = 0; i < count; i++) {
    // rounds pass just over and beside where the chest was
    const lane = [[0.15, 1.25], [-0.9, 1.05], [0.95, 1.4], [-0.3, 1.6], [0.7, 1.15], [-1.1, 1.35]][i % 6], off = lane[0] * B.missM;
    const aim = [p.pos[0] + side[0] * off, p.pos[1] + lane[1] * (p.height / 1.8), p.pos[2] + side[2] * off];
    const back = Math.max(0.6, Math.min(D - 0.3, lead * 0.45 + i * B.spacingM * (g.quick ? 0.2 : 1)));
    const d = norm(sub(aim, from)), start = madd(aim, d, -back);
    const b = c.fireBullet(start, aim, { speed: simSpeed, harmless: true, hostile: true, staged: true, life: dur * scale * 3 + 1, trail: true });
    b.from = [...from]; staged.push(b);
  }
  g.fx('muzzle_big', { pos: from, dir }); g.sfx(shooter && isGun(shooter.weapon) ? (shooter.weapon.includes('deagle') ? 'deagle' : 'pistol') : 'deagle', { pos: from });
  if (shooter && isGun(shooter.weapon)) shooter.anim(fireClip(shooter.weapon), { upper: true });
  g.sfx('slow_in'); g.sfx('bullet_slow', { pos: p.chest });
  const s0 = g.scale, rampIn = o.now ? 0 : Math.min(B.rampInSec, dur * 0.2), rampOut = Math.min(B.rampOutSec, dur * 0.25);
  if (!c.noSlow) { g.slowmo(scale, 0, { now: rampIn <= 0 }); c.ownScale = scale; }

  // The body drops into the lean quickly, then hangs while the camera travels.
  const poseAt = info.dur * (o.pose ?? info.meta.pose ?? B.poseFrac);
  p.anim(clip, { speed: 0.0001, hold: true, fade: 0.1, root: false });
  const act = p.act;
  const center = [p.pos[0], p.pos[1] + 1, p.pos[2]];
  let a0 = o.a0 ?? (o.a1 !== undefined ? 1.2 : B.orbitFromDeg * RAD), sweep = o.a1 !== undefined ? o.a1 - a0 : -B.orbitDeg * RAD, r = o.radius || B.radiusM;
  if (o.a0 === undefined && o.a1 === undefined) ({ a0, sweep, r } = fitOrbit(g, center, p.yaw, a0, sweep, r));
  const r1 = Math.min(r, o.radiusTo || B.radiusToM * (r / B.radiusM)), base = p.yaw;
  let t = 0, fired = 1;
  const camFn = (cam, dt, rdt) => {
    const u = easeInOut(clamp(t / dur, 0, 1)), an = base + a0 + sweep * u, rr = lerp(r, r1, u);
    cam.pos = [p.pos[0] + Math.sin(an) * rr, p.pos[1] + lerp(o.height ?? B.heightM, o.heightTo ?? B.heightToM, u), p.pos[2] + Math.cos(an) * rr];
    cam.look = [p.pos[0] - dir[0] * 0.2, p.pos[1] + (o.up ?? B.lookUpM), p.pos[2] - dir[2] * 0.2];
    cam.fov = (o.fov || B.fovDeg) + TUNE.cam.tallOrbitFovDeg * (c.camera?.tall || 0); cam.roll = (o.roll ?? 0.06) * Math.sin(u * Math.PI);
  };
  if (o.camera !== false) { g.cam.drive(camFn, { blend: o.blend ?? 0 }); g.cam.aperture = 0.35; }
  g.event('bulletTime', { actor: p, from: shooter, phase: 'orbit', dur });
  await g.task((dt, rdt) => {
    t += rdt; const u = clamp(t / dur, 0, 1);
    if (p.act === act) {
      const inU = clamp(t / Math.min(0.6, dur * 0.2), 0, 1);
      act.t = u < 0.85 ? lerp(0, poseAt, 1 - (1 - inU) ** 3) + (info.dur * 0.12) * u : lerp(poseAt + info.dur * 0.12 * 0.85, info.dur * 0.98, smooth((u - 0.85) / 0.15));
      if (o.holdPose && u >= 0.85) act.t = poseAt + info.dur * 0.1;
    }
    if (fired < 3 && u > fired * 0.28) { fired++; g.sfx('bullet_slow', { pos: p.chest, vol: 0.7 }); if (shooter && live(shooter) && isGun(shooter.weapon)) g.fx('muzzle', { pos: from, dir }); }
    // explicit ramps, in log space so the fall and rise feel even
    if (!c.noSlow && g.scaleTarget === scale) {
      const k = t < rampIn ? lerp(Math.log(s0), Math.log(scale), smooth(t / rampIn)) : t > dur - rampOut ? lerp(Math.log(scale), Math.log(Math.min(1, scale * 5)), smooth((t - dur + rampOut) / rampOut)) : Math.log(scale);
      g.scale = Math.exp(k);
      for (const b of staged) b.rate = scale / g.scale;     // rounds keep their apparent speed
    }
    return t >= dur || g.skipping;
  }, { real: true, kind: 'bullettime' });
  if (gen !== g.gen) return false;
  cleanup(); c.staged = null; c.ownScale = null;
  if (!o.holdPose && p.act === act) p.stopAnim();
  c.bullets = c.bullets.filter(b => b.alive && !b.staged && o.keepBullets);
  g.slowmo(1); g.sfx('slow_out'); g.cam.roll = 0;
  g.control(prev);
  if (!o.keepCamera) g.cam.follow({ ...keepCam, blend: 0.5 });
  g.event('bulletTime', { actor: p, from: shooter, phase: 'end', result });
  return o.result ? result : true;
}

// ---------------------------------------------------------------- in-combat bullet dodge and the One
export const powers = {
  // A hostile round that will reach `a` within `sec` real seconds.
  bulletThreat(a, sec, any = false) {
    const k = Math.max(0.05, this.g.scale);
    for (const b of this.bullets) {
      if (!b.alive || !b.live || b.frozen || b.team === a.team || (b.miss && !any)) continue;
      const sp = len(b.vel); if (sp < 1) continue;
      const to = sub(a.chest, b.pos), d = len(to); if (dot(to, b.vel) / (sp * d || 1) < 0.9) continue;
      if (d / (sp * k) <= sec) return b;
    }
    return null;
  },
  aimer(a) { return this.foes(a).find(e => e.f.tele?.kind === 'shot' && e.f.tele.target === a && (e.f.tele.left < B.combatWindowMs / 1000 || e.f.arch?.role === 'agent')) || this.foes(a).find(e => e.f.state === 'burst' && e.f.target === a); },
  tryMatrix(a, strict) {
    const g = this.g, f = a.f;
    if (f.btCool > 0 || !a.grounded || this.noSlow || this.enc?.spec.bulletTime === false) return false;
    const b = this.bulletThreat(a, 0.5), src = b?.src || this.aimer(a);
    if (!src || !live(src)) return false;
    if (strict && !(src.f?.arch?.role === 'agent' || gunHeavy(src))) return false;
    if (dist2(src.pos, a.pos) < 3) return false;
    this.interrupt(a); if (this.focusing) this.setFocus(false);
    const dur = B.combatDurSec; setState(a, 'matrix', dur); f.btCool = B.combatCoolSec; f.inv = dur; f.dodged = true;
    a.yaw = yawTo(a.pos, src.pos); a.vel = [0, 0, 0]; a.speed = 0;
    // make sure there is something to dodge on screen
    const from = muzzle(src), info = clipInfo(g, 'matrix_dodge');
    f.mx = { t: 0, src, info, list: [] };
    for (const x of this.bullets) if (x.live && x.team !== a.team) { x.miss = true; }
    const side = [-Math.cos(a.yaw), 0, Math.sin(a.yaw)], D = dist(from, a.chest);
    for (let i = 0; i < 4; i++) {
      const aim = [a.pos[0] + side[0] * (i % 2 ? 0.25 : -0.2), a.pos[1] + 1.2 + (i % 3) * 0.18, a.pos[2] + side[2] * (i % 2 ? 0.25 : -0.2)];
      const d = norm(sub(aim, from)), nb = this.fireBullet(madd(aim, d, -Math.min(D - 0.3, 1.2 + i * 0.9)), aim, { speed: 3.2 / B.combatScale, harmless: true, staged: true, life: 1, trail: true });
      nb.from = [...from]; f.mx.list.push(nb);
    }
    g.fx('muzzle_big', { pos: from, dir: norm(sub(a.chest, from)) });
    f.mx.act = play(a, 'matrix_dodge', { speed: 0.0001, hold: true });
    this.slow(B.combatScale, dur, { force: true, now: true });
    g.sfx('slow_in'); g.sfx('bullet_slow', { pos: a.chest });
    this.addFocus(0.25, a); f.riposte = TUNE.defend.riposteSec + 0.5;
    g.stats.perfect++; g.score(100, 'bulletTime'); this.count('bulletTime'); this.count('perfectDodge');
    this.callout('Bullet time', 'perfect');
    g.event('bulletTime', { actor: a, from: src, phase: 'combat', dur }); g.event('perfectDodge', { actor: a, src, matrix: true });
    const fit = fitOrbit(g, [a.pos[0], a.pos[1] + 1, a.pos[2]], a.yaw, 1.9, -B.combatOrbitDeg * RAD, B.combatRadiusM);
    this.cineOrbit(a, { ...fit, dur, h0: 1.3, h1: 0.8, up: 0.9 });
    return true;
  },
  updateMatrix(a, dt) {
    const f = a.f, m = f.mx; if (!m) { setState(a, 'idle'); return; }
    m.t += this.g.rdt; const u = clamp(m.t / f.dur, 0, 1), pose = m.info.dur * (m.info.meta.pose ?? B.poseFrac);
    if (a.act === m.act) m.act.t = u < 0.8 ? pose * (1 - (1 - Math.min(1, u * 4)) ** 3) + u * 0.15 : lerp(pose + 0.12, m.info.dur * 0.97, (u - 0.8) / 0.2);
    if (u >= 1) { for (const b of m.list) b.alive = false; f.mx = null; stopOwn(a); setState(a, 'idle'); f.inv = 0.4; this.endSlow(); this.g.sfx('slow_out'); }
  },

  // ---- stopping bullets
  incoming(a, wide) {
    if (this.bullets.some(b => b.stop && b.stop.by === a)) return !wide;
    if (this.bulletThreat(a, 1.2, true)) return true;
    return this.foes(a).some(e => (e.f.state === 'aim' || e.f.state === 'burst') && e.f.target === a && dist2(e.pos, a.pos) < O.stopRangeM);
  },
  tryStop(a, b) {
    const f = a.f; if (b.src?.f?.hero) return false;
    const active = f.state === 'stopping' || f.stopAll > 0;
    if (!active && !(O.autoStop && this.enc?.spec.autoStop !== false && f.state !== 'absorb')) return false;
    const d = dist(b.pos, a.chest); if (d > O.stopRangeM) return false;
    if (!active && d > 6) return false;
    if (active && d > 6 && Math.abs(wrap(yawTo(a.pos, b.pos) - a.yaw)) > O.stopConeRad) return false;
    if (!active && f.state === 'idle' && !f.mv) { this.startStop(a, true); }
    const n = this.bullets.filter(x => x.stop).length; if (n > 80) { b.alive = false; return true; }
    const dir = norm(sub(b.pos, a.chest)), flatD = norm([dir[0], 0, dir[2]]);
    const r = this.g.rand, off = O.stopDistM + r() * 0.9;
    const to = d < off ? [...b.pos] : [a.pos[0] + flatD[0] * off + (r() - 0.5) * 1.1, a.pos[1] + 0.9 + r() * 1.0, a.pos[2] + flatD[2] * off + (r() - 0.5) * 1.1];
    b.frozen = true; b.harmless = true; b.stop = { by: a, to, t: 0, ph: r() * 6 }; b.dir = norm(b.vel);
    if (this.throttle('freeze', 0.25)) { this.sfx('freeze', a, { vol: 0.6 }); this.g.fx('sound_rings', { pos: to, dir, normal: dir, scale: 0.3 }); }
    this.g.event('bulletStopped', { actor: a, b }); f.stopped = (f.stopped || 0) + 1;
    if (a === this.g.player) this.count('stopped');
    return true;
  },
  startStop(a, auto) {
    const f = a.f, g = this.g;
    if (f.state === 'stopping') { if (f.st > 0.3) { this.dropStopped(a); stopOwn(a); a.hands.R = null; setState(a, 'idle'); f.stopAll = 0; } return; }
    if (this.bullets.some(b => b.stop && b.stop.by === a)) { this.dropStopped(a); return; }
    this.interrupt(a); setState(a, 'stopping', O.stopHoldSec); f.stopAll = 0.1; f.inv = 0.5;
    const src = this.bulletThreat(a, 2, true)?.src || this.foes(a).find(e => isGun(e.weapon));
    if (src) a.yaw = yawTo(a.pos, src.pos);
    a.vel = [0, 0, 0]; a.speed = 0;
    play(a, 'stop_bullets', { hold: true, speed: 1.6 }); a.hands.R = 'open';
    g.fx('shockwave', { pos: a.at(0, 1.4, 0.6), dir: [Math.sin(a.yaw), 0, Math.cos(a.yaw)], scale: 0.5, kind: 'air' }); this.sfx('freeze', a);
    if (!auto && a === g.player) this.slow(0.4, 0.6, { hero: 2 });
    if (a === g.player) { this.bark(a, 'one'); this.count('stop'); }
    g.event('stopBullets', { actor: a });
  },
  updateStopping(a, dt, inp, dir) {
    const f = a.f; f.inv = 0.3;
    const held = inp.down.special || inp.down.counter;
    for (const b of this.bullets) if (b.live && b.alive && !b.frozen && b.team !== a.team) this.tryStop(a, b);
    if ((f.st > f.dur && !held) || f.st > 5 || (dir && f.st > 0.5 && !held) || (f.queue && f.st > 0.3)) { this.dropStopped(a); stopOwn(a); a.hands.R = null; setState(a, 'idle'); f.stopAll = 0; }
  },
  dropStopped(a) {
    let n = 0; for (const b of this.bullets) if (b.stop && (!a || b.stop.by === a)) { dropBullet(this, b); n++; }
    if (n) { this.g.event('bulletsDropped', { actor: a, n }); if (a?.f) a.f.stopped = 0; }
    return n;
  },
  // Scripted: await-free helpers used through g.combat.stopBullets()
  stopBullets(o = {}) {
    const a = this.g.actor(o.actor || 'player'); if (!a) return 0;
    let n = 0;
    for (const b of this.bullets) {
      if (!b.alive || b.frozen || b.dropped || (b.team === a.team && b.team)) continue;
      const d = dist(b.pos, a.chest); if (d > (o.range || O.stopRangeM)) continue;
      const dir = norm(b.vel), keep = Math.max(0, Math.min(d - (o.dist || O.stopDistM) - this.g.rand() * 0.8, d));
      b.frozen = true; b.harmless = true; b.dir = dir; b.stop = { by: a, to: madd(b.pos, dir, o.instant ? 0 : keep), t: 0, ph: this.g.rand() * 6, scripted: true }; n++;
    }
    if (o.anim !== false) a.anim('stop_bullets', { hold: true });
    this.g.sfx('freeze', { pos: a.pos }); this.g.event('stopBullets', { actor: a, n });
    return n;
  },
  dropBullets(o = {}) { const a = o.actor ? this.g.actor(o.actor) : null; let n = 0; for (const b of this.bullets) if (b.frozen && (!a || b.stop?.by === a)) { dropBullet(this, b); n++; } this.g.event('bulletsDropped', { actor: a || this.g.player, n }); return n; },

  repel(a) {
    const g = this.g; this.interrupt(a); setState(a, 'recover', 0.45);
    play(a, 'one_inch', { speed: 1.5, alt: 'one_inch1' }); g.fx('shockwave', { pos: a.chest, scale: 1.6, kind: 'air' }); g.fx('sound_rings', { pos: a.chest, scale: 2 });
    this.sfx('boom_low', a); this.shake(a, 0.5); g.event('repel', { actor: a });
    for (const e of this.foes(a)) if (targetable(e) && dist(e.pos, a.pos) < O.pushRadiusM) strike(this, a, e, { ...MOVES.one_palm, dmg: O.pushDmg, knock: O.pushMps, breaks: true }, { id: 'repel', o: { force: true } });
    for (const b of this.bullets) if (b.live && b.team !== a.team && dist(b.pos, a.chest) < O.pushRadiusM * 1.5) b.alive = false;
  },

  // ---- the dive into an Agent
  absorbTarget(a, dir) {
    let best = null, bs = Infinity;
    for (const e of this.foes(a)) {
      if (!targetable(e) || e.f.puppet || e.f.hero || e.f.def.absorb === false) continue;
      const d = dist2(a.pos, e.pos); if (d > O.absorbRangeM) continue;
      const ok = e.f.def.absorb === true || (e.hp <= Math.max(e.hpFloor + 1, e.maxHp * (e.f.def.absorbAt ?? O.absorbHpFrac))) || e.f.state === 'broken';
      if (!ok || e.invulnerable || (e.hpFloor > 0 && !e.f.def.absorb && !inArena(this))) continue;
      const s = d + (dir ? (1 - dot(dir, dirTo(a.pos, e.pos))) * 6 : 0) - (e === a.f.lock ? 10 : 0);
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  },
  startAbsorb(a, e, o = {}) {
    const g = this.g, f = a.f; this.interrupt(a); hold(this, e, a, 6);
    e.f.inv = 0; e.yaw = yawTo(e.pos, a.pos); play(e, 'startle');
    setState(a, 'absorb', O.absorbSec + O.absorbHoldSec); f.inv = 99; f.ghost = true; f.cineInv = true;
    f.ab = { e, from: [...a.pos], t: 0, inside: false, o, done: null };
    a.yaw = yawTo(a.pos, e.pos); play(a, 'absorb_dive', { dur: O.absorbSec + 0.2 });
    this.sfx('whoosh_cine', a); this.sfx('riser', a, { vol: 0.7 });
    if (a === g.player) { this.slow(0.5, 0.5, { hero: 2 }); this.cine(a, e, { dur: O.absorbSec + O.absorbHoldSec + 0.8, force: true, wide: true }); }
    g.event('absorb', { actor: a, target: e, phase: 'start' });
    return g.promise(r => { if (f.ab) f.ab.done = r; else r(false); });
  },
  updateAbsorb(a, dt) {
    const g = this.g, f = a.f, ab = f.ab; if (!ab) { setState(a, 'idle'); return; }
    const e = ab.e; ab.t += dt;
    if (!ab.inside) {
      if (!live(e)) return this.endAbsorb(a, false);
      const u = clamp(ab.t / O.absorbSec, 0, 1), k = u * u;
      for (let i = 0; i < 3; i++) a.pos[i] = lerp(ab.from[i], e.pos[i], k);
      a.pos[1] += Math.sin(u * Math.PI) * 0.5; a.effect('code', u);
      if (u >= 1) {
        ab.inside = true; ab.t = 0; a.visible = false; a.pos = [...e.pos];
        play(e, 'spasm', { loop: true }); this.sfx('goo', e); this.sfx('morph', e); g.fx('code_burst', { pos: e.chest, actor: e }); g.fx('shockwave', { pos: e.chest, scale: 0.6, kind: 'air' });
        this.shake(a, 0.4); g.event('absorb', { actor: a, target: e, phase: 'inside' });
      }
      return;
    }
    const u = clamp(ab.t / (ab.o.hold || O.absorbHoldSec), 0, 1);
    e.effect('cracks', u); e.effect('glow', u * 0.8);
    if (this.throttle('crack', 0.25)) { g.fx('light_burst', { pos: e.chest, scale: 0.3 + u * 0.5, actor: e }); this.shake(a, 0.15); }
    if (u >= 1) {
      g.fx('shatter_body', { pos: e.chest, actor: e }); g.fx('light_burst', { pos: e.chest, scale: 2 }); g.fx('code_burst', { pos: e.chest, scale: 2 });
      this.sfx('glass_break', e); this.sfx('boom_low', e); this.sfx('explosion', e, { vol: 0.6 });
      this.shake(a, 0.8); this.screenFlash(O.absorbFlash);
      e.hpFloor = 0; e.f.inv = 0; e.invulnerable = false; e.f.absorbed = true;
      if (live(e)) { this.damage(e, e.hp + 1, a, { kind: 'absorb', execute: true, quiet: true }); if (e.alive) this.kill(e, a); }
      e.stopAnim(); e.visible = false; e.effect('cracks', 0); e.effect('glow', 0);
      if (a === g.player) { this.count('absorb'); g.score(500, 'absorb'); }
      g.event('absorb', { actor: a, target: e, phase: 'burst' });
      this.endAbsorb(a, true);
    }
  },
  endAbsorb(a, ok) {
    const f = a.f, ab = f.ab; f.ab = null; a.visible = true; a.effect('code', 0); f.ghost = false; f.cineInv = false; f.inv = 0.8;
    if (ab && !ok) releaseHeld(this, ab.e);
    const gr = this.g.world.ground(a.pos[0], a.pos[1] + 0.5, a.pos[2]); if (gr) { a.pos[1] = gr.y; a.grounded = true; }
    a.vel = [0, 0, 0];
    if (ok) { setState(a, 'recover', 0.9); play(a, 'burst_out', { dur: 1.2 }); } else setState(a, 'idle');
    ab?.done?.(ok);
  },
  // Scripted version: await g.combat.absorb(target)
  absorb(target, o = {}) {
    const a = this.g.actor(o.actor || 'player'), e = this.g.actor(target); if (!a || !e) return Promise.resolve(false);
    if (!e.f || !e.f.arch) this.spawnFoe({ actor: e, type: 'agent', ...o.def });
    if (!a.f?.hero) return Promise.resolve(false);
    const p = this.startAbsorb(a, e, o); a.f.ab.driven = true;   // runs even while player control is off
    const stop = this.g.every(dt => { if (!a.f?.ab) return stop(); this.updateAbsorb(a, dt); if (!a.f.ab) stop(); });
    return p;
  },
};
const inArena = c => !!c.enc?.spec.arena;   // arena floors only defer the kill to the referee
const gunHeavy = e => e.weapon === 'deagle' || e.weapon === 'shotgun';
