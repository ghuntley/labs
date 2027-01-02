// Piloting: courses through hazards, hauling, surveying, formation flying and gunnery.
import { Mission, meter, clock, IDLE } from './base.js';
import { T } from '../tuning.js';
import { clamp, damp, wrap } from '../util.js';

const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class Fly extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.mode = def.mode; this.ground = !!def.ground;
    this.p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, bank: 0, speed: 0, vx: 0, vy: 0, vz: 0 };
    this.top = (def.speed || T.flySpeed); this.hp = 100; this.energy = 1; this.mercy = 0; this.dodge = 0; this.dodgeCd = 0; this.fireCd = 0; this.regen = 0;
    this.gates = []; this.gi = 0; this.rocks = []; this.items = []; this.foes = []; this.bolts = []; this.carry = 0; this.got = 0; this.streak = 0; this.arena = def.arena || 1600;
    this.controls = { stick: true, a: def.gun ? 'Fire' : 'Boost', b: def.gun ? 'Dodge' : 'Boost', fly: true };
    if (!def.gun) this.controls.b = 'Dodge';
    this.stats = {}; this.ammo = def.ammo || 0; this.kick = 0; this.sync = 1; this.turb = 0;
    this.build();
    this.p.speed = this.top * 0.6;
  }
  build() {
    const d = this.def, r = this.r;
    if (this.mode === 'course' || this.mode === 'sync' || this.mode === 'hover') {
      let x = 0, y = 0, z = 0, yaw = 0, pitch = 0; const gap = d.gap || 420;
      for (let i = 0; i < d.gates; i++) {
        yaw += r.range(-1, 1) * (d.bend ?? 0.35); pitch = this.ground ? 0 : clamp(pitch + r.range(-1, 1) * 0.18, -0.3, 0.3) * 0.8 + (d.rise || 0);
        const v = dirOf(yaw, pitch); x += v[0] * gap; y += v[1] * gap; z += v[2] * gap;
        const last = i === d.gates - 1;
        this.gates.push({ i, x, y, z, dx: v[0], dy: v[1], dz: v[2], r: (d.gateR || 45) * (last && d.squeeze ? 0.6 : 1) * (d.squeeze ? 1.3 - 0.6 * i / d.gates : 1), last });
        if (i > 0) for (let k = 0; k < (d.hazards || 0); k++) {
          const u = r.range(0.25, 0.8), a = r.range(0, 6.28), off = r.range(25, 150);
          this.rocks.push({ x: x - v[0] * gap * u + Math.cos(a) * off, y: this.ground ? 0 : y - v[1] * gap * u + Math.sin(a) * off, z: z - v[2] * gap * u + (this.ground ? Math.sin(a) * off : 0), r: r.range(10, 26) * (d.hazardK || 1), v: k % 4, spin: r.range(0, 6), vx: d.drift ? r.range(-20, 20) : 0 });
        }
      }
      this.stats.Gates = 0;
      if (this.mode === 'sync') this.lead = { x: 0, y: 0, z: -200, yaw: 0, pitch: 0, s: 0 };
    } else if (this.mode === 'haul' || this.mode === 'survey') {
      this.dock = { x: 0, y: 0, z: -500, r: 90 };
      for (let i = 0; i < d.items; i++) {
        const a = (i / d.items) * 6.28 + r.range(-0.3, 0.3), R = r.range(500, this.arena * 0.8);
        this.items.push({ i, x: Math.cos(a) * R, y: r.range(-200, 200), z: -500 + Math.sin(a) * R, r: d.itemR || 30, scan: 0, taken: false, first: i < (d.first || 0), kind: i < (d.first || 0) ? 'pod' : d.item || 'crate' });
      }
      for (let i = 0; i < (d.hazards || 0); i++) { const a = r.range(0, 6.28), R = r.range(250, this.arena); this.rocks.push({ x: Math.cos(a) * R, y: r.range(-250, 250), z: -500 + Math.sin(a) * R, r: r.range(15, 45), v: i % 4, spin: r.range(0, 6), vx: 0 }); }
      this.stats[this.mode === 'haul' ? 'Delivered' : 'Surveyed'] = 0;
    } else if (this.mode === 'attack') {
      this.boss = { x: 0, y: 0, z: -1400, r: 120, shield: 100, hp: 100, yaw: 1.2, fireT: 3, charge: 0 };
      this.nodes = [[-110, 60, -150], [110, 60, -150], [-100, 80, 170], [100, 80, 170], [-170, -20, 40], [170, -20, 40]].slice(0, d.nodes || 6).map(([x, y, z], i) => ({ i, ox: x, oy: y, oz: z, x: 0, y: 0, z: 0, hp: 8, r: 40 }));
      this.placeNodes(); this.stats = { 'Shield nodes broken': 0, 'Shots dodged': 0 }; this.spawnT = 6;
    }
  }
  placeNodes() { const b = this.boss, c = Math.cos(b.yaw), s = Math.sin(b.yaw); for (const n of this.nodes) { n.x = b.x + n.ox * c + n.oz * s; n.y = b.y + n.oy; n.z = b.z - n.ox * s + n.oz * c; } }

  get goalObj() {
    if (this.gates.length) return this.mode === 'sync' ? this.lead : this.gates[Math.min(this.gi, this.gates.length - 1)];
    if (this.mode === 'attack') { const l = [...this.nodes.filter(n => n.hp > 0), ...this.foes]; return l.sort((a, b) => this.aimErr(a) + (a.ox === undefined ? 0.5 : 0) - this.aimErr(b) - (b.ox === undefined ? 0.5 : 0))[0] || this.boss; }
    if (this.mode === 'haul' && (this.carry >= (this.def.cap || 3) || (this.carry && !this.items.some(i => !i.taken)))) return this.dock;
    let l = this.items.filter(i => !i.taken); if (l.some(i => i.first)) l = l.filter(i => i.first);
    return l.sort((a, b) => dist(a, this.p) - dist(b, this.p))[0] || this.dock;
  }
  get fwd() { return dirOf(this.p.yaw, this.p.pitch); }
  aimErr(o) { const f = this.fwd, d = dist(o, this.p) || 1; return Math.acos(clamp(((o.x - this.p.x) * f[0] + (o.y - this.p.y) * f[1] + (o.z - this.p.z) * f[2]) / d, -1, 1)); }

  damage(n, why) {
    if (this.mercy > 0 || this.dodge > 0) return;
    n *= this.hurt;
    // The last sliver is generous once.
    if (this.hp - n <= 0 && this.hp > 12 && !this.saved) { this.saved = true; n = this.hp - 5; }
    this.hp -= n; this.mercy = T.flyMercyS; this.streak = 0;
    this.emit('hurt', { n }); this.sfx('hit'); if (this.r() < 0.5) this.bark('fly.hit');
    if (this.hp <= 0) { this.hp = 0; this.emit('crash'); this.lose(why || this.def.fail || 'Hull breached.'); }
  }
  onAid(k) { this.hp = Math.min(100, this.hp + 25 * k); this.energy = 1; }

  tick(dt, inp) {
    const p = this.p, d = this.def;
    this.mercy -= dt; this.dodgeCd -= dt; this.fireCd -= dt; this.dodge -= dt;
    // steering
    let sx = inp.x, sy = this.ground ? 0 : inp.y;
    const g = this.goalObj;
    if (inp.touch && g && this.mode !== 'sync') { // gentle pursuit help on touch screens
      const [ex, ey] = this.errTo(g); if (Math.abs(ex) < 0.6 && Math.abs(sx) < 0.5) { sx += clamp(-ex * 1.5, -0.4, 0.4) * 0.6; sy += clamp(ey * 1.5, -0.4, 0.4) * 0.6; }
    }
    if (d.turb) { this.turb += dt; const k = d.turb * (0.5 + 0.5 * Math.sin(this.t * 0.7)); sx += Math.sin(this.turb * 1.3) * k + Math.sin(this.turb * 3.1) * k * 0.4; sy += Math.cos(this.turb * 1.1) * k; }
    this.kick = damp(this.kick, 0, 3, dt); sx += this.kick;
    const turn = T.flyTurnRadS * (d.turn || 1);
    p.vyaw = damp(p.vyaw, -sx * turn, T.flyTurnRespPerS, dt); p.vpitch = damp(p.vpitch, sy * turn * 0.8, T.flyTurnRespPerS, dt);
    p.yaw = wrap(p.yaw + p.vyaw * dt); p.pitch = clamp(p.pitch + p.vpitch * dt, -1.2, 1.2);
    if (Math.abs(sy) < 0.05) p.pitch = damp(p.pitch, 0, 0.6, dt);
    p.bank = damp(p.bank, p.vyaw / turn * T.flyBankRad, 5, dt);
    // speed
    const wantBoost = d.gun ? !!inp.c : inp.a;
    if (this.energy <= 0.02) this.tired = true; if (this.energy > 0.3) this.tired = false;
    this.boosting = wantBoost && !this.tired;
    if (this.boosting) { if (!this.wasB) { this.sfx('boost'); if (this.r() < 0.15) this.bark('fly.boost'); } this.energy = Math.max(0, this.energy - T.flyBoostDrainPerS * dt); this.regen = 0.8; }
    else if ((this.regen -= dt) < 0) this.energy = Math.min(1, this.energy + T.flyBoostRegenPerS * dt);
    this.wasB = this.boosting;
    let target = this.top * (this.boosting ? T.flyBoostMul : 1) * (1 - this.carry * 0.06);
    if (this.mode === 'sync') { const ahead = this.leadGap(); target = this.top * clamp(1 + (ahead - 120) / 250, 0.6, 1.6) * (this.boosting ? 1.2 : 1); }
    if (this.ground) target *= 1 + clamp(inp.y, -1, 1) * 0.3;
    p.speed = damp(p.speed, target, T.flyAccelPerS, dt);
    // dodge
    if (inp.bP) { if (this.dodgeCd <= 0) { this.dodge = T.flyDodgeS; this.dodgeCd = T.flyDodgeCdS; this.dside = sx < -0.1 ? -1 : 1; this.sfx('dodge'); this.emit('dodge'); } else if (this.dodgeCd < T.inputBufferS) this.queued = true; }
    else if (this.queued && this.dodgeCd <= 0) { this.queued = false; this.dodge = T.flyDodgeS; this.dodgeCd = T.flyDodgeCdS; this.dside = 1; this.sfx('dodge'); this.emit('dodge'); }
    const f = this.fwd, rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), side = this.dodge > 0 ? this.dside * T.flyDodgeSpeed * (this.top / 150) : 0;
    p.vx = damp(p.vx, f[0] * p.speed + rx * side, side ? 12 : T.flyGripPerS, dt); p.vy = damp(p.vy, f[1] * p.speed, T.flyGripPerS, dt); p.vz = damp(p.vz, f[2] * p.speed + rz * side, side ? 12 : T.flyGripPerS, dt);
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    // hazards
    for (const o of this.rocks) {
      o.x += o.vx * dt; o.spin += dt * 0.3;
      const dd = dist(o, p), hit = o.r + 8 * T.flyHurtbox * (d.size || 1);
      if (dd < hit) {
        if (this.mercy <= 0) { this.damage(18, d.fail); p.speed *= 0.5; }
        const k = (hit - dd) / (dd || 1); p.x += (p.x - o.x) * k; p.y += this.ground ? 0 : (p.y - o.y) * k; p.z += (p.z - o.z) * k; o.near = true;
      } else if (dd < hit + T.flyNearM * (this.top / 150) && !o.near) { o.near = true; this.count('Near misses'); this.good(20, 'Near miss'); this.sfx('whoosh'); if (this.r() < 0.12) this.bark('fly.near'); }
    }
    if (this.over) return;
    if (this.mode === 'course' || this.mode === 'hover') this.course(dt);
    else if (this.mode === 'sync') this.formation(dt);
    else if (this.mode === 'attack') this.attack(dt, inp);
    else this.gather(dt);
    // keep inside the arena
    if (!this.gates.length) {
      const c = this.boss || this.dock, dd = dist(c, p);
      if (dd > this.arena * 1.25) { if (!this.outside) { this.outside = true; this.say('Leaving the area. Turn back.', 'bad'); } const [ex, ey] = this.errTo(c); p.yaw += ex * dt; p.pitch += ey * dt; } else this.outside = false;
    }
  }
  errTo(o) { const dx = o.x - this.p.x, dy = o.y - this.p.y, dz = o.z - this.p.z; return [wrap(Math.atan2(-dx, -dz) - this.p.yaw), Math.atan2(dy, Math.hypot(dx, dz)) - this.p.pitch]; }

  course() {
    const g = this.gates[this.gi], p = this.p, dd = dist(g, p), along = (p.x - g.x) * g.dx + (p.y - g.y) * g.dy + (p.z - g.z) * g.dz;
    const R = g.r * 1.25 * Math.sqrt(this.assist);
    if (dd < R || (along > 0 && dd < R * 6)) {
      if (dd < R * 1.3) { this.streak++; this.count('Gates'); this.good(20 + this.streak * 5); this.sfx('gate', 1, this.streak); this.emit('gate', { i: g.i }); this.energy = Math.min(1, this.energy + 0.15); }
      else { if (g.last) { if (!g.told) { g.told = true; this.say('Missed the approach. Come around.', 'bad'); } return; } this.streak = 0; this.count('Gates missed'); this.sfx('bad'); this.emit('missgate', { i: g.i }); if ((this.stats['Gates missed']) > (this.def.misses ?? 5)) return this.lose('Too far off course.'); }
      this.gi++; this.setProgress(Math.min(0.999, this.gi / this.gates.length));
      if (this.gi >= this.gates.length) this.win(this.hp / 100 * 0.6 + (this.stats.Gates / this.gates.length) * 0.6 - 0.15);
    }
  }
  leadAt(s) {
    const gap = this.def.gap || 420, i = Math.floor(s / gap), u = s / gap - i, a = i === 0 ? { x: 0, y: 0, z: 0 } : this.gates[Math.min(i, this.gates.length) - 1], b = this.gates[Math.min(i, this.gates.length - 1)];
    return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u];
  }
  leadGap() { const f = this.fwd, L = this.lead; return (L.x - this.p.x) * f[0] + (L.y - this.p.y) * f[1] + (L.z - this.p.z) * f[2]; }
  formation(dt) {
    const L = this.lead, total = (this.def.gap || 420) * this.gates.length;
    L.s = Math.min(total, (L.s || 200) + this.top * dt);
    const a = this.leadAt(L.s), b = this.leadAt(Math.min(total, L.s + 60));
    // The leader weaves; the wingman slot sits behind.
    const w = Math.sin(this.t * 0.8) * 50, h = Math.cos(this.t * 0.55) * 30;
    const yaw = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
    if (L.s < total - 60) { L.yaw += wrap(yaw - L.yaw) * Math.min(1, dt * 3); L.pitch = damp(L.pitch, Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])), 3, dt); }
    L.x = a[0] + Math.cos(L.yaw) * w; L.y = a[1] + h; L.z = a[2] - Math.sin(L.yaw) * w;
    const e = this.aimErr(L), ok = e < 0.22 * this.assist;
    this.inSync = ok; this.sync = clamp(this.sync + (ok ? 0.12 : -0.1 * this.hurt) * dt, 0, 1);
    if (ok) this.held = (this.held || 0) + dt;
    if (this.sync <= 0) return this.lose('You fell out of step with Astro. Follow his lead.');
    if (!ok && this.sync < 0.5 && !this.warned) { this.warned = true; this.say('Drifting out of formation!', 'bad'); this.sfx('warn'); } if (this.sync > 0.8) this.warned = false;
    this.gi = Math.min(this.gates.length - 1, Math.floor(L.s / (this.def.gap || 420)));
    this.setProgress(Math.min(0.999, L.s / total));
    if (L.s >= total) { delete this.stats.Gates; this.stats['In formation'] = `${Math.round(this.held / this.t * 100)}%`; this.win(this.held / this.t * 1.15); }
  }
  gather(dt) {
    const d = this.def, p = this.p, prio = this.items.some(i => i.first && !i.taken);
    for (const it of this.items) {
      if (it.taken || (prio && !it.first)) continue;
      const dd = dist(it, p);
      if (this.mode === 'haul') {
        if (this.carry >= (d.cap || 3)) break;
        if (dd < it.r * 5) { const k = Math.min(1, dt * 4); it.x += (p.x - it.x) * k; it.y += (p.y - it.y) * k; it.z += (p.z - it.z) * k; } // tractor pull
        if (dd < it.r * T.flyPickupMul) { it.taken = true; this.carry++; this.sfx('pickup', 1, this.carry); this.emit('pickup', { i: it.i }); this.bark('fly.cargo'); if (it.first) this.say('Survivors aboard.', 'good'); }
      } else if (dd < it.r * 6) {
        it.scan += dt / ((d.scanS || 1.5) / this.boost);
        if (!it.pinged) { it.pinged = true; this.sfx('scan'); }
        if (it.scan >= 1) { it.taken = true; this.got++; this.count('Surveyed'); this.good(60); this.sfx('chime'); this.emit('scanned', { i: it.i }); this.bark('fly.scan'); if (d.names?.[it.i]) this.say(d.names[it.i], 'good'); }
      }
    }
    if (this.mode === 'haul' && this.carry && dist(this.dock, p) < this.dock.r * 1.4) {
      this.got += this.carry; this.count('Delivered', this.carry); this.good(50 * this.carry); this.carry = 0; this.sfx('dock'); this.emit('drop'); this.bark('fly.drop');
    }
    this.setProgress(Math.min(0.999, (this.got + this.carry * 0.4) / this.items.length));
    if (this.got >= this.items.length) this.win(this.hp / 100 * 0.7 + clamp(1.4 - this.t / (d.par || 120), 0, 0.5));
  }

  attack(dt, inp) {
    const b = this.boss, p = this.p, d = this.def;
    b.yaw += dt * 0.03; this.placeNodes();
    const bd = dist(b, p);
    if (bd < b.r) { this.damage(15); const k = (b.r - bd) / bd; p.x += (p.x - b.x) * k; p.y += (p.y - b.y) * k + 5; p.z += (p.z - b.z) * k; }
    // gun
    const cone = (inp.touch ? T.flyAssistTouchDeg : T.flyAssistDeg) * this.assist * Math.PI / 180;
    let lock = null, le = cone; for (const o of [...this.nodes, ...this.foes]) { if (o.hp <= 0 || dist(o, p) > 1500) continue; const e = this.aimErr(o) - Math.atan(o.r / dist(o, p)); if (e < le) { le = e; lock = o; } }
    this.lock = lock;
    if ((inp.a || inp.down || (inp.touch && lock && inp.auto)) && this.fireCd <= 0 && this.ammo > 0) {
      this.fireCd = T.flyFireS; this.ammo--;
      const f = this.fwd; let v = f;
      if (lock) { const dd = dist(lock, p); v = [(lock.x - p.x) / dd, (lock.y - p.y) / dd, (lock.z - p.z) / dd]; }
      this.bolts.push({ x: p.x, y: p.y, z: p.z, vx: v[0] * T.flyBoltSpeed, vy: v[1] * T.flyBoltSpeed, vz: v[2] * T.flyBoltSpeed, t: 1.8, mine: true, home: lock });
      this.kick += (this.r() < 0.5 ? -1 : 1) * (d.recoil || 0.5); this.sfx('cannon'); this.emit('fire');
    } else if (inp.aP && this.ammo <= 0) this.deny('Out of ammunition.');
    // boss guns: a visible charge, then a spread
    b.fireT -= dt;
    if (b.fireT < T.flyTelegraphS && !b.charging) { b.charging = true; this.sfx('charge'); this.emit('telegraph'); }
    b.charge = b.charging ? clamp(1 - b.fireT / T.flyTelegraphS, 0, 1) : 0;
    if (b.fireT <= 0) {
      b.charging = false; b.fireT = (d.rate || 2.6) * (this.progress > 0.5 ? 0.75 : 1) / Math.sqrt(this.hurt) + this.r.range(0, 0.8);
      this.volley(b, 3 + (this.progress > 0.5 ? 2 : 0), 420);
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.foes.length < (d.drones ?? 2)) { this.spawnT = 14; this.foes.push({ x: b.x + this.r.range(-200, 200), y: b.y + 150, z: b.z, hp: 2, r: 22, a: this.r.range(0, 6), fireT: 3, vx: 0, vy: 0, vz: 0 }); this.emit('spawn'); }
    for (const e of this.foes) {
      e.a += dt * 0.5; const tx = p.x + Math.cos(e.a) * 350 + p.vx * 2, ty = p.y + Math.sin(e.a * 1.3) * 100, tz = p.z + Math.sin(e.a) * 350 + p.vz * 2;
      e.vx = damp(e.vx, (tx - e.x) * 0.8, 2, dt); e.vy = damp(e.vy, (ty - e.y) * 0.8, 2, dt); e.vz = damp(e.vz, (tz - e.z) * 0.8, 2, dt);
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.fireT -= dt;
      if (e.fireT <= 0) { e.fireT = 3.5 / Math.sqrt(this.hurt); if (this.aimErr(e) < 1.0) this.volley(e, 1, 380); }
    }
    for (const s of this.bolts) {
      s.t -= dt;
      if (s.home && s.home.hp > 0) { const dd = dist(s, s.home) || 1, k = Math.min(1, dt * 6); s.vx += ((s.home.x - s.x) / dd * T.flyBoltSpeed - s.vx) * k; s.vy += ((s.home.y - s.y) / dd * T.flyBoltSpeed - s.vy) * k; s.vz += ((s.home.z - s.z) / dd * T.flyBoltSpeed - s.vz) * k; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.mine) {
        for (const o of [...this.nodes, ...this.foes]) if (o.hp > 0 && dist(o, s) < o.r * 1.4) {
          s.t = 0; o.hp -= 1 * (this.boost > 1.2 ? 1.5 : 1); o.flash = 1; this.emit('spark', { x: s.x, y: s.y, z: s.z }); this.sfx('zap');
          if (o.hp <= 0) {
            this.emit('kill', { x: o.x, y: o.y, z: o.z, big: o.ox !== undefined }); this.sfx('boom');
            if (o.ox !== undefined) { this.count('Shield nodes broken'); this.good(120); this.ammo += 10; this.bark('cmd.breach'); } else { this.count('Drones downed'); this.good(50); this.ammo += 3; }
          }
          break;
        }
        if (s.t > 0 && !s.home && dist(s, b) < b.r * 0.8) { s.t = 0; this.emit('shield', { x: s.x, y: s.y, z: s.z }); }
      } else {
        const dd = dist(s, p);
        if (dd < 16 * T.flyHurtbox + 6) { if (this.dodge > 0) { if (!s.dodged) { s.dodged = true; this.count('Shots dodged'); this.good(30, 'Dodged'); } } else { s.t = 0; this.damage(16, 'The Tub broke apart. Dodge when the cruiser’s guns flare.'); } }
      }
    }
    for (const o of this.nodes) o.flash = Math.max(0, (o.flash || 0) - dt * 5);
    this.bolts = this.bolts.filter(s => s.t > 0); this.foes = this.foes.filter(e => e.hp > 0);
    const tot = this.nodes.length * 8, left = this.nodes.reduce((a, n) => a + Math.max(0, n.hp), 0);
    b.shield = left / tot * 100;
    this.setProgress(Math.min(0.999, 1 - left / tot));
    if (left <= 0) return this.win(0.35 + this.hp / 100 * 0.7);
    if (this.ammo <= 0 && !this.bolts.some(s => s.mine)) { if (this.progress > 0.6) this.win(0.3); else this.lose('Out of ammunition with their shields still up. Fire when the reticle locks.'); }
  }
  volley(o, n, sp) {
    const p = this.p, dd = dist(o, p), t = dd / sp; this.shots = (this.shots || 0) + 1;
    const miss = this.shots === 1 ? 80 : 0; // the first shot misses
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28, s = i ? 45 : 0;
      const tx = p.x + p.vx * t * 0.8 + Math.cos(a) * s + miss, ty = p.y + p.vy * t * 0.8 + Math.sin(a) * s, tz = p.z + p.vz * t * 0.8;
      const l = Math.hypot(tx - o.x, ty - o.y, tz - o.z);
      this.bolts.push({ x: o.x, y: o.y, z: o.z, vx: (tx - o.x) / l * sp, vy: (ty - o.y) / l * sp, vz: (tz - o.z) / l * sp, t: t + 1.5 });
    }
    this.sfx('enemyfire');
  }

  hud() {
    const m = [meter(this.def.hpName || 'Hull', this.hp / 100, null, this.hp < 35 ? 'bad' : 'good')];
    if (!this.def.gun) m.push(meter(this.ground ? 'Stamina' : 'Boost', this.energy, null, 'cool'));
    const st = [];
    if (this.mode === 'sync') m.push(meter('Formation', this.sync, this.inSync ? 'In step' : 'Drifting', this.inSync ? 'good' : 'bad'));
    if (this.mode === 'attack') { m.push(meter('Enemy shields', this.boss.shield / 100, null, 'gold')); st.push(['Rounds', this.ammo]); }
    else if (this.mode === 'haul') { st.push(['Delivered', `${this.got}/${this.items.length}`], ['Aboard', `${this.carry}/${this.def.cap || 3}`]); }
    else if (this.mode === 'survey') st.push(['Surveyed', `${this.got}/${this.items.length}`]);
    else if (this.mode !== 'sync') st.push(['Gate', `${this.gi}/${this.gates.length}`]);
    if (this.limit) st.push(['Time', clock(this.left)]);
    const g = this.goalObj; let info;
    if (g) info = { title: g === this.dock ? `Return to ${this.def.dock || 'the dock'}` : g === this.lead ? 'Hold formation' : this.mode === 'attack' ? (this.lock ? 'Target locked' : 'Bring a shield node into the reticle') : this.mode === 'survey' ? (g.scan > 0 ? `Scanning ${Math.round(g.scan * 100)}%` : 'Fly close to scan') : this.mode === 'haul' ? (g.first ? 'Reach the survivors' : `Collect ${this.def.what || 'cargo'}`) : g.last ? (this.def.end || 'Final approach') : 'Next waypoint', text: `${Math.round(dist(g, this.p))} m` };
    return { goal: this.def.goal, meters: m, stats: st, actions: [], info };
  }
  marks() {
    const g = this.goalObj, out = [];
    if (this.mode === 'attack') { for (const n of this.nodes) if (n.hp > 0) out.push({ x: n.x, y: n.y, z: n.z, icon: 'target', tone: n === this.lock ? 'gold' : 'bad', edge: n === g, bar: n.hp / 8 }); for (const e of this.foes) out.push({ x: e.x, y: e.y, z: e.z, icon: 'enemy', tone: 'bad' }); return out; }
    if (g) out.push({ x: g.x, y: g.y, z: g.z, icon: g === this.dock ? 'home' : 'diamond', tone: 'gold', edge: true, bar: g.scan > 0 ? g.scan : undefined });
    if (this.mode === 'haul' || this.mode === 'survey') for (const i of this.items) if (!i.taken && i !== g) out.push({ x: i.x, y: i.y, z: i.z, icon: 'dot', tone: 'dim' });
    return out;
  }
  pose() { return { x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.p.yaw }; }
  think() {
    const g = this.goalObj; if (!g) return IDLE;
    let [ex, ey] = this.errTo(g);
    // steer around whatever is just ahead
    for (const o of this.rocks) { const dd = dist(o, this.p); if (dd < this.top + o.r && this.aimErr(o) < Math.atan((o.r + this.top / 6) / dd)) { const [ox] = this.errTo(o); ex = ox > 0 ? -0.8 : 0.8; break; } }
    if (this.boss && dist(this.boss, this.p) < 330) { this.away = 2; }
    if (this.away > 0) { this.away -= 1 / 30; const [bx] = this.errTo(this.boss); ex = bx > 0 ? -1 : 1; ey = 0.3; if (dist(this.boss, this.p) > 700) this.away = 0; }
    const threat = this.bolts.some(s => !s.mine && dist(s, this.p) < 120);
    return { ...IDLE, x: clamp(-ex * 3, -1, 1), y: clamp(ey * 3, -1, 1), a: this.def.gun ? !!this.lock : (Math.abs(ex) < 0.15 && this.energy > 0.5 && this.mode !== 'sync' && dist(g, this.p) > 400), bP: threat };
  }
}
