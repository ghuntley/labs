// Airborne dust filling a room. A coarse grid holds how much dust hangs where and how the room's
// lamps light it. Impacts feed the grid, the dust spreads and settles, and the whole is marched at
// low resolution and laid over the scene.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { PREMUL, fxFlags } from './batch.js';
import { GRAB_GLSL, OUT_GLSL } from './grab.js';
import { Passes, passMat, target2d, mainPass, jitterPhase, IGN_GLSL } from './offscreen.js';
import { clamp, makeRng } from './util.js';

const DMAX = 6, LMAX = 4, NFL = 4;

// Tileable value-noise volume: R broad billows, G finer wisps.
let noiseTex = null;
export function airNoise() {
  if (noiseTex) return noiseTex;
  const n = 32, r = makeRng(4242), d = new Uint8Array(n * n * n * 4);
  const lat = p => { const a = new Float32Array(p * p * p); for (let i = 0; i < a.length; i++) a[i] = r(); return { p, a }; };
  const at = (L, x, y, z) => {
    const p = L.p, fx = x * p, fy = y * p, fz = z * p, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    let u = fx - i, v = fy - j, w = fz - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const g = (a, b, c) => L.a[(((k + c) % p) * p + ((j + b) % p)) * p + ((i + a) % p)];
    const x0 = g(0, 0, 0) + (g(1, 0, 0) - g(0, 0, 0)) * u, x1 = g(0, 1, 0) + (g(1, 1, 0) - g(0, 1, 0)) * u, x2 = g(0, 0, 1) + (g(1, 0, 1) - g(0, 0, 1)) * u, x3 = g(0, 1, 1) + (g(1, 1, 1) - g(0, 1, 1)) * u;
    const y0 = x0 + (x1 - x0) * v, y1 = x2 + (x3 - x2) * v; return y0 + (y1 - y0) * w;
  };
  const A = [lat(4), lat(8), lat(16)], B = [lat(4), lat(8), lat(16)];
  const f = new Float32Array(n * n * n * 2);
  for (let k = 0, o = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, o += 2) {
    const x = i / n, y = j / n, z = k / n;
    f[o] = at(A[0], x, y, z) * 0.55 + at(A[1], x, y, z) * 0.3 + at(A[2], x, y, z) * 0.15;
    f[o + 1] = (1 - Math.abs(at(B[0], x, y, z) * 2 - 1)) * 0.5 + (1 - Math.abs(at(B[1], x, y, z) * 2 - 1)) * 0.32 + at(B[2], x, y, z) * 0.18;
  }
  for (let c = 0; c < 2; c++) {
    let lo = 9, hi = -9; for (let o = c; o < f.length; o += 2) { lo = Math.min(lo, f[o]); hi = Math.max(hi, f[o]); }
    for (let o = 0; o < n * n * n; o++) d[o * 4 + c] = clamp(((f[o * 2 + c] - lo) / (hi - lo) - 0.5) * 1.5 + 0.5) * 255;
  }
  for (let o = 0; o < n * n * n; o++) { d[o * 4 + 2] = r() * 255; d[o * 4 + 3] = 255; }
  noiseTex = new THREE.Data3DTexture(d, n, n, n); noiseTex.format = THREE.RGBAFormat;
  noiseTex.minFilter = noiseTex.magFilter = THREE.LinearFilter; noiseTex.wrapS = noiseTex.wrapT = noiseTex.wrapR = THREE.RepeatWrapping;
  noiseTex.unpackAlignment = 1; noiseTex.needsUpdate = true;
  return noiseTex;
}

// Light and dust looked up in the grid by every shader that draws matter in the air.
export const AIR_FIELD_GLSL = /* glsl */`
uniform highp sampler3D tAir; uniform vec4 uAirLo; uniform vec4 uAirInv; uniform vec3 uAirL;
// uAirLo.w: 1 when a field is bound. Returns light (rgb) and dust (a) at p.
vec4 fxAir(vec3 p) {
  if (uAirLo.w < 0.5) return vec4(uAirL, 0.0);
  vec3 q = (p - uAirLo.xyz) * uAirInv.xyz;
  vec4 s = textureLod(tAir, clamp(q, 0.0, 1.0), 0.0);
  vec3 o = max(-q, q - 1.0); float inside = 1.0 - smoothstep(0.0, 0.1, max(o.x, max(o.y, o.z)));
  return vec4(uAirL * mix(vec3(1.0), s.rgb * s.rgb * ${LMAX.toFixed(1)}, inside), s.a * s.a * ${DMAX.toFixed(1)} * inside);
}`;

const MARCH = /* glsl */`
uniform mat4 uInvVP; uniform vec3 uEye; uniform vec3 uFwd; uniform vec3 uHi;
uniform highp sampler3D tN; uniform vec4 uDrift; uniform vec4 uH; uniform vec4 uH2; uniform vec3 uAlb;
uniform vec4 uFP[${NFL}]; uniform vec4 uFC[${NFL}];
${GRAB_GLSL}
${AIR_FIELD_GLSL}
${IGN_GLSL}
void main() {
  // uH: extinction per unit, steps, jitter, reach     uH2: noise scale, noise contrast, near clear, max cover
  vec4 far = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(far.xyz / far.w - uEye);
  float cz = max(dot(rd, uFwd), 1e-3), scene = fxSceneDepth(vUv) / cz;
  vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 ta = (uAirLo.xyz - uEye) * inv, tb = (uHi - uEye) * inv, t0v = min(ta, tb), t1v = max(ta, tb);
  float t0 = max(max(t0v.x, t0v.y), max(t0v.z, 0.0)), t1 = min(min(t1v.x, min(t1v.y, t1v.z)), min(scene, t0 + uH.w));
  if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }
  float len = t1 - t0, j = fxIgn(gl_FragCoord.xy + uH.z), n = uH.y;
  float T = 1.0; vec3 acc = vec3(0.0); float dsum = 0.0;
  for (int i = 0; i < 32; i++) {
    if (float(i) >= n) break;
    float a = float(i) / n, b = float(i + 1) / n;
    // closer steps near the eye
    float s0 = t0 + len * a * (0.45 + 0.55 * a), s1 = t0 + len * b * (0.45 + 0.55 * b), ds = s1 - s0, t = s0 + ds * j;
    vec3 p = uEye + rd * t;
    vec4 s = textureLod(tAir, (p - uAirLo.xyz) * uAirInv.xyz, 0.0);
    float d = s.a * s.a * ${DMAX.toFixed(1)};
    if (d < 0.003) continue;
    vec3 q = p * uH2.x * vec3(1.0, 1.5, 1.0) + uDrift.xyz;
    float n1 = textureLod(tN, q, 0.0).r, n2 = textureLod(tN, q * 2.7 - uDrift.xyz * 1.7 + 0.37, 0.0).g;
    d *= max(1.0 + uH2.y * ((n1 - 0.5) * 1.8 + (n2 - 0.5) * 0.9), 0.05);
    d *= smoothstep(0.0, uH2.z, t) * (1.0 - 0.5 * smoothstep(10.0, 35.0, t));
    float al = 1.0 - exp(-d * uH.x * ds);
    acc += T * al * s.rgb * s.rgb * ${LMAX.toFixed(1)};
    dsum += d * ds; T *= 1.0 - al;
  }
  float cover = 1.0 - T;
  vec3 col = acc * uAirL * uAlb;
  // flashes light the air around them
  float mean = dsum / max(len, 0.1) * uH.x;
  for (int i = 0; i < ${NFL}; i++) {
    if (uFP[i].w <= 0.0) break;
    vec3 L = uFP[i].xyz - uEye; float tc = dot(L, rd);
    float h = sqrt(max(dot(L, L) - tc * tc, 0.0) + 0.35);
    float I = (atan((t1 - tc) / h) - atan((t0 - tc) / h)) / h;
    float fall = clamp(1.0 - h / uFP[i].w, 0.0, 1.0);
    col += uFC[i].rgb * I * mean * fall * fall * uAlb;
  }
  float k = cover > uH2.w ? (uH2.w + (cover - uH2.w) * 0.3) / cover : 1.0;
  gl_FragColor = vec4(col * k, cover * k);
}`;

const COMP_VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COMP_FS = /* glsl */`
uniform sampler2D tH; uniform vec4 uPx4; varying vec2 vUv;
${GRAB_GLSL}
${OUT_GLSL}
void main() {
  float z = fxSceneDepth(vUv);
  vec2 f = vUv * uPx4.zw - 0.5, b = floor(f), w = f - b;
  vec4 acc = vec4(0.0); float ws = 0.0;
  // a tent over the four nearest texels, each weighted by how well its depth matches
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(mod(float(i), 2.0), floor(float(i) / 2.0)), c = (b + o + 0.5) * uPx4.xy;
    float k = (o.x > 0.5 ? w.x : 1.0 - w.x) * (o.y > 0.5 ? w.y : 1.0 - w.y) + 1e-3;
    float dz = abs(fxSceneDepth(c) - z) / max(z, 0.5);
    k *= 1.0 / (1.0 + dz * dz * 60.0) + 2e-3;
    acc += textureLod(tH, c, 0.0) * k; ws += k;
  }
  vec4 v = acc / ws;
  if (v.a + v.g < 0.002) discard;
  #if defined( TONE_MAPPING )
  float m = max(v.a, 0.05); gl_FragColor = vec4(fxOut(v.rgb / m) * m, v.a);
  #else
  gl_FragColor = v;
  #endif
}`;

const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

// Lamps of the set, whichever renderer holds them.
function lampsOf(ctx) {
  const out = [], list = ctx.R.sys?.lights?.list;
  if (Array.isArray(list)) {
    for (const l of list) {
      if (!l || l.dead || l.visible === false || l.fxOwned || l.only === 'chars' || l.temp || !(l.intensity > 0) || !l.color) continue;
      const p = new THREE.Vector3(); l.getWorldPosition?.(p) || p.copy(l.position);
      let d = null;
      if (l.kind === 'spot' && l.target) { const t = new THREE.Vector3(); l.target.getWorldPosition(t); d = t.sub(p); if (d.lengthSq() < 1e-8) d.set(0, -1, 0); d.normalize(); }
      const w = (l.volumetric ?? 0.5) > 0 ? 0.5 + Math.min(1, l.volumetric ?? 0.5) : 0.4;
      out.push({ p: [p.x, p.y, p.z], d: d && [d.x, d.y, d.z], c: [l.color.r * l.intensity * w, l.color.g * l.intensity * w, l.color.b * l.intensity * w], r: l.distance || 12, co: Math.cos(Math.min(1.5, l.angle ?? 0.6)), ci: Math.cos(Math.min(1.5, (l.angle ?? 0.6) * (1 - (l.penumbra ?? 0.5) * 0.8))) });
    }
    return out;
  }
  ctx.R.scene?.traverse?.(o => {
    if (!(o.isPointLight || o.isSpotLight) || !(o.intensity > 0) || o.userData?.fxOwned) return;
    const p = o.getWorldPosition(new THREE.Vector3()); let d = null;
    if (o.isSpotLight) { d = o.target.getWorldPosition(new THREE.Vector3()).sub(p).normalize(); }
    out.push({ p: p.toArray(), d: d && d.toArray(), c: [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity], r: o.distance || 20, co: Math.cos(o.angle || 0.6), ci: Math.cos((o.angle || 0.6) * 0.6) });
  });
  return out;
}

export class Haze {
  constructor(ctx) {
    this.ctx = ctx; this.field = null; this.gpu = null; this.failed = false; this.sources = new Set(); this.level = 0; this.gain = 1; this.time = 0;
    this.albedo = [0.62, 0.64, 0.63]; this.drift = [0.12, -0.03, 0.07]; this.fixed = null; this.total = 0;
    const blank = new THREE.Data3DTexture(new Uint8Array([128, 128, 128, 0]), 1, 1, 1); blank.needsUpdate = true; this.blank = blank;
    this.uniforms = { tAir: { value: blank }, uAirLo: { value: new THREE.Vector4() }, uAirInv: { value: new THREE.Vector4(1, 1, 1, 0) }, uAirL: { value: new THREE.Vector3(0.3, 0.3, 0.3) } };
  }
  get marched() { const c = this.ctx; return !!(c.R.renderer && c.caps.hdr && c.detail >= 2 && !c.q?.handheld && !this.failed && c.on('particles')); }

  // o: {box, gain, color, drift, shape(x, y, z) -> weight of the standing haze}
  setWorld(o) {
    this.drop(); this.cfg = o || {}; this.gain = this.cfg.gain ?? 1; this.level = 0; this.time = 0;
    this.albedo = this.cfg.color || [0.62, 0.64, 0.63]; this.drift = this.cfg.drift || [0.12, -0.03, 0.07];
    this.fixed = this.cfg.box || null;
    if (this.fixed) this.make(this.fixed);
  }

  make(box) {
    this.drop();
    const ext = [0, 1, 2].map(i => Math.max(1, box[i + 3] - box[i]));
    const cell = Math.max(0.8, Math.cbrt(ext[0] * ext[1] * ext[2] / (this.ctx.detail >= 3 ? 5000 : 2500)));
    const n = ext.map((e, i) => clamp(Math.round(e / cell), i === 1 ? 3 : 4, 64)), N = n[0] * n[1] * n[2];
    const F = this.field = { lo: box.slice(0, 3), hi: [0, 1, 2].map(i => box[i] + ext[i]), n, N, cs: ext.map((e, i) => e / n[i]),
      d: new Float32Array(N), tmp: new Float32Array(N), base: new Float32Array(N), open: new Float32Array(N), data: new Uint8Array(N * 4), lit: 0, acc: 0, dirty: true, live: false };
    const shape = this.cfg?.shape;
    for (let k = 0, o = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++, o++) {
      const x = F.lo[0] + (i + 0.5) * F.cs[0], y = F.lo[1] + (j + 0.5) * F.cs[1], z = F.lo[2] + (k + 0.5) * F.cs[2];
      // dust hangs thickest at body height and thins toward the ceiling and the edges
      const h = (j + 0.5) / n[1], edge = Math.min(i + 0.5, n[0] - i - 0.5, k + 0.5, n[2] - k - 0.5);
      const prof = (0.75 + 0.45 * Math.exp(-(((h - 0.35) / 0.35) ** 2))) * (1 - 0.6 * clamp((h - 0.6) / 0.4));
      F.open[o] = this.fixed ? 1 : clamp(edge / 3);
      F.base[o] = prof * F.open[o] * (shape ? shape(x, y, z) : 1);
      F.data[o * 4] = F.data[o * 4 + 1] = F.data[o * 4 + 2] = 128;
    }
    const t = F.tex = new THREE.Data3DTexture(F.data, n[0], n[1], n[2]); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    this.uniforms.tAir.value = t; this.uniforms.uAirLo.value.set(F.lo[0], F.lo[1], F.lo[2], 1); this.uniforms.uAirInv.value.set(1 / ext[0], 1 / ext[1], 1 / ext[2], 0);
    this.light();
  }
  drop() {
    if (this.field) { this.field.tex.dispose(); this.field = null; }
    this.uniforms.tAir.value = this.blank; this.uniforms.uAirLo.value.w = 0; this.total = 0;
    if (this.gpu) this.gpu.mesh.visible = false;
  }

  // Pools of lamp light, relative to the mean over the grid.
  light() {
    const F = this.field; if (!F) return;
    const L = lampsOf(this.ctx).filter(l => [0, 1, 2].every(i => l.p[i] > F.lo[i] - l.r && l.p[i] < F.hi[i] + l.r));
    F.lit = L.length; F.tried = (F.tried || 0) + 1;
    if (!L.length) return;
    const acc = new Float32Array(F.N * 3), n = F.n; let sum = 0;
    for (let k = 0, o = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++, o++) {
      const x = F.lo[0] + (i + 0.5) * F.cs[0], y = F.lo[1] + (j + 0.5) * F.cs[1], z = F.lo[2] + (k + 0.5) * F.cs[2];
      let r = 0, g = 0, b = 0;
      for (const l of L) {
        const dx = x - l.p[0], dy = y - l.p[1], dz = z - l.p[2], d2 = dx * dx + dy * dy + dz * dz, rr = d2 / (l.r * l.r); if (rr >= 1) continue;
        let w = (1 - rr * rr) ** 2 / (d2 + 2.5);
        if (l.d) { const c = (dx * l.d[0] + dy * l.d[1] + dz * l.d[2]) / Math.sqrt(d2 + 1e-6); const s = clamp((c - l.co) / Math.max(l.ci - l.co, 0.02)); w *= 0.08 + 0.92 * s * s * (3 - 2 * s); }
        r += l.c[0] * w; g += l.c[1] * w; b += l.c[2] * w;
      }
      acc[o * 3] = r; acc[o * 3 + 1] = g; acc[o * 3 + 2] = b; sum += lum(r, g, b);
    }
    const mean = sum / F.N; if (mean <= 1e-6) return;
    let mr = 0, mg = 0, mb = 0; for (let o = 0; o < F.N; o++) { mr += acc[o * 3]; mg += acc[o * 3 + 1]; mb += acc[o * 3 + 2]; }
    const ml = lum(mr, mg, mb) || 1, tint = [mr / ml, mg / ml, mb / ml].map(v => 1 / Math.max(v, 0.2));
    const share = this.cfg?.lamps ?? TUNE.hazeLampShare;
    for (let o = 0; o < F.N; o++) for (let c = 0; c < 3; c++) {
      const v = (1 - share) + share * Math.min(acc[o * 3 + c] * tint[c] / mean, 5);
      F.data[o * 4 + c] = Math.round(Math.sqrt(clamp(v / LMAX)) * 255);
    }
    F.tex.needsUpdate = true;
  }

  ensure(p) {
    const F = this.field;
    if (F && (this.fixed || (p[0] > F.lo[0] + 2 && p[0] < F.hi[0] - 2 && p[2] > F.lo[2] + 2 && p[2] < F.hi[2] - 2 && p[1] > F.lo[1] - 1 && p[1] < F.hi[1] + 1))) return F;
    if (F && this.total > 20 && this.sources.size) return F;
    if (F && this.total > 60) return F;
    const fl = this.ctx.floorOr(p), ce = this.ctx.col.ceiling(p[0], p[1], p[2]), h = clamp(isFinite(ce) ? ce - fl : 6, 3, 8);
    this.make([p[0] - 14, fl, p[2] - 14, p[0] + 14, fl + h, p[2] + 14]);
    return this.field;
  }

  // Throws dust into the air around p.
  feed(p, amount, radius = 1.6) {
    if (this.gain <= 0 || !(amount > 0)) return;
    const F = this.ensure(p), n = F.n, a = amount * this.gain;
    const c = [0, 1, 2].map(i => (p[i] - F.lo[i]) / F.cs[i] - 0.5), r = F.cs.map(s => Math.max(radius / s, 0.8));
    const lo = c.map((v, i) => Math.max(0, Math.floor(v - r[i] * 1.8))), hi = c.map((v, i) => Math.min(n[i] - 1, Math.ceil(v + r[i] * 1.8)));
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const q = ((i - c[0]) / r[0]) ** 2 + ((j - c[1]) / r[1]) ** 2 + ((k - c[2]) / r[2]) ** 2; if (q > 3.2) continue;
      const o = (k * n[1] + j) * n[0] + i, v = F.d[o];
      F.d[o] = v + a * Math.exp(-q) * Math.max(0, 1 - v / (DMAX * 0.6));
    }
    F.live = true; F.dirty = true;
  }
  // Dust hanging at p.
  at(p) {
    const F = this.field; if (!F) return 0;
    const c = [0, 1, 2].map(i => Math.floor((p[i] - F.lo[i]) / F.cs[i]));
    if (c.some((v, i) => v < 0 || v >= F.n[i])) return 0;
    const o = (c[2] * F.n[1] + c[1]) * F.n[0] + c[0]; return F.d[o] + F.base[o] * this.level;
  }

  // A standing body of haze: {box | null, density, color}.
  source(s) { this.sources.add(s); if (s.box && !this.fixed) { this.fixed = s.box; this.owned = true; this.make(s.box); } else if (!this.field) this.ensure(this.ctx.camPos); if (this.field) this.field.dirty = true; return () => { this.sources.delete(s); if (this.field) this.field.dirty = true; if (!this.sources.size && this.owned) { this.owned = false; this.fixed = null; } }; }

  update(dt) {
    const ctx = this.ctx, Lt = ctx.light, g = TUNE.hazeLight * (this.cfg?.light ?? 1);
    this.uniforms.uAirL.value.set(...[0, 1, 2].map(i => ((Lt.sky[i] + Lt.ground[i]) * 0.5 + Lt.sun[i] * 0.4) * g));
    const F = this.field; if (!F) return;
    this.time += dt;
    if (!F.lit && F.tried < 6 && ctx.frame % 20 === 0) this.light();
    F.acc += dt;
    if (F.live && F.acc >= 0.1) {
      const h = Math.min(F.acc, 0.5); F.acc = 0;
      const [nx, ny, nz] = F.n, D = F.d, T = F.tmp, keep = Math.exp(-h / TUNE.hazeSettleSec), sp = Math.min(0.14, TUNE.hazeSpread * h), sy = nx, sz = nx * ny;
      let tot = 0;
      for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
        const v = D[o];
        const s = (i > 0 ? D[o - 1] : v) + (i < nx - 1 ? D[o + 1] : v) + (j > 0 ? D[o - sy] : v) + (j < ny - 1 ? D[o + sy] : v) + (k > 0 ? D[o - sz] : v) + (k < nz - 1 ? D[o + sz] : v);
        T[o] = (v + (s - 6 * v) * sp) * keep; tot += T[o];
      }
      F.d = T; F.tmp = D; this.total = tot; F.dirty = true;
      if (tot < 0.5) { F.d.fill(0); F.live = false; this.total = 0; }
    } else if (!F.live) F.acc = 0;
    if (Math.abs(this.level - (F.shown ?? -1)) > 0.004) F.dirty = true;
    if (F.dirty) this.pack();
    const on = (F.live || this.level > 0.01 || this.sources.size > 0) && this.marched;
    if (on && !this.gpu) this.init();
    if (this.gpu) this.gpu.mesh.visible = on;
  }
  pack() {
    const F = this.field, n = F.n, src = [...this.sources].filter(s => s.density > 0.001);
    for (let k = 0, o = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++, o++) {
      let v = F.d[o] * F.open[o] + F.base[o] * this.level;
      for (const s of src) {
        if (!s.box) { v += F.base[o] * s.density; continue; }
        const x = F.lo[0] + (i + 0.5) * F.cs[0], y = F.lo[1] + (j + 0.5) * F.cs[1], z = F.lo[2] + (k + 0.5) * F.cs[2], b = s.box;
        const e = Math.min(x - b[0], b[3] - x, z - b[2], b[5] - z, b[4] - y, (y - b[1]) + 1);
        if (e > -0.5) v += s.density * clamp((e + 0.5) / 1.5) * (0.6 + 0.4 * F.base[o]);
      }
      F.data[o * 4 + 3] = Math.round(Math.sqrt(clamp(v / DMAX)) * 255);
    }
    F.shown = this.level; F.dirty = false; F.tex.needsUpdate = true;
  }

  init() {
    const r = this.ctx.R.renderer, v4 = () => ({ value: new THREE.Vector4() }), v3 = () => ({ value: new THREE.Vector3() });
    const M = { ...this.ctx.grab.uniforms, ...this.uniforms, uInvVP: { value: new THREE.Matrix4() }, uEye: v3(), uFwd: v3(), uHi: v3(), tN: { value: airNoise() }, uDrift: v4(), uH: v4(), uH2: v4(), uAlb: v3(),
      uFP: { value: Array.from({ length: NFL }, () => new THREE.Vector4()) }, uFC: { value: Array.from({ length: NFL }, () => new THREE.Vector4()) } };
    const C = { ...this.ctx.grab.uniforms, tH: { value: null }, uPx4: v4() };
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mat = new THREE.ShaderMaterial({ ...PREMUL, depthTest: false, vertexShader: COMP_VS, fragmentShader: COMP_FS, uniforms: C });
    const mesh = fxFlags(new THREE.Mesh(geo, mat)); mesh.frustumCulled = false; mesh.name = 'fx:haze'; mesh.renderOrder = 8; mesh.matrixAutoUpdate = false; mesh.userData.noReflect = true;
    // Slow, soft haze keeps its history under temporal antialiasing.
    mesh.userData.reactive = false;
    const G = this.gpu = { P: new Passes(r), M, C, march: passMat(MARCH, M), rt: null, mesh, geo, mat };
    mesh.onBeforeRender = (rr, scene, cam) => {
      let ok = false;
      if (this.field && mainPass(this.ctx, rr, scene, cam)) {
        try { this.ctx.grab.grab(rr, cam, false, true); ok = this.ctx.grab.uniforms.uGrab.value.w > 0.5 && this.render(cam); }
        catch (e) { this.failed = true; console.warn('fx: haze off', e); if (this.ctx.strict) throw e; }
      }
      geo.setDrawRange(0, ok ? 3 : 0); mat.uniformsNeedUpdate = true;
    };
    this.ctx.group.add(mesh);
  }
  render(cam) {
    const G = this.gpu, F = this.field, ctx = this.ctx, M = G.M, hi = ctx.detail >= 3 && !ctx.q?.handheld;
    const W = ctx.grab.w || 1280, H = ctx.grab.h || 720, sc = Math.min(0.5, Math.sqrt((hi ? 90000 : 30000) / (W * H)));
    const w = Math.max(16, Math.round(W * sc)), h = Math.max(16, Math.round(H * sc));
    if (!G.rt || G.rt.width !== w || G.rt.height !== h) { G.rt?.dispose(); G.rt = target2d(w, h); }
    const e = cam.matrixWorld.elements;
    M.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
    M.uEye.value.set(e[12], e[13], e[14]); M.uFwd.value.set(-e[8], -e[9], -e[10]); M.uHi.value.fromArray(F.hi);
    const s = 1 / TUNE.hazeNoiseM, t = this.time;
    M.uDrift.value.set(-this.drift[0] * t * s, -this.drift[1] * t * s, -this.drift[2] * t * s, 0);
    M.uH.value.set(TUNE.hazeExtinction, hi ? 20 : 10, jitterPhase(ctx), 60);
    M.uH2.value.set(s, TUNE.hazeContrast, TUNE.hazeClearM, TUNE.hazeMaxCover);
    const src = [...this.sources].find(q => q.color); M.uAlb.value.fromArray(src?.color || this.albedo);
    let i = 0; const E = ctx.light.exposure;
    for (const l of ctx.light.active) {
      if (i >= NFL || !(l.w >= 10)) break;
      const k = TUNE.hazeFlash * 0.08, m = Math.max(l.c[0], l.c[1], l.c[2]) * k, lim = m > 0 ? 1 / (1 + m / (0.6 * E)) : 1;
      M.uFP.value[i].set(l.p[0], l.p[1], l.p[2], Math.max(l.range, 2)); M.uFC.value[i].set(l.c[0] * k * lim, l.c[1] * k * lim, l.c[2] * k * lim, 0); i++;
    }
    for (; i < NFL; i++) M.uFP.value[i].set(0, 0, 0, 0);
    G.P.begin(); try { G.P.draw(G.march, G.rt); } finally { G.P.end(); }
    G.C.tH.value = G.rt.texture; G.C.uPx4.value.set(1 / w, 1 / h, w, h);
    return true;
  }

  trim() { if (this.gpu?.rt) { this.gpu.rt.dispose(); this.gpu.rt = null; } }
  clear() { if (this.field) { this.field.d.fill(0); this.field.live = false; this.field.dirty = true; } this.total = 0; }
  dispose() {
    this.drop(); this.blank.dispose();
    const G = this.gpu; if (G) { G.mesh.removeFromParent(); for (const k of ['rt', 'march', 'geo', 'mat', 'P']) G[k]?.dispose(); this.gpu = null; }
  }
}
