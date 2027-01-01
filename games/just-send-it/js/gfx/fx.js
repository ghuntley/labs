// Particles, debris, shockwaves and speed lines. All pooled.
import * as THREE from 'three';
import { canvasTex } from './kit.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();

class Pool {
  constructor(scene, geo, mat, max) {
    this.max = max; this.list = [];
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, col.set('#fff'));
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    scene.add(this.mesh);
  }
  add(o) { if (this.list.length < this.max) this.list.push(o); else this.list[(Math.random() * this.max) | 0] = o; return o; }
  update(dt, cam) {
    let n = 0; const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      o.t += dt;
      if (o.t >= o.life) continue;
      const dr = Math.exp(-(o.drag ?? 0) * dt);
      o.vx *= dr; o.vy = o.vy * dr - (o.g ?? 0) * dt; o.vz *= dr;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += (o.vz + (o.carry ?? 0)) * dt;
      if (o.floor !== undefined && o.y < o.floor) { o.carry = (o.carry ?? 0) * 0.5; o.y = o.floor; o.vy *= -0.35; o.vx *= 0.7; o.vz *= 0.7; o.spin = (o.spin ?? 0) * 0.6; }
      L[n++] = o;
      const u = o.t / o.life;
      // Shrink anything drifting into the lens.
      const cd = Math.hypot(o.x - cam.position.x, o.y - cam.position.y, o.z - cam.position.z), nearK = cd > 5 ? 1 : Math.max(0, (cd - 1.5) / 3.5);
      const s = nearK * (o.grow ? o.size * (0.4 + u * o.grow) * (1 - u * u) : o.size * Math.min(1, (1 - u) * 3) * Math.min(1, u * 12 + 0.3));
      if (o.face) q.copy(cam.quaternion); else q.setFromEuler(e.set(o.rx + o.t * (o.spin ?? 0), o.ry + o.t * (o.spin ?? 0) * 0.7, o.rz ?? 0));
      if (o.face && o.spin) q.multiply(tmpQ.setFromAxisAngle(Z, o.rx + o.t * o.spin));
      sc.set(s * (o.sx ?? 1), s * (o.sy ?? 1), s * (o.sz ?? 1));
      this.mesh.setMatrixAt(n - 1, m4.compose(p.set(o.x, o.y, o.z), q, sc));
      this.mesh.setColorAt(n - 1, o.c);
    }
    L.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
const tmpQ = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
const R = (a = 1) => (Math.random() * 2 - 1) * a;

export class Fx {
  constructor(scene, budget = 1) {
    this.budget = budget; this.scene = scene; this.flash = 1;
    const soft = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const star = canvasTex(64, 64, g => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 7 : 31; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill(); });
    const puff = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 8, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.7, 'rgba(255,255,255,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const quad = new THREE.PlaneGeometry(1, 1);
    const N = n => Math.round(n * budget);
    this.chips = new Pool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ emissive: '#333333' }), N(500));
    this.paper = new Pool(scene, new THREE.PlaneGeometry(0.7, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N(500));
    this.puffs = new Pool(scene, quad, new THREE.MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0.85 }), N(220));
    this.glows = new Pool(scene, quad, new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), N(260));
    this.stars = new Pool(scene, quad, new THREE.MeshBasicMaterial({ map: star, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), N(260));
    this.pools = [this.chips, this.paper, this.puffs, this.glows, this.stars];
    this.rings = [];
    const rg = new THREE.RingGeometry(0.9, 1, 48);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.visible = false; scene.add(m); this.rings.push({ m, t: 1, life: 1 });
    }
    this.ringI = 0;
  }
  n(k) { return Math.max(1, Math.round(k * this.budget)); }
  base(at, o) { return { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, t: 0, life: 1, size: 1, rx: R(3), ry: R(3), rz: 0, ...o, c: new THREE.Color(o.color ?? '#ffffff') }; }

  burst(at, { n = 14, colors = ['#ffd23f', '#ff4b6e', '#27c4f5', '#7CF5c8'], speed = 9, up = 5, vz = 0, size = 0.28, life = 1.1, g = 16, kind = 'chips', spread = 0.5, floor, flat, split, drag } = {}) {
    const pool = this[kind];
    for (let i = 0; i < this.n(n); i++) {
      const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.8);
      // `split` throws everything outward and onward, clear of the camera.
      const vx = split ? (i % 2 ? 1 : -1) * (0.35 + Math.random()) * speed : Math.cos(a) * s, dz = split ? -Math.random() * speed : Math.sin(a) * s;
      pool.add(this.base(at, { x: at.x + R(spread), y: at.y + R(spread), z: at.z + R(spread), vx, vz: dz, carry: vz, vy: up * (0.4 + Math.random()), g, drag: drag ?? (kind === 'paper' ? 2.2 : 0.6),
        life: life * (0.6 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), spin: R(12), color: colors[i % colors.length], floor, sy: flat ? 0.15 : 1, sz: flat ? 1.3 : 1 }));
    }
  }
  confetti(at, n = 60, vz = 0) { this.burst(at, { n, kind: 'paper', speed: 11, up: 13, vz, size: 0.32, life: vz ? 1.5 : 2.2, g: 9, colors: ['#ff4b6e', '#ffd23f', '#27c4f5', '#7c5cff', '#3ecf5a', '#ff8a3d'] }); }
  dust(at, n = 6, { color = '#fff6e8', speed = 3, size = 0.9, vz = 0, life = 0.55, up = 1 } = {}) {
    for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.283; this.puffs.add(this.base(at, { vx: Math.cos(a) * speed * Math.random(), vz: Math.sin(a) * speed * Math.random(), carry: vz, vy: up * Math.random() + 0.3, drag: 3, life: life * (0.7 + Math.random() * 0.6), size: size * (0.7 + Math.random() * 0.6), grow: 1.4, face: true, color })); }
  }
  sparkle(at, n = 8, { color = '#ffd23f', speed = 5, size = 0.7, vz = 0, life = 0.5, colors } = {}) {
    for (let i = 0; i < this.n(n); i++) this.stars.add(this.base(at, { vx: R(speed), vy: R(speed) + 1, vz: R(speed), carry: vz, drag: 3, life: life * (0.6 + Math.random() * 0.7), size: Math.min(size, 1.5) * (0.5 + Math.random() * 0.6), face: true, spin: R(6), color: colors ? colors[i % colors.length] : color }));
  }
  glow(at, { color = '#ffcc66', size = 3, life = 0.3, vz = 0, vy = 0, vx = 0, grow = 0.6 } = {}) { if (this.flash < 0.5) return; const o = this.base(at, { vx, vy, vz, life, size: size * 0.6, grow, face: true, color }); o.c.multiplyScalar(0.45); this.glows.add(o); }
  ring(at, { color = '#ffffff', size = 6, life = 0.4, flat = false, vz = 0 } = {}) {
    const r = this.rings[this.ringI++ % this.rings.length];
    Object.assign(r, { t: 0, life, size, flat, vz });
    r.m.position.copy(at); r.m.material.color.set(color); r.m.visible = true;
    r.m.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
  }
  update(dt, cam) {
    for (const p of this.pools) p.update(dt, cam);
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.t += dt; const u = r.t / r.life;
      if (u >= 1) { r.m.visible = false; continue; }
      r.m.position.z += r.vz * dt;
      r.m.scale.setScalar(0.3 + r.size * (r.flat ? 0.8 : 0.5) * (1 - (1 - u) ** 3));
      r.m.material.opacity = (1 - u) * (1 - u) * 0.7 * this.flash;
      if (!r.flat) r.m.quaternion.copy(cam.quaternion);
    }
  }
  clear() { for (const p of this.pools) { p.list.length = 0; p.mesh.count = 0; } for (const r of this.rings) r.m.visible = false; }
}

// Streaks rushing past the camera at speed.
export class SpeedLines {
  constructor(scene, n = 30) {
    this.n = n; this.pos = new Float32Array(n * 6); this.seeds = Array.from({ length: n }, () => this.seed(true));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.lines.frustumCulled = false; scene.add(this.lines);
  }
  seed(any) { const a = Math.random() * 6.283, r = 7 + Math.random() * 7; return { x: Math.cos(a) * r * 1.3, y: Math.sin(a) * r * 0.8 + 1, z: any ? -Math.random() * 60 : -60 }; }
  update(dt, cam, amount, speed, color) {
    this.lines.visible = amount > 0.02;
    if (!this.lines.visible) return;
    this.lines.material.opacity = Math.min(1, amount) * 0.22; this.lines.material.color.set(color);
    this.lines.position.copy(cam.position); this.lines.quaternion.copy(cam.quaternion);
    this.seeds.forEach((s, i) => {
      s.z += speed * 2.2 * dt; if (s.z > 2) Object.assign(s, this.seed(false));
      this.pos.set([s.x, s.y, s.z, s.x, s.y, s.z - 2 - amount * 4], i * 6);
    });
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

// A ribbon trailing behind a racer.
export class Trail {
  constructor(scene, n = 26, width = 0.5) {
    this.n = n; this.width = width; this.pts = [];
    this.pos = new Float32Array(n * 6); this.col = new Float32Array(n * 6);
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  update(at, on, color, rainbow, t) {
    if (on) { this.pts.unshift(at.clone()); if (this.pts.length > this.n) this.pts.pop(); } else if (this.pts.length) this.pts.splice(-2, 2);
    this.mesh.visible = this.pts.length > 2;
    if (!this.mesh.visible) return;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, this.pts.length - 1)], f = 1 - i / (this.pts.length - 1), w = this.width * Math.max(0, f);
      this.pos.set([p.x - w, p.y, p.z, p.x + w, p.y + w * 0.3, p.z], i * 6);
      if (rainbow) col.setHSL((t * 2 + i * 0.05) % 1, 1, 0.55); else col.set(color);
      col.multiplyScalar(Math.max(0, f) * Math.min(1, i / 4) * (rainbow ? 0.7 : 0.28));
      this.col.set([col.r, col.g, col.b, col.r, col.g, col.b], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
