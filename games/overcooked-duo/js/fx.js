// Particles: soft billboards for smoke, steam and fire, and little solid
// chunks for chopped food, confetti and splashes.
import * as THREE from 'three';
import { rng } from '../core/tuning.js';

const VERT = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSize;
varying vec2 vUv; varying vec4 vCol;
void main() {
  vUv = uv; vCol = iCol;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iSize.y), s = sin(iSize.y);
  mv.xy += mat2(c, s, -s, c) * position.xy * iSize.x;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
#include <colorspace_fragment>
}`;

function puffTex(star) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  if (star) {
    c.fillStyle = '#fff'; c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = i % 2 ? 7 : 30; c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    c.fill();
  } else {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(cv); return t;
}

class Sprites {
  constructor(max, tex, additive) {
    this.max = max; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    const p = new THREE.PlaneGeometry(1, 1);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.size = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.pos); g.setAttribute('iCol', this.col); g.setAttribute('iSize', this.size);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: tex } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
  }
  draw() {
    const n = this.list.length;
    for (let i = 0; i < n; i++) {
      const p = this.list[i], t = p.t / p.life;
      this.pos.setXYZ(i, p.x, p.y, p.z);
      const a = p.a * Math.min(1, t * 8) * (1 - t * t);
      const m = p.c2 ? t : 0;
      this.col.setXYZW(i, p.c.r + ((p.c2?.r ?? 0) - p.c.r) * m, p.c.g + ((p.c2?.g ?? 0) - p.c.g) * m, p.c.b + ((p.c2?.b ?? 0) - p.c.b) * m, a);
      this.size.setXY(i, p.s0 + (p.s1 - p.s0) * t, p.rot);
    }
    this.mesh.geometry.instanceCount = n;
    this.pos.needsUpdate = this.col.needsUpdate = this.size.needsUpdate = true;
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const colors = new Map();
const C = c => { let v = colors.get(c); if (!v) { v = new THREE.Color(c); colors.set(c, v); } return v; };

export class FX {
  constructor(scene) {
    const soft = puffTex(false);
    this.soft = new Sprites(500, soft, false);
    this.glow = new Sprites(400, soft, true);
    this.star = new Sprites(150, puffTex(true), true);
    this.chunks = [];
    this.cm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222222 }), 400);
    this.cm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cm.setColorAt(0, new THREE.Color()); this.cm.count = 0; this.cm.frustumCulled = false;
    scene.add(this.soft.mesh, this.glow.mesh, this.star.mesh, this.cm);
    this.R = rng(7); this.amount = 1;
  }
  reset(seed = 7) { this.R = rng(seed); for (const s of [this.soft, this.glow, this.star]) s.list.length = 0; this.chunks.length = 0; }
  r(a = 0, b = 1) { return a + this.R() * (b - a); }
  n(k) { return Math.max(1, Math.round(k * this.amount)); }
  add(sys, o) {
    if (sys.list.length >= sys.max) sys.list.shift();
    sys.list.push({ vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 0.3, s1: 0.6, a: 1, g: 0, drag: 0, rot: this.r(0, 6), vr: 0, ...o, c: C(o.c ?? 0xffffff), c2: o.c2 !== undefined ? C(o.c2) : null });
  }
  chunk(o) {
    if (this.chunks.length >= 400) this.chunks.shift();
    this.chunks.push({ vx: 0, vy: 0, vz: 0, t: 0, life: 0.8, s: 0.07, sx: 1, sy: 1, sz: 1, g: 12, floor: 0, rx: this.r(0, 6), ry: this.r(0, 6), vr: this.r(-12, 12), drag: 0, ...o, c: C(o.c) });
  }

  // ---- recipes
  puff(x, y, z, n = 5, c = 0xffffff, s = 0.3, sp = 1.2) {
    for (let i = 0; i < this.n(n); i++) { const a = this.r(0, 6.28); this.add(this.soft, { x, y, z, vx: Math.cos(a) * sp * this.r(0.5, 1), vy: this.r(0.2, 0.8), vz: Math.sin(a) * sp * this.r(0.5, 1), life: this.r(0.3, 0.5), s0: s * 0.6, s1: s * 1.3, c, a: 0.7, drag: 4 }); }
  }
  steam(x, y, z, dark = 0) {
    this.add(this.soft, { x: x + this.r(-0.12, 0.12), y, z: z + this.r(-0.12, 0.12), vx: this.r(-0.1, 0.1), vy: this.r(0.6, 1), vz: this.r(-0.1, 0.1), life: this.r(0.8, 1.3), s0: 0.15, s1: 0.5 + dark * 0.3, c: dark > 0.5 ? 0x3a3434 : dark > 0 ? 0x8a8484 : 0xffffff, a: dark ? 0.6 : 0.4 });
  }
  fire(x, y, z, k = 1) {
    this.add(this.glow, { x: x + this.r(-0.3, 0.3) * k, y, z: z + this.r(-0.3, 0.3) * k, vx: this.r(-0.2, 0.2), vy: this.r(1.2, 2.2), vz: this.r(-0.2, 0.2), life: this.r(0.35, 0.65), s0: 0.7 * k + 0.2, s1: 0.15, c: 0xffa020, c2: 0xff2a10, a: 1 });
    if (this.R() < 0.25) this.add(this.soft, { x, y: y + 0.8, z, vx: this.r(-0.2, 0.2), vy: 1.2, life: 1.4, s0: 0.3, s1: 0.9, c: 0x2e2a2a, a: 0.45 });
    if (this.R() < 0.15) this.add(this.glow, { x, y: y + 0.3, z, vx: this.r(-1, 1), vy: this.r(2, 3.5), vz: this.r(-1, 1), life: 0.9, s0: 0.08, s1: 0.03, c: 0xffc040 });
  }
  bits(x, y, z, c, n = 6, sp = 2, floor = 0.62) {
    for (let i = 0; i < this.n(n); i++) { const a = this.r(0, 6.28), v = this.r(0.4, 1) * sp; this.chunk({ x, y, z, vx: Math.cos(a) * v, vy: this.r(2, 4), vz: Math.sin(a) * v, c, s: this.r(0.04, 0.08), life: this.r(0.4, 0.7), floor }); }
  }
  sparkle(x, y, z, n = 8, c = 0xffe066, sp = 2.5) {
    for (let i = 0; i < this.n(n); i++) { const a = this.r(0, 6.28), v = this.r(0.5, 1) * sp; this.add(this.star, { x, y, z, vx: Math.cos(a) * v, vy: this.r(0.5, 3), vz: Math.sin(a) * v, life: this.r(0.4, 0.8), s0: this.r(0.25, 0.45), s1: 0, c, drag: 3, vr: 4 }); }
  }
  confetti(x, y, z, n = 30, sp = 4) {
    const cols = [0xff5fa2, 0x3aa0ff, 0xffd23a, 0x5ad86a, 0xff8a2a, 0xb45aff];
    for (let i = 0; i < this.n(n); i++) { const a = this.r(0, 6.28), v = this.r(0.3, 1) * sp; this.chunk({ x, y, z, vx: Math.cos(a) * v, vy: this.r(4, 8), vz: Math.sin(a) * v, c: cols[i % 6], s: 0.1, sy: 0.15, sz: 0.6, g: 7, drag: 1.8, life: this.r(1.2, 2) }); }
  }
  bubbles(x, y, z, n = 2) {
    for (let i = 0; i < n; i++) this.add(this.soft, { x: x + this.r(-0.3, 0.3), y, z: z + this.r(-0.3, 0.3), vx: this.r(-0.3, 0.3), vy: this.r(0.4, 1.1), vz: this.r(-0.3, 0.3), life: this.r(0.5, 1), s0: this.r(0.08, 0.16), s1: 0.2, c: 0xd8f4ff, a: 0.8 });
  }
  spray(x, y, z, dx, dz) {
    for (let i = 0; i < this.n(3); i++) { const sp = this.r(4, 6.5); this.add(this.soft, { x, y, z, vx: dx * sp + this.r(-0.9, 0.9), vy: this.r(-0.2, 0.8), vz: dz * sp + this.r(-0.9, 0.9), life: this.r(0.35, 0.55), s0: 0.15, s1: 0.75, c: 0xf4f8ff, a: 0.75, drag: 2.5 }); }
  }
  splash(x, y, z) {
    for (let i = 0; i < this.n(24); i++) { const a = this.r(0, 6.28), v = this.r(0.5, 2.5); this.chunk({ x, y, z, vx: Math.cos(a) * v, vy: this.r(4, 8), vz: Math.sin(a) * v, c: i % 2 ? 0xbfe8ff : 0xffffff, s: this.r(0.08, 0.16), life: 1, floor: -5 }); }
    this.puff(x, y + 0.2, z, 10, 0xffffff, 0.7, 2.5);
  }
  ring(x, y, z, c, n = 14, sp = 3) {
    for (let i = 0; i < n; i++) { const a = i / n * 6.28; this.add(this.glow, { x, y, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, life: 0.4, s0: 0.35, s1: 0.05, c, drag: 3 }); }
  }
  trail(x, y, z, c) { this.add(this.glow, { x: x + this.r(-0.1, 0.1), y: y + this.r(-0.1, 0.1), z: z + this.r(-0.1, 0.1), vy: this.r(-0.3, 0.3), life: 0.35, s0: 0.4, s1: 0.05, c, a: 0.8 }); }

  update(dt) {
    for (const s of [this.soft, this.glow, this.star]) {
      let j = 0;
      for (const p of s.list) {
        p.t += dt; if (p.t >= p.life) continue;
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
        s.list[j++] = p;
      }
      s.list.length = j; s.draw();
    }
    let j = 0;
    for (const p of this.chunks) {
      p.t += dt; if (p.t >= p.life) continue;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d; p.vy = p.vy * (p.drag ? d : 1) - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.vr *= 0.5; }
      p.rx += p.vr * dt; p.ry += p.vr * 0.7 * dt;
      const s = p.s * Math.min(1, (p.life - p.t) * 5);
      _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.rx, p.ry, 0)), _s.set(s * p.sx, s * p.sy, s * p.sz));
      this.cm.setMatrixAt(j, _m); this.cm.setColorAt(j, p.c);
      this.chunks[j++] = p;
    }
    this.chunks.length = j; this.cm.count = j;
    this.cm.instanceMatrix.needsUpdate = true; if (this.cm.instanceColor) this.cm.instanceColor.needsUpdate = true;
  }
}
