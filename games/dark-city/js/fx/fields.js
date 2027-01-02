// What will and violence do to the surfaces around them. Each field is a volume; whatever the
// depth buffer holds inside it ripples, catches gathered light, splits open or keeps a stain.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH, GLSL_WORLD, GLSL_FORCE } from './env.js';
import { basis } from './util.js';

export const F = { STRAIN: 0, WAVE: 1, CRACK: 2, STAIN: 3, GLOW: 4 };

const VS = /* glsl */`
attribute vec4 iC, iX, iY, iZ, iCol, iP, iQ;
varying vec3 vC, vX, vY, vZ; varying vec4 vCol, vP, vQ; varying vec3 vK; varying vec2 vFlat;
void main() {
  vC = iC.xyz; vX = iX.xyz; vY = iY.xyz; vZ = iZ.xyz; vCol = iCol; vP = iP; vQ = iQ; vK = vec3(iC.w, iX.w, iY.w);
  vFlat = position.xy;
  #ifdef FX_FLAT
  vec3 w = iC.xyz + iX.xyz * position.x + iY.xyz * position.y + normalize(iZ.xyz) * 0.02;
  #else
  vec3 w = iC.xyz + iX.xyz * position.x + iY.xyz * position.y + iZ.xyz * position.z;
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const FS = /* glsl */`
uniform sampler2D fxCrack; uniform mat4 fxView;
varying vec3 vC, vX, vY, vZ; varying vec4 vCol, vP, vQ; varying vec3 vK; varying vec2 vFlat;
${GLSL_DEPTH}
${GLSL_WORLD}
${GLSL_FORCE}

vec2 crackUv(vec2 q, float v) { v = mod(floor(v), 4.0); return (vec2(mod(v, 2.0), floor(v / 2.0)) + clamp(q * 0.5 + 0.5, 0.004, 0.996)) * 0.5; }

void main() {
  float kind = vK.x, seed = vP.z, t = vP.x, age = vP.y;
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  vec3 W, N; vec3 l; float z = 1.0;
  #ifdef FX_FLAT
  l = vec3(vFlat, 0.0); W = vC + vX * l.x + vY * l.y; N = normalize(vZ);
  #else
  if (fxGrab.w < 0.5) discard;
  float d = texture2D(fxDepth, uv).x;
  vec3 V = fxViewAt(uv, min(d, 0.99999)); z = -V.z;
  W = (fxCamW * vec4(V, 1.0)).xyz;
  N = normalize(cross(dFdx(W), dFdy(W)) + vec3(0.0, 1e-12, 0.0));
  if (d >= 0.99999) discard;
  vec3 rel = W - vC;
  l = vec3(dot(rel, vX) / dot(vX, vX), dot(rel, vY) / dot(vY, vY), dot(rel, vZ) / dot(vZ, vZ));
  if (dot(N, cameraPosition - W) < 0.0) N = -N;
  if (max(abs(l.x), max(abs(l.y), abs(l.z))) > 1.0) discard;
  #endif
  float k = vCol.a;
  vec3 rel3 = W - vC;
  vec2 o = vec2(seed * 5.13, seed * 2.71);

  #ifdef FX_BEND
  // ---- matter under strain
  float scale = vK.y;                       // metres per tile of the pattern
  // an oblique projection has no seams where faces meet
  vec3 P = rel3 / scale;
  vec2 p = vec2(P.x + P.y * 0.37 + P.z * 0.21, P.z * 0.8 - P.y * 0.83 + P.x * 0.13) * 0.6;
  float r = length(l);
  float lobe = texture2D(fxForce, p * 0.5 + o).b - 0.5;
  vec3 rd = rel3 / max(length(rel3), 1e-3);
  vec2 sd = (mat3(fxView) * rd).xy;
  vec2 off = vec2(0.0); float light = 0.0, shade = 0.0, env = 0.0;
  if (kind < 0.5) {
    vec4 L = fxStir(p + o, age * 1.5);
    env = smoothstep(1.0, 0.15, r + lobe * 0.5 + (L.z - 0.5) * 0.2);
    // slow, uneven swells travel outward through the surface
    float sw = sin((r + lobe * 0.6 + L.z * 0.35) * 11.0 - age * 4.5);
    float tr = 0.85 + 0.15 * sin(age * 29.0 + L.z * 20.0);
    off = (L.xy * 1.3 + sd * sw * 0.8) * env * tr;
    light = (L.w * 0.9 + max(sw, 0.0) * max(sw, 0.0) * 0.3 * smoothstep(0.3, 0.7, L.z)) * env;
    shade = sw * 0.5 * env;
  } else {
    float front = 0.05 + 0.9 * (1.0 - pow(1.0 - t, 2.4));
    vec4 L = fxLiquid(p * (1.1 - t * 0.3) + o);
    float x = (r + lobe * 0.35 + (L.z - 0.5) * 0.2 - front) / (0.12 + 0.14 * t);
    float w = -x * exp(-x * x);
    env = exp(min(x, 0.0) * 0.7) * smoothstep(1.0, 0.0, x) * smoothstep(1.0, 0.8, r);
    float patchy = smoothstep(0.2, 0.75, L.z + lobe);
    off = (sd * w * 2.0 + L.xy * env * 1.1) * (0.5 + patchy);
    light = (exp(-x * x * 1.5) * 0.45 + L.w * env * 0.8) * patchy;
    shade = w * 0.9;
  }
  vec2 so = off * vK.z * fxBendK * k * clamp(scale * fxClip.w * 0.5 / max(z, 0.3), 0.03, 0.3);
  float a = clamp(length(off) * 3.0 * k + abs(shade) * k * 2.0 + light * k * 2.0, 0.0, 1.0);
  if (a < 0.003) discard;
  vec3 c = fxBehind(uv, so, z - 0.3 - scale * 0.3, 0.25);
  c *= max(0.5, 1.0 + (shade * 0.35 + clamp(off.y, -1.5, 1.5) * 0.15) * k * (1.0 + fxDay));
  gl_FragColor = vec4((c + fxOut(fxSheen(c, vCol.rgb, light * k * 0.6))) * a, a);
  #else
  // ---- marks left on matter
  vec3 axis = normalize(vZ);
  float face = smoothstep(0.25, 0.6, dot(N, axis)) * smoothstep(1.0, 0.6, abs(l.z));
  #ifdef FX_FLAT
  vec3 bg = vec3(0.1);
  #else
  vec3 bg = texture2D(fxScene, uv).rgb;
  #endif
  vec3 add = vec3(0.0); float dark = 0.0;
  if (kind < 2.5) {
    vec3 C = texture2D(fxCrack, crackUv(l.xy, vQ.x)).rgb;
    float open = smoothstep(C.g - 0.02, C.g + 0.05, t * 1.05);
    float grow = smoothstep(C.g, C.g + 0.4, t * 1.3);
    float grit = texture2D(fxNoise, l.xy * 3.1 + o).g;
    float fis = smoothstep(0.5 - grow * 0.4, 0.9 - grow * 0.35, C.r + (grit - 0.5) * 0.3 * step(0.02, C.r)) * open;
    // the far lip of each fissure catches light; the near side falls into shadow
    vec2 ld = vec2(0.006, 0.012);
    float lip = clamp(texture2D(fxCrack, crackUv(l.xy - ld, vQ.x)).r - C.r, 0.0, 1.0) * open;
    float sh = clamp(texture2D(fxCrack, crackUv(l.xy + ld * 1.5, vQ.x)).r - C.r, 0.0, 1.0) * open;
    float plate = smoothstep(0.25, 0.8, C.b) * open * (0.5 + grit);
    dark = fis * 0.95 + sh * 0.5 + plate * 0.3;
    float deep = smoothstep(0.5, 1.0, C.r) * (1.0 - smoothstep(0.1, 0.6, C.g));
    float fl = smoothstep(0.3, 0.8, texture2D(fxNoise, l.xy * 0.9 + vec2(age * 0.25, seed)).r);
    float hot = vQ.y * deep * (0.3 + fl);
    add = vCol.rgb * fis * hot * fxGlow + min(bg, vec3(2.0)) * lip * 1.5 + fxAmb * 0.3 * lip;
    add += vCol.rgb * (lip + sh) * hot * 0.5 * fxGlow;
  } else if (kind < 3.5) {
    // a stain: soot, settled dust or wet, with a ragged edge
    float n = texture2D(fxFlow, l.xy * 0.45 + o).b, m = texture2D(fxForce, l.xy * 0.3 + o).b;
    float fine = texture2D(fxNoise, l.xy * 1.7 + o).g;
    float r = length(l.xy) + (m - 0.5) * 0.7 + (n - 0.5) * 0.4;
    float s = smoothstep(0.95, 0.2, r) * (0.55 + 0.6 * fine) * smoothstep(1.0, 0.85, length(l.xy));
    dark = clamp(s, 0.0, 1.0) * vQ.y;
    add = vCol.rgb * (fxAmb * 1.2 + min(bg, vec3(1.5)) * 1.5) * clamp(s, 0.0, 1.0) * vQ.z;
  } else {
    // light lying on the ground in a soft, uneven pool
    float n = texture2D(fxFlow, l.xy * 0.5 + o + age * 0.03).b;
    float s = smoothstep(1.0, 0.0, length(l.xy) + (n - 0.5) * 0.5);
    add = fxSheen(bg, vCol.rgb, s * s * (0.5 + n));
  }
  float f = face * k;
  gl_FragColor = vec4(fxOut(add) * f, clamp(dark * f, 0.0, 1.0));
  #endif
}`;

const STRIDE = 28;

class Layer {
  constructor(env, max, bend, flat) {
    this.max = max; this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    if (flat) {
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    } else {
      const b = new THREE.BoxGeometry(2, 2, 2); g.setAttribute('position', b.attributes.position); g.setIndex(b.index);
    }
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * STRIDE), STRIDE).setUsage(THREE.DynamicDrawUsage);
    ['iC', 'iX', 'iY', 'iZ', 'iCol', 'iP', 'iQ'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    this.u = { fxView: { value: new THREE.Matrix4() } };
    const m = env.refractor({ vs: VS, fs: FS, u: this.u, side: flat ? THREE.DoubleSide : THREE.BackSide, depthTest: flat, defines: bend ? { FX_BEND: 1 } : flat ? { FX_FLAT: 1 } : {}, name: bend ? 'fxStrain' : 'fxMarks' });
    if (flat) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = bend ? 9.5 : 13; this.mesh.name = m.name; this.mesh.userData.fx = true; this.mesh.visible = false; this.mesh.raycast = () => {};
    this.mesh.onBeforeRender = (r, s, cam) => { this.u.fxView.value.copy(cam.matrixWorldInverse); };
  }
  put(f, a) {
    if (this.n >= this.max || a <= 0.002) return;
    const A = this.buf.array, o = this.n++ * STRIDE;
    A[o] = f.x; A[o + 1] = f.y; A[o + 2] = f.z; A[o + 3] = f.kind;
    A[o + 4] = f.X[0]; A[o + 5] = f.X[1]; A[o + 6] = f.X[2]; A[o + 7] = f.scale;
    A[o + 8] = f.Y[0]; A[o + 9] = f.Y[1]; A[o + 10] = f.Y[2]; A[o + 11] = f.bend;
    A[o + 12] = f.Z[0]; A[o + 13] = f.Z[1]; A[o + 14] = f.Z[2]; A[o + 15] = 0;
    A[o + 16] = f.c[0]; A[o + 17] = f.c[1]; A[o + 18] = f.c[2]; A[o + 19] = a;
    A[o + 20] = f.phase; A[o + 21] = f.age; A[o + 22] = f.seed; A[o + 23] = 0;
    A[o + 24] = f.q0; A[o + 25] = f.q1; A[o + 26] = f.q2; A[o + 27] = 0;
  }
  flush() {
    const g = this.mesh.geometry; g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; }
    const n = this.n; this.n = 0; return n;
  }
}

export class Fields {
  constructor(fx) {
    this.fx = fx; this.live = []; this.now = []; this.nowN = 0; this.count = 0;
    this.deep = fx.level >= 1;
    this.max = [6, 10, 16, 28, 36][fx.level] ?? 16;
    this.bend = this.deep ? new Layer(fx.env, 12, true, false) : null;
    this.marks = new Layer(fx.env, this.max, false, !this.deep);
    this.group = new THREE.Group(); this.group.name = 'fxFields';
    if (this.bend) this.group.add(this.bend.mesh);
    this.group.add(this.marks.mesh);
  }
  get canBend() { return !!this.bend && this.fx.T.on.distortion; }

  fill(f, kind, p, r, o) {
    const R = this.fx.rand;
    f.kind = kind; f.x = p[0]; f.y = p[1]; f.z = p[2]; f.r = r;
    const n = o.n || [0, 1, 0];
    let [t, b] = o.along ? [o.along, [n[1] * o.along[2] - n[2] * o.along[1], n[2] * o.along[0] - n[0] * o.along[2], n[0] * o.along[1] - n[1] * o.along[0]]] : basis(n);
    f.seed = o.seed ?? R();
    if (kind >= F.CRACK && !o.along) { const a = f.seed * 6.283, c = Math.cos(a), s = Math.sin(a); [t, b] = [t.map((v, i) => v * c + b[i] * s), t.map((v, i) => b[i] * c - v * s)]; }
    const asp = o.aspect || 1, dep = o.depth ?? (kind >= F.CRACK ? Math.min(1.2, Math.max(0.25, r * 0.3)) : r);
    f.X = [t[0] * r * asp, t[1] * r * asp, t[2] * r * asp]; f.Y = [b[0] * r, b[1] * r, b[2] * r]; f.Z = [n[0] * dep, n[1] * dep, n[2] * dep];
    const k = o.k ?? 0.5, c = o.c && (this.fx.T.on.shimmer || kind === F.STAIN) ? o.c : [0, 0, 0];
    f.c = [c[0] * k, c[1] * k, c[2] * k];
    f.scale = o.scale ?? Math.max(0.6, r * 1.3); f.bend = o.bend ?? 0.05; f.a = o.a ?? 1;
    f.t = -(o.delay || 0); f.age = o.age ?? 0; f.phase = o.phase ?? 0; f.life = o.life ?? 1;
    f.q0 = o.variant ?? Math.floor(f.seed * 4); f.q1 = o.q1 ?? (kind === F.STAIN ? 0.5 : 0); f.q2 = o.q2 ?? 0;
    f.open = o.open ?? 0.6; f.cool = o.cool ?? 2; f.fin = o.fin ?? 0.1; f.fout = o.fout ?? 0.3; f.held = !!o.held; f.hot = f.q1; f.fade = 1;
    return f;
  }
  // A lasting or passing field. `held` fields stay until released and are driven by their owner.
  add(kind, p, r, o = {}) {
    if (kind < F.CRACK && !this.canBend) return null;
    if (kind >= F.CRACK && !this.fx.T.on.decals) return null;
    if (this.live.length >= this.max) { const i = this.live.findIndex(f => !f.held); if (i < 0) return null; this.live.splice(i, 1); }
    const f = this.fill({}, kind, p, r, o); this.live.push(f); return f;
  }
  sprite(kind, p, r, o) {
    if (kind < F.CRACK ? !this.canBend : !this.fx.T.on.decals) return null;
    const f = this.now[this.nowN] || (this.now[this.nowN] = {}); this.nowN++;
    return this.fill(f, kind, p, r, o);
  }
  // Let a held field linger and then fade.
  release(f, linger = 8, fade = 3) { if (!f || !f.held) return; f.held = false; f.t = 0; f.life = linger + fade; f.fin = 0; f.fout = fade / f.life; f.done = true; f.hot = f.q1; f.cool = 1.2; }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const f = this.live[i]; f.t += dt; if (f.t < 0) continue;
      f.age += dt;
      if (f.held) continue;
      if (f.t >= f.life) { this.live.splice(i, 1); continue; }
      if (f.kind === F.CRACK) { if (!f.done) f.phase = Math.min(1, f.t / f.open) ** 0.6; f.q1 = f.hot * Math.exp(-f.t / f.cool); }
      else f.phase = f.t / f.life;
    }
  }
  draw() {
    for (const f of this.live) {
      if (f.t < 0) continue;
      let a = f.a;
      if (!f.held) {
        const k = f.t / f.life;
        if (f.kind === F.WAVE) a *= Math.min(1, k / 0.06 + 0.2) * (1 - k * k);
        else { if (f.fin > 0) a *= Math.min(1, f.t / f.fin); if (k > 1 - f.fout) a *= (1 - k) / f.fout; }
      }
      (f.kind < F.CRACK ? this.bend : this.marks).put(f, a);
    }
    for (let i = 0; i < this.nowN; i++) { const f = this.now[i]; (f.kind < F.CRACK ? this.bend : this.marks).put(f, f.a); }
    this.nowN = 0;
    this.count = (this.bend ? this.bend.flush() : 0) + this.marks.flush();
    return this.deep ? this.count : 0;
  }
  clear() { this.live.length = 0; this.nowN = 0; this.count = 0; this.bend?.flush(); this.marks.flush(); }
  dispose() { this.clear(); this.group.removeFromParent(); this.bend?.mesh.geometry.dispose(); this.marks.mesh.geometry.dispose(); }
}
