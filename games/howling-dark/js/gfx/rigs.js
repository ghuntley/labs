// Things that move without a human skeleton: blade trails, seeker drones, Calvert's frame, Brethren.
import * as THREE from './three.js';
import { instance } from './kit.js';
import { Actor } from './actors.js';
import { damp, clamp } from '../util.js';

const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _a = V(), _b = V(), _c = V(), _d = V();
function link(o, a, b, r = 1) { _d.subVectors(b, a); const l = _d.length() || 1e-3; o.position.copy(a); o.quaternion.setFromUnitVectors(UP, _d.divideScalar(l)); o.scale.set(r, l, r); }

export class Trail {
  constructor(col, n = 40) {
    this.n = n; this.pts = []; this.life = 0.13;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 6); this.al = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(this.al, 1));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(col).multiplyScalar(1.8) } },
      vertexShader: 'attribute float al; varying float vA; void main(){ vA = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * vA, 1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  reset() { this.pts.length = 0; }
  push(a, b) {
    const l = this.pts[0];
    if (l && l.b.distanceTo(b) > 0.15) for (let i = 1; i < 4; i++) { // fill in the arc between frames
      const u = i / 4, A = l.a.clone().lerp(a, u), d = _c.subVectors(l.b, l.a).lerp(_d.subVectors(b, a), u).setLength(l.a.distanceTo(l.b));
      this.pts.unshift({ a: A, b: A.clone().add(d), t: l.t * (1 - u) });
    }
    this.pts.unshift({ a: a.clone(), b: b.clone(), t: 0 }); if (this.pts.length > this.n) this.pts.length = this.n;
  }
  update(dt) {
    for (const p of this.pts) p.t += dt;
    while (this.pts.length && this.pts[this.pts.length - 1].t > this.life) this.pts.pop();
    this.mesh.visible = this.pts.length > 1; if (!this.mesh.visible) return;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, this.pts.length - 1)], k = i < this.pts.length ? 1 - p.t / this.life : 0;
      this.pos.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], i * 6); this.al[i * 2] = 0; this.al[i * 2 + 1] = k * k;
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.al.needsUpdate = true;
  }
}

// A flying metal serpent.
export class Serpent {
  constructor(K) {
    this.root = new THREE.Group(); this.head = instance(K.nahute); this.head.scale.setScalar(3); this.root.add(this.head);
    this.segs = []; this.pts = [];
    for (let i = 0; i < 12; i++) { const s = instance(K.segment, { shadow: false }); s.scale.setScalar(3 - i * 0.18); this.root.add(s); this.segs.push(s); this.pts.push(V()); }
    this.t = Math.random() * 9; this.height = 1.6; this.fresh = true;
  }
  update(dt, a) {
    this.t += dt;
    const shake = a.st === 'wind' ? Math.sin(this.t * 60) * 0.05 : 0, sp = a.st === 'strike' ? 0.1 : 0.35;
    const h = _a.set(a.x + Math.cos(a.yaw) * Math.sin(this.t * 5) * sp + shake, a.y + (a.st === 'dead' ? 0.1 : 1.3 + Math.sin(this.t * 3) * 0.25), a.z - Math.sin(a.yaw) * Math.sin(this.t * 5) * sp);
    if (this.fresh) { for (const p of this.pts) p.copy(h); this.head.position.copy(h); this.fresh = false; }
    _b.subVectors(h, this.head.position);
    this.head.position.copy(h);
    if (_b.lengthSq() > 1e-6) this.head.lookAt(_c.copy(h).add(_b)); else this.head.rotation.set(0, a.yaw, 0);
    let prev = this.head.position;
    this.pts.forEach((p, i) => {
      p.x -= Math.sin(a.yaw) * dt * 2.5; p.z -= Math.cos(a.yaw) * dt * 2.5; p.y += Math.sin(this.t * 6 - i * 0.7) * dt * 0.6;
      _c.subVectors(p, prev); const l = _c.length() || 1; p.copy(prev).addScaledVector(_c, 0.22 / l);
      this.segs[i].position.copy(p); this.segs[i].lookAt(prev); prev = p;
    });
    this.root.visible = !(a.st === 'dead' && a.actT > 0.1);
  }
  hit() {}
  dispose() { this.root.removeFromParent(); }
}

// Calvert in his eight-legged lifter.
export class Walker {
  constructor(K) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const hull = instance(K.spider); this.body.add(hull); hull.scale.setScalar(1.1);
    this.rider = new Actor('calvert', { idle: 'sit', scale: 1.15 }); this.rider.root.position.set(0, 0.55, 0.85); this.body.add(this.rider.root);
    this.legs = [];
    for (let i = 0; i < 8; i++) {
      const s = i < 4 ? 1 : -1, k = i % 4, up = instance(K.spiderleg), lo = instance(K.spiderfoot);
      this.root.add(up, lo);
      this.legs.push({ s, k, up, lo, foot: V(), from: V(), to: V(), t: 1, g: (k + (s > 0 ? 0 : 1)) % 2 });
    }
    this.height = 3.6; this.t = 0; this.fresh = true; this.lift = 0; this.flash = 0; this.pitch = 0;
  }
  hit() { this.flash = 1; this.rider.flash = 1; }
  update(dt, a) {
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 5);
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), W = (x, y, z, o) => o.set(a.x + x * c + z * s, a.y + y, a.z - x * s + z * c);
    const wind = a.st === 'wind' ? clamp(a.stT / a.wind, 0, 1) : 0;
    const want = a.st === 'dead' || a.st === 'stun' ? -0.9 : a.mv === 'quake' || a.mv === 'slam' ? wind * 1.0 : 0;
    this.lift = damp(this.lift, want, a.st === 'strike' || a.st === 'recover' ? 25 : 6, dt);
    this.pitch = damp(this.pitch, a.st === 'wind' ? -0.25 * wind : a.st === 'strike' || (a.st === 'recover' && a.stT < 0.3) ? 0.2 : 0, 10, dt);
    const H = 1.9 + this.lift + Math.sin(this.t * 2) * 0.05;
    this.body.position.set(a.x + (Math.random() - 0.5) * this.flash * 0.08, a.y + H, a.z); this.body.rotation.set(this.pitch, a.yaw, 0, 'YXZ');
    this.rider.update(dt);
    const moving = [false, false]; for (const l of this.legs) if (l.t < 1) moving[l.g] = true;
    for (const l of this.legs) {
      const ang = (l.k - 1.5) * 0.55, home = W(l.s * Math.cos(ang) * 3.3, 0, -Math.sin(ang) * 3.3 + 0.3, _b);
      if (a.st === 'wind' && l.k === 0) home.y += wind * 1.8;
      if (this.fresh || home.distanceTo(l.foot) > 6) { l.foot.copy(home); l.t = 1; }
      if (l.k === 0 && (a.st === 'wind' || l.foot.y > a.y + 0.3 && l.t >= 1)) l.foot.lerp(home, 1 - Math.exp(-18 * dt));
      else if (l.t >= 1 && home.distanceTo(l.foot) > 1.1 && !moving[1 - l.g]) { l.from.copy(l.foot); l.to.copy(home); _c.subVectors(home, l.foot).setY(0).multiplyScalar(0.5); l.to.add(_c); l.t = 0; moving[l.g] = true; }
      if (l.t < 1) { l.t = Math.min(1, l.t + dt * 4.5); l.foot.lerpVectors(l.from, l.to, l.t); l.foot.y += Math.sin(l.t * Math.PI) * 0.7; }
      const hip = W(l.s * 0.95, H - 0.1, -Math.sin(ang) * 1.6 + 0.2, _a);
      const knee = _c.lerpVectors(hip, l.foot, 0.45); knee.y = Math.max(hip.y, l.foot.y) + 1.0;
      link(l.up, hip, knee, 1.6); link(l.lo, knee, l.foot, 1.8);
    }
    this.fresh = false;
  }
  dispose() { this.rider.dispose(); this.root.removeFromParent(); }
}

// A smooth tapering tube rebuilt each frame along a curve.
class Tendril {
  constructor(mat, col, n = 18, k = 8) {
    this.n = n; this.k = k + 1; this.pts = Array.from({ length: n }, V);
    const g = this.g = new THREE.BufferGeometry(), c = new THREE.Color(col), idx = [];
    const w = k + 1; // the seam is doubled so that the hide wraps cleanly
    this.P = new Float32Array(n * w * 3); this.N = new Float32Array(n * w * 3);
    const C = new Float32Array(n * w * 4), T = new Float32Array(n * w * 2);
    for (let i = 0; i < n * w; i++) { const r = Math.floor(i / w); C.set([c.r, c.g, c.b, 0.5 + 0.5 * r / n], i * 4); T.set([i % w / k * 2, r * 0.25], i * 2); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) { const a = i * w + j, b = a + 1; idx.push(a, a + w, b, b, a + w, b + w); }
    g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
    const K = new Float32Array(n * w * 4).fill(1000), F = new Float32Array(n * w * 4);
    for (let i = 0; i < n * w; i++) F.set([1 / (1.6 - 1.1 * Math.floor(i / w) / n), 0, 0.1, 32], i * 4);
    g.setAttribute('aClip', new THREE.BufferAttribute(K, 4)); g.setAttribute('aForm', new THREE.BufferAttribute(F, 4));
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
  }
  build(r0, r1, ph) {
    const { n, k, pts, P, N } = this;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), r = (r0 + (r1 - r0) * u ** 0.8) * (1 + 0.12 * Math.sin(u * 23 + ph));
      _d.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      _b.crossVectors(_d, Math.abs(_d.y) > 0.95 ? _a.set(1, 0, 0) : UP).normalize(); _c.crossVectors(_b, _d);
      for (let j = 0; j < k; j++) {
        const a = j / (k - 1) * 6.2832, x = Math.cos(a), y = Math.sin(a), o = (i * k + j) * 3;
        const nx = _b.x * x + _c.x * y, ny = _b.y * x + _c.y * y, nz = _b.z * x + _c.z * y;
        N[o] = nx; N[o + 1] = ny; N[o + 2] = nz; P[o] = pts[i].x + nx * r; P[o + 1] = pts[i].y + ny * r; P[o + 2] = pts[i].z + nz * r;
      }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}

// The many-handed mind in the sunless sea.
export class Brethren {
  constructor(K) {
    this.root = new THREE.Group(); this.mass = instance(K.brethren, { shadow: false }); this.root.add(this.mass);
    const mat = K.hand.parts[0].mat;
    this.arms = [];
    for (let i = 0; i < 16; i++) {
      const t = new Tendril(mat, 0xb8a8a8), hand = instance(K.hand, { shadow: false }); this.root.add(t.mesh, hand);
      const row = i % 2;
      this.arms.push({ t, hand, a: (i / 15 - 0.5) * 3.6, len: (row ? 11 : 16) + ((i * 7) % 5) * 1.5, ph: i * 1.7, r: (row ? 0.8 : 1.1) + (i % 3) * 0.15, up: row ? 0.35 : 0.8 });
    }
    this.t = 0; this.rise = 0; this.talk = 0; this.talkT = 0; this.height = 16;
  }
  update(dt, a) {
    this.t += dt; this.rise = Math.min(1, this.rise + dt * 0.25); this.talk = damp(this.talk, this.talkT, 3, dt);
    const e = this.rise * this.rise * (3 - 2 * this.rise);
    this.root.position.set(a.x, a.y - (1 - e) * 18, a.z); this.root.rotation.y = a.yaw;
    this.mass.scale.set(1 + Math.sin(this.t * 0.8) * 0.02, 1 + Math.sin(this.t * 0.8 + 1) * 0.03 + this.talk * 0.03, 1);
    for (const m of this.arms) {
      const dx = Math.sin(m.a), dz = Math.cos(m.a), P = m.t.pts, n = P.length;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), sw = Math.sin(this.t * 0.9 + m.ph - u * 3) * u * 3, out = 5 + u * m.len * 0.8;
        P[i].set(dx * out + dz * sw, 3 + Math.sin(u * 2.5) * m.len * (m.up + this.talk * 0.12) + Math.cos(this.t + m.ph) * u * 1.5, dz * out * 0.8 - dx * sw);
      }
      m.t.build(m.r * 1.7, m.r * 0.45, m.ph);
      m.hand.position.copy(P[n - 1]); m.hand.quaternion.setFromUnitVectors(UP, _d.subVectors(P[n - 1], P[n - 2]).normalize()); m.hand.scale.setScalar(m.r * 1.7);
    }
  }
  hit() {}
  dispose() { for (const m of this.arms) m.t.g.dispose(); this.root.removeFromParent(); }
}

// A rigid figure that bobs as it walks.
export class Puppet {
  constructor(md) { this.root = new THREE.Group(); this.m = instance(md); this.root.add(this.m); this.t = 0; this.height = 2; }
  update(dt, a) { this.t += dt * (2 + a.speed * 2); this.root.position.set(a.x, a.y, a.z); this.root.rotation.y = a.yaw; const k = Math.min(1, a.speed / 2); this.m.position.y = Math.abs(Math.sin(this.t)) * 0.12 * k; this.m.rotation.set(0.2 * k, 0, Math.sin(this.t) * 0.08 * k); }
  hit() {}
  dispose() { this.root.removeFromParent(); }
}

// Kharn's floating eyes.
export class Eyes {
  constructor(K, n) { this.root = new THREE.Group(); this.list = Array.from({ length: n }, () => { const o = instance(K.eyedrone, { shadow: false }); this.root.add(o); return o; }); this.t = Math.random() * 5; this.height = 2.2; this.talkT = 0; }
  update(dt, a, at) {
    this.t += dt;
    this.list.forEach((o, i) => {
      const g = i / this.list.length * 6.283 + this.t * 0.4, r = 1.1 + (i % 2) * 0.5;
      o.position.set(a.x + Math.cos(g) * r, a.y + 2.3 + Math.sin(this.t * 1.3 + i * 2) * 0.3 + (i % 3) * 0.2, a.z + Math.sin(g) * r);
      if (at) o.lookAt(at.x, at.y + 1.6, at.z);
      o.scale.setScalar((this.bare ? 1 : 0.7) * (1 + this.talkT * 0.25 * Math.sin(this.t * 12 + i)));
      if (this.cam) o.visible = o.position.distanceTo(this.cam) > 2.2;
    });
  }
  hit() {}
  dispose() { this.root.removeFromParent(); }
}
