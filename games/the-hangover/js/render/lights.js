// Sun shadows that follow the camera, and a budgeted pool of practical lights.
import * as THREE from '../../vendor/three.js';
import { G, MAX_LIGHTS } from './shade.js';
import { color } from './materials.js';
import { RT } from './tuning.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _f = new THREE.Frustum(), _sp = new THREE.Sphere();
const UP = new THREE.Vector3(0, 1, 0);

// Stands in for a three.js light so that callers can move, recolour or hide `handle.obj`.
class Lamp extends THREE.Object3D {
  constructor(spot) { super(); this.isLamp = true; this.type = spot ? 'SpotLamp' : 'PointLamp'; this.color = new THREE.Color(); this.intensity = 1; this.distance = 10; this.angle = 0.6; this.penumbra = 0.5; this.target = new THREE.Object3D(); this.castShadow = false; }
}

export class Lights {
  constructor(scene) {
    this.scene = scene; this.list = []; this.active = []; this.pick = 0; this.time = 0;
    this.group = new THREE.Group(); this.group.name = 'lights'; scene.add(this.group);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.far = new THREE.DirectionalLight(0xffffff, 0);
    this.sun.name = 'sun'; this.far.name = 'sun-far';
    this.dir = new THREE.Vector3(0.3, 0.8, 0.4).normalize();
    this.spots = []; this.q = null; this.extent = { near: RT.shadowNearM, far: RT.shadowFarM };
  }

  configure(q) {
    this.q = q; this.group.clear();
    for (const l of [this.sun, this.far, ...this.spots]) { if (l.shadow.map) { l.shadow.map.depthTexture?.dispose(); l.shadow.map.dispose(); } l.shadow.map = null; }
    this.group.add(this.sun, this.sun.target);
    this.sun.castShadow = q.shadows > 0;
    this.sun.shadow.mapSize.set(q.shadows || 512, q.shadows || 512);
    if (q.cascades > 1) { this.far.castShadow = true; const s = Math.min(2048, q.shadows); this.far.shadow.mapSize.set(s, s); this.group.add(this.far, this.far.target); }
    this.spots = [];
    for (let i = 0; i < q.spotShadows; i++) {
      const s = new THREE.SpotLight(0xffffff, 0, 10, 0.6, 0.5, 2); s.castShadow = true; s.shadow.mapSize.set(1024, 1024);
      s.shadow.bias = -0.0005; s.shadow.normalBias = 0.03; s.shadow.camera.near = 0.2; s.shadow.radius = 2; s.visible = false; s.userData.lamp = null;
      this.spots.push(s); this.group.add(s, s.target);
    }
    for (const l of this.list) l.slot = null;
  }

  setSun(dir, col, power, o = {}) {
    this.dir.fromArray(dir).normalize();
    this.sun.color.copy(col); this.sun.intensity = power; this.sunOn = power > 0.001;
    const cast = this.sunOn && o.shadow !== false;
    this.sun.shadow.intensity = cast ? (o.strength ?? 1) : 0;
    this.sun.shadow.autoUpdate = cast; this.far.shadow.autoUpdate = cast;
    if (!cast) { this.sun.shadow.needsUpdate = !this.sun.shadow.map; this.far.shadow.needsUpdate = !this.far.shadow.map; }
    const soft = o.soft ?? 1; this.sun.shadow.radius = 1.6 * soft; this.far.shadow.radius = 1.2 * soft;
    this.casting = cast;
  }

  fit(light, center, r, depth) {
    const cam = light.shadow.camera, size = light.shadow.mapSize.x;
    if (cam.right !== r || cam.far !== depth * 2) { cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 0.5; cam.far = depth * 2; cam.updateProjectionMatrix(); }
    // snap to texels in light space so that edges hold still
    _m.lookAt(_v.set(0, 0, 0), _d.copy(this.dir).negate(), Math.abs(this.dir.y) > 0.99 ? _sp.center.set(0, 0, 1) : UP);
    _mi.copy(_m).invert();
    const c = _v.copy(center).applyMatrix4(_mi), t = (2 * r) / size;
    c.x = Math.round(c.x / t) * t; c.y = Math.round(c.y / t) * t; c.applyMatrix4(_m);
    light.target.position.copy(c); light.position.copy(c).addScaledVector(this.dir, depth);
    light.updateMatrixWorld(); light.target.updateMatrixWorld();
    light.shadow.normalBias = t * 1.5; light.shadow.bias = -0.0002 - t * 0.3 / (depth * 2);
  }

  follow(camera, focus = 4) {
    const e = this.extent, fwd = camera.getWorldDirection(new THREE.Vector3());
    if (e.fixed) { this.fit(this.sun, e.fixed.c, e.fixed.r, Math.max(60, e.fixed.r * 3)); if (this.q.cascades > 1) this.fit(this.far, e.fixed.c, e.fixed.r * 1.5, Math.max(60, e.fixed.r * 3)); }
    else {
      const near = this.q.cascades > 1 ? e.near : e.near * 1.8;
      const c = camera.position.clone().addScaledVector(fwd, Math.max(near * 0.6, Math.min(focus, near)));
      this.fit(this.sun, c, near, 80);
      if (this.q.cascades > 1) this.fit(this.far, camera.position.clone().addScaledVector(fwd, e.far * 0.6), e.far, 160);
    }
    G.hgCasc.value.y = 900 / Math.max(1, this.sun.shadow.camera.right) * 6;
  }

  // { type, pos, at, dir, color, power, range, angle, penumbra, shadow, flicker, glow, priority, parent, bake, keep, motivate }
  add(d, parent) {
    const spot = d.type === 'spot' || d.type === 'area' || (!d.type && !!(d.at || d.dir));
    const o = new Lamp(spot);
    const l = { o, d, spot, fade: 0, on: false, wp: new THREE.Vector3(), wd: new THREE.Vector3(0, -1, 0), score: 0, seed: this.list.length * 1.37, k: 1, life: d.life ?? 0, age: 0, slot: null, glow: d.glow ?? 1, prio: d.priority ?? 1, auto: !!d.auto, flicker: d.flicker || 0, keep: d.keep ?? (!!d.life || !!d.dynamic || (!!d.parent && d.bake === false)) };
    o.color.copy(color(d.color, 0xffffff));
    o.intensity = d.power ?? d.intensity ?? (spot ? 20 : 10);
    o.distance = d.range ?? d.distance ?? (spot ? 15 : 12);
    o.angle = d.angle ?? (d.type === 'area' ? 1.2 : 0.6); if (o.angle > 3.2) o.angle *= Math.PI / 180;
    o.penumbra = d.penumbra ?? (d.type === 'area' ? 1 : 0.5);
    o.castShadow = !!d.shadow;
    const pos = d.pos || d.position || [0, 3, 0];
    o.position.set(pos[0], pos[1], pos[2]);
    const host = d.parent || parent || this.scene;
    host.add(o);
    const aim = (at, dir) => {
      if (dir) o.target.position.set(o.position.x + dir[0], o.position.y + dir[1], o.position.z + dir[2]);
      else if (at) o.target.position.set(at[0], at[1], at[2]);
      else o.target.position.set(o.position.x, o.position.y - 1, o.position.z);
      l.aim = dir ? [...dir] : null;
    };
    aim(d.at || d.target, d.dir);
    if (spot) host.add(o.target);
    l.handle = {
      obj: o, light: o,
      set: p => {
        if (p.power !== undefined) o.intensity = p.power; if (p.intensity !== undefined) o.intensity = p.intensity;
        if (p.color !== undefined) o.color.copy(color(p.color));
        if (p.pos) { o.position.set(p.pos[0], p.pos[1], p.pos[2]); if (l.aim) aim(null, l.aim); }
        if (p.at || p.dir) aim(p.at, p.dir);
        if (p.range !== undefined) o.distance = p.range; if (p.angle !== undefined) o.angle = p.angle;
        if (p.on !== undefined) o.visible = !!p.on; if (p.visible !== undefined) o.visible = !!p.visible;
        if (p.flicker !== undefined) l.flicker = p.flicker;
        return l.handle;
      },
      remove: () => this.remove(l),
    };
    this.list.push(l); this.pick = 0; this.dirty = true;
    this.world(l);
    return l;
  }
  remove(l) {
    const i = this.list.indexOf(l); if (i < 0) return;
    this.list.splice(i, 1); l.o.removeFromParent(); l.o.target.removeFromParent();
    const j = this.active.indexOf(l); if (j >= 0) this.active.splice(j, 1);
    if (l.slot) { l.slot.userData.lamp = null; l.slot.intensity = 0; l.slot = null; }
  }
  clear(filter = () => true) { for (const l of [...this.list]) if (filter(l)) this.remove(l); for (const s of this.spots) { s.visible = false; s.userData.lamp = null; } }

  world(l) {
    l.o.updateWorldMatrix(true, false); l.wp.setFromMatrixPosition(l.o.matrixWorld);
    if (l.spot) { l.o.target.updateWorldMatrix(true, false); l.wd.setFromMatrixPosition(l.o.target.matrixWorld).sub(l.wp).normalize(); }
  }
  visible(l) { for (let o = l.o; o; o = o.parent) { if (!o.visible) return false; if (o === this.scene) return true; } return false; }

  // Hands shadow-casting slots to the lamps that asked for them. Done at load so that shaders compile once.
  assignShadows() {
    const want = this.list.filter(l => l.o.castShadow).sort((a, b) => b.prio * b.o.intensity - a.prio * a.o.intensity);
    this.spots.forEach((s, i) => {
      const l = want[i]; s.userData.lamp = l || null; s.visible = !!l; s.intensity = 0;
      if (l) { l.slot = s; if (!l.spot) { l.wd.set(0, -1, 0); } }
    });
  }

  // The colour a lamp really gives: warm practicals are eased toward white, as a camera balanced for them sees it.
  hue(l) {
    const c = l.o.color, s = this.sat ?? 1, o = l.hue ||= new THREE.Color();
    if (s >= 1 || l.keep || l.d.pure) return o.copy(c);
    const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, warm = c.r >= c.g && c.g >= c.b ? Math.min(1, Math.max(0, (c.g / Math.max(c.r, 1e-3) - 0.25) * 4)) : 0;
    const t = 1 - (1 - s) * (0.25 + 0.75 * warm);
    return o.setRGB(y + (c.r - y) * t, y + (c.g - y) * t, y + (c.b - y) * t);
  }

  level(l) {
    let k = l.o.intensity * (l.keep ? 1 : this.gain ?? 1);
    if (l.life) k *= Math.max(0, 1 - l.age / l.life) ** 1.5;
    if (l.flicker) { const t = this.time * 9 + l.seed * 10, n = Math.sin(t) * Math.sin(t * 2.3 + 1) * Math.sin(t * 0.37); k *= 1 - l.flicker * (this.calm ?? 1) * (0.5 + 0.5 * n) * (l.flicker > 0.5 && Math.sin(t * 0.21 + l.seed) > 0.6 ? 1 : 0.4); }
    return k;
  }

  update(dt, camera, snap) {
    this.time += dt;
    for (let i = this.list.length - 1; i >= 0; i--) { const l = this.list[i]; if (l.life && (l.age += dt) >= l.life) this.remove(l); }
    const budget = Math.min(this.q.lights, MAX_LIGHTS);
    for (const l of this.list) if (l.d.parent || l.d.dynamic || l.o.matrixWorld.elements[12] !== l.wp.x || l.o.position.x !== l.px || l.o.position.y !== l.py || l.o.position.z !== l.pz || l.spot && l.d.dynamic) { this.world(l); l.px = l.o.position.x; l.py = l.o.position.y; l.pz = l.o.position.z; }
    this.pick -= dt;
    if (this.pick <= 0 || snap || this.dirty) {
      this.pick = RT.lightRepickSec; this.dirty = false;
      _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const cand = [];
      for (const l of this.list) {
        if (l.slot) continue;
        l.live = l.o.intensity > 0 && this.visible(l);
        if (!l.live) { l.on = false; continue; }
        if (l.spot) this.world(l);
        const d = l.wp.distanceTo(camera.position), r = l.o.distance;
        _sp.center.copy(l.wp); _sp.radius = r;
        const inView = _f.intersectsSphere(_sp);
        l.score = (l.life ? 1e6 : 0) + l.prio * Math.sqrt(l.o.intensity) / (1 + Math.max(0, d - r * 0.5) * 0.15) * (inView ? 1 : 0.15) * (l.on ? 1.25 : 1);
        if (d - r < 150) cand.push(l); else l.on = false;
      }
      cand.sort((a, b) => b.score - a.score);
      cand.forEach((l, i) => { l.on = i < budget; });
      this.overflow = Math.max(0, cand.length - budget);
    }
    const step = snap ? 1 : dt / RT.lightFadeSec;
    let used = this.list.reduce((n, l) => n + (l.fade > 0 && !l.slot ? 1 : 0), 0);
    for (const l of this.list) {
      if (l.slot) continue;
      if (!l.on && l.fade > 0) { l.fade = Math.max(0, l.fade - step * 1.5); if (l.fade === 0) used--; }
    }
    for (const l of this.list) {
      if (l.slot || !l.on) continue;
      if (l.fade === 0) { if (used >= budget) continue; used++; }
      l.fade = l.life || !this.overflow && !snap && l.fade === 0 && this.settled ? 1 : Math.min(1, l.fade + step);
    }
    this.settled = true;
    this.active = this.list.filter(l => l.fade > 0 && !l.slot);
    for (const s of this.spots) {
      const l = s.userData.lamp; if (!l) continue;
      this.world(l); if (!l.spot) l.wd.set(0, -1, 0);
      s.position.copy(l.wp); s.target.position.copy(l.wp).add(l.wd); s.target.updateMatrixWorld();
      s.color.copy(this.hue(l)); s.intensity = this.visible(l) ? this.level(l) : 0; s.distance = l.o.distance;
      s.angle = l.spot ? Math.min(1.4, l.o.angle) : 1.25; s.penumbra = l.o.penumbra; s.shadow.camera.far = l.o.distance;
    }
  }

  // Writes the active lamps in the view space of `camera`.
  upload(camera) {
    const V = camera.matrixWorldInverse, P = G.hgLP.value, C = G.hgLC.value, D = G.hgLD.value;
    let n = 0, tag = 0, keep = 1;
    const put = (wp, wd, c, k, r, spot, angle, pen) => {
      if (n >= MAX_LIGHTS || k <= 0) return;
      _v.copy(wp).applyMatrix4(V); P[n].set(_v.x, _v.y, _v.z, r);
      C[n].set(c.r * k, c.g * k, c.b * k, spot ? Math.cos(angle) : -2);
      if (spot) { _d.copy(wd).transformDirection(V); D[n].set(_d.x, _d.y, _d.z, Math.cos(angle * (1 - pen)) + 1e-4); }
      G.hgLX.value[n].x = tag; G.hgLX.value[n].y = keep; tag = 0;
      n++;
    };
    for (const e of this.extra || []) put(e.wp, e.wd, e.c, e.k, e.r, false, 0, 0);
    for (const l of this.active) { if (n >= this.q.lights) break; tag = l.tag || 0; keep = l.keep ? 1 : 0; put(l.wp, l.wd, this.hue(l), this.level(l) * l.fade, l.o.distance, l.spot, l.o.angle, l.o.penumbra); }
    G.hgCount.value = n;
  }
}
