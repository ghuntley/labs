// Procedural trees, bushes and ground cover, drawn instanced with wind sway.
import * as THREE from '../../../vendor/three.module.min.js';
import { tex, patch, shared, family, renderer, extend, realGfx } from './mat.js';
import { rng } from '../../../core/math.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const CELL = { leaf: 0, pine: 1, grass: 2, palm: 3, willow: 4, flower: 5, fern: 6, ivy: 7 };

class Buf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.w = []; this.i = []; }
  v(p, n, u, v, c, w = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(c[0], c[1], c[2]); this.w.push(w); return this.p.length / 3 - 1; }
  // Tapered tube through points.
  limb(pts, r0, r1, n = 6, c = [1, 1, 1], o = {}) {
    const base = this.p.length / 3; let X = null, acc = 0; const L = pts.length;
    for (let i = 0; i < L; i++) {
      const d = pts[Math.min(L - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      if (!X) X = Math.abs(d.y) < 0.9 ? V3(0, 1, 0).cross(d).normalize() : V3(1, 0, 0).cross(d).normalize(); else X.addScaledVector(d, -X.dot(d)).normalize();
      const Y = d.clone().cross(X), t = i / (L - 1), r = o.r ? o.r(t) : r0 + (r1 - r0) * t; if (i) acc += pts[i].distanceTo(pts[i - 1]);
      for (let j = 0; j <= n; j++) {
        const a = (j / n) * Math.PI * 2, nn = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)), rr = r * (o.flute ? 1 + o.flute(a, t) : 1), k = (o.dark ?? 1) * (0.75 + 0.25 * t);
        this.v(pts[i].clone().addScaledVector(nn, rr), nn, (j / n) * 2 * Math.max(1, Math.round(r0 * 3)), acc, [c[0] * k, c[1] * k, c[2] * k]);
      }
      if (i) for (let j = 0; j < n; j++) { const a = base + (i - 1) * (n + 1) + j, b = a + n + 1; this.i.push(a, a + 1, b, a + 1, b + 1, b); }
    }
  }
  // Card centred at p spanning right R and up U (half extents). nrm: shading normal or centre for spherical normals.
  card(p, R, U, cell, c, o = {}) {
    const k = CELL[cell], u0 = (k % 4) / 4, v0 = Math.floor(k / 4) / 2, base = this.p.length / 3, e = 0.004;
    const cs = [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, 1, 0, 0]];
    for (const [sx, sy, u, v] of cs) {
      const q = p.clone().addScaledVector(R, sx).addScaledVector(U, sy);
      const n = o.center ? q.clone().sub(o.center).normalize().lerp(V3(0, 1, 0), o.up ?? 0.25).normalize() : o.n || V3(0, 1, 0);
      const sh = (o.ao ? o.ao(q) : 1) * (o.grad ? (sy < 0 ? o.grad : 1) : 1);
      this.v(q, n, u0 + e + u * (0.25 - 2 * e), v0 + e + v * (0.5 - 2 * e), [c[0] * sh, c[1] * sh, c[2] * sh], o.w ? o.w(q, sy) : (sy + 1) / 2);
    }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // Bent strip along a spine (for fronds). cell runs along the strip (u for pine, v for others).
  strip(spine, side, width, cell, c, o = {}) {
    const k = CELL[cell], u0 = (k % 4) / 4, v0 = Math.floor(k / 4) / 2, base = this.p.length / 3, L = spine.length, alongU = cell === 'pine';
    for (let i = 0; i < L; i++) {
      const t = i / (L - 1), w = typeof width === 'function' ? width(t) : width;
      for (const s of [-1, 0, 1]) {
        const q = spine[i].clone().addScaledVector(side, s * w); q.y -= Math.abs(s) * w * (o.fold ?? 0.3);
        const a = (s + 1) / 2, [u, v] = alongU ? [t, a] : [a, 1 - t], sh = 0.7 + 0.3 * t;
        this.v(q, o.n || V3(side.x * s * 0.4, 1, side.z * s * 0.4).normalize(), u0 + 0.004 + u * 0.242, v0 + 0.004 + v * 0.492, [c[0] * sh, c[1] * sh, c[2] * sh], t * (o.w ?? 1));
      }
      if (i) { const a = base + (i - 1) * 3, b = a + 3; this.i.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
    }
  }
  geo(wind = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (wind) g.setAttribute('sway', new THREE.Float32BufferAttribute(this.w, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const lin = (c, k = 1) => { const x = new THREE.Color(c); return [x.r * k, x.g * k, x.b * k]; };
const curve = (a, b, bend, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return a.clone().lerp(b, t).addScaledVector(bend, Math.sin(t * Math.PI)); });

let leafMat = null, leafDepth = null;
const SWAY = `{
#ifdef USE_INSTANCING
 vec3 ip = instanceMatrix[3].xyz;
#else
 vec3 ip = vec3(0.);
#endif
 float ph = ip.x*0.37+ip.z*0.23+position.x*0.8+position.y*0.5;
 float gust = sin(uT*1.7+ph)*0.6+sin(uT*3.1+ph*1.7)*0.25;
 transformed.xz += uW*gust*sway*0.12; transformed.y += sin(uT*2.3+ph)*sway*0.03; }`;
async function foliage() {
  if (leafMat && leafMat.userData.R === renderer()) return leafMat;
  const map = await tex('foliage', true, false);
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
  m.color.setScalar(1.25); m.name = 'arr_leaf';
  const vp = 'attribute float sway; uniform float uT; uniform vec2 uW;';
  const vs = sh => { sh.uniforms.uT = shared.time; sh.uniforms.uW = shared.wind; sh.vertexShader = vp + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY); };
  // Keep the authored spherical normals on both faces and let light bleed through.
  extend(m, { vpars: vp, vbegin: SWAY, normal: 'normal = normalize(vNormal);', emit: realGfx() ? 's2Occ = 0.9;' : 'totalEmissiveRadiance += diffuseColor.rgb * 0.06;' },
    { uT: shared.time, uW: shared.wind }, { lite: true, kind: 'foliage', sss: 0.6, sssColor: '#e0f080', thin: 0.8, rim: 0.6 });
  Object.defineProperty(m.userData, 'R', { value: renderer(), enumerable: false });
  leafDepth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45 }), 'leafd', vs);
  return (leafMat = m);
}

// ---------------------------------------------------------------- species. Each returns { wood: Buf, leaf: Buf } at unit-ish real size.
const SPECIES = {
  oak(r, lo) {
    const W = new Buf(), L = new Buf(), H = 9, bark = lin('#8a7460'), green = lin('#5f8a34');
    const trunk = curve(V3(0, -0.5, 0), V3(r.range(-0.5, 0.5), 4.5, r.range(-0.5, 0.5)), V3(0.3, 0, 0.2), 5);
    W.limb(trunk, 0.55, 0.32, lo ? 5 : 9, bark, { r: t => 0.32 + 0.2 * (1 - t) + 0.35 * Math.max(0, 0.2 - t) * 5 * 0.6, flute: (a, t) => 0.12 * Math.sin(a * 5) * (1 - t) });
    const C = V3(0, 6.3, 0), top = trunk[5], blobs = [];
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + r(), d = i ? r.range(2, 3.2) : 0.3, e = V3(Math.cos(a) * d, i ? r.range(5.2, 7) : 8, Math.sin(a) * d), s = trunk[3 + (i % 3)];
      if (!lo) W.limb(curve(s, e, V3(0, 0.6, 0), 3), 0.24, 0.06, 5, bark);
      blobs.push([e, r.range(1.9, 2.6)]);
    }
    canopy(L, r, blobs, C, green, lo ? 7 : 16, 'leaf', 4.5);
    return { W, L, H };
  },
  birch(r, lo) {
    const W = new Buf(), L = new Buf(), bark = lin('#e8e4d8'), green = lin('#8aa83a');
    const blobs = [];
    for (let s = 0; s < 2; s++) {
      const lean = V3(r.range(-1.5, 1.5), 0, r.range(-1.5, 1.5)), tr = curve(V3(s * 0.4, -0.3, 0), V3(lean.x, 8 - s, lean.z), V3(0.6, 0, -0.4), 6);
      W.limb(tr, 0.28, 0.08, lo ? 5 : 7, bark);
      for (let i = 0; i < 4; i++) { const a = r() * 6.28, st = tr[3 + (i % 3)], e = st.clone().add(V3(Math.cos(a) * 2, 1.5, Math.sin(a) * 2)); if (!lo) W.limb(curve(st, e, V3(0, -0.3, 0), 3), 0.1, 0.03, 4, bark); blobs.push([e, 1.6]); }
      blobs.push([tr[6], 1.7]);
    }
    canopy(L, r, blobs, V3(0, 6.5, 0), green, lo ? 4 : 9, 'leaf', 4);
    return { W, L, H: 9 };
  },
  pine(r, lo, o = {}) {
    const W = new Buf(), L = new Buf(), H = 12, green = lin(o.snow ? '#7a9a90' : '#3f6a3a');
    W.limb([V3(0, -0.5, 0), V3(0, 6, 0), V3(0, H, 0)], 0.35, 0.05, lo ? 4 : 7, lin('#6a5040'));
    const tiers = lo ? 7 : 13;
    for (let i = 0; i < 5; i++) { const t = i / 5, y0 = 2.2 + t * 8.5, rr = (1 - t) * 2.3 + 0.5; W.limb([V3(0, y0, 0), V3(0, y0 + 0.3, 0), V3(0, y0 + 3.2, 0)], rr, 0.05, 7, o.snow ? lin('#6a8078') : lin('#2c4a2c'), { r: u => (u === 0 ? rr * 0.3 : u < 1 ? rr : 0.1) }); }
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y = 2.5 + t * (H - 2.8), len = (1 - t) * 3 + 0.7, n = lo ? 6 : 9;
      for (let j = 0; j < n; j++) {
        const a = j * (6.283 / n) + i * 0.7 + r() * 0.3, d = V3(Math.cos(a), 0, Math.sin(a)), side = V3(-d.z, 0, d.x), s = V3(0, y + 0.4, 0);
        const sp = [0, 0.5, 1].map(u => s.clone().addScaledVector(d, u * len).add(V3(0, -u * len * 0.35 + (u === 1 ? 0.15 : 0), 0)));
        const c = o.snow && j % 2 ? lin('#e8f0ff') : green.map(v => v * (0.8 + 0.4 * t));
        L.strip(sp, side, len * 0.55, 'pine', c, { fold: 0.35, w: 0.5, n: V3(d.x * 0.6, 0.8, d.z * 0.6).normalize() });
      }
    }
    return { W, L, H };
  },
  snowpine: (r, lo) => SPECIES.pine(r, lo, { snow: true }),
  cypress(r, lo) { // Italian cypress
    const W = new Buf(), L = new Buf(), green = lin('#3e5e2c'); W.limb([V3(0, -0.3, 0), V3(0, 2, 0)], 0.2, 0.15, 5, lin('#6a5040'));
    const n = lo ? 14 : 34;
    for (let i = 0; i < n; i++) { const t = i / n, y = 1 + t * 7.5, rad = 0.95 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) ** 0.8 + 0.1, a = i * 2.4, d = V3(Math.cos(a), 0, Math.sin(a));
      const p = V3(d.x * rad * 0.6, y, d.z * rad * 0.6), s = lo ? 1.3 : 0.9; L.card(p, V3(-d.z, 0, d.x).multiplyScalar(s * (0.5 + rad * 0.6)), V3(d.x * 0.15, s * 1.2, d.z * 0.15), 'ivy', green, { n: V3(d.x, 0.3, d.z).normalize(), w: () => t * 0.4, ao: () => 0.7 + 0.4 * t }); }
    return { W, L, H: 9 };
  },
  palm(r, lo) {
    const W = new Buf(), L = new Buf(), H = 11, lean = r.range(0.6, 1.6);
    const tr = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return V3(lean * t * t, t * H - 0.3, 0); });
    W.limb(tr, 0.3, 0.2, lo ? 5 : 8, lin('#a89880'), { r: t => 0.2 + 0.08 * (1 - t) + 0.2 * Math.max(0, 0.1 - t) * 10 });
    const top = tr[8], n = lo ? 8 : 13, green = lin('#6a8a34');
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, up = i < n * 0.4 ? 1.2 : i < n * 0.8 ? 0.5 : -0.2, d = V3(Math.cos(a), 0, Math.sin(a)), len = r.range(3.4, 4.4);
      const sp = Array.from({ length: 6 }, (_, k) => { const t = k / 5; return top.clone().addScaledVector(d, t * len).add(V3(0, up * len * 0.5 * t - 2.2 * t * t, 0)); });
      L.strip(sp, V3(-d.z, 0, d.x), 1.1, 'palm', green.map(v => v * r.range(0.85, 1.1)), { fold: 0.4 });
    }
    W.limb([top.clone().add(V3(0, -0.8, 0)), top.clone().add(V3(0, 0.2, 0))], 0.25, 0.4, 6, lin('#7a6a48'));
    return { W, L, H };
  },
  swamp(r, lo) { // bald cypress with flared base and hanging moss
    const W = new Buf(), L = new Buf(), bark = lin('#8a7864'), H = 20;
    const tr = curve(V3(0, -1, 0), V3(r.range(-1, 1), H, r.range(-1, 1)), V3(0.5, 0, 0.3), 8);
    W.limb(tr, 1, 0.3, lo ? 6 : 12, bark, { r: t => 0.75 - 0.5 * t + 1.3 * Math.max(0, 1 - t * 4) ** 2, flute: (a, t) => 0.25 * Math.sin(a * 6 + 1) * Math.max(0, 1 - t * 3) });
    const blobs = [];
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + r(), s = tr[5 + (i % 3)], d = r.range(3.5, 6.5), e = s.clone().add(V3(Math.cos(a) * d, r.range(1, 3), Math.sin(a) * d));
      if (!lo) W.limb(curve(s, e, V3(0, -0.5, 0), 3), 0.3, 0.07, 5, bark);
      blobs.push([e, r.range(2.4, 3.4)]);
      if (!lo) for (let k = 0; k < 2; k++) { const p = s.clone().lerp(e, r.range(0.4, 1.1)).add(V3(r.range(-1, 1), -1.8, r.range(-1, 1))), b = r() * 3; L.card(p, V3(Math.cos(b), 0, Math.sin(b)).multiplyScalar(0.8), V3(0, 1.4, 0), 'willow', lin('#56603e'), { w: (q, sy) => (sy < 0 ? 1.2 : 0), n: V3(0, 1, 0) }); }
    }
    blobs.push([tr[8], 3.5]);
    canopy(L, r, blobs, V3(0, 16, 0), lin('#667a30'), lo ? 5 : 10, 'leaf', 8, 0.5);
    return { W, L, H };
  },
  willow(r, lo) {
    const W = new Buf(), L = new Buf(), bark = lin('#6e5e4a');
    const tr = curve(V3(0, -0.5, 0), V3(0.6, 4, 0), V3(-0.4, 0, 0.3), 5); W.limb(tr, 0.7, 0.4, lo ? 5 : 9, bark, { r: t => 0.45 + 0.5 * (1 - t) ** 3 });
    const blobs = [];
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * 0.5, e = V3(Math.cos(a) * 3, 6.5 + r(), Math.sin(a) * 3); if (!lo) W.limb(curve(tr[5], e, V3(0, 1, 0), 3), 0.3, 0.08, 5, bark); blobs.push([e, 2.2]); }
    blobs.push([V3(0.5, 7.5, 0), 2.6]);
    canopy(L, r, blobs, V3(0, 6.5, 0), lin('#7a9a40'), lo ? 5 : 10, 'leaf', 5, 0.7);
    const n = lo ? 12 : 30;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r() * 0.2, d = r.range(3.6, 4.8), h = r.range(1.8, 2.8), dir = V3(Math.cos(a), 0, Math.sin(a));
      L.card(V3(dir.x * d, 6.6 - h, dir.z * d), V3(-dir.z, 0, dir.x).multiplyScalar(1.3), V3(-dir.x * 0.2, h, -dir.z * 0.2), 'willow', lin('#5e7a34', r.range(0.8, 1.1)), { n: V3(dir.x, 0.5, dir.z).normalize(), w: (q, sy) => (sy < 0 ? 1.5 : 0.1), grad: 0.8 }); }
    return { W, L, H: 9 };
  },
  dead(r, lo) {
    const W = new Buf(), L = new Buf(), bark = lin('#5a5450');
    const grow = (p, d, len, rad, depth) => {
      const pts = [p.clone()]; let q = p.clone(), dd = d.clone();
      for (let i = 0; i < 4; i++) { dd.add(V3(r.range(-0.5, 0.5), r.range(-0.2, 0.3), r.range(-0.5, 0.5))).normalize(); q = q.clone().addScaledVector(dd, len / 4); pts.push(q); }
      W.limb(pts, rad, rad * 0.45, depth ? (lo || depth > 1 ? 3 : 5) : (lo ? 5 : 8), bark);
      if (depth < 2) for (let i = 0; i < (depth ? 2 : lo ? 3 : 4); i++) { const a = r() * 6.28; grow(pts[2 + (i % 3)], dd.clone().add(V3(Math.cos(a), 0.3, Math.sin(a))).normalize(), len * 0.6, rad * 0.5, depth + 1); }
    };
    grow(V3(0, -0.5, 0), V3(0.1, 1, 0).normalize(), 5, 0.5, 0);
    return { W, L, H: 8 };
  },
  bush(r, lo) {
    const W = new Buf(), L = new Buf(); const blobs = [[V3(0, 0.7, 0), 1], [V3(0.8, 0.5, 0.3), 0.75], [V3(-0.7, 0.55, -0.2), 0.8]];
    canopy(L, r, blobs, V3(0, 0.2, 0), lin('#5a8a34'), lo ? 5 : 11, 'leaf', 1.6); return { W, L, H: 1.6 };
  },
  topiary(r, lo) { const W = new Buf(), L = new Buf(); W.limb([V3(0, 0, 0), V3(0, 1.2, 0)], 0.07, 0.06, 5, lin('#6a5040')); canopy(L, r, [[V3(0, 1.7, 0), 0.7]], V3(0, 1.7, 0), lin('#4a7a30'), lo ? 10 : 26, 'ivy', 1, 1, 0.75); return { W, L, H: 2.4 }; },
  fern(r) { const W = new Buf(), L = new Buf(); for (let i = 0; i < 7; i++) { const a = i * 0.9 + r(), d = V3(Math.cos(a), 0, Math.sin(a)), len = r.range(0.8, 1.2); L.strip([0, 0.33, 0.66, 1].map(t => d.clone().multiplyScalar(t * len).setY(Math.sin(t * 2.2) * 0.6 * len)), V3(-d.z, 0, d.x), 0.4, 'fern', lin('#5a8a30')); } return { W, L, H: 0.7 }; },
  reeds(r) { return tuft(r, 'grass', '#8a9a50', 1.8, 0.7, 4); },
  grass(r) { return tuft(r, 'grass', '#78a848', 0.5, 0.5, 3); },
  flowers(r) { return tuft(r, 'flower', '#ffffff', 0.6, 0.4, 2); },
};
function tuft(r, cell, c, h, w, n) {
  const W = new Buf(), L = new Buf();
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI + r() * 0.4; L.card(V3(0, h / 2 - 0.03, 0), V3(Math.cos(a) * w, 0, Math.sin(a) * w), V3(0, h / 2, 0), cell, lin(c), { n: V3(0, 1, 0), grad: 0.8, w: (q, sy) => (sy > 0 ? 0.8 : 0) }); }
  return { W, L, H: h };
}
function canopy(L, r, blobs, C, green, per, cell, R, flat = 0.85, fill = 1) {
  for (const [c, rad] of blobs) for (let i = 0; i < per; i++) {
    const d = V3(r.range(-1, 1), r.range(-0.7, 1), r.range(-1, 1)).normalize(), p = c.clone().add(V3(d.x * rad, d.y * rad * flat, d.z * rad).multiplyScalar(r.range(0.45, 0.85) * fill + (1 - fill)));
    const t = V3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).cross(d).normalize(), b = d.clone().cross(t), s = rad * r.range(0.6, 0.85) * (per < 8 ? 1.3 : 1);
    const tilt = d.clone().multiplyScalar(0.9); const k = r.range(0.8, 1.2), hue = r.range(-0.1, 0.12);
    L.card(p, t.multiplyScalar(s).add(tilt.clone().multiplyScalar(s * 0.5)), b.multiplyScalar(s), cell, [green[0] * k * (1 + hue), green[1] * k, green[2] * k], { center: C, ao: q => 0.45 + 0.65 * Math.min(1, Math.max(0, (q.y - C.y) / R * 0.6 + 0.55)) * (0.7 + 0.3 * Math.min(1, q.distanceTo(C) / R)), w: () => 0.5 });
  }
}

const built = new Map();
function species(name, v, lo) {
  const k = `${name}${v}${lo}`; if (built.has(k)) return built.get(k);
  const s = SPECIES[name](rng(v * 7919 + name.length * 31), lo), out = { wood: s.W.i.length ? s.W.geo(false) : null, leaf: s.L.i.length ? s.L.geo() : null, H: s.H };
  built.set(k, out); return out;
}

// Plant many of one species. list: [[x, y, z, scale?, yaw?], ...]. o: { tint, vary, lo, shadow, variants }
export async function plant(S, name, list, o = {}) {
  const g = new THREE.Group(); g.name = 'flora:' + name; if (!list.length) return g;
  const small = /grass|flowers|reeds|fern/.test(name), lo = o.lo ?? S.level <= 1, nv = o.variants || (small ? 1 : list.length > 6 ? 3 : Math.min(2, list.length));
  const [lm, wm] = await Promise.all([foliage(), family('bark')]), r = rng(list.length + name.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), base = new THREE.Color(o.tint || '#ffffff');
  for (let v = 0; v < nv; v++) {
    const mine = list.filter((_, i) => i % nv === v); if (!mine.length) continue; const sp = species(name, v, lo);
    const mk = (geo, mat, leaf) => { const im = new THREE.InstancedMesh(geo, mat, mine.length); im.castShadow = (o.shadow ?? !small) && S.level > 0; im.receiveShadow = !leaf || S.level > 1; im.userData.keepUv = true; im.userData.noEdges = true; if (leaf) im.customDepthMaterial = leafDepth; g.add(im); return im; };
    const a = sp.wood && mk(sp.wood, wm, false), b = sp.leaf && mk(sp.leaf, lm, true);
    mine.forEach((e, i) => {
      const s = (e[3] ?? 1) * (o.scale || 1); q.setFromAxisAngle(V3(0, 1, 0), e[4] ?? r() * 6.283); m4.compose(V3(e[0], e[1], e[2]), q, Array.isArray(s) ? V3(...s) : V3(s, s, s));
      a?.setMatrixAt(i, m4); if (b) { b.setMatrixAt(i, m4); const k = 1 + r.range(-1, 1) * (o.vary ?? 0.15); c.copy(e[5] ? new THREE.Color(e[5]) : base).multiplyScalar(k); c.r *= 1 + r.range(-0.06, 0.08); b.setColorAt(i, c); }
    });
    a?.computeBoundingSphere(); b?.computeBoundingSphere();
  }
  return S.add(g);
}

// Random scatter helper: returns [[x,y,z,s],...]
export function scatter(S, n, [x0, z0, x1, z1], ok = () => true, o = {}) {
  const out = [], r = o.rand || S.rand, h = o.height || S.def.terrain || (() => 0), [s0, s1] = o.s || [0.8, 1.2]; n = S.n(n, 0);
  for (let i = 0; i < n * 6 && out.length < n; i++) { const x = r.range(x0, x1), z = r.range(z0, z1); if (!ok(x, z)) continue; if (o.gap && out.some(p => Math.hypot(p[0] - x, p[2] - z) < o.gap)) continue; out.push([x, h(x, z) - (o.sink || 0), z, r.range(s0, s1)]); }
  return out;
}

// Custom foliage assembled by hand (hedges, garlands, hanging moss).
export async function leaves(S, fn, o = {}) {
  const L = new Buf(), W = new Buf(); fn({ L, W, V3, lin, canopy, curve, r: S.rand });
  const g = new THREE.Group();
  if (L.i.length) { const m = new THREE.Mesh(L.geo(), await foliage()); m.customDepthMaterial = leafDepth; m.castShadow = o.shadow ?? true; m.receiveShadow = true; m.userData.own = true; g.add(m); }
  if (W.i.length) { const m = new THREE.Mesh(W.geo(false), await family('bark')); m.castShadow = m.receiveShadow = true; m.userData.own = true; m.userData.keepUv = m.userData.noEdges = true; g.add(m); }
  return S.add(g);
}
// Clipped hedge along a box.
export function hedge(F, x, y, z, w, h, d, c = '#4a7a30', dens = 1) {
  const col = lin(c), n = Math.round((w * d + 2 * (w + d) * h) * 5 * dens);
  for (let i = 0; i < n; i++) {
    const f = F.r(), u = F.r() - 0.5, v = F.r(); let p, nn;
    const top = (w * d) / (w * d + 2 * (w + d) * h);
    if (f < top) { p = V3(x + u * w, y + h, z + (v - 0.5) * d); nn = V3(0, 1, 0); }
    else if (F.r() < w / (w + d)) { const s = F.r() < 0.5 ? -1 : 1; p = V3(x + u * w, y + v * h, z + (s * d) / 2); nn = V3(0, 0.4, s).normalize(); }
    else { const s = F.r() < 0.5 ? -1 : 1; p = V3(x + (s * w) / 2, y + v * h, z + u * d); nn = V3(s, 0.4, 0).normalize(); }
    const t = V3(F.r() - 0.5, F.r() - 0.5, F.r() - 0.5).cross(nn).normalize(), b = nn.clone().cross(t), s = 0.4;
    F.L.card(p, t.multiplyScalar(s), b.multiplyScalar(s).addScaledVector(nn, 0.15), 'ivy', col, { n: nn, w: () => 0.1, ao: q => 0.55 + 0.5 * ((q.y - y) / h) });
  }
}
