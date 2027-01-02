// Terrain, vegetation, water and weather.
import * as THREE from './three.js';
import { CARDS } from './cards.js';
import { loadImage } from './assets.js';
import { U, imageTex, leafMat, terrainMat, surf, quality, track, noise, patch } from './materials.js';
import { rng, smooth, clamp } from '../../core/util.js';
import { FAR, surface } from './relief.js';
import { light, sssK, glf } from './lighting.js';
import { T as TUNE, FEEL } from '../../core/tuning.js';

let atlas, leaves;
export function loadFoliage() {
  const q = quality();
  return track(Promise.all([loadImage('foliage.webp', q.lite ? 512 : q.tex <= 256 ? 1024 : 0), loadImage('foliage_n.webp', q.lite ? 256 : q.tex <= 256 ? 512 : 0)]).then(([img, nrm]) => {
    if (atlas?.image === img && atlas.userData.k === q) return;
    atlas = imageTex(img, { repeat: false }); atlas.userData.k = q; leaves = leafMat(atlas, { sway: 0.12, nrm: imageTex(nrm, { srgb: false, repeat: false }) });
  }));
}

// ---------------------------------------------------------------- terrain
// height(x,z); splat(x,z,h) -> [b, c]; shade optional
export function terrain({ size = 400, seg = 128, height, splat = () => [0, 0], layers = ['grass', 'dirt', 'rock'], scale = 0.25, tint, shade, cx = 0, cz = 0, inner = 60, albedo }) {
  if (quality().lite) seg = Math.min(seg, 64); else if (quality().tex <= 256) seg = Math.min(seg, 96);
  const n = seg + 1, pos = new Float32Array(n * n * 3), sp = new Float32Array(n * n * 2), col = new Float32Array(n * n * 3), idx = [];
  // denser near the middle
  const map = t => { const s = t * 2 - 1, a = Math.abs(s); const k = inner / (size / 2); return Math.sign(s) * (a < 0.6 ? a / 0.6 * k : k + ((a - 0.6) / 0.4) ** 1.5 * (1 - k)) * size / 2; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cx + map(i / seg), z = cz + map(j / seg), h = height(x, z), o = j * n + i;
    pos.set([x, h, z], o * 3); sp.set(splat(x, z, h), o * 2);
    let c = shade ? shade(x, z, h) : 1;
    // hollows in the land see less sky
    const r = 6, occ = 1 - clamp(((height(x + r, z) + height(x - r, z) + height(x, z + r) + height(x, z - r)) / 4 - h) / 5, 0, 0.4);
    if (typeof c === 'number') col.fill(c * occ, o * 3, o * 3 + 3); else col.set([c[0] * occ, c[1] * occ, c[2] * occ], o * 3);
    if (i < seg && j < seg) idx.push(o, o + n, o + 1, o + 1, o + n, o + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('splat', new THREE.BufferAttribute(sp, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, terrainMat(...layers, scale, tint, albedo)); m.receiveShadow = true; m.userData.own = true;
  return m;
}

// ---------------------------------------------------------------- vegetation geometry
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.s = []; this.i = []; this.r = []; }
  get count() { return this.p.length / 3; }
  v(p, n, u, w, c, s) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, w); this.c.push(c[0], c[1], c[2]); this.s.push(s); this.r.push(this.rad || 0); return this.count - 1; }
  // a bent strip from base along dir; `up` is the card normal; bend droops the tip
  strip(card, base, dir, side, len, wid, { seg = 1, bend = 0, col = [1, 1, 1], centre = null, sway = 1, fold = 0, dark = 0.6 } = {}) {
    const [u0, v0, u1, v1] = CARDS[card], nrm = new THREE.Vector3().crossVectors(side, dir).normalize(), o = this.count;
    const cols = fold ? 3 : 2;
    for (let j = 0; j <= seg; j++) {
      const t = j / seg, c = base.clone().addScaledVector(dir, len * t); c.y -= bend * len * t * t;
      for (let i = 0; i < cols; i++) {
        const f = i / (cols - 1), p = c.clone().addScaledVector(side, (f - 0.5) * wid);
        if (fold) p.addScaledVector(nrm, -Math.abs(f - 0.5) * fold * wid);
        const n = centre ? p.clone().sub(centre).normalize().lerp(nrm, 0.25).normalize() : nrm.clone().lerp(new THREE.Vector3(0, 1, 0), 0.4).normalize();
        const k = dark + (1 - dark) * t;
        this.v(p, n, u0 + (u1 - u0) * f, v1 + (v0 - v1) * t, [col[0] * k, col[1] * k, col[2] * k], sway * t);
      }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < cols - 1; i++) { const a = o + j * cols + i; this.i.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); }
  }
  tube(pts, r0, r1, sides = 6, col = [1, 1, 1], flare = 0) {
    const o = this.count; let len = 0;
    for (let j = 0; j < pts.length; j++) {
      const t = j / (pts.length - 1), d = pts[Math.min(j + 1, pts.length - 1)].clone().sub(pts[Math.max(j - 1, 0)]).normalize();
      const a = new THREE.Vector3(1, 0, 0); if (Math.abs(d.x) > 0.9) a.set(0, 0, 1); a.cross(d).normalize(); const b = d.clone().cross(a);
      if (j) len += pts[j].distanceTo(pts[j - 1]);
      for (let i = 0; i <= sides; i++) {
        const an = i / sides * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
        const r = (r0 + (r1 - r0) * t) * (1 + flare * Math.max(0, 1 - t * 6) * (0.5 + 0.5 * Math.cos(an * 5)));
        const k = 0.6 + 0.4 * Math.min(1, t * 3); this.rad = sides >= 6 ? r : 0;
        this.v(pts[j].clone().addScaledVector(n, r), n, i / sides * Math.max(1, Math.round(r0 * 4)), -len / 2, [col[0] * k, col[1] * k, col[2] * k], 0);
      }
    }
    for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < sides; i++) { const a = o + j * (sides + 1) + i; this.i.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1); }
  }
  build(bark) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (bark) {
      const n = this.count, E = new Float32Array(n * 4).fill(FAR), S = new Float32Array(n * 4), D = FEEL.relief ? surface(bark).depth * 2 * TUNE.reliefScale : 0;
      for (let i = 0; i < n; i++) { const r = this.r[i]; S.set(r ? [Math.min(D, r * 0.16), 1 / r, this.p[i * 3 + 1], 0] : [0, 0, this.p[i * 3 + 1], 0], i * 4); }
      g.setAttribute('edge', new THREE.BufferAttribute(E, 4)); g.setAttribute('shell', new THREE.BufferAttribute(S, 4));
    } else g.setAttribute('sway', new THREE.Float32BufferAttribute(this.s, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const aspect = c => CARDS[c][4] || 1;
function radial(a, up) { return V(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up)); }
const sideOf = d => { const s = V(0, 1, 0).cross(d); return s.lengthSq() < 1e-4 ? V(1, 0, 0) : s.normalize(); };

function crown(L, r, c, R, n, card, size, col, squash = 0.75) {
  for (let i = 0; i < n; i++) {
    const d = V(r.range(-1, 1), r.range(-0.5, 1), r.range(-1, 1)).normalize();
    const base = c.clone().add(V(d.x * R, d.y * R * squash, d.z * R).multiplyScalar(r.range(0.2, 0.75)));
    const dir = d.clone().add(V(0, 0.4, 0)).normalize(), side = sideOf(dir).applyAxisAngle(dir, r.range(-1.2, 1.2));
    const k = 0.55 + 0.5 * clamp(d.y * 0.5 + 0.5, 0, 1) * r.range(0.85, 1.1), s = size * r.range(0.8, 1.25);
    L.strip(card, base, dir, side, s, s * aspect(card), { centre: c.clone().add(V(0, -R * 0.4, 0)), col: col.map(v => v * k), sway: 0.6 });
  }
}

const SPECIES = {
  palm(r, T, L) {
    const h = r.range(7, 11), lean = r.range(0.5, 2.5), pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(V(lean * t * t, h * t, 0)); }
    T.tube(pts, 0.26, 0.15, 10, [1, 1, 1], 0.5);
    const top = pts[8];
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, up = i < 4 ? r.range(0.8, 1.2) : r.range(0.1, 0.8), d = radial(a, up), len = r.range(3.6, 4.6);
      L.strip('frond', top, d, sideOf(d), len, len * 0.42, { seg: 5, bend: 0.75, fold: 0.35, col: [r.range(0.8, 1.05), 1, 0.8], sway: 1.4 });
    }
    return 'palm';
  },
  jungle(r, T, L) {
    const h = r.range(12, 18);
    T.tube([V(0, -0.5, 0), V(0, 0.6, 0), V(0, 2, 0), V(0.15, h * 0.3, 0), V(0.3, h * 0.5, 0), V(0, h * 0.8, 0.2)], 0.55, 0.25, 12, [1.3, 1.25, 1.15], 2.2);
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; T.tube([V(Math.cos(a) * 0.3, 1.8, Math.sin(a) * 0.3), V(Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9), V(Math.cos(a) * 1.7, -0.3, Math.sin(a) * 1.7)], 0.22, 0.1, 5, [1.2, 1.15, 1.05]); }
    const c = V(0, h * 0.85, 0);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + r(), e = c.clone().add(V(Math.cos(a) * 4, r.range(-1, 2.5), Math.sin(a) * 4));
      T.tube([V(0, h * 0.65, 0), e.clone().lerp(V(0, h * 0.7, 0), 0.5), e], 0.25, 0.08, 5, [1.2, 1.2, 1.1]);
      crown(L, r, e, 3.6, 12, i % 2 ? 'leaf' : 'leaf2', 3.6, [0.85, 1, 0.8], 0.5);
      if (i % 2) L.strip('vine', e.clone().add(V(0, -6, 0)), V(0, 1, 0), sideOf(radial(a, 0)), 6, 3, { sway: 0.3, dark: 1 });
    }
    crown(L, r, c.clone().add(V(0, 2, 0)), 4, 14, 'leaf2', 4, [0.9, 1, 0.8], 0.5);
    return 'bark';
  },
  broad(r, T, L, card = 'leaf2', col = [0.95, 1, 0.85]) {
    const h = r.range(6, 9);
    T.tube([V(0, -0.3, 0), V(0, 0.5, 0), V(0, h * 0.3, 0), V(0.2, h * 0.6, 0)], 0.32, 0.14, 10, [1, 1, 1], 0.6);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + r(), e = V(Math.cos(a) * 2.2, h * r.range(0.6, 0.85), Math.sin(a) * 2.2);
      T.tube([V(0.1, h * 0.4, 0), e], 0.14, 0.05, 5); crown(L, r, e, 2.2, 10, card, 2.4, col);
    }
    crown(L, r, V(0, h * 0.9, 0), 2.2, 12, card, 2.5, col);
    return 'bark';
  },
  autumn(r, T, L) { return SPECIES.broad(r, T, L, 'autumn', [1, 0.95, 0.9]); },
  olive(r, T, L) {
    T.tube([V(0, -0.2, 0), V(0.2, 1, 0.1), V(-0.1, 2, 0)], 0.35, 0.22, 7, [1.3, 1.3, 1.2], 0.5);
    for (let i = 0; i < 4; i++) { const a = i * 1.6, e = V(Math.cos(a) * 1.6, 3.2 + r(), Math.sin(a) * 1.6); T.tube([V(-0.1, 1.8, 0), e], 0.16, 0.06, 5, [1.3, 1.3, 1.2]); crown(L, r, e, 1.6, 9, 'leaf2', 1.7, [1.0, 1.05, 1.0]); }
    return 'bark';
  },
  pine(r, T, L, snow = 0) {
    const h = r.range(10, 15); T.tube([V(0, -0.3, 0), V(0, 0.6, 0), V(0, h * 0.4, 0), V(0, h, 0)], 0.3, 0.04, 9, [1, 1, 1], 0.4);
    const tiers = 11;
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers, y = h * (0.3 + 0.68 * t), len = (1 - t) * 2.7 + 0.6, n = t > 0.7 ? 5 : 7;
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + k * 0.7 + r() * 0.4, d = radial(a, -0.25 + t * 0.5);
        const col = snow ? [1.3, 1.5, 1.9] : [0.8, 0.95, 0.9];
        L.strip('bough', V(0, y, 0), d, sideOf(d).applyAxisAngle(d, r.range(-0.5, 0.5)), len, len * 0.9, { seg: 2, bend: 0.15, col, centre: V(0, y - 1.5, 0), sway: 0.4, dark: 0.45 });
        if (snow && i % 2 === 0) L.strip('bough', V(0, y + 0.12, 0), d, sideOf(d), len * 0.8, len * 0.6, { seg: 2, bend: 0.15, col: [3.5, 2.6, 5], centre: V(0, y - 3, 0), sway: 0.4, dark: 0.7 });
      }
    }
    return 'bark';
  },
  snowpine(r, T, L) { return SPECIES.pine(r, T, L, 1); },
  bush(r, T, L) { crown(L, r, V(0, 0.6, 0), 0.9, 16, 'leaf2', 1.15, [0.8, 0.95, 0.75]); },
  under(r, T, L) { // mid-storey jungle tree
    const h = r.range(4, 7); T.tube([V(0, -0.3, 0), V(0.2, h * 0.5, 0), V(0, h, 0.1)], 0.16, 0.06, 6, [1.2, 1.2, 1.1]);
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + r(), e = V(Math.cos(a) * 1.5, h * r.range(0.65, 1), Math.sin(a) * 1.5); T.tube([V(0.1, h * 0.55, 0), e], 0.07, 0.03, 4); crown(L, r, e, 1.6, 9, i % 2 ? 'leaf' : 'leaf2', 1.9, [0.8, 1, 0.75], 0.6); }
    return 'bark';
  },
  banana(r, T, L) {
    T.tube([V(0, 0, 0), V(0, 1.6, 0)], 0.14, 0.1, 6, [1.2, 1.6, 0.8]);
    for (let i = 0; i < 8; i++) { const d = radial(i * 2.4, r.range(0.6, 1.2)); L.strip('banana', V(0, 1.3 + i * 0.06, 0), d, sideOf(d), 2.4, 0.9, { seg: 4, bend: 0.6, fold: 0.2, sway: 1 }); }
    return 'bark';
  },
  fern(r, T, L) { for (let i = 0; i < 9; i++) { const d = radial(i * 0.7 + r(), r.range(0.5, 1.1)); L.strip('fern', V(0, 0, 0), d, sideOf(d), r.range(0.9, 1.4), 0.55, { seg: 3, bend: 0.6, sway: 0.5 }); } },
  grass(r, T, L) { for (let i = 0; i < 3; i++) { const s = radial(i * 1.05, 0); L.strip('grass', V(0, -0.05, 0), V(0, 1, 0), s, 0.45, 1.1, { sway: 0.8, dark: 0.55, col: [0.85, 1, 0.75], centre: V(0, -2, 0) }); } },
  far(r, T, L, card = 'tree_far', h = 16) { for (let i = 0; i < 3; i++) L.strip(card, V(0, -0.3, 0), V(0, 1, 0), radial(i * 1.047, 0), h, h * aspect(card), { sway: 0, dark: 0.7, centre: V(0, h * 0.3, 0) }); },
  farpine(r, T, L) { SPECIES.far(r, T, L, 'pine_far', 16); },
  farpalm(r, T, L) { SPECIES.far(r, T, L, 'palm_far', 12); },
};
const speciesCache = new Map();
function species(kind, v) {
  const k = kind + v;
  if (!speciesCache.has(k)) {
    const T = new Geo(), L = new Geo(), bark = SPECIES[kind](rng(v * 977 + kind.length * 31 + kind.charCodeAt(0)), T, L);
    speciesCache.set(k, { trunk: T.count ? T.build(bark) : null, leaf: L.build(), bark });
  }
  return speciesCache.get(k);
}

// list of {x,y,z,s,ry}
export function grove(kind, list, { shadow = true, variants = 3, tint } = {}) {
  const root = new THREE.Group(); if (!list.length || !leaves) return root;
  if (kind.startsWith('far') || kind === 'grass') variants = 1;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), r = rng(list.length + 5), c = new THREE.Color();
  for (let v = 0; v < variants; v++) {
    const sub = list.filter((_, i) => i % variants === v); if (!sub.length) continue;
    const S = species(kind, v);
    for (const [g, m, isLeaf] of [[S.trunk, S.trunk && surf(S.bark, { macro: 0.1, cut: true }), false], [S.leaf, leaves, true]]) {
      if (!g) continue;
      const im = new THREE.InstancedMesh(g, m, sub.length);
      sub.forEach((t, i) => {
        const s = t.s || 1; im.setMatrixAt(i, M.compose(V(t.x, t.y || 0, t.z), q.setFromAxisAngle(up, t.ry ?? (t.x * 12.9 + t.z * 7.1)), V(s, s * (t.sy || 1), s)));
        if (isLeaf) { const k = r.range(0.8, 1.1); c.setRGB(k * r.range(0.9, 1.1), k, k * r.range(0.85, 1.05)); if (tint) c.multiply(new THREE.Color(tint)); im.setColorAt(i, c); }
      });
      im.castShadow = shadow; im.receiveShadow = true; im.userData.shared = true; im.computeBoundingSphere(); root.add(im);
    }
  }
  return root;
}
export const density = n => Math.max(1, Math.round(n * quality().foliage));

// ---------------------------------------------------------------- water
let waveTex;
function waves() {
  if (waveTex) return waveTex;
  const N = 256, src = noise().image.data, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) h[i] = (1 - Math.abs(src[i * 4] / 127 - 1)) * 0.6 + src[i * 4 + 1] / 255 * 0.3 + src[i * 4 + 2] / 255 * 0.1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (a, b) => h[((b + N) % N) * N + (a + N) % N], i = (y * N + x) * 4;
    const dx = (at(x + 1, y) - at(x - 1, y)) * 6, dy = (at(x, y + 1) - at(x, y - 1)) * 6, l = Math.hypot(dx, dy, 1);
    d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  waveTex = new THREE.DataTexture(d, N, N); waveTex.wrapS = waveTex.wrapT = THREE.RepeatWrapping; waveTex.generateMipmaps = true;
  waveTex.minFilter = THREE.LinearMipmapLinearFilter; waveTex.magFilter = THREE.LinearFilter; waveTex.anisotropy = 4; waveTex.needsUpdate = true;
  return waveTex;
}

// depthAt(x,z) gives water depth for shoreline colour and foam.
export function water({ size = 2000, y = 0, x = 0, z = 0, color = 0x0b3540, shallow = 0x2a8a80, amp = 0.3, flow = [0.02, 0.01], chop = 1, depthAt = null, seg = 96, opacity = 0.92, gold = false, w, d, foam = 1, rough = 0.06 } = {}) {
  const lite = quality().lite;
  w ||= size; d ||= size;
  const g = new THREE.PlaneGeometry(w, d, depthAt || amp > 0.2 ? (lite ? 32 : seg) : 1, depthAt || amp > 0.2 ? (lite ? 32 : seg) : 1); g.rotateX(-Math.PI / 2);
  const P = g.attributes.position, dep = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    if (!depthAt && w > 500) { // concentrate vertices near the centre
      const f = v => Math.sign(v) * Math.pow(Math.abs(v) / (w / 2), 2.2) * (w / 2); P.setX(i, f(P.getX(i))); P.setZ(i, f(P.getZ(i)));
    }
    dep[i] = depthAt ? depthAt(P.getX(i) + x, P.getZ(i) + z) : 20;
  }
  g.setAttribute('depth', new THREE.BufferAttribute(dep, 1));
  let m;
  {
    m = new THREE.MeshStandardMaterial({ color, roughness: gold ? 0.25 : rough, metalness: gold ? 1 : 0, transparent: !gold && opacity < 1, opacity });
    if (gold) { m.emissive = new THREE.Color(0xff7a10); m.emissiveIntensity = 0.9; }
    const u = { tWave: { value: waves() }, uShallow: { value: new THREE.Color(shallow) }, uW: { value: new THREE.Vector4(amp, flow[0], flow[1], chop) }, uFoam: { value: foam } };
    patch(m, 'water' + gold + !!lite, sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'uniform float uTime; uniform vec4 uW; attribute float depth; varying float vDep; varying vec3 vWW;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vDep = depth; vec4 ww = modelMatrix * vec4(transformed, 1.0);
        float a = uW.x * smoothstep(0.0, 4.0, depth);
        transformed.y += a * (sin(ww.x * 0.21 + uTime * 1.1) * 0.5 + sin(ww.z * 0.17 + ww.x * 0.08 + uTime * 0.9) * 0.5 + sin(ww.x * 0.5 - ww.z * 0.4 + uTime * 1.7) * 0.2);
        vWW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = 'uniform sampler2D tWave, uNoise; uniform float uTime; uniform vec4 uW; uniform vec3 uShallow; varying float vDep; varying vec3 vWW; uniform float uFoam;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `
        vec2 fl = uW.yz * uTime; float dist = length(vWW - cameraPosition);
        vec3 w1 = texture2D(tWave, vWW.xz * 0.045 + fl).xyz * 2.0 - 1.0, w2 = texture2D(tWave, vWW.xz * 0.13 - fl * 1.7 + 0.3).xyz * 2.0 - 1.0, w3 = texture2D(tWave, vWW.zx * 0.011 + fl * 0.4).xyz * 2.0 - 1.0;
        float sh = 1.0 - smoothstep(0.0, 5.0, vDep);
        float fn = texture2D(uNoise, vWW.xz * 0.3 + fl * 2.0).g;
        ${gold ? `vec2 gq = vWW.xz * vec2(0.22, 0.07) + fl * vec2(1.0, 1.5); float warp = texture2D(uNoise, gq * 0.7).r;
        float crust = smoothstep(0.4, 0.68, texture2D(uNoise, gq + warp * 0.4).r * 0.7 + texture2D(uNoise, gq * 2.3 - fl).g * 0.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.35, 0.14, 0.02), crust * 0.8); float foam = 0.0;` : `
        diffuseColor.rgb = mix(diffuseColor.rgb, uShallow, sh);
        float foam = smoothstep(0.5, 0.0, vDep + (fn - 0.5) * 0.8 + 0.25 * sin(uTime * 1.2 + vDep * 6.0)) ;
        foam = max(foam * 0.6, smoothstep(0.75, 1.0, w1.x + w2.y + fn * 0.5) * uW.x * 0.6);
        foam *= uFoam; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9), foam);
        diffuseColor.a = max(mix(diffuseColor.a, 0.35, sh * 0.9), foam) * smoothstep(-0.05, 0.15, vDep);`}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.6, foam) + 0.08 * smoothstep(50.0, 600.0, dist);')
        .replace('#include <normal_fragment_maps>', `{ vec2 nn = (w1.xy + w2.xy * 0.6 + w3.xy * 0.8) * 0.35 * uW.w * (1.0 - 0.6 * smoothstep(100.0, 800.0, dist));
          normal = normalize((viewMatrix * vec4(normalize(vec3(nn.x, 1.0, nn.y)), 0.0)).xyz); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (gold ? 'totalEmissiveRadiance *= (0.15 + 1.8 * (1.0 - crust) * (1.0 - crust)) * (0.7 + fn * 0.6);' : 'totalEmissiveRadiance += uShallow * 0.04 * sh;'));
      // sunlight scattered inside the body of the water
      light(sh, { lean: !!lite, sss: !gold, pre: gold ? '' : `lxSss = vec3(0.2, 0.6, 0.6) * ${glf(sssK(1))}; lxThin = max(0.6 + w1.x + w2.y, 0.0) * ${glf(sssK(2))};` });
    });
  }
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.receiveShadow = !lite; mesh.userData.own = true; mesh.renderOrder = 1;
  return mesh;
}

// ---------------------------------------------------------------- particles
const PVS = `attribute vec4 aP; attribute vec4 aC; attribute vec4 aX; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed;
void main(){ vUv = position.xy; vC = aC; vK = aX.y; vSeed = aX.z;
  float c = cos(aX.x), s = sin(aX.x); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
  vec4 mv;
  if (aX.w > 0.5) { mv = viewMatrix * vec4(aP.xyz + vec3(q.x, 0.0, q.y) * aP.w, 1.0); }
  else { mv = viewMatrix * vec4(aP.xyz, 1.0); vC.a *= smoothstep(0.3, 1.2 + aP.w, -mv.z); mv.xy += q * aP.w * (aX.y == 4.0 ? vec2(0.08, 3.0) : vec2(1.0)); }
  gl_Position = projectionMatrix * mv; }`;
const PFS = `uniform sampler2D uNoise; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed;
void main(){ float r = length(vUv); if (r > 1.0) discard; float a;
  if (vK == 1.0) { float n = texture2D(uNoise, vUv * 0.35 + vSeed).r * 0.7 + texture2D(uNoise, vUv * 0.8 + vSeed * 3.1).g * 0.3; a = smoothstep(1.0, 0.1, r) * smoothstep(0.25, 0.75, n + 0.35 * (1.0 - r)); gl_FragColor = vec4(vC.rgb * (0.75 + 0.5 * n - vUv.y * -0.2), vC.a * a); return; }
  if (vK == 2.0) { float n = texture2D(uNoise, vUv * 0.4 + vec2(vSeed, vSeed * 1.7)).r; a = smoothstep(1.0, 0.0, r + (n - 0.5) * 0.8); gl_FragColor = vec4(vC.rgb * a * vC.a * (0.6 + n), 1.0); return; }
  if (vK == 3.0) a = smoothstep(0.12, 0.0, abs(r - 0.85));
  else if (vK == 5.0) a = step(abs(vUv.x), 0.7) * step(abs(vUv.y), 0.45);
  else a = pow(1.0 - r, 2.0);
  #ifdef ADD
  gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0);
  #else
  gl_FragColor = vec4(vC.rgb, vC.a * a);
  #endif
}`;
export const PK = { glow: 0, smoke: 1, fire: 2, ring: 3, rain: 4, flake: 5 };

class Pool {
  constructor(max, add) {
    this.max = max; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['aP', 'aC', 'aX']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: { uNoise: U.uNoise }, defines: add ? { ADD: 1 } : {}, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 11 : 10; this.mesh.userData.own = true;
  }
  flush() {
    const P = this.g.attributes.aP.array, C = this.g.attributes.aC.array, X = this.g.attributes.aX.array;
    this.list.forEach((p, i) => {
      const t = p.t / p.life, o = i * 4, fade = Math.min(1, t / (p.fin || 0.05)) * (1 - smooth((t - (p.hold ?? 0.3)) / (1 - (p.hold ?? 0.3))));
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s + (p.s1 - p.s) * t;
      C[o] = p.c[0]; C[o + 1] = p.c[1]; C[o + 2] = p.c[2]; C[o + 3] = p.a * fade;
      X[o] = p.rot; X[o + 1] = p.k; X[o + 2] = p.seed; X[o + 3] = p.flat ? 1 : 0;
    });
    this.g.instanceCount = this.list.length;
    for (const k of ['aP', 'aC', 'aX']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, this.list.length * 4)); a.needsUpdate = true; }
  }
}

export class Particles {
  constructor() {
    const n = Math.round(1500 * quality().parts);
    this.add = new Pool(n, true); this.mix = new Pool(n, false); this.root = new THREE.Group(); this.root.add(this.mix.mesh, this.add.mesh);
    this.emitters = []; this.r = rng(99);
  }
  spawn(o) {
    const pool = o.add || o.k === PK.fire || o.k === undefined ? this.add : this.mix;
    if (pool.list.length >= pool.max) return;
    pool.list.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, t: 0, s: 0.2, s1: o.s1 ?? o.s ?? 0.2, c: [1, 1, 1], a: 1, k: PK.glow, g: 0, drag: 0, rot: this.r() * 6.28, spin: 0, seed: this.r() * 10, ...o });
  }
  burst(x, y, z, n, o = {}) {
    n = Math.ceil(n * quality().parts); const r = this.r, sp = o.speed ?? 4;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, e = r.range(o.up ?? -0.2, 1.4), v = sp * r.range(0.4, 1);
      this.spawn({ ...o, x, y, z, vx: Math.cos(a) * Math.cos(e) * v + (o.vx || 0), vy: Math.sin(e) * v + (o.vy || 0), vz: Math.sin(a) * Math.cos(e) * v + (o.vz || 0), life: (o.life || 0.6) * r.range(0.6, 1.2), s: (o.s || 0.08) * r.range(0.6, 1.3), s1: (o.s1 ?? 0.01) * r.range(0.7, 1.3) });
    }
  }
  explode(x, y, z, k = 1) {
    const b = quality().lite ? 0.45 : 1;
    this.spawn({ x, y: y + 1, z, s: 2.5 * k, s1: 4.5 * k, life: 0.2, c: [3 * b, 1.3 * b, 0.35 * b], hold: 0 });
    this.burst(x, y + 0.6, z, 10, { k: PK.fire, speed: 4 * k, up: 0.2, s: 0.8 * k, s1: 1.6 * k, life: 0.5, c: [2.6 * b, 1.0 * b, 0.25 * b], drag: 3, spin: 2 });
    this.burst(x, y + 0.8, z, 12, { k: PK.fire, speed: 6 * k, up: 0.1, vy: 1.5, s: 1.1 * k, s1: 2.4 * k, life: 0.95, c: [1.6 * b, 0.42 * b, 0.07 * b], drag: 3, spin: -1.5 });
    this.burst(x, y + 1.2, z, 10, { k: PK.smoke, speed: 3.5 * k, up: 0.3, vy: 2.2, s: 1.2 * k, s1: 3.8 * k, life: 2.8, c: [0.07, 0.06, 0.055], a: 0.7, drag: 1.5, fin: 0.12, spin: 0.4 });
    this.burst(x, y + 0.3, z, 8, { k: PK.smoke, speed: 7 * k, up: 0, s: 0.6 * k, s1: 2 * k, life: 1.4, c: [0.3, 0.25, 0.2], a: 0.45, drag: 3 });
    this.burst(x, y + 0.5, z, 24, { speed: 13 * k, up: 0.2, s: 0.07, life: 1.0, c: [8, 4, 1], g: 12 });
    this.burst(x, y + 0.5, z, 10, { k: PK.flake, speed: 10 * k, up: 0.5, s: 0.1, s1: 0.08, life: 1.2, c: [0.05, 0.04, 0.03], g: 14, spin: 9, hold: 0.8 });
  }
  // a charge going off under water: a flash, a swelling shock and a boil of bubbles
  depthCharge(x, y, z, k = 1) {
    this.spawn({ x, y, z, s: 2 * k, s1: 5 * k, life: 0.25, c: [2.5, 2.2, 1.6], hold: 0 });
    this.spawn({ x, y, z, s: 1 * k, s1: 8 * k, life: 0.6, c: [0.25, 0.4, 0.45], hold: 0 });
    this.burst(x, y, z, 12, { k: PK.smoke, speed: 7 * k, up: -1.2, vy: 1, s: 1.2 * k, s1: 3.5 * k, life: 2.2, c: [0.55, 0.75, 0.8], a: 0.5, drag: 3, spin: 0.5 });
    this.burst(x, y, z, 40, { k: PK.ring, add: true, speed: 8 * k, up: -1, vy: 2, s: 0.12, s1: 0.25, life: 2, c: [0.7, 1, 1.1], drag: 2, g: -3 });
  }
  // continuous emitters: fire, smoke, steam, embers
  emit(type, x, y, z, k = 1) { this.emitters.push({ type, x, y, z, k, acc: this.r() }); }
  weather(type, k = 1) { this.wx = type ? { type, k, acc: 0 } : null; }
  clear() { this.add.list = []; this.mix.list = []; this.emitters = []; this.wx = null; }
  update(dt, cam) {
    const r = this.r, q = quality().parts;
    for (const e of this.emitters) {
      if (Math.abs(e.x - cam.x) + Math.abs(e.z - cam.z) > (e.far || 160) * Math.max(1, e.k / 2)) continue;
      const rate = { fire: 16, smoke: 3, steam: 5, embers: 6, column: 2.5, spray: 10 }[e.type] * q;
      e.acc += dt * rate;
      while (e.acc > 1) {
        e.acc--; const k = e.k, j = () => r.range(-0.4, 0.4) * k;
        if (e.type === 'fire') { this.spawn({ k: PK.fire, x: e.x + j(), y: e.y + 0.2 * k, z: e.z + j(), vy: r.range(1.2, 2.4) * k, vx: r.range(-0.3, 0.3), s: 0.55 * k, s1: 0.1 * k, life: r.range(0.5, 0.9), c: [3.2, 1.2, 0.3], a: quality().lite ? 0.45 : 0.8, fin: 0.15 }); if (r() < 0.15) this.spawn({ x: e.x, y: e.y + 0.5 * k, z: e.z, s: 2.5 * k, life: 0.5, c: [0.5, 0.2, 0.05], fin: 0.4 }); }
        else if (e.type === 'smoke' || e.type === 'column') this.spawn({ k: PK.smoke, x: e.x + j(), y: e.y, z: e.z + j(), vy: 2.2 * k, vx: 0.8 * k, s: 1 * k, s1: 5 * k, life: 6, c: e.type === 'column' ? [0.04, 0.035, 0.03] : [0.2, 0.19, 0.18], a: 0.55, fin: 0.15, spin: 0.2 });
        else if (e.type === 'steam' || e.type === 'spray') this.spawn({ k: PK.smoke, x: e.x + j() * 3, y: e.y, z: e.z + j() * 3, vy: 1.2 * k, vx: r.range(-0.5, 0.5), s: 1.2 * k, s1: 4 * k, life: 4, c: [0.8, 0.82, 0.85], a: 0.25, fin: 0.25, spin: 0.1 });
        else if (e.type === 'embers') this.spawn({ x: e.x + j() * 2, y: e.y, z: e.z + j() * 2, vy: r.range(1, 3), vx: r.range(-0.5, 1), s: 0.03, s1: 0.01, life: 2.5, c: [8, 3, 0.6] });
      }
    }
    if (this.wx) {
      const { type, k } = this.wx, R = 18;
      this.wx.acc += dt * ({ rain: 500, snow: 160, dust: 20, ash: 60, notes: 25, motes: 12, bubbles: 20, leaves: 6 }[type] || 0) * k * q;
      while (this.wx.acc > 1) {
        this.wx.acc--; const x = cam.x + r.range(-R, R), z = cam.z + r.range(-R, R), y = cam.y + r.range(-2, 8);
        if (type === 'rain') this.spawn({ k: PK.rain, x, y: cam.y + 10, z, vy: -22, vx: 1.5, s: 0.12, life: 0.7, c: [0.7, 0.75, 0.8], a: 0.35, rot: 0, hold: 0.9 });
        else if (type === 'snow') this.spawn({ k: PK.glow, add: false, x, y: cam.y + 8, z, vy: -1.6, vx: r.range(0, 1.2), s: 0.05, life: 7, c: [1, 1, 1], a: 0.9, hold: 0.9 });
        else if (type === 'ash') this.spawn({ k: PK.glow, add: r() < 0.3, x, y, z, vy: -0.6, vx: 0.8, s: 0.035, life: 5, c: [3, 1.2, 0.3], a: 0.8, fin: 0.2 });
        else if (type === 'notes') this.spawn({ k: PK.flake, x, y: cam.y + 6, z, vy: -1.5, vx: r.range(-1, 2), vz: r.range(-1, 1), s: 0.09, life: 6, spin: r.range(-5, 5), c: [0.75, 0.72, 0.6], hold: 0.9 });
        else if (type === 'leaves') this.spawn({ k: PK.flake, x, y: cam.y + 6, z, vy: -1, vx: 0.8, s: 0.07, life: 8, spin: 2, c: [0.5, 0.22, 0.05], hold: 0.9 });
        else if (type === 'bubbles') this.spawn({ k: PK.ring, add: true, x: cam.x + r.range(-8, 8), y: cam.y - 5, z: cam.z + r.range(-8, 8), vy: 2, s: 0.05, s1: 0.1, life: 5, c: [0.4, 0.6, 0.7] });
        else this.spawn({ x: cam.x + r.range(-10, 10), y: cam.y + r.range(-1.5, 3), z: cam.z + r.range(-10, 10), vx: r.range(-0.1, 0.1), vy: r.range(-0.05, 0.1), s: 0.02, life: 6, c: [1.5, 1.3, 1], a: 0.6, fin: 0.4 });
      }
    }
    for (const pool of [this.add, this.mix]) {
      const L = pool.list; let n = 0;
      for (const p of L) {
        p.t += dt; if (p.t >= p.life) continue;
        const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.g * dt; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; L[n++] = p;
      }
      L.length = n; pool.flush();
    }
  }
  warm(sec, cam) { for (let t = 0; t < sec; t += 0.25) this.update(0.25, cam); }
}
