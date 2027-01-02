// Dresses a floor plan as one of two dozen places, then adds the set pieces the story names.
import * as THREE from './three.js';
import * as A from './assets.js';
import { Builder, rgb, disposeTree } from './build.js';
import { G, liquidMat, surfacesReady, FOG_GLSL } from './materials.js';
import { applyMood, MOODS } from './mood.js';
import { clutter, season } from './clutter.js';
import { loadBeasts, BEASTS, Beast, craft } from './beast.js';
import { rng, clamp, smooth } from '../../core/util.js';

let SETS = null, LEAF = null, DECAL = null;
const KITS = {};
const HALL = new Set(['cryo', 'tomb', 'manor', 'study', 'ship', 'cathedral', 'prison', 'industry', 'train', 'arena', 'dome']);
export async function loadWorld(env) {
  const k = HALL.has(env) ? 'hall' : 'wild';
  const [s, l, kit, , dc] = await Promise.all([A.models('sets.bin'), A.foliage(), A.props(k), loadBeasts(), A.decals()]);
  SETS = s; LEAF = l; DECAL = dc; kit.name = k; KITS[k] = kit;
  return { SETS, kit };
}
export const sets = () => SETS;

const cell = i => [(i % 4) / 4 + 0.004, (i >> 2) / 2 + 0.008, (i % 4 + 1) / 4 - 0.004, ((i >> 2) + 1) / 2 - 0.008];
const LEAVES = { leaf: cell(0), fir: cell(1), grass: cell(2), reeds: cell(3), frond: cell(4), autumn: cell(5), pine: cell(6), tree: cell(7) };

// cheap value noise
function noise(seed) {
  const R = rng(seed), P = Float32Array.from({ length: 256 }, () => R());
  const h = (x, y) => P[((x * 57 + y * 131) & 255)];
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  return (x, y) => n(x, y) * 0.55 + n(x * 2.1 + 7, y * 2.1) * 0.3 + n(x * 4.3, y * 4.3 + 3) * 0.15;
}
export const mul = (c, k) => { const a = rgb(c); return [a[0] * k, a[1] * k, a[2] * k]; };

// soft additive light shaft
let shaftMat = null;
function shafts(list, color) {
  if (!list.length) return null;
  const pos = [], uv = [], idx = [];
  for (const s of list) {
    const [a, b] = [new THREE.Vector3(...s.a), new THREE.Vector3(...s.b)], d = b.clone().sub(a).normalize();
    const t1 = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0.01)).normalize(), t2 = new THREE.Vector3().crossVectors(d, t1);
    for (let k = 0; k < 3; k++) {
      const ang = k * Math.PI / 3, t = t1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(t2, Math.sin(ang)), o = pos.length / 3;
      for (const [p, w, v, sg] of [[a, s.w, 0, -1], [a, s.w, 0, 1], [b, s.w * 1.6, 1, 1], [b, s.w * 1.6, 1, -1]]) { pos.push(p.x + t.x * w * sg, p.y + t.y * w * sg, p.z + t.z * w * sg); uv.push(sg, v); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uTime: G.uTime, uNoise: G.uNoise }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 uC; uniform float uTime; uniform sampler2D uNoise; varying vec2 vU; varying vec3 vW;
      void main(){ float e=1.-abs(vU.x); e*=e; float f=smoothstep(0.,.15,vU.y)*smoothstep(1.,.4,vU.y);
        float n=texture2D(uNoise,vW.xz*.08+vW.y*.05+uTime*.01).r; float near=smoothstep(1.,6.,length(vW-cameraPosition));
        gl_FragColor=vec4(uC*e*e*f*(.3+n*1.2)*near*.035,1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 4; mesh.userData.own = true; mesh.frustumCulled = false;
  return mesh;
}

const WHITE = new THREE.Color(1, 0.95, 0.9);
export class Site {
  constructor(beat, L, q, ctx) {
    this.b = beat; this.L = L; this.q = q; this.ctx = ctx; this.env = beat.env; this.mood = beat.mood;
    this.M = MOODS[beat.mood] || MOODS.dim; this.set = new Set(beat.set || []);
    this.R = rng(L.seed + ':w'); this.N = noise(L.seed);
    this.B = new Builder({ lite: !!q.lite, bevel: q.detail >= 2 });
    this.kit = KITS[HALL.has(beat.env) ? 'hall' : 'wild'];
    this.det = [0.35, 0.6, 0.85, 1][q.detail] ?? 1;
    this.group = new THREE.Group(); this.emit = []; this.shafts = []; this.live = []; this.ticks = []; this.taken = [];
    this.hw = L.hw; this.z0 = L.z0; this.z1 = L.z1; this.len = L.z1 - L.z0; this.cz = (L.z0 + L.z1) / 2;
    this.lampC = this.M.lamp; this.glowC = this.M.glow; this.light = { mode: 'out' }; this.weather = null;
    this.long = this.len > 60; this.H = 12; this.ground = () => 0; this.bounds = null; this.place = (beat.place || '').toLowerCase();
    this.crowd = [];
  }
  has(k) { return this.set.has(k); }
  n(k) { return Math.max(1, Math.round(k * this.det)); }
  m(name, x, y, z, ry = 0, s = 1, o) {
    if (name === 'statue') { if ((Math.round(x * 3 + z) & 1) && !o?.saint) name = 'statue2'; o = { ...o, double: true }; }
    this.B.model(SETS[name] || BEASTS[name], x, y, z, ry, s, o);
  }
  p(name, x, y, z, ry = 0, s = 1, tint, o) { this.B.prop(this.kit, name, x, y, z, ry, s, tint, o); }
  lamp(x, y, z, c = this.lampC, p = 20, r = 14, o) { const l = this.B.lamp(x, y, z, c, p * 1.2, r, o); l.c.lerp(WHITE, 0.3); return l; }
  fx(k, x, y, z, o = {}) { this.emit.push({ k, x, y, z, rate: 8, s: 1, ...o }); }
  face(x, z) { return Math.atan2(-x, this.cz - z); }
  // distance outside the play area
  out(x, z) { if (this.L.round) return Math.max(0, Math.hypot(x, z) - this.hw); return Math.hypot(Math.max(0, Math.abs(x) - this.hw), Math.max(0, this.z0 - z, z - this.z1)); }
  free(x, z, r) { return this.taken.every(t => Math.hypot(t[0] - x, t[1] - z) > t[2] + r); }
  claim(x, z, r) { this.taken.push([x, z, r]); }
  // a point in a band around the play area, avoiding the camera side
  around(d0, d1, r = 1, back = false) {
    for (let i = 0; i < 12; i++) {
      const d = this.R.range(d0, d1); let x, z;
      if (this.L.round) { const a = this.R.range(0, 6.283); x = Math.sin(a) * (this.hw + d); z = Math.cos(a) * (this.hw + d); if (!back && z > this.hw * 0.6 && d < 10) continue; }
      else {
        const per = this.len * 2 + this.hw * 2, u = this.R() * (per + (back ? this.hw * 2 : 0));
        if (u < this.len) { x = -this.hw - d; z = this.z1 - u; } else if (u < this.len * 2) { x = this.hw + d; z = this.z1 - (u - this.len); }
        else if (u < per) { x = this.R.range(-this.hw - d, this.hw + d); z = this.z0 - d; } else { x = this.R.range(-this.hw, this.hw); z = this.z1 + d + 12; }
      }
      if (this.free(x, z, r)) { this.claim(x, z, r); return [x, z]; }
    }
    return null;
  }
  scatter(n, d0, d1, r, fn, back) { for (let i = 0, k = this.n(n); i < k; i++) { const p = this.around(d0, d1, r, back); if (p) fn(p[0], this.ground(p[0], p[1]), p[1], i); } }
  // along both sides
  sides(step, off, fn, z0 = this.z0, z1 = this.z1) { let i = 0; for (let z = z1 - step / 2; z > z0; z -= step, i++) for (const s of [-1, 1]) fn(s * (this.hw + off), z, s, i); }

  // ---------------------------------------------------------- shared pieces
  brazier(x, z, c) { this.m('brazier', x, 0, z); this.fx('fire', x, 1.1, z, { rate: 16, s: 0.8, c: c && mul(c, 3) }); this.lamp(x, 2.2, z, c || 0xff8a3a, 22, 14, { flick: 1 }); }
  candles(x, z, y = 0) { this.m('candlepile', x, y, z, this.R() * 6, 1.3); this.lamp(x, y + 1, z, 0xffa850, 6, 7, { flick: 1 }); }
  fire(x, z, s = 1.5, y = 0) { this.fx('fire', x, y, z, { rate: 22, s: s * 1.2 }); this.lamp(x, y + 2, z, 0xff6a20, 40 * s, 18, { flick: 1 }); }
  crate(x, z, s = 1, ry = this.R() * 6) {
    const B = this.B; B.push(x, 0, z, ry, s);
    if (this.kit.models.chestw && !this.tech) {
      for (const [cx, cy, cz, r] of [[0, 0, -0.28, 0], [0.05, 0, 0.28, 0.06], [-0.05, 0.46, 0, 1.4]]) this.p('chestw', cx, cy, cz, r, 1.05);
    } else if (this.tech) { B.mat('plate', 0x8a9078).cbox(0, 0, 0, 1.4, 1.1, 1.1, 0.06); B.plain(0x2a2a2a, { metal: 0.7, rough: 0.4 }); for (const k of [-0.5, 0.5]) B.blk(k, 0, 0, 0.1, 1.13, 1.14); B.plain(0xb08a20).blk(0, 0.5, 0.555, 0.5, 0.15, 0.02); }
    else { B.mat('planks', 0xc0a888).blk(0, 0, 0, 1.2, 1.2, 1.2); B.mat('wood', 0x806048); for (const a of [-1, 1]) for (const b of [-1, 1]) B.blk(a * 0.58, 0, b * 0.58, 0.1, 1.22, 0.1); B.blk(0, 1.18, 0, 1.26, 0.06, 1.26); }
    B.pop();
  }
  crates(x, z, r, tall) {
    const s = Math.min(r * 1.05, 1.25); this.crate(x, z, s);
    if (tall || this.R.chance(0.4)) { this.B.push(x, 1.1 * s, z); this.crate(0.1, 0, s * 0.75); this.B.pop(); }
    this.p(this.tech ? 'drum' : 'barrel', x + r * 0.9, 0, z + 0.3, 1, 1.1);
  }
  rock(x, y, z, s, tint = 0xffffff) {
    if (!this.kit.models.rockA) return this.m('rubble', x, y, z, this.R() * 6, s);
    const k = this.R.pick(['rockC', 'rockD', 'rockC', 'rockB', 'rockA']), ry = this.R() * 6;
    if (k === 'rockC') this.p(k, x, y - 0.15 * s, z, ry, s * 1.1, tint);
    else if (k === 'rockD') this.p(k, x, y - 0.15 * s, z, ry, s * 0.7, tint);
    else this.p(k, x, y - 0.1 * s, z, ry, s, tint, { sy: s * 1.5 });
  }
  // A distant rock face about `w` metres across.
  crag(x, y, z, w, tint, i = 0) {
    if (i % 3 === 2) this.p('cliff', x, y - 2, z, this.face(x, z), w / 5, tint);
    else this.p('crag', x, y - w * 0.04, z, this.face(x, z) + this.R.range(-0.5, 0.5), w / 20, tint, { sy: w / 20 * this.R.range(1.3, 2) });
  }
  // Pebbles and chips scattered over open ground.
  grit(n, tint = 0xffffff) {
    if (!this.kit.models.rockC || this.det < 0.5) return;
    for (let i = 0, k = this.n(n * (this.long ? 2 : 1)); i < k; i++) {
      const x = this.R.range(-this.hw - 6, this.hw + 6), z = this.R.range(this.z0 - 6, this.z1 + 4);
      if (this.N(x * 0.2 + 3, z * 0.2) < 0.52) continue;
      const s = this.R.range(0.5, 1.1) * (this.out(x, z) > 0 ? 1.6 : 1); this.B.cast = false;
      this.m('pebbles', x, this.ground(x, z) - 0.02, z, this.R() * 6, s, { mul: tint, snow: this.B.snow ? 0.3 : 0 }); this.B.cast = true;
    }
  }
  tree(x, y, z, s = 1, kind = 'leaf', tint = 0xffffff) {
    const B = this.B, ry = this.R() * 6, c = Math.cos(ry), sn = Math.sin(ry);
    this.m('trunk', x, y, z, ry, s);
    const per = this.det < 0.5 ? 1 : this.det < 0.8 ? 2 : 3;
    for (const k in SETS.trunk.marks) {
      const [mx, my, mz] = SETS.trunk.marks[k];
      for (let i = 0; i < per; i++) {
        const lx = mx * s + this.R.range(-0.8, 0.8) * s, lz = mz * s + this.R.range(-0.8, 0.8) * s, w = 3.4 * s;
        const wx = x + lx * c + lz * sn, wz = z - lx * sn + lz * c, l = Math.hypot(wx - x, wz - z) || 1;
        B.card(LEAF, LEAVES[kind], wx, y + my * s - w * 0.5 + this.R.range(-0.5, 0.5), wz, w, w, this.R() * 6, { tint: mul(tint, this.R.range(0.75, 1.1)), sway: 0.6, lean: this.R.range(-1, 1), nrm: [(wx - x) / l * 0.7, 0.7, (wz - z) / l * 0.7], ao0: 0.5 });
      }
    }
  }
  // Crossed boulders that fill a cover obstacle's footprint, about `h` metres tall.
  boulder(o, h, tint = 0xffffff, k = 1) {
    const w = o.r * 2.1 * k;
    if (o.v % 2 < 1 && h <= 2) { const s = w / 1.6; this.p('rockC', o.x, -0.1, o.z, o.v, s, tint, { sy: Math.min(h / 0.95, s * 1.3) }); }
    else { const s = w / 2.6; this.p('rockD', o.x, -0.12, o.z, o.v, s, tint, { sy: Math.min(h / 1.4, s * 1.6) }); }
    this.p('rockA', o.x + Math.sin(o.v) * o.r * 0.8, -0.05, o.z + Math.cos(o.v) * o.r * 0.8, o.v * 2, 0.6 * k, tint, { sy: 0.9 });
  }
  // A leaning slab of alien stone.
  slab(o, h, glow, tint = 0x9a968c) {
    const B = this.B, r = o.r * 0.95, lean = ((o.v % 7) - 3) * 0.04;
    B.push(o.x, 0, o.z, o.v, 1, lean, lean * 0.7);
    B.mat('xeno', tint, { size: [3, 3] }).lathe(0, -0.2, 0, [[r, 0], [r * 0.92, h * 0.6], [r * 0.7, h + 0.1], [r * 0.3, h + 0.35], [0, h + 0.3]], 5, { flat: true, sz: 0.8 });
    B.glow(glow, 1.6).lathe(0, h * 0.45, 0, [[r * 0.955, 0], [r * 0.95, 0.07]], 5, { flat: true, sz: 0.8 });
    B.pop();
  }
  // Dense undergrowth around a boulder: hides a person without hiding the field from the camera.
  thicket(o, kind = 'leaf', tint = 0xffffff) {
    this.boulder(o, 1.5, 0x909088, 0.8);
    const n = this.det < 0.5 ? 5 : 10;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + o.v, dx = Math.sin(a), dz = Math.cos(a), w = 2.1 + (i % 3) * 0.25;
      this.B.card(LEAF, LEAVES[kind], o.x + dx * o.r * 0.65, -0.35 + (i % 2) * 0.55, o.z + dz * o.r * 0.65, w, w, a, { tint: mul(tint, 0.7 + (i % 3) * 0.15), sway: 0.3, nrm: [dx * 0.6, 0.8, dz * 0.6], ao0: 0.4 });
    }
    for (let i = 0; i < 2; i++) this.B.card(LEAF, LEAVES[kind], o.x, 0.9, o.z, 2.2, 1.6, o.v + i * 1.57, { tint, sway: 0.3, nrm: [0, 1, 0] });
  }
  pine(x, y, z, s = 1) {
    const B = this.B, h = 11 * s, sn = B.snow; B.snow = sn * 0.35;
    B.mat('bark', 0x8a7a70).cyl(x, y - 0.3, z, 0.35 * s, h * 0.8, 6, 0.08 * s, false);
    const tiers = this.det < 0.5 ? 5 : 8;
    for (let i = 0; i < tiers; i++) {
      const u = i / tiers, w = (1 - u * 0.8) * 3.6 * s, yy = y + h * (0.2 + u * 0.75);
      for (let k = 0; k < 4; k++) {
        const a = k * 1.571 + i * 0.7, dx = Math.sin(a), dz = Math.cos(a);
        // a drooping bough: card anchored at the trunk leaning outward
        B.card(LEAF, LEAVES.fir, x + dx * 0.1, yy + 0.6 * s, z + dz * 0.1, w * 0.9, -w * 0.35, a, { lean: w, sway: 0.4, nrm: [dx * 0.6, 0.8, dz * 0.6], tint: mul(0xffffff, 0.7 + u * 0.4) });
        B.card(LEAF, LEAVES.fir, x + dx * w * 0.45, yy - w * 0.4, z + dz * w * 0.45, w * 0.8, w * 0.8, a + 1.57, { sway: 0.4, nrm: [dx * 0.7, 0.6, dz * 0.7], tint: mul(0xffffff, 0.6 + u * 0.4) });
      }
    }
    B.snow = sn;
  }
  farTree(x, y, z, s, kind = 'tree', tint = 0xffffff) {
    const h = 12 * s, w = kind === 'pine' ? h * 0.8 : h;
    const sn = this.B.snow; this.B.snow = sn * 0.3;
    for (let i = 0; i < 2; i++) this.B.card(LEAF, LEAVES[kind], x, y - 0.5, z, w, h, i * 1.57 + x, { tint, sway: 0.3, nrm: [0, 1, 0.3] });
    this.B.snow = sn;
  }
  tufts(n, kind = 'grass', h = 0.7, tint = 0xffffff, inside = true) {
    const B = this.B, k = this.n(n * (this.long ? 2.5 : 1));
    for (let i = 0; i < k; i++) {
      const x = this.R.range(-this.hw - 10, this.hw + 10), z = this.R.range(this.z0 - 10, this.z1 + 6), o = this.out(x, z);
      if (!inside && o <= 0) continue;
      if (o <= 0 && this.N(x * 0.15, z * 0.15) < 0.5) continue;
      const s = h * this.R.range(0.6, 1.4) * (o > 0 ? 1.4 : 0.8), y = this.ground(x, z) - 0.05, a = this.R() * 3;
      const t = mul(tint, this.R.range(0.7, 1.15));
      B.card(LEAF, LEAVES[kind], x, y, z, s * 1.3, s, a, { tint: t }); B.card(LEAF, LEAVES[kind], x, y, z, s * 1.3, s, a + 1.57, { tint: t });
    }
  }
  // rolling ground, flat inside the play area
  terrain(mat, tint, { amp = 8, freq = 0.03, edge = 14, far = 260, shape, col, size, alt, drift } = {}) {
    const N = this.N;
    this.ground = this.bed = (x, z) => {
      const o = this.out(x, z); if (o <= 0.5) return 0;
      const k = smooth((o - 0.5) / edge);
      let h = (N(x * freq, z * freq) - 0.3) * amp * k + Math.max(0, o - 40) * 0.12 * N(x * 0.01 + 5, z * 0.01);
      if (shape) h = shape(x, z, h, o, k);
      return h;
    };
    const B = this.B, sn = B.snow; B.cast = false; if (mat === 'snow') B.snow = 0; B.mat(mat, tint, size || alt || drift ? { ...(size && { size: [size, size] }), ...(alt && { alt }), ...(drift && { drift }) } : undefined);
    const colFn = (x, y, z, c) => { const v = 0.75 + 0.5 * N(x * 0.08 + 9, z * 0.08); return col ? col(x, y, z, c, v) : [c[0] * v, c[1] * v, c[2] * v]; };
    const pad = 30, x0 = -this.hw - pad, x1 = this.hw + pad, z0 = this.z0 - pad, z1 = this.z1 + pad;
    const n = this.det < 0.5 ? 32 : 64;
    B.terrain(x0, z0, x1, z1, n, this.ground, colFn);
    // outer frame sharing the inner edge
    const F = far, Zf = z0 - far, Zb = z1 + 120, k = 24;
    B.terrain(-F, Zf, F, z0, k, this.ground, colFn); B.terrain(-F, z1, F, Zb, 12, this.ground, colFn);
    B.terrain(-F, z0, x0, z1, 16, this.ground, colFn); B.terrain(x1, z0, F, z1, 16, this.ground, colFn);
    // skirts hide cracks between resolutions
    const skirt = (ax, az, bx, bz) => { for (let i = 0; i < 32; i++) { const P = t => { const x = ax + (bx - ax) * t, z = az + (bz - az) * t; return [x, this.ground(x, z), z]; }; const a = P(i / 32), b = P((i + 1) / 32), c = [b[0], b[1] - 6, b[2]], d = [a[0], a[1] - 6, a[2]]; B.face(d, c, b, a); B.face(c, d, a, b); } };
    skirt(x0, z0, x1, z0); skirt(x0, z1, x1, z1); skirt(x0, z0, x0, z1); skirt(x1, z0, x1, z1);
    B.cast = true; B.snow = sn;
  }
  liquid(x0, z0, x1, z1, y, o) {
    (this.pools ||= []).push([x0, z0, x1, z1, y]);
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, liquidMat(o)); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; m.userData.own = true; this.group.add(m); return m;
  }
  live3d(look, x, y, z, yaw, o = {}) { const b = new Beast(look); b.update(0, { x, y, z, yaw }); this.group.add(b.root); this.live.push({ b, x, y, z, yaw, ...o }); return b; }

  // ---------------------------------------------------------- interiors
  // Shell around the play area. Leaves room behind the player for the camera.
  room({ floor, wall, ceil, ft = 0xffffff, wt = 0xffffff, ct = 0x808080, H = 10, side = 3, back = 4, front = 13, fo, wo, open = false, noCeil = false }) {
    const B = this.B, X = this.hw + side, Z0 = this.z0 - back, Z1 = this.z1 + front;
    Object.assign(this, { X, Z0, Z1, H }); this.bounds = { x: X - 0.6, z0: Z0 + 0.6, z1: Z1 - 0.6, h: H - 0.5 };
    B.seg = this.det < 0.5 ? 0 : 2.5; B.cast = false;
    B.mat(floor, ft, fo).floor(-X, Z0, X, Z1, 0, this.det < 0.5 ? 6 : 2);
    B.mat(wall, wt, wo);
    B.face([-X, 0, Z1], [-X, 0, Z0], [-X, H, Z0], [-X, H, Z1], 0, [-Z1, 0]);
    B.face([X, 0, Z0], [X, 0, Z1], [X, H, Z1], [X, H, Z0], 0, [Z0, 0]);
    if (!open) B.face([-X, 0, Z0], [X, 0, Z0], [X, H, Z0], [-X, H, Z0], 0, [-X, 0]);
    B.face([X, 0, Z1], [-X, 0, Z1], [-X, H, Z1], [X, H, Z1]);
    if (!noCeil) B.mat(ceil || wall, ct).ceil(-X, Z0, X, Z1, H, 4);
    B.seg = 0; B.cast = true;
    return this;
  }
  // iterate wall bays; fn runs in a frame where the wall is at z=0 facing +z
  bays(w, fn, { back = true, sides = true } = {}) {
    const B = this.B;
    if (sides) { const n = Math.max(1, Math.round((this.Z1 - this.Z0) / w)), bw = (this.Z1 - this.Z0) / n; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const z = this.Z0 + (i + 0.5) * bw; B.at(s * this.X, 0, z, -s * Math.PI / 2, () => fn(bw, i, s, z)); } }
    if (back) { const n = Math.max(1, Math.round(this.X * 2 / w)), bw = this.X * 2 / n; for (let i = 0; i < n; i++) { const x = -this.X + (i + 0.5) * bw; B.at(x, 0, this.Z0, 0, () => fn(bw, i, 0, x)); } }
  }
  window(w, h, y, { glass = 'glass', tint = 0xffffff, frame = 'ashlar', ft = 0xaaaaaa, pointed = true, glow = 1.6, shaft = true, sc } = {}) {
    const B = this.B, cast = B.cast; B.cast = false;
    B.push(0, y, 0.15);
    const { arc } = B.mat(frame, ft).archWall(w + 0.8, h + 0.4, 0.5, w, h, { pointed, n: 6 });
    B.blk(0, -0.25, 0.1, w + 1.2, 0.25, 0.8);
    if (glass === 'glass') B.mat('glass', tint, { glow, size: [w, h], macro: 0 }); else B.mat('pane', glass, { glow: glow * 1.25, size: [w, h], macro: 0 });
    const poly = [[-w / 2, 0], [w / 2, 0], ...arc.slice().reverse()];
    const c = B.v(0, h * 0.4, -0.1, 0, 0, 1, w / 2, h * 0.4), ids = poly.map(([px, py]) => B.v(px, py, -0.1, 0, 0, 1, px + w / 2, py));
    for (let i = 0; i < ids.length; i++) B.tri(c, ids[i], ids[(i + 1) % ids.length]);
    if (glass !== 'glass') { B.plain(0x151515, { metal: 0.6 }); B.blk(0, 0, 0, 0.08, h, 0.08); for (let k = 1; k < 4; k++) B.blk(0, h * k / 4.5, 0, w, 0.08, 0.08); }
    B.pop(); B.cast = cast;
    if (shaft && this.det > 0.5) {
      const a = new THREE.Vector3(0, y + h * 0.6, 0.3).applyMatrix4(B.M), b = new THREE.Vector3(0, 0, y + h * 0.5).applyMatrix4(B.M);
      this.shafts.push({ a: a.toArray(), b: b.toArray(), w: w * 0.45 }); if (sc) this.shaftC = sc;
    }
  }
  rug(x0, z0, x1, z1, c = 0x6a1414) {
    const B = this.B, r = v => Math.round(v * 10) / 10; B.cast = false;
    B.mat('velvet', mul(c, 0.9), { size: [1.6, 1.6], rug: [r((x1 - x0) / 2), r((z1 - z0) / 2), r((x0 + x1) / 2), r((z0 + z1) / 2)] }).floor(x0, z0, x1, z1, 0.015, 3);
    B.cast = true;
  }
  // Hanging lights stay at the far end of a playable room, out of the follow camera's way.
  hang(step, fn) {
    if (this.L.kind === 'stage') { for (let z = this.z1 - 4; z > this.z0; z -= step) fn(0, z); return; }
    if (this.long) { for (let z = this.z1 - 4; z > this.z0; z -= step) this.lamp(0, 5, z, this.lampC, 26, 16); return; }
    for (const s of [-1, 1]) fn(s * this.hw * 0.55, this.z0 + 0.5);
    for (let z = this.z1 - 2; z > this.z0 + 5; z -= step) this.lamp(0, 5.5, z, this.lampC, 30, 20);
  }
  chandelier(x, y, z) {
    this.p('chandelier', x, y, z, 0, 2.6);
    this.B.plain(0x222222, { metal: 0.8 }).beam([x, y + 2.2, z], [x, this.H, z], 0.03, 4);
    for (let i = 0; i < 6; i++) { const a = i * 1.047; this.B.glow(0xffc070, 5).blk(x + Math.sin(a) * 0.6, y + 0.9, z + Math.cos(a) * 0.6, 0.08, 0.14, 0.08); }
    this.lamp(x, y - 0.3, z, this.lampC, 30, 18);
  }
  hangLamp(x, y, z, c = this.lampC) {
    this.p('lamp', x, y, z, 0, 1.6); this.B.plain(0x111111).beam([x, y + 2, z], [x, this.H, z], 0.02, 4);
    this.B.glow(c, 6).cyl(x, y - 0.02, z, 0.3, 0.06, 10); this.B.glow(c, 6).box(x - 0.25, y - 0.05, z - 0.25, x + 0.25, y, z + 0.25, '');
    this.lamp(x, y - 0.6, z, c, 28, 16);
  }
  vault(step, mat, tint) {
    // transverse ribs
    const B = this.B; B.cast = false; B.mat(mat, tint);
    for (let z = this.Z0 + step; z < this.Z1; z += step) {
      const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12 * 2 - 1; pts.push([u * this.X, this.H - 0.3 - (1 - Math.sqrt(Math.max(0, 1 - u * u))) * this.H * 0.35, z]); }
      B.tube(pts, 0.35, 6);
    }
    B.cast = true;
  }
  // a facade for streets
  house(x, z, ry, w, h, d, o = {}) {
    const B = this.B, R = this.R, mat = o.mat || R.pick(['ashlar', 'brick', 'plaster', 'blocks']), tint = o.tint || mul(0xffffff, R.range(0.7, 1.05));
    B.push(x, 0, z, ry);
    B.mat(mat, tint).box(-w / 2, 0, -d, w / 2, h, 0);
    const trim = o.trim || 'ashlar';
    B.mat(trim, 0x9a948c).box(-w / 2 - 0.1, h - 0.5, -d, w / 2 + 0.1, h, 0.4, '');
    B.box(-w / 2, 0, 0, w / 2, 0.8, 0.15);
    const floors = Math.max(1, Math.floor((h - 1) / 3.6)), cols = Math.max(1, Math.floor(w / 3));
    const lit = this.M.dark ? 0.35 : 0.08;
    for (let f = 0; f < floors; f++) {
      const y = 1.2 + f * 3.6;
      if (f) B.mat(trim, 0x8a847c).box(-w / 2, y - 0.6, 0, w / 2, y - 0.4, 0.2, '');
      for (let c = 0; c < cols; c++) {
        const cx = (c - (cols - 1) / 2) * (w / cols);
        if (f === 0 && c === (cols >> 1)) { B.mat('wood', 0x6a5040).blk(cx, 0, 0.05, 1.6, 2.8, 0.2); B.mat(trim, 0x9a948c).blk(cx, 2.8, 0.15, 2.2, 0.35, 0.4); continue; }
        const on = R.chance(lit);
        if (on) B.glow(o.win || R.pick([0xffb060, 0xffc880, 0xff9040]), R.range(0.4, 1.3)); else B.plain(0x10151c, { metal: 0.6, rough: 0.15 });
        B.blk(cx, y, 0.02, 1.2, 2, 0.06);
        if (this.det > 0.5) {
          B.mat(trim, 0x8a847c).blk(cx, y - 0.15, 0.12, 1.6, 0.15, 0.3).blk(cx, y + 2, 0.1, 1.5, 0.25, 0.25);
          B.plain(0x1a1612).blk(cx, y, 0.07, 0.06, 2, 0.05).blk(cx, y + 1.2, 0.07, 1.2, 0.06, 0.05);
        }
      }
    }
    if (o.roof !== false) { B.mat('slate', 0x8a8a90); B.push(0, h, -d / 2, Math.PI / 2); B.extrude([[-d / 2 - 0.4, 0], [d / 2 + 0.4, 0], [0, d * 0.45]], -w / 2, w / 2); B.pop(); }
    if (this.det > 0.5) this.skylineDetail(w, h, d, mat, trim, o.roof !== false, x * 7.1 + z * 3.3);
    B.pop();
  }
  // Breaks up a building's outline: chimneys, finials, dormers, aerials, tanks and drainpipes.
  skylineDetail(w, h, d, mat, trim, roofed, seed) {
    const B = this.B, R = rng(Math.round(seed * 100) >>> 0), cast = B.cast, ridge = h + d * 0.45, iron = () => B.plain(0x1e1e20, { metal: 0.8, rough: 0.5 });
    B.cast = false;
    if (roofed) {
      B.mat('brick', 0x8a8078);
      for (let i = 0, n = R.int(1, 3); i < n; i++) { const cx = R.range(-w * 0.4, w * 0.4), cz = -d * R.range(0.3, 0.7), top = ridge + R.range(0.6, 2); B.blk(cx, h, cz, 0.9, top - h, 1.2).blk(cx, top, cz, 1.1, 0.2, 1.4); for (const k of [-0.25, 0.25]) B.cyl(cx, top + 0.2, cz + k, 0.14, 0.5, 6, 0.11); }
      iron(); for (const s of [-1, 1]) B.lathe(s * (w / 2 - 0.1), ridge - 0.2, -d / 2, [[0.12, 0], [0.05, 0.6], [0.14, 0.8], [0, 2]], 6);
      if (w > 9 && R() < 0.6) { const cx = R.range(-w * 0.2, w * 0.2); B.mat(mat, 0x9a948c).blk(cx, h + 0.6, -1.6, 1.8, 1.8, 1.6); B.mat('slate', 0x8a8a90); B.push(cx, h + 2.4, -1.6); B.extrude([[-1.1, 0], [1.1, 0], [0, 1]], -0.9, 0.9); B.pop(); B.plain(0x10151c, { metal: 0.6, rough: 0.15 }).blk(cx, h + 1, -0.79, 0.9, 1.1, 0.04); }
    } else if (trim === 'rust') {
      iron(); for (let i = 0; i < 2; i++) { const cx = R.range(-w * 0.4, w * 0.4), cz = -R.range(1, 5), t = R.range(3, 7); B.cyl(cx, h, cz, 0.05, t, 4); for (let k = 1; k < 4; k++) B.blk(cx, h + t - k * 0.5, cz, 1.4 - k * 0.3, 0.04, 0.04); }
      if (R() < 0.6) { const cx = R.range(-w * 0.25, w * 0.25); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.blk(cx + a * 0.8, h, -4 + b * 0.8, 0.1, 1.5, 0.1); B.mat('rust', 0x8a8a8a).lathe(cx, h + 1.5, -4, [[1.3, 0], [1.3, 2.2], [0, 3]], 10); }
      B.mat('corr', 0x8a8a8a).blk(R.range(-w * 0.3, w * 0.3), h, -1.5, 1.6, 1.1, 1.2);
    } else {
      B.mat(trim, 0xa09a90); const n = Math.max(2, Math.round(w / 1.6));
      for (let i = 0; i <= n; i++) { const cx = -w / 2 + i * w / n; if (i % 3 === 0) B.lathe(cx, h, 0.1, [[0.3, 0], [0.3, 0.6], [0.18, 0.8], [0, 2.6]], 4, { flat: true, a0: 0.785 }); else B.blk(cx, h, 0.1, 0.7, 0.7, 0.4); }
    }
    if (trim !== 'marble') { iron(); B.cyl(w / 2 - 0.25, 0.8, 0.12, 0.07, h - 1.3, 6); }
    B.cast = cast;
  }
  // A country seat: a long front with a portico, corner towers and chimneys.
  estate(x, z, w = 36) {
    const B = this.B, o = { mat: 'ashlar', tint: 0xc8bca8, trim: 'marble' };
    this.house(x, z, 0, w, 12, 12, o);
    for (const s of [-1, 1]) {
      this.house(x + s * (w / 2 + 3), z + 3, 0, 8, 16, 10, o);
      B.mat('slate', 0x70747c).lathe(x + s * (w / 2 + 3), 16, z - 2, [[6.2, 0], [3, 4], [0, 11]], 4, { flat: true, a0: Math.PI / 4 });
      B.mat('brick', 0x9a8a80); for (const k of [0.2, 0.36]) B.blk(x + s * w * k, 13, z - 6, 1.4, 7, 1.2);
    }
    B.mat('marble', 0xc8c0b0);
    for (let i = 0; i < 3; i++) B.box(x - 6 + i * 0.4, -2, z, x + 6 - i * 0.4, 0.3 + i * 0.3, z + 5 - i * 0.5);
    for (let i = 0; i < 6; i++) B.cyl(x - 4.5 + i * 1.8, 0.9, z + 3.4, 0.38, 8, 12, 0.32);
    B.box(x - 5.4, 8.9, z, x + 5.4, 9.9, z + 4, ''); B.push(x, 9.9, z + 2); B.extrude([[-5.6, 0], [5.6, 0], [0, 3]], -2.1, 2.1); B.pop();
    this.m('aquila', x, 11, z + 4.2, 0, 0.8);
    B.mat('ashlar', 0xb0a898).lathe(x, 15, z - 6, [[4, 0], [4, 4]], 12); B.mat('slate', 0x5a7a70).lathe(x, 19, z - 6, [[4.3, 0], [3.8, 2], [2.2, 3.8], [0.4, 4.6], [0, 8]], 12);
    B.mat('ashlar', 0xa09890).box(x - w / 2 - 8, -4, z - 14, x + w / 2 + 8, 0.2, z + 6);
    if (this.M.dark || this.mood === 'dusk') this.lamp(x, 6, z + 6, 0xffc080, 40, 20);
  }
  skyline(n = 18, kind = 'spire', r0 = 90, r1 = 220, s = 1) {
    this.B.cast = false;
    for (let i = 0; i < this.n(n); i++) {
      const a = this.R.range(-2.2, 2.2) + Math.PI, r = this.R.range(r0, r1), k = kind === 'mix' ? this.R.pick(['spire', 'hab']) : kind;
      this.m(k, Math.sin(a) * r, -5, this.cz + Math.cos(a) * r - (this.long ? 30 : 0), this.R() * 6, s * this.R.range(0.8, 1.8), { emit: this.M.dark ? 1 : 0.3 });
    }
    this.B.cast = true;
  }
  street(o = {}) {
    const gap = o.gap ?? 4;
    for (const s of [-1, 1]) for (let z = this.z1 + 20; z > this.z0 - 10;) {
      const w = this.R.range(8, 14); this.house(s * (this.hw + gap + this.R.range(0, 1.5)), z - w / 2, -s * Math.PI / 2, w, this.R.range(o.h0 || 9, o.h1 || 18), 10, o); z -= w + (o.alley ? this.R.range(0, o.alley) : 0);
    }
    if (!this.noBack) for (let x = -this.hw - 14; x < this.hw + 14;) { const w = this.R.range(9, 14); this.house(x + w / 2, this.z0 - (o.back ?? 8), 0, w, this.R.range(o.h0 || 10, (o.h1 || 18) + 6), 10, o); x += w; }
  }
}

// ------------------------------------------------------------------ the places
const ENV = {
  cathedral(S) {
    const B = S.B, big = S.has('pylon') || S.has('cutter') || S.has('titanhead') || S.has('gate');
    S.light = { mode: 'in', probe: 'hall', pow: 1.8, el: 0.8 };
    S.room({ floor: 'marble', ft: 0xb0a898, wall: 'ashlar', wt: 0xb8b0a4, ceil: 'blocks', ct: 0x706860, H: 24, side: 6, back: big ? 16 : 7 });
    S.rug(-1.8, S.Z0 + 2, 1.8, S.Z1);
    const gt = S.mood === 'red' ? 0xff8060 : S.mood === 'green' ? 0x80ffa0 : S.mood === 'warp' ? 0xd090ff : S.mood === 'cold' ? 0x90b0ff : 0xffffff;
    S.bays(8, (w, i, s) => {
      S.window(3.2, 11, 6, { tint: gt, glow: S.M.dark > 0.8 ? 0.7 : 1.8, sc: S.mood === 'gold' || S.mood === 'day' ? 0xffd8a0 : S.glowC });
      B.mat('ashlar', 0xa09890).blk(-w / 2, 0, 0.4, 1.2, S.H, 0.8);
      if (S.det > 0.5) { B.blk(-w / 2, 0, 0.5, 1.6, 1.6, 1).blk(-w / 2, 1.6, 0.45, 1.4, 0.3, 0.9).blk(-w / 2, 12, 0.5, 1.6, 0.5, 1); for (const k of [-0.45, 0.45]) B.cyl(-w / 2 + k, 1.9, 0.85, 0.16, 10.1, 8); B.lathe(-w / 2, 12.5, 1, [[0.3, 0], [0.3, 1.2], [0, 3.4]], 4, { flat: true, a0: 0.785 }); }
      B.mat('blocks', 0x807870).box(-w / 2, 0, 0, w / 2, 1.2, 0.25);
      if (s && i % 2 === 0) S.m('banner', -w / 2, 13, 1.2, 0, 1.6, { tint: 0x8a1414, double: true });
    });
    S.sides(8, 2.5, (x, z, s, i) => {
      S.m('pillar', x, 0, z, 0, 1.3, { sy: 3 });
      if (z < S.z1 + 4) { if (i % 2) S.brazier(x - s * 1.8, z); else if (S.det > 0.5) S.m('statue', x, 0, z + 4, -s * 1.57, 0.9); }
    }, S.Z0 + 2, S.Z1 - 2);
    S.vault(8, 'ashlar', 0x908880);
    if (!big) {
      B.mat('marble', 0x9a9488); for (let i = 0; i < 3; i++) B.box(-6 + i, 0, S.Z0, 6 - i, 0.3 * (i + 1), S.z0 - 1 - i * 1.2);
      if (!S.has('throne') && !S.has('aquila')) { S.m('altar', 0, 0.9, S.Z0 + 3, 0, 1.4); S.m('aquila', 0, 9, S.Z0 + 0.6, 0, 3); }
      S.lamp(0, 6, S.Z0 + 5, S.lampC, 60, 22);
      for (const s of [-1, 1]) { S.m('candelabra', s * 4, 0.9, S.Z0 + 3, 0, 1.5); S.candles(s * 7, S.z0 - 1.5); }
    }
    S.cover = o => o.tall ? S.m('pillar', o.x, 0, o.z, 0, o.r * 1.1, { sy: 3 }) : o.v % 2 ? (B.mat('marble', 0xa09888).cbox(o.x, 0, o.z, o.r * 1.5, 1.1, o.r * 1.5, 0.08), S.m('candelabra', o.x, 1.1, o.z)) : S.m('ruinpillar', o.x, 0, o.z, o.v, o.r * 1.2, { sy: o.r * 0.7 });
    S.weather = { k: 'mote', rate: 10, c: [1.2, 1, 0.7] };
  },

  tomb(S) {
    const B = S.B, big = S.has('pylon');
    S.light = { mode: 'in', pow: 1.3, fogK: 1.1, base: S.mood === 'green' ? [0.5, 0.56, 0.52] : undefined, key: S.mood === 'green' ? [0.85, 1, 0.9] : undefined };
    S.room({ floor: 'flag', ft: 0x9a948c, wall: 'blocks', wt: 0x8a847c, ceil: 'blocks', ct: 0x504c48, H: big ? 26 : 11, side: 3, back: big ? 10 : 4 });
    S.bays(6, (w, i, s) => {
      B.push(0, 0, 0.5); B.mat('blocks', 0x9a948a).archWall(w, S.H, 1, w - 2, 6, { n: 5 }); B.pop();
      B.plain(0x050505).box(-w / 2 + 1, 0, 0.02, w / 2 - 1, 6, 0.05);
      if (s) { if (i % 2) S.m('sarcophagus', 0, 0, 1.6, 1.57, 0.9); else { S.m('candlepile', 0, 0, 1.3, i, 1.6); S.lamp(0, 1.5, 2, S.lampC, 14, 11, { flick: 1 }); } }
      else if (i % 2 === 0) S.m('statue', 0, 0, 1.2, 0, 0.9, { mul: 0x8a8a8a });
    });
    S.vault(6, 'blocks', 0x807a72);
    S.sides(10, 1, (x, z, s, i) => S.brazier(x, z, S.mood === 'dim' || S.mood === 'fire' || (S.mood === 'green' && i % 2) ? undefined : S.glowC));
    for (let i = 0; i < S.n(8); i++) { const p = S.around(0.5, 2.5, 1); if (p) S.m('rubble', p[0], 0, p[1], i, 0.8); }
    S.cover = o => o.tall ? B.mat('blocks', 0x9a948a).cbox(o.x, 0, o.z, o.r * 1.6, 4, o.r * 1.6, 0.15) : o.v % 2 ? S.m('sarcophagus', o.x, 0, o.z, o.v, 1) : S.m('ruinpillar', o.x, 0, o.z, o.v, o.r * 1.2, { sy: 0.8 });
    S.weather = { k: 'mote', rate: 8, c: mul(S.glowC, 1.2) };
    if (!big && !S.has('altar')) { S.m('statue', 0, 0, S.Z0 + 1.5, 0, 1.6, { mul: 0x9a9a9a }); S.lamp(0, 5, S.Z0 + 5, S.lampC, 40, 18); }
  },

  manor(S) {
    const B = S.B, sea = S.has('ocean');
    if (sea) return terrace(S);
    S.light = { mode: 'in', probe: 'hall', pow: S.M.dark ? 0.9 : 1.8, el: 0.75 };
    S.room({ floor: 'parquet', ft: 0x9a8470, wall: 'plaster', wt: S.R.pick([0x8a7a68, 0x6a7468, 0x7a6460, 0x68707a]), ceil: 'plaster', ct: 0x8a8478, H: 9, side: 2.5, back: 3.5, open: S.has('viewport') });
    if (S.has('viewport')) viewport(S, 'city');
    const wc = S.mood === 'night' ? 0x304878 : S.mood === 'fire' ? 0xff7030 : S.mood === 'red' ? 0xc03020 : S.mood === 'storm' ? 0x607088 : S.mood === 'dusk' ? 0xff9050 : S.mood === 'dim' ? 0x607080 : 0xffe0b0;
    S.bays(6, (w, i, s) => {
      B.mat('panel', [2.2, 2, 1.9]).box(-w / 2, 0, 0, w / 2, 2.2, 0.12);
      B.mat('wood', 0xc0a080).box(-w / 2, 2.2, 0, w / 2, 2.35, 0.2, '').box(-w / 2, S.H - 0.6, 0, w / 2, S.H, 0.4, '');
      B.mat('marble', 0xc8c0b0).blk(-w / 2, 0, 0.2, 0.7, S.H, 0.4);
      if (!s && B.M.elements[12] > -w * 0.5 - 0.01 && B.M.elements[12] < w * 0.5 - 0.01) { if (S.has('viewport')) return; S.m('fireplace', 0, 0, 0.5, 0, 1.5); S.fx('fire', 0, 0.2, 0.6, { s: 1 }); fixLast(S); S.lamp(0, 1.5, 2, 0xff8a3a, 30, 14, { flick: 1 }); return; }
      if (i % 2 === 0) {
        S.window(2.2, 4.6, 2.6, { glass: wc, glow: S.M.dark ? 0.8 : 1.6, frame: 'marble', pointed: false, shaft: !S.M.dark, sc: wc });
        B.mat('velvet', 0x5a1010); for (const k of [-1, 1]) B.lathe(k * 1.7, 0.3, 0.5, [[0.35, 0], [0.22, 2.5], [0.4, 7.4]], 8, { sz: 0.5 });
      } else {
        // a portrait
        B.plain(0x8a6a30, { metal: 1, rough: 0.35 }).blk(0, 3, 0.08, 2.2, 2.8, 0.12);
        B.mat('velvet', S.R.pick([0x3a2a20, 0x20302a, 0x402020])).blk(0, 3.2, 0.15, 1.8, 2.4, 0.04);
        B.plain(0x6a5040, { rough: 0.8 }).lathe(0, 4.2, 0.17, [[0, 0], [0.22, 0.1], [0.25, 0.4], [0.15, 0.6], [0, 0.62]], 10, { sz: 0.1 });
        B.plain(0x1a1414).lathe(0, 3.25, 0.17, [[0.7, 0], [0.55, 0.7], [0.15, 0.95]], 10, { sz: 0.08 });
        if (s) S.p(S.R.pick(['commode', 'sofa', 'cabinet']), 0, 0, 0.8, 0, 1.2);
        S.p('sconce', 1.8, 3.2, 0.15, 0, 1.5); S.lamp(1.8, 3.6, 1, S.lampC, 10, 10);
      }
    });
    B.cast = false; B.mat('wood', 0xa08060); for (let z = S.Z0 + 3; z < S.Z1; z += 6) B.box(-S.X, S.H - 0.5, z - 0.25, S.X, S.H, z + 0.25, 't'); B.cast = true;
    S.rug(-S.hw * 0.55, S.z0 + 1, S.hw * 0.55, S.z1 - 1, S.R.pick([0x6a1414, 0x1e3a2a, 0x1e2a4a]));
    S.hang(10, (x, z) => S.chandelier(x, 6, z));
    S.cover = o => {
      if (o.tall) return S.p('cabinet', o.x, 0, o.z, o.v, 1.5);
      [() => { S.p('side', o.x, 0, o.z, 0, 1.4); S.m('c_bottle', o.x, 1.05, o.z, 0, 1.5); }, () => S.p('sofa', o.x, 0, o.z, o.v, 1.3), () => { S.m('plinth', o.x, 0, o.z, 0, 1.2); S.p('bust', o.x, 1.28, o.z, o.v, 1.6); }][o.v % 3]();
    };
  },

  study(S) {
    const B = S.B, office = /arbites|ministry|records|section|briefing|booth/.test(S.place);
    S.light = { mode: 'in', probe: office ? 'works' : 'hall', pow: S.M.dark ? 0.9 : 1.5 };
    S.room({ floor: office ? 'tiles' : 'parquet', ft: office ? 0x8a8a88 : 0x8a7460, wall: office ? 'wallc' : 'panel', wt: office ? 0x8a9088 : [2.4, 2.1, 2], ceil: office ? 'wallc' : 'wood', ct: 0x706050, H: 7, side: 2, back: 3 });
    S.bays(4.4, (w, i, s) => {
      if (office) {
        if (i % 2) { S.p('rack', -0.8, 0, 0.5, 0, 1.3); S.p('rack', 0.8, 0, 0.5, 0, 1.3); } else { S.p('desk', 0, 0, 1, 0, 1.1); S.m('c_doc', 0.3, 0.87, 1, 0.3); S.window(2, 2, 3, { glass: S.M.dark ? 0x405070 : 0xc0d0e0, glow: 1, frame: 'wallc', pointed: false, shaft: false }); }
        return;
      }
      if (i % 3 === 1) { S.window(1.8, 3.6, 1.6, { glass: S.M.dark ? 0x3a5080 : S.mood === 'dusk' ? 0xffa060 : S.mood === 'green' ? 0x60c080 : S.mood === 'warp' ? 0xa060e0 : 0xffe0b0, glow: 1.2, frame: 'wood', ft: 0xc0a080, sc: 0xffd8a0 }); if (s) S.p('chair', 0, 0, 1.3, 0.3, 1.2); return; }
      // tall shelving
      B.mat('books', 0xffffff, { macro: 0.3 }).face([-w / 2 + 0.2, 0.4, 0.3], [w / 2 - 0.2, 0.4, 0.3], [w / 2 - 0.2, 6, 0.3], [-w / 2 + 0.2, 6, 0.3], 0, [i * 0.7, 0]);
      B.mat('wood', 0xd0b090); B.box(-w / 2, 0, 0, w / 2, 0.4, 0.6); B.box(-w / 2, 6, 0, w / 2, 6.4, 0.7, '');
      for (const k of [-1, 0, 1]) B.blk(k * (w / 2 - 0.1), 0, 0.35, 0.2, 6.2, 0.5);
      if (S.det > 0.5) for (let y = 0.9; y < 6; y += 1) B.box(-w / 2, y, 0.2, w / 2, y + 0.06, 0.45, '');
    });
    if (!office) S.rug(-S.hw * 0.6, S.z0 + 1, S.hw * 0.6, S.z1 - 1, 0x5a1a14);
    S.hang(8, (x, z) => (office ? S.hangLamp(x, 4.8, z) : S.chandelier(x, 4.6, z)));
    if (!office) { S.m('desk', -S.hw * 0.5, 0, S.z0 - 1.3, 0.2, 1.3); S.lamp(-S.hw * 0.5, 2.2, S.z0 - 1, 0xffc080, 12, 9); S.m('lectern', S.hw * 0.55, 0, S.z0 - 1.2, -0.4, 1.2); S.candles(S.hw * 0.3, S.z0 - 1.5); }
    S.cover = o => o.tall ? S.m('bookcase', o.x, 0, o.z, o.v % 2 ? 0 : 1.57, 1.1) : o.v % 2 ? S.m('desk', o.x, 0, o.z, o.v, 1.1) : (S.p('table', o.x, 0, o.z, o.v, 1.3), S.p('chest', o.x, 0.7, o.z, o.v, 0.8));
    S.weather = { k: 'mote', rate: 6, c: [0.8, 0.7, 0.5] };
  },

  ship(S) {
    const B = S.B, grand = S.has('essene') || /essene|bridge|pulchritude/.test(S.place), view = S.has('viewport') || /bridge|cockpit|observation/.test(S.place), hold = /hold|airgate|deck/.test(S.place);
    S.tech = true;
    const H = S.has('cutter') ? 16 : grand || hold ? 12 : 8;
    S.light = { mode: 'in', probe: 'works', pow: 1.3, base: S.mood === 'gold' ? [0.8, 0.6, 0.4] : undefined };
    S.room({ floor: grand ? 'onyx' : 'tread', ft: grand ? 0xffffff : 0x9a9aa0, wall: 'plate', wt: grand ? 0xb0a088 : 0x8a9098, ceil: 'plate', ct: 0x505458, H, side: 2.5, back: S.has('cutter') ? 18 : 3, open: view });
    if (view) viewport(S, 'space');
    const strip = S.mood === 'dim' ? 0x9ac8ff : S.glowC;
    S.bays(6, (w, i, s) => {
      B.mat('plate', 0x6a6e74).blk(-w / 2, 0, 0.5, 0.9, H, 1.2);
      if (S.det > 0.5) { for (let y = 3; y < H - 3; y += 2.5) B.blk(-w / 2, y, 0.55, 1.1, 0.18, 1.35); B.plain(0x2a2c30, { metal: 0.8, rough: 0.4 }); for (let k = 0; k < 4; k++) B.blk((k - 1.5) * 1.1, Math.max(H * 0.62 + 0.5, 6.2), 0.1, 0.7, 0.5 + ((i + k) % 3) * 0.3, 0.2 + (k % 2) * 0.15); B.mat('plate', 0x6a6e74); }
      B.strut([-w / 2, H - 3, 0.6], [-w / 2, H, 3.5], 0.7);
      B.glow(strip, 2.5).blk(0, H * 0.62, 0.08, w - 2, 0.15, 0.1);
      B.mat('rust', 0x8a8a8a); for (let k = 0; k < 3; k++) B.beam([-w / 2, 4 + k * 0.35 + (H > 8 ? 1 : 0), 0.25], [w / 2, 4 + k * 0.35 + (H > 8 ? 1 : 0), 0.25], 0.12 - k * 0.02, 6);
      B.mat('plate', 0x5e6268).box(-w / 2, 0, 0, w / 2, 0.5, 0.3);
      if (S.det > 0.5) { B.mat('plate', grand ? 0x9a8a70 : 0x70767e); for (const k of [-1, 1]) B.cbox(k * w * 0.22, 0.7, 0.05, w * 0.36, 2.9, 0.12, 0.05); B.plain(0x1a1c20, { metal: 0.6 }); for (let k = 0; k < 5; k++) B.blk(-w / 2, 1 + k * 0.25, 1.11, 0.5, 0.1, 0.04); }
      if (!s) {
        if (Math.abs(B.M.elements[12]) < w * 0.6 || S.has('cutter')) return;
        if (grand) { S.m('banner', 0, Math.min(H - 1, 8), 0.5, 0, 1.3, { tint: 0x5a1a5a, double: true }); return; }
        if (i % 2) { S.m('console', -1, 0, 0.9); S.m('console', 1, 0, 0.9); S.lamp(0, 2.5, 2, 0x60c0ff, 8, 8); }
        else { B.mat('plate', 0x5a5e64).cbox(0, 0, 0.2, 2.8, 3.6, 0.4, 0.1); B.plain(0x15161a).blk(0, 0, 0.41, 0.06, 3.5, 0.04); B.plain(0x8a7020).blk(0, 3.6, 0.25, 3.2, 0.25, 0.5); B.glow(strip, 3).blk(1.8, 1.5, 0.15, 0.2, 0.3, 0.1); }
        return;
      }
      if (i % 3 === 0) { S.m('console', -1, 0, 0.9); S.m('console', 1, 0, 0.9); S.lamp(0, 2.5, 2, 0x60c0ff, 8, 8); }
      else if (i % 3 === 1) { B.mat('plate', 0x5a5e64).blk(0, 0, 0.15, 2.6, 3.4, 0.3); B.plain(0xb08a20).blk(0, 3.4, 0.2, 3, 0.25, 0.4); B.glow(strip, 4).blk(1.7, 1.5, 0.1, 0.2, 0.3, 0.1); }
      else if (/medicae|infirmary|crew/.test(S.place)) { S.m('bed', -1, 0, 1.4); S.m('bed', 1, 0, 1.4); }
      else if (grand) S.m('banner', 0, 7, 0.4, 0, 1.2, { tint: 0x5a1a5a, double: true });
      else S.m('ammo', 0, 0, 1, 0, 1.2);
      if (i % 2) S.lamp(0, H * 0.55, 2.5, S.mood === 'dim' ? 0xb0c8ff : S.lampC, 22, 15);
    }, { back: !view });
    B.cast = false; B.mat('plate', 0x5a5e64); for (let z = S.Z0 + 6; z < S.Z1; z += 6) B.box(-S.X, H - 0.8, z - 0.4, S.X, H, z + 0.4, 't');
    if (!grand) B.plain(0x7a6420, { rough: 0.7 }); if (!grand) for (const s of [-1, 1]) B.floor(s * (S.hw - 0.5) - 0.1, S.Z0, s * (S.hw - 0.5) + 0.1, S.Z1, 0.01); B.cast = true;
    if (!S.has('cutter') && !S.has('throne') && !S.has('casket') && !S.long) {
      if (/chart|bridge|cockpit|codifier/.test(S.place) || S.L.kind === 'stage') { S.m('holotable', 0, 0, S.L.kind === 'stage' ? S.L.start.z - 6.8 : S.z0 - 1.2, 0, 1); S.lamp(0, 3, S.z0, 0x50b0ff, 15, 10); }
      else { S.m('aquila', 0, 5, S.Z0 + 0.4, 0, 1.5); }
    }
    S.cover = o => o.tall ? S.m('shelfstack', o.x, 0, o.z, 1.57 * (o.v % 2), 1.1, { sy: 0.8 }) : o.v % 3 === 0 ? S.m('console', o.x, 0, o.z, S.face(o.x, o.z), 1.1) : o.v % 3 === 1 ? S.m('ammo', o.x - 0.4, 0, o.z, 0, 1.2) : S.crates(o.x, o.z, o.r);
  },

  cryo(S) {
    const B = S.B, morgue = /mortuary/.test(S.place), cellR = /cell/.test(S.place);
    S.tech = true;
    S.light = { mode: 'in', probe: 'works', pow: 1.2, base: [0.45, 0.6, 0.8], fogK: 1.5 };
    S.room({ floor: 'tiles', ft: 0x9aa4b0, wall: 'wallc', wt: 0x8a98a8, ceil: 'wallc', ct: 0x505860, H: morgue || cellR ? 8 : 13, side: 3, back: 3 });
    S.bays(6, (w, i, s) => {
      B.mat('plate', 0x8090a0).blk(-w / 2, 0, 0.4, 0.8, S.H, 0.8);
      B.glow(0x80c8ff, 2.5).blk(0, S.H - 1.5, 0.1, w - 1.5, 0.2, 0.1);
      if (morgue) { B.mat('plate', 0xc0c8d0); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) B.cbox((c - 1.5) * 1.2, 0.5 + r * 1.1, 0.15, 1.05, 0.95, 0.3, 0.04); if (s && i % 2) S.m('gurney', 0, 0, 1.6, 1.57, 1.1); }
      else if (cellR) { B.glow(0x80c8ff, 1.5); for (let k = -2; k <= 2; k++) B.blk(k, 0.5, 0.1, 0.06, 5, 0.06); }
      else for (let r = 0; r < (S.det < 0.5 || S.long ? 1 : S.det > 0.9 && S.cz - (s ? B.M.elements[14] : S.Z0) > -6 ? 3 : 2); r++) { for (let c = -1; c <= 1; c++) S.m('cryopod', c * 1.6, r * 3.8, 0.8, 0, 1); if (r) B.mat('tread', 0x808890).box(-w / 2, r * 3.8 - 0.15, 0, w / 2, r * 3.8, 1.8, ''); }
      if (i % 2 === 0) S.lamp(0, 4, 3, 0x80c0ff, 20, 15);
    });
    S.cover = o => morgue ? (S.m('gurney', o.x, 0, o.z, o.v, 1.2), S.m('c_body', o.x, 1.1, o.z, o.v, 0.9)) : o.tall ? (S.m('cryopod', o.x - 0.6, 0, o.z), S.m('cryopod', o.x + 0.6, 0, o.z)) : S.m('cryopod', o.x, 0, o.z, S.face(o.x, o.z), 1);
    S.weather = { k: 'mist', rate: 1.2, c: [0.5, 0.6, 0.75], a: 0.1 };
  },

  prison(S) {
    const B = S.B, med = /hospice/.test(S.place);
    S.light = { mode: 'in', pow: 1.0, fogK: 1.3 };
    S.room({ floor: med ? 'tiles' : 'flag', ft: 0x8a8884, wall: med ? 'plaster' : 'blocks', wt: 0x8a8884, ceil: 'wallc', ct: 0x404040, H: 8, side: 3.5, back: 3 });
    S.bays(3.2, (w, i, s) => {
      if (med) { if (s) S.m('bed', 0, 0, 1.4); return; }
      B.plain(0x060606).box(-w / 2 + 0.2, 0, 0.02, w / 2 - 0.2, 3.2, 0.05);
      B.mat('blocks', 0x8a8884).blk(-w / 2, 0, 1, 0.5, S.H, 2).box(-w / 2, 3.2, 0, w / 2, 3.8, 2.1, '');
      if (s) S.m('cellbars', 0, 0, 2, 0, 1, { sy: 1.07 });
      if (i % 3 === 0) { B.glow(S.glowC, 4).blk(0, 4.4, 0.2, 0.5, 0.3, 0.3); S.lamp(0, 4.4, 3, S.lampC, 18, 13); }
    });
    S.hang(9, (x, z) => S.hangLamp(x, 5, z));
    if (!med && !S.long) { S.m('ichair', S.hw * 0.5, 0, S.z0 - 1.2, -0.5, 1.1); for (let i = 0; i < S.n(5); i++) S.m('chains', S.R.range(-S.hw, S.hw), S.H, S.z0 - 1.5, i, 0.8); }
    if (med) S.m('bed', 0, 0, S.z0 - 1.5, 1.57, 1.1);
    S.cover = o => o.tall ? B.mat('blocks', 0x8a8884).cbox(o.x, 0, o.z, o.r * 1.6, 5, o.r * 1.6) : S.m('cage', o.x, 0, o.z, 0, o.r);
  },

  industry(S) {
    const B = S.B, big = S.has('generator');
    S.tech = true;
    S.light = { mode: 'in', probe: 'works', pow: 1.4, fogK: 1.3 };
    S.room({ floor: 'concrete', ft: [1.8, 1.8, 1.8], wall: S.R.chance(0.5) ? 'corr' : 'brick', wt: 0x8a8480, ceil: 'plate', ct: 0x404040, H: 16, side: 5, back: big ? 10 : 5 });
    S.bays(8, (w, i, s) => {
      B.mat('rust', 0x707070).blk(-w / 2, 0, 0.5, 0.8, S.H, 1);
      B.mat('tread', 0x808080).box(-w / 2, 6, 0, w / 2, 6.2, 2.2, '');
      B.plain(0xa08020, { metal: 0.5 }).box(-w / 2, 7.2, 2.1, w / 2, 7.28, 2.18, '');
      for (let k = -1; k <= 1; k++) B.blk(k * w / 3, 6.2, 2.14, 0.06, 1, 0.06);
      B.mat('rust', 0x9a8a80).beam([-w / 2, 10, 0.8], [w / 2, 10, 0.8], 0.5, 10).beam([-w / 2, 11.4, 0.6], [w / 2, 11.4, 0.6], 0.3, 8);
      if (S.det > 0.5) { for (const k of [-2, 2]) { B.beam([k - 0.1, 10, 0.8], [k + 0.1, 10, 0.8], 0.62, 10); B.strut([k, 4.6, 0], [k, 6, 2], 0.15); } B.beam([w * 0.3, 0, 0.3], [w * 0.3, 10, 0.3], 0.14, 8); }
      if (s || !big) {
        const k = (i + (s > 0 ? 1 : 0)) % 3;
        if (k === 0) S.m('tank', 0, 0, 2.2, 0, 1, { glow: S.glowC }); else if (k === 1) { S.m('pipes', -1.5, 0, 0.6, 0, 1, { sy: 2 }); S.m('pipes', 1.5, 0, 0.6, 0, 1, { sy: 2 }); } else S.m('container', 0, 0, 2, 0, 1, { tint: S.R.pick([0x7a2a20, 0x2a4a6a, 0x4a5a3a]) });
      }
      if (i % 2 === 0) { B.glow(S.glowC, 4).blk(0, 5.6, 2, 1.2, 0.2, 0.3); S.lamp(0, 5, 3.5, S.lampC, 30, 18); }
    });
    B.cast = false; B.mat('rust', 0x606060); for (let z = S.Z0 + 8; z < S.Z1; z += 8) { B.box(-S.X, S.H - 1.2, z - 0.3, S.X, S.H, z + 0.3, 't'); } B.cast = true;
    S.hang(12, (x, z) => S.hangLamp(x, 8, z));
    for (let i = 0; i < 3; i++) { const p = S.around(1, 3, 1); if (p) S.fx('steam', p[0], 0.2, p[1], { rate: 2, s: 1.5 }); }
    S.cover = o => o.tall ? S.m('shelfstack', o.x, 0, o.z, (o.v % 2) * 1.57, 1.2, { sy: 0.8 }) : o.v % 3 === 0 ? S.m('barrier', o.x, 0, o.z, o.v, 0.9) : o.v % 3 === 1 ? (S.p('drum', o.x, 0, o.z, 0, 1.4), S.p('drum', o.x + 0.8, 0, o.z + 0.4, 1, 1.4), S.p('drum', o.x + 0.2, 0, o.z - 0.8, 2, 1.4)) : S.crates(o.x, o.z, o.r);
  },

  train(S) {
    const B = S.B;
    S.light = { mode: 'in', probe: 'hall', pow: 1.1 };
    S.room({ floor: 'velvet', ft: 0x4a1a1a, wall: 'panel', wt: [2.6, 2.2, 2], ceil: 'plaster', ct: 0x9a9080, H: 6.5, side: 1.2, back: 3, front: 12 });
    const wc = S.mood === 'day' ? 0xd0e0ff : S.mood === 'storm' || S.mood === 'cold' ? 0x8090a8 : 0x283858;
    S.bays(3.5, (w, i) => {
      S.window(2.2, 2, 1.6, { glass: wc, glow: 1.1, frame: 'wood', ft: 0xe0c0a0, pointed: false, shaft: S.mood === 'day' });
      B.mat('velvet', 0x6a1414); for (const k of [-1, 1]) B.blk(k * 1.45, 1.2, 0.4, 0.4, 2.8, 0.2);
      B.plain(0xa08040, { metal: 1, rough: 0.3 }).box(-w / 2, 4.3, 0, w / 2, 4.4, 0.3, '');
      B.glow(0xffc080, 4).blk(-w / 2, 2.6, 0.2, 0.2, 0.4, 0.2);
      if (i % 2 === 0) S.lamp(-w / 2, 3, 1, S.mood === 'red' ? 0xff4030 : 0xffb870, 12, 10);
    }, { back: false });
    B.mat('wood', 0xc0a080).blk(0, 0, S.Z0 + 0.1, 2, 3.2, 0.2); B.glow(wc, 1).blk(0, 1.6, S.Z0 + 0.22, 1, 1, 0.05);
    B.cast = false; B.plain(0xa08040, { metal: 1, rough: 0.3 }); for (let z = S.Z0; z < S.Z1; z += 3.5) B.box(-S.X, S.H - 0.2, z, S.X, S.H, z + 0.15, 't'); B.cast = true;
    S.cover = o => { S.m('table', o.x, 0, o.z, 0, 1); B.mat('linen', 0xe0d8c8).blk(o.x, 0.8, o.z, 1.5, 0.04, 1); S.m('chair', o.x, 0, o.z - 0.9); S.m('chair', o.x, 0, o.z + 0.9, Math.PI); };
  },

  cavern(S) {
    const B = S.B, lava = S.mood === 'fire', N = S.N;
    S.light = { mode: 'in', pow: 1.3, fogK: 1.6, base: lava ? [0.9, 0.4, 0.2] : undefined };
    const X = S.hw + (lava ? 9 : 5), Z0 = S.z0 - (lava ? 14 : 6), Z1 = S.z1 + 14, H = 16;
    Object.assign(S, { X, Z0, Z1, H }); S.bounds = { x: S.hw + 3, z0: S.z0 - 3, z1: Z1 - 2, h: 9 };
    // floor island and a displaced shell
    B.cast = false; B.mat(lava ? 'basalt' : 'dirt', lava ? [1.6, 1.5, 1.5] : 0x9a9088);
    S.bed = (x, z) => { const o = S.out(x, z); return o <= 0.5 ? 0 : lava ? -smooth(o / 3) * 2 + (N(x * 0.2, z * 0.2) - 0.5) * 0.6 * smooth(o / 2) : smooth(o / 6) * 2 * N(x * 0.1, z * 0.1) + 0.01; };
    B.terrain(-X - 6, Z0 - 6, X + 6, Z1 + 6, 56, S.bed);
    if (lava) S.liquid(-X - 10, Z0 - 10, X + 10, Z1 + 10, -0.9, { c1: 0x401000, c2: 0xff5a10, emit: 3, scale: 0.06, speed: 0.6 });
    B.mat('rock', lava ? 0x6a5a54 : 0x8a847c, { double: true });
    const cz = (Z0 + Z1) / 2, rz = (Z1 - Z0) / 2 + 6, rx = X + 6, nu = 48, nv = 14, base = B.cur.count;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu * Math.PI * 2, e = j / nv * Math.PI / 2, d = 1 + (N(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + j * 0.4) - 0.5) * 0.35;
      const sq = v => Math.sign(v) * Math.pow(Math.abs(v), 0.6);
      const x = sq(Math.cos(a)) * rx * Math.cos(e) * d, z = cz + sq(Math.sin(a)) * rz * Math.cos(e) * d, y = -3 + Math.sin(e) * (H + 6) * d;
      B.ao = 1 - j / nv * 0.6; B.v(x, y, z, -Math.cos(a) * Math.cos(e), -Math.sin(e) - 0.2, -Math.sin(a) * Math.cos(e), a * 20, y);
    }
    B.ao = 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; B.quadI(k, k + 1, k + nu + 2, k + nu + 1); }
    B.cast = true;
    S.scatter(16, lava ? 4 : 1.5, lava ? 8 : 5, 1.5, (x, y, z) => S.m('stalag', x, lava ? -1.5 : 0, z, S.R() * 6, S.R.range(0.8, 2.2)));
    for (let i = 0; i < S.n(14); i++) S.m('stalag', S.R.range(-X, X), H + 1, S.R.range(Z0, Z1), i, S.R.range(1, 2), { rx: Math.PI });
    const gc = lava ? 0xff6020 : S.mood === 'dim' ? 0x60c0ff : S.glowC;
    if (!lava) S.scatter(8, 0.8, 3, 1, (x, y, z, i) => { S.m('crystals', x, 0, z, i, S.R.range(0.7, 1.5), { glow: gc, emit: 0.35 }); if (i % 2 === 0) S.lamp(x, 2, z, gc, 18, 14); });
    else S.sides(10, 4, (x, z) => { S.lamp(x, 1, z, 0xff6020, 40, 18, { flick: 1 }); S.fx('motes', x, 0, z, { rate: 4, c: [4, 1.4, 0.3], r: 3 }); });
    if (/sewer/.test(S.place)) S.sides(8, 2, (x, z, s) => S.m('pipes', x, 0, z, -s * 1.57, 1.2));
    if (/workings|bore/.test(S.place)) S.sides(9, 1.5, (x, z, s) => { B.mat('planks').blk(x, 0, z, 0.4, 5, 0.4); B.glow(0xffb060, 4).blk(x - s * 0.3, 3.5, z, 0.2, 0.3, 0.2); S.lamp(x - s, 3.5, z, 0xffb060, 14, 12); });
    S.cover = o => S.m('stalag', o.x, 0, o.z, o.v, o.r * 0.9, { sy: o.tall ? 1 : 0.45 });
    S.weather = lava ? { k: 'ember', rate: 25 } : { k: 'mote', rate: 8, c: mul(gc, 1.5) };
  },

  // ---------------------------------------------------------- outdoors
  ice(S) {
    const B = S.B, hubris = /^x/.test(S.ctx.id || '');
    S.light = { mode: 'out', snow: 1, fogK: 1.0, exp: S.mood === 'storm' || S.mood === 'cold' ? 1.0 : 1.1, ambK: 0.6, powK: 1.5, el: 0.4, ...(hubris && S.mood === 'cold' ? { sky: 'night', gain: [0.12, 0.16, 0.26], fogC: [0.07, 0.1, 0.16], exp: 1.25, fogK: 0.9, powK: 1.1, envI: 1.5, az: 2.2, el: 0.5 } : {}) };
    if (S.has('trainroof')) return trainRoof(S);
    B.snow = 1;
    const shore = /lakeshore|shore/.test(S.place), town = /station|streets/.test(S.place), pad = /platform|landing/.test(S.place), avenue = S.has('tombgate');
    const wet = (x, z) => shore ? smooth((S.z0 - 8 - z) / 10) : 0;
    if (S.has('icecar')) S.claim(-S.hw - 6, S.cz - 4, 10);
    S.terrain('snow', [1.05, 1.1, 1.2], { amp: 12, edge: 16, drift: 1, alt: ['scree', hubris ? 0.26 : 0.3, 0x9a9ea6, 6, 0.3],
      shape: (x, z, h, o, k) => { const r = h + Math.max(0, o - 60) * (0.1 + S.N(x * 0.012, z * 0.012) * 0.45); const w = wet(x, z); return w ? r * (1 - w) - 2.5 * w : r; },
      col: (x, y, z, c, v) => { const g = 0.85 + v * 0.15; return [c[0] * g, c[1] * g, c[2] * g]; } });
    const dry = (x, z) => wet(x, z) <= 0;
    if (town) { S.tech = true; S.sides(14, 7, (x, z, s, i) => { S.claim(x, z, 6); hut(S, x, z, -s * 1.57); }); }
    S.scatter(14, 3, 30, 2.5, (x, y, z) => dry(x, z) && S.rock(x, y, z, S.R.range(1.2, 3.5), 0xc0c8d4));
    if (!town) S.scatter(S.has('pylon') ? 4 : 9, 5, 34, 2.5, (x, y, z) => S.m('icespike', x, Math.max(y, -0.6) - 0.2, z, S.R() * 6, S.R.range(0.6, 1.7)));
    S.scatter(10, 30, 80, 10, (x, y, z, i) => dry(x, z) && S.crag(x, y - 1, z, S.R.range(25, 50), 0xb0b8c4, i));
    if (!pad && !avenue) S.grit(24, 0xb0b4bc);
    if (shore) S.liquid(-400, S.z0 - 500, 400, S.z0 - 8, -1.2, { c1: 0x1a2a38, c2: 0x0a1018, scale: 0.03, wave: 0.6 });
    if (pad) {
      // landing beacons ringing the apron
      S.tech = true; const R = Math.min(S.hw, S.len / 2) + 1;
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, x = Math.sin(a) * (R + 0.6), z = S.cz + Math.cos(a) * (R + 0.6); B.plain(0x2a2c30, { metal: 0.7 }).cyl(x, -0.2, z, 0.12, 0.7, 6); B.glow(i % 2 ? 0xffa040 : 0x60b0ff, 4).cyl(x, 0.5, z, 0.1, 0.15, 6); if (i % 3 === 0) S.lamp(x, 1.2, z, 0xffa040, 10, 10); }
    }
    if (avenue) {
      // the Imperial Avenue: black basalt under the frost, lined with phosphor poles
      B.cast = false; B.snow = 0; B.mat('onyx', [1.6, 1.65, 1.8], { size: [5, 5], alt: ['snow', 0.36, [1.05, 1.1, 1.2], 5, 0] }).floor(-4, S.z0 - 14, 4, S.z1 + 20, 0.02, 2); B.cast = true; B.snow = 1;
      S.sides(7, 1.5, (x, z, s, i) => { if (z < S.z0 - 2) return; B.mat('basalt', [1.5, 1.5, 1.7]).cbox(x, -0.3, z, 1.1, 1.6, 1.1, 0.1); B.plain(0x1c1e22, { metal: 0.8 }).cyl(x, 1.3, z, 0.06, 3.2, 6); B.glow(0xffc070, 5).cyl(x, 4.5, z, 0.12, 0.5, 8, 0.06); S.lamp(x - s, 4.5, z, 0xffb870, 16, 13); });
    }
    S.cover = o => town ? (o.v % 2 ? S.crates(o.x, o.z, o.r, o.tall) : S.m(o.tall ? 'tank' : 'barrier', o.x, 0, o.z, o.v, o.tall ? 0.6 : 0.9, { glow: 0xffa040 }))
      : avenue ? S.m('ruinpillar', o.x, 0, o.z, o.v, o.r * 1.1, { sy: 0.8, mul: 0x70747c })
      : o.tall ? (o.v % 2 ? S.m('icespike', o.x, 0, o.z, o.v, o.r * 0.6, { sy: 0.55 }) : S.boulder(o, 2.4, 0xc0c8d4)) : o.v % 3 === 0 && !pad ? S.m('icespike', o.x, 0, o.z, o.v, o.r * 0.55, { sy: 0.36 }) : S.boulder(o, 1.4, 0xc0c8d4);
    S.weather = { k: 'snow', rate: S.mood === 'storm' ? 160 : 60, wind: S.mood === 'storm' ? 6 : 1.5 };
    if (!avenue && !pad) S.sides(16, 1.5, (x, z) => S.brazier(x, z));
  },

  mountain(S) {
    S.B.snow = 1; S.light = { mode: 'out', snow: 1, fogK: 0.6, ambK: 0.7, powK: 1.3 };
    S.terrain('snow', [1.2, 1.25, 1.38], { amp: 8, drift: 0.8, alt: ['scree', 0.3, 0x90949a, 8, 0.5], shape: (x, z, h, o) => h + Math.max(0, o - 25) * (0.5 + S.N(x * 0.02, z * 0.02) * 0.9) });
    S.scatter(10, 3, 25, 2, (x, y, z) => S.rock(x, y, z, S.R.range(1, 2.5), 0x9aa0a8));
    S.scatter(26, 6, 40, 2, (x, y, z) => S.pine(x, y, z, S.R.range(0.8, 1.4)));
    S.scatter(40, 40, 90, 3, (x, y, z) => S.farTree(x, y, z, S.R.range(1, 1.8), 'pine'));
    S.cover = o => S.boulder(o, 1.3, 0x9098a8);
    S.weather = { k: 'snow', rate: 50 };
  },

  wild(S) {
    const moor = /^m1[2-6]/.test(S.ctx.id || ''), autumn = S.mood === 'dusk' || S.mood === 'gold' || /^b/.test(S.ctx.id || '');
    S.light = { mode: 'out', wet: S.mood === 'storm' ? 0.6 : 0 };
    S.B.wet = 0.5;
    S.terrain('grass', moor ? 0xa8a088 : [0.85, 1.05, 0.7], { amp: moor ? 12 : 7, edge: 16, alt: moor ? ['scree', 0.4, 0x8a8478, 6, 0.5] : ['meadow', 0.5, 0xa8c890, 3.5, 0], col: (x, y, z, c, v) => { const g = S.N(x * 0.05, z * 0.05 + 40); return [c[0] * v * (0.8 + g * 0.4), c[1] * v, c[2] * v * 0.9]; } });
    const kind = autumn ? 'autumn' : 'leaf', dense = /forest|spinney|orchard|canopy/.test(S.place), seat = /grounds|lawns|yard|estate/.test(S.place);
    if (seat || S.has('fountain')) for (let x = -24; x <= 24; x += 8) S.claim(x, S.z0 - 22, 9);
    if (!moor) {
      S.scatter(dense ? 30 : 16, 5, 28, 2.5, (x, y, z) => (dense && S.R.chance(0.4) ? S.pine(x, y, z, S.R.range(0.9, 1.4)) : S.tree(x, y, z, S.R.range(0.9, 1.5), kind)));
      S.scatter(70, 28, 110, 3, (x, y, z) => S.farTree(x, y, z, S.R.range(1, 1.8), S.R.chance(0.3) ? 'pine' : 'tree', autumn ? 0xd0a070 : 0xc0c8b0), true);
      S.scatter(S.long ? 30 : 14, 0.5, 8, 0.6, (x, y, z) => S.p('fern', x, y, z, S.R() * 6, S.R.range(1.5, 2.5)));
    } else S.scatter(6, 5, 30, 2, (x, y, z) => S.m('deadtree', x, y, z, S.R() * 6, 1));
    S.scatter(10, 2, 25, 1.5, (x, y, z) => S.rock(x, y, z, S.R.range(0.8, 2.5), 0xa0a098));
    S.tufts(S.long ? 160 : 220, 'grass', 0.6); S.grit(moor ? 50 : 16);
    if (seat && !S.has('fountain')) S.estate(0, S.z0 - 20, 30);
    if (/fence/.test(S.place)) for (let x = -30; x <= 30; x += 3) { S.B.plain(0x1a1a1a, { metal: 0.8 }).blk(x, 0, S.z0 - 3, 0.12, 3, 0.12); S.m('cellbars', x + 1.5, 0, S.z0 - 3); }
    S.cover = o => o.tall ? S.thicket(o, kind) : o.v % 2 ? S.boulder(o, 1.2, 0xa0a098) : (S.B.mat('bark').beam([o.x - o.r * 1.2, 0.45, o.z - 0.4], [o.x + o.r * 1.2, 0.45, o.z + 0.4], 0.5, 10, 0.4));
    S.weather = S.mood === 'storm' ? { k: 'rain', rate: 300 } : S.mood === 'night' ? { k: 'mote', rate: 6, c: [1.2, 1.6, 0.5] } : { k: 'mote', rate: 5, c: [1, 0.95, 0.8] };
  },

  swamp(S) {
    const garden = S.has('garden'), crop = S.has('harvester') || /auction|clearing/.test(S.place), walks = /grav walks/.test(S.place);
    S.light = { mode: 'out', wet: 0.35, fogK: crop ? 0.8 : 1.5 };
    S.B.wet = 1;
    if (crop) {
      S.terrain('dirt', 0xc0a880, { amp: 4, edge: 30, alt: ['meadow', 0.42, 0xe0c080, 3.5, 0] });
      S.tufts(500, 'reeds', 1.6, 0xe0c070, false); S.tufts(120, 'grass', 0.4, 0xd0b070);
      S.cover = o => S.m('bale', o.x, -0.05, o.z, o.v, o.r * 1.05);
      S.weather = { k: 'mote', rate: 8, c: [1.4, 1.1, 0.6] };
      return;
    }
    S.terrain('mud', garden ? 0x90a8a0 : [1.2, 1.2, 1.1], { amp: 3, shape: (x, z, h, o, k) => -1.2 * smooth(o / 4) + Math.max(0, (S.N(x * 0.06, z * 0.06) - 0.55) * 8) * k });
    S.liquid(-300, S.cz - 350, 300, S.cz + 300, -0.35, garden ? { c1: 0x0a2a24, c2: 0x041410, scale: 0.05 } : { c1: 0x1a1e14, c2: 0x0a0c08, scale: 0.05, wave: 0.5 });
    if (walks || garden) { S.B.cast = false; S.B.mat(garden ? 'xeno' : 'tread', 0xb0b8b8).box(-S.hw, -1, S.z0, S.hw, 0.02, S.z1 + 10); S.B.cast = true; }
    if (garden) {
      S.scatter(30, 1, 30, 1.2, (x, y, z, i) => { const c = S.R.pick([0x60ffb0, 0x60c0ff, 0xc080ff]); S.m('xenoplant', x, Math.max(y, -0.5), z, i, S.R.range(1, 2.6), { glow: c, emit: 0.4 }); if (i % 5 === 0) S.lamp(x, 3, z, c, 20, 14); });
      S.scatter(10, 10, 50, 5, (x, y, z, i) => S.m(i % 2 ? 'xenoarch' : 'xenospire', x, -1, z, i, S.R.range(1.2, 2.5)));
      S.cover = o => S.slab(o, 1.3, 0x60ffb0);
      S.weather = { k: 'mote', rate: 14, c: [0.6, 2, 1.2] };
      return;
    }
    S.scatter(22, 6, 38, 2, (x, y, z, i) => (i % 3 ? S.m('deadtree', x, -1, z, i, S.R.range(0.9, 1.5)) : S.tree(x, -1, z, S.R.range(1.1, 1.6), 'leaf', 0x8a9a70)));
    S.scatter(40, 35, 100, 4, (x, y, z) => S.farTree(x, -1, z, S.R.range(1.2, 2), 'tree', 0x707a60), true);
    S.tufts(260, 'reeds', 1.5, 0xb0b090, false); S.tufts(80, 'grass', 0.5, 0xa0a080);
    S.cover = o => o.tall ? S.thicket(o, 'leaf', 0x8a9a70) : S.boulder(o, 1.2, 0x80806a);
    S.weather = { k: 'mist', rate: 1.5, c: mul(S.M.sun, 0.35), a: 0.14 };
    S.fx('motes', 0, 0.5, S.cz, { rate: 6, r: S.hw, c: [1.4, 1.8, 0.5] });
  },

  waste(S) {
    const hot = S.mood === 'fire';
    S.light = { mode: 'out', fogK: 1 };
    S.terrain(hot ? 'ash' : 'dirt', hot ? [1.3, 1.25, 1.25] : 0xc8b0a0, { amp: 14, edge: 18, freq: 0.04, alt: ['scree', 0.42, hot ? 0x6a6460 : 0xc0a890, 7, 0.5] }); S.grit(50, hot ? 0x807878 : 0xd0b8a0);
    S.scatter(18, 2, 30, 2, (x, y, z) => S.rock(x, y, z, S.R.range(1, 3.5), hot ? 0x605858 : 0xc0a898));
    S.scatter(10, 22, 70, 10, (x, y, z, i) => S.crag(x, y - 1, z, S.R.range(25, 50), hot ? 0x706860 : 0xc8a890, i));
    if (!hot) S.scatter(8, 6, 32, 2, (x, y, z, i) => S.m(S.has('balltrees') ? 'balltree' : 'deadtree', x, y, z, i, 1.2));
    if (/camp|yard|qualm|dig/.test(S.place)) { S.tech = true; S.scatter(6, 4, 12, 4, (x, y, z, i) => (i % 2 ? S.m('container', x, y - 0.2, z, i, 1, { tint: 0x6a4a30 }) : S.m('tank', x, y - 0.2, z, i, 1.3, { glow: 0xff8030 }))); S.sides(12, 1.5, (x, z) => S.brazier(x, z)); }
    if (hot) S.scatter(5, 4, 20, 3, (x, y, z) => S.fire(x, z, 1.5, y));
    S.cover = o => S.boulder(o, o.tall ? 2.3 : 1.3, hot ? 0x706860 : 0xc0a898);
    S.weather = hot ? { k: 'ember', rate: 25 } : { k: 'ash', rate: 20 };
  },

  xeno(S) {
    const B = S.B, ghul = /^h19/.test(S.ctx.id || '');
    if (ghul) return ghul_(S);
    const gc = S.mood === 'dim' || S.mood === 'night' ? 0x70e0c0 : S.glowC, c = rgb(gc);
    S.light = { mode: 'warp', warpCols: [[0.02, 0.025, 0.03], [c[0] * 0.22 + 0.1, c[1] * 0.22 + 0.11, c[2] * 0.22 + 0.12], [c[0] * 0.25, c[1] * 0.25, c[2] * 0.25]], fogK: 0.6 };
    const sea = S.has('sea'), burning = /burning lakes/.test(S.place);
    S.terrain('xeno', 0x8c887e, { size: 11, amp: 10, freq: 0.05, edge: 10, shape: (x, z, h, o, k) => {
      if (sea && z < S.z0) return -3 * smooth((S.z0 - z) / 8);
      if (burning) return h * 0.3 - 1.5 * k * (S.N(x * 0.05, z * 0.05) > 0.45 ? 1 : -0.5);
      return h;
    } });
    if (sea) S.liquid(-400, S.z0 - 500, 400, S.z0 - 2, -1, { c1: 0x0c2a2a, c2: 0x061416, scale: 0.03 });
    if (burning) S.liquid(-300, S.cz - 350, 300, S.cz + 300, -0.6, { c1: 0x401000, c2: 0xff6010, emit: 3, scale: 0.05 });
    const ok = z => !(sea && z < S.z0 - 2);
    S.scatter(S.long ? 30 : 18, 3, 40, 3, (x, y, z, i) => ok(z) && S.m('xenospire', x, y - 0.5, z, i, S.R.range(0.6, 2.2), { rz: S.R.range(-0.25, 0.25) }));
    S.scatter(S.has('arches') ? 12 : 6, 6, 50, 6, (x, y, z, i) => ok(z) && S.m('xenoarch', x, y - 0.5, z, S.face(x, z) + S.R.range(-0.5, 0.5), S.R.range(1, 2.6)));
    if (S.long || S.has('arches')) for (let z = S.z1 - 6; z > S.z0; z -= S.long ? 16 : 14) if (S.long) S.m('xenoarch', 0, 0, z, 0, (S.hw + 2) / 5);
    S.scatter(14, 1, 12, 1, (x, y, z, i) => { if (!ok(z)) return; S.m(i % 2 ? 'crystals' : 'xenoplant', x, y, z, i, S.R.range(0.7, 1.4), { glow: gc, emit: 0.4 }); if (i % 3 === 0) S.lamp(x, 2.5, z, gc, 18, 14); });
    // impossible floating stones
    for (let i = 0; i < S.n(16); i++) { const a = S.R.range(1.5, 4.8), r = S.R.range(40, 120); S.m('asteroid', Math.sin(a) * r, S.R.range(15, 60), S.cz + Math.cos(a) * r, i, S.R.range(3, 10), { rx: i, mul: 0xd0c8b8 }); }
    S.cover = o => S.slab(o, o.tall ? 2.3 : 1.3, gc);
    S.weather = { k: 'mote', rate: 12, c: mul(gc, 1.8) };
  },

  coast(S) {
    const B = S.B, canal = S.has('canal'), crag = /crag|cutter/.test(S.place);
    S.light = { mode: 'out', fogK: 0.5, az: -1.9 };
    if (canal) {
      B.cast = false; B.mat('paving', 0xd0c8c0).box(-S.hw - 30, -3, S.z0 - 2, S.hw + 2, 0, S.z1 + 40);
      B.box(S.hw + 16, -3, S.z0 - 200, S.hw + 60, 0, S.z1 + 60); B.box(-200, -3, S.z0 - 200, 200, 0, S.z0 - 18); B.box(-S.hw - 30, -3, S.z0 - 18, -S.hw - 12, 0, S.z0); B.cast = true;
      S.liquid(-300, -400, 300, 300, -1.6, { c1: 0x12302e, c2: 0x0a1a1c, scale: 0.06 });
      B.mat('ashlar', 0xc8c0b0).box(S.hw + 1.6, 0, S.z0 - 2, S.hw + 2, 0.9, S.z1 + 30).box(-S.hw - 12, 0, S.z0 - 2, S.hw + 2, 0.9, S.z0 - 1.6);
      const pal = [0xe0c8a8, 0xd8b0a0, 0xc8c8b0, 0xe0d8c0];
      for (let z = S.z1 + 20; z > S.z0 - 60; z -= 11) { S.house(S.hw + 20, z, -1.57, 11, S.R.range(10, 18), 10, { mat: 'plaster', tint: S.R.pick(pal) }); if (z > S.z0) S.house(-S.hw - 4, z, 1.57, 11, S.R.range(10, 16), 10, { mat: 'plaster', tint: S.R.pick(pal) }); }
      for (let x = -60; x < 70; x += 12) S.house(x, S.z0 - 22, 0, 12, S.R.range(12, 22), 10, { mat: 'plaster', tint: S.R.pick(pal) });
      S.skyline(14, 'spire', 100, 200, 1.2);
      for (let z = S.z1; z > S.z0; z -= 9) { S.m('lamppost', S.hw + 1, 0, z); S.lamp(S.hw + 1, 3.6, z, 0xffc080, 14, 12); }
      for (let i = 0; i < 4; i++) { const z = S.z1 - i * 9 - 3; B.mat('wood', 0xa08060).at(S.hw + 6 + (i % 2) * 5, -1.7, z, 0.1 * i, () => B.lathe(0, 0, 0, [[0.3, 0], [0.9, 0.5], [1, 0.9]], 10, { sz: 3.5 })); }
      if (S.has('bridge')) { B.at(0, -3, S.z0 - 10, 1.57, () => { for (let i = -1; i <= 1; i++) B.at(i * 8, 0, 0, 0, () => B.mat('ashlar', 0xc8c0b0).archWall(8, 6, 5, 6.5, 5, { pointed: false })); }); S.m('statue', -3, 3, S.z0 - 4, 0, 0.8); S.m('statue', 3, 3, S.z0 - 4, 0, 0.8); }
      if (!S.long && S.L.kind === 'search') for (let i = 0; i < 3; i++) S.m('stall', -S.hw - 1.5, 0, S.z1 - 4 - i * 6, 1.57, 1.2, { tint: S.R.pick([0x8a2020, 0x20508a, 0x8a6a20]), double: true });
      S.cover = o => S.crates(o.x, o.z, o.r, o.tall);
      return;
    }
    if (crag) {
      S.terrain('rock', 0x8a8c90, { amp: 10, shape: (x, z, h, o) => (z < S.z0 + 5 && Math.abs(x) < 60 ? -12 * smooth(o / 6) : h) });
      S.liquid(-500, -600, 500, 300, -8, { c1: 0x14222a, c2: 0x0a1218, scale: 0.02, wave: 1.5 });
      S.scatter(12, 3, 20, 3, (x, y, z) => y > -1 && S.rock(x, y, z, S.R.range(1.5, 3), 0x8a8c90));
      S.cover = o => S.boulder(o, 1.2);
      return;
    }
    terrace(S);
  },

  street(S) {
    const B = S.B, wet = S.mood === 'storm' || S.mood === 'night';
    S.light = { mode: 'out', wet: wet ? 0.8 : 0.15, fogK: 0.8, az: -1.75 }; B.wet = 1;
    B.cast = false; B.mat('cobble', 0xb0aaa4).floor(-80, S.z0 - 60, 80, S.z1 + 60, 0, 4); B.cast = true;
    S.noBack = S.has('gate');
    S.street({ gap: 6, h0: 10, h1: 18, mat: S.has('gate') || S.has('banners') ? 'ashlar' : undefined });
    S.skyline(20, 'mix');
    S.sides(10, 1.8, (x, z, s, i) => { S.m('lamppost', x, 0, z, 1.57, 1.2); if (S.M.dark || S.mood === 'dusk') S.lamp(x, 4.2, z, 0xffc080, 22, 15); });
    S.cover = o => o.tall ? S.m('statue', o.x, 0, o.z, 0, 1) : o.v % 2 ? S.m('barrier', o.x, 0, o.z, o.v, 0.9) : S.crates(o.x, o.z, o.r);
    if (S.mood === 'storm') S.weather = { k: 'rain', rate: 300 };
    if (/blossom|minster square/i.test(S.place)) S.weather = { k: 'snow', rate: 30, wind: 1 };
  },

  slum(S) {
    const B = S.B, inside = /tavern|bar\b|lounge|twist|tenement|longhouse|barn|billet/.test(S.place);
    if (inside) return den(S);
    S.tech = true;
    S.light = { mode: 'out', wet: 0.8, fogK: 1.3 }; B.wet = 1;
    B.cast = false; B.mat('concrete', [1.7, 1.7, 1.7]).floor(-80, S.z0 - 60, 80, S.z1 + 60, 0, 4); B.cast = true;
    const yard = /yard/.test(S.place);
    if (yard) S.scatter(16, 3, 20, 3.5, (x, y, z, i) => { const c = S.R.pick([0x7a2a20, 0x2a4a6a, 0x6a5a2a, 0x3a5a4a]); S.m('container', x, 0, z, (i % 2) * 1.57, 1, { tint: c }); if (i % 3) S.m('container', x, 2.6, z, (i % 2) * 1.57, 1, { tint: 0x555a60 }); });
    else S.street({ gap: 3, h0: 6, h1: 14, mat: S.R.pick(['corr', 'brick', 'wallc']), roof: false, alley: 3, trim: 'rust' });
    S.skyline(22, 'hab', 80, 200, 1.4);
    S.sides(9, 1.5, (x, z, s, i) => {
      if (i % 2) { S.p('drum', x, 0, z, 0, 1.2); S.fx('fire', x, 1.1, z, { s: 0.7 }); S.lamp(x, 2.2, z, 0xff8a3a, 20, 13, { flick: 1 }); }
      else { S.p('post', x, 0, z, 0, 1.3); B.glow(S.glowC, 5).blk(x, 5, z, 0.3, 0.3, 0.3); S.lamp(x, 4.8, z, S.lampC, 22, 15); }
      if (!yard && s > 0) B.plain(0x111111).tube([[-S.hw - 3, 7, z], [0, 5.8, z + 1], [S.hw + 3, 7.5, z]], 0.03, 4);
      if (!yard && i % 3 === 0) B.glow(S.R.pick([0xff3060, 0x30e0ff, 0xffa020]), 3).blk(x + s * 1.2, 4, z + 3, 0.15, 1.6, 0.8);
    });
    S.scatter(10, 0.5, 2.5, 0.8, (x, y, z, i) => S.p(S.R.pick(['drum', 'chestw', 'box', 'mcrate']), x, 0, z, i, 1.3));
    S.cover = o => o.tall ? S.crates(o.x, o.z, o.r, true) : o.v % 2 ? S.m('barrier', o.x, 0, o.z, o.v, 0.9) : S.crates(o.x, o.z, o.r);
    if (S.mood === 'storm') S.weather = { k: 'rain', rate: 300 };
  },

  dome(S) {
    const B = S.B;
    S.light = { mode: 'out', sky: 'night', gain: [0.3, 0.33, 0.45], fogC: [0.12, 0.12, 0.14], fogK: 0.5, powK: 0.9, exp: 1.15, az: 1.9, el: 0.9, envI: 2.2 };
    B.cast = false; B.mat('marble', 0xc8c8c8).floor(-60, S.z0 - 60, 60, S.z1 + 40, 0, 5); B.cast = true;
    S.noBack = true; S.street({ gap: 6, h0: 10, h1: 22, mat: 'marble', roof: false, alley: 6, win: 0xffe0b0 });
    // the dome ribs and the artificial sun
    B.cast = false; B.plain(0x8a8478, { metal: 0.8, rough: 0.4 });
    const R = 110;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, pts = []; for (let k = 0; k <= 10; k++) { const e = k / 10 * 1.5; pts.push([Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R * 0.8, Math.sin(a) * Math.cos(e) * R]); } B.tube(pts, 0.8, 5); }
    for (const e of [0.3, 0.6, 0.9, 1.2]) { const pts = []; for (let k = 0; k <= 32; k++) { const a = k / 32 * 6.283; pts.push([Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R * 0.8, Math.sin(a) * Math.cos(e) * R]); } B.tube(pts, 0.5, 4); }
    B.glow(0xffd890, 6).lathe(0, 55, -50, [[0, -6], [4, -4.5], [6, 0], [4, 4.5], [0, 6]], 16);
    B.cast = true;
    S.skyline(16, 'spire', 50, 95, 0.7);
    S.sides(8, 2, (x, z, s, i) => { S.m('lamppost', x, 0, z, 1.57); if (i % 2) S.m('statue', x + s * 1.5, 0, z + 4, -s * 1.57, 0.8); });
    if (/bistro/.test(S.place)) for (let i = 0; i < 6; i++) { const p = S.around(1, 4, 1.5); if (p) { S.p('side', p[0], 0, p[1], 0, 1.2); S.m('chair', p[0] + 1, 0, p[1], -1.57); S.m('chair', p[0] - 1, 0, p[1], 1.57); } }
    if (!S.has('cutter')) S.m('fountain', 0, 0, S.z0 - 6, 0, 1.3);
    S.cover = o => S.m('ruinpillar', o.x, 0, o.z, 0, o.r * 1.2, { sy: 0.6 });
  },

  arena(S) {
    const B = S.B, R = S.L.round ? S.hw : Math.max(S.hw, S.len / 2) + 2, spar = S.b.mode === 'spar';
    S.light = { mode: 'out', fogK: 0.5, az: -2.4 };
    B.cast = false; B.mat('sand', 0xc8b8a0, spar ? undefined : { alt: ['dirt', 0.36, 0xb0a090, 5, 0] }).floor(-R - 30, -R - 30, R + 30, R + 30, 0, 6);
    if (spar) B.mat('mosaic', 0xb0a898).lathe(0, 0.015, 0, [[R * 0.7, 0], [0, 0]], 40);
    B.cast = true;
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, w = 2 * Math.PI * (R + 1) / n + 0.3, front = Math.cos(a) > 0.55;
      B.at(Math.sin(a) * (R + 1), 0, Math.cos(a) * (R + 1), a + Math.PI, () => {
        B.mat('ashlar', 0xc0b4a0).box(-w / 2, 0, -1, w / 2, front ? 1.2 : 3.5, 0);
        if (front) return;
        for (let t = 0; t < 6; t++) B.mat('blocks', 0xb0a898).box(-w / 2 - t * 0.25, 0, -2.5 - t * 1.5, w / 2 + t * 0.25, 4.3 + t * 1.1, -1 - t * 1.5);
        B.push(0, 10, -10.5); B.mat('ashlar', 0xc0b4a0).archWall(w + 3.4, 8, 1.2, w * 0.7, 6.5, { pointed: false, n: 5 }); B.pop();
        B.box(-w / 2 - 1.7, 0, -11, w / 2 + 1.7, 10, -10);
        if (S.det > 0.5) { B.lathe(0, 18, -10.5, [[0.5, 0], [0.5, 0.8], [0.3, 1], [0, 3.5]], 4, { flat: true, a0: 0.785 }); B.plain(0x2a2a2a, { metal: 0.8 }).cyl(w / 2, 18, -10.5, 0.06, 5, 5); B.mat('ashlar', 0xc0b4a0); }
        if (i % 3 === 0) S.m('banner', 0, 17, -9.6, 0, 1.5, { tint: spar ? 0x1e3a6a : 0x1e5a30, double: true });
        B.mat('ashlar', 0xa89c88).box(-w / 2, 3.5, -1.1, w / 2, 3.75, 0.15, '');
        if (i % 2 === 0) { B.mat('ashlar', 0xb0a490).blk(0, 0, 0.15, 0.9, 3.5, 0.3); }
        else { B.push(0, 0, 0.05); B.plain(0x0a0806).box(-0.9, 0, 0, 0.9, 2.6, 0.03); B.mat('ashlar', 0xa89c88).archWall(2.6, 3.2, 0.3, 1.8, 2.7, { pointed: false, n: 4 }); B.pop(); }
        if (!spar && S.det > 0.5) { B.cast = false; for (let k = 0; k < 7; k++) { const t = S.R.int(0, 5); S.m('onlooker', S.R.range(-w / 2, w / 2), 4.3 + t * 1.1, -1.8 - t * 1.5, S.R.range(-0.5, 0.5), S.R.range(0.95, 1.1), { tint: S.R.pick([0x4a3a30, 0x6a5a48, 0x2e4a34, 0x6a2a20, 0x8a8070]) }); } B.cast = true; }
      });
      if (i % 4 === 0 && !front) { const x = Math.sin(a) * (R + 1.5), z = Math.cos(a) * (R + 1.5); S.m('brazier', x, 3.5, z, 0, 1.3); S.fx('fire', x, 5, z, { rate: 14, s: 1.2 }); S.lamp(x * 0.9, 6, z * 0.9, 0xff8a3a, 30, 18, { flick: 1 }); }
    }
    if (!spar) { B.cast = false; B.plain(0xc8a040, { metal: 1, rough: 0.35 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, pts = []; for (let k = 0; k <= 8; k++) { const e = k / 8 * 1.5; pts.push([Math.cos(a) * Math.cos(e) * (R + 12), 18 + Math.sin(e) * 18, Math.sin(a) * Math.cos(e) * (R + 12)]); } B.tube(pts, 0.4, 5); } B.cast = true; }
    S.cover = o => S.m('ruinpillar', o.x, 0, o.z, o.v, o.r * 1.2, { sy: 0.7 });
  },

  ruins(S) {
    const B = S.B, hot = S.mood === 'fire';
    S.light = { mode: 'out', wet: S.mood === 'storm' ? 0.8 : 0, fogK: 1 }; B.wet = 1;
    S.terrain(hot ? 'ash' : 'rubble', hot ? [1.3, 1.25, 1.25] : 0x9a948c, { amp: 5, edge: 12, alt: hot ? ['rubble', 0.4, 0x6a625c, 4, 0] : ['dirt', 0.4, 0x9a9088, 5, 0] }); S.grit(40);
    S.scatter(S.long ? 26 : 16, 3, 22, 3, (x, y, z, i) => {
      const h = S.R.range(3, 10), w = S.R.range(4, 9);
      B.at(x, y - 0.5, z, S.face(x, z) + S.R.range(-0.4, 0.4), () => {
        B.mat(i % 2 ? 'blocks' : 'brick', 0x9a948c);
        if (i % 3 === 0) B.archWall(w, h + 3, 1, w * 0.5, h, { n: 5 });
        else {
          B.extrude([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.4], [w * 0.2, h * 0.55], [w * 0.1, h * 0.8], [-w * 0.2, h * 0.75], [-w / 2, h]], -0.5, 0.5);
          if (S.det > 0.5) { // loose courses and bent iron along the broken top
            const top = [[-0.5, 1], [-0.2, 0.75], [0.1, 0.8], [0.2, 0.55], [0.5, 0.4]];
            for (let k = 0; k < 7; k++) { const j = k % 4, t = ((k * 0.37 + i * 0.21) % 0.8) + 0.1, px = (top[j][0] + (top[j + 1][0] - top[j][0]) * t) * w, py = (top[j][1] + (top[j + 1][1] - top[j][1]) * t) * h; B.blk(px, py - 0.3, ((k % 3) - 1) * 0.15, 0.5 + (k % 3) * 0.2, 0.5 + (k % 2) * 0.35, 0.7); }
            B.plain(0x3a2418, { metal: 0.6, rough: 0.7 }); for (let k = 0; k < 3; k++) { const px = w * (0.25 + k * 0.08), py = h * (0.52 - k * 0.04); B.tube([[px, py - 0.2, 0], [px + 0.1, py + 0.7, 0.05], [px + 0.5, py + 1.1, 0.2 * k]], 0.025, 4); }
          }
        }
      });
    });
    S.scatter(20, 1, 15, 1.2, (x, y, z, i) => S.m(i % 3 ? 'rubble' : 'ruinpillar', x, y, z, i, S.R.range(0.8, 1.8)));
    S.skyline(12, 'spire', 90, 200);
    if (hot) S.scatter(6, 2, 15, 3, (x, y, z) => S.fire(x, z, 1.4, y));
    S.cover = o => o.tall ? B.at(o.x, 0, o.z, o.v, () => B.mat('blocks', 0x9a948c).extrude([[-1.5, 0], [1.5, 0], [1.5, 1.8], [0.3, 2.5], [-1.5, 2.2]], -0.6, 0.6)) : o.v % 2 ? S.m('rubble', o.x, 0, o.z, o.v, o.r * 1.1, { sy: o.r * 1.3 }) : S.m('ruinpillar', o.x, 0, o.z, o.v, o.r * 1.2, { sy: 0.8 });
    S.weather = hot ? { k: 'ember', rate: 25 } : S.mood === 'storm' ? { k: 'rain', rate: 300 } : { k: 'ash', rate: 12 };
  },

  battle(S) {
    const B = S.B, city = S.has('gate') || S.has('titan');
    S.tech = true;
    S.light = { mode: 'out', fogK: 1.0 };
    if (city) { B.cast = false; B.mat('paving', 0x8a8480).floor(-100, S.z0 - 100, 100, S.z1 + 60, 0, 6); B.cast = true; S.noBack = true; S.street({ gap: 10, h0: 14, h1: 28, mat: 'ashlar', tint: 0x8a8480, alley: 8 }); S.skyline(20, 'mix'); }
    else {
      S.terrain('ash', [1.3, 1.25, 1.25], { amp: 8, alt: ['scree', 0.42, 0x6e6864, 7, 0.5] }); S.grit(60, 0x807878);
      S.scatter(10, 4, 30, 3, (x, y, z, i) => S.rock(x, y, z, S.R.range(1.5, 3), 0x807878));
      S.scatter(8, 30, 80, 10, (x, y, z, i) => S.crag(x, y - 1, z, S.R.range(25, 45), 0x706a66, i));
      S.scatter(4, 10, 30, 5, (x, y, z, i) => S.m(i % 2 ? 'container' : 'tank', x, y - 0.6, z, i, 1.3, { tint: 0x4a4038, rz: 0.2, glow: 0xff6020 }));
    }
    S.scatter(S.long ? 24 : 14, 1.5, 9, 1.8, (x, y, z, i) => [() => S.m('barricade', x, y, z, S.face(x, z)), () => S.m('rubble', x, y, z, i, 1.6), () => S.m('ammo', x, y, z, i, 1.3), () => S.m('ruinpillar', x, y, z, i, 1.5)][i % 4]());
    S.scatter(S.long ? 10 : 6, 3, 25, 4, (x, y, z) => S.fire(x, z, S.R.range(1.2, 2.2), y));
    for (let i = 0; i < 4; i++) S.fx('smoke', S.R.range(-30, 30), 0, S.z0 - S.R.range(10, 30), { rate: 1.5, s: 3 });
    S.cover = o => o.v % 3 === 0 ? S.m('barricade', o.x, 0, o.z, S.face(o.x, o.z), 0.8, { sy: 1.2 }) : o.v % 3 === 1 ? S.m('rubble', o.x, 0, o.z, o.v, o.r, { sy: o.r * 1.4 }) : S.m('barrier', o.x, 0, o.z, o.v, 0.9, { sy: 1.2 });
    S.weather = { k: 'ember', rate: 30, c: S.mood === 'warp' ? [2.5, 0.8, 4] : undefined };
    S.bombard = 0.5;
  },

  dream(S) {
    const B = S.B, c = rgb(S.glowC);
    S.light = { mode: 'warp', warpCols: [[c[0] * 0.02, c[1] * 0.02, c[2] * 0.03], [c[0] * 0.3 + 0.04, c[1] * 0.3 + 0.04, c[2] * 0.3 + 0.05], S.M.sun.map(v => v * 0.4)], fogK: 0.8 };
    B.cast = false;
    B.mat('onyx', [1.5, 1.5, 1.6], { r: 0.5 }).box(-S.hw - 1, -2, S.z0 - 1, S.hw + 1, 0, S.z1 + 14);
    B.glow(S.glowC, 2); for (const s of [-1, 1]) B.box(s * (S.hw + 1) - 0.05, 0, S.z0 - 1, s * (S.hw + 1) + 0.05, 0.05, S.z1 + 14); B.box(-S.hw - 1, 0, S.z0 - 1.05, S.hw + 1, 0.05, S.z0 - 0.95);
    B.cast = true;
    const kinds = S.mood === 'sepia' ? ['c_window', 'chair', 'statue', 'lamppost'] : ['ruinpillar', 'statue', 'pillar', 'grave', 'monolith', 'deadtree'];
    for (let i = 0; i < S.n(S.long ? 60 : 36); i++) {
      const p = S.around(3, 40, 2); if (!p) continue;
      const y = S.R.range(-6, 14), k = S.R.pick(kinds);
      B.mat('onyx', 0xffffff).cbox(p[0], y - 1, p[1], 4, 1, 4, 0.3);
      S.m(k, p[0], y, p[1], S.face(p[0], p[1]), S.R.range(1, 2.2), { glow: S.glowC, rz: S.R.range(-0.2, 0.2) });
    }
    for (let i = 0; i < 5; i++) { const a = Math.PI + (i - 2) * 0.5; B.at(Math.sin(a) * 45, -5, S.cz + Math.cos(a) * (45 + S.len / 2), a, () => B.mat('ashlar', 0x8a8a90).archWall(14, 30, 2, 9, 24)); }
    S.sides(10, 0.5, (x, z) => { S.lamp(x, 3, z, S.glowC, 16, 14); S.fx('motes', x, 0, z, { rate: 3, c: mul(S.glowC, 2.5) }); });
    S.cover = o => S.m('monolith', o.x, 0, o.z, o.v, o.r * 0.7, { sy: 0.35, glow: S.glowC, mul: 0x606068 });
    S.weather = { k: 'mote', rate: 16, c: mul(S.glowC, 2) };
  },

  void(S) { ENV.dream(S); },
};
function fixLast(S) { const e = S.emit[S.emit.length - 1], v = new THREE.Vector3(e.x, e.y, e.z).applyMatrix4(S.B.M); Object.assign(e, { x: v.x, y: v.y, z: v.z }); }

// A hibernation tomb of black basalt, its doors forced and gold light spilling out.
function tombGate(S, z) {
  const B = S.B, bas = [1.5, 1.55, 1.7], o = { size: [8, 8] };
  B.at(0, 0, z, 0, () => {
    B.snow = 0.7;
    B.mat('basalt', bas, o).archWall(26, 20, 6, 8, 13);
    B.mat('onyx', [1.8, 1.8, 2], { size: [4, 4] });
    B.push(0, 0, 3.3); B.archWall(12, 16, 1.2, 8.4, 13.4); B.pop();
    B.push(0, 0, 4.1); B.archWall(10, 15, 0.8, 8, 13); B.pop();
    B.plain(0x080604).box(-4, 0, -2.9, 4, 13, -2.8);
    B.glow(0xff9030, 0.5).box(-3.2, 0, -2.8, 3.2, 10, -2.75); B.glow(0xffa848, 1.1).box(-2.2, 0, -2.75, 2.2, 8, -2.7); B.glow(0xffc070, 2.2).box(-1.1, 0, -2.7, 1.1, 6, -2.65);
    B.mat('basalt', bas, o); for (let k = 0; k < 3; k++) { B.push(0, 0, -2.2 + k * 0.9); B.archWall(8.2, 13.2, 0.4, 3.4 + k * 1.6, 7 + k * 2); B.pop(); }
    for (const s of [-1, 1]) B.at(s * 4, 0, 0.5, s * 1.1, () => { B.mat('plate', 0x6a645c).box(s > 0 ? -4 : 0, 0, -0.25, s > 0 ? 0 : 4, 10, 0.25); B.plain(0x8a6a30, { metal: 1, rough: 0.4 }); for (let k = 0; k < 4; k++) B.box(s > 0 ? -3.8 : 0.2, 1.5 + k * 2.3, 0.25, s > 0 ? -0.2 : 3.8, 1.8 + k * 2.3, 0.32); });
    B.mat('basalt', bas, o);
    B.box(-14, 20, -3.6, 14, 21.5, 3.6, '');
    for (let i = 0; i < 5; i++) B.box(-30 + i * 4, -4, -34 + i * 3, 30 - i * 4, 14 + i * 7, -3 - i * 3);
    for (const s of [-1, 1]) {
      B.cbox(s * 15, -2, 0, 7, 30, 8, 0.6); B.cbox(s * 15, 28, 0, 5, 6, 6, 0.4); B.lathe(s * 15, 34, 0, [[3.4, 0], [0, 12]], 4, { flat: true, a0: Math.PI / 4 });
      for (let k = 0; k < 3; k++) B.cbox(s * (20 + k * 4), -2, -1, 2.5, 16 - k * 4, 6 - k, 0.3);
      B.glow(0xffb050, 2.5); for (let k = 0; k < 4; k++) B.blk(s * 15, 8 + k * 5, 4.02, 0.5, 3, 0.1);
      B.mat('basalt', bas, o);
    }
    B.lathe(0, 42, -20, [[9, 0], [7, 8], [0, 30]], 8, { flat: true });
    S.m('aquila', 0, 17.6, 3.4, 0, 2.2);
    B.mat('onyx', [1.8, 1.8, 2], { size: [4, 4] }); for (let i = 0; i < 3; i++) B.box(-9 + i, -1, 3, 9 - i, 0.5 - i * 0.16, 5 + i * 1.3);
    B.snow = 1;
  });
  for (const s of [-1, 1]) { S.m('statue', s * 9.5, 0, z + 7, -s * 0.3, 1.8, { saint: s < 0, mul: 0xb0b4bc }); S.brazier(s * 5.5, z + 9); }
  S.lamp(0, 4, z + 6, 0xffa850, 50, 24); S.lamp(0, 14, z + 14, 0x90b0ff, 60, 30);
  S.shafts.push({ a: [0, 6, z], b: [0, 0, z + 22], w: 3 }); S.shaftC = 0xffb060;
}

export function hut(S, x, z, ry) {
  const B = S.B; B.at(x, 0, z, ry, () => {
    B.mat('concrete', [1.8, 1.8, 1.9]).box(-4.3, -3, -6.3, 4.3, 0.6, 0.3);
    B.mat('corr', 0x8a9098).box(-4, 0.6, -6, 4, 4, 0); B.mat('plate', 0x707880).box(-4.3, 4, -6.3, 4.3, 4.4, 0.3, '');
    for (const s of [-1, 1]) B.blk(s * 4, 0.6, 0, 0.4, 3.4, 0.4);
    B.blk(1.5, 4.4, -3.5, 2, 1, 1.6); B.beam([-2.5, 4.4, -4], [-2.5, 7, -4], 0.25, 8); B.beam([-3.6, 3.4, 0.15], [3.6, 3.4, 0.15], 0.1, 6);
    B.plain(0x202428, { metal: 0.6 }).blk(-1.5, 0.6, 0.05, 1.4, 2.3, 0.1).blk(1.8, 1.8, 0.04, 1.9, 1.2, 0.1); B.glow(0xffb060, 1.6).blk(1.8, 1.95, 0.08, 1.6, 0.9, 0.1);
    B.plain(0x202428).blk(1.8, 1.95, 0.14, 0.08, 0.9, 0.05); B.glow(0xff5020, 4).blk(-1.5, 3.05, 0.1, 0.3, 0.15, 0.15);
    B.mat('tread').box(-2.4, -1, 0.3, -0.6, 0.3, 1.2);
    S.lamp(1.8, 2.8, 1.5, 0xffb060, 14, 12);
  });
}

function den(S) {
  const B = S.B, bar = /tavern|bar|lounge|twist/.test(S.place), wood = /longhouse|barn|tavern/.test(S.place);
  S.light = { mode: 'in', probe: 'works', pow: 1.0, fogK: 1.2 };
  S.room({ floor: wood ? 'planks' : 'concrete', ft: wood ? 0xb0a090 : [1.8, 1.7, 1.6], wall: wood ? 'planks' : 'brick', wt: 0x9a8c80, ceil: 'planks', ct: 0x605850, H: 7.5, side: 2.5, back: 4 });
  B.cast = false; B.mat('wood', 0x907860); for (let z = S.Z0 + 2; z < S.Z1; z += 4) { B.box(-S.X, S.H - 0.5, z, S.X, S.H, z + 0.4, 't'); for (const s of [-1, 1]) B.blk(s * (S.X - 0.2), 0, z, 0.4, S.H, 0.4); } B.cast = true;
  S.hang(7, (x, z) => S.hangLamp(x, 4.6, z));
  if (bar) {
    const z = S.z0 - 1.5; B.mat('wood', 0xc0a080).cbox(0, 0, z, S.hw * 1.4, 1.1, 0.9); B.mat('wood', 0x806050).box(-S.hw * 0.72, 1.1, z - 0.6, S.hw * 0.72, 1.2, z + 0.6, '');
    for (let r = 0; r < 3; r++) { B.mat('wood').box(-S.hw * 0.7, 1.5 + r * 0.8, S.Z0, S.hw * 0.7, 1.56 + r * 0.8, S.Z0 + 0.5, ''); for (let x = -S.hw * 0.65; x < S.hw * 0.65; x += 0.35 / S.det) B.glow(S.R.pick([0xc07020, 0x40a060, 0xa03020, 0x6080c0]), 0.5).cyl(x, 1.56 + r * 0.8, S.Z0 + 0.3, 0.08, S.R.range(0.3, 0.5), 6, 0.04); }
    B.glow(S.glowC, 3).box(-2, 4.6, S.Z0 + 0.1, 2, 5, S.Z0 + 0.2); S.lamp(0, 4, S.Z0 + 2, S.glowC, 25, 14);
    S.sides(5, 1.2, (x, z) => { S.m('table', x, 0, z); S.m('c_bottle', x, 0.81, z, z, 1.3); });
  } else {
    S.sides(5, 1.3, (x, z, s, i) => (i % 2 ? S.m('bed', x, 0, z) : S.crates(x, z, 0.8)));
    S.p('barrel', -S.hw * 0.5, 0, S.z0 - 1.5, 0, 1.3); S.m('table', S.hw * 0.4, 0, S.z0 - 1.5);
  }
  S.cover = o => o.v % 2 ? (S.m('table', o.x, 0, o.z, o.v, 1.1), S.m('c_bottle', o.x, 0.9, o.z, 0, 1.4)) : S.crates(o.x, o.z, o.r, o.tall);
}

function terrace(S) {
  const B = S.B, under = S.has('ocean');
  S.light = under ? { mode: 'warp', warpCols: [[0.005, 0.02, 0.03], [0.03, 0.16, 0.2], [0.1, 0.4, 0.45]], fogK: 0.7 } : { mode: 'out', fogK: 0.35, az: -1.8 };
  B.cast = false; B.mat('marble', 0xc8c0b0).box(-S.hw - 3, -20, S.z0 - 3, S.hw + 3, 0, S.z1 + 30); B.cast = true;
  B.mat('marble', 0xd8d0c0);
  const rail = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0); B.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, () => {
      B.box(-L / 2, 1, -0.25, L / 2, 1.2, 0.25, '').box(-L / 2, 0, -0.25, L / 2, 0.2, 0.25);
      const st = S.det < 0.5 ? 1.5 : 0.6; for (let x = -L / 2; x <= L / 2; x += st) B.lathe(x, 0.2, 0, [[0.12, 0], [0.16, 0.3], [0.08, 0.6], [0.12, 0.8]], 6);
    });
  };
  const X = S.hw + 2.6, Z = S.z0 - 2.6;
  rail(-X, Z, X, Z); rail(-X, Z, -X, S.z1 + 20); rail(X, Z, X, S.z1 + 20);
  if (under) {
    B.cast = false; B.plain(0x8a7a50, { metal: 1, rough: 0.3 });
    for (let z = Z; z < S.z1 + 20; z += 5) { const pts = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; pts.push([Math.cos(a) * X, Math.sin(a) * 10, z]); } B.tube(pts, 0.15, 6); }
    B.cast = true;
    for (let i = 0; i < 20; i++) { const a = S.R.range(0, 6.28), r = S.R.range(25, 70); S.m('stalag', Math.sin(a) * r, -20, Math.cos(a) * r, i, S.R.range(3, 7), { mul: 0x608080 }); }
    S.weather = { k: 'mote', rate: 20, c: [0.5, 1.5, 1.4] };
    for (let i = 0; i < 6; i++) S.shafts.push({ a: [S.R.range(-10, 10), 30, S.R.range(-20, 5)], b: [S.R.range(-8, 8), 0, S.R.range(-10, 8)], w: 1.5 });
    S.shaftC = 0x60e0c0;
  } else {
    S.liquid(-600, -700, 600, 300, -14, { c1: 0x0e2a3a, c2: 0x081824, scale: 0.015, wave: 1.2 });
    B.cast = false; B.mat('rock', 0x9a948c).terrain(-400, -500, 400, -150, 40, (x, z) => -30 + Math.max(0, S.N(x * 0.008, z * 0.008) - 0.45) * 260 * smooth((-z - 150) / 80)); B.cast = true;
    for (const s of [-1, 1]) for (let z = Z; z < S.z1; z += 8) { B.mat('marble', 0xd8d0c0).cyl(s * X, 0, z, 0.35, 6, 10); }
    S.house(-X - 14, S.cz + 6, 1.57, 26, 12, 10, { mat: 'plaster', tint: 0xe0d4c0 });
    B.mat('rock').box(-X - 30, -20, S.cz - 10, -X, 0, S.cz + 30);
  }
  S.sides(7, 1.3, (x, z, s, i) => { S.m('plinth', x, 0, z); if (S.kit.models.bust) S.p('bust', x, 1.07, z, -s * 1.57, 1.5); else for (let k = 0; k < 3; k++) B.card(LEAF, LEAVES.leaf, x, 1, z, 1.6, 1.6, k); if (S.M.dark || S.mood === 'dusk' || under) S.lamp(x, 3, z, S.lampC, 14, 12); });
  S.cover = o => { S.m('plinth', o.x, 0, o.z, 0, 1.2); };
}

function viewport(S, kind) {
  const B = S.B, X = S.X, H = S.H, Z = S.Z0;
  B.cast = false; B.mat('plate', 0x6a6e74);
  B.box(-X, 0, Z - 0.5, X, 1.2, Z + 0.3).box(-X, H - 1.5, Z - 0.5, X, H, Z + 0.3, '');
  const n = Math.max(2, Math.round(X / 3)); for (let i = 0; i <= n; i++) B.blk(-X + i * 2 * X / n, 0, Z, 0.5, H, 0.8);
  B.cast = true;
  const prev = S.light;
  S.light = { ...prev, after: u => {
    if (kind === 'space') { u.uMode.value = 1; u.uA.value.setRGB(0.3, 0.15, 0.4); u.uB.value.setRGB(0.1, 0.2, 0.5); u.uPlanet.value.set(0.35, -0.12, -1, 0.3); u.uPlanetC.value.set(0x6a88b0); u.uMisc.value.set(0, 0, 1, 0); }
    else { u.uMode.value = 3; u.uA.value.setRGB(0.5, 0.3, 0.25); u.uB.value.setRGB(0.1, 0.08, 0.1); u.uC.value.setRGB(0, 0, 0); }
  } };
  if (kind === 'city') { B.cast = false; for (let i = 0; i < 30; i++) S.m(i % 3 ? 'hab' : 'spire', S.R.range(-150, 150), -60, Z - S.R.range(50, 200), i, S.R.range(1, 2)); B.cast = true; }
  else { const w = craft('warship'); w.position.set(-40, 10, Z - 160); w.rotation.y = 1.2; S.group.add(w); }
}

function trainRoof(S) {
  const B = S.B;
  B.snow = 0.25;
  B.mat('tread', [1.1, 1.15, 1.25]).box(-S.hw - 0.5, -5, S.z0 - 60, S.hw + 0.5, 0, S.z1 + 40);
  B.plain(0x30343a, { metal: 0.8, rough: 0.4 }); for (const s of [-1, 1]) { B.box(s * (S.hw + 0.3) - 0.2, 0, S.z0 - 60, s * (S.hw + 0.3) + 0.2, 0.35, S.z1 + 40); for (let z = S.z0 - 40; z < S.z1 + 20; z += 6) B.cbox(s * (S.hw + 0.2), 0, z, 0.5, 0.6, 1.5); }
  B.plain(0x1e3a6a, { metal: 0.5, rough: 0.35 }); for (const s of [-1, 1]) B.box(s * (S.hw + 0.5) - 0.05, -2.5, S.z0 - 60, s * (S.hw + 0.5) + 0.05, -1.8, S.z1 + 40);
  B.plain(0x151515); for (let z = S.z0; z <= S.z1; z += 16) B.box(-S.hw - 0.6, -0.02, z, S.hw + 0.6, 0.01, z + 0.4);
  S.m('loco', 0, -5, S.z0 - 70, Math.PI, 1.6);
  // scrolling landscape
  const T = new Builder({ lite: !!S.q.lite }); T.snow = 1; T.cast = false; const keep = S.B; S.B = T;
  T.mat('snow', [1.5, 1.55, 1.7]).terrain(-250, -200, 250, 0, 40, (x, z) => -6 + Math.max(0, Math.abs(x) - 15) * 0.5 * (0.4 + S.N(x * 0.02, Math.sin(z / 200 * 6.283) * 2)));
  for (let i = 0; i < S.n(70); i++) { const s = i % 2 ? 1 : -1, x = s * S.R.range(14, 80), z = S.R.range(-200, 0); S.farTree(x, -6 + Math.max(0, Math.abs(x) - 15) * 0.5 * (0.4 + S.N(x * 0.02, Math.sin(z / 200 * 6.283) * 2)), z, S.R.range(1, 1.8), 'pine'); }
  S.B = keep;
  const a = T.build(), b = a.clone(); S.group.add(a, b);
  let off = 0; S.ticks.push(dt => { off = (off + dt * 30) % 200; a.position.z = off + 60; b.position.z = off - 140; });
  S.weather = { k: 'snow', rate: 160, wind: 2 };
  S.cover = () => {};
}

function ghul_(S) {
  const B = S.B, gc = S.mood === 'fire' ? 0xff7030 : S.mood === 'warp' ? 0xc060ff : 0x50ff90, c = rgb(gc), gorge = S.has('gorge') || /gorge/.test(S.place);
  S.light = { mode: 'warp', warpCols: [[0.005, 0.01, 0.01], [c[0] * 0.1 + 0.03, c[1] * 0.1 + 0.03, c[2] * 0.1 + 0.04], [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3]], fogK: 0.35 };
  if (S.has('barque')) {
    B.cast = false; B.mat('onyx', [1.3, 1.3, 1.3], { r: 0.8 }).lathe(0, -30, 0, [[S.hw * 0.6, 0], [S.hw * 1.45, 28], [S.hw * 1.45, 30], [0, 30]], 8, { flat: true, a0: Math.PI / 8 }); B.cast = true;
    B.glow(gc, 2).lathe(0, -0.4, 0, [[S.hw * 1.455, 0], [S.hw * 1.455, 0.3]], 8, { flat: true, a0: Math.PI / 8 });
    S.m('barque', 10, -5, -130, 1.25, 1.1, { emit: 1 }); S.lamp(0, 40, -70, gc, 3000, 160);
    for (let i = 0; i < 10; i++) { const a = Math.PI + (i - 4.5) * 0.35; S.m('obelisk', Math.sin(a) * (S.hw * 1.3), 0, Math.cos(a) * (S.hw * 1.3), a, 0.5); if (i % 3 === 0) S.lamp(Math.sin(a) * S.hw, 5, Math.cos(a) * S.hw, gc, 14, 18); }
    for (let i = 0; i < 14; i++) S.m('asteroid', S.R.range(-150, 150), S.R.range(-60, 20), S.R.range(-200, -60), i, S.R.range(4, 14), { mul: 0x404048 });
  } else {
    const tomb = S.has('mausoleum');
    S.terrain('basalt', [1.5, 1.5, 1.6], { amp: 6, shape: gorge ? (x, z, h, o) => (Math.abs(x) > S.hw ? smooth((Math.abs(x) - S.hw - 1) / 8) * 40 + h : h * 0.3) : tomb ? (x, z, h) => h * (z < S.z0 ? 0.25 : 0.8) : undefined });
    if (tomb) for (let i = 0; i < 6; i++) S.claim(0, S.z0 - 4 - i * 6, 5);
    S.scatter(12, gorge ? 0.5 : 3, gorge ? 2 : 30, 2, (x, y, z, i) => { S.m('obelisk', x, y - 0.5, z, i, gorge ? 0.5 : S.R.range(0.6, 1.6)); if (i % 3 === 0) S.lamp(x * 0.9, 3, z, gc, 20, 15); });
    if (gorge) {
      // engraved walls: leaning blades of black stone cut with glyphs
      B.cast = false;
      for (let z = S.z1 + 6, i = 0; z > S.z0 - 70; z -= 5.5, i++) for (const s of [-1, 1]) {
        const x = s * (S.hw + S.R.range(3.5, 6)), h = S.R.range(14, 34), w = S.R.range(2.2, 3.6), zz = z + S.R.range(-1.5, 1.5);
        B.push(x, -2, zz, -s * Math.PI / 2 + S.R.range(-0.3, 0.3), 1, -S.R.range(0.08, 0.22));
        B.mat('onyx', [1.5, 1.6, 1.6], { size: [9, 9] }).lathe(0, 0, 0, [[w, 0], [w * 0.9, h * 0.6], [w * 0.55, h * 0.85], [0, h]], 6, { flat: true, a0: Math.PI / 6, sz: 0.7 });
        B.glow(gc, 1.6);
        for (let k = 0, n = S.n(7); k < n; k++) { const y = 4 + k * 1.5, f = w * 0.866 * 0.7 * (1 - 0.1 * y / (h * 0.6)); if (y > h * 0.55) break; for (let j = 0; j < 3; j++) if (S.R() < 0.7) B.blk((j - 1) * 0.6, y, f + 0.02, S.R.range(0.12, 0.45), S.R.range(0.15, 1), 0.12); }
        B.pop();
      }
      B.cast = true;
      for (let i = 0; i < 6; i++) S.m('obelisk', (i - 2.5) * 8 + S.R.range(-2, 2), -2, S.z0 - 22 - S.R.range(0, 30), i, S.R.range(1.4, 2.6));
      S.lamp(0, 10, S.z0 - 25, gc, 200, 50);
    }
    if (!gorge) { S.grit(60, 0x606868); S.scatter(14, 1, 20, 1, (x, y, z) => S.rock(x, y, z, S.R.range(0.6, 1.8), 0x707878)); }
  }
  if (S.has('mausoleum')) {
    // The tomb of Yssarile: a stepped black octagon, ribbed with blades and hung with the forty-three lamps of Glaw's adepts.
    const R0 = 62, cz = S.z0 - 42 - R0 * 0.92, g = 0x50ff90, ap = Math.cos(Math.PI / 8);
    S.light = { mode: 'warp', az: 0.9, warpCols: [[0.01, 0.016, 0.018], [0.07, 0.13, 0.12], [0.12, 0.3, 0.22]], fogK: 0.22 };
    B.cast = false;
    const stone = () => B.mat('onyx', [1.7, 1.9, 1.9], { size: [14, 14], r: 1.2 }), oct = { flat: true, a0: Math.PI / 8 };
    let y = -6, r = R0, lamps = 0;
    for (let i = 0; i < 6; i++) {
      const h = i ? 11 : 24, r1 = r - (i ? 3 : 5), face = r1 * ap;
      stone().lathe(0, y, cz, [[r, 0], [r1, h], [r1 + 1.2, h + 0.6], [r1 + 1.2, h + 2], [r1 - 8, h + 2]], 8, oct);
      B.glow(g, 0.6).lathe(0, y + h + 1.1, cz, [[r1 + 1.25, 0], [r1 + 1.25, 0.18]], 8, oct);
      for (let k = -2; k <= 2; k++) {
        const a = k * Math.PI / 4, half = r1 * Math.sin(Math.PI / 8);
        B.at(0, y, cz, a, () => {
          // buttress blades
          const nb = i ? 3 : 6;
          for (let j = 0; j <= nb; j++) {
            const bx = (j / nb * 2 - 1) * half * 0.92; if (!i && !k && Math.abs(bx) < 9) continue;
            stone().strut([bx, 0, r * ap + 1], [bx, h + 5 + (j % 2) * 3, face - 0.5], i ? 1.6 : 2.4, 3.5);
          }
          // engraved courses
          B.glow(g, 0.45);
          for (let row = 0; row < (i ? 2 : 4); row++) for (let j = 0, n = S.n(i ? 10 : 18); j < n; j++) {
            if (S.R() < 0.5) continue; const gx = (j / n * 2 - 1) * half * 0.85, gy = (i ? 3 : 8) + row * 3.2; if (!i && !k && Math.abs(gx) < 10) continue;
            B.blk(gx, gy, (r + (r1 - r) * gy / h) * ap + 0.1, S.R.range(0.2, 1.2), S.R.range(0.2, 1.4), 0.8);
          }
          // lamp platforms
          if (Math.abs(k) <= 1 && i < 5) for (let j = 0; j < 3 && lamps < 43; j++) {
            const lx = (j - 1) * half * 0.6 + S.R.range(-1.5, 1.5); if (!i && !k && j === 1) continue; lamps++;
            const ly = (i ? 2 : 8) + S.R.range(0, 5), lz = (r + (r1 - r) * ly / h) * ap + 2;
            B.plain(0x1a1c1c, { metal: 0.7, rough: 0.5 }).blk(lx, ly, lz, 4, 0.5, 4, ''); B.beam([lx + 1.5, ly, lz + 1.5], [lx + 1.5, ly + 3, lz + 1.5], 0.12, 5);
            B.glow(0xffd9a0, 5).lathe(lx + 1.5, ly + 2.8, lz + 1.5, [[0, 0], [0.8, 0.6], [0, 1.2]], 6);
          }
        });
      }
      y += h + 2; r = r1 - 8;
    }
    stone().lathe(0, y, cz, [[r + 6, 0], [r * 0.7, 14], [1.5, 40], [0, 60]], 8, oct);
    B.glow(g, 2.5).lathe(0, y + 14, cz, [[r * 0.7 + 0.2, 0], [r * 0.7 - 0.2, 1.2]], 8, oct);
    // the gate
    B.at(0, -1, cz + R0 * ap - 1, 0, () => {
      B.push(0, 0, 0);
      for (const s of [-1, 1]) {
        stone().lathe(s * 10, -3, 1, [[4.5, 0], [4, 20], [2.6, 30], [0, 40]], 4, { flat: true, a0: Math.PI / 4 });
        stone().strut([s * 9, 22, 0], [0, 31, -1], 4, 5);
        B.glow(g, 1.6).strut([s * 6.4, 0, 2.6], [s * 6.4, 19, 2.6], 0.4).strut([s * 6.4, 19, 2.6], [0, 26, 2.6], 0.4);
      }
      B.plain(0x101614, { metal: 0.7, rough: 0.35 }).extrude([[-6, 0], [6, 0], [6, 19], [0, 25.5], [-6, 19]], -6, 2.2);
      // the doors stand ajar on a seam of light
      B.glow(0x70ffb0, 2.2).extrude([[-1.3, 0], [1.3, 0], [1.1, 19], [0, 24], [-1.1, 19]], 2.2, 2.3);
      B.glow(g, 0.9);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const y0 = 3 + i * 3.4; B.strut([s * 2, y0, 2.25], [s * 5.2, y0 + 1.6, 2.25], 0.22); B.strut([s * 5.2, y0 + 1.6, 2.25], [s * 5.2, y0 + 3, 2.25], 0.22); }
      stone(); for (let i = 0; i < 5; i++) B.blk(0, -2, 5 + i * 1.6, 16 + i * 2, 3.4 - i * 0.3, 2);
      B.pop();
    });
    B.cast = true;
    // processional way
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const z = S.z0 - 8 - i * 7; S.m('obelisk', s * (9 + i * 0.8), -0.5, z, i + s, 0.6 + i * 0.15); if (i % 2 === 0) S.lamp(s * 5, 4, z, g, 30, 20); }
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1; S.crag(s * S.R.range(80, 160), -4, S.z0 - S.R.range(20, 120), S.R.range(30, 50), 0x505858, i); }
    S.lamp(0, 10, S.z0 - 30, g, 260, 60); S.lamp(0, 6, S.z0 - 8, g, 60, 30);
    S.vista = true;
    if (S.det > 0.5) { S.shafts.push({ a: [0, 14, S.z0 - 38], b: [0, 0, S.z0 - 4], w: 5 }); S.shaftC = g; }
  }
  S.cover = o => S.slab(o, o.tall ? 2.3 : 1.3, gc, [0.3, 0.36, 0.34]);
  S.weather = { k: S.has('leaves') ? 'ash' : 'mote', rate: S.has('leaves') ? 60 : 12, c: mul(gc, 2) };
}

// ------------------------------------------------------------------ set pieces named by the story
function dress(S) {
  const B = S.B, ind = !!S.bounds, back = d => S.z0 - d, has = k => S.has(k);
  const spot = (r, d = 2) => { const z = ind ? Math.max(S.Z0 + r, back(d + r * 0.5)) : back(d + r); S.claim(0, z, r); return z; };
  const flank = (i, r, d = 3) => { const s = i % 2 ? 1 : -1, x = s * (S.hw + (ind ? 1.2 : r + 1)), z = S.z0 + d + (i >> 1) * (r * 2 + 4); S.claim(x, z, r); return [x, z, -s * 1.2]; };

  if (has('cutter')) {
    if (S.long) { S.m('cutter', 0, 2.7, back(14), 0.5, 1); S.claim(0, back(14), 10); }
    else if (ind) S.m('cutter', 0, 2.7, S.Z0 + 9, 1.3, 0.9);
    else if (S.light.mode === 'out' && /crag|cutter/.test(S.place) && S.env === 'coast') S.m('cutter', S.hw + 12, 2.7, S.cz, -0.6, 1);
    else { const x = S.L.kind === 'stage' ? 6 : -4; S.m('cutter', x, 2.7, back(13), 0.9, 1); S.claim(x, back(13), 11); }
    S.lamp(0, 6, back(4), 0xffc890, 40, 22);
  }
  if (has('icecar')) { const x = -S.hw - 6, z = S.cz - 4; S.m('icecar', x, S.ground(x, z) - 0.1, z, 0.55, 0.8, { snow: 0.5 }); S.lamp(x + 5, 3, z + 7, 0xffd8a0, 30, 18); }
  if (has('tombgate')) tombGate(S, spot(8, 4));
  if (has('generator')) { const z = S.Z0 !== undefined ? S.Z0 + 4.5 : back(8); if (S.Z0 !== undefined && S.z0 - S.Z0 < 8) S.m('generator', 0, 0, S.Z0 + 2.5, 0, 0.7); else S.m('generator', 0, 0, z, 0, 1.2); S.lamp(0, 6, z + 6, 0xff7030, 80, 26, { flick: 1 }); S.fx('steam', 0, 8, z + 2, { rate: 3, s: 3 }); }
  if (has('cryopods') && S.env !== 'cryo') S.sides(2, 1.5, (x, z, s) => S.m('cryopod', x, 0, z, -s * 1.57));
  if (has('casket') && S.b.who !== 'Pontius') { const z = S.L.kind === 'stage' ? S.L.start.z - 6.5 : back(1.5); S.m('casket', 0, 0, z, 0, 1.3); S.lamp(0, 3, z + 1, 0xc080ff, 20, 10); S.fx('motes', 0, 1, z, { rate: 5, r: 1, c: [2, 1, 3] }); }
  if (S.b.who === 'Pontius') { const c = S.L.cast[0]; S.lamp(c.x, 3, c.z + 1, 0xc080ff, 20, 10); S.fx('motes', c.x, 1, c.z, { rate: 6, r: 1, c: [2, 1, 3] }); }
  if (has('throne')) { const z = S.env === 'cathedral' ? S.Z0 + 3 : back(2); S.m('throne', 0, S.env === 'cathedral' ? 0.9 : 0, z, 0, 1.4); S.lamp(0, 6, z + 4, 0xffc070, 40, 16); }
  if (has('altar') && S.env !== 'cathedral') { const z = back(2); S.m('altar', 0, 0, z, 0, 1.3); S.lamp(0, 4, z + 2, S.glowC, 30, 14, { flick: 1 }); for (const s of [-1, 1]) S.candles(s * 3, z + 0.5); }
  if (has('aquila')) { S.m('aquila', 0, ind ? Math.min(S.H - 4, 10) : 10, ind ? S.Z0 + 0.8 : back(6), 0, 3.2); S.lamp(0, 8, (ind ? S.Z0 : back(6)) + 5, 0xffc070, 50, 20); }
  if (has('candles')) for (let i = 0; i < 10; i++) { const p = S.around(0.3, 1.5, 0.5); if (p) i % 2 ? S.candles(p[0], p[1]) : S.m('candlepile', p[0], 0, p[1], i, 1.5); }
  if (has('braziers')) for (let i = 0; i < 6; i++) { const p = S.around(0.8, 1.5, 1); if (p) S.brazier(p[0], p[1]); }
  if (has('banquet')) { if (S.env === 'train') { S.m('banquet', 0, 0, S.L.start.z - 7, 1.57, 1); } else { S.m('banquet', 0, 0, back(1.5), 0, 1.5); for (const s of [-1, 1]) S.m('banquet', s * (S.hw + 1.3), 0, S.cz, 1.57, 1.3); } }
  if (has('banners')) S.sides(8, ind ? 1 : 2.5, (x, z, s, i) => { if (!ind) B.plain(0x2a2a2a, { metal: 0.8 }).cyl(x, 0, z, 0.12, 10, 6); S.m('banner', x - s * (ind ? 0 : 1.2), ind ? Math.min(S.H - 1, 9) : 9.5, z, 0, 1.4, { tint: [0x8a1414, 0x1e3a6a, 0x8a6a1a][i % 3], double: true }); });
  if (has('fountain')) { S.m('fountain', 0, 0, back(5), 0, 1.3); S.claim(0, back(5), 5); S.estate(0, back(24), 36); }
  if (has('chains')) for (let i = 0; i < S.n(14); i++) S.m('chains', S.R.range(-S.hw, S.hw), S.H, S.R.range(S.z0 - 2, S.z0 + 3), i, S.R.range(0.8, 1.3));
  if (has('cages')) for (let i = 0; i < 8; i++) { const [x, z] = flank(i, 1, 1); S.m('cage', x, i % 3 ? 0 : 3, z, i, 1.1); if (i % 3 === 0) S.m('chains', x, 3 + 3.4 + 6, z); }
  if (has('pylon')) {
    if (ind) { S.m('pylon', 0, 0, S.Z0 + 4, 0, 0.6); S.lamp(0, 8, S.Z0 + 9, 0x50ff90, 80, 30); }
    else { S.m('pylon', 0, -1, back(16), 0, 1.6); S.claim(0, back(16), 14); S.lamp(0, 8, back(8), 0x50ff90, 80, 35); for (let i = 0; i < 6; i++) S.m('pylon', S.R.range(-200, 200), -5, back(S.R.range(120, 220)), i, 2.5); }
  }
  if (has('graves')) for (let i = 0; i < S.n(70); i++) { const gx = (i % 14 - 7) * 2.4, gz = S.z0 - 3 - Math.floor(i / 14) * 3.5 + (i % 2) * 0.3, x = Math.abs(gx) < 99 && i % 3 === 0 ? (gx < 0 ? -1 : 1) * (S.hw + 2 + (i % 4) * 2.4) : gx, z = i % 3 === 0 ? S.R.range(S.z0, S.z1) : gz; S.m('grave', x, S.ground(x, z) - 0.1, z, S.R.range(-0.1, 0.1), 1.1); }
  if (has('monolith')) for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.4, r = S.hw + 4; S.m('monolith', Math.sin(a) * r, 0, Math.cos(a) * r, a, 1.8, { glow: S.glowC }); }
  if (has('shell')) { B.cast = false; for (let i = 0; i < 9; i++) S.m('xenospire', (i - 4) * 22, -10, back(90 + Math.abs(i - 4) * -6 + S.R.range(0, 20)), i, S.R.range(6, 11) * (1 - Math.abs(i - 4) * 0.12)); for (let i = 0; i < 4; i++) S.m('xenoarch', (i - 1.5) * 40, -5, back(70), i * 0.4, 6); B.cast = true; }
  if (has('saruthi')) for (let i = 0; i < 5; i++) { const p = S.around(2, 6, 2); if (p) S.live3d({ beast: 'saruthi', scale: S.R.range(1, 1.5) }, p[0], Math.max(0, S.ground(p[0], p[1])), p[1], S.face(p[0], p[1])); }
  if (has('bombardment')) S.bombard = 1.5;
  if (has('volcano')) {
    B.cast = false; B.mat('basalt', 0x8a8080).lathe(40, -10, back(220), [[160, 0], [90, 50], [40, 100], [25, 112], [15, 100]], 20);
    B.glow(0xff5010, 5).cyl(40, 95, back(220), 22, 2, 16);
    for (let i = 0; i < 6; i++) { const a = i * 0.5 - 1.2; B.glow(0xff5010, 3).tube([[40 + Math.sin(a) * 26, 100, back(220) + Math.cos(a) * 26], [40 + Math.sin(a + 0.1) * 42, 88, back(220) + Math.cos(a) * 42], [40 + Math.sin(a) * 92, 40, back(220) + Math.cos(a) * 92]], 2.5, 4); }
    B.cast = true;
  }
  if (has('gate')) {
    const z = ind ? S.Z0 + 3 : back(S.long ? 20 : 22), k = ind ? 0.5 : 1.6;
    B.at(0, 0, z, 0, () => {
      B.mat('marble', 0xc8bca8).archWall(26, 30, 8, 13, 22, { pointed: false });
      B.box(-15, 30, -5, 15, 33, 5, ''); B.mat('ashlar', 0xb0a898); for (const s of [-1, 1]) { B.box(s * 13 - 4, 0, -5, s * 13 + 4, 38, 5); for (const q of [-1, 1]) B.cyl(s * 9.5 + q * 1.6, 0, 4.6, 0.9, 28, 12); }
      S.m('aquila', 0, 26.5, 4.4, 0, 2.6); for (const s of [-1, 1]) S.m('statue', s * 13, 38, 0, 0, 2.2);
    }, k);
    S.claim(0, z, 25);
  }
  if (has('titan')) { const x = ind ? 0 : S.hw + 22; S.live3d({ beast: 'titan', scale: 1.3 }, x, 0, S.long ? S.cz - 20 : back(30), -0.5); S.claim(x, back(30), 15); if (!S.long) S.live3d({ beast: 'titan', scale: 1.2 }, -S.hw - 30, 0, back(60), 0.6); }
  if (has('chaostitan') && S.b.boss?.arch !== 'titan') {
    if (S.long) S.live3d({ beast: 'chaostitan', scale: 1.1 }, 14, 0, 30, Math.PI, { chase: true });
    else S.live3d({ beast: 'chaostitan', scale: 1.2 }, 10, 0, back(40), -0.2);
    S.lamp(0, 10, back(10), 0xff4020, 80, 40);
  }
  if (has('titanhead')) { const t = S.live3d({ beast: 'titan', scale: 0.9 }, 0, -13, S.Z0 + 2, 0); for (const id of [3, 4, 5, 6]) if (t.parts[id]) t.parts[id].visible = false; S.lamp(0, 8, S.Z0 + 14, 0xff4020, 60, 25); }
  if (has('lith')) { S.m('lith', 0, 0, back(5), 0, 1.8); S.lamp(0, 6, back(1), 0x50ff90, 80, 30); S.fx('motes', 0, 2, back(5), { rate: 12, r: 4, c: [0.6, 3, 1.2] }); }
  if (has('dish')) for (let i = 0; i < (S.long ? 4 : 2); i++) { const s = i % 2 ? 1 : -1, x = s * (S.hw + 14), z = S.long ? -20 - i * 28 : back(10 + i * 12); S.m('dish', x, S.ground(x, z) - 0.5, z, -s * 0.6, 1.8); S.claim(x, z, 6); }
  if (has('harvester')) { const x = S.long ? S.hw + 14 : 8; S.m('harvester', x, 0, S.long ? -50 : back(16), S.long ? Math.PI : 0.8, 1.4); S.claim(x, back(16), 12); S.fx('smoke', x, 14, S.long ? -50 : back(16), { rate: 2, s: 2 }); }
  if (has('camp')) { for (let i = 0; i < 4; i++) { const [x, z, r] = flank(i, 3.5, -2); S.m('tent', x, 0, z, r, 1, { tint: 0x4a5a48, double: true }); } S.p('firepit', 3.5, 0, back(1), 0, 1.3); S.fire(3.5, back(1), 0.7, 0.2); S.crates(-4, back(1.5), 0.8); }
  if (has('fair')) {
    const cols = [0xa02020, 0x2050a0, 0xc08a20, 0x2a7a4a];
    for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.55, r = S.hw + 8; const x = Math.sin(a) * r, z = Math.cos(a) * r; S.claim(x, z, 5); S.m('tent', x, 0, z, a + Math.PI, i === 3 ? 2 : 1.2, { tint: cols[i % 4], double: true }); }
    S.sides(7, 2, (x, z, s, i) => { S.m('stall', x, 0, z, -s * 1.57, 1.2, { tint: cols[i % 4], double: true }); for (let k = 0; k <= 12 && s > 0; k++) { const u = k / 12; B.glow(cols[k % 4] | 0x404040, 3).blk(-x + 2 * x * u, 6 - Math.sin(u * Math.PI) * 1.5, z, 0.18, 0.18, 0.18); } S.lamp(x, 5, z, 0xffc080, 12, 12); });
  }
  if (has('train')) { S.m('loco', S.hw + 4, 0, S.cz - 12, Math.PI, 1.3); for (let i = 0; i < 3; i++) { B.mat('plate', [1.6, 1.7, 1.9]).cbox(S.hw + 4, 0.6, S.cz + 12 + i * 24, 4.4, 5, 23, 0.6); B.glow(0xffc080, 1.5); for (let k = 0; k < 8; k++) B.blk(S.hw + 1.78, 3, S.cz + 3 + i * 24 + k * 2.6, 0.05, 1, 1.6); } S.claim(S.hw + 4, S.cz, 14); }
  if (has('bar') && !ind) S.m('stall', 0, 0, back(2));
  if (S.mood === 'fire' && !has('trainroof') && !['battle', 'waste', 'ruins', 'cavern'].includes(S.env)) { for (let i = 0; i < (S.long ? 10 : 5); i++) { const p = S.around(0.8, 2.5, 2); if (p) S.fire(p[0], p[1], S.R.range(0.8, 1.5)); } S.weather = { k: 'ember', rate: 25 }; }
  if (S.mood === 'warp' && !S.weather) S.weather = { k: 'mote', rate: 12, c: [2, 0.8, 3] };
  if (has('eclipse')) S.light.misc = 1;
  if (has('eye')) S.light.misc = 2;
}

// ------------------------------------------------------------------ build
// Remains that are better left covered; the view lays out the rest as fallen figures.
function portrait(S, x, z, ry) {
  const B = S.B; B.at(x, 0, z, ry, () => {
    B.mat('wood', 0x806048); for (const s of [-1, 1]) B.strut([s * 0.6, 0, 0.1], [s * 0.3, 2.7, -0.1], 0.08); B.strut([0, 0, -0.8], [0, 2.4, -0.1], 0.08); B.blk(0, 0.8, 0.1, 1.5, 0.08, 0.2);
    B.plain(0x8a6a30, { metal: 1, rough: 0.35 }).blk(0, 0.88, 0.08, 1.4, 1.7, 0.1); B.mat('velvet', 0x3a2a20).blk(0, 1.0, 0.14, 1.16, 1.46, 0.02);
    B.plain(0x7a5c48, { rough: 0.8 }).lathe(0, 1.75, 0.155, [[0, 0], [0.14, 0.06], [0.16, 0.26], [0.1, 0.38], [0, 0.4]], 10, { sz: 0.1 });
    B.plain(0x5a1414).lathe(0, 1.02, 0.155, [[0.48, 0], [0.38, 0.5], [0.1, 0.72]], 10, { sz: 0.08 });
  });
}
export const shrouded = c => /skull|branded|followers/i.test(c.t);
function clues(S) {
  const B = S.B, out = [];
  (S.b.clues || []).forEach((c, i) => {
    const p = S.L.spots[i]; if (!p) return;
    const ry = Math.atan2(S.L.start.x - p.x, S.L.start.z - p.z); let h = 1.3;
    const stand = () => { if (S.tech) S.m('mtable', p.x, 0, p.z, ry, 0.8, { sy: 1.05 }); else if (S.L.indoor) S.m('table', p.x, 0, p.z, ry, 0.8, { sy: 1.1 }); else S.m('plinth', p.x, 0, p.z, ry, 1, { sy: 0.85 }); return 0.9; };
    switch (c.p) {
      case 'person': h = 2.2; break;
      case 'echo': h = 1.4; break;
      case 'mark': {
        const t = c.t + ' ' + (c.d || ''), k = /entry|seal|door|hatch|mesh|oubliette/i.test(c.t) ? 'c_hatch' : /glyph|octagon|chalk|seraph|notes|pylon|ribbon/i.test(c.t) ? 'c_glyph' : /burn|shatter|coin|blast/i.test(c.t) ? 'c_scorch' : /stain|blood/i.test(t) ? 'c_mark' : 'c_tracks';
        S.m(k, p.x, 0.03, p.z, ry, k === 'c_glyph' ? 1 : 1.3, { glow: /chalk/.test(c.t) ? 0xe0c040 : /glyph|ribbon/.test(c.t) ? 0xff4030 : /pylon|octagon/.test(c.t) ? 0x60e0a0 : 0xffb050, snow: 0 }); h = 0.5; break;
      }
      case 'body': if (shrouded(c)) S.m('c_body', p.x, 0, p.z, ry + 1.2, 1); h = 0.7; break;
      case 'console': S.m('console', p.x, 0, p.z, ry, 0.9); h = 2.3; break;
      case 'statue': S.m('statue', p.x, 0, p.z, ry, 0.55, { saint: true }); h = 3.1; break;
      case 'window':
        if (/portrait/i.test(c.t)) { portrait(S, p.x, p.z, ry); h = 2.9; }
        else if (/roof|shatter/i.test(c.t)) { S.m('crystals', p.x, 0, p.z, ry, 0.7, { sy: 0.25, glow: 0x90b0ff, emit: 0.3 }); h = 1.2; }
        else if (/lamp/i.test(c.t)) { S.m('obelisk', p.x, 0, p.z, ry, 0.3, { sy: 0.22 }); h = 3; }
        else if (/eye/i.test(c.t)) { S.m('c_glyph', p.x, 0.03, p.z, ry, 1.3, { glow: 0xc060ff }); S.fx('motes', p.x, 0.5, p.z, { rate: 6, r: 1, c: [2, 0.8, 3] }); h = 1.5; }
        else { S.m('c_window', p.x, 0, p.z, ry, 0.9); h = 3.3; }
        break;
      case 'crate': S.crate(p.x, p.z, 0.8, ry); h = 1.4; break;
      case 'gear': S.m('c_gear', p.x, 0, p.z, ry, 1.6); h = 1.2; break;
      case 'plant': S.m('xenoplant', p.x, 0, p.z, ry, 0.7, { glow: 0x80c060 }); h = 2.4; break;
      case 'relic': S.m('plinth', p.x, 0, p.z, ry); S.m('c_relic', p.x, 1.07, p.z, ry, 1.5); h = 1.9; break;
      case 'book': S.m('lectern', p.x, 0, p.z, ry, 1); h = 1.7; break;
      default: { const y = stand(); S.m('c_' + (SETS['c_' + c.p] ? c.p : 'doc'), p.x, y, p.z, ry, 1.6); h = y + 0.8; }
    }
    out.push(h);
  });
  return out;
}

export async function buildWorld(R, beat, L, ctx = {}) {
  await loadWorld(beat.env);
  const S = new Site(beat, L, R.q, ctx);
  // reserve landmark ground before scatter
  if (S.has('cutter')) S.claim(0, S.z0 - 13, 10);
  for (const [k, r, d] of [['pylon', 14, 16], ['gate', 28, 22], ['tombgate', 14, 12], ['fountain', 6, 5], ['harvester', 12, 16], ['titan', 16, 30], ['chaostitan', 16, 40]]) if (S.has(k)) S.claim(k === 'titan' ? S.hw + 22 : 0, S.z0 - d, r);
  if (S.has('fair') || S.has('camp')) for (let i = 0; i < 8; i++) { const a = Math.PI + (i - 3.5) * 0.5; S.claim(Math.sin(a) * (S.hw + 7), Math.cos(a) * (S.hw + 7), 5); }
  if (S.has('train')) for (let z = -30; z < 60; z += 8) S.claim(S.hw + 4, z, 6);
  if (S.has('graves')) for (let x = -16; x <= 16; x += 6) S.claim(x, S.z0 - 10, 8);
  (ENV[S.env] || ENV.ruins)(S);
  if (S.has('fair') || S.has('camp')) S.taken = S.taken.filter(t => t[2] !== 5);
  dress(S);
  for (const o of L.obs) if (o.k === 'cover') (S.cover || (o => S.crates(o.x, o.z, o.r, o.tall)))(o);
  const clueH = L.kind === 'search' ? clues(S) : [];
  if (L.exit && L.kind !== 'run') S.lamp(L.exit.x, 3, L.exit.z, 0x80ffb0, 20, 12);
  if (!S.B.lamps.length || (S.light.mode === 'in' && S.B.lamps.length < 3)) S.lamp(0, 6, S.cz, S.lampC, 30, 24);
  clutter(S, DECAL); S.light = season(S);
  if (S.light.mode === 'in' || S.M.dark) S.B.bake(1);
  const mesh = S.B.build(); S.group.add(mesh);
  const sh = shafts(S.shafts, S.shaftC || S.lampC); if (sh) S.group.add(sh);
  await Promise.all([surfacesReady(), applyMood(R, beat.mood, S.light)]);
  R.lamps = S.B.lamps; R.scene.add(S.group);
  let bt = 2;
  return {
    group: S.group, emit: S.emit, weather: S.weather, bounds: S.bounds, clueH, indoor: S.light.mode === 'in', mood: S.M, site: S,
    update(dt, focus, fx) {
      for (const t of S.ticks) t(dt);
      for (const l of S.live) {
        if (l.chase) { l.z += (focus.z + 45 - l.z) * Math.min(1, dt); l.b.update(dt, { x: l.x + 18, y: 0, z: l.z - 75, yaw: -0.3, speed: 4 }); }
        else l.b.update(dt, l);
      }
      if (S.bombard && fx && (bt -= dt) < 0) {
        bt = (1 + Math.random() * 2.5) / S.bombard;
        const a = Math.PI + (Math.random() - 0.5) * 2.5, r = 35 + Math.random() * 40, x = focus.x + Math.sin(a) * r, z = focus.z + Math.cos(a) * r;
        if (S.bombard > 1) fx.beam([x + 20, 150, z - 20], [x, 0, z], [1, 0.6, 0.3], 1.2, 0.5);
        fx.explode(x, 1, z, 7); R.flash(x * 0.5 + focus.x * 0.5, 10, (z + focus.z) / 2, 0xff8040, 200, 60, 0.5);
        this.onBoom?.();
      }
    },
    dispose() { for (const l of S.live) l.b.dispose(); disposeTree(S.group); R.lamps = []; },
  };
}
