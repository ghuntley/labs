// A modelling kit for set dressing. Everything drawn goes into one buffer per finish and comes out
// as a handful of meshes carrying the attributes the renderer's surfaces read (metre UVs, edge
// distances for wear and relief, occlusion).
//
// A finish is named 'brick', 'paint#7a2a20' (the colour it ends up), 'brick*0.7' (darker) or
// 'glow#ffc070*3' (unlit light of that strength).
import * as THREE from '../../vendor/three.js';
import { rng } from '../../core/util.js';

export const PI = Math.PI, TAU = PI * 2, H = PI / 2;
const FAR = 1000, NONE = [FAR, FAR, FAR, FAR];

// finish: [library surface, options, default colour, flags]
// Finishes with a default colour share one pale material and take their colour per vertex.
export const FINISH = {
  paint: ['painted', { color: 0xffffff, seam: false }, 0x3a443c],
  enamel: ['enamel', { color: 0xffffff }, 0xc9c4b0],
  matte: ['matte', { color: 0xffffff }, 0x777777],
  metal: ['metal', { color: 0xffffff, seam: false }, 0x8a8a8a],
  cloth: ['fabric', { color: 0xffffff }, 0x6a6458],
  velvet: ['velvet', { color: 0xffffff }, 0x5e161a],
  drape: ['curtain', { color: 0xffffff }, 0x5a2a22],
  plaster: ['plaster', { color: 0xffffff }, 0x8f8c7c],
  board: ['woodPainted', { color: 0xffffff }, 0x5a6252],
  whitewash: ['brickPainted', { color: 0xffffff }, 0x8a8670],
  rug: ['carpetWorn', { color: 0xffffff }, 0x5a3a2a],
  hide: ['leather', { color: 0xffffff }, 0x5a3020],
  ashlar: ['concrete', { color: 0xffffff, seam: [1.6, 0.8, 0.012] }, 0x8a8478],
  slab: ['concrete', { color: 0xffffff, seam: false }, 0x7a766e],
  tar: ['concrete', { color: 0xffffff, seam: false, pool: 0.8, rough: 0.7 }, 0x3a3a38],
  glaze: ['tileGreen', { color: 0xffffff }, 0x3a6a50],
  subwayTile: ['tile', { color: 0xffffff }, 0xc8b890],
  bone: ['porcelain', { color: 0xffffff, rough: 0.55 }, 0xcfc4a4],
  leaf: ['foliage', { color: 0xffffff }, 0x4a6a30],
  soft: ['wax', { color: 0xffffff }, 0xd8ccb0],
  carpaint: ['carpaint', { color: 0xffffff }, 0x1c2024],
  window: ['window', {}, null],
  bronze: ['copper', { color: 0xffffff, rough: 0.45, grime: 1.3 }, 0x6a5a38],
  frost: ['glassFrosted', {}, null],
  glass: ['glass', {}, null],
  timber: ['wood', { color: 0xffffff }, 0x7a5a3a],
  lacquer: ['woodDark', { color: 0xffffff }, 0x3a2216],
  planks: ['floorboards', { color: 0xffffff }, 0x6a5038],
  shingle: ['roof', { color: 0xffffff }, 0x5a4a44],
  masonry: ['stone', { color: 0xffffff }, 0x7a7468],
  lime: ['limestone', { color: 0xffffff }, 0x9a9282],
  old: ['plasterWorn', { color: 0xffffff }, 0x8a8070],
  boulder: ['rock', { color: 0xffffff }, 0x6a645c],
  dune: ['sand', { color: 0xffffff }, 0xc8b088],
  paperC: ['paper', { color: 0xffffff }, 0xd8d0b8],
};
const FALLBACK = { wax: 'porcelain', matte: 'plaster', metal: 'steel', carpaint: 'painted', window: 'rubber' };
const CLIPPED = new Set(['brick', 'brickDark', 'brickPainted', 'stone', 'limestone', 'plasterWorn', 'woodPainted', 'floorboards', 'paneling', 'tile', 'tileGreen', 'tileWhite', 'cobble', 'paving', 'roof', 'corrugated', 'rock', 'bark', 'alienMetal', 'alienStone']);
const GRAIN = new Set(['wood', 'woodDark', 'timber', 'lacquer']);

const _c = new THREE.Color();
export const lin = c => { _c.set(c); return [_c.r, _c.g, _c.b]; };
export const mixc = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
export const dim = (a, k) => new THREE.Color(a).multiplyScalar(k).getHex();
export const hex = c => '#' + c.toString(16).padStart(6, '0');

// Resolves finishes for one renderer.
const palettes = new WeakMap();
export function palette(R) {
  if (palettes.has(R)) return palettes.get(R);
  const real = !!R.geo, cache = new Map(), specs = new Map(), extra = {};
  const lib = (id, o) => {
    if (real) return R.material(id, o);
    const m = R.material(FALLBACK[id] || id, o.color !== undefined ? { color: o.color, rough: o.rough } : {}).clone();
    m.vertexColors = true; if (o.side === 'double') m.side = THREE.DoubleSide; return m;
  };
  const P = {
    real,
    // Declares a finish of its own: P.def('hull', 'painted', { color: 0x223322, rough: 0.3 })
    def(name, id, o = {}, base = null) { extra[name] = [id, o, base]; cache.delete(name); for (const k of [...specs.keys()]) if (k.split(/[#*]/)[0] === name) specs.delete(k); return name; },
    // Uses a ready-made material under a name.
    own(name, mat, o = {}) { cache.set(name, { name, mat, tint: false, owned: true, ...o }); for (const k of [...specs.keys()]) if (k.split(/[#*]/)[0] === name) specs.delete(k); return name; },
    has: name => cache.has(name),
    finish(name) {
      let f = cache.get(name);
      if (f) return f;
      if (name === 'glow' || name === 'glow2') {
        const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: name === 'glow2' ? THREE.DoubleSide : THREE.FrontSide });
        mat.name = 'act3glow'; mat.userData.noShadow = true;
        f = { name, mat, glow: true, noShadow: true };
      } else if (name === 'shade') {
        f = { name, mat: shadeMat(), shade: true, noShadow: true, order: 1 };
      } else if (name === 'halo') {
        f = { name, mat: haloMat(), halo: true, noShadow: true, order: 3 };
      } else {
        const [id, o0, base] = extra[name] || FINISH[name] || [name, {}, null], { turn, ...o } = o0;
        // the material carries the usual colour, so that bounced light is right; vertices carry the rest
        const mat = lib(id, base != null ? { ...o, color: base } : o);
        f = { name, mat, id, base, turn, tint: base != null, inv: base != null ? lin(base).map(v => 1 / Math.max(v, 0.004)) : null, clip: CLIPPED.has(id) && o.clip !== false && o.pom !== false, grain: GRAIN.has(name) || GRAIN.has(id), clear: id === 'glass' || !!mat.transparent };
      }
      cache.set(name, f); return f;
    },
    // Starts a set afresh: forgets the finishes and substitutions of the last one.
    reset() { for (const k in extra) { delete extra[k]; cache.delete(k); } for (const [k, f] of cache) if (f.owned) cache.delete(k); specs.clear(); P.subs = {}; },
    // Draws one finish with another, to save draws: P.sub({ brass: 'metal#a08040' })
    subs: {},
    sub(map) { Object.assign(P.subs, map); specs.clear(); },
    get(spec) {
      let s = specs.get(spec);
      if (s) return s;
      const m = /^([^#*]+)(#[0-9a-fA-F]{6})?(?:\*([\d.]+))?$/.exec(spec);
      if (!m) throw new Error('bad finish ' + spec);
      if (P.subs[m[1]]) {
        const [to, c0] = P.subs[m[1]].split('#'), own = m[2] || (c0 ? '#' + c0 : '');
        s = P.get(to + own + (m[3] ? '*' + m[3] : '')); specs.set(spec, s); return s;
      }
      const f = P.finish(m[1]), col = m[2] ? parseInt(m[2].slice(1), 16) : null, k = m[3] ? +m[3] : f.glow ? 2 : 1;
      let c;
      if (f.glow || f.halo) { c = lin(col ?? 0xffc890); const g = f.glow && R.q.level === 0 ? Math.min(k, 1.3) : k; c = c.map(v => v * g); }
      else if (f.raw) c = lin(col ?? 0xffffff).map(v => v * k);
      else if (f.tint) c = lin(col ?? f.base).map((v, i) => v * f.inv[i] * k);
      else if (col !== null && f.mat.color) { const a = f.mat.color, w = lin(col); c = [w[0] / Math.max(a.r, 0.02), w[1] / Math.max(a.g, 0.02), w[2] / Math.max(a.b, 0.02)].map(v => Math.min(v, 6) * k); }
      else if (col !== null) c = lin(col).map(v => v * k);
      else c = [k, k, k];
      s = { f, c }; specs.set(spec, s); return s;
    },
  };
  palettes.set(R, P);
  return P;
}

// Soft darkening where things meet the floor.
let _shade, _halo;
function shadeMat() {
  return _shade ||= Object.assign(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexColors: true,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec2 vU; varying vec3 vK; void main(){ vU = uv; vK = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // vK: strength, and the share of each half-extent that is solid core
    fragmentShader: 'varying vec2 vU; varying vec3 vK; void main(){ vec2 q = max(abs(vU) - vK.yz, 0.0) / max(1.0 - vK.yz, 0.001); float a = 1.0 - smoothstep(0.0, 1.0, length(q)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * vK.x); }',
  }), { name: 'act3shade' });
}
// Camera-facing glows round lamps. Each quad's four corners share a centre; uv holds the corner.
function haloMat() {
  return _halo ||= Object.assign(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { uFog: { value: new THREE.Vector4(0, 0, 0.03, 0.9) } },
    vertexShader: `attribute vec4 edge; varying vec2 vU; varying vec3 vC; uniform vec4 uFog;
      void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = length(mv.xyz);
        float r = max(edge.x, d * 0.0025); float k = min(1.0, edge.x / r * 1.5);
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
        float fog = exp(-uFog.x * exp(-uFog.z * max(w.y - uFog.y, 0.0)) * d * 0.6);
        vC = color * k * mix(1.0, fog, 0.8) * smoothstep(r * 0.3, r * 1.5, d);
        mv.xyz += normalize(-mv.xyz) * min(edge.y, d * 0.5); mv.xy += uv * r; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying vec2 vU; varying vec3 vC; void main(){ float r = length(vU); float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a * a * 0.8 + exp(-r * 9.0) * 0.6) * step(r, 1.0), 1.0); }',
  }), { name: 'act3halo' });
}

class Buf {
  constructor(f) { this.f = f; this.p = []; this.n = []; this.u = []; this.c = []; this.e = []; this.s = []; this.i = []; this.k = 0; this.x = []; }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// ---- small vector helpers on arrays
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const lerp = (a, b, t) => a + (b - a) * t;

export function arc(cx, cy, r, a0, a1, n = 8, ry = r) { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + ry * Math.sin(a)]); } return o; }
export const circle = (r, n = 16, cx = 0, cy = 0, ry = r) => arc(cx, cy, r, 0, TAU, n, ry).slice(0, -1);
export function rrect(w, h, r, n = 3, cx = 0, cy = 0) {
  const x = w / 2 - r, y = h / 2 - r;
  if (r <= 0) return [[cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2], [cx - w / 2, cy - h / 2]];
  return [...arc(cx + x, cy - y, r, -H, 0, n), ...arc(cx + x, cy + y, r, 0, H, n), ...arc(cx - x, cy + y, r, H, PI, n), ...arc(cx - x, cy - y, r, PI, PI + H, n)];
}
// An opening w wide and h high with a round or segmental head.
export function archway(w, h, rise = w / 2, n = 12, cx = 0, y0 = 0) {
  const s = h - rise, R = (w * w / 4 + rise * rise) / (2 * rise), a = Math.asin(Math.min(1, w / 2 / R));
  return s > 1e-4 ? [[cx + w / 2, y0], ...arc(cx, y0 + h - R, R, H - a, H + a, n), [cx - w / 2, y0]] : arc(cx, y0 + h - R, R, H - a, H + a, n);
}
export function spline(pts, n = 6, closed = false) {
  const L = pts.length; if (L < 3) return pts.map(p => p.slice());
  const at = i => (closed ? pts[(i + L) % L] : i < 0 ? pts[0].map((v, j) => 2 * v - pts[1][j]) : i >= L ? pts[L - 1].map((v, j) => 2 * v - pts[L - 2][j]) : pts[i]);
  const out = [], segs = closed ? L : L - 1;
  for (let i = 0; i < segs; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    for (let k = 0; k < n; k++) { const t = k / n; out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  }
  out.push((closed ? pts[0] : pts[L - 1]).slice()); return out;
}
// A polyline with rounded corners.
export function bend(pts, r = 0.1, n = 4) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], la = len(sub(a, b)), lc = len(sub(c, b)), k = Math.min(r, la / 2, lc / 2);
    const p = mix(b, a, k / la), q = mix(b, c, k / lc);
    for (let j = 0; j <= n; j++) { const t = j / n; out.push(mix(mix(p, b, t), mix(b, q, t), t)); }
  }
  out.push(pts[pts.length - 1]); return out;
}
// A sagging line between two points.
export function sag(a, b, drop, n = 10) { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, p = mix(a, b, t); p[1] -= drop * 4 * t * (1 - t); o.push(p); } return o; }
const area2 = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const clean = p => { const o = []; for (const q of p) { const l = o[o.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-6) o.push(q); } if (o.length > 2 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-6) o.pop(); return o; };
// Moves a counter-clockwise outline inward.
export function inset(p, d) {
  const n = p.length, N = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  return p.map((a, i) => { const u = N[(i + n - 1) % n], v = N[i], x = u[0] + v[0], y = u[1] + v[1], k = Math.max(x * v[0] + y * v[1], 0.4); return [a[0] + x / k * d, a[1] + y / k * d]; });
}
// Cheap smooth noise in -1..1.
export function noise(x, y, s = 0) {
  const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b) * 2 - 1;
}
export const fbm = (x, y, s = 0, o = 4) => { let t = 0, a = 0.5; for (let i = 0; i < o; i++) { t += a * noise(x, y, s + i); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; a *= 0.5; } return t * 1.6; };

const FACES = { r: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], l: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], t: [[0, 1, 0], [1, 0, 0], [0, 0, -1]], d: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], f: [[0, 0, 1], [1, 0, 0], [0, 1, 0]], b: [[0, 0, -1], [-1, 0, 0], [0, 1, 0]] };
const along = (a, h) => Math.abs(a[0]) * h[0] + Math.abs(a[1]) * h[1] + Math.abs(a[2]) * h[2];

export class Geo {
  constructor(R, o = {}) {
    this.R = R; this.P = palette(R); this.lv = R.q?.level ?? 2;
    this.hi = this.lv >= 2; this.lo = this.lv <= 1; this.min = this.lv === 0;
    this.bufs = new Map(); this.M = new THREE.Matrix4(); this.N = new THREE.Matrix3(); this.flip = false; this.sc = 1;
    this.r = rng(o.seed ?? 7); this.occ = 0; this.bev = o.bev ?? 0.012; this.jit = 0; this.warp = null; this.tone = 1; this.shadeFn = null;
    this.m('matte');
  }
  n(k, least = 3) { return this.lv >= 3 ? k : Math.max(Math.min(least, k), Math.round(k * [0.35, 0.55, 0.8][this.lv])); }

  // ---- state
  m(spec, col) {
    if (col !== undefined && col !== null) spec += hex(col);
    if (this.subs) { const q = /^([^#*]+)(#[0-9a-fA-F]{6})?(.*)$/.exec(spec), to = q && this.subs[q[1]]; if (to) { const [n, c] = to.split('#'); spec = n + (q[2] || (c ? '#' + c : '')) + q[3]; } }
    const s = this.P.get(spec); this.spec = spec; this.f = s.f; this.c = s.c;
    let b = this.bufs.get(s.f);
    if (!b) this.bufs.set(s.f, (b = new Buf(s.f)));
    this.b = b; return this;
  }
  // Runs fn in another finish.
  use(spec, fn) { const o = [this.spec, this.f, this.c, this.b]; this.m(spec); try { fn(this); } finally { [this.spec, this.f, this.c, this.b] = o; } return this; }
  // Runs fn with state changed: { tone, occ, bev, jit, warp, shadeFn }
  with(o, fn) { const old = {}; for (const k in o) { old[k] = this[k]; this[k] = o[k]; } try { fn(this); } finally { Object.assign(this, old); } return this; }
  _set(M) { this.M = M; this.N = new THREE.Matrix3().getNormalMatrix(M); this.flip = M.determinant() < 0; _s.setFromMatrixScale(M); this.sc = (_s.x + _s.y + _s.z) / 3; }
  in(M, fn) { const o = [this.M, this.N, this.flip, this.sc]; this._set(new THREE.Matrix4().multiplyMatrices(this.M, M)); try { fn(this); } finally { [this.M, this.N, this.flip, this.sc] = o; } return this; }
  // at(x, y, z, yaw | { ry, rx, rz, s }, fn)
  at(x, y, z, t, fn) {
    if (typeof t === 'function') { fn = t; t = 0; }
    if (typeof t === 'number') _m.makeRotationY(t).setPosition(x, y, z);
    else { const s = t.s ?? 1; _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(t.rx || 0, t.ry || 0, t.rz || 0, 'YXZ')), typeof s === 'number' ? _s.setScalar(s) : _s.set(s[0], s[1], s[2])); }
    return this.in(_m, fn);
  }
  // A frame at p whose +Y (or +Z with axis 'z') points along d.
  aim(p, d, fn, axis = 'y') { _m.makeRotationFromQuaternion(_q.setFromUnitVectors(axis === 'z' ? Z : Y, _v.set(d[0], d[1], d[2]).normalize())).setPosition(p[0], p[1], p[2]); return this.in(_m, fn); }
  both(fn) { fn(1); this.at(0, 0, 0, { s: [-1, 1, 1] }, () => fn(-1)); return this; }
  w(x, y, z) { return _v.set(x, y, z).applyMatrix4(this.M).toArray(); }
  dir(x, y, z) { return _v.set(x, y, z).transformDirection(this.M).toArray(); }

  // ---- raw
  _begin() { this.k = this.tone * (this.jit ? 1 + (this.r() * 2 - 1) * this.jit : 1); this.ou = this.r() * 7; this.ov = this.r() * 7; }
  v(x, y, z, nx, ny, nz, u, v, e = NONE, lim = 0.1, clip = 0, occ = 0, k = 1) {
    const b = this.b, m = this.M.elements, n = this.N.elements;
    let X = m[0] * x + m[4] * y + m[8] * z + m[12], Yy = m[1] * x + m[5] * y + m[9] * z + m[13], Zz = m[2] * x + m[6] * y + m[10] * z + m[14];
    let NX = n[0] * nx + n[3] * ny + n[6] * nz, NY = n[1] * nx + n[4] * ny + n[7] * nz, NZ = n[2] * nx + n[5] * ny + n[8] * nz;
    const l = Math.hypot(NX, NY, NZ) || 1; NX /= l; NY /= l; NZ /= l;
    if (this.warp) { const p = this.warp([X, Yy, Zz]); X = p[0]; Yy = p[1]; Zz = p[2]; }
    b.p.push(X, Yy, Zz); b.n.push(NX, NY, NZ);
    if (this.f.turn) { b.u.push(v, u); e = [e[2], e[3], e[0], e[1]]; } else b.u.push(u, v);
    let kk = (this.k ?? 1) * k, o = this.occ + occ;
    if (this.shadeFn) { const s = this.shadeFn(X, Yy, Zz, NX, NY, NZ); o += s; }
    if (this.f.glow) b.c.push(this.c[0] * kk, this.c[1] * kk, this.c[2] * kk);
    else { if (!this.P.real) kk *= 1 - o * 0.6; b.c.push(this.c[0] * kk, this.c[1] * kk, this.c[2] * kk); }
    const s = this.sc;
    if (s === 1 || Math.abs(s - 1) < 1e-4) b.e.push(e[0], e[1], e[2], e[3]); else b.e.push(e[0] < FAR ? e[0] * s : FAR, e[1] < FAR ? e[1] * s : FAR, e[2] < FAR ? e[2] * s : FAR, e[3] < FAR ? e[3] * s : FAR);
    b.s.push(lim, clip, Math.min(0.95, o), 1);
    if (this.f.aux) { const a = this.aux || [0, 0, 0, 0]; if (typeof a === 'function') b.x.push(...a(x, y, z, X, Yy, Zz)); else b.x.push(a[0], a[1], a[2], a[3]); }
    return b.k++;
  }
  t(a, b, c) { if (this.flip) this.b.i.push(a, c, b); else this.b.i.push(a, b, c); }
  q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }
  // Winds a triangle to agree with its normals.
  tw(a, b, c) {
    const P = this.b.p, N = this.b.n, A = a * 3, B = b * 3, C = c * 3;
    const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
    const f = (uy * vz - uz * vy) * (N[A] + N[B] + N[C]) + (uz * vx - ux * vz) * (N[A + 1] + N[B + 1] + N[C + 1]) + (ux * vy - uy * vx) * (N[A + 2] + N[B + 2] + N[C + 2]);
    if (f >= 0) this.b.i.push(a, b, c); else this.b.i.push(a, c, b);
  }
  qw(a, b, c, d) { this.tw(a, b, c); this.tw(a, c, d); }

  // ---- boxes
  // Box between corners. o: bev, skip ('lrt dfb' letters), cuts (metres per division), inside, flat (no edges).
  box(x0, y0, z0, x1, y1, z1, o = {}) {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
    if (w < 1e-5 || h < 1e-5 || d < 1e-5) return this;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, Hf = [w / 2, h / 2, d / 2], thin = Math.min(w, h, d);
    this._begin();
    const clip = this.f.clip && !o.inside;
    let r = o.bev ?? (this.f.clip || this.f.glow || this.f.clear || thin < 0.03 || Math.max(w, h, d) < 0.25 ? 0 : this.bev);
    if (this.min || o.inside || (this.lo && o.bev === undefined)) r = 0;
    r = Math.min(r, thin * 0.3);
    const lim = Math.max(0.0005, Math.min(0.12, thin * 0.3)), skip = o.skip || '';
    const sg = o.inside ? -1 : 1;
    for (const key in FACES) {
      if (skip.includes(key)) continue;
      const [N, U, V] = FACES[key], hu = along(U, Hf), hv = along(V, Hf), hn = along(N, Hf);
      const sw = this.f.grain && hv > hu * 1.2;
      const nu = o.cuts ? Math.max(1, Math.min(40, Math.round(hu * 2 / o.cuts))) : 1, nv = o.cuts ? Math.max(1, Math.min(40, Math.round(hv * 2 / o.cuts))) : 1;
      const ax = (hh, n) => { const a = []; if (r) a.push([-hh + r, -1]); for (let i = 0; i <= n; i++) a.push([-hh + r + (2 * hh - 2 * r) * i / n, 0]); if (r) a.push([hh - r, 1]); return a; };
      const A = ax(hu, nu), C = ax(hv, nv), s0 = this.b.k;
      for (const [cv, tv] of C) for (const [cu, tu] of A) {
        let du = 0, dv = 0, dn = 1;
        if (tu || tv) { const l = Math.hypot(tu, tv, 1); du = tu / l; dv = tv / l; dn = 1 / l; }
        const su = cu + du * r, sv = cv + dv * r, sn = tu || tv ? hn - r + dn * r : hn;
        const fu = cu + tu * r * 0.7, fv = cv + tv * r * 0.7;
        let e = o.inside || o.flat ? NONE : [fu + hu, hu - fu, fv + hv, hv - fv];
        let uu = fu + this.ou, vv = fv + this.ov;
        if (o.world) { uu = fu + dot(U, [cx, cy, cz]); vv = fv + dot(V, [cx, cy, cz]); }
        if (sw) { [uu, vv] = [vv, uu]; e = [e[2], e[3], e[0], e[1]]; }
        this.v(cx + N[0] * sn + U[0] * su + V[0] * sv, cy + N[1] * sn + U[1] * su + V[1] * sv, cz + N[2] * sn + U[2] * su + V[2] * sv,
          (N[0] * dn + U[0] * du + V[0] * dv) * sg, (N[1] * dn + U[1] * du + V[1] * dv) * sg, (N[2] * dn + U[2] * du + V[2] * dv) * sg, uu, vv, e, lim, clip && !r ? 1 : 0);
      }
      for (let j = 0; j < C.length - 1; j++) for (let i = 0; i < A.length - 1; i++) {
        const a = s0 + j * A.length + i, L = A.length;
        if (sg > 0) this.q(a, a + 1, a + L + 1, a + L); else this.q(a, a + L, a + L + 1, a + 1);
      }
    }
    return this;
  }
  // Box centred on x, z standing on y.
  cb(x, y, z, w, h, d, o) { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, o); }
  // Box centred on x, y, z.
  cc(x, y, z, w, h, d, o) { return this.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, o); }
  // A squared member from a to b.
  beam(a, b, w, h = w, o = {}) {
    const d = sub(b, a), L = len(d); if (L < 1e-5) return this;
    const z = mul(d, 1 / L); let up = o.up || [0, 1, 0]; if (Math.abs(dot(z, up)) > 0.99) up = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const x = norm(cross(up, z)), y = cross(z, x);
    _m.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(a[0], a[1], a[2]);
    return this.in(_m, () => this.box(-w / 2, -h / 2, 0, w / 2, h / 2, L, o));
  }
  // Four members round an opening in XY.
  frame(x0, y0, x1, y1, z0, z1, w, o = {}) {
    this.box(x0, y0, z0, x0 + w, y1, z1, o); this.box(x1 - w, y0, z0, x1, y1, z1, o);
    this.box(x0 + w, y0, z0, x1 - w, y0 + w, z1, { ...o, skip: 'lr' + (o.skip || '') }); this.box(x0 + w, y1 - w, z0, x1 - w, y1, z1, { ...o, skip: 'lr' + (o.skip || '') });
    return this;
  }

  // ---- flat
  // Quad a b c d counter-clockwise from bottom left. o: uv [[u,v]x4], edges, cuts [nu,nv], k [4]
  quad(a, b, c, d, o = {}) {
    const n = norm(cross(sub(c, a), sub(d, b))), lu = len(sub(b, a)), lv = len(sub(d, a));
    this._begin();
    const [nu, nv] = o.cuts || [1, 1], s0 = this.b.k;
    const uv = o.uv || [[this.ou, this.ov], [this.ou + lu, this.ov], [this.ou + lu, this.ov + lv], [this.ou, this.ov + lv]];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, bl = (A, B, C, D) => mix(mix(A, B, s), mix(D, C, s), t);
      const p = bl(a, b, c, d), q = bl(...uv);
      const e = o.edges ? [s * lu, (1 - s) * lu, t * lv, (1 - t) * lv] : NONE;
      const k = o.k ? lerp(lerp(o.k[0], o.k[1], s), lerp(o.k[3], o.k[2], s), t) : 1;
      this.v(p[0], p[1], p[2], n[0], n[1], n[2], q[0], q[1], e, o.lim ?? 0.05, o.edges && this.f.clip ? 1 : 0, 0, k);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = s0 + j * (nu + 1) + i; this.q(q, q + 1, q + nu + 2, q + nu + 1); }
    return this;
  }
  // Upright rectangle facing +Z, centred on x, y.
  rect(x, y, z, w, h, o) { return this.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], o); }
  // Level rectangle facing up.
  floor(x0, z0, x1, z1, y = 0, o = {}) { return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { uv: [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], ...o }); }
  ceil(x0, z0, x1, z1, y = 0, o = {}) { return this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], { uv: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], ...o }); }
  // Wall rectangle in XY from corner to corner, with world-continuous UVs.
  wall(x0, y0, x1, y1, z = 0, o = {}) { return this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], { uv: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], ...o }); }
  // A flat outline in XY at z, facing +Z (or -Z with back).
  poly(pts, z = 0, o = {}) {
    let p = clean(pts); if (area2(p) < 0) p = p.reverse();
    const holes = (o.holes || []).map(h => { h = clean(h); return area2(h) > 0 ? h.reverse() : h; });
    const V2 = l => l.map(q => new THREE.Vector2(q[0], q[1]));
    const tris = THREE.ShapeUtils.triangulateShape(V2(p), holes.map(V2)), all = p.concat(...holes), sg = o.back ? -1 : 1;
    this._begin(); const s0 = this.b.k;
    for (const [x, y] of all) { const uv = o.uv ? o.uv(x, y) : [x * sg, y]; this.v(x, y, z, 0, 0, sg, uv[0], uv[1], NONE, 0.01); }
    for (const t of tris) this.tw(s0 + t[0], s0 + t[1], s0 + t[2]);
    return this;
  }
  // The same lying flat: outline in (x, z) at height y, facing up.
  polyY(pts, y = 0, o = {}) { return this.at(0, y, 0, { rx: -H }, () => this.poly(pts.map(([x, z]) => [x, -z]), 0, { ...o, holes: o.holes?.map(h => h.map(([x, z]) => [x, -z])) })); }

  // A raised panel on the XY plane: front at z1, chamfered back to z0. Ten triangles.
  tile(x0, y0, x1, y1, z0, z1, c = 0.01, o = {}) {
    this._begin(); c = Math.min(c, (x1 - x0) / 3, (y1 - y0) / 3);
    const w = x1 - x0, h = y1 - y0, s0 = this.b.k, ou = o.world ? 0 : this.ou, ov = o.world ? 0 : this.ov;
    const P = [[x0 + c, y0 + c], [x1 - c, y0 + c], [x1 - c, y1 - c], [x0 + c, y1 - c]], Q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], D = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [x, y] = P[i]; this.v(x, y, z1, 0, 0, 1, x + ou, y + ov, [x - x0, x1 - x, y - y0, y1 - y], Math.min(0.02, (z1 - z0) * 0.8 + 0.002)); }
    for (let i = 0; i < 4; i++) { const [x, y] = Q[i]; this.v(x, y, z0, D[i][0], D[i][1], 0.6, x + ou, y + ov, [x - x0, x1 - x, y - y0, y1 - y], 0.002, 0, 0.3); }
    this.q(s0, s0 + 1, s0 + 2, s0 + 3);
    if (z1 - z0 > 1e-4 && w > 0 && h > 0) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.q(s0 + 4 + i, s0 + 4 + j, s0 + j, s0 + i); }
    return this;
  }

  // ---- extruded
  // Extrudes an outline in XY from z0 to z1. o: holes, caps 'fb', bev, crease
  ext(pts, z0, z1, o = {}) {
    let p = clean(pts); if (area2(p) < 0) p = p.reverse();
    const holes = (o.holes || []).map(h => { h = clean(h); return area2(h) > 0 ? h.reverse() : h; });
    const caps = o.caps ?? 'fb', depth = z1 - z0, crease = Math.cos(o.crease ?? 0.6);
    let r = this.lo || holes.length ? 0 : o.bev || 0; r = Math.min(r, depth * 0.4);
    const lim = Math.max(0.0005, Math.min(0.1, depth * 0.35));
    const V2 = l => l.map(q => new THREE.Vector2(q[0], q[1]));
    const inner = r ? inset(p, r) : p;
    const tris = caps ? THREE.ShapeUtils.triangulateShape(V2(inner), holes.map(V2)) : [];
    const all = inner.concat(...holes);
    this._begin();
    for (const [key, z, sg] of [['f', z1, 1], ['b', z0, -1]]) {
      if (!caps.includes(key)) continue;
      const s0 = this.b.k;
      for (const [x, y] of all) this.v(x, y, z, 0, 0, sg, x * sg + this.ou, y + this.ov, NONE, Math.min(lim, 0.02));
      for (const t of tris) this.tw(s0 + t[0], s0 + t[1], s0 + t[2]);
    }
    const za = caps.includes('b') ? z0 + r : z0, zb = caps.includes('f') ? z1 - r : z1;
    for (const loop of [p, ...holes]) {
      const n = loop.length, N = [], L = [];
      for (let i = 0; i < n; i++) { const a = loop[i], b = loop[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; L.push(l); N.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); }
      let u = 0;
      for (let i = 0; i < n; i++) {
        const a = loop[i], b = loop[(i + 1) % n], c = N[i], pa = N[(i + n - 1) % n], nb = N[(i + 1) % n];
        const sm = m => { if (c[0] * m[0] + c[1] * m[1] > crease) { const x = c[0] + m[0], y = c[1] + m[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; } return null; };
        const na = sm(pa), nd = sm(nb), ca = !na && pa[0] * c[1] - pa[1] * c[0] > 0, cd = !nd && c[0] * nb[1] - c[1] * nb[0] > 0;
        const A = na || c, D = nd || c, l = L[i], sl = Math.max(0.0005, Math.min(lim, l * 0.3 + (na ? 0.01 : 0)));
        const E = (s, t) => [ca ? s : FAR, cd ? l - s : FAR, t, depth - t], k = (ca || cd) && this.f.clip && !r ? 1 : 0;
        const i0 = this.v(a[0], a[1], za, A[0], A[1], 0, u, za - z0, E(0, za - z0), sl, k), i1 = this.v(b[0], b[1], za, D[0], D[1], 0, u + l, za - z0, E(l, za - z0), sl, k);
        const i2 = this.v(b[0], b[1], zb, D[0], D[1], 0, u + l, zb - z0, E(l, zb - z0), sl, k), i3 = this.v(a[0], a[1], zb, A[0], A[1], 0, u, zb - z0, E(0, zb - z0), sl, k);
        this.q(i0, i1, i2, i3);
        if (r) {
          const ia = inner[i], ib = inner[(i + 1) % n];
          for (const [key, zz, zc, sg] of [['f', zb, z1, 1], ['b', za, z0, -1]]) {
            if (!caps.includes(key)) continue;
            const E0 = [0, 0.3, 0.3, 0.3];
            this.qw(this.v(a[0], a[1], zz, A[0], A[1], sg * 0.5, u, 0, E0, 0.001), this.v(b[0], b[1], zz, D[0], D[1], sg * 0.5, u + l, 0, E0, 0.001),
              this.v(ib[0], ib[1], zc, D[0] * 0.5, D[1] * 0.5, sg, u + l, r, E0, 0.001), this.v(ia[0], ia[1], zc, A[0] * 0.5, A[1] * 0.5, sg, u, r, E0, 0.001));
          }
        }
        u += l;
      }
    }
    return this;
  }
  // Outline in (x, z), extruded up from y0 to y1.
  extY(pts, y0, y1, o = {}) { const f = l => l.map(([x, z]) => [x, -z]); return this.at(0, 0, 0, { rx: -H }, () => this.ext(f(pts), y0, y1, { ...o, holes: o.holes?.map(f) })); }
  // Outline in (z, y), extruded along X.
  extX(pts, x0, x1, o = {}) { const f = l => l.map(([z, y]) => [-z, y]); return this.at(0, 0, 0, H, () => this.ext(f(pts), x0, x1, { ...o, holes: o.holes?.map(f) })); }

  // Sweeps a profile along a path. prof: [[out, up], ...] running up the outside face.
  // Travelling +X, `out` points toward +Z. path: [[x, z], ...] or [[x, y, z], ...].
  sweep(path, prof, o = {}) {
    let P = path.map(p => (p.length === 2 ? [p[0], o.y || 0, p[1]] : p));
    if (o.closed) P = [...P, P[0]];
    const n = P.length, side = [];
    for (let i = 0; i < n - 1; i++) { const d = sub(P[i + 1], P[i]); side.push(norm([-d[2], 0, d[0]])); }
    const mit = P.map((_, i) => {
      const a = side[i - 1] || (o.closed ? side[n - 2] : side[0]), b = side[i] || (o.closed ? side[0] : side[n - 2]);
      const m = norm(add(a, b)); return mul(m, 1 / Math.max(0.5, dot(m, b)));
    });
    const sn = []; for (let j = 0; j < prof.length - 1; j++) { const dx = prof[j + 1][0] - prof[j][0], dy = prof[j + 1][1] - prof[j][1], l = Math.hypot(dx, dy) || 1e-6; sn.push([dy / l, -dx / l, l]); }
    const cr = Math.cos(o.crease ?? 0.7);
    this._begin();
    let u = 0;
    for (let i = 0; i < n - 1; i++) {
      const L = len(sub(P[i + 1], P[i])), S = side[i]; let v = 0;
      const at = (k, q) => [P[k][0] + mit[k][0] * q[0], P[k][1] + q[1], P[k][2] + mit[k][2] * q[0]];
      for (let j = 0; j < sn.length; j++) {
        const s = sn[j]; if (s[2] < 1e-5) continue;
        const sm = t => (t && s[0] * t[0] + s[1] * t[1] > cr ? [s[0] + t[0], s[1] + t[1], 0] : [s[0], s[1], t && s[0] * t[1] - s[1] * t[0] > 0 ? 1 : 0]);
        const A = sm(sn[j - 1]), C = sm(sn[j + 1]);
        const E = t => [FAR, FAR, A[2] ? t * s[2] : FAR, C[2] ? (1 - t) * s[2] : FAR];
        const put = (k, q, N, uu, t) => { const p = at(k, q); return this.v(p[0], p[1], p[2], S[0] * N[0], N[1], S[2] * N[0], uu, v + t * s[2], E(t), Math.min(0.01, s[2] * 0.2)); };
        this.qw(put(i, prof[j], A, u, 0), put(i + 1, prof[j], A, u + L, 0), put(i + 1, prof[j + 1], C, u + L, 1), put(i, prof[j + 1], C, u, 1));
        v += s[2];
      }
      u += L;
    }
    if (o.caps && !o.closed) for (const [k, sg] of [[0, -1], [n - 1, 1]]) {
      const d = mul(norm(sub(P[sg < 0 ? 1 : n - 1], P[sg < 0 ? 0 : n - 2])), sg), m = mit[k];
      const tris = THREE.ShapeUtils.triangulateShape(prof.map(q => new THREE.Vector2(q[0], q[1])), []), s0 = this.b.k;
      for (const q of prof) this.v(P[k][0] + m[0] * q[0], P[k][1] + q[1], P[k][2] + m[2] * q[0], d[0], d[1], d[2], q[0], q[1]);
      for (const t of tris) this.tw(s0 + t[0], s0 + t[1], s0 + t[2]);
    }
    return this;
  }
  // A moulding run straight along X on a wall facing +Z.
  run(x0, x1, y, z, prof, o = {}) { return this.sweep([[x0, y, z], [x1, y, z]], prof, { caps: true, ...o }); }
  // A moulding round an outline in XY, standing out toward +Z. prof: [[inward, z], ...] from outside in.
  mould(pts, prof, o = {}) {
    let p = clean(pts); if (area2(p) < 0) p = p.reverse();
    const rings = prof.map(([d, z]) => (d ? inset(p, d) : p).map(([x, y]) => [x, y, z + (o.z || 0)]));
    return this.loft(rings.map(r => [...r, r[0]]), { sharp: true, flip: o.flip ?? false, out: o.out });
  }

  // ---- turned
  // Turns a profile [[r, y], ...] running up the outside. o: seg, a0, a1, crease, sz, both, flute, fd
  lathe(prof, x = 0, y = 0, z = 0, o = {}) {
    const rmax = Math.max(...prof.map(p => p[0]));
    let n = this.n(o.seg || Math.max(8, Math.min(40, Math.round(10 + rmax * 30))), 5);
    if (o.flute) n = o.flute * (this.hi ? 4 : 2);
    const a0 = o.a0 || 0, a1 = o.a1 ?? TAU, cr = Math.cos(o.crease ?? 0.75), sz = o.sz ?? 1;
    const sn = []; for (let i = 0; i < prof.length - 1; i++) { const dx = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dx, dy); sn.push([dy / (l || 1), -dx / (l || 1), l]); }
    const lim = Math.min(0.1, rmax * 0.15), circ = Math.max(rmax, 0.01);
    this._begin();
    let v = 0;
    for (const side of o.both ? [1, -1] : [1]) {
      v = 0;
      for (let i = 0; i < sn.length; i++) {
        const s = sn[i]; if (s[2] < 1e-6) continue;
        const sm = t => (t && t[2] > 1e-6 && s[0] * t[0] + s[1] * t[1] > cr ? [s[0] + t[0], s[1] + t[1], 0] : [s[0], s[1], t && t[2] > 1e-6 ? 1 : 0]);
        const A = sm(sn[i - 1]), C = sm(sn[i + 1]), s0 = this.b.k, flat = Math.abs(s[1]) > 0.85;
        for (const [p, N, t] of [[prof[i], A, 0], [prof[i + 1], C, 1]]) for (let j = 0; j <= n; j++) {
          const a = a0 + (a1 - a0) * j / n, c = Math.cos(a), q = -Math.sin(a);
          let rr = p[0], nc = c, nq = q;
          if (o.flute) { const ph = a * o.flute, fd = o.fd ?? 0.08; rr *= 1 + fd * Math.cos(ph); const tl = fd * o.flute * Math.sin(ph) * 0.6; nc = c + q * tl; nq = q - c * tl; }
          const d0 = A[2] ? t * s[2] : FAR, d1 = C[2] ? (1 - t) * s[2] : FAR;
          const kk = o.k ? o.k(p[1], a) : 1;
          if (flat) this.v(x + c * rr, y + p[1], z + q * rr * sz, c * N[0] * side, N[1] * side, q * N[0] * side, c * rr + this.ou, -q * rr + this.ov, [Math.min(d0, d1), FAR, FAR, FAR], Math.min(lim, 0.006), 0, 0, kk);
          else this.v(x + c * rr, y + p[1], z + q * rr * sz, nc * N[0] * side, N[1] * side, nq * N[0] * side / sz, a * circ + this.ou, v + t * s[2] + this.ov, side > 0 ? [-Math.max(rr, 0.005), 0, d0, d1] : NONE, lim, 0, 0, kk);
        }
        for (let j = 0; j < n; j++) { const a = s0 + j; if (side > 0) this.q(a, a + 1, a + n + 2, a + n + 1); else this.q(a, a + n + 1, a + n + 2, a + 1); }
        v += s[2];
      }
    }
    return this;
  }
  // Upright cylinder. o: r2 (top), seg, caps 'tb'
  cyl(x, y, z, r, h, o = {}) {
    const r2 = o.r2 ?? r, caps = o.caps ?? 'tb';
    return this.lathe([...(caps.includes('b') && r > 0 ? [[0, 0]] : []), [r, 0], [r2, h], ...(caps.includes('t') && r2 > 0 ? [[0, h]] : [])], x, y, z, { crease: 0.3, ...o });
  }
  rod(a, b, r, o = {}) { const d = sub(b, a), L = len(d); if (L < 1e-5) return this; return this.aim(a, d, () => this.cyl(0, 0, 0, r, L, { seg: r < 0.05 ? 6 : 10, caps: r < 0.04 ? '' : 'tb', ...o })); }
  ball(x, y, z, r, o = {}) {
    const seg = o.seg || 12, rows = Math.max(3, Math.round(this.n(seg, 6) / 2)), sy = o.sy ?? 1, p = [];
    for (let i = 0; i <= rows; i++) { const a = -H + PI * i / rows; p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * sy]); }
    if (o.sx) return this.at(x, y, z, { s: [o.sx, 1, 1] }, () => this.lathe(p, 0, 0, 0, { seg, crease: 1.3, ...o }));
    return this.lathe(p, x, y, z, { seg, crease: 1.3, ...o });
  }
  // Torus lying flat.
  ring(x, y, z, R, r, o = {}) { const k = o.k || (this.hi ? 6 : 4), p = []; for (let i = 0; i <= k; i++) { const a = -H + TAU * i / k; p.push([R + r * Math.cos(a), r * Math.sin(a)]); } return this.lathe(p, x, y, z, { seg: 20, ...o, k: undefined, crease: 1.7 }); }

  // Round section along a path. r: number, array per point, or fn(t). o: seg, caps, closed, flat, up
  tube(path, r, o = {}) {
    let P = path; if (o.closed) P = [...P, P[0]];
    const n = P.length; if (n < 2) return this;
    const R = i => (typeof r === 'number' ? r : typeof r === 'function' ? r(i / (n - 1)) : r.length === n ? r[i] : (() => { const t = i / (n - 1) * (r.length - 1), j = Math.min(r.length - 2, Math.floor(t)); return lerp(r[j], r[j + 1], t - j); })());
    const r0 = R(0), seg = this.n(o.seg || (r0 < 0.03 ? 5 : r0 < 0.2 ? 8 : 12), r0 < 0.05 ? 3 : 5), fl = o.flat ?? 1;
    const T = P.map((_, i) => norm(sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)])));
    if (o.closed) T[0] = T[n - 1] = norm(sub(P[1], P[n - 2]));
    const ref = o.up || (Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    let X = norm(cross(T[0], ref)), L = 0;
    this._begin(); const s0 = this.b.k, rings = [];
    for (let i = 0; i < n; i++) {
      if (i) L += len(sub(P[i], P[i - 1]));
      X = o.up ? norm(cross(T[i], ref)) : norm(sub(X, mul(T[i], dot(X, T[i]))));
      const W = cross(X, T[i]), rr = R(i), ring = [];
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * TAU, c = Math.cos(a), s = Math.sin(a);
        const bump = o.bump ? o.bump(i / (n - 1), a) : 1;
        const p = [P[i][0] + (X[0] * c + W[0] * s * fl) * rr * bump, P[i][1] + (X[1] * c + W[1] * s * fl) * rr * bump, P[i][2] + (X[2] * c + W[2] * s * fl) * rr * bump];
        ring.push(p);
        this.v(p[0], p[1], p[2], X[0] * c * fl + W[0] * s, X[1] * c * fl + W[1] * s, X[2] * c * fl + W[2] * s, a * Math.max(r0, 0.01), L, [-Math.max(rr, 0.005), 0, FAR, FAR], rr * 0.15, 0, 0, o.k ? o.k(i / (n - 1), a) : 1);
      }
      rings.push(ring);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = s0 + i * (seg + 1) + j; this.qw(a, a + 1, a + seg + 2, a + seg + 1); }
    if (o.caps && !o.closed) for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
      const N = mul(T[i], sg), c = this.v(P[i][0], P[i][1], P[i][2], N[0], N[1], N[2], 0, 0), s1 = this.b.k;
      for (let j = 0; j < seg; j++) { const p = rings[i][j]; this.v(p[0], p[1], p[2], N[0], N[1], N[2], 0, 0); }
      for (let j = 0; j < seg; j++) this.tw(c, s1 + j, s1 + (j + 1) % seg);
    }
    return this;
  }
  wire(pts, r, o = {}) { return this.tube(spline(pts, this.n(o.n || 5, 2)), r, o); }

  // ---- free surfaces
  // Surface through rows of points G[row][col]. o: out (direction or fn(p)), uv fn(i, j, p) or [u0,v0,u1,v1],
  // k fn(i, j, p), occ fn, both, closed, sharp (crease between rows), flat (faceted)
  grid(G, o = {}) {
    const R = G.length, C = G[0].length;
    this._begin();
    const N = G.map(r => r.map(() => [0, 0, 0]));
    let vote = 0; const fn = [];
    for (let i = 0; i < R - 1; i++) { fn.push([]); for (let j = 0; j < C - 1; j++) {
      const a = G[i][j], b = G[i][j + 1], c = G[i + 1][j + 1], d = G[i + 1][j], f = cross(sub(c, a), sub(d, b));
      fn[i].push(f);
      for (const q of [N[i][j], N[i][j + 1], N[i + 1][j + 1], N[i + 1][j]]) { q[0] += f[0]; q[1] += f[1]; q[2] += f[2]; }
      if (o.out) vote += dot(f, typeof o.out === 'function' ? o.out(mix(a, c, 0.5)) : o.out);
    } }
    const sg = (vote < 0 ? -1 : 1) * (o.flip ? -1 : 1);
    if (o.closed) for (let i = 0; i < R; i++) { const s = add(N[i][0], N[i][C - 1]); N[i][0] = s; N[i][C - 1] = s; }
    // metric uvs
    let UV;
    if (Array.isArray(o.uv)) { const [u0, v0, u1, v1] = o.uv; UV = (i, j) => [lerp(u0, u1, j / (C - 1)), lerp(v0, v1, i / (R - 1))]; }
    else if (o.uv) UV = (i, j) => o.uv(i, j, G[i][j]);
    else {
      const U = G.map(r => { let s = 0; return r.map((p, j) => (s += j ? len(sub(p, r[j - 1])) : 0)); });
      const V = G.map(() => new Array(C).fill(0)); for (let i = 1; i < R; i++) for (let j = 0; j < C; j++) V[i][j] = V[i - 1][j] + len(sub(G[i][j], G[i - 1][j]));
      const ou = this.ou, ov = this.ov; UV = (i, j) => [U[i][j] + ou, V[i][j] + ov];
    }
    const lim = o.lim ?? 0.02;
    for (const side of o.both ? [sg, -sg] : [sg]) {
      const put = (i, j, n) => { const p = G[i][j], uv = UV(i, j); return this.v(p[0], p[1], p[2], n[0] * side, n[1] * side, n[2] * side, uv[0], uv[1], NONE, lim, 0, o.occ ? o.occ(i, j, p) : 0, o.k ? o.k(i, j, p) : 1); };
      if (o.flat) { for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) { const f = fn[i][j]; this.qw(put(i, j, f), put(i, j + 1, f), put(i + 1, j + 1, f), put(i + 1, j, f)); } continue; }
      if (o.sharp) {
        for (let i = 0; i < R - 1; i++) {
          const s0 = this.b.k;
          for (const ii of [i, i + 1]) for (let j = 0; j < C; j++) { const f = add(fn[i][Math.max(0, j - 1)], fn[i][Math.min(C - 2, j)]); put(ii, j, f); }
          for (let j = 0; j < C - 1; j++) this.qw(s0 + j, s0 + j + 1, s0 + C + j + 1, s0 + C + j);
        }
        continue;
      }
      const s0 = this.b.k;
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) put(i, j, N[i][j]);
      for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) { const a = s0 + i * C + j; if (side > 0) this.q(a, a + 1, a + C + 1, a + C); else this.q(a, a + C, a + C + 1, a + 1); }
    }
    return this;
  }
  // Parametric surface f(u, v) -> [x, y, z] over nu x nv cells.
  surf(nu, nv, f, o = {}) { const G = []; for (let i = 0; i <= nv; i++) { const r = []; for (let j = 0; j <= nu; j++) r.push(f(j / nu, i / nv)); G.push(r); } return this.grid(G, o); }
  // Skin over a stack of closed rings. o.caps 'ab' closes the ends.
  loft(rings, o = {}) {
    const closed = o.open ? rings : rings.map(r => (len(sub(r[0], r[r.length - 1])) < 1e-6 ? r : [...r, r[0]]));
    const ctr = r => mul(r.reduce(add, [0, 0, 0]), 1 / r.length);
    const mid = ctr(closed.map(ctr));
    const out = o.out || (p => { const d = sub(p, mid); return o.inside ? mul(d, -1) : d; });
    this.grid(closed, { closed: !o.open, ...o, out });
    if (o.caps) for (const [key, i, j] of [['a', 0, 1], ['b', closed.length - 1, closed.length - 2]]) {
      if (!o.caps.includes(key)) continue;
      const r = closed[i], c = ctr(r), n = norm(sub(c, ctr(closed[j]))), s0 = this.v(c[0], c[1], c[2], n[0], n[1], n[2], 0, 0);
      for (const p of r) this.v(p[0], p[1], p[2], n[0], n[1], n[2], p[0] + p[1], p[2] + p[1] * 0.5);
      for (let q = 0; q < r.length - 1; q++) this.tw(s0, s0 + 1 + q, s0 + 2 + q);
    }
    return this;
  }
  // A lump: sq near 1 is round, near 0.3 boxy. wob roughens it.
  blob(x, y, z, w, h, d, o = {}) {
    const seg = this.n(o.seg || 12, 6), rows = Math.max(3, seg >> 1), sq = o.sq ?? 0.8, wob = o.wob ?? 0.1, seed = o.seed ?? this.r() * 50, G = [];
    const q = t => Math.sign(t) * Math.abs(t) ** sq;
    for (let i = 0; i <= rows; i++) {
      const b = -H + PI * i / rows, r = [];
      for (let j = 0; j <= seg; j++) {
        const a = TAU * (j % seg) / seg, X = q(Math.cos(b)) * q(Math.cos(a)), Yv = q(Math.sin(b)), Zv = q(Math.cos(b)) * q(Math.sin(a));
        const k = 1 + wob * (noise(X * 1.7 + Yv, Zv * 1.7 - Yv * 0.7, seed) + 0.5 * noise(X * 4 + Zv, Yv * 4, seed + 3));
        let py = Yv * h / 2 * k; if (o.floor !== undefined) py = Math.max(py, o.floor);
        r.push([x + X * w / 2 * k, y + py, z + Zv * d / 2 * k]);
      }
      G.push(r);
    }
    return this.grid(G, { out: p => sub(p, [x, y, z]), closed: true, flat: o.flat, uv: (i, j, p) => [p[0] + p[2] * 0.6, p[1] + p[2] * 0.4], occ: o.occ, k: o.k, lim: o.lim });
  }
  // Adds a BufferGeometry. o.uv 'keep' keeps its UVs; otherwise they are projected in metres.
  geo(g, o = {}) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, I = g.index;
    this._begin(); const s0 = this.b.k;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      let u, v;
      if (o.uv === 'keep' && U) { u = U.getX(i); v = U.getY(i); } else { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); [u, v] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y]; }
      this.v(x, y, z, nx, ny, nz, u, v, NONE, o.lim ?? 0.01, 0, C && o.ao ? 1 - C.getX(i) : 0, C && o.col ? C.getX(i) : 1);
    }
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) this.t(s0 + (I ? I.getX(i) : i), s0 + (I ? I.getX(i + 1) : i + 1), s0 + (I ? I.getX(i + 2) : i + 2));
    return this;
  }

  // ---- light and shade laid on
  // Soft contact shadow on the floor under a w x d footprint.
  shade(x, y, z, w, d, k = 0.5, soft = 0.35) {
    if (this.min) return this;
    return this.use('shade', () => {
      const W = w / 2 + soft, D = d / 2 + soft, s0 = this.b.k; this.k = 1;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const i = this.v(x + a * W, y + 0.012, z - b * D, 0, 1, 0, a, b); this.b.c[i * 3] = k; this.b.c[i * 3 + 1] = Math.max(0, w / 2 - soft * 0.3) / W; this.b.c[i * 3 + 2] = Math.max(0, d / 2 - soft * 0.3) / D; }
      this.q(s0, s0 + 1, s0 + 2, s0 + 3);
    });
  }
  // A glow hanging in the air round a lamp.
  halo(x, y, z, r, col = 0xffc070, k = 0.25, pull = r * 0.3) {
    if (this.min) return this;
    return this.use('halo', () => {
      const c = lin(col), s0 = this.b.k; this.k = 1;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const i = this.v(x, y, z, 0, 1, 0, a, b, [r, pull, 0, 0]); this.b.c[i * 3] = c[0] * k; this.b.c[i * 3 + 1] = c[1] * k; this.b.c[i * 3 + 2] = c[2] * k; }
      this.b.i.push(s0, s0 + 1, s0 + 2, s0, s0 + 2, s0 + 3);
    });
  }

  // ---- output
  get tris() { let n = 0; for (const b of this.bufs.values()) n += b.i.length / 3; return n; }
  geometry(b) {
    const g = new THREE.BufferGeometry(), f = b.f;
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    if (!f.glow || f.keepUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    if (!f.glow && !f.shade && !f.halo) g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    if (f.halo || (this.P.real && !f.glow && !f.shade && !f.plain)) { g.setAttribute('edge', new THREE.Float32BufferAttribute(b.e, 4)); if (!f.halo) g.setAttribute('surf', new THREE.Float32BufferAttribute(b.s, 4)); }
    if (f.aux) g.setAttribute('aux', new THREE.Float32BufferAttribute(b.x, 4));
    g.setIndex(b.k > 65535 ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    if (f.halo) g.boundingSphere.radius += 5;
    return g;
  }
  // Turns what was drawn into meshes under `parent`.
  build(parent = new THREE.Group(), o = {}) {
    const sh = (this.R.q?.shadows ?? 0) > 0;
    for (const b of this.bufs.values()) {
      if (!b.i.length) continue;
      const f = b.f, me = new THREE.Mesh(this.geometry(b), f.mat);
      me.name = 'act3:' + f.name; me.userData.own = true;
      me.castShadow = sh && !f.noShadow && !f.clear && o.shadow !== false; me.receiveShadow = sh && !f.noShadow && !f.clear;
      if (f.order) me.renderOrder = f.order; else if (f.clear) me.renderOrder = 2;
      if (f.noShadow) { me.userData.noShadow = true; me.userData.noBake = true; }
      if (f.halo && this.R.shared?.uFog) f.mat.uniforms.uFog = this.R.shared.uFog;
      if (o.dynamic) me.userData.dynamic = true;
      if (o.casters && !o.casters.includes(f.name)) me.castShadow = false;
      if (f.bake) me.userData.bake = true;
      parent.add(me);
    }
    this.bufs.clear(); this.m(this.spec);
    return parent;
  }
}
