// First-person movement and combat. No rendering here; the view listens to `events`.
import { T, ON, WEAPONS, KITS, FOES, DIFFICULTY } from './tuning.js';
import { clamp, damp, dampAngle, wrap, rng, approach, sat } from './util.js';

const D2R = Math.PI / 180;
export const dirOf = (yaw, pitch, o = [0, 0, 0]) => { const c = Math.cos(pitch); o[0] = Math.sin(yaw) * c; o[1] = Math.sin(pitch); o[2] = Math.cos(yaw) * c; return o; };
export const idleInput = () => ({ mx: 0, mz: 0, fire: false, fireP: false, aim: false, sprint: false, jump: false, dash: false, reload: false, swap: 0, slot: -1, use: false, useHeld: false, melee: false, stasis: false, crouch: false });

export class Sim {
  constructor(L, o = {}) {
    this.L = L; this.r = rng(o.seed || 1); this.diff = DIFFICULTY[o.diff] || DIFFICULTY.normal;
    this.ease = o.ease || 0; this.touch = !!o.touch; this.assist = o.assist ?? true; this.puppet = !!o.puppet;
    this.p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, hp: T.maxHp, ground: true, air: 0, jumpBuf: 0, dashT: 0, dashCd: 0, dx: 0, dz: 0,
      hurtT: 9, mercy: 0, eye: T.eyeM, crouch: false, sprint: false, dead: false, kick: 0, speed: 0, stride: 0, god: !!o.god };
    this.arms = []; this.cur = 0; this.cd = 0; this.buf = 0; this.reloadT = 0; this.swapT = 0; this.bloom = 0; this.aimK = 0; this.meleeCd = 0;
    this.stasis = !!o.stasis; this.stasisCd = 0;
    this.foes = []; this.queue = []; this.bolts = []; this.orbs = []; this.drops = []; this.allies = []; this.events = []; this.peers = [];
    this.t = 0; this.nid = 1; this.spawnT = 0; this.streak = 0; this.streakT = 0; this.fight = null; this.locked = false; this.calm = true;
    this.stats = { shots: 0, hits: 0, kills: 0, heads: 0, hurt: 0, score: 0 };
    this.hit = {}; this.maxAlive = o.maxAlive || T.maxAlive; this.hpScale = o.hpScale || 1;
  }
  emit(t, o = {}) { o.t = t; this.events.push(o); if (this.events.length > 400) this.events.splice(0, 100); }
  place(x, z, yaw = 0) { const p = this.p, s = this.L.snap(x, z); Object.assign(p, { x: s.x, z: s.z, y: this.L.floorAt(s.x, s.z), yaw, pitch: 0, vx: 0, vy: 0, vz: 0, ground: true }); }
  get eyeY() { return this.p.y + this.p.eye; }

  // ------------------------------------------------------------ kit
  kit(name) {
    const k = KITS[name] || [];
    this.kitName = name; this.arms = k.map(id => ({ id, w: WEAPONS[id], ammo: WEAPONS[id].mag }));
    this.cur = 0; this.reloadT = 0; this.cd = 0; this.buf = 0; this.swapT = k.length ? T.swapSec : 0; this.bloom = 0;
    this.emit('kit', { kit: name });
  }
  get arm() { return this.arms[this.cur] || null; }
  select(i) {
    if (!this.arms.length) return; i = (i + this.arms.length) % this.arms.length; if (i === this.cur) return;
    this.cur = i; this.reloadT = 0; this.swapT = T.swapSec; this.buf = 0; this.emit('swap', { id: this.arm.id });
  }
  reload() { const a = this.arm; if (!a || !a.w.mag || this.reloadT > 0 || a.ammo >= a.w.mag) return; this.reloadT = a.w.reloadSec; this.emit('reload', { id: a.id, sec: a.w.reloadSec }); }

  // ------------------------------------------------------------ encounters
  startFight(list, zone, scale = 1) {
    if (scale > 1) {
      const rank = list.filter(k => !FOES[k].boss), boss = list.filter(k => FOES[k].boss), out = [];
      for (let i = 0; i < Math.round(rank.length * scale); i++) out.push(rank[i % rank.length]);
      for (let i = out.length - 1; i > 0; i--) { const j = this.r() * (i + 1) | 0; [out[i], out[j]] = [out[j], out[i]]; }
      list = [...boss, ...out];
    }
    const pts = this.L.zones[zone || '-'] || this.L.zones['-'] || Object.values(this.L.zones)[0] || [{ x: this.p.x, z: this.p.z }];
    this.fight = { total: list.length, left: list.length, pts, t: 0, zone, wave: Math.max(2, Math.ceil(list.length / Math.ceil(list.length / this.maxAlive))), sent: 0 };
    this.queue = list.slice(); this.spawnT = 0.4; this.calm = false; this.emit('fight', { n: list.length });
  }
  spawnPoint(kind) {
    const p = this.p, pts = this.fight.pts;
    let best = null, bs = -1e9;
    for (const q of pts) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      let s = -Math.abs(d - (FOES[kind].atk === 'melee' ? 9 : 14)) + this.r() * 6;
      if (d < 4) s -= 20; else if (d < 7) s -= 6;
      if (this.foes.some(f => !f.dead && Math.hypot(f.x - q.x, f.z - q.z) < 1.2)) s -= 10;
      if (s > bs) { bs = s; best = q; }
    }
    const a = this.r() * 6.28, d = this.r() * 0.8;
    return this.L.snap(best.x + Math.cos(a) * d, best.z + Math.sin(a) * d, 0.4);
  }
  spawn(kind, x, z, o = {}) {
    const d = FOES[kind], hp = Math.round(d.hp * this.diff.hp * (1 - this.ease * 0.5) * this.hpScale * (o.hp || 1));
    const y = this.L.floorAt(x, z), id = o.id ?? this.nid++;
    const f = { id, kind, d, x, y, z, fy: y, yaw: Math.atan2(this.p.x - x, this.p.z - z), hp, max: hp, st: 'move', stT: 0, cd: 0.8 + this.r() * 1.2, path: null, pi: 0, repath: 0,
      speed: 0, shots: 0, burst: 0, seen: 0, vis: false, visT: 0, flash: 0, stun: 0, frozen: 0, dead: false, deadT: 0, kx: 0, kz: 0, strafe: this.r() < 0.5 ? 1 : -1, strafeT: 1 + this.r() * 2,
      look: d.looks ? d.looks[(id + (this.r() * 2 | 0)) % d.looks.length] : null, alt: d.fly ? this.alt(x, z, d.fly) : 0, special: 4 + this.r() * 3, summoned: 0, hits: 0, phase: 0, ...o };
    f.y = y + f.alt;
    this.foes.push(f); this.emit('spawn', { f }); return f;
  }
  alt(x, z, want) { const c = this.L.ceilAt(x, z) - this.L.floorAt(x, z); return Math.min(want, c - 0.6); }
  get alive() { let n = 0; for (const f of this.foes) if (!f.dead) n++; return n; }
  clearFoes() { for (const f of this.foes) this.emit('gone', { f }); this.foes = []; this.queue = []; this.bolts = []; this.orbs = []; this.drops = []; this.fight = null; this.calm = true; }
  addAlly(id, x, z, look) { const a = { id, look, x, z, y: this.L.floorAt(x, z), yaw: this.p.yaw, speed: 0, cd: 1, path: null, pi: 0, repath: 0, shootT: 9, tgt: null }; this.allies.push(a); return a; }

  // ------------------------------------------------------------ step
  step(dt, inp) {
    this.t += dt;
    const p = this.p;
    if (!p.dead) { this.movePlayer(dt, inp); this.weapons(dt, inp); }
    p.hurtT += dt; p.mercy -= dt; p.kick = damp(p.kick, 0, T.recoilRecoverPerSec, dt);
    if (!p.dead && p.hurtT > T.regenDelaySec && p.hp < T.maxHp) p.hp = Math.min(T.maxHp, p.hp + T.regenPerSec * (this.calm ? 3 : 1) * dt);
    this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;

    if (this.fight && !this.puppet && !this.onHit) {
      this.fight.t += dt; this.spawnT -= dt;
      const F = this.fight;
      if (this.queue.length && F.sent >= F.wave) { if (this.alive <= 1) { F.sent = 0; this.spawnT = T.waveGapSec; this.emit('wave'); } }
      else if (this.queue.length && this.spawnT <= 0 && this.alive < this.maxAlive) {
        const k = this.queue.shift(), s = this.spawnPoint(k); this.spawn(k, s.x, s.z); this.spawnT = T.spawnGapSec; F.sent++;
      }
    }
    for (const f of this.foes) this.puppet ? this.puppetFoe(f, dt) : this.foe(f, dt);
    if (this.foes.some(f => f.deadT > 6)) { this.foes = this.foes.filter(f => { if (f.deadT > 6) { this.emit('gone', { f }); return false; } return true; }); }
    for (const a of this.allies) this.ally(a, dt);
    this.projectiles(dt);
    for (const d of this.drops) {
      d.t += dt; const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (!p.dead && dist < T.pickupRadiusM * 2 && Math.abs(d.y - p.y) < 2 && (p.hp < T.maxHp || d.t > 20)) {
        d.x = damp(d.x, p.x, 8, dt); d.z = damp(d.z, p.z, 8, dt);
        if (dist < 0.6) { d.got = true; p.hp = Math.min(T.maxHp, p.hp + T.pickupHeal); this.emit('pickup'); }
      }
    }
    if (this.drops.length) this.drops = this.drops.filter(d => !d.got && d.t < 40);
    if (this.fight && !this.puppet && !this.onHit && !this.queue.length && !this.alive && !p.dead) {
      const f = this.fight; this.fight = null; this.calm = true; this.bolts = []; this.emit('clear', { sec: f.t });
    }
  }

  movePlayer(dt, inp) {
    const p = this.p, L = this.L;
    let mx = this.locked ? 0 : inp.mx, mz = this.locked ? 0 : inp.mz; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    p.crouch = !!inp.crouch && !this.locked;
    p.sprint = !!inp.sprint && mz > 0.3 && !inp.aim && !p.crouch && !inp.fire;
    p.eye = damp(p.eye, this.eyeLock ?? (p.crouch ? T.crouchEyeM : T.eyeM), T.eyeDampPerSec, dt);
    let sp = p.crouch ? T.crouchMps : p.sprint ? T.sprintMps : this.arms.length ? T.walkMps : T.strollMps;
    sp *= 1 + (T.aimMoveScale - 1) * this.aimK;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = -fz, rz = fx;
    const wx = (fx * mz + rx * mx) * sp, wz = (fz * mz + rz * mx) * sp;
    p.dashCd -= dt;
    if (inp.dash && p.dashCd <= 0 && !this.locked && this.arms.length) {
      const l = Math.hypot(wx, wz); p.dx = l > 0.1 ? wx / l : fx; p.dz = l > 0.1 ? wz / l : fz;
      p.dashT = T.dashSec; p.dashCd = T.dashCooldownSec; p.mercy = Math.max(p.mercy, T.dashInvulnSec); this.emit('dash');
    }
    if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dx * T.dashMps; p.vz = p.dz * T.dashMps; if (p.dashT <= 0) { p.vx = wx; p.vz = wz; } }
    else {
      const stopping = m < 0.05, rate = T.walkMps / (stopping ? T.stopSec : T.accelSec) * (p.ground ? 1 : T.airControl) * (wx * p.vx + wz * p.vz < 0 ? 2 : 1);
      const ex = wx - p.vx, ez = wz - p.vz, el = Math.hypot(ex, ez), k = Math.min(1, rate * dt / (el || 1));
      p.vx += ex * k; p.vz += ez * k;
    }
    // jump
    const g = 2 * T.jumpHeightM / (T.jumpRiseSec ** 2);
    p.jumpBuf = inp.jump && !this.locked ? T.jumpBufferMs / 1000 : p.jumpBuf - dt;
    p.air = p.ground ? 0 : p.air + dt;
    if (p.jumpBuf > 0 && (p.ground || (ON.coyote && p.air < T.coyoteMs / 1000 && p.vy <= 0 && !p.jumped))) {
      p.vy = g * T.jumpRiseSec; p.ground = false; p.jumped = true; p.jumpBuf = 0; this.emit('jump');
    }
    const ox = p.x, oz = p.z;
    L.move(p, p.vx * dt, p.vz * dt, T.bodyRadiusM, p.eye);
    for (const f of this.foes) if (!f.dead && !f.d.fly && Math.abs(f.y - p.y) < 1.5) {
      const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz), min = f.d.r + T.bodyRadiusM;
      if (d < min && d > 1e-4) L.move(p, dx / d * (min - d) * 0.5, dz / d * (min - d) * 0.5, T.bodyRadiusM);
    }
    const fl = L.floorAt(p.x, p.z);
    if (p.ground) { if (fl < p.y - 0.5) { p.ground = false; p.vy = 0; } else p.y = fl; }
    if (!p.ground) {
      p.vy -= g * (p.vy < 0 ? T.fallGravityScale : 1) * dt; p.y += p.vy * dt;
      const c = L.ceilAt(p.x, p.z); if (p.y + p.eye + 0.15 > c && p.vy > 0) p.vy = 0;
      if (p.y <= fl) { if (p.vy < -3) this.emit('land', { v: -p.vy }); p.y = fl; p.vy = 0; p.ground = true; p.jumped = false; }
    }
    const moved = Math.hypot(p.x - ox, p.z - oz); p.speed = moved / dt;
    if (p.ground) { p.stride += moved; if (p.stride > (p.sprint ? 2.3 : 1.7)) { p.stride = 0; this.emit('step'); } }
  }

  // ------------------------------------------------------------ shooting
  // The foe nearest the crosshair within `cone` radians.
  target(cone, maxD = 60) {
    const p = this.p, d = dirOf(p.yaw, p.pitch); let best = null, ba = cone;
    for (const f of this.foes) {
      if (f.dead) continue;
      const c = this.center(f), x = c[0] - p.x, y = c[1] - this.eyeY, z = c[2] - p.z, l = Math.hypot(x, y, z); if (l > maxD) continue;
      const a = Math.acos(clamp((x * d[0] + y * d[1] + z * d[2]) / l, -1, 1)) - Math.atan(f.d.r / l);
      if (a < ba && this.L.sees(p.x, this.eyeY, p.z, c[0], c[1], c[2])) { ba = a; best = f; }
    }
    return best;
  }
  center(f) { return [f.x, f.y + (f.d.fly ? 0 : f.d.h * 0.62), f.z]; }
  // Ray against a foe. Returns distance or -1; `this.head` says whether it struck the head.
  rayFoe(f, ox, oy, oz, dx, dy, dz, pad = 0) {
    this.head = false;
    const sph = (cx, cy, cz, r) => { const x = cx - ox, y = cy - oy, z = cz - oz, t = x * dx + y * dy + z * dz; if (t < 0) return -1; const q = x * x + y * y + z * z - t * t; return q > r * r ? -1 : t - Math.sqrt(r * r - q); };
    if (f.d.fly) return sph(f.x, f.y, f.z, f.d.r + pad);
    if (f.d.model) { const t = sph(f.x, f.y + f.d.h * 0.5, f.z, f.d.r + pad); return t; }
    const h = f.d.h, hr = 0.17 * (h / 1.8);
    const th = sph(f.x, f.y + h - hr, f.z, hr + pad * 0.5);
    // vertical cylinder
    const r = f.d.r * 0.85 + pad, x = ox - f.x, z = oz - f.z, a = dx * dx + dz * dz; let tb = -1;
    if (a > 1e-8) {
      const b = x * dx + z * dz, c = x * x + z * z - r * r, disc = b * b - a * c;
      if (disc >= 0) { const t = Math.max(0, (-b - Math.sqrt(disc)) / a), y = oy + dy * t - f.y; if (y > 0 && y < h - hr * 1.6) tb = t; else if (c < 0) tb = 0; }
    }
    if (th >= 0 && (tb < 0 || th < tb + 0.3)) { this.head = true; return th; }
    return tb;
  }

  weapons(dt, inp) {
    const p = this.p;
    this.cd -= dt; this.meleeCd -= dt; this.stasisCd -= dt; this.buf -= dt; this.swapT -= dt;
    this.bloom = approach(this.bloom, 0, T.bloomRecoverPerSec * dt);
    const a = this.arm, can = a && !this.locked && !this.hold;
    this.aimK = approach(this.aimK, can && inp.aim && this.reloadT <= 0 ? 1 : 0, dt / T.aimSec);
    if (!can) return;
    if (inp.slot >= 0 && inp.slot < this.arms.length) this.select(inp.slot);
    else if (inp.swap) this.select(this.cur + inp.swap);
    const A = this.arm, w = A.w;
    if (inp.fireP) this.buf = ON.buffer ? T.fireBufferMs / 1000 : 1e-3;
    if (inp.reload) this.reload();
    if (inp.melee && this.meleeCd <= 0) this.melee();
    if (inp.stasis && this.stasis && this.stasisCd <= 0) {
      this.stasisCd = T.stasisCooldownSec; let n = 0;
      for (const f of this.foes) if (!f.dead && Math.hypot(f.x - p.x, f.z - p.z) < T.stasisRadiusM) { f.frozen = f.d.boss ? T.stasisSec * 0.6 : T.stasisSec; f.st = 'move'; f.stT = 0; n++; }
      this.emit('stasis', { n });
    }
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { A.ammo = w.mag; this.emit('reloaded', { id: A.id }); } return; }
    if (this.swapT > 0 || this.cd > 0) return;
    const want = this.buf > 0 || inp.fireP || (inp.fire && (w.auto || this.touch));
    if (!want) { if (w.mag && A.ammo === 0 && this.cd < -T.autoReloadSec) this.reload(); return; }
    if (w.mag && A.ammo <= 0) { this.emit('empty'); this.reload(); return; }
    this.shoot(A);
  }

  shoot(A) {
    const p = this.p, w = A.w, L = this.L;
    this.cd = w.rateSec + (w.auto ? Math.max(this.cd, -1 / T.stepHz) : 0); this.buf = 0; if (w.mag) A.ammo--;
    this.stats.shots++;
    let yaw = p.yaw, pitch = p.pitch;
    const range = w.rangeM || T.rangeM, oy = this.eyeY;
    if (ON.assist && this.assist) {
      const f = this.target((this.touch ? T.assistTouchBendDeg : T.assistBendDeg) * D2R + (w.wide ? 0.06 : 0), range);
      if (f) {
        const d0 = dirOf(yaw, pitch);
        if (this.rayFoe(f, p.x, oy, p.z, ...d0) < 0) { const c = this.center(f); yaw = Math.atan2(c[0] - p.x, c[2] - p.z); pitch = Math.atan2(c[1] - oy, Math.hypot(c[0] - p.x, c[2] - p.z)); }
      }
    }
    const spread = (w.spreadDeg * (1 - this.aimK * (w.pellets > 1 ? 0.2 : 0.7)) + this.bloom * (1 - this.aimK * 0.5) + (p.speed > 3 && w.pellets === 1 ? 0.4 : 0)) * D2R;
    this.bloom = Math.min(4, this.bloom + w.bloomDeg); p.kick = Math.min(0.12, p.kick + w.kickDeg * D2R * (1 - this.aimK * 0.4));
    const ev = { id: A.id, ends: [], color: w.color };
    if (w.orb) {
      const d = dirOf(yaw, pitch);
      this.orbs.push({ x: p.x + d[0] * 0.4, y: oy - 0.1 + d[1] * 0.4, z: p.z + d[2] * 0.4, vx: d[0] * w.orb, vy: d[1] * w.orb, vz: d[2] * w.orb, t: 0, w });
      this.emit('fire', ev); return;
    }
    const dmg = new Map();
    for (let i = 0; i < w.pellets; i++) {
      const ang = this.r() * 6.283, rad = Math.sqrt(this.r()) * spread;
      const d = dirOf(yaw + Math.cos(ang) * rad, pitch + Math.sin(ang) * rad);
      let t = L.ray(p.x, oy, p.z, d[0], d[1], d[2], range, this.hit), hitF = null, head = false;
      for (const f of this.foes) {
        if (f.dead) continue;
        const q = this.rayFoe(f, p.x, oy, p.z, d[0], d[1], d[2], w.wide || 0);
        if (q >= 0 && q < t + (w.wide ? 0.3 : 0)) { t = q; hitF = f; head = this.head; }
      }
      for (const b of this.bolts) if (b.stone) { const x = b.x - p.x, y = b.y - oy, z = b.z - p.z, s = x * d[0] + y * d[1] + z * d[2]; if (s > 0 && s < t && x * x + y * y + z * z - s * s < 0.3) { b.dead = true; this.emit('pop', { x: b.x, y: b.y, z: b.z }); } }
      const e = { x: p.x + d[0] * t, y: oy + d[1] * t, z: p.z + d[2] * t, hit: !!hitF };
      if (hitF) {
        let k = w.dmg * (head ? T.headMult : 1); if (w.falloffM && t > w.falloffM) k *= Math.max(0.25, 1 - (t - w.falloffM) / w.falloffM);
        const o = dmg.get(hitF) || { k: 0, head: false, e, d }; o.k += k; o.head ||= head; dmg.set(hitF, o);
      } else if (t < range) { e.nx = this.hit.nx; e.ny = this.hit.ny; e.nz = this.hit.nz; e.wall = true; }
      ev.ends.push(e);
    }
    this.emit('fire', ev);
    if (dmg.size) this.stats.hits++;
    for (const [f, o] of dmg) {
      if (w.stun) f.stun = Math.max(f.stun, f.d.boss || f.d.armor ? 0 : w.stun * 0.4);
      if (w.push) { const k = w.push * (f.d.armor || f.d.boss ? 0.2 : 1); f.kx += o.d[0] * k; f.kz += o.d[2] * k; }
      this.damage(f, o.k, o.head, o.e, 'me');
    }
  }
  melee() {
    const p = this.p; this.meleeCd = T.meleeCooldownSec; this.emit('melee');
    for (const f of this.foes) {
      if (f.dead) continue; const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz);
      if (d > T.meleeRangeM + f.d.r || Math.abs(wrap(Math.atan2(dx, dz) - p.yaw)) > 0.9 || Math.abs(f.y - p.y) > 2.2) continue;
      const k = f.d.armor || f.d.boss ? 2 : 9; f.kx += dx / d * k; f.kz += dz / d * k;
      if (!f.d.boss && !f.d.armor) { f.stun = 0.7; f.st = 'move'; f.stT = 0; }
      const c = this.center(f); this.damage(f, T.meleeDamage, false, { x: c[0], y: c[1], z: c[2] }, 'me');
    }
  }

  damage(f, k, head, at, by) {
    if (f.dead) return;
    if (by === 'me' && this.buff) k *= this.buff;
    f.flash = T.hitFlashMs / 1000; f.hits++;
    if (this.onHit) { // health lives elsewhere
      this.emit('hit', { f, k, head, ...at, by }); f.hp = Math.max(1, f.hp - k); this.onHit(f, k, head, by);
      if (!this.puppet && !f.d.boss && !f.d.armor && k > 35 && f.st === 'wind') { f.st = 'hurt'; f.stT = 0; f.cd = Math.max(f.cd, 0.5); }
      return;
    }
    f.hp -= k; this.emit('hit', { f, k, head, ...at, by });
    if (!f.d.boss && !f.d.armor && k > 35 && f.st === 'wind' && f.hp > 0) { f.st = 'hurt'; f.stT = 0; f.cd = Math.max(f.cd, 0.5); }
    if (f.hp <= 0) this.kill(f, head, by);
  }
  kill(f, head, by) {
    f.dead = true; f.hp = 0; f.st = 'dead'; f.stT = 0; f.deadT = 0;
    if (this.fight) this.fight.left = Math.max(0, this.fight.left - 1);
    const last = !!this.fight && !this.queue.length && !this.alive;
    if (by === 'me') { this.stats.kills++; if (head) this.stats.heads++; this.stats.score += f.d.score + (head ? 25 : 0); this.streak++; this.streakT = T.streakResetSec + 1.5; }
    if (!f.d.soft && (this.r() < T.pickupChance || (this.p.hp < 40 && this.r() < 0.6) || f.d.armor)) this.drops.push({ x: f.x, y: this.L.floorAt(f.x, f.z), z: f.z, t: 0 });
    this.emit('kill', { f, head, by, last, streak: this.streak });
  }
  hurt(k, from) {
    const p = this.p; if (p.dead || p.god || p.mercy > 0) return false;
    k *= this.diff.dmg * (1 - this.ease);
    if (ON.lastSliver && p.hp < T.maxHp * T.lastSliverFrac * 2) k *= 1 - T.lastSliverArmor * 0.6;
    // one blow never takes a healthy player out
    if (ON.lastSliver && p.hp > T.maxHp * 0.3 && k >= p.hp) k = p.hp - 5;
    p.hp -= k; p.hurtT = 0; p.mercy = T.mercyMs / 1000 * 0.4; this.stats.hurt += k;
    this.emit('hurt', { k, ang: from ? wrap(Math.atan2(from.x - p.x, from.z - p.z) - p.yaw) : 0, by: from?.d?.name });
    if (p.hp <= 0) { p.hp = 0; p.dead = true; this.emit('down', { by: from?.d?.name || 'the dark' }); }
    return true;
  }
  revive() { const p = this.p; p.dead = false; p.hp = T.maxHp; p.hurtT = 9; p.mercy = 1.5; for (const a of this.arms) a.ammo = a.w.mag; this.reloadT = 0; }

  // ------------------------------------------------------------ enemies
  victim(f) {
    let best = this.p.dead ? null : this.p, bd = best ? Math.hypot(best.x - f.x, best.z - f.z) : 1e9;
    for (const q of this.peers) { if (q.dead) continue; const d = Math.hypot(q.x - f.x, q.z - f.z) * (q === f.tgt ? 0.8 : 1); if (d < bd) { bd = d; best = q; } }
    return best;
  }
  tokens(melee) { let n = 0; for (const f of this.foes) if (!f.dead && (f.st === 'wind' || f.st === 'fire') && (f.mode === 'melee') === melee) n++; return n; }
  walk(f, tx, tz, sp, dt) {
    f.repath -= dt;
    if (f.repath <= 0 || !f.path) { f.path = this.L.path(f.x, f.z, tx, tz) || []; f.pi = 0; f.repath = T.repathSec * (0.7 + this.r() * 0.6); }
    let w = f.path[f.pi]; if (!w) return false;
    let dx = w.x - f.x, dz = w.z - f.z, d = Math.hypot(dx, dz);
    if (d < 0.3) { f.pi++; w = f.path[f.pi]; if (!w) return false; dx = w.x - f.x; dz = w.z - f.z; d = Math.hypot(dx, dz); }
    const s = Math.min(d, sp * dt); this.L.move(f, dx / d * s, dz / d * s, 0.3); f.heading = Math.atan2(dx, dz); f.moved = s / dt;
    return true;
  }
  foe(f, dt) {
    f.stT += dt; f.flash -= dt; f.moved = 0;
    if (f.dead) { f.deadT += dt; if (f.d.fly) { f.vy = (f.vy || 0) - 14 * dt; f.y = Math.max(this.L.floorAt(f.x, f.z) + 0.15, f.y + f.vy * dt); } return; }
    const d = f.d, L = this.L;
    if (f.kx || f.kz) { L.move(f, f.kx * dt, f.kz * dt, 0.3); f.kx = damp(f.kx, 0, 8, dt); f.kz = damp(f.kz, 0, 8, dt); if (Math.abs(f.kx) + Math.abs(f.kz) < 0.05) f.kx = f.kz = 0; }
    if (f.frozen > 0) { f.frozen -= dt; f.speed = 0; return; }
    if (f.stun > 0) { f.stun -= dt; f.speed = 0; if (f.st === 'wind') { f.st = 'move'; f.stT = 0; } return; }
    const v = f.tgt = this.victim(f);
    if (!v) { f.speed = 0; f.st = 'move'; return; }
    const dx = v.x - f.x, dz = v.z - f.z, dist = Math.hypot(dx, dz) || 1e-3, face = Math.atan2(dx, dz);
    const c = this.center(f), ty = v.y + 1.3;
    f.visT -= dt; if (f.visT <= 0) { f.visT = 0.15 + this.r() * 0.1; f.vis = L.sees(c[0], c[1] + (d.fly ? 0 : 0.3), c[2], v.x, ty, v.z); }
    const inView = v !== this.p || Math.abs(wrap(Math.atan2(-dx, -dz) - v.yaw)) < 1.1;
    f.seen = f.vis && inView ? f.seen + dt : f.vis ? Math.max(f.seen, 0) + dt * 0.5 : 0;
    f.cd -= dt; f.special -= dt;
    const enraged = d.boss && f.hp < f.max * 0.5; if (enraged && !f.phase) { f.phase = 1; this.emit('phase', { f }); }
    const sp = d.mps * (enraged ? 1.2 : 1);

    if (f.st === 'hurt') { if (f.stT > T.recoilSec) { f.st = 'move'; f.stT = 0; } }
    else if (f.st === 'wind') {
      f.yaw = dampAngle(f.yaw, face, 10, dt);
      if (f.stT >= f.wind) {
        if (f.mode === 'melee') {
          f.st = 'act'; f.stT = 0;
          if (dist < d.far + 0.7 && Math.abs(v.y - f.y) < 1.6) this.strike(f, v, d.dmg);
          this.emit('swing', { f });
        } else if (f.mode === 'charge') { f.st = 'charge'; f.stT = 0; f.cx = dx / dist; f.cz = dz / dist; f.struck = false; this.emit('charge', { f }); }
        else if (f.mode === 'slam') { f.st = 'act'; f.stT = 0; this.emit('slam', { f }); if (dist < 4.5) this.strike(f, v, 16); }
        else { f.st = 'fire'; f.stT = 0; f.burst = d.burst + (enraged ? 1 : 0); f.bt = 0; }
      }
    } else if (f.st === 'fire') {
      f.yaw = dampAngle(f.yaw, face, 10, dt); f.bt -= dt;
      if (f.bt <= 0) { this.loose(f, v); f.burst--; f.bt = d.armor ? 0.11 : 0.16; if (f.burst <= 0) { f.st = 'move'; f.stT = 0; f.cd = d.cdSec * (0.75 + this.r() * 0.5) * (enraged ? 0.7 : 1); } }
    } else if (f.st === 'charge') {
      const ox = f.x, oz = f.z; L.move(f, f.cx * 13 * dt, f.cz * 13 * dt, 0.3); f.moved = Math.hypot(f.x - ox, f.z - oz) / dt;
      if (!f.struck && dist < 1.3) { f.struck = true; this.strike(f, v, 16); }
      if (f.stT > 0.7 || f.struck || f.moved < 3) { f.st = 'act'; f.stT = -0.5; f.cd = 1; }
    } else if (f.st === 'act') { if (f.stT > 0.45) { f.st = 'move'; f.stT = 0; if (f.mode === 'melee') f.cd = d.cdSec; } }
    else {
      const melee = d.atk === 'melee';
      let go = false;
      if (melee) { if (dist > d.near) go = true; }
      else if (!f.vis || dist > d.far) go = true;
      if (go) { if (!this.walk(f, v.x, v.z, sp, dt) && !melee && f.stT > 6 && dist > 25) this.relocate(f, v); }
      else if (!melee) {
        f.path = null; f.strafeT -= dt; if (f.strafeT <= 0) { f.strafe = -f.strafe; f.strafeT = 1 + this.r() * 2; }
        const back = dist < d.near ? -0.7 : 0, k = d.armor ? 0.3 : 0.55, sx = (dz / dist) * f.strafe * k + dx / dist * back, sz = (-dx / dist) * f.strafe * k + dz / dist * back;
        const ox = f.x, oz = f.z; L.move(f, sx * sp * dt, sz * sp * dt, 0.3); f.moved = Math.hypot(f.x - ox, f.z - oz) / dt; if (f.moved < sp * 0.15) f.strafe = -f.strafe;
      }
      f.yaw = dampAngle(f.yaw, go && !f.vis && f.heading !== undefined ? f.heading : face, T.turnPerSec, dt);
      // specials
      if (f.special <= 0 && f.vis) {
        if (d.summon && !this.onHit && f.summoned < 2 && f.hp < f.max * (0.7 - f.summoned * 0.35)) { f.summoned++; f.special = 5; for (let i = 0; i < 2; i++) { const s = L.snap(f.x + (i ? 1 : -1), f.z); this.spawn(d.summon, s.x, s.z); if (this.fight) { this.fight.total++; this.fight.left++; } } this.emit('summon', { f }); }
        else if (d.slam && dist < 4) this.wind(f, 'slam', 0.8);
        else if (d.charge && dist > 5 && dist < 16 && L.clear(f.x, f.z, v.x, v.z)) { this.wind(f, 'charge', 0.75); f.special = 6; }
        else if (d.blink) { this.blink(f, v); f.special = 3.5 + this.r() * 2; }
      }
      if (f.st === 'move' && f.cd <= 0) {
        const lim = Math.max(1, (melee ? T.meleeTokens : T.rangedTokens) + this.diff.tokens + this.peers.length);
        const ready = !ON.offscreen || inView || melee || f.seen > T.offscreenGraceSec + T.offscreenExtraSec;
        const free = !ON.tokens || d.boss || this.tokens(melee) < lim;
        if (melee ? dist <= d.far : f.vis && dist < d.far + 14 && f.seen > T.reactSec * 0.6) { if (ready && free) this.wind(f, melee ? 'melee' : d.atk, d.windSec * (inView ? 1 : 1.4)); }
      }
    }
    // keep apart
    for (const o of this.foes) if (o !== f && !o.dead && !!o.d.fly === !!d.fly) { const x = f.x - o.x, z = f.z - o.z, q = Math.hypot(x, z), m = (d.r + o.d.r) * 1.1; if (q < m && q > 1e-4) L.move(f, x / q * (m - q) * 0.3, z / q * (m - q) * 0.3, 0.3); }
    f.speed = f.moved;
    const fl = L.floorAt(f.x, f.z);
    if (d.fly) { f.alt = damp(f.alt, this.alt(f.x, f.z, d.fly + Math.sin(this.t * 0.8 + f.id) * 0.5), 2, dt); f.y = damp(f.y, fl + f.alt, 6, dt); } else f.y = fl;
  }
  wind(f, mode, sec) { f.wn = (f.wn || 0) + 1; f.st = 'wind'; f.stT = 0; f.mode = mode; f.wind = sec; f.path = null; this.emit('wind', { f, mode }); }
  strike(f, v, k) { if (v === this.p) this.hurt(k, f); } // other hunters judge their own wounds
  relocate(f, v) { const pts = (this.fight?.pts || []).filter(q => Math.hypot(q.x - v.x, q.z - v.z) > 6).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z)); if (pts[0]) { f.x = pts[0].x; f.z = pts[0].z; f.y = pts[0].y + f.alt; } f.stT = 0; }
  blink(f, v) {
    for (let i = 0; i < 10; i++) {
      const a = this.r() * 6.28, r = 4 + this.r() * 5, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r;
      if (!this.L.free(x, z, 0.4) || Math.abs(this.L.floorAt(x, z) - v.y) > 1.5 || !this.L.clear(v.x, v.z, x, z)) continue;
      this.emit('blink', { f, x: f.x, y: f.y, z: f.z }); f.x = x; f.z = z; f.y = this.L.floorAt(x, z); f.cd = Math.max(f.cd, 0.5); return;
    }
  }
  loose(f, v) {
    const d = f.d, c = this.center(f), fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    const ox = c[0] + fx * 0.4, oy = c[1] + (d.fly ? -0.15 : 0.25), oz = c[2] + fz * 0.4;
    let tx = v.x, ty = v.y + 1.25, tz = v.z; const dist = Math.hypot(tx - ox, ty - oy, tz - oz);
    const miss = ON.firstMiss && f.shots < T.firstShotsMiss && !d.boss; f.shots++;
    const err = miss ? 1.3 : 0.25 + dist * 0.025 + (v.speed > 3 ? 0.35 : 0), a = this.r() * 6.28, e = miss ? err : err * this.r();
    tx += Math.cos(a) * e * fz; tz -= Math.cos(a) * e * fx; ty += Math.sin(a) * e * 0.6;
    let b;
    if (d.atk === 'stone') { const t = clamp(dist / 16, 0.7, 1.4), g = 9.8; b = { x: ox, y: oy + 0.4, z: oz, vx: (tx - ox) / t, vy: (ty - oy - 0.4) / t + g * t / 2, vz: (tz - oz) / t, g, stone: 1 }; }
    else { const l = Math.hypot(tx - ox, ty - oy, tz - oz), v = Math.min(d.boltMps, 12 + l * 1.6); b = { x: ox, y: oy, z: oz, vx: (tx - ox) / l * v, vy: (ty - oy) / l * v, vz: (tz - oz) / l * v, g: 0, color: d.color }; }
    b.dmg = d.dmg; b.f = f; b.t = 0; this.bolts.push(b); this.emit('shoot', { f, b });
  }
  projectiles(dt) {
    const p = this.p, L = this.L;
    for (const b of this.bolts) {
      b.t += dt; b.vy -= b.g * dt;
      const sx = b.vx * dt, sy = b.vy * dt, sz = b.vz * dt, len = Math.hypot(sx, sy, sz), ux = sx / len, uy = sy / len, uz = sz / len;
      const wall = L.ray(b.x, b.y, b.z, ux, uy, uz, len, this.hit);
      const hits = (q, eye) => {
        const cx = q.x - b.x, cy = q.y + eye * 0.6 - b.y, cz = q.z - b.z, s = clamp(cx * ux + cy * uy + cz * uz, 0, wall);
        const hx = cx - ux * s, hy = cy - uy * s, hz = cz - uz * s;
        return Math.hypot(hx, hz) < (T.bodyRadiusM + 0.12) * T.hurtboxScale + 0.08 && Math.abs(hy) < eye * 0.6;
      };
      if (!p.dead && hits(p, p.eye)) { b.dead = true; this.hurt(b.dmg, b.f); continue; }
      for (const q of this.peers) if (!q.dead && hits(q, T.eyeM)) { b.dead = true; break; }
      if (b.dead) continue;
      if (wall < len) { b.dead = true; this.emit('impact', { x: b.x + ux * wall, y: b.y + uy * wall, z: b.z + uz * wall, nx: this.hit.nx, ny: this.hit.ny, nz: this.hit.nz, color: b.color, stone: b.stone }); continue; }
      b.x += sx; b.y += sy; b.z += sz; if (b.t > 4) b.dead = true;
    }
    if (this.bolts.length) this.bolts = this.bolts.filter(b => !b.dead);
    for (const o of this.orbs) {
      o.t += dt; const sx = o.vx * dt, sy = o.vy * dt, sz = o.vz * dt, len = Math.hypot(sx, sy, sz), ux = sx / len, uy = sy / len, uz = sz / len;
      for (const b of this.bolts) if (Math.hypot(b.x - o.x, b.y - o.y, b.z - o.z) < 1.3) { b.dead = true; this.emit('pop', { x: b.x, y: b.y, z: b.z }); }
      let done = false;
      for (const f of this.foes) { if (f.dead) continue; const t = this.rayFoe(f, o.x, o.y, o.z, ux, uy, uz, o.w.wide); if (t >= 0 && t <= len + 0.2) { this.stats.hits++; f.kx += ux * 4; f.kz += uz * 4; this.damage(f, o.w.dmg, false, { x: o.x, y: o.y, z: o.z }, 'me'); done = true; break; } }
      if (!done && L.ray(o.x, o.y, o.z, ux, uy, uz, len) < len) done = true;
      if (done || o.t > o.w.rangeM / o.w.orb) { o.dead = true; this.emit('burst', { x: o.x, y: o.y, z: o.z, color: o.w.color }); continue; }
      o.x += sx; o.y += sy; o.z += sz;
    }
    if (this.orbs.length) this.orbs = this.orbs.filter(o => !o.dead);
  }
  puppetFoe(f, dt) {
    f.stT += dt; f.flash -= dt; if (f.dead) { f.deadT += dt; if (f.d.fly) { f.vy = (f.vy || 0) - 14 * dt; f.y = Math.max(this.L.floorAt(f.x, f.z) + 0.15, f.y + f.vy * dt); } return; }
    if (f.nx === undefined) return;
    const ox = f.x, oz = f.z;
    if (Math.hypot(f.nx - f.x, f.nz - f.z) > 5) { f.x = f.nx; f.y = f.ny; f.z = f.nz; }
    f.x = damp(f.x, f.nx, 12, dt); f.y = damp(f.y, f.ny, 12, dt); f.z = damp(f.z, f.nz, 12, dt); f.yaw = dampAngle(f.yaw, f.nyaw, 12, dt);
    f.speed = damp(f.speed, Math.hypot(f.x - ox, f.z - oz) / dt, 8, dt);
  }

  // ------------------------------------------------------------ companion
  ally(a, dt) {
    const p = this.p; a.moved = 0; a.cd -= dt; a.shootT += dt;
    const dist = Math.hypot(p.x - a.x, p.z - a.z);
    let tgt = null, td = 30;
    for (const f of this.foes) { if (f.dead) continue; const d = Math.hypot(f.x - a.x, f.z - a.z); if (d < td) { const c = this.center(f); if (this.L.sees(a.x, a.y + 1.5, a.z, ...c)) { td = d; tgt = f; } } }
    a.tgt = tgt;
    if (dist > 30) { const s = this.L.snap(p.x - Math.sin(p.yaw) * 1.5, p.z - Math.cos(p.yaw) * 1.5); a.x = s.x; a.z = s.z; a.path = null; }
    else if (dist > (tgt ? 9 : 3.2) || (a.path && dist > 2.4 && !tgt)) this.walk(a, p.x, p.z, dist > 8 ? T.allySpeedMps : 3, dt);
    else a.path = null;
    a.y = this.L.floorAt(a.x, a.z); a.speed = a.moved;
    if (tgt) {
      a.yaw = dampAngle(a.yaw, Math.atan2(tgt.x - a.x, tgt.z - a.z), 10, dt);
      if (a.cd <= 0) { a.cd = T.allyFireSec * (0.7 + this.r() * 0.6); a.shootT = 0; const c = this.center(tgt); this.emit('allyfire', { a, x: c[0], y: c[1], z: c[2] }); if (!this.puppet || this.onHit) this.damage(tgt, (a.dmg || T.allyDamage) * (tgt.d.boss ? 0.5 : 1), false, { x: c[0], y: c[1], z: c[2] }, 'ally'); }
    } else a.yaw = dampAngle(a.yaw, a.moved > 0.1 ? a.heading : Math.atan2(p.x - a.x, p.z - a.z), 6, dt);
  }
}
