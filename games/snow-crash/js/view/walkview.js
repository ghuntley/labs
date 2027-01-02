// Draws exploration, escapes and Fido's yard.
import * as THREE from '../gfx/three.js';
import { model } from '../gfx/models.js';
import { lit } from '../gfx/mats.js';
import { FootView, bodyOf, peerBody, gait, place } from './common.js';
import { wield, Hound, META_SETS, extra } from '../world/cast.js';
import { T } from '../../core/tuning.js';
import { clamp, damp, dampAngle, wrap, lerp } from '../../core/util.js';

const PROP = {
  ustorit: [['sheath', 1.1], ['guitar', 0.9], null], corridor: [['amp', 0], ['amp', 0], ['vial', 1]],
  villa: [['computer', 1], null, null], zone: [['vial', 0.5], ['vial', 0.5], ['vial', 0.5]], deck: [['crate', 0], ['poon', 1], ['reason', 0.6]],
};
const TALKERS = { bigboard: ['clint', 'civ3', 'juanita'], gossip: ['suit', 'civ2', 'clint'] };
const WAITING = { find: 'chuck' };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const GOLD = 0xffb030, CYAN = 0x40c8ff;

export class WalkView extends FootView {
  static needs(g) {
    const cast = new Set(), models = new Set(['props', 'street']);
    if (g.hound) { models.add('rathing'); ['civ', 'civ3', 'heavy', 'clint'].forEach(c => cast.add(c)); }
    else cast.add(bodyOf(g.pov, g.set));
    for (const f of g.foes) cast.add(f.who);
    if (g.guide) cast.add(bodyOf(g.guide.who, g.set));
    if (g.set === 'blacksun') for (const t of TALKERS[g.goal] || []) cast.add(t);
    if (WAITING[g.goal]) cast.add(bodyOf(WAITING[g.goal], g.set));
    if (g.cargo) models.add('rathing');
    if (g.shared) cast.add(peerBody(g));
    return { cast: [...cast], models: [...models] };
  }

  constructor(V, g, S) {
    super(V, g, S);
    this.meta = META_SETS.has(g.set);
    this.col = this.meta ? CYAN : GOLD;
    if (g.hound) { this.dog = new Hound(1.3); this.root.add(this.dog.root); this.me = this.dog; }
    else {
      this.me = this.hero();
      if (g.pov === 'hiro' && g.foes.length && g.goal !== 'infiltrate') { wield(this.me, 'katana'); if (this.me.back) this.me.back.visible = false; this.armed = true; }
      if (g.pov === 'yt' && g.p.stun) { wield(this.me, 'loogie'); this.gun = true; }
    }
    if (g.guide) this.guide = this.add(g.guide.who);
    this.foes = new Map();
    this.items = g.items.map((it, i) => {
      if (it.person) { const a = this.add((TALKERS[g.goal] || ['clint'])[i % 3], { idle: 'talk' }); a.root.position.set(it.x, 0, it.z); return { it, a, o: a.root }; }
      const o = new THREE.Group(); o.position.set(it.x, 0, it.z); this.root.add(o);
      const P = PROP[g.set]?.[i];
      let m;
      if (P) { m = model(P[0]); m.position.y = P[1]; if (P[0] === 'vial' || P[0] === 'poon') m.scale.setScalar(2.5); if (P[0] === 'crate') m.scale.setScalar(0.7); if (P[0] === 'computer') { const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 1, 12), new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 })); ped.position.y = 0.5; o.add(ped); } }
      else { m = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), lit({ color: this.col }, { gain: 1.8, body: 0.6, rough: 0.2, metal: 0.5, key: 'gem' })); m.position.y = 1.2; m.scale.y = 1.5; }
      o.add(m); return { it, o, m, spin: !P || P[1] > 0 };
    });
    if (WAITING[g.goal]) { this.wait = this.add(WAITING[g.goal], { idle: 'crossed' }); this.wait.root.position.set(g.exit.x, 0, g.exit.z); }
    if (g.cargo) { this.cargo = new Hound(1.0); this.cargo.m.rotation.z = 1.35; this.cargo.m.position.y = 0.3; this.root.add(this.cargo.root); }
    if (g.goal === 'desk') { const d = model('desk'); d.position.set(g.exit.x, 0, g.exit.z - 0.8); this.root.add(d); }
    this.yaw = g.camYaw; this.pitch = 0; this.manual = 0; this.dist = T.walkCamDistM; this.flashes = [];
    this.small = g.L.w < 12;
    this.shots = [];
  }

  // Player-driven orbit.
  look(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -0.25, 0.6); this.manual = 2.5; }

  foe(f) {
    let a = this.foes.get(f);
    if (!a) {
      const daemon = this.g.p.foes === 'daemons';
      a = this.add(extra(f.who), daemon ? { tint: [0.2, 0.3, 1.6], glitch: 0.15 } : { seed: f.id });
      if (f.gun) wield(a, 'pistol'); else if (f.who === 'enforcer' || f.who === 'cop' || f.who === 'guard') wield(a, 'bat');
      if (f.who === 'wirehead') { a.gait = 'shamble'; a.set('dazed', 0); }
      place(a, f, 0, 0, true); this.foes.set(f, a);
    }
    return a;
  }

  handle(e) {
    const g = this.g, V = this.V, fx = this.fx, me = g.me, A = this.me;
    switch (e.type) {
      case 'swing':
        if (this.gun) A.play('shoot', { upper: true, dur: 0.3 });
        else if (this.armed) A.play(['cutA', 'cutB', 'cutA'][e.n], { hit: 0.08, next: e.n === 1 ? 'recB' : 'recA' });
        else A.play(['jab', 'cross', 'hook'][e.n], { hit: 0.08, upper: me.v > 2 });
        if (this.gun) fx.puff(me.x + Math.sin(me.a), 1.2, me.z + Math.cos(me.a), 4, { col: 0x80c060, size: 0.25, life: 0.5, sp: 1 });
        break;
      case 'hit': { const a = this.foe(e.f); a.flash = 1; a.play(Math.random() < 0.5 ? 'hit' : 'hit2', { dur: 0.4 }); fx.sparks(e.f.x, 1.3, e.f.z, 10, this.meta ? 0x60c0ff : 0xffc080, 5); V.shake(0.15); break; }
      case 'down': {
        const a = this.foe(e.f); a.flash = 1; a.speed = 0; a.play(g.hound ? 'knock' : 'death', { hold: true, speed: g.hound ? 1 : 1.5 });
        V.shake(g.hound ? 0.35 : 0.25); V.kick(0.6);
        if (this.meta) fx.pixels(e.f.x, 1, e.f.z, 50, 0x4080ff, 4); else fx.puff(e.f.x, 0.2, e.f.z, 5, { size: 0.5 });
        if (g.hound) { fx.sparks(e.f.x, 1, e.f.z, 20, 0xffffff, 9); a.drop('R'); }
        break;
      }
      case 'dash':
        if (g.hound) { V.kick(1); fx.ring(me.x, 1, me.z, 2.5, 0xffffff, 0.3); }
        else { A.play('roll', { dur: 0.42, fade: 0.05 }); if (!this.meta) fx.puff(me.x, 0.1, me.z, 3, { size: 0.35, a: 0.2 }); }
        break;
      case 'item':
        if (!e.it.person) A.play('pickup', { dur: 0.6 });
        fx.pixels(e.it.x, 1, e.it.z, 30, this.col, 2.5); fx.ring(e.it.x, 1.2, e.it.z, 1.5, this.col);
        break;
      case 'mark': fx.pixels(e.m.x, 1, e.m.z, 16, this.col, 3); break;
      case 'shock': this.shock = { x: me.x, z: me.z, r: e.r, t: 0 }; fx.ring(me.x, 1, me.z, e.r, g.pov === 'yt' ? 0x60c0ff : 0xffffff, 0.45); fx.sparks(me.x, 1, me.z, 30, 0x80c0ff, 10); V.shake(0.3); if (this.armed) A.play('cutC', { dur: 0.6 }); else A.play('zap', { dur: 0.4 }); break;
      case 'bark': fx.ring(me.x, 1.2, me.z, 8, 0xffffff, 0.5); V.shake(0.2); break;
      case 'cloak': fx.pixels(me.x, 1, me.z, 50, 0x60c0ff, 2); V.glitch = 0.5; break;
      case 'hurt': if (!g.hound && e.n > 0) { A.play('hit', { dur: 0.35, upper: true }); A.flash = 0.6; } break;
      case 'foeSwing': this.foe(e.f).play(e.f.who === 'wirehead' ? 'claw' : 'cross', { hit: 0.06 }); break;
      case 'shot': this.foe(e.f).play('shoot', { upper: true }); this.shots.push({ x: e.f.x, z: e.f.z, tx: me.x, tz: me.z, t: 0.1 }); fx.sparks(e.f.x + Math.sin(e.f.a) * 0.7, 1.4, e.f.z + Math.cos(e.f.a) * 0.7, 4); break;
      case 'lose': if (!g.hound) A.play(g.pov === 'yt' || g.pov === 'mom' ? 'stagger' : 'knock', { hold: g.pov !== 'yt' && g.pov !== 'mom' }); break;
      case 'grab': A.play('pickup', { dur: 0.5 }); break;
    }
  }

  update(dt) {
    const g = this.g, me = g.me, fx = this.fx, V = this.V, A = this.me; this.t += dt;
    const sdt = g.stop > 0 ? dt * 0.1 : dt;
    place(A, me, dt, g.hound ? 14 : 18, this.snap);
    if (g.hound) {
      this.dog.update(sdt, me.v, { air: me.dash > 0, heat: g.heat });
      if (me.dash > 0) for (let i = 0; i < 3; i++) fx.emit({ x: me.x + (Math.random() - 0.5), y: 0.5 + Math.random(), z: me.z + (Math.random() - 0.5), vx: -me.vx * 0.3, vz: -me.vz * 0.3, life: 0.25, size: 0.04, col: 0xffffff, gain: 3, stretch: 0.15 });
    } else {
      A.speed = me.dash > 0 ? 0 : me.v || 0;
      A.gait = g.goal === 'stalk' && me.v < 3.2 ? 'sneak' : null;
      if (this.armed) A.set('guard');
      if (this.gun) A.over = 'armed';
      // cloak
      const cl = g.cloak > 0; A.u.uFx.value.w = cl ? 0.25 : 0; A.mesh.visible = !cl || Math.sin(this.t * 30) > -0.6 || V.opts.flash < 0.5;
      if (cl && Math.random() < 0.5) fx.pixels(me.x, 1, me.z, 1, 0x60c0ff, 0.5);
      if (A.act && (A.act.c.name === 'recA' || A.act.c.name === 'recB') && me.v > 2) A.stop(0.15);
      A.update(sdt);
    }
    if (this.guide) {
      const G = g.guide; place(this.guide, G, dt, 10, this.snap); this.guide.speed = G.v; this.guide.update(sdt);
      fx.decal(G.x, 0, G.z, g.goal === 'tail' ? T.tailNearM : 0.8, g.goal === 'tail' ? 0xff4020 : this.col, { a: g.goal === 'tail' ? 0.5 + g.alert * 1.5 : 0.7, fill: g.alert });
    }
    for (const f of g.foes) {
      const a = this.foe(f), d = g.dist(f);
      a.root.visible = d < 70 && !(this.meta && f.st === 'down' && f.t > 1.2);
      if (!a.root.visible) continue;
      place(a, f, dt, 12);
      if (f.st !== 'down') {
        gait(a, f.vx, f.vz, f.a);
        a.set(f.stun > 0 ? 'dazed' : f.st === 'aim' ? 'aim' : f.gun ? 'armed' : f.who === 'wirehead' ? 'dazed' : f.st === 'patrol' ? 'idle' : 'guard');
        if (f.st === 'wind' || f.st === 'aim') {
          const u = clamp(1 - f.t / f.T, 0, 1);
          a.u.uFlash.value.setRGB(u * 0.5, u * 0.12, 0); a.lit = true;
          fx.decal(f.x, 0, f.z, f.st === 'aim' ? 1 : T.foeReachM, 0xff3010, { fill: u, a: 1.5 });
          if (f.st === 'aim') fx.beam(f.x, 1.4, f.z, me.x, 0.8, me.z, 0.015 + u * 0.02, 0xff2010, 1 + u * 3, 0);
          fx.sprite(f.x, 2.15, f.z, 0.25 + u * 0.2, 0xff4020, 2);
        } else {
          if (a.lit) { a.u.uFlash.value.setRGB(0, 0, 0); a.lit = false; }
          if (f.st === 'patrol' && f.alert > 0.05) fx.sprite(f.x, 2.15, f.z, 0.15 + f.alert * 0.2, 0xffc020, 2);
          if (f.stun > 0 && Math.random() < 0.2) fx.sparks(f.x, 1.6, f.z, 1, 0x80c0ff, 2);
          if (g.sneaky && f.st === 'patrol' && d < 30) { const L = 5; fx.decal(f.x + Math.sin(f.a) * L, 0, f.z + Math.cos(f.a) * L, 2.5, 0xffc040, { kind: 3, len: L, rot: f.a + Math.PI, a: 0.15 }); }
        }
      } else if (a.lit) { a.u.uFlash.value.setRGB(0, 0, 0); a.lit = false; }
      a.acc += sdt; if (d < 30 || (this.frame + f.id) % 3 === 0 || this.snap) { a.update(a.acc); a.acc = 0; }
    }
    for (const s of this.shots) { s.t -= dt; fx.beam(s.x, 1.4, s.z, s.tx, 0.8, s.tz, 0.03, 0xffd080, 5, 0); }
    this.shots = this.shots.filter(s => s.t > 0);

    for (const I of this.items) {
      const { it } = I;
      if (I.a) { I.a.root.rotation.y = dampAngle(I.a.root.rotation.y, Math.atan2(me.x - it.x, me.z - it.z), 3, dt); if (g.dist(it) < 60) I.a.update(dt); }
      else { I.o.visible = !it.got || g.set === 'corridor' || g.set === 'villa'; if (I.spin) I.m.rotation.y += dt * 1.5; }
      if (!it.got) this.beacon(it.x, it.z, I.a ? 2.3 : 1.9, this.col, 1.1);
    }
    const tgt = g.target();
    if (tgt && !g.over && !g.hound && !g.items.includes(tgt) && tgt !== g.guide) this.beacon(tgt.x, tgt.z, this.wait && tgt === g.exit ? 2.3 : 1.4, tgt === g.exit ? 0x50ff90 : this.col, this.small ? 0.8 : 2.2, true);
    if (this.wait) { this.wait.root.rotation.y = Math.atan2(me.x - g.exit.x, me.z - g.exit.z); this.wait.update(dt); }
    if (this.cargo) { const c = g.cargo; this.cargo.root.position.set(c.x, 0, c.z); if (c.held) this.cargo.root.rotation.y = dampAngle(this.cargo.root.rotation.y, c.a, 8, dt); this.cargo.update(dt, 0, { heat: 0.3 }); }
    if (this.shock) { const s = this.shock; s.t += dt * 2.5; if (s.t > 1) this.shock = null; else fx.decal(s.x, 0, s.z, s.r * s.t + 0.1, 0x80c0ff, { a: 3 * (1 - s.t), fill: 1 }); }
    this.updatePeers(dt);
    this.camera(dt);
    this.updateCrowd(dt);
    this.snap = false;
  }
  beacon(x, z, y, col, r, pillar) {
    const fx = this.fx, b = Math.sin(this.t * 3) * 0.1;
    fx.decal(x, 0, z, r, col, { a: 1 });
    fx.sprite(x, y + b, z, 0.5, col, 1.6); fx.sprite(x, y + b, z, 0.35 + (this.t % 1) * 0.4, col, 1.2 * (1 - this.t % 1), 2);
    if (pillar && !this.small) fx.beam(x, 0, z, x, Math.min(12, (this.S.indoors?.[2] ?? 20) - 0.2), z, 0.22, col, 0.16, 2);
  }

  camera(dt) {
    const g = this.g, me = g.me, V = this.V, L = g.L;
    this.manual -= dt;
    // drift behind the direction of travel
    if (this.manual <= 0 && me.v > 1.5) {
      const want = Math.atan2(-me.vx, -me.vz), off = wrap(want - this.yaw);
      if (Math.abs(off) < 2.2) this.yaw += off * (1 - Math.exp(-(g.hound ? 1.6 : 0.9) * dt)) * Math.min(1, Math.abs(off) * 2);
    }
    // drift around a listener who stands still
    this.still = g.roam && me.v < 0.5 && this.manual <= 0 ? (this.still || 0) + dt : 0;
    if (this.still > T.roamDriftAfterS) this.yaw += T.roamDriftRadS * Math.min(1, this.still - T.roamDriftAfterS) * V.opts.motion * dt;
    if (this.manual <= 0 && g.camAssist) { const t = g.target(); if (t && g.dist(t) > 3) this.yaw = dampAngle(this.yaw, Math.atan2(me.x - t.x, me.z - t.z), 1.5, dt); }
    g.camYaw = this.yaw;
    const tall = V.R.cam.aspect < 1;
    let dist = g.hound ? 6.5 : this.small ? 3.2 : T.walkCamDistM + (g.foes.length ? 0.8 : 0) + (tall ? 1.2 : 0);
    let h = (g.hound ? 2.6 : T.walkCamHeightM + (g.foes.length ? 0.4 : 0)) + this.pitch * 4;
    const sx = Math.sin(this.yaw), sz = Math.cos(this.yaw);
    // pull in ahead of tall blocks
    let free = dist;
    for (let d = 0.6; d <= dist; d += 0.3) {
      const x = me.x + sx * d, z = me.z + sz * d, y = lerp(1.5, h, d / dist);
      if (L.blocks.some(b => b.h > y - 0.2 && b.kind !== 'palm' && Math.abs(b.x - x) < b.w / 2 + 0.2 && Math.abs(b.z - z) < b.d / 2 + 0.2)) { free = Math.max(0.8, d - 0.4); break; }
    }
    this.dist = this.snap || free < this.dist ? (this.snap ? free : damp(this.dist, free, 25, dt)) : damp(this.dist, free, 3, dt);
    const side = g.hound || this.small ? 0 : 0.45;
    _v.set(me.x + sx * this.dist + sz * side, lerp(1.6, h, clamp(this.dist / dist, 0.3, 1)), me.z + sz * this.dist - sx * side);
    this.clampCam(_v);
    _w.set(me.x - sx * 2 + sz * side, g.hound ? 1 : 1.45 - this.pitch, me.z - sz * 2 - sx * side);
    if (this.snap) { V.camPos.copy(_v); V.camLook.copy(_w); }
    else { V.camPos.lerp(_v, 1 - Math.exp(-14 * dt)); V.camLook.lerp(_w, 1 - Math.exp(-16 * dt)); }
    V.fov = damp(this.snap ? T.fovDeg : V.fov, T.fovDeg + (g.hound ? 6 + me.v * 0.3 * V.opts.motion : 0) + V.kickV * 6 * V.opts.motion, 6, dt);
    V.R.fx.blur = g.hound && me.dash > 0 ? 0.08 * V.opts.motion : damp(V.R.fx.blur, 0, 6, dt);
    V.R.focus.set(me.x - sx * 6, 0, me.z - sz * 6);
    if (!g.hound) this.me.root.visible = V.camPos.distanceTo(_v.set(me.x, 1.4, me.z)) > 0.7;
  }
}
