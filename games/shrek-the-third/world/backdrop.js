// Distant scenery around a set: layered ridges, treelines, peaks, a far city or islands at sea.
// Everything is merged into one vertex-coloured mesh lit by the current look.
import * as THREE from '../vendor/three.module.min.js';
import { COMMON, FOG } from '../gfx/glsl.js';
import { G } from '../gfx/shade.js';
import { rgb } from '../gfx/looks.js';
import { rng, fbm2, noise2, clamp, smooth, lerp } from '../core/math.js';
import { BACKDROP as T } from './tuning.js';
import { seedOf } from './layout.js';

export const BACKDROP_KINDS = ['hills', 'forest', 'mountains', 'city', 'sea', 'autumn', 'swamp', 'village', 'cliffs', 'dunes', 'snow'];
const ALIAS = { hill: 'hills', meadow: 'hills', countryside: 'hills', fields: 'hills', woods: 'forest', trees: 'forest', mountain: 'mountains', peaks: 'mountains', town: 'city', farfaraway: 'city', skyline: 'city', ocean: 'sea', islands: 'sea', coast: 'cliffs', cliff: 'cliffs', desert: 'dunes', marsh: 'swamp' };

const PAL = {
  hills: { ground: '#62743a', ground2: '#8a8648', rock: '#8a7a68', trees: ['#46602e', '#546c34', '#5e6e30', '#3e5832'], far: '#6a7a8a' },
  forest: { ground: '#44562e', ground2: '#5c6634', rock: '#7a7068', trees: ['#36502c', '#405a30', '#32462e', '#4e6430'], far: '#5a6a80' },
  autumn: { ground: '#7a6a38', ground2: '#94783e', rock: '#8a7060', trees: ['#a85a2c', '#bc7a34', '#b89640', '#8e4430', '#6a7034'], far: '#7a6a80' },
  mountains: { ground: '#54663a', ground2: '#6c7644', rock: '#7a7480', trees: ['#344c32', '#3c5434', '#304234'], far: '#7a84a0', snow: '#f4f6fa' },
  snow: { ground: '#dfe6f0', ground2: '#c8d4e4', rock: '#6a6a78', trees: ['#2e4a3a', '#3a5444'], far: '#8a94b0', snow: '#ffffff' },
  city: { ground: '#62743c', ground2: '#8a8450', rock: '#9a8a78', trees: ['#46602e', '#546c34'], far: '#7a7a90' },
  village: { ground: '#6c7e3e', ground2: '#aa9a54', rock: '#8a7a68', trees: ['#46602e', '#5e7a36', '#506c30'], far: '#6a7a8a' },
  sea: { ground: '#5e7444', ground2: '#c8b088', rock: '#8a8078', trees: ['#42623a', '#506e3e'], far: '#7a8498' },
  cliffs: { ground: '#5e7440', ground2: '#7c844c', rock: '#a89880', trees: ['#42623a', '#506e3e'], far: '#7a8498' },
  swamp: { ground: '#4a4a2a', ground2: '#5a5a30', rock: '#5a5448', trees: ['#3e4a28', '#4a5a2c', '#5a5a30', '#36442a'], far: '#6a6a60' },
  dunes: { ground: '#d0a870', ground2: '#c09060', rock: '#a87050', trees: ['#5e7440'], far: '#b09888' },
};

class Geo {
  constructor() { this.P = []; this.N = []; this.C = []; this.A = []; this.I = []; this.haze = 0; this.glow = 0; this.leaf = 0; }
  v(x, y, z, nx, ny, nz, c, k = 1) { const l = Math.hypot(nx, ny, nz) || 1; this.P.push(x, y, z); this.N.push(nx / l, ny / l, nz / l); this.C.push(c[0] * k, c[1] * k, c[2] * k); this.A.push(this.haze, this.glow, this.leaf); return this.P.length / 3 - 1; }
  tri(a, b, c) { this.I.push(a, b, c); }
  // flat-shaded face
  face(pts, c, k = 1) {
    const [a, b, d] = pts, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], i0 = this.P.length / 3;
    for (const p of pts) this.v(p[0], p[1], p[2], n[0], n[1], n[2], c, k);
    for (let i = 1; i < pts.length - 1; i++) this.tri(i0, i0 + i, i0 + i + 1);
  }
  // smooth surface over a grid fn(u, v) -> [x, y, z, colour]
  surf(nu, nv, fn, wrap) {
    const pts = [], i0 = this.P.length / 3, W = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(fn(i / nu, j / nv));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const at = (a, b) => pts[clamp(b, 0, nv) * W + (wrap ? (a + nu) % nu : clamp(a, 0, nu))];
      const p = pts[j * W + i], l = at(i - 1, j), r = at(i + 1, j), d = at(i, j - 1), u = at(i, j + 1);
      const ax = r[0] - l[0], ay = r[1] - l[1], az = r[2] - l[2], bx = u[0] - d[0], by = u[1] - d[1], bz = u[2] - d[2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      this.v(p[0], p[1], p[2], nx, ny, nz, p[3]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = i0 + j * W + i; this.I.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  }
  cone(x, y, z, r, h, c, n = 6, rot = 0) {
    const i0 = this.P.length / 3;
    for (let i = 0; i < n; i++) { const a = rot + i / n * 6.283, cx = Math.cos(a), cz = Math.sin(a); this.v(x + cx * r, y, z + cz * r, cx, r / h, cz, c, 0.7); this.v(x, y + h, z, cx, r / h + 0.3, cz, c, 1.15); }
    for (let i = 0; i < n; i++) { const a = i0 + i * 2, b = i0 + ((i + 1) % n) * 2; this.tri(a, a + 1, b); }
  }
  blob(x, y, z, rx, ry, c, n = 6, r) {
    const i0 = this.P.length / 3, rot = r ? r() * 3 : 0;
    this.v(x, y + ry, z, 0, 1, 0, c, 1.2);
    for (const [el, k] of [[0.35, 1], [-0.45, 0.65]]) for (let i = 0; i < n; i++) { const a = rot + i / n * 6.283 + el, j = r ? 0.85 + r() * 0.3 : 1, cx = Math.cos(a) * Math.cos(el), cz = Math.sin(a) * Math.cos(el), cy = Math.sin(el); this.v(x + cx * rx * j, y + cy * ry, z + cz * rx * j, cx, cy + 0.2, cz, c, k); }
    for (let i = 0; i < n; i++) { const a = i0 + 1 + i, b = i0 + 1 + (i + 1) % n; this.tri(i0, b, a); this.I.push(a, b, b + n, a, b + n, a + n); }
  }
  cyl(x, y, z, r, h, c, n = 8, r2 = r) {
    const i0 = this.P.length / 3;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283, cx = Math.cos(a), cz = Math.sin(a); this.v(x + cx * r, y, z + cz * r, cx, 0, cz, c, 0.75); this.v(x + cx * r2, y + h, z + cz * r2, cx, 0, cz, c, 1); }
    for (let i = 0; i < n; i++) { const a = i0 + i * 2, b = i0 + ((i + 1) % n) * 2; this.I.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  box(x, y, z, w, h, d, rot, c, top = true) {
    const cs = Math.cos(rot), sn = Math.sin(rot), P = (a, b, e) => [x + a * cs + e * sn, y + b, z - a * sn + e * cs];
    const q = [P(-w / 2, 0, d / 2), P(w / 2, 0, d / 2), P(w / 2, 0, -d / 2), P(-w / 2, 0, -d / 2)], t = q.map(p => [p[0], y + h, p[2]]);
    for (let i = 0; i < 4; i++) this.face([q[i], q[(i + 1) % 4], t[(i + 1) % 4], t[i]], c, 0.95);
    if (top) this.face(t, c);
    return P;
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('color', f(this.C, 3)); g.setAttribute('bA', f(this.A, 3));
    g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}

const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function material(o) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false,
    uniforms: { uFogC: G.uFogC, uFogS: G.uFogS, uSunD: G.uSunD, uFogP: G.uFogP, uFogStart: G.uFogStart, uMist: G.uMist, uSunC: G.uSunC, uAmb: G.uAmb, uAmbG: G.uAmbG, uEnvK: G.uEnvK, uAutumn: G.uAutumn, tNoise: G.tNoise,
      uB: { value: new THREE.Vector4(o.haze ?? 1, o.y0, o.R, o.autumn ? 1 : 0) }, uLeaf: G.uLeaf, uSky: { value: new THREE.Color() }, uHor: { value: new THREE.Color() } },
    vertexShader: `attribute vec3 color; attribute vec3 bA; varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vA;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = color; vA = bA; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = min(gl_Position.z, gl_Position.w * .99995); }`,
    fragmentShader: `precision highp float; ${COMMON} ${FOG}
      uniform vec3 uSunC, uAmb, uAmbG, uSky, uHor, uLeaf, uMist; uniform vec4 uEnvK, uB; uniform float uAutumn; uniform sampler2D tNoise;
      varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vA;
      void main(){
        vec3 N = normalize(vN); vec3 rd = normalize(vW - cameraPosition);
        vec2 q = vW.xz + vW.y * .7;
        float s = uB.z / 450.;
        vec3 n1 = texture2D(tNoise, q * .004 / s).rgb, n2 = texture2D(tNoise, q * .03 / s).rgb;
        vec3 n3 = texture2D(tNoise, (q + vW.yx * .3) * .11 / s).rgb;
        float crown = step(.5, vA.z);
        vec3 c = vC * (.72 + .56 * n1.r) * (.8 + .4 * n2.g) * mix(1., .7 + .6 * n3.r, crown);
        float au = max(uAutumn, uB.w) * step(.8, vA.z);
        if (au > 0.) c = mix(c, vec3(luma(c)) * mix(vec3(2.2, .95, .4), vec3(2., 1.4, .45), n2.r), au * .85);
        else c *= mix(vec3(1.), uLeaf, vA.z);
        N = normalize(N + (vec3(n2.r, n1.g, n2.g) - .5) * .6 + (n3 - .5) * .8 * crown);
        float nl = sat(dot(N, uSunD) * .9 + .1);
        vec3 amb = mix(uAmbG, uAmb, N.y * .5 + .5) * 1.8;
        vec3 lit = c * (uSunC * nl + amb) * .3183;
        // windows and lamps wake at dusk
        lit += vec3(1., .62, .25) * vA.y * uEnvK.w * 2.5;
        // aerial perspective: each layer carries its own haze, thicker toward the foot
        float hgt = (vW.y - uB.y) / uB.z;
        float hz = vA.x;
        hz = sat((hz + (1. - smoothstep(-.02, .1, hgt)) * .18 * step(.01, vA.x)) * uB.x);
        float real = fogAmt(vW);
        vec3 air = mix(fogCol(rd), uHor, .35);
        air = mix(air, uSky, sat(hgt * 1.5) * .35);
        hz *= uMist.z;
        float f = vA.x <= .01 ? min(real, .5 * uMist.z) : max(hz, min(real, .15 * uMist.z + hz * .9));
        gl_FragColor = vec4(mix(lit, air, clamp(f, 0., .96)), 1.);
      }`,
  });
}

const WALLS = ['#e8dcc0', '#e0c8a0', '#d8c0b0', '#f0e8d8', '#c8b8a0', '#e8c890'].map(rgb), ROOFS = ['#b0502e', '#c86a3a', '#3e5a8a', '#8a3a2a', '#5a6a7a', '#a86a3a'].map(rgb);

// o: { kind, radius, seed, y, center, height, color, arc:[from, to] or { yaw, arc }, haze, castle, ground }
export function createBackdrop(R, P) {
  const live = new Set();
  function backdrop(o = {}) {
    if (typeof o === 'string') o = { kind: o };
    o = o || {};
    const lvl = R.q.detail ?? 3, kind = BACKDROP_KINDS.includes(o.kind) ? o.kind : ALIAS[o.kind || o.type] || (BACKDROP_KINDS.includes(o.type) ? o.type : 'hills');
    const rad = Math.max(40, o.radius || o.r || o.dist || T.radiusM), seed = seedOf(o.seed, 3), r = rng(seed * 31 + 7);
    const c0 = o.center || o.centre || o.pos || [0, 0, 0], cx = c0[0], cz = c0.length === 2 ? c0[1] : c0[2];
    const water = typeof R.def?.water === 'number' ? R.def.water : null;
    const y0 = o.y ?? (kind === 'sea' || kind === 'cliffs' ? water ?? 0 : c0.length > 2 && o.pos ? c0[1] : typeof R.def?.floor === 'number' ? R.def.floor : 0);
    const S = rad / 450, hk = (typeof o.height === 'number' ? o.height / (60 * S) : 1) * (o.scale || 1);
    const pal = { ...PAL[kind] }; for (const k in pal) pal[k] = Array.isArray(pal[k]) ? pal[k].map(rgb) : rgb(pal[k]);
    const tint = o.color ?? o.tint; if (tint != null) { const t = rgb(tint); pal.ground = t; pal.ground2 = mixc(t, pal.ground2, 0.4); pal.trees = pal.trees.map((c, i) => mixc(t, c, 0.3).map(v => v * (0.7 + i * 0.1))); }
    let a0 = 0, a1 = Math.PI * 2;
    if (Array.isArray(o.arc)) [a0, a1] = o.arc; else if (typeof o.arc === 'number') { a0 = (o.yaw || 0) - o.arc / 2; a1 = (o.yaw || 0) + o.arc / 2; }
    const full = a1 - a0 >= Math.PI * 2 - 1e-3, span = a1 - a0;
    const seg = Math.max(16, Math.round(T.segments[lvl] * span / 6.283));
    const g = new Geo(), group = new THREE.Group(); group.name = 'backdrop:' + kind; group.position.set(cx, y0, cz);
    const at = (a, d) => [Math.sin(a) * d, Math.cos(a) * d];
    // seamless noise around the ring
    const ring = (a, f, s, oct = 4) => fbm2(Math.cos(a) * f + 10, Math.sin(a) * f + 10, oct, seed + s) * 1.6;
    const taper = u => (full ? 1 : smooth(Math.min(u, 1 - u) / 0.12));
    const ang = () => a0 + r() * span;

    // A band of land: inner foot at d0, crest near d0 + depth/2.
    function band({ d0, depth, H, f, s, haze, prof = 'hill', col, rows = 6, mask }) {
      const crest = a => { const n = ring(a, f, s); let h;
        if (prof === 'peak') { const rg = 1 - Math.min(1, Math.abs(ring(a, f * 1.6, s + 5, 3)) * 1.6); h = 0.3 + Math.max(0, n + 0.4) * 0.7 + rg ** 3 * 0.75; }
        else if (prof === 'cliff') h = 0.6 + n * 0.5;
        else h = Math.max(0.12, 0.55 + n * 0.9);
        return h * H * hk * (mask ? mask(a) : 1); };
      const shape = v => (prof === 'peak' ? Math.max(0, 1 - Math.abs(v - 0.55) / 0.55) ** 1.5 : prof === 'cliff' ? smooth(v / 0.12) * (1 - smooth((v - 0.7) / 0.3)) : Math.sin(Math.min(1, v) * Math.PI) ** 1.2);
      const hAt = (a, v) => { const u = (a - a0) / span, base = crest(a) * shape(v) * taper(u); const [x, z] = at(a, d0 + v * depth); return base + (prof === 'peak' ? Math.abs(noise2(x * 0.02 / S, z * 0.02 / S, seed + s)) * H * 0.25 * shape(v) : noise2(x * 0.01 / S, z * 0.01 / S, seed + s) * H * 0.06 * shape(v)) - 4 * S * (1 - shape(v)); };
      g.haze = haze; g.leaf = kind === 'autumn' || kind === 'snow' || kind === 'dunes' ? 0 : 0.4;
      const nr = prof === 'peak' ? rows + 6 : rows, ns = prof === 'peak' ? Math.round(seg * 1.5) : seg;
      g.surf(ns, nr, (u, v) => {
        const a = a0 + u * span, vv = prof === 'cliff' ? [0, 0.04, 0.1, 0.14, 0.4, 0.7, 1][Math.min(6, Math.round(v * 6))] : v * (prof === 'peak' ? 0.75 : 0.8);
        const [x, z] = at(a, d0 + vv * depth), y = hAt(a, vv);
        return [x, y, z, col(y / (H * hk), vv, x, z)];
      }, full);
      return { hAt: (a, v) => hAt(a, v), pos: (a, v) => { const [x, z] = at(a, d0 + v * depth); return [x, hAt(a, v), z]; }, haze };
    }
    const land = (far = 0) => (h, v, x, z) => { const n = fbm2(x * 0.012 / S, z * 0.012 / S, 2, seed + 40) + 0.5; let c = mixc(pal.ground, pal.ground2, smooth((n - 0.45) * 3)); c = c.map(q => q * (0.8 + 0.3 * clamp(h))); return mixc(c, pal.far, far); };
    const alpine = (far = 0) => (h, v, x, z) => { const n = noise2(x * 0.03 / S, z * 0.03 / S, seed + 9) * 0.2; let c = mixc(pal.ground, pal.rock, smooth((h + n - 0.3) * 5)); if (pal.snow) c = mixc(c, pal.snow, smooth((h + n - (kind === 'snow' ? 0.6 : 0.95)) * 6)); return mixc(c, pal.far, far); };

    const tree = (p, h, pine, haze) => {
      g.haze = haze; g.leaf = kind === 'autumn' || pine ? 0.6 : 1; const c = r.pick(pal.trees).map(v => v * r.range(0.85, 1.15));
      if (pine) { g.cone(p[0], p[1] - h * 0.1, p[2], h * 0.28, h * 0.75, c, 5, r() * 3); if (lvl >= 2) g.cone(p[0], p[1] + h * 0.35, p[2], h * 0.2, h * 0.65, c, 5, r() * 3); }
      else if (kind === 'swamp') { g.cyl(p[0], p[1] - 1, p[2], h * 0.12, h * 0.6, rgb('#4a3a2a'), 5, h * 0.05); g.blob(p[0], p[1] + h * 0.62, p[2], h * 0.5, h * 0.32, c, 7, r); g.blob(p[0] + h * 0.3, p[1] + h * 0.5, p[2], h * 0.32, h * 0.25, c, 6, r); }
      else { g.blob(p[0], p[1] + h * 0.45, p[2], h * 0.48, h * 0.5, c, lvl >= 2 ? 7 : 5, r); if (lvl >= 2) g.blob(p[0] + h * 0.3, p[1] + h * 0.35, p[2] + h * 0.1, h * 0.34, h * 0.34, c, 5, r); }
      g.leaf = 0;
    };
    const woods = (B, n, v0, v1, h, pine = 0.3, clump = 0.5) => {
      for (let i = 0, made = 0; i < n * 3 && made < n; i++) {
        const a = ang(), v = r.range(v0, v1), p = B.pos(a, v);
        if (clump > 0 && fbm2(p[0] * 0.01 / S, p[2] * 0.01 / S, 2, seed + 77) + 0.5 < clump) continue;
        if (p[1] < -2 * S) continue;
        tree(p, h * S * r.range(0.7, 1.4), r() < pine, B.haze); made++;
      }
    };
    const house = (p, a, s, haze, tall = 1) => {
      g.haze = haze; const w = 7 * s * r.range(0.8, 1.3), d = 6 * s, h = r.range(5, 9) * s * tall, rot = a + r.range(-0.3, 0.3), wall = r.pick(WALLS), roof = r.pick(ROOFS);
      const Q = g.box(p[0], p[1] - 3 * s, p[2], w, h + 3 * s, d, rot, wall, false), top = h + 3 * s, rh = 4 * s;
      g.face([Q(-w / 2, top, d / 2), Q(w / 2, top, d / 2), Q(w / 2, top + rh, 0), Q(-w / 2, top + rh, 0)], roof);
      g.face([Q(w / 2, top, -d / 2), Q(-w / 2, top, -d / 2), Q(-w / 2, top + rh, 0), Q(w / 2, top + rh, 0)], roof);
      g.face([Q(w / 2, top, d / 2), Q(w / 2, top, -d / 2), Q(w / 2, top + rh, 0)], wall); g.face([Q(-w / 2, top, -d / 2), Q(-w / 2, top, d / 2), Q(-w / 2, top + rh, 0)], wall);
      if (lvl >= 1) for (let i = 0; i < 2; i++) { if (r() < 0.4) continue; const x = (i - 0.5) * w * 0.45, y = top - 3 * s; g.glow = r.range(0.5, 1); g.face([Q(x + 0.6 * s, y, -d / 2 - 0.1), Q(x - 0.6 * s, y, -d / 2 - 0.1), Q(x - 0.6 * s, y + 1.6 * s, -d / 2 - 0.1), Q(x + 0.6 * s, y + 1.6 * s, -d / 2 - 0.1)], rgb('#3a3040')); g.glow = 0; }
    };
    const spire = (p, s, h, haze, roof = '#3e5a8a') => {
      g.haze = haze; const st = rgb('#e6dccb'); g.cyl(p[0], p[1] - 5, p[2], 4 * s, h + 5, st, 8); g.cyl(p[0], p[1] + h, p[2], 4.8 * s, 2 * s, st, 8); g.cone(p[0], p[1] + h + 2 * s, p[2], 5 * s, 14 * s, rgb(roof), 8);
      g.glow = 0.8; g.cyl(p[0], p[1] + h * 0.7, p[2], 4.1 * s, 2.5 * s, rgb('#4a4050'), 8); g.glow = 0;
    };
    const apron = (inner, outer) => {
      if (o.ground === false) return; g.haze = 0;
      g.surf(Math.max(12, seg >> 1), 3, (u, v) => { const a = a0 + u * span, [x, z] = at(a, lerp(inner, outer, v)); return [x, -0.6 - (1 - v) * 0.5, z, mixc(pal.ground, pal.ground2, 0.2 * v)]; }, full);
    };
    const nT = Math.round(T.trees[lvl] * span / 6.283 * (o.density ?? 1)), nH = Math.round(T.houses[lvl] * span / 6.283 * (o.density ?? 1));
    const inner = o.inner ?? rad * 0.55;
    let castleAt = null;

    if (kind === 'hills' || kind === 'village' || kind === 'autumn' || kind === 'dunes') {
      apron(inner, rad * 1.05);
      const A = band({ d0: rad * 0.8, depth: rad * 0.7, H: 45 * S, f: 3, s: 1, haze: 0.08, col: land() });
      const B = band({ d0: rad * 1.35, depth: rad * 0.9, H: 100 * S, f: 2.2, s: 2, haze: 0.28, col: land(0.15) });
      band({ d0: rad * 2.1, depth: rad, H: 210 * S, f: 1.8, s: 3, haze: 0.5, prof: 'peak', col: kind === 'dunes' ? land(0.4) : alpine(0.35) });
      if (kind !== 'dunes') { woods(A, Math.round(nT * (kind === 'autumn' ? 1 : 0.6)), 0.05, 0.52, 16, 0.25, 0.48); woods(B, Math.round(nT * 0.5), 0.1, 0.52, 26, 0.6, 0.42); }
      if (kind === 'village') for (let k = 0; k < 6; k++) { const ca = a0 + (k + r()) / 6 * span; for (let i = 0; i < nH / 6; i++) { const a = ca + r.range(-0.14, 0.14); house(A.pos(a, r.range(0.05, 0.35)), a, 1.8 * S, A.haze); } spire(A.pos(ca, 0.3), 1.1 * S, 30 * S, A.haze, '#a84a2a'); }
      castleAt = [ang(), rad * 1.6, 40 * S];
    } else if (kind === 'forest') {
      apron(inner, rad * 1.05);
      const A = band({ d0: rad * 0.75, depth: rad * 0.6, H: 25 * S, f: 3, s: 1, haze: 0.06, col: () => pal.trees[2] });
      const B = band({ d0: rad * 1.2, depth: rad * 0.8, H: 85 * S, f: 2.4, s: 2, haze: 0.26, col: () => pal.trees[0] });
      band({ d0: rad * 2, depth: rad, H: 200 * S, f: 1.8, s: 3, haze: 0.5, prof: 'peak', col: alpine(0.35) });
      woods(A, Math.round(nT * 1.1), 0, 0.52, 24, 0.55, 0); woods(B, Math.round(nT * 0.7), 0.15, 0.55, 36, 0.8, 0);
    } else if (kind === 'mountains' || kind === 'snow') {
      apron(inner, rad * 1.05);
      const A = band({ d0: rad * 0.8, depth: rad * 0.6, H: 45 * S, f: 3, s: 1, haze: 0.08, col: land() });
      const B = band({ d0: rad * 1.3, depth: rad * 1.1, H: 200 * S, f: 2.2, s: 2, haze: 0.25, prof: 'peak', col: alpine(0.05) });
      band({ d0: rad * 2.2, depth: rad * 1.2, H: 320 * S, f: 1.6, s: 3, haze: 0.45, prof: 'peak', col: alpine(0.25) });
      woods(A, Math.round(nT * 0.7), 0.05, 0.52, 17, 0.85, 0.4); woods(B, Math.round(nT * 0.4), 0.05, 0.22, 28, 1, 0.4);
    } else if (kind === 'city') {
      apron(inner, rad * 1.05);
      const A = band({ d0: rad * 0.8, depth: rad * 0.8, H: 50 * S, f: 2, s: 1, haze: 0.1, col: land() });
      band({ d0: rad * 1.5, depth: rad * 0.9, H: 110 * S, f: 2.2, s: 2, haze: 0.32, col: land(0.2) });
      band({ d0: rad * 2.2, depth: rad, H: 220 * S, f: 1.7, s: 3, haze: 0.52, prof: 'peak', col: alpine(0.35) });
      for (let i = 0; i < nH * 1.3; i++) { const a = ang(), v = r.range(0.02, 0.5); house(A.pos(a, v), a, 2.4 * S, A.haze + v * 0.2, r() < 0.15 ? 1.8 : 1); }
      for (let i = 0; i < Math.max(5, nH / 12); i++) { const a = ang(); spire(A.pos(a, r.range(0.2, 0.5)), 1.7 * S, r.range(35, 65) * S, A.haze + 0.05, r.pick(['#3e5a8a', '#b0502e', '#4a7a6a'])); }
      woods(A, Math.round(nT * 0.25), 0, 0.5, 18, 0.3, 0.5);
      castleAt = [o.castleYaw ?? ang(), rad * 1.7, 30 * S];
    } else if (kind === 'swamp') {
      apron(inner, rad * 1.05);
      const A = band({ d0: rad * 0.7, depth: rad * 0.6, H: 10 * S, f: 3, s: 1, haze: 0.1, col: land() });
      const B = band({ d0: rad * 1.2, depth: rad * 0.8, H: 35 * S, f: 2.4, s: 2, haze: 0.32, col: land(0.3) });
      woods(A, Math.round(nT * 0.7), 0, 0.5, 28, 0, 0.3); woods(B, Math.round(nT * 0.5), 0.1, 0.5, 42, 0, 0.25);
    } else if (kind === 'sea' || kind === 'cliffs') {
      const shore = (h, v) => (v < 0.1 ? pal.ground2 : h < 0.3 ? pal.rock : pal.ground);
      if (kind === 'cliffs') {
        const m = a => smooth((ring(a, 1.2, 20, 2) + 0.3) * 4);
        const A = band({ d0: rad, depth: rad * 0.6, H: 80 * S, f: 3, s: 1, haze: 0.18, prof: 'cliff', mask: full ? m : null, col: (h, v) => (v < 0.13 ? pal.rock.map(c => c * (0.7 + 0.4 * clamp(h))) : pal.ground) });
        woods(A, Math.round(nT * 0.3), 0.2, 0.6, 16, 0.5, 0.45);
      }
      // scattered islands
      const n = kind === 'sea' ? 8 : 3;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i + r.range(0.2, 0.8)) / n * span, d = rad * r.range(1.0, 2.0), w = rad * r.range(0.2, 0.5), H = w * r.range(0.3, 0.55) * hk, [ix, iz] = at(a, d);
        g.haze = 0.15 + (d / rad - 1) * 0.3;
        const isl = (u, v) => { const t = u * 6.283, e = 1 + noise2(Math.cos(t) * 1.5 + i * 9, Math.sin(t) * 1.5, seed) * 0.35, rr = (1 - v) * w * e; const x = ix + Math.cos(t) * rr * 1.4, z = iz + Math.sin(t) * rr; const y = (Math.sin(v * 1.5708) ** 1.5) * H * (0.8 + 0.6 * fbm2(x * 0.01 / S, z * 0.01 / S, 3, seed + i)) - 4 * S * (1 - v); return [x, y, z]; };
        g.surf(lvl >= 2 ? 32 : 14, 8, (u, v) => { const p = isl(u, v); return [...p, mixc(shore(p[1] / H, v), pal.far, 0.1)]; }, true);
        const hz = g.haze; if (lvl >= 1) for (let k = 0; k < nT / 20; k++) tree(isl(r(), r.range(0.35, 0.9)), 16 * S * r.range(0.8, 1.3), false, hz);
      }
    }

    const mat = material({ haze: o.haze ?? o.fog, y0, R: rad, autumn: o.autumn === true || o.variant === 'autumn' });
    const mesh = new THREE.Mesh(g.build(), mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.userData.s3skip = true; mesh.renderOrder = -1;
    group.add(mesh);
    if (castleAt && (o.castle ?? kind === 'city') && P) {
      const [a, d, y] = typeof o.castle === 'number' ? [o.castle, castleAt[1], castleAt[2]] : castleAt, [x, z] = at(a, d);
      const c = P.build('castle_far', { variant: 'hill', fx: false, lod: 1 }); c.position.set(x, y - 10 * S, z); c.rotation.y = a + Math.PI; c.scale.setScalar(2.2 * S); group.add(c);
    }
    const sync = () => {
      const L = R.look; if (!L) return; const k = L.flat ? 1 : L.skyK;
      mat.uniforms.uSky.value.setRGB(L.zenith[0] * k, L.zenith[1] * k, L.zenith[2] * k); mat.uniforms.uHor.value.setRGB(L.horizon[0] * k, L.horizon[1] * k, L.horizon[2] * k);
      mat.uniforms.uB.value.y = group.matrixWorld.elements[13];
      if (o.follow) { group.position.x = R.camera.position.x; group.position.z = R.camera.position.z; }
    };
    sync(); mesh.onBeforeRender = sync;
    const E = { group, dispose() { if (!live.delete(E)) return; mesh.geometry.dispose(); mat.dispose(); group.removeFromParent(); } };
    live.add(E); group.userData.dispose = E.dispose; group.userData.kind = kind;
    return group;
  }
  return { backdrop, clear() { for (const E of [...live]) { let p = E.group; while (p.parent) p = p.parent; if (!p.isScene) E.dispose(); } } };
}
