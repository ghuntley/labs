// Signature vegetation for the quest sets: the umbrella-crowned autumn trees of Merlin's woods,
// broad oaks, apple trees, bushes, ferns and grass. Trunks go into the batched kit; leaves are
// alpha-cut cards with soft spherical normals, drawn instanced.
import * as THREE from '../../../vendor/three.module.min.js';
import { Geo, mixc } from './geo.js';
import { rng, fbm2 } from '../../../core/math.js';

const TAU = Math.PI * 2;
// Atlas cells (2x2): 0 broad leaves, 1 small dense leaves, 2 grass blades, 3 fern frond.
const CELL = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]];
let atlasTex = null;
function atlas() {
  if (atlasTex) return atlasTex;
  const S = 1024, h = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = rng(77);
  const leaf = (px, py, L, W, a, v) => {
    x.save(); x.translate(px, py); x.rotate(a);
    const g = x.createLinearGradient(0, -W, 0, W); const k = q => `rgb(${q * v | 0},${q * v | 0},${q * v * 0.92 | 0})`;
    g.addColorStop(0, k(255)); g.addColorStop(0.5, k(215)); g.addColorStop(0.5, k(185)); g.addColorStop(1, k(150));
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.25, -W * 1.3, L * 0.7, -W, L, 0); x.bezierCurveTo(L * 0.7, W, L * 0.25, W * 1.3, 0, 0); x.fill();
    x.strokeStyle = 'rgba(90,90,80,.5)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(L * 0.9, 0); x.stroke(); x.restore();
  };
  const cluster = (ox, oy, n, L, W) => {
    x.save(); x.beginPath(); x.rect(ox, oy, h, h); x.clip();
    x.strokeStyle = 'rgb(90,80,70)'; x.lineWidth = 5; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; x.beginPath(); x.moveTo(ox + h / 2, oy + h / 2); x.lineTo(ox + h / 2 + Math.cos(a) * 150, oy + h / 2 + Math.sin(a) * 150); x.stroke(); }
    for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * (h / 2 - L - 6) * (0.85 + 0.15 * Math.sin(a * 5)); leaf(ox + h / 2 + Math.cos(a) * d, oy + h / 2 + Math.sin(a) * d, L * r.range(0.7, 1.1), W * r.range(0.8, 1.2), a + r.range(-0.9, 0.9), 0.55 + 0.45 * (i / n)); }
    x.restore();
  };
  cluster(0, 0, 150, 62, 20); cluster(h, 0, 420, 34, 13);
  // grass
  x.save(); x.beginPath(); x.rect(0, h, h, h); x.clip();
  for (let i = 0; i < 70; i++) { const bx = 40 + r() * (h - 80), H = h * r.range(0.45, 0.97), bend = r.range(-90, 90), w = r.range(7, 14), v = r.range(0.7, 1); const g = x.createLinearGradient(0, S, 0, S - H); g.addColorStop(0, `rgb(${70 * v},${70 * v},${60 * v})`); g.addColorStop(1, `rgb(${255 * v},${255 * v},${225 * v})`); x.fillStyle = g; x.beginPath(); x.moveTo(bx - w, S); x.quadraticCurveTo(bx - w + bend * 0.2, S - H * 0.6, bx + bend, S - H); x.quadraticCurveTo(bx + w + bend * 0.2, S - H * 0.6, bx + w, S); x.fill(); }
  x.restore();
  // fern
  x.save(); x.beginPath(); x.rect(h, h, h, h); x.clip();
  for (let i = 0; i < 22; i++) { const t = i / 22, y = S - 20 - t * (h - 50), L = 190 * Math.sin(Math.min(1, t * 1.1 + 0.12) * Math.PI) + 20; for (const s of [-1, 1]) leaf(h * 1.5, y, L, 13, s > 0 ? -0.45 : Math.PI + 0.45, 0.7 + t * 0.3); }
  x.strokeStyle = 'rgb(150,150,130)'; x.lineWidth = 6; x.beginPath(); x.moveTo(h * 1.5, S); x.lineTo(h * 1.5, h + 20); x.stroke(); x.restore();
  // bleed colour into transparent texels to avoid dark fringes
  const d = x.getImageData(0, 0, S, S), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = p[i + 1] = 150; p[i + 2] = 138; }
  const t = new THREE.DataTexture(new Uint8Array(p.buffer), S, S); t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return (atlasTex = t);
}

function leafMaterial(S, o = {}) {
  const key = 'leaf' + (o.see ? 's' : '') + (o.wind ?? 1);
  S.leafMats ||= {}; if (S.leafMats[key]) return S.leafMats[key];
  const m = new THREE.MeshStandardMaterial({ map: atlas(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.7 });
  if (S.q.msaa) m.alphaToCoverage = true;
  const w = (o.wind ?? 1).toFixed(2);
  if (S.R.patch) S.R.patch(m, {
    key: 'q' + key, vHead: 'attribute float sway;', vWorld: `s3w.xyz += windAt(s3w.xyz, sway * ${w});`,
    fSurf: `${o.see ? `if (uSee.w > 0.) { vec3 ax = uSee.xyz - cameraPosition; float al = length(ax); ax /= al; vec3 rel = vW - cameraPosition; float along = dot(rel, ax); if (along < al - .8) { float rad = length(rel - ax * along); float k = max((1. - smoothstep(.8, 1.8, rad)) * (1. - smoothstep(al - 2., al - .8, along)), 1. - smoothstep(.5, 1.5, along)); if (k > ign(gl_FragCoord.xy)) discard; } }` : ''}
      gSss = .7; gThin = .7; gSssC = vec3(1.1, 1.05, .7); gRim = .25; gSheen = .1;`,
    fNormalPost: 'normal = normalize(vNormal);',
  });
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas(), alphaTest: 0.42 });
  m.userData.depth = dm; S.trash.push(m, dm);
  return (S.leafMats[key] = m);
}

// Collects leaf cards.
class Cards {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.w = []; this.i = []; }
  // centre, half-axes A and B, normal for lighting, linear colour, cell, sway at bottom/top
  card(C, A, B, N, col, cell = 0, w0 = 0.5, w1 = 0.5, col2 = col, N2) {
    const b = this.p.length / 3, [u, v] = CELL[cell], e = 0.004;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([s, t]) => {
      const q = [C[0] + A[0] * s + B[0] * t, C[1] + A[1] * s + B[1] * t, C[2] + A[2] * s + B[2] * t]; this.p.push(...q);
      let n = N; if (N2) { n = [q[0] - N2[0], (q[1] - N2[1]) * (N2[3] || 1) + (N2[4] || 0), q[2] - N2[2]]; const l = Math.hypot(...n) || 1; n = n.map(k => k / l); }
      this.n.push(...n); this.uv.push(u + (s > 0 ? 0.5 - e : e), v + (t > 0 ? 0.5 - e : e)); this.c.push(...(t > 0 ? col2 : col)); this.w.push(t > 0 ? w1 : w0);
    });
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(this.w, 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const LC = new Map();
// The atlas averages about 0.6, so colours are lifted to compensate.
const L3 = (c, k = 1) => { let q = LC.get(c); if (!q) LC.set(c, q = new THREE.Color(c)); k *= 1.5; return [q.r * k, q.g * k, q.b * k]; };
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(k => k / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// A puff of foliage around c with radii (rx, ry).
function puff(K, r, c, rx, ry, n, size, pal, o = {}) {
  const crown = o.crown || [c[0], c[1] - ry * 0.3, c[2], rx / ry, ry * 0.3];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, y = o.flat ? r.range(-0.5, 1) : r.range(-0.8, 1), q = Math.sqrt(1 - y * y), d = r.range(0.55, 1);
    const dir = [Math.cos(a) * q, y, Math.sin(a) * q], P = [c[0] + dir[0] * rx * d, c[1] + dir[1] * ry * d, c[2] + dir[2] * rx * d];
    const f = norm([dir[0] + r.range(-0.7, 0.7), dir[1] + r.range(-0.3, 0.9), dir[2] + r.range(-0.7, 0.7)]);
    let A = norm(cross(f, Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), B = cross(A, f); const s = size * r.range(0.75, 1.25);
    const lit = 0.45 + 0.55 * Math.min(1, Math.max(0, (y + 0.8) / 1.6)) * (0.6 + 0.4 * d), base = pal[Math.floor(r() * pal.length)], k = r.range(0.85, 1.15);
    K.card(P, A.map(v => v * s), B.map(v => v * s), dir, L3(base, lit * k * 0.8), o.cell ?? 0, o.w ?? 0.5, (o.w ?? 0.5) * 1.3, L3(base, lit * k * 1.15), crown);
  }
}

export const PAL = {
  autumn: [['#b8401c', '#d0601e', '#8e2a18'], ['#d88a1e', '#e8a82a', '#b8641a'], ['#9a2c22', '#c0402a', '#7a2420'], ['#c8a02a', '#a8a030', '#d8b83a']],
  green: [['#4e7a2a', '#6a9432', '#3c6424'], ['#5a8a30', '#7aa03a', '#46702a']],
  deep: [['#2e5a2a', '#3e6e30', '#26482a']],
  blossom: [['#f0b8c8', '#f8d8e0', '#e098b0']],
};

// Build one tree prototype: {trunk: Geo, leaves: geometry}.
// kind: 'umbrella' | 'oak' | 'apple' | 'pine' | 'bush' | 'birch' | 'cypress' | 'dead'
export function tree(S, kind, o = {}) {
  const seed = o.seed || 1, r = rng(seed * 31 + kind.length), g = new Geo({ seed, lod: S.lod }), K = new Cards(), lod = 0.35 + 0.65 * S.lod;
  const pal = o.pal || PAL.green[seed % 2], H = o.h || { umbrella: 9, oak: 9, apple: 5.5, pine: 12, bush: 1.3, birch: 9, cypress: 8, dead: 7 }[kind];
  if (sharedKit(S) && KIT[kind] && !o.own) return { trunk: g, leaves: null, kind, h: H, pal: o.pal, flowers: o.flowers, seed, kit: true };
  const N = n => Math.max(3, Math.round(n * lod)), grow = 1 / Math.sqrt(lod) * 0.95 + 0.05;
  g.use(kind === 'birch' ? 'birch' : 'bark', o.bark || (kind === 'umbrella' ? '#6e5a50' : undefined));
  const trunk = (pts, r0, r1, seg = 8) => g.tube(pts, t => (r0 + (r1 - r0) * t) * (1 + 0.6 * Math.max(0, 1 - t * 8) ** 2), { seg, n: pts.length * 2, ck: t => 0.65 + 0.35 * Math.min(1, t * 3), wob: (a, t) => Math.sin(a * 5 + t * 3) * 0.08 });
  const limb = (a, b, r0, bend = 0.3) => { const m = [(a[0] + b[0]) / 2 + r.range(-bend, bend), (a[1] + b[1]) / 2 + bend, (a[2] + b[2]) / 2 + r.range(-bend, bend)]; g.tube([a, m, b], t => r0 * (1 - t * 0.8), { seg: 5, n: 3 }); return m; };
  if (kind === 'umbrella') {
    const lx = r.range(-0.8, 0.8), lz = r.range(-0.8, 0.8), top = [lx, H * 0.72, lz];
    trunk([[0, -0.3, 0], [lx * 0.2 + 0.15, H * 0.25, lz * 0.3], [lx * 0.7 - 0.1, H * 0.5, lz * 0.6], top], 0.26, 0.13);
    const R = H * 0.36, crown = [lx, H * 0.74, lz, 2.2, 0.6], n = 6;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + r(), d = i ? R * r.range(0.5, 0.75) : 0, c = [lx + Math.cos(a) * d, H * (i ? r.range(0.8, 0.88) : 0.95), lz + Math.sin(a) * d];
      limb([lx * 0.85, H * r.range(0.55, 0.7), lz * 0.85], c, 0.11);
      puff(K, r, c, R * 0.58, H * 0.11, N(20), H * 0.11 * grow, pal, { crown, flat: true, cell: 1 });
    }
    g.use('leaf', pal[2] || pal[0]).with({ occ: 0.35, flags: 8 }, () => g.blob(R * 0.7, lx, H * 0.86, lz, { sy: 0.22, det: 1, soft: 1, amp: 0.3 }));
  } else if (kind === 'oak' || kind === 'apple') {
    const ap = kind === 'apple', fork = [r.range(-0.3, 0.3), H * (ap ? 0.36 : 0.4), r.range(-0.3, 0.3)], R = H * (ap ? 0.45 : 0.42);
    trunk([[0, -0.3, 0], [0.1, H * 0.2, 0], fork], H * 0.055, H * 0.04, 10);
    const cc = [fork[0], H * 0.68, fork[2]], crown = [cc[0], cc[1] - H * 0.05, cc[2], 1.2, 0.3], n = 7;
    for (let i = 0; i < n; i++) {
      const a = i / (n - 1) * TAU + r() * 0.6, d = i ? R * r.range(0.5, 0.7) : 0, c = [cc[0] + Math.cos(a) * d, cc[1] + (i ? r.range(-0.12, 0.1) * H : H * 0.16), cc[2] + Math.sin(a) * d];
      const m = limb(fork, c, H * 0.028, 0.5); if (S.lod > 0.5 && i) limb(m, [c[0] * 1.2, c[1] - H * 0.1, c[2] * 1.1], H * 0.012);
      puff(K, r, c, R * 0.5, H * 0.17, N(18), H * 0.13 * grow, pal, { crown });
      if (ap) for (let k = 0; k < N(7); k++) { const b = r() * TAU, e = r.range(-0.8, 0.5); g.use('gloss', '#c8201a').ball(0.09 * H / 5.5, c[0] + Math.cos(b) * R * 0.45, c[1] + e * H * 0.14, c[2] + Math.sin(b) * R * 0.45, { rows: 4, seg: 6 }); }
      g.use('bark');
    }
    g.use('leaf', pal[2] || pal[0]).with({ occ: 0.4 }, () => g.blob(R * 0.62, cc[0], cc[1], cc[2], { sy: 0.6, det: 1, soft: 1 }));
  } else if (kind === 'birch') {
    trunk([[0, -0.3, 0], [0.2, H * 0.4, 0], [0, H * 0.9, 0.1]], 0.17, 0.05, 7);
    for (let i = 0; i < 6; i++) { const a = i * 2.4, y = H * (0.5 + i * 0.08), c = [Math.cos(a) * 1.3, y + 0.6, Math.sin(a) * 1.3]; limb([0.1, y - 0.5, 0], c, 0.06); puff(K, r, c, 1.3, 1.1, N(12), 0.9 * grow, pal, { crown: [0, H * 0.7, 0, 0.6, 0.3], cell: 1 }); }
  } else if (kind === 'pine' || kind === 'cypress') {
    const cy = kind === 'cypress', R = cy ? H * 0.13 : H * 0.26; trunk([[0, -0.3, 0], [0, H * 0.5, 0], [0, H * 0.95, 0]], H * 0.03, 0.04, 7);
    const tiers = cy ? 9 : 7, P2 = o.pal || PAL.deep[0];
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y = H * ((cy ? 0.12 : 0.25) + t * (cy ? 0.82 : 0.7)), rr = cy ? R * Math.sin(Math.min(1, t * 1.3 + 0.25) * Math.PI * 0.95) + 0.2 : R * (1 - t * 0.85);
      g.use('leaf', P2[2]).with({ occ: 0.3, flags: 8 }, () => g.lathe([[rr * 0.8, y - 0.2], [rr * 0.5, y + H * 0.08], [0, y + H * 0.2]], 0, 0, 0, { seg: 9, wob: a => Math.sin(a * 7 + i) * 0.15 }));
      const n = N(cy ? 8 : 12);
      for (let k = 0; k < n; k++) { const a = k / n * TAU + i, d = [Math.cos(a), 0, Math.sin(a)], s = Math.max(0.5, rr * 0.6); K.card([d[0] * rr * 0.7, y + 0.2, d[2] * rr * 0.7], [-d[2] * s, 0, d[0] * s], [d[0] * s * 0.8, -s * 0.5, d[2] * s * 0.8], norm([d[0], 0.6, d[2]]), L3(P2[k % 3], 1.1), 1, 0.2, 0.5, L3(P2[(k + 1) % 3], 1.3)); }
    }
  } else if (kind === 'bush') {
    for (let i = 0; i < 4; i++) { const a = i * 2.1, c = [Math.cos(a) * H * 0.4 * (i ? 1 : 0), H * (i ? 0.4 : 0.6), Math.sin(a) * H * 0.4 * (i ? 1 : 0)]; puff(K, r, c, H * 0.55, H * 0.45, N(10), H * 0.36 * grow, pal, { crown: [0, H * 0.2, 0, 1, 0.3], cell: 1, w: 0.4 }); }
    g.use('leaf', pal[2] || pal[0]).with({ occ: 0.35, flags: 8 }, () => g.blob(H * 0.6, 0, H * 0.4, 0, { sy: 0.75, det: 1, soft: 1 }));
    if (o.flowers) for (let i = 0; i < N(14); i++) { const a = r() * TAU, e = r.range(0.1, 1.3); g.use('soft', o.flowers).ball(0.07, Math.cos(a) * Math.cos(e) * H * 0.85, H * 0.35 + Math.sin(e) * H * 0.65, Math.sin(a) * Math.cos(e) * H * 0.85, { rows: 3, seg: 5 }); }
  } else if (kind === 'dead') {
    const br = (a, d, L, r0, depth) => { const b = [a[0] + d[0] * L, a[1] + d[1] * L, a[2] + d[2] * L]; limb(a, b, r0, L * 0.15); if (depth) for (let i = 0; i < (depth > 1 ? 3 : 2); i++) br(b, norm([d[0] + r.range(-0.9, 0.9), d[1] + r.range(-0.2, 0.5), d[2] + r.range(-0.9, 0.9)]), L * 0.65, r0 * 0.55, depth - 1); };
    trunk([[0, -0.3, 0], [0.2, H * 0.25, 0], [0, H * 0.45, 0.1]], 0.35, 0.22); for (let i = 0; i < 4; i++) { const a = i * 1.7; br([0, H * 0.42, 0.1], norm([Math.cos(a), 1, Math.sin(a)]), H * 0.28, 0.16, S.lod > 0.5 ? 2 : 1); }
  }
  return { trunk: g, leaves: K.i.length ? K.geometry() : null };
}

// The full shared kit (world) has richer trees and grass. Without it the prototypes above are used.
export const sharedKit = S => !!(S.world?.variants && S.world.batch && S.R.kit);
// Umbrella trees are Merlin's own and always built here.
const KIT = { oak: 'oak', apple: 'apple_tree', pine: 'pine', bush: 'bush', birch: 'birch', cypress: 'cypress', dead: 'dead_tree' };
const kitScale = (S, P) => P.h / (S.world.sizes[KIT[P.kind]]?.[1] || P.h);
// Muted leaf colour for palettes that are not plain green.
const kitTint = P => { if (!P.pal || PAL.green.includes(P.pal) || PAL.deep.includes(P.pal) || P.flowers) return undefined; const c = mixc(P.pal[0], '#6a6a30', 0.25); return '#' + new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).getHexString(); };
function kitForest(S, protos, list, o) {
  const groups = new Map(), rest = [];
  protos.forEach((P, i) => {
    if (!P.kit) { rest.push(i); return; }
    const kind = KIT[P.kind], tint = kitTint(P), variant = P.flowers ? 'flowering' : undefined, key = kind + tint + variant, k = kitScale(S, P);
    let G = groups.get(key); if (!G) groups.set(key, G = { kind, tint, variant, list: [] });
    list.forEach((t, j) => { if (j % protos.length === i) G.list.push([t[0], t[1], t[2], t[3] || 0, (t[4] ?? 1) * k]); });
  });
  const lod = [0.35, 0.5, 0.65, 0.85, 1][S.q.detail ?? 3];
  for (const G of groups.values()) if (G.list.length) S.scatter(G.kind, G.list, { tint: G.tint, variant: G.variant, shadow: o.shadow, see: o.see, variants: G.list.length > 30 ? 2 : 1, near: (G.kind === 'bush' ? 20 : 45) * lod });
  return rest;
}

// Plant many trees. list: [[x,y,z,ry,s]]. kinds spread over `protos`.
export function forest(S, protos, list, o = {}) {
  const keep = sharedKit(S) ? new Set(kitForest(S, protos, list, o)) : null;
  protos.forEach((P, i) => {
    if (keep && !keep.has(i)) return;
    const mine = list.filter((_, k) => k % protos.length === i); if (!mine.length) return;
    // split into coarse cells so off-screen groups are culled
    const cells = new Map(), C = o.cell || 60;
    for (const t of mine) { const k = Math.floor(t[0] / C) + ',' + Math.floor(t[2] / C); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
    const groups = list.length > 60 && o.cell ? [...cells.values()] : [mine];
    let shared = null;
    for (const grp of groups) {
      let ob;
      if (!shared) ob = shared = S.inst(P.trunk, grp, { kit: { moss: o.moss ?? 0.3 }, shadow: o.shadow });
      else { ob = new THREE.Group(); for (const ch of shared.children) { if (!ch.isInstancedMesh) continue; const m = new THREE.InstancedMesh(ch.geometry, ch.material, grp.length); fill(m, grp); m.castShadow = ch.castShadow; m.receiveShadow = true; ob.add(m); } S.root.add(ob); }
      if (P.leaves) { const mat = leafMaterial(S, { see: o.see ?? true }); const m = new THREE.InstancedMesh(P.leaves, mat, grp.length); fill(m, grp); m.castShadow = o.shadow !== false; m.receiveShadow = true; m.customDepthMaterial = mat.userData.depth; S.root.add(m); S.trash.push(m); }
    }
    if (P.leaves) S.trash.push(P.leaves);
  });
}
function fill(m, list) { const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(); list.forEach(([x, y, z, ry = 0, k = 1], i) => m.setMatrixAt(i, M.compose(p.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), Array.isArray(k) ? s.set(...k) : s.setScalar(k)))); m.computeBoundingSphere(); }
// One hero tree as its own object.
export function heroTree(S, P, x, y, z, ry = 0) {
  if (P.kit) return S.kitProp(KIT[P.kind], x, y, z, ry, { scale: kitScale(S, P), see: false, tint: kitTint(P), variant: 0 });
  const ob = S.object(P.trunk, { kit: { moss: 0.3 } });
  if (P.leaves) { const mat = leafMaterial(S, { see: false }); const m = new THREE.Mesh(P.leaves, mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = mat.userData.depth; m.userData.own = true; ob.add(m); }
  return S.add(ob, x, y, z, ry);
}

// Ground cover merged into chunks. o: {bounds, n, height, mask(x,z)->0..1, kind:'grass'|'fern'|'flowers', col, col2, size}
export function cover(S, o) {
  if (sharedKit(S) && o.kit !== false) {
    const fern = o.kind === 'fern', size = o.size || 0.5, kind = o.grass || (fern ? 'ferns' : size < 0.36 ? 'lawn' : 'meadow');
    const lift = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
    const m = S.world.grass({ bounds: o.bounds, height: o.height || S.def.terrain || (() => 0), mask: o.mask, kind, seed: o.seed || 5, density: o.density ?? 0.8, water: -1e9,
      tall: fern ? size : kind === 'lawn' ? size * 0.6 : size * 0.75, flowers: o.flowers ?? (fern || kind === 'lawn' ? 0 : 0.06), colors: o.colors,
      ...(o.col ? { base: lift(o.col, 0.55), tip: lift(o.col, 1.25), alt: lift(o.col2 || o.col, 1.2) } : {}) });
    S.root.add(m); return m;
  }
  const n = Math.round((o.n || 2000) * Math.max(0.08, S.q.foliage ?? 1)), r = rng(o.seed || 5), [x0, z0, x1, z1] = o.bounds, H = o.height || S.def.terrain || (() => 0);
  const chunks = new Map(), C = 32, size = o.size || 0.5, kind = o.kind || 'grass';
  const c1 = o.col || '#5e8a2e', c2 = o.col2 || '#9aa83e';
  for (let i = 0, made = 0; i < n * 3 && made < n; i++) {
    const x = r.range(x0, x1), z = r.range(z0, z1), m = o.mask ? o.mask(x, z) : 1; if (r() > m) continue; made++;
    const y = H(x, z) - 0.05, key = Math.floor(x / C) + ',' + Math.floor(z / C); let K = chunks.get(key); if (!K) chunks.set(key, K = new Cards());
    const s = size * r.range(0.6, 1.4), t = Math.min(1, Math.max(0, fbm2(x * 0.08, z * 0.08, 2, 3) + 0.5 + r.range(-0.2, 0.2))), col = mixc(c1, c2, t), hex = new THREE.Color().setRGB(col[0], col[1], col[2], THREE.SRGBColorSpace);
    const lo = [hex.r * 0.9, hex.g * 0.9, hex.b * 0.9], hi = [hex.r * 1.5, hex.g * 1.5, hex.b * 1.4], a0 = r() * TAU;
    if (kind === 'fern') for (let k = 0; k < 6; k++) { const a = a0 + k / 6 * TAU, d = [Math.cos(a), 0, Math.sin(a)], up = r.range(0.3, 0.8); K.card([x + d[0] * s * 0.5, y + s * up * 0.5, z + d[2] * s * 0.5], [-d[2] * s * 0.4, 0, d[0] * s * 0.4], [d[0] * s * 0.5, s * up * 0.5, d[2] * s * 0.5], norm([d[0] * 0.4, 1, d[2] * 0.4]), lo, 3, 0, 0.8, hi); }
    else for (let k = 0; k < 2; k++) { const a = a0 + k * 1.57; K.card([x, y + s * 0.5, z], [Math.cos(a) * s * 0.7, 0, Math.sin(a) * s * 0.7], [r.range(-0.1, 0.1) * s, s * 0.5, r.range(-0.1, 0.1) * s], [0, 1, 0], lo, 2, 0, 1, hi); }
  }
  const mat = leafMaterial(S, { wind: 0.8 });
  for (const K of chunks.values()) { const m = new THREE.Mesh(K.geometry(), mat); m.receiveShadow = true; m.userData.own = true; S.root.add(m); S.owned.push(m); }
}
// Scattered flower heads and pebbles are cheaper as kit instances.
export function flowers(S, list, cols = ['#f0e0f0', '#f0c040', '#c060c0', '#e85a4a']) {
  if (sharedKit(S)) { S.scatter('flowers', list.filter((_, k) => k % 3 === 0).map(t => [t[0], t[1], t[2], t[3], (t[4] ?? 1) * 0.8]), { tints: cols, shadow: false }); return; }
  cols.forEach((c, i) => { const g = S.newGeo({ lod: 0.3 }); g.use('leaf', '#4a7a2a').with({ wind: (x, y) => y * 2 }, () => g.cyl(0.012, 0.3, 0, 0, 0, { seg: 3, min: 3, open: true })); g.with({ mat: 'soft', col: c, wind: 0.6 }, () => { for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; g.face([[0, 0.3, 0], [Math.cos(a - 0.5) * 0.09, 0.33, Math.sin(a - 0.5) * 0.09], [Math.cos(a + 0.5) * 0.09, 0.33, Math.sin(a + 0.5) * 0.09]].reverse()); } }); g.with({ mat: 'soft', col: '#f0b020', wind: 0.6 }, () => g.ball(0.025, 0, 0.32, 0, { rows: 3, seg: 4 })); S.inst(g, list.filter((_, k) => k % cols.length === i), { shadow: false }); });
}
// Very cheap distant trees for backdrops.
export function farTrees(S, list, cols = ['#4e6a2a', '#5e7a30', '#3e5a28'], o = {}) {
  cols.forEach((c, i) => { const g = S.newGeo({ lod: 0.2 }); g.use('bark').cyl(0.3, 5, 0, 0, 0, { seg: 4, open: true }); g.use('leaf', c).with({ flags: 8, uvK: 3 }, () => g.blob(o.r || 3.5, 0, o.y || 7, 0, { sy: o.sy || 0.6, det: 1, soft: 1, seed: i })); S.inst(g, list.filter((_, k) => k % cols.length === i), { shadow: false }); });
}
// Trimmed hedge along local X.
export function hedge(g, len, h = 1.4, d = 1, col) { g.use('leaf', col).box(len, h, d, 0, 0, 0, { bev: 0.25, sub: 1, lo: 0.6, skip: 'b' }); }
