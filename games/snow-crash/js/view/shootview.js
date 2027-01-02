// First-person view behind Reason.
import * as THREE from '../gfx/three.js';
import { model } from '../gfx/models.js';
import { skin } from '../gfx/mats.js';
import { swell } from '../gfx/water.js';
import { FootView } from './common.js';
import { clamp, damp } from '../../core/util.js';

const _d = new THREE.Vector3(), _m = new THREE.Vector3(), _e = new THREE.Vector3();
const tiled = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };
const PAINT = { speedboat: 0x6a2a20, zodiac: 0x333333, trawler: 0x6a3028, turret: 0x808080 };

export class ShootView extends FootView {
  static needs(g) { return { models: g.turrets ? ['props', 'ships', 'boats'] : ['props', 'boats'], surfs: [g.turrets ? 'rust' : 'fabric'] }; }
  constructor(V, g, S) {
    super(V, g, S);
    this.rig = new THREE.Group(); this.rig.rotation.order = 'YXZ'; this.root.add(this.rig);
    this.gun = model('reason', 0x808080, { shadow: false, own: true }); this.gun.rotation.y = Math.PI; this.gun.scale.setScalar(0.8); this.gun.position.set(0.45, -0.45, -0.75); this.rig.add(this.gun);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0, 1.35); this.gun.add(this.muzzle);
    this.foes = new Map(); this.tracers = []; this.recoil = 0; this.duck = 0; this.n = 0;
    this.fill.p = 0;
    this.lamp = { x: 0.5, y: 2.5, z: 0.5, c: new THREE.Color(0xffe0c0), r: 6, k: 1, p: S.night ? 6 : 2 };
    this.wy = S.water?.y || 0;
    if (!g.turrets) { // the raft's rim in front of the gunner
      const rim = new THREE.Mesh(tiled(new THREE.TorusGeometry(2.6, 0.35, 16, 48, Math.PI), 10, 3), skin('fabric', { color: 0xd85a10, roughness: 0.6 }));
      rim.rotation.x = -Math.PI / 2; rim.position.set(0, 0.35, 0.6); this.root.add(rim);
    } else { const b = model('zodiac', 0x222222); b.position.set(0, this.wy + 0.1, -0.5); b.rotation.y = Math.PI; b.scale.setScalar(1.3); this.root.add(b); }
  }
  foe(f) {
    let v = this.foes.get(f); if (v) return v;
    const o = new THREE.Group(); this.root.add(o); v = { o, a: Math.atan2(-f.x, -f.z) };
    if (f.kind === 'hull') {
      v.m = new THREE.Mesh(tiled(new THREE.PlaneGeometry(10, 7), 3, 2), skin('rust', { color: 0xd8a890, roughness: 0.7, metalness: 0.5, emissive: 0x000000 }));
      o.add(v.m); o.position.set(f.x, f.y, -61.4);
    } else {
      v.m = model(f.kind, PAINT[f.kind], { own: true }); o.add(v.m);
      if (f.kind === 'turret') { o.position.set(f.x, 19.5, f.z); v.m.scale.setScalar(1.3); o.rotation.y = v.a; }
    }
    this.foes.set(f, v); return v;
  }
  handle(e) {
    const g = this.g, fx = this.fx, V = this.V, f = e.f;
    switch (e.type) {
      case 'fire': {
        this.recoil = 1; this.n++;
        if (this.n % 3 === 0) V.shake(0.06);
        this.muzzle.getWorldPosition(_m);
        if (f) { _e.set(f.x + (Math.random() - 0.5) * f.r, f.y + (Math.random() - 0.5) * f.r * 0.6, f.z); if (this.n % 2) fx.sparks(_e.x, _e.y, _e.z, 4, 0xffc080, 14); fx.emit({ x: _e.x, y: _e.y, z: _e.z, life: 0.1, size: 2.5, col: 0xffb060, gain: 4 }); }
        else { this.dir(_d); const L = _d.y < -0.005 ? Math.min(300, (1.6 - this.wy) / -_d.y) : 300; _e.copy(_d).multiplyScalar(L); _e.y += 1.6; if (L < 300 && this.n % 3 === 0) fx.splash(_e.x, this.wy, _e.z, 0.5); }
        if (this.tracers.length < 12) this.tracers.push({ a: _m.clone(), b: _e.clone(), t: 0.03, col: 0xffd890, w: 0.03 });
        break;
      }
      case 'boom': {
        const s = f.kind === 'trawler' || f.kind === 'hull' ? 5 : 2.2;
        fx.explode(f.x, f.y, f.z + (f.kind === 'hull' ? 3 : 0), s); if (f.d) fx.splash(f.x, this.wy, f.z, s);
        V.shake(0.4 + s * 0.1); V.flashV = 0.15;
        if (f.kind === 'hull') this.foe(f).m.material.color.set(0x050505);
        break;
      }
      case 'foeShot': {
        const end = new THREE.Vector3(e.miss ? (Math.random() < 0.5 ? -3 : 3) : 0, e.miss ? this.wy : 1.4, -4);
        for (let i = 0; i < 3; i++) this.tracers.push({ a: new THREE.Vector3(f.x, f.y + 1, f.z), b: end.clone().add(new THREE.Vector3(i - 1, 0, 0)), t: -i * 0.08, col: 0xff4020, w: 0.07, slow: 1 });
        fx.emit({ x: f.x, y: f.y + 1, z: f.z, life: 0.2, size: 5, col: 0xff8030, gain: 5 });
        if (e.miss) fx.splash(end.x, this.wy, end.z - 2, 0.7);
        break;
      }
      case 'overheat': this.muzzle.getWorldPosition(_m); fx.puff(_m.x, _m.y, _m.z, 8, { size: 0.2, col: 0x999999 }); break;
    }
  }
  dir(o) { const g = this.g, c = Math.cos(g.pitch); return o.set(Math.sin(g.yaw) * c, Math.sin(g.pitch), -Math.cos(g.yaw) * c); }
  update(dt) {
    const g = this.g, V = this.V, fx = this.fx; this.t += dt;
    this.duck = damp(this.duck, g.cover > 0 ? 1 : 0, 12, dt);
    this.recoil = damp(this.recoil, 0, 20, dt);
    const bob = Math.sin(this.t * 1.3) * 0.05 * V.opts.motion;
    V.camPos.set(0, 1.6 - this.duck * 0.9 + bob, 0);
    this.dir(_d); V.camLook.copy(V.camPos).addScaledVector(_d, 10);
    V.fov = g.turrets ? 55 : 50;
    this.rig.position.copy(V.camPos); this.rig.rotation.set(g.pitch - this.duck * 0.3, -g.yaw, 0);
    this.gun.position.z = -0.75 + this.recoil * 0.04; this.gun.position.x = 0.42 + Math.sin(this.t * 1.1) * 0.005;
    const spin = this.gun.userData.parts.spin; if (spin) spin.rotation.z += g.spin * dt * 40;
    this.gun.userData.mat.userData.u.uGlow.value.y = g.heat * 0.05;
    this.rig.updateMatrixWorld(true);
    if (g.firing && Math.random() < 0.8) { this.muzzle.getWorldPosition(_m); fx.sprite(_m.x, _m.y, _m.z, 0.2 + Math.random() * 0.2, 0xffb060, 2.5 * (0.4 + 0.6 * V.opts.flash)); }
    if (g.over2 > 0 && Math.random() < 0.3) { this.muzzle.getWorldPosition(_m); fx.puff(_m.x, _m.y, _m.z, 1, { size: 0.12, col: 0xaaaaaa, sp: 0.3 }); }
    this.lamp.p = (this.S.night ? 4 : 2) + this.recoil * 4; V.lights.push(this.lamp);
    V.R.focus.set(0, 0, -10);

    for (const f of g.foes) {
      const v = this.foe(f), o = v.o;
      if (f.d) {
        const h = this.wy + swell(f.x, f.z, V.R.time, this.S.water?.amp || 0);
        const moving = f.d > f.stop + 0.1, face = Math.atan2(-f.x, -f.z) + (moving ? 0 : Math.sign(f.drift || 1) * 1.2);
        v.a = damp(v.a, face, 1.5, dt);
        o.position.set(f.x, h, f.z); o.rotation.set(moving ? -0.06 : Math.sin(this.t + f.id) * 0.03, v.a, Math.sin(this.t * 1.3 + f.id) * 0.05, 'YXZ');
        if (f.st === 'down') { o.position.y -= f.t * (f.kind === 'trawler' ? 1.5 : 0.8); o.rotation.z += f.t * 0.25; o.visible = f.t < 8; }
        else if (Math.random() < 0.5 * fx.k) fx.emit({ add: false, kind: 1, x: f.x - Math.sin(v.a) * 4, y: h + 0.3, z: f.z - Math.cos(v.a) * 4, vx: (Math.random() - 0.5) * 4, vy: 2, vz: (Math.random() - 0.5) * 4, life: 1.4, size: 1.5, grow: 3, col: 0xd0dce4, a: 0.4, drag: 1 });
      } else if (f.kind === 'turret' && f.st === 'down') { v.m.rotation.z = Math.min(0.5, f.t); }
      if (f.st === 'down') { if (f.t < 8) { fx.fire(f.x, o.position.y + 1, f.z + (f.kind === 'hull' ? 2 : 0), 3, dt); fx.sprite(f.x, o.position.y + 2, f.z + 1, 6, 0xff6020, 0.8); } continue; }
      if (v.m.userData.mat) v.m.userData.mat.userData.u.uGlow.value.y = (f.flash || 0) * 0.25;
      else v.m.material.emissive.setRGB(0.3 + (f.flash || 0), 0.05, 0.02);
      if (f.kind === 'hull') fx.sprite(f.x, f.y, f.z + 2, 7 + Math.sin(this.t * 5), 0xff4020, 1.5, 2);
      if (f.st === 'aim') { const u = clamp(1 - f.t / f.T, 0, 1); fx.sprite(f.x, f.y + 1.5, f.z, 2 + u * 5, 0xff2010, 2 + u * 3); fx.beam(f.x, f.y + 1.5, f.z, 0.6, 0.8, -8, 0.02 + u * 0.03, 0xff2010, 0.6 + u, 0); }
      if (this.S.night) fx.sprite(f.x, f.y + 3, f.z, 3, 0xffc080, 0.8);
    }
    for (const t of this.tracers) {
      t.t += dt * (t.slow ? 4 : 9); if (t.t < 0 || t.t > 1) continue;
      _m.lerpVectors(t.a, t.b, t.t); _e.lerpVectors(t.a, t.b, Math.min(1, t.t + 0.25));
      fx.beam(_m.x, _m.y, _m.z, _e.x, _e.y, _e.z, t.w, t.col, 6, 0);
    }
    this.tracers = this.tracers.filter(t => t.t <= 1);
    // other gunners' tracers
    for (const p of g.peers.values()) if (p.act) { const [y, pi] = p.p, c = Math.cos(pi); fx.beam(2, 1.2, 0, Math.sin(y) * c * 100, 1.6 + Math.sin(pi) * 100, -Math.cos(y) * c * 100, 0.06, 0x60c0ff, 3, 0); }
    this.snap = false;
  }
}
