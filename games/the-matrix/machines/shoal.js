// Instanced Sentinels for crowds: a baked shell for the head and tentacles shaped in the vertex
// shader. One draw per level of detail.
import * as THREE from '../vendor/three.module.min.js';
import { loadModel, loadMaps, shared } from './kit.js';
import { machineMaterial, depthMaterial, ENV } from './material.js';
import { FOG } from './fx.js';
import { TUNE } from './tuning.js';
import { hash } from './chain.js';

export const RED = [1.0, 0.0, 0.06];

// Per instance: iP (position, scale), iQ (quaternion), iA (phase, open, dead, glow), iB (bend x, bend y, attack, speed).
const CURVE = /* glsl */`
attribute vec4 iP; attribute vec4 iQ; attribute vec4 iA; attribute vec4 iB; attribute vec4 tent;
uniform float uTime; uniform float uLen;
varying float vGlow; varying float vTent;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 scurve(float t, vec3 root, vec2 rad, float L, float sd) {
  float ph = sd * 6.2831, j1 = fract(sd * 7.31), j2 = fract(sd * 3.77);
  vec2 side = vec2(-rad.y, rad.x);
  float tm = uTime + iA.x;
  float w1 = sin(t * 6.5 - tm * 4.0 + ph), w2 = cos(t * 4.7 - tm * 2.9 + ph * 1.7);
  float a = t * t;
  vec3 swim = vec3(rad * ((0.45 + 0.8 * j1) * (1.0 - exp(-t * 4.0)) + 0.5 * t) + (rad * w1 * 0.9 + side * w2 * 0.8) * a, -L * t);
  swim.xy += iB.xy * a * L * 0.5;
  swim.y -= 0.6 * a * (0.5 + j2);
  float R = L * (0.42 + 0.12 * j2);
  float ang = t * (1.6 + 1.0 * j1);
  vec3 open = vec3(rad * R * sin(ang) * 1.1 + side * (sin(t * 3.1416) * 0.8 * (j1 - 0.5) + w2 * 0.3 * t), -0.6 * sin(t * 3.1416) + R * (1.0 - cos(ang)) * 0.8 + w1 * 0.25 * t);
  float lash = sin(tm * 3.5 + ph);
  vec3 att = vec3(rad * (L * 0.28 * sin(t * 2.8) * (0.8 + 0.3 * lash)), -0.8 * sin(min(t * 2.0, 1.0) * 1.5708) + L * (0.55 + 0.15 * lash) * a);
  vec3 c = mix(mix(swim, open, iA.y), att, iB.z);
  // dead: hanging in world space is applied by the caller through iA.z
  return root + c;
}
`;
const PRE = /* glsl */`
vec3 sP = position, sN = normal;
vGlow = iA.w; vTent = 0.0;
if (tent.w > 0.0) {
  float t = tent.x, sd = tent.z, L = tent.w * uLen;
  vec2 rad = normalize(position.xy + 1e-4);
  vec3 c0 = scurve(t, position, rad, L, sd), c1 = scurve(t + 0.03, position, rad, L, sd);
  vec3 T = normalize(c1 - c0 + vec3(0.0, 0.0, -1e-4));
  vec3 A = normalize(cross(T, vec3(0.31, 0.93, 0.17))), B = cross(T, A);
  sN = A * cos(tent.y) + B * sin(tent.y);
  sP = c0 + sN * normal.x * (1.0 - 0.55 * t * t);
  vTent = 1.0 + t;
}
sP = qrot(iQ, sP) * iP.w; sN = qrot(iQ, sN);
if (tent.w > 0.0 && iA.z > 0.0) {
  vec3 r0 = qrot(iQ, position) * iP.w; vec3 rel = sP - r0;
  float t = tent.x; float sd = tent.z * 40.0; vec3 hang = vec3(rel.x * 0.45 + sin(t * 5.0 + sd) * t, mix(-0.6 * t, tent.w * uLen * iP.w * t * (0.75 - 0.3 * fract(sd)), step(0.01, iB.w)), rel.z * 0.45 + cos(t * 4.0 + sd) * t) + sN * normal.x * iP.w;
  if (iB.w < 0.01) hang.xz *= 1.8;
  sP = mix(sP, r0 + hang, iA.z);
}
sP += iP.xyz;
`;
const EXT = {
  vpars: CURVE, vpre: PRE, vnormal: 'vec3 objectNormal = sN;', vpos: 'vec3 transformed = sP;',
  fpars: 'varying float vGlow; varying float vTent; uniform float uTime; uniform vec3 uRed; uniform vec2 uGain;\n',
  fsurf: /* glsl */`
    if (vTent > 0.0) { float seg = fract(vMUv.y * 4.0); diffuseColor.rgb = vec3(0.05, 0.052, 0.056) * (0.4 + 0.8 * seg); }`,
  form: /* glsl */`
    if (vTent > 0.0) { float seg = fract(vMUv.y * 4.0); roughnessFactor = 0.38 + 0.3 * seg; metalnessFactor = 0.85; mAO = 0.4 + 0.6 * smoothstep(0.0, 0.3, seg); }`,
  femit: /* glsl */`
    totalEmissiveRadiance *= vGlow * (mKind > 2.5 ? 0.3 : 1.0);
    if (vTent > 0.0) {
      float y = vMUv.y * 4.0, fw = fwidth(y); float seg = fract(y);
      float dot_ = smoothstep(0.25, 0.1, abs(seg - 0.5)) * smoothstep(0.12, 0.04, abs(fract(vMUv.x * 2.0) - 0.5));
      dot_ = mix(dot_, 0.006, smoothstep(0.3, 1.0, fw));
      totalEmissiveRadiance = uRed * dot_ * uGain.y * vGlow * uMisc.x;
    }`,
};

function geometry(part, roots, n, seg, sides, eyes, len = TUNE.lengthM) {
  const E = 6, tv = n * (seg + 1) * (sides + 1) + eyes.length * (E + 1), nv = part.count + tv;
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), X = new Uint8Array(nv * 4), T = new Float32Array(nv * 4);
  const I = new Uint32Array(part.idx.length + n * seg * sides * 6 + eyes.length * E * 3);
  P.set(part.pos); N.set(part.nrm); U.set(part.uv); X.set(part.aux); I.set(part.idx);
  let v = part.count, f = part.idx.length;
  // eyes stand proud of the coarse shell so they read from afar
  for (const [x, y, z, r, dx, dy, dz] of eyes) {
    const d = new THREE.Vector3(dx, dy, dz), a = new THREE.Vector3(0, 1, 0).cross(d).normalize(), b = new THREE.Vector3().crossVectors(d, a), c = v, R = r * (eyes.length > 10 ? 1.15 : eyes.length > 6 ? 1.5 : 2.0);
    for (let k = -1; k < E; k++) {
      const an = k / E * Math.PI * 2, u = k < 0 ? 0 : Math.cos(an), w = k < 0 ? 0 : Math.sin(an), o = 0.15 + (k < 0 ? r * 0.5 : 0);
      P.set([x + dx * o + (a.x * u + b.x * w) * R, y + dy * o + (a.y * u + b.y * w) * R, z + dz * o + (a.z * u + b.z * w) * R], v * 3); N.set([dx, dy, dz], v * 3); U.set([u * 0.5 + 0.5, w * 0.5 + 0.5], v * 2); X.set([16, 0, 127, 0], v * 4);
      if (k >= 0) { I.set([c, c + 1 + k, c + 1 + (k + 1) % E], f); f += 3; }
      v++;
    }
  }
  for (let i = 0; i < n; i++) {
    const r = roots[Math.floor(i * roots.length / n)], sd = hash(i + 1), L = len * (0.65 + 0.5 * hash(i + 17)), th = TUNE.radiusM * (r[6] || 1) * (n < 6 ? 1.5 : n < 8 ? 1.25 : 1.05);
    for (let j = 0; j <= seg; j++) for (let k = 0; k <= sides; k++) {
      const t = j / seg; P.set([r[0], r[1], r[2]], v * 3); N.set([th, 0, 0], v * 3); U.set([k / sides, t * L / 1.2], v * 2); T.set([t, k / sides * Math.PI * 2, sd, L], v * 4); X.set([0, 0, 0, 0], v * 4);
      if (j < seg && k < sides) { I.set([v, v + 1, v + sides + 1, v + 1, v + sides + 2, v + sides + 1], f); f += 6; }
      v++;
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setAttribute('aux', new THREE.BufferAttribute(X, 4)); g.setAttribute('tent', new THREE.BufferAttribute(T, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}

export const LEVELS = [['far', 10, 10, 5, 14], ['far', 7, 6, 3, 8], ['far2', 4, 3, 3, 5]];

export function shoalAssets(R) {
  return shared('shoal:' + (R.q.detail ?? 2), async () => {
    const [M, maps] = await Promise.all([loadModel(R, 'sentinel'), loadMaps(R, 'sentinel_far', { needN: true })]);
    const eyes = [...M.meta.eyes].sort((a, b) => b[3] - a[3]);
    const geos = LEVELS.map(([p, n, s, k, e]) => geometry(M.parts[p], M.meta.roots, n, s, k, eyes.slice(0, e)));
    return { M, maps, geos, dispose() { geos.forEach(g => g.dispose()); } };
  });
}

/** A pool of up to `cap` instanced Sentinels at one level. */
export class Shoal {
  constructor(A, level, cap, o = {}) {
    const src = A.geos[level], g = this.geo = new THREE.InstancedBufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    g.setIndex(src.index);
    this.cap = cap; this.n = 0;
    this.buf = ['iP', 'iQ', 'iA', 'iB', 'iO'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    [this.P, this.Q, this.A, this.B, this.O] = this.buf.map(a => a.array);
    const gain = 2.4;
    this.U = { uTime: o.time || { value: 0 }, uLen: { value: o.len ?? 1 }, uRed: { value: new THREE.Color(...RED) }, uGain: { value: new THREE.Vector2(gain, 0.8) } };
    this.mat = machineMaterial({ name: 'shoal', key: 'shoal', maps: A.maps, channels: [RED.map(c => c * gain)], ext: EXT, uniforms: this.U, flicker: 0, rim: TUNE.rimGain * 0.8, glint: 0.6, tint: [0.75, 0.75, 0.78] });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.name = 'shoal' + level; this.mesh.userData.noGI = true; this.mesh.userData.fxSurface = 'shoal'; this.mesh.receiveShadow = false;
    this.mesh.customDepthMaterial = depthMaterial('shoal', this.U, EXT); this.mesh.castShadow = !!o.shadow;
    // motion vectors: each instance carries the step back to where it was
    this.mesh.userData.velocity = { pars: 'attribute vec3 iO;', prev: 'transformed += iO;' };
    g.instanceCount = 0; this.mesh.visible = false;
  }
  push(x, y, z, s, qx, qy, qz, qw, ph, open, dead, glow, bx = 0, by = 0, att = 0, sp = 1, ox = 0, oy = 0, oz = 0) {
    if (this.n >= this.cap) return false; const i = this.n++ * 4;
    this.P[i] = x; this.P[i + 1] = y; this.P[i + 2] = z; this.P[i + 3] = s;
    this.Q[i] = qx; this.Q[i + 1] = qy; this.Q[i + 2] = qz; this.Q[i + 3] = qw;
    this.A[i] = ph; this.A[i + 1] = open; this.A[i + 2] = dead; this.A[i + 3] = glow;
    this.B[i] = bx; this.B[i + 1] = by; this.B[i + 2] = att; this.B[i + 3] = sp; this.O[i] = ox; this.O[i + 1] = oy; this.O[i + 2] = oz; return true;
  }
  flush() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const a of this.buf) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
    this.n = 0;
  }
  dispose() {
    this.mesh.removeFromParent(); this.mat.dispose(); this.mesh.customDepthMaterial?.dispose();
    this.geo.dispose();
  }
}

/** Distant machines: a soft dark streak with trailing arms, and the glint of their eyes. */
export class Glints {
  constructor(cap, body = true) {
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.cap = cap; this.n = 0;
    this.buf = ['iP', 'iD'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    [this.P, this.D] = this.buf.map(a => a.array);
    this.U = { uExpo: ENV.uExpo, uFog: FOG, uRed: { value: new THREE.Color(...RED) }, uK: { value: 1 }, uBody: { value: new THREE.Color(0.01, 0.015, 0.02) }, uTime: { value: 0 } };
    const vs = /* glsl */`
      attribute vec4 iP; attribute vec4 iD; uniform float uFog, uTime; varying vec2 vQ; varying float vG; varying float vF; varying float vS;
      void main() {
        vec3 c = (viewMatrix * vec4(iP.xyz, 1.0)).xyz; vec3 d = mat3(viewMatrix) * iD.xyz;
        float dist = max(-c.z, 0.5); vF = exp(-uFog * dist); vG = iD.w; vQ = position.xy; vS = fract(iP.w * 7.13 + dot(floor(iD.xyz * 3.0), vec3(0.37)));
        float face = dot(d, normalize(-c));
        #ifdef BODY
          vec2 ax = d.xy; float l = length(ax); ax = l > 1e-3 ? ax / l : vec2(0.0, 1.0); vec2 sd = vec2(-ax.y, ax.x);
          float len = mix(1.6, 5.0, l) * iP.w, wid = 1.7 * iP.w;
          c.xy -= ax * (len - wid) * 0.8; c.xy += ax * position.y * len + sd * position.x * wid;
        #else
          float s = max(1.5 * iP.w, dist * 0.007); vG *= mix(0.2, 1.0, smoothstep(-0.5, 0.4, face)) * min(1.0, 1.5 * iP.w / s * 2.0);
          c += d * 1.5 * iP.w; c += normalize(-c) * 0.8 * iP.w; c.xy += position.xy * s;
        #endif
        gl_Position = projectionMatrix * vec4(c, 1.0);
      }`;
    const fs = /* glsl */`
      uniform vec3 uRed, uBody; uniform float uExpo, uK, uTime; varying vec2 vQ; varying float vG; varying float vF; varying float vS;
      void main() {
        #ifdef BODY
          float y = vQ.y; vec2 h = vec2(vQ.x * 1.3, (y - 0.62) * 3.2);
          float head = smoothstep(1.0, 0.6, length(h));
          float arms = smoothstep(0.3, 0.8, sin(vQ.x * 14.0 + sin(y * 5.0 + uTime * 3.0 + vS * 9.0) * 1.5)) * smoothstep(0.9, 0.3, abs(vQ.x)) * smoothstep(-1.0, 0.2, y) * step(y, 0.6);
          float a = max(head, arms * 0.8) * vF * uK;
          if (a < 0.02) discard;
          gl_FragColor = vec4(uBody, a);
        #else
          float r = dot(vQ, vQ); float a = exp(-r * 9.0) * 0.6 + exp(-r * 60.0) * 2.5;
          gl_FragColor = vec4(uRed * a * vG * vF * uExpo * uK * smoothstep(1.0, 0.6, r), 1.0);
        #endif
      }`;
    const mk = b => { const m = new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: vs, fragmentShader: fs, defines: b ? { BODY: 1 } : {}, transparent: true, depthWrite: false, blending: b ? THREE.NormalBlending : THREE.AdditiveBlending }); m.userData.atmosphere = false; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = b ? 4 : 5; o.userData.noAO = true; o.userData.noGI = true; return o; };
    this.mesh = new THREE.Group(); this.mesh.name = 'glints'; if (body) this.mesh.add(mk(true)); this.mesh.add(mk(false));
    g.instanceCount = 0; this.mesh.visible = false;
  }
  push(x, y, z, s, dx, dy, dz, glow) { if (this.n >= this.cap) return; const i = this.n++ * 4; this.P[i] = x; this.P[i + 1] = y; this.P[i + 2] = z; this.P[i + 3] = s; this.D[i] = dx; this.D[i + 1] = dy; this.D[i + 2] = dz; this.D[i + 3] = glow; }
  flush() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const a of this.buf) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.n = 0; }
  dispose() { this.mesh.removeFromParent(); for (const c of this.mesh.children) c.material.dispose(); this.geo.dispose(); }
}
