// Branching electrical discharges: tortuous channels that fork again and again, drawn as a
// white-hot core inside a coloured glow, with a wide soft bloom around the main channels.
import * as THREE from '../vendor/three.module.min.js';
import { PREMUL, fxFlags, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL } from './grab.js';
import { SCENE_EXP_GLSL } from './exposure.js';
import { add, sub, mul, unit, len, dot, clamp, basis } from './util.js';

// A wandering path from a to b. Each stretch is split at an uneven point and pushed sideways,
// with the odd sharp kink, so bends appear at every scale and no two runs look alike.
export function channel(a, b, R, o = {}) {
  const D = sub(b, a), L = len(D); if (L < 1e-5) return [[...a], [...b]];
  const d = mul(D, 1 / L), [tx, ty, tz, bx, by, bz] = basis(d, [0, 0, 0, 0, 0, 0]);
  const n = o.n || 32, wander = o.wander ?? 0.12, rough = o.rough ?? 1, flat = o.flat || null;
  let end = b;
  if (o.free) end = add(add(b, [tx, ty, tz], R.sym(wander) * L * 1.5), [bx, by, bz], R.sym(wander) * L * 1.5);
  const pts = [[...a]];
  const split = (p, q, depth, amp) => {
    const e = sub(q, p), l = len(e);
    if (depth <= 0 || (depth < 4 && l < (L / n) * 1.1)) { pts.push(q); return; }
    const u = R.range(0.3, 0.7), kick = R() < 0.12 ? 1.7 : R.range(0.5, 1.1), m = amp * l * kick;
    let ox = R.sym(1), oy = R.sym(1), oz = R.sym(1);
    const k = ox * e[0] + oy * e[1] + oz * e[2], il = 1 / (l * l || 1); ox -= e[0] * k * il; oy -= e[1] * k * il; oz -= e[2] * k * il;
    if (flat) { const f = (ox * flat[0] + oy * flat[1] + oz * flat[2]) * 0.8; ox -= flat[0] * f; oy -= flat[1] * f; oz -= flat[2] * f; }
    const c = [p[0] + e[0] * u + ox * m, p[1] + e[1] * u + oy * m, p[2] + e[2] * u + oz * m], next = Math.min(0.34 * rough, amp * 1.07 + 0.02 * rough);
    split(p, c, depth - 1, next); split(c, q, depth - 1, next);
  };
  split(pts[0], [...end], Math.ceil(Math.log2(n)) + 1, wander * 1.5);
  return pts;
}

// A whole discharge. Returns {lines: [{pts, w, I, t0, t1, depth}], knots}. t0..t1 is when the
// leader passes along each line, in 0..1 of the strike.
export function discharge(a, b, R, o = {}) {
  const L = len(sub(b, a)), lines = [], knots = [], budget = o.budget || 400, maxDepth = o.depth ?? 3;
  let used = 0;
  // Breadth first, so a tight budget drops twigs before limbs.
  const queue = [];
  const grow = (p, q, depth, w, I, t0, span) => {
    const l = len(sub(q, p)); if (l < 1e-4) return;
    const pts = channel(p, q, R, { n: Math.max(4, Math.round((o.n || 40) * (depth ? clamp(l / L, 0.1, 0.6) * (depth > 1 ? 0.5 : 0.8) : 1))), wander: (o.wander ?? 0.1) * (1 + depth * 0.35), rough: o.rough ?? 1, free: depth > 0 || o.free, flat: o.flat });
    const n = pts.length - 1; used += n;
    const W = new Float32Array(n + 1), A = new Float32Array(n + 1); let v = 1;
    for (let i = 0; i <= n; i++) {
      const u = i / n; v = clamp(v * 0.75 + 0.25 + R.sym(0.3), 0.55, 1.5);
      const root = !depth && o.both ? Math.min(1, 0.15 + u * 5) : 1;
      const taper = (depth || o.free ? 1 - 0.85 * u : 1 - 0.45 * u) * (0.4 + 0.6 * root);
      W[i] = w * taper * (0.8 + 0.25 * v); A[i] = I * v * root * (depth || o.free ? 1 - u * u * 0.9 : 1);
    }
    const line = { pts, w: W, I: A, t0, t1: t0 + span, depth }; lines.push(line);
    if (depth >= maxDepth) return;
    const nb = Math.round((o.forks ?? 5) * (depth ? 0.3 / depth : 1) * R.range(0.7, 1.3));
    for (let i = 0; i < nb; i++) {
      const u = 0.08 + 0.8 * ((i + R()) / nb), s = Math.min(n - 1, Math.floor(u * n)), at = pts[s];
      const dir = unit(sub(pts[Math.min(n, s + 4)], pts[Math.max(0, s - 2)]));
      let f = R.cone(dir, R.range(0.15, 0.65));
      if (o.flat) f = unit(add(f, o.flat, -dot(f, o.flat) * 0.8), dir);
      const major = !depth && R() < 0.3, bl = l * (major ? R.range(0.45, 0.7) : R.range(0.15, 0.45)) * (1 - u * 0.5);
      // the channel thins after giving off a major fork
      if (major) for (let k = s; k <= n; k++) { W[k] *= 0.85; A[k] *= 0.92; }
      if (depth < 2) knots.push({ p: at, k: (major ? 1 : 0.5) * I, t: t0 + span * u });
      queue.push([at, add(at, f, bl), depth + 1, W[s] * (major ? 0.85 : 0.55), A[s] * (major ? 0.85 : 0.6), t0 + span * u, span * (bl / l) * 1.1]);
    }
  };
  grow(a, b, 0, 1, 1, 0, 0.8);
  for (let i = 0; i < queue.length && used < budget; i++) grow(...queue[i]);
  // coarse, smoothed copies carry the wide bloom without folding over at kinks
  for (const l of lines) if (l.depth < 2) l.soft = soften(l.pts, l.depth ? 3 : 4);
  return { lines, knots, L };
}

function soften(pts, step) {
  const out = []; for (let i = 0; i < pts.length - 1; i += step) out.push(pts[i]); out.push(pts[pts.length - 1]);
  for (let it = 0; it < 2; it++) for (let i = 1; i < out.length - 1; i++) { const p = out[i - 1], q = out[i], r = out[i + 1]; out[i] = [(p[0] + 2 * q[0] + r[0]) / 4, (p[1] + 2 * q[1] + r[1]) / 4, (p[2] + 2 * q[2] + r[2]) / 4]; }
  return out;
}

const VS = /* glsl */`
attribute vec3 aDir; attribute vec4 aP; attribute vec3 aCol; // aP: side, half width, intensity, layer (0 core, 1 bloom)
uniform float uPx;
varying vec4 vP; varying vec3 vCol;
void main() {
  vec3 toC = cameraPosition - position; float dist = length(toC); toC /= max(dist, 1e-4);
  vec3 sd = cross(aDir, toC); float l = length(sd); sd = l > 1e-4 ? sd / l : vec3(0.0, 1.0, 0.0);
  float minW = uPx * dist * (aP.w > 0.5 ? 6.0 : 3.0), w = max(aP.y, minW);
  vec4 mv = viewMatrix * vec4(position + sd * aP.x * w, 1.0);
  gl_Position = projectionMatrix * mv;
  vP = vec4(aP.x, aP.z * mix(1.0, aP.y / w, 0.6) * smoothstep(w, w * 6.0, dist), aP.w, -mv.z); vCol = aCol;
}`;
const FS = /* glsl */`
uniform float uExposure;
varying vec4 vP; varying vec3 vCol;
${SCENE_EXP_GLSL}
${GRAB_GLSL}
${OUT_GLSL}
void main() {
  float x = abs(vP.x), I = vP.y, cover = 0.0; vec3 c;
  if (vP.z < 0.5) {
    float core = exp(-x * x * 28.0), glow = exp(-x * x * 6.0) * (1.0 - x * x), mid = exp(-x * x * 12.0);
    c = (mix(vCol, vec3(0.8, 0.93, 1.0), 0.65) * core * 7.0 + vCol * (mid * 2.5 + glow * 1.2)) * I;
    // a little coverage keeps the channel's colour over a bright cloud
    cover = clamp(glow * I * 0.45, 0.0, 0.6);
  } else {
    float g = max(1.0 - x, 0.0); c = vCol * (g * g * g * 0.8 + exp(-x * x * 10.0) * 0.5 * g) * I;
  }
  gl_FragColor = vec4(fxAdd(c / clamp(fxSceneExp(), 0.02, 50.0)), cover);
}`;

export class Bolts {
  constructor(ctx, maxSeg = 4000) {
    this.ctx = ctx; this.max = maxSeg * 4; this.n = 0; this.ni = 0;
    const g = this.geo = new THREE.BufferGeometry();
    const A = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(this.max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a.array; };
    this.P = A('position', 3); this.D = A('aDir', 3); this.A = A('aP', 4); this.C = A('aCol', 3);
    this.idx = new THREE.BufferAttribute(new Uint16Array(maxSeg * 6), 1); this.idx.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.idx);
    const m = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: FS, uniforms: { ...shared(ctx), uPx: ctx.uPx } });
    this.mesh = fxFlags(new THREE.Mesh(g, m)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 31; this.mesh.visible = false; this.mesh.name = 'fx:bolts';
    useGrab(ctx, this.mesh, false, false); ctx.group.add(this.mesh);
  }
  begin() { this.n = 0; this.ni = 0; }
  // One strip through the first `count` points. w(i), I(i).
  strip(pts, count, w, I, c, layer) {
    if (count < 2 || this.n + count * 2 > this.max) return;
    const { P, D, A, C } = this, X = this.idx.array;
    for (let i = 0; i < count; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      const ww = w(i), ii = I(i);
      for (let s = 0; s < 2; s++) {
        const v = this.n + i * 2 + s;
        P[v * 3] = p[0]; P[v * 3 + 1] = p[1]; P[v * 3 + 2] = p[2];
        D[v * 3] = dx; D[v * 3 + 1] = dy; D[v * 3 + 2] = dz;
        A[v * 4] = s ? 1 : -1; A[v * 4 + 1] = ww; A[v * 4 + 2] = ii; A[v * 4 + 3] = layer;
        C[v * 3] = c[0]; C[v * 3 + 1] = c[1]; C[v * 3 + 2] = c[2];
      }
      if (i < count - 1) { const v = this.n + i * 2; X[this.ni++] = v; X[this.ni++] = v + 1; X[this.ni++] = v + 3; X[this.ni++] = v; X[this.ni++] = v + 3; X[this.ni++] = v + 2; }
    }
    this.n += count * 2;
  }
  // Draw a discharge. width: half width of the core strip in metres. lead: 0..1 progress of the leader.
  draw(B, width, c, I, lead = 1, bloom = 1) {
    if (I <= 0.01) return;
    for (const l of B.lines) {
      const f = lead >= 1 ? 1 : clamp((lead - l.t0) / Math.max(l.t1 - l.t0, 1e-3)); if (f <= 0) continue;
      const n = l.pts.length, cnt = f >= 1 ? n : Math.max(2, Math.ceil(n * f));
      this.strip(l.pts, cnt, i => width * l.w[i], i => l.I[i] * I, c, 0);
      if (l.soft && bloom > 0) {
        const m = l.soft.length, sc = f >= 1 ? m : Math.max(2, Math.ceil(m * f)), k = (l.depth ? 0.5 : 1) * bloom * I;
        this.strip(l.soft, sc, i => width * 7 * l.w[Math.min(n - 1, Math.round((i / (m - 1)) * (n - 1)))] + width * 2, i => k * 0.9 * Math.sin(Math.PI * clamp(0.08 + (0.92 * i) / (m - 1))) ** 0.7, c, 1);
      }
    }
  }
  flush() {
    this.geo.setDrawRange(0, this.ni); this.mesh.visible = this.ni > 0; if (!this.ni) return;
    for (const k in this.geo.attributes) { const a = this.geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    this.idx.clearUpdateRanges(); this.idx.addUpdateRange(0, this.ni); this.idx.needsUpdate = true;
  }
}

// Brightness of one strike over its life u (0..1): the leader creeps out, the channel flares,
// restrikes once or twice and dies away.
export function strikeLevel(s, u, calm = 0) {
  if (u < s.lead) return 0.5;
  const v = (u - s.lead) / (1 - s.lead);
  let k = 0.35 + 0.65 * Math.exp(-v * 5);
  for (const r of s.re) if (v > r) k = Math.max(k, 0.4 + 0.6 * Math.exp(-(v - r) * 8));
  k *= 1 - v * v * v;
  return calm > 0 ? k + (0.6 * Math.sin(Math.PI * v) - k) * calm : k;
}
export function strike(B, R, life, o = {}) {
  return { B, t: 0, life, lead: o.lead ?? R.range(0.1, 0.25), re: R() < 0.7 ? [R.range(0.25, 0.45), ...(R() < 0.4 ? [R.range(0.55, 0.7)] : [])] : [], ...o };
}

// Some sets stage an EMP of their own (`hooks.emp`) with plain one-pixel line arcs. While a real
// EMP plays there, those stand-ins give way to these discharges. Returns a function that brings
// them back, or null when the set has none.
export function hushSetArcs(ctx) {
  const set = ctx.setView?.(), root = ctx.setRoot;
  if (!set?.hooks?.emp || !root?.children) return null;
  const hidden = [];
  for (const o of root.children) {
    const m = o.material;
    if (!o.isLineSegments || o.frustumCulled || typeof o.userData?.update !== 'function' || !m?.isLineBasicMaterial || m.blending !== THREE.AdditiveBlending || !m.visible) continue;
    m.visible = false; hidden.push(o);
  }
  if (!hidden.length) return null;
  return { busy: () => hidden.some(o => o.visible && o.parent), release: () => { for (const o of hidden) o.material.visible = true; } };
}
