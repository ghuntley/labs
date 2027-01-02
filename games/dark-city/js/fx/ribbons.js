// Camera-facing strips of light, rebuilt each frame: electric arcs, filaments, trails.
import * as THREE from '../vendor/three.js';

const VS = /* glsl */`
attribute vec4 aCol; varying vec4 vCol; varying vec2 vUv;
void main() { vCol = aCol; vUv = uv; vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; /*FOG*/ }`;
const FS = /* glsl */`
varying vec4 vCol; varying vec2 vUv;
void main() {
  float x = abs(vUv.x);
  float core = exp(-x * x * 40.0), halo = exp(-x * x * 5.0) * (1.0 - x);
  float m = max(vCol.r, max(vCol.g, vCol.b));
  vec3 c = vCol.rgb * halo * 0.6 + mix(vCol.rgb, vec3(m), 0.7) * core * 1.6;
  gl_FragColor = vec4(c * vCol.a * fxGlow, 1.0);
  /*OUT*/
}`;

export class Ribbons {
  constructor(env, maxSeg = 1500) {
    this.max = maxSeg; this.n = 0;
    this.pos = new Float32Array(maxSeg * 12); this.col = new Float32Array(maxSeg * 16);
    const uv = new Float32Array(maxSeg * 8), idx = new Uint16Array(maxSeg * 6);
    for (let i = 0; i < maxSeg; i++) { uv.set([-1, 0, 1, 0, 1, 1, -1, 1], i * 8); const v = i * 4; idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6); }
    const g = new THREE.BufferGeometry();
    this.pa = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.ca = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa); g.setAttribute('aCol', this.ca); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, env.material({ vs: VS, fs: FS, blend: 'add', side: THREE.DoubleSide, name: 'fxRibbons' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; this.mesh.name = 'fxRibbons'; this.mesh.userData.fx = true;
    this.cam = [0, 0, 0]; this.arcs = []; this.tmp = new Float32Array(3 * 65);
  }

  // pts: flat xyz array of `count` points. w0..w1 half width, a0..a1 strength.
  strip(pts, count, w0, w1, c, a0, a1 = a0, taper = false) {
    const P = this.pos, C = this.col, cam = this.cam;
    let lx = 0, ly = 0, lz = 0, rx = 0, ry = 0, rz = 0, pa = 0;
    for (let i = 0; i < count; i++) {
      const j = i * 3, x = pts[j], y = pts[j + 1], z = pts[j + 2];
      const a = Math.max(0, i - 1) * 3, b = Math.min(count - 1, i + 1) * 3;
      const tx = pts[b] - pts[a], ty = pts[b + 1] - pts[a + 1], tz = pts[b + 2] - pts[a + 2];
      const ex = cam[0] - x, ey = cam[1] - y, ez = cam[2] - z;
      let nx = ty * ez - tz * ey, ny = tz * ex - tx * ez, nz = tx * ey - ty * ex;
      const k = i / (count - 1), dist = Math.hypot(ex, ey, ez);
      let w = w0 + (w1 - w0) * k, al = a0 + (a1 - a0) * k;
      if (taper) { const s = Math.sin(k * Math.PI); w *= 0.3 + 0.7 * s; al *= s; }
      const minW = dist * 0.004; if (w < minW) { al *= w / minW; w = minW; }
      const l = (Math.hypot(nx, ny, nz) || 1) / w; nx /= l; ny /= l; nz /= l;
      if (i > 0) {
        if (this.n >= this.max) return;
        const o = this.n * 12, q = this.n * 16;
        P[o] = lx; P[o + 1] = ly; P[o + 2] = lz; P[o + 3] = rx; P[o + 4] = ry; P[o + 5] = rz;
        P[o + 6] = x + nx; P[o + 7] = y + ny; P[o + 8] = z + nz; P[o + 9] = x - nx; P[o + 10] = y - ny; P[o + 11] = z - nz;
        for (let v = 0; v < 4; v++) { C[q + v * 4] = c[0]; C[q + v * 4 + 1] = c[1]; C[q + v * 4 + 2] = c[2]; C[q + v * 4 + 3] = v < 2 ? pa : al; }
        this.n++;
      }
      lx = x - nx; ly = y - ny; lz = z - nz; rx = x + nx; ry = y + ny; rz = z + nz; pa = al;
    }
  }

  // A jagged discharge from a to b that lives for `life` seconds.
  arc(rand, a, b, { c = [0.55, 0.78, 1], k = 3, w = 0.05, life = 0.1, jag = 0.18, forks = 1, delay = 0 } = {}) {
    if (this.arcs.length > 80) return;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (len < 1e-3) return;
    const N = 17, pts = new Float32Array(N * 3);
    pts.set(a, 0); pts.set(b, (N - 1) * 3);
    let amp = len * jag;
    for (let step = N - 1; step > 1; step >>= 1) {
      for (let i = step >> 1; i < N; i += step) {
        const l = (i - (step >> 1)) * 3, r = (i + (step >> 1)) * 3;
        for (let m = 0; m < 3; m++) pts[i * 3 + m] = (pts[l + m] + pts[r + m]) / 2 + rand.s(amp);
      }
      amp *= 0.55;
    }
    const arc = { pts, N, c: [c[0] * k, c[1] * k, c[2] * k], w, t: -delay, life, flick: rand() * 10 };
    this.arcs.push(arc);
    for (let f = 0; f < forks; f++) {
      const i = 3 + rand.int(10), s = [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]], L = len * rand.range(0.2, 0.4);
      const e = [0, 1, 2].map(m => s[m] + ((b[m] - a[m]) / len) * L * 0.7 + rand.s(L * 0.6));
      this.arc(rand, s, e, { c, k: k * 0.6, w: w * 0.6, life: life * 0.8, jag: 0.25, forks: 0, delay });
    }
    return arc;
  }

  update(dt) {
    let n = 0;
    for (const a of this.arcs) { a.t += dt; if (a.t < a.life) this.arcs[n++] = a; }
    this.arcs.length = n;
  }
  draw(gain = 1) {
    for (const a of this.arcs) {
      if (a.t < 0) continue;
      const k = 1 - a.t / a.life, f = 0.65 + 0.35 * Math.sin(a.t * 190 + a.flick);
      this.strip(a.pts, a.N, a.w, a.w * 0.5, a.c, k * f * gain, k * f * gain * 0.6);
    }
    const g = this.mesh.geometry; g.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0;
    if (this.n) {
      this.pa.clearUpdateRanges(); this.pa.addUpdateRange(0, this.n * 12); this.pa.needsUpdate = true;
      this.ca.clearUpdateRanges(); this.ca.addUpdateRange(0, this.n * 16); this.ca.needsUpdate = true;
    }
    this.n = 0;
  }
  clear() { this.arcs.length = 0; this.n = 0; this.mesh.visible = false; }
  dispose() { this.clear(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
