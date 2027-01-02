// Procedural stand-ins used when a plant or rock is not installed.
import * as THREE from '../three.js';
import { rng, makeNoise, hash } from './util.js';

const ROCKS = /rock|boulder|slab|outcrop|cliff|hoodoo|scree|stack|stone|pebble|erratic|basalt|serac|ice/;
const CONIFER = /spruce|fir|pine|larch|cypress|redwood|cedar/;
const SMALL = /bush|shrub|fern|bracken|flower|grass|tuft|sage|gorse|reed|heather|hazel|poppy|lupin|cattail|marram|scrub|herb/;

class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.m = []; this.w = []; this.i = [[], []]; }
  v(p, n, uv = [0, 0], ao = 1, w = [0, 0, 0, 0], c = [1, 1, 1]) {
    this.p.push(...p); this.n.push(...n); this.uv.push(...uv); this.c.push(c[0] * 255, c[1] * 255, c[2] * 255, 255); this.m.push(0, 0, 0, ao * 255); this.w.push(...w.map(x => Math.min(1, x) * 255));
    return this.p.length / 3 - 1;
  }
  done(groups) {
    const idx = [...this.i[0], ...this.i[1]], G = []; let s = 0;
    groups.forEach((g, k) => { if (this.i[k].length) { G.push({ start: s, count: this.i[k].length, material: g[0], params: g[1] }); s += this.i[k].length; } });
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < this.p.length; i++) { b[i % 3] = Math.min(b[i % 3], this.p[i]); b[3 + i % 3] = Math.max(b[3 + i % 3], this.p[i]); }
    return { n: this.p.length / 3, attrs: { pos: new Float32Array(this.p), nrm: new Float32Array(this.n), uv: new Float32Array(this.uv), col: new Uint8Array(this.c), mask: new Uint8Array(this.m), wind: new Uint8Array(this.w) }, index: new Uint32Array(idx), groups: G, lods: [[0, idx.length]], lodGroups: [G.map(g => [g.start, g.count])], bounds: b };
  }
}
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function tube(g, a, b, r0, r1, H, sides = 6) {
  const d = norm(b.map((x, i) => x - a[i])), s = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t = cross(d, s), base = g.p.length / 3;
  for (let k = 0; k < 2; k++) for (let i = 0; i <= sides; i++) {
    const an = i / sides * 6.2832, n = s.map((x, j) => x * Math.cos(an) + t[j] * Math.sin(an)), c = k ? b : a, r = k ? r1 : r0, p = c.map((x, j) => x + n[j] * r);
    g.v(p, n, [i / sides, k], 0.8, [(p[1] / H) ** 2, 0, 0, 0]);
  }
  for (let i = 0; i < sides; i++) { const q = base + i, u = q + sides + 1; g.i[0].push(q, q + 1, u, q + 1, u + 1, u); }
}
function quad(g, c, n, size, center, H, r) {
  const s = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t = cross(n, s), ph = r(), k = 0.8 + r() * 0.2; let b0;
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], i) => {
    const p = c.map((v, j) => v + (s[j] * x + t[j] * y) * size / 2), o = norm(p.map((v, j) => v - center[j] + (j === 1 ? 0.3 : 0)));
    const id = g.v(p, o, [x * 0.5 + 0.5, 0.5 - y * 0.5], 0.55 + 0.45 * Math.max(0, o[1] * 0.5 + 0.5), [Math.max(0, p[1] / H) ** 2, 0.6, ph, 1], [k, k, k]); if (!i) b0 = id;
  });
  g.i[1].push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
}

export function standIn(id) {
  const r = rng(hash(id)), variants = [];
  const rock = ROCKS.test(id), small = SMALL.test(id), con = CONIFER.test(id);
  for (let v = 0; v < 2; v++) {
    const g = new Geo();
    if (rock) {
      const big = /outcrop|cliff|stack|hoodoo/.test(id), S = big ? 6 : 1.2, ico = new THREE.IcosahedronGeometry(1, 3), N = makeNoise(v + 3), P = ico.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.35 * N.fbm(x * 1.3 + y, z * 1.3 - y * 0.7, 3); P.setXYZ(i, x * k * S, (y * k * 0.7 + 0.35) * S, z * k * 0.85 * S); }
      ico.computeVertexNormals(); const Nn = ico.attributes.normal;
      for (let i = 0; i < P.count; i++) g.i[0].push(g.v([P.getX(i), P.getY(i), P.getZ(i)], [Nn.getX(i), Nn.getY(i), Nn.getZ(i)], [0, 0], 0.6 + 0.4 * Math.min(1, Math.max(0, P.getY(i) / S))));
      const D = g.done([['rock', { kind: 'rock', triplanar: true }]]); variants.push({ D, heightM: S, radiusM: S }); continue;
    }
    const H = small ? 1.2 : con ? 16 : 13, W = small ? 0.9 : con ? 3.2 : 5.5, cy = small ? 0.5 : con ? H * 0.5 : H * 0.65;
    if (!small) tube(g, [0, -0.3, 0], [0, H * (con ? 0.95 : 0.7), 0], H * 0.022, 0.05, H);
    const n = small ? 24 : 160;
    for (let i = 0; i < n; i++) {
      let c, d = norm([r() - 0.5, r() - 0.3, r() - 0.5]);
      if (con) { const u = r(), a = r() * 6.283, rad = W * (1 - u) * (0.5 + 0.5 * r()); c = [Math.cos(a) * rad, H * (0.15 + 0.83 * u), Math.sin(a) * rad]; }
      else { const k = 0.6 + 0.4 * r(); c = [d[0] * W * k, cy + d[1] * (small ? 0.6 : H * 0.33) * k, d[2] * W * k]; if (!small && i % 20 === 0) tube(g, [0, H * 0.35, 0], c, H * 0.012, 0.03, H, 4); }
      quad(g, c, norm([d[0] + r() - 0.5, d[1] + 0.5, d[2] + r() - 0.5]), small ? 0.8 : 2.6 * (con ? 0.8 : 1.1), [0, con ? c[1] - 1 : cy, 0], H, r);
    }
    const D = g.done([['foliage', { kind: 'bark' }], ['foliage', { kind: 'leaf', leaf: con ? 'needle' : 'leaf' }]]);
    variants.push({ D, heightM: H, radiusM: W, trunkM: small ? 0 : H * 0.022 });
  }
  return { meta: { id, kind: rock ? 'rock' : 'plant', cls: rock ? 'rock' : small ? 'small' : 'tree', avg: rock ? [0.2, 0.19, 0.17] : [0.06, 0.1, 0.03] }, variants };
}

const leafCache = {};
export function standInLeaf(kind = 'leaf') {
  if (leafCache[kind]) return leafCache[kind];
  const n = 128, d = new Uint8Array(n * n * 4), r = rng(5);
  for (let i = 0; i < n * n; i++) d.set([60, 85, 35, 0], i * 4);
  for (let k = 0; k < 70; k++) {
    const a = r() * 6.283, rad = Math.sqrt(r()) * 46, cx = 64 + Math.cos(a) * rad, cy = 64 + Math.sin(a) * rad, L = kind === 'needle' ? 14 : 9, W = kind === 'needle' ? 2.5 : 5, an = r() * 3.14, s = 0.7 + r() * 0.6;
    for (let y = -15; y <= 15; y++) for (let x = -15; x <= 15; x++) {
      const u = (x * Math.cos(an) + y * Math.sin(an)) / L, v = (-x * Math.sin(an) + y * Math.cos(an)) / W, px = (cx + x) | 0, py = (cy + y) | 0;
      if (u * u + v * v < 1 && px >= 0 && py >= 0 && px < n && py < n) d.set([62 * s, 88 * s, 36 * s, 255], (py * n + px) * 4);
    }
  }
  const t = new THREE.DataTexture(d, n, n); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return (leafCache[kind] = t);
}
