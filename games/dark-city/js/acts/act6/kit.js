// What the places of the opening share: a frame of their own, noise, vapour and a cheap city for the distance.
import * as THREE from '../../vendor/three.js';
import { rng } from '../../core/util.js';
import { lin } from '../act3/geo.js';
import { PLACES, world } from './reel.js';
import { T } from './tuning.js';

export const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const U = value => ({ value });
export const v3 = (a, k = 1) => new THREE.Vector3(a[0] * k, a[1] * k, a[2] * k);

// One place of the set. Everything added through it is in the place's own frame.
export function place(D, id) {
  const root = D.group(D.root, PLACES[id]); root.name = 'act6:' + id;
  const P = {
    id, D, root, r: rng('act6' + id), ticks: [],
    w: p => world(id, p),
    geo: () => D.geo(Math.floor(P.r() * 1e6)),
    out: (g, o = {}) => D.out(g, o.parent || root, o),
    part: (fn, o = {}) => D.part(fn, o.parent || root, o),
    group: (at, yaw) => D.group(root, at, yaw),
    mesh: (geo, mat, o = {}) => D.mesh(geo, mat, o.parent || root, o),
    light: (pos, o = {}) => D.light(pos, { parent: root, ...o }),
    shaft: (pos, o = {}) => D.shaft(pos, { parent: root, ...o }),
    decal(kind, pos, normal, size, o = {}) { if (!D.min) (P.decals ||= []).push({ kind, pos, normal, size, ...o }); },
    tick(fn) { P.ticks.push(fn); },
    done() { if (P.decals) try { D.R.decals?.(P.decals, { parent: root }); } catch (e) { console.warn('act6 decals', e.message); } return P; },
  };
  return P;
}

// A shader of our own. `OUT` ends a fragment shader.
const fin = o => ({ ...o, fragmentShader: o.fragmentShader.replace(/OUT;/g, OUT) });
export const shader = (D, o) => D.shader(fin(o));
export const custom = (D, name, o, f) => D.custom(name, fin(o), f);

// ---------------------------------------------------------------- noise
let noiseTex = null, noiseUsers = 0;
// Tileable cloud noise: r broad, g finer, b ridged, a cells.
export function noise(D) {
  if (!noiseTex) {
    const S = 256, data = new Uint8Array(S * S * 4), r = rng(61);
    const lattice = n => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return { n, a }; };
    const sample = ({ n, a }, x, y) => {
      const fx = x * n, fy = y * n, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const i0 = i % n, i1 = (i + 1) % n, j0 = (j % n) * n, j1 = ((j + 1) % n) * n;
      return (a[j0 + i0] * (1 - u) + a[j0 + i1] * u) * (1 - v) + (a[j1 + i0] * (1 - u) + a[j1 + i1] * u) * v;
    };
    const oct = [4, 8, 16, 32, 64].map(lattice), oct2 = [8, 16, 32, 64].map(lattice), oct3 = [4, 8, 16, 32].map(lattice);
    const ch = [0, 1, 2, 3].map(() => new Float32Array(S * S));
    const C = 8, pts = Array.from({ length: C * C }, () => [r(), r()]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, i = y * S + x;
      let a = 0, w = 0.5; for (const o of oct) { a += sample(o, u, v) * w; w *= 0.5; } ch[0][i] = a;
      a = 0; w = 0.5; for (const o of oct2) { a += sample(o, u, v) * w; w *= 0.55; } ch[1][i] = a;
      a = 0; w = 0.5; for (const o of oct3) { a += (1 - Math.abs(sample(o, u, v) * 2 - 1)) * w; w *= 0.5; } ch[2][i] = a;
      const cx = u * C, cy = v * C; let m = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const gi = Math.floor(cx) + di, gj = Math.floor(cy) + dj, p = pts[((gj + C) % C) * C + ((gi + C) % C)];
        const d = Math.hypot(gi + p[0] - cx, gj + p[1] - cy); if (d < m) m = d;
      }
      ch[3][i] = 1 - Math.min(1, m);
    }
    ch.forEach((c, k) => { let lo = 1e9, hi = -1e9; for (const v of c) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < c.length; i++) data[i * 4 + k] = Math.round((c[i] - lo) / (hi - lo) * 255); });
    noiseTex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;
  }
  if (!D.noiseHeld) { D.noiseHeld = true; noiseUsers++; D.end(() => { if (--noiseUsers === 0) { noiseTex.dispose(); noiseTex = null; } }); }
  return noiseTex;
}

// Quads that face the camera, one per entry. attrs: { name: [size, flat array] }.
export function sprites(n, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(attrs[k][1]), attrs[k][0]));
  g.instanceCount = n;
  return g;
}

// ---------------------------------------------------------------- vapour
// Soft puffs moved wholly by the clock. Add plumes and banks, then build().
export class Vapour {
  constructor(P, o = {}) { this.P = P; this.o = o; this.a = []; this.b = []; this.c = []; this.d = []; this.n = 0; }
  get k() { return [0.35, 0.6, 1, 1.2, 1.4][this.P.D.lv]; }
  // A column rising from `at` along `vel` (metres over its life), growing from r0 to r1.
  plume(at, vel, { n = 14, r0 = 0.2, r1 = 1.2, life = 4, color = [0.3, 0.3, 0.3], alpha = 0.3, spread = 0.3 } = {}) {
    const r = this.P.r; n = Math.max(4, Math.round(n * this.k));
    for (let i = 0; i < n; i++) {
      const j = () => (r() - 0.5) * 2 * spread;
      this.add(at, [vel[0] + j(), vel[1] * r.range(0.85, 1.15), vel[2] + j()], r0, r1 * r.range(0.8, 1.25), (i + r() * 0.5) / n, life, color, alpha * (this.k < 1 ? 1.3 : 1));
    }
    return this;
  }
  // A bank hanging about, drifting slowly.
  bank(at, size, r, { n = 8, color = [0.1, 0.1, 0.1], alpha = 0.3, drift = [T.cloudDriftMps, 0, 0], life = 14 } = {}) {
    const q = this.P.r; n = Math.max(2, Math.round(n * this.k));
    for (let i = 0; i < n; i++) {
      const p = [0, 1, 2].map(j => at[j] + (q() - 0.5) * size[j] - drift[j] * life / 2), s = r * q.range(0.7, 1.3);
      this.add(p, drift.map(v => v * life), s, s * 1.2, (i + q()) / n, life, color, alpha);
    }
    return this;
  }
  add(p, v, r0, r1, ph, life, c, a) { this.a.push(...p, r0); this.b.push(...v, r1); this.c.push(...c, a); this.d.push(ph, life, this.P.r() * 10, (this.P.r() - 0.5) * 0.5); this.n++; }
  build() {
    const P = this.P, D = P.D;
    if (!this.n || !T.on.vapour) return { uGain: U(0) };
    const u = { uClock: D.clock, tN: U(noise(D)), uGain: U(1), uNear: U(this.o.near ?? 0.6) };
    const m = shader(D, {
      transparent: true, depthWrite: false, uniforms: u,
      vertexShader: `uniform float uClock, uNear, uGain; attribute vec4 pa, pb, pc, pd; varying vec2 vQ; varying vec4 vC; varying vec2 vS; varying float vL;
        void main(){ float l = fract(pd.x + uClock / pd.y); float e = 1.0 - (1.0 - l) * (1.0 - l);
          vec3 p = pa.xyz + pb.xyz * mix(l, e, 0.5); p.x += sin(l * 5.0 + pd.z) * pb.w * 0.12;
          float r = mix(pa.w, pb.w, sqrt(l));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float an = pd.z + l * pd.w * 6.0; vec2 q = mat2(cos(an), sin(an), -sin(an), cos(an)) * position.xy;
          mv.xy += q * r; vQ = position.xy; vS = vec2(pd.z * 0.37, pd.z * 0.71); vL = l;
          float fade = smoothstep(0.0, 0.18, l) * (1.0 - smoothstep(0.55, 1.0, l)) * smoothstep(r * uNear * 0.3, r * uNear * 1.6, -mv.z);
          vC = vec4(pc.rgb, pc.a * fade * uGain);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D tN; varying vec2 vQ; varying vec4 vC; varying vec2 vS; varying float vL;
        void main(){ float d = length(vQ); if (d > 1.0) discard;
          vec4 n = texture2D(tN, vQ * 0.22 + vS + vL * 0.08);
          float body = (1.0 - d * d); float a = smoothstep(0.15, 0.85, body * (0.45 + n.r * 0.9 + n.g * 0.35) - 0.1);
          gl_FragColor = vec4(vC.rgb * (0.7 + 0.6 * n.g), a * vC.a); OUT; }`,
    });
    P.mesh(sprites(this.n, { pa: [4, this.a], pb: [4, this.b], pc: [4, this.c], pd: [4, this.d] }), m, { always: true, order: this.o.order ?? 5 });
    return u;
  }
}

// ---------------------------------------------------------------- glows
// Points of light that keep a least size on screen. list: [[x, y, z, r, [cr, cg, cb]], ...]
export function glows(P, list, o = {}) {
  const D = P.D, a = [], c = [];
  for (const [x, y, z, r, col] of list) { a.push(x, y, z, r); c.push(...col); }
  const u = { uGain: U(o.gain ?? 1), uFogK: U(o.fog ?? 0.01), uMin: U(o.min ?? 0.004) };
  const m = shader(D, {
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `uniform float uGain, uFogK, uMin; attribute vec4 pa; attribute vec3 pc; varying vec2 vQ; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(pa.xyz, 1.0); float d = max(-mv.z, 0.01); float r = max(pa.w, d * uMin);
        vC = pc * uGain * exp(-d * uFogK) * min(1.0, pa.w / r * 1.6); vQ = position.xy;
        mv.xyz += normalize(-mv.xyz) * min(r * 0.5, d * 0.5); mv.xy += position.xy * r; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ); float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a * 0.5 + exp(-r * 7.0) * 0.8), 1.0); OUT; }',
  });
  P.mesh(sprites(list.length, { pa: [4, a], pc: [3, c] }), m, { always: true, order: 6 });
  return u;
}
export const lit = (hex, k = 1) => lin(hex).map(v => v * k);

// ---------------------------------------------------------------- the far city
// Blocks with windows worked out per pixel, lit and fogged by hand. One draw for a whole skyline.
// Draw with g.m('far#rrggbb') and g.aux = [seed, share of windows lit, floor height, bay width]; aux.y < 0 means blank.
export function farCity(D, name, o) {
  const u = { uFogC: U(v3(o.fogCol)), uFogD: U(new THREE.Vector3(o.fog, o.fogH ?? 0, o.base ?? 0)), uKey: U(v3(o.key || [0.05, 0.05, 0.05])), uKeyD: U(v3(o.dir || [0.4, 0.6, 0.5]).normalize()),
    uAmb: U(v3(o.amb || [0.03, 0.03, 0.03])), uLow: U(v3(o.low || [0, 0, 0])), uWin: U(v3(o.win || [1, 0.6, 0.25])), uOff: U(v3(o.at || [0, 0, 0])), tN: U(noise(D)) };
  custom(D, name, {
    uniforms: u,
    vertexShader: `attribute vec4 aux; uniform vec3 uOff; varying vec3 vP; varying vec3 vN; varying vec3 vC; varying vec4 vA; varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vP = w.xyz - uOff; vN = normalize(mat3(modelMatrix) * normal); vC = color; vA = aux; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uFogC, uFogD, uKey, uKeyD, uAmb, uLow, uWin; uniform sampler2D tN; varying vec3 vP; varying vec3 vN; varying vec3 vC; varying vec4 vA; varying vec3 vW;
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){ vec3 n = normalize(vN); vec3 ray = vW - cameraPosition; float d = length(ray);
        vec2 f = vec2(abs(n.x) > abs(n.z) ? vP.z : vP.x, vP.y);
        float grime = texture2D(tN, f * vec2(0.05, 0.012) + vA.x).r;
        vec3 alb = vC * (0.7 + 0.6 * grime), em = vec3(0.0);
        if (vA.y >= 0.0 && abs(n.y) < 0.5) {
          vec2 cell = vec2(vA.w, vA.z), q = f / cell, id = floor(q), c = fract(q);
          float px = length(fwidth(q));
          float sty = fract(vA.x * 7.31);
          vec2 lo = vec2(0.22 + sty * 0.12, 0.28), hi = vec2(0.78 - sty * 0.12, 0.82);
          float aa = clamp(px, 0.01, 0.3);
          vec2 m2 = smoothstep(lo - aa, lo + aa, c) * (1.0 - smoothstep(hi - aa, hi + aa, c));
          float win = m2.x * m2.y;
          float grp = h2(floor(id / vec2(3.0, 1.0)) + vA.x * 17.0), one = h2(id + vA.x * 31.0);
          float on = step(mix(grp, one, 0.5), vA.y);
          float far = smoothstep(0.25, 0.7, px);
          float ledge = smoothstep(0.1, 0.0, c.y) * 0.5;
          alb *= mix(1.0 - win * 0.7 - ledge * 0.5, 0.8, far);
          vec3 wc = mix(uWin, uWin * vec3(0.8, 1.1, 1.6), step(0.8, fract(one * 13.0))) * (0.35 + 0.9 * fract(one * 7.7)) * (0.6 + 0.6 * c.y);
          em = mix(wc * win * on, uWin * vA.y * 0.22, far);
        }
        float low = exp(-max(vP.y - uFogD.z, 0.0) / 18.0);
        vec3 col = alb * (uAmb * (0.75 + 0.35 * n.y) + uKey * max(dot(n, uKeyD), 0.0) + uLow * low) + em;
        float hgt = max((vP.y + cameraPosition.y - (vW.y - vP.y)) * 0.5 - uFogD.z, 0.0);
        float k = 1.0 - exp(-uFogD.x * exp(-uFogD.y * hgt) * d);
        gl_FragColor = vec4(mix(col, uFogC, min(k, ${(o.max ?? 1).toFixed(2)})), 1.0); OUT; }`,
  });
  return u;
}

// A block of the far city with a crown of one kind or another.
export function tower(g, name, x, z, w, d, h, o = {}) {
  const r = g.r, y0 = o.y ?? 0, seed = r() * 10, share = o.lit ?? r.range(0.05, 0.25), fl = r.range(3.2, 4), bay = r.range(2.2, 3.4);
  const c = o.color || r.pick(['#3a3a36', '#4a4038', '#34383a', '#504838', '#3c3430']);
  const body = () => { g.m(name + c); g.aux = [seed, share, fl, bay]; }, blank = (k = 0.8) => { g.m(`${name}${c}*${k}`); g.aux = [seed, -1, fl, bay]; };
  const box = (a, b, y, hh) => g.box(x - a / 2, y, z - b / 2, x + a / 2, y + hh, z + b / 2, { bev: 0, skip: 'd' });
  const kind = o.kind || r.pick(['flat', 'flat', 'step', 'step', 'spire', 'mansard', 'tank']);
  body(); box(w, d, y0, h);
  let top = y0 + h;
  blank(1.2); box(w + 0.8, d + 0.8, top - 0.8, 0.8);
  if (kind === 'step' || kind === 'spire') {
    let a = w, b = d;
    for (let i = 0; i < (kind === 'spire' ? 3 : 2); i++) { a *= 0.72; b *= 0.72; const hh = h * r.range(0.08, 0.16); body(); box(a, b, top, hh); top += hh; blank(1.2); box(a + 0.6, b + 0.6, top - 0.6, 0.6); }
    if (kind === 'spire') { blank(); g.cyl(x, top, z, Math.min(a, b) * 0.4, h * 0.25, { r2: 0, seg: 8, caps: '' }); }
  } else if (kind === 'mansard') {
    blank(0.7); g.at(x, top, z, { s: [w / 1.414, 1, d / 1.414] }, () => g.lathe([[1, 0], [0.7, 5], [0, 5]], 0, 0, 0, { seg: 4, a0: Math.PI / 4, a1: Math.PI * 2.25, crease: 0.1 }));
  } else if (kind === 'tank') {
    blank(0.8); const tx = x + w * 0.2, tz = z - d * 0.15; g.cb(tx, top, tz, 2.4, 2.5, 2.4, { bev: 0 }); g.cyl(tx, top + 2.5, tz, 2, 3.5, { seg: 8, caps: '' }); g.cyl(tx, top + 6, tz, 2.2, 1.8, { r2: 0, seg: 8, caps: '' });
  } else { blank(); g.cb(x - w * 0.2, top, z, w * 0.25, 3, d * 0.3, { bev: 0 }); g.cb(x + w * 0.3, top, z + d * 0.2, 1.5, 4, 1.5, { bev: 0 }); }
  g.aux = null;
  return top;
}

// A dome of haze behind everything, so that no horizon shows a seam.
export function backdrop(P, low, high, o = {}) {
  const m = shader(P.D, {
    side: THREE.BackSide, depthWrite: false, uniforms: { uA: U(v3(low)), uB: U(v3(high)), uG: U(v3(o.glow || [0, 0, 0])), tN: U(noise(P.D)), uClock: P.D.clock },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uA, uB, uG; uniform sampler2D tN; uniform float uClock; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
        vec2 q = d.xz / (h + 0.15); float n = texture2D(tN, q * 0.12 + uClock * 0.004).r * 0.7 + texture2D(tN, q * 0.3 - uClock * 0.003).g * 0.4;
        vec3 c = mix(uA, uB, smoothstep(0.0, 0.7, h)) * mix(1.0, 0.6 + 0.8 * n, smoothstep(0.02, 0.3, h));
        c += uG * exp(-h * 6.0) * smoothstep(-0.3, 0.0, d.y);
        gl_FragColor = vec4(c, 1.0); OUT; }`,
  });
  return P.mesh(new THREE.SphereGeometry(10, 16, 8), m, { always: true, order: 900 });
}
