// Immediate-mode glowing ribbons for lightning, arcs, lasers and light shafts.
import * as THREE from '../vendor/three.module.min.js';
import { PREMUL, fxFlags, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL } from './grab.js';

const VS = /* glsl */`
attribute vec3 aNext; attribute vec4 aCol; attribute vec4 aPar; // side, width, along, profile
varying vec4 vCol; varying vec3 vP; varying float vZ;
uniform float uPx;
void main() {
  vec3 dir = aNext; vec3 toC = cameraPosition - position; float dist = length(toC); toC /= max(dist, 1e-4);
  vec3 sd = cross(dir, toC); float l = length(sd); sd = l > 1e-4 ? sd / l : vec3(0.0, 1.0, 0.0);
  float w = max(aPar.y, uPx * dist * 1.5); float k = aPar.y / w;
  vec4 mv = viewMatrix * vec4(position + sd * aPar.x * w, 1.0); vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
  vCol = vec4(aCol.rgb, aCol.a * mix(1.0, k, 0.7)); vP = vec3(aPar.x, aPar.z, aPar.w);
}`;
const FS = /* glsl */`
uniform float uExposure; uniform sampler2D uNoise; uniform float uTime;
varying vec4 vCol; varying vec3 vP; varying float vZ;
${GRAB_GLSL}
${OUT_GLSL}
void main() {
  float x = abs(vP.x), prof = vP.z, a; vec3 c = vCol.rgb;
  if (prof < 0.5) { // electric: white-hot core in a coloured halo
    float core = exp(-x * x * 90.0), halo = exp(-x * x * 7.0) * (1.0 - x);
    a = core + halo * 0.22; c = mix(c, vec3(max(max(c.r, c.g), c.b)), core * 0.7);
  } else if (prof < 1.5) { // soft beam
    a = (1.0 - x) * (1.0 - x);
  } else if (prof < 2.5) { // dusty light shaft
    float n = texture2D(uNoise, vec2(vP.x * 0.35 + vP.y * 0.05, vP.y * 0.15 - uTime * 0.01)).r;
    float n2 = texture2D(uNoise, vec2(vP.x * 1.3, 0.3 + uTime * 0.004)).g;
    a = (1.0 - smoothstep(0.0, 1.0, x)) * (0.45 + 0.8 * n) * (0.6 + 0.8 * n2);
    a *= fxSoft(vZ, 0.6);
  } else { // laser: hard core, tight glow
    a = exp(-x * x * 30.0) * 1.5 + exp(-x * x * 4.0) * 0.25 * (1.0 - x);
    c = mix(c, vec3(max(max(c.r, c.g), c.b)), exp(-x * x * 80.0) * 0.5);
  }
  a *= vCol.a;
  gl_FragColor = vec4(fxAdd(c * a * uExposure), 0.0);
}`;

export const PROF = { bolt: 0, soft: 1, shaft: 2, laser: 3 };

export class Ribbons {
  constructor(ctx, maxSeg = 3000) {
    this.ctx = ctx; this.max = maxSeg * 6; this.n = 0;
    const g = this.geo = new THREE.BufferGeometry();
    const A = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(this.max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a.array; };
    this.P = A('position', 3); this.N = A('aNext', 3); this.C = A('aCol', 4); this.R = A('aPar', 4);
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: FS, uniforms: { ...shared(ctx), uPx: ctx.uPx } });
    this.mesh = fxFlags(new THREE.Mesh(g, this.mat)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 31; this.mesh.visible = false; this.mesh.name = 'fx:ribbons';
    useGrab(ctx, this.mesh, false, true); ctx.group.add(this.mesh);
  }
  begin() { this.n = 0; }
  v(p, d, side, w, along, prof, c, a) {
    const i = this.n++; this.P[i * 3] = p[0]; this.P[i * 3 + 1] = p[1]; this.P[i * 3 + 2] = p[2]; this.N[i * 3] = d[0]; this.N[i * 3 + 1] = d[1]; this.N[i * 3 + 2] = d[2];
    this.C[i * 4] = c[0]; this.C[i * 4 + 1] = c[1]; this.C[i * 4 + 2] = c[2]; this.C[i * 4 + 3] = a; this.R[i * 4] = side; this.R[i * 4 + 1] = w; this.R[i * 4 + 2] = along; this.R[i * 4 + 3] = prof;
  }
  // pts: array of [x,y,z]. w and a may be numbers or functions of u (0..1).
  strip(pts, w, c, a = 1, prof = 0, vScale = 1) {
    const n = pts.length; if (n < 2 || this.n + (n - 1) * 6 > this.max) return;
    const W = typeof w === 'function' ? w : () => w, Al = typeof a === 'function' ? a : () => a;
    const dirs = this._d || (this._d = []);
    for (let i = 0; i < n; i++) {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)]; let x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2]; const l = Math.hypot(x, y, z) || 1;
      const d = dirs[i] || (dirs[i] = [0, 0, 0]); d[0] = x / l; d[1] = y / l; d[2] = z / l;
    }
    for (let i = 0; i < n - 1; i++) {
      const u0 = i / (n - 1), u1 = (i + 1) / (n - 1), w0 = W(u0), w1 = W(u1), a0 = Al(u0), a1 = Al(u1), p = pts[i], q = pts[i + 1], d0 = dirs[i], d1 = dirs[i + 1];
      this.v(p, d0, -1, w0, u0 * vScale, prof, c, a0); this.v(p, d0, 1, w0, u0 * vScale, prof, c, a0); this.v(q, d1, 1, w1, u1 * vScale, prof, c, a1);
      this.v(p, d0, -1, w0, u0 * vScale, prof, c, a0); this.v(q, d1, 1, w1, u1 * vScale, prof, c, a1); this.v(q, d1, -1, w1, u1 * vScale, prof, c, a1);
    }
  }
  seg(p, q, w0, w1, c, a0, a1 = a0, prof = 1) { this.strip([p, q], u => (u ? w1 : w0), c, u => (u ? a1 : a0), prof); }
  flush() {
    this.geo.setDrawRange(0, this.n); this.mesh.visible = this.n > 0; if (!this.n) return;
    for (const k in this.geo.attributes) { const a = this.geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}

// Midpoint-displaced lightning path.
export function boltPath(a, b, rng, jag = 0.18, levels = 5) {
  let pts = [a, b]; const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let amp = L * jag;
  for (let l = 0; l < levels; l++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      out.push([(p[0] + q[0]) / 2 + rng.sym(amp), (p[1] + q[1]) / 2 + rng.sym(amp), (p[2] + q[2]) / 2 + rng.sym(amp)], q);
    }
    pts = out; amp *= 0.55;
  }
  return pts;
}
// Main channel plus forks: [{pts, w}]
export function boltTree(a, b, rng, o = {}) {
  const jag = o.jag ?? 0.16, main = boltPath(a, b, rng, jag, o.levels ?? 5), out = [{ pts: main, w: 1 }];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L];
  for (let i = 0; i < (o.forks ?? 3); i++) {
    const s = main[Math.floor(rng.range(0.15, 0.75) * main.length)], f = rng.cone(d, 0.45), l = L * rng.range(0.15, 0.4);
    out.push({ pts: boltPath(s, [s[0] + f[0] * l, s[1] + f[1] * l, s[2] + f[2] * l], rng, jag * 1.3, 3), w: 0.45 });
  }
  return out;
}
