// The carrying frame seen from behind, loaded exactly as it was packed.
import * as THREE from 'three';
import { Builder, L } from './build.js';
import { lumpGeometry, orientMatrix } from './lumps.js';
import { FRAMES } from '../pack.js';
import { orient } from '../coal.js';

export const PACK_CELL = 0.105;
const geos = [];

// A flat leather strap lying against the body. Points are in body space.
function strap(b, pts, y0, width) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  const N = 22, P = curve.getSpacedPoints(N), T = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3();
  const rings = P.map((p, i) => {
    curve.getTangentAt(i / N, T);
    out.set(p.x * 1.2, (p.y - 1.3) * 0.9, p.z * 1.6).normalize();
    side.crossVectors(T, out).normalize(); out.crossVectors(side, T).normalize();
    const w = width * (i > N * 0.62 ? 0.7 : 1) / 2;
    return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => { const q = p.clone().addScaledVector(side, u * w).addScaledVector(out, v * 0.005); return [q.x, q.y - 1.45 + y0, q.z - 0.13]; });
  });
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) {
    const A = rings[i][k], B = rings[i][(k + 1) % 4], C = rings[i + 1][(k + 1) % 4], D = rings[i + 1][k];
    b.quad(A, B, C, D, [0, i * 0.1, 0.1, i * 0.1 + 0.1]); b.quad(D, C, B, A, [0, i * 0.1, 0.1, i * 0.1 + 0.1]);
  }
}

// Local space: x right, y up, z backward (away from the spine). Origin at bottom centre of the grid.
export function frameGeometry(tier) {
  if (geos[tier]) return geos[tier];
  const rows = FRAMES[tier].rows, h = rows.length, w = rows[0].length, c = PACK_CELL;
  const W = w * c, H = h * c, b = new Builder();
  const wood = [[0.36, 0.29, 0.2], [0.4, 0.34, 0.27], [0.32, 0.27, 0.23], [0.3, 0.22, 0.17]][tier];
  const tone = (k) => wood.map((v) => v * k);
  const span = (j) => { const r = rows[h - 1 - j], i0 = r.indexOf('#'), i1 = r.lastIndexOf('#') + 1; return [i0 * c - W / 2, i1 * c - W / 2, i0, i1]; };
  const edge = () => b.mat(tier >= 2 ? L.iron : L.wood, tier >= 2 ? [0.42, 0.42, 0.44] : tone(0.9), 0.75, tier >= 2 ? 0.5 : 0);
  for (let j = 0; j < h; j++) {
    const [x0, x1, i0, i1] = span(j);
    // a solid, soot-dark backing
    b.mat(L.wood, tone(0.32), 0.95); b.box(x1 - x0, c, 0.012, (x0 + x1) / 2, (j + 0.5) * c, -0.004);
    if (tier <= 1) {
      // woven withies
      const n = 4;
      for (let q = 0; q < n; q++) {
        const y = (j + (q + 0.5) / n) * c, len = x1 - x0, segs = Math.round(len / 0.035);
        b.mat(L.wood, tone(0.62 + ((j * n + q) % 3) * 0.1), 0.95);
        b.grid(segs, 2, (u, v) => { const x = x0 + u * len, wv = Math.sin(x / 0.07 * Math.PI + (j * n + q) * Math.PI); return [x, y + (v - 0.5) * (c / n) * 0.95, 0.006 + wv * 0.005 + (1 - Math.abs(v - 0.5) * 2) * 0.008]; }, { uv: [len * 2, 0.1] });
      }
    } else {
      for (let q = 0; q < 2; q++) { b.mat(L.wood, tone(0.6 + (((j * 2 + q) * 7) % 3) * 0.1), 0.9); b.box(x1 - x0, c / 2 - 0.006, 0.014, (x0 + x1) / 2, (j + 0.25 + q * 0.5) * c, 0.006, 0, 0, 0, { grain: 0 }); }
    }
    edge();
    for (const x of [x0 - 0.012, x1 + 0.012]) b.beam(0.028, c + 0.006, 0.07, x, (j + 0.5) * c, 0.03, 0, 0, 0, { segs: 1, jit: 0, round: tier === 0 ? 6 : 0 });
    const below = j ? rows[h - j] : '', above = j < h - 1 ? rows[h - 2 - j] : '';
    for (let i = i0; i < i1; i++) {
      if (below[i] !== '#') b.box(c + 0.03, 0.026, 0.14, (i + 0.5) * c - W / 2, j * c - 0.012, 0.06);
      if (above[i] !== '#') b.box(c + 0.03, 0.024, 0.07, (i + 0.5) * c - W / 2, (j + 1) * c + 0.012, 0.03);
    }
  }
  // uprights against the back, with a padded rest
  b.mat(tier === 3 ? L.iron : L.wood, tier === 3 ? [0.5, 0.47, 0.44] : tone(0.8), 0.75, tier === 3 ? 0.5 : 0);
  const ux = Math.min(0.13, W * 0.26);
  for (const s of [-1, 1]) b.beam(0.034, H + 0.1, 0.03, s * ux, H / 2, -0.022, 0, 0, 0, { round: tier === 0 ? 6 : 0, segs: 1, jit: 0 });
  if (tier >= 1) b.beam(0.03, ux * 2 + 0.06, 0.03, 0, H + 0.04, -0.022, 0, 0, Math.PI / 2, { segs: 1, jit: 0 });
  b.mat(L.cloth, [0.2, 0.17, 0.13], 1); b.box(0.2, 0.26, 0.03, 0, STRAP_Y[tier] - 0.2, -0.03);
  if (tier >= 2) {
    b.mat(L.iron, [0.9, 0.72, 0.42], 0.45, 0.8);
    for (const s of [-1, 1]) for (const y of [0.16, H - 0.05]) b.box(0.04, 0.04, 0.012, s * (W / 2 - 0.03), y, 0.018);
  }
  // becket for the pick
  b.mat(L.cloth, [0.16, 0.1, 0.06], 0.7); b.box(0.08, 0.05, 0.07, W / 2 + 0.04, STRAP_Y[tier] + 0.03, 0.06);
  // shoulder straps hug the chest and come back under the arms
  b.mat(L.cloth, tier >= 2 ? [0.13, 0.1, 0.08] : [0.2, 0.13, 0.08], 0.75);
  for (const s of [-1, 1]) strap(b, [[s * 0.1, 1.40, 0.135], [s * 0.105, 1.475, 0.07], [s * 0.11, 1.49, 0.0], [s * 0.115, 1.45, -0.085], [s * 0.115, 1.37, -0.128], [s * 0.115, 1.28, -0.138], [s * 0.14, 1.22, -0.115], [s * 0.178, 1.2, -0.03], [s * 0.17, 1.2, 0.06], [s * 0.12, 1.21, 0.13]], STRAP_Y[tier], tier >= 2 ? 0.055 : 0.042);
  return (geos[tier] = b.geometry());
}
// height of the shoulder line above the frame origin, per tier
const STRAP_Y = [0.40, 0.44, 0.44, 0.48];

export class PackModel {
  constructor(mat, lumpMat = mat, detail = 4) {
    this.group = new THREE.Group();
    this.inner = new THREE.Group(); this.group.add(this.inner);
    this.frame = new THREE.Mesh(frameGeometry(0), mat); this.inner.add(this.frame);
    this.lumpMat = lumpMat; this.detail = detail;
    this.lumps = []; this.key = ''; this.tier = -1;
  }
  get width() { return FRAMES[this.tier].rows[0].length * PACK_CELL; }
  set(pack) {
    const key = pack.tier + '|' + pack.items.map((i) => `${i.code},${i.o},${i.x},${i.y}`).join(';');
    if (key === this.key) return;
    this.key = key;
    if (pack.tier !== this.tier) {
      this.tier = pack.tier; this.frame.geometry = frameGeometry(pack.tier);
      this.inner.position.y = 0.17 - STRAP_Y[pack.tier];
    }
    for (const m of this.lumps) m.removeFromParent();
    this.lumps = pack.items.map((it) => {
      const m = new THREE.Mesh(lumpGeometry(it.code, this.detail), this.lumpMat);
      const o = orient(it.shape, it.o), c = PACK_CELL;
      // Seen from behind the miner (+z), screen-right is +x, matching the packing view.
      orientMatrix(it.o, m.matrix);
      m.matrix.scale(new THREE.Vector3(c * 1.04, c * 1.04, c * 1.25));
      m.matrix.setPosition((it.x + o.w / 2) * c - (pack.w * c) / 2, (pack.h - it.y - o.h / 2) * c, 0.068);
      m.matrixAutoUpdate = false;
      this.inner.add(m);
      return m;
    });
  }
}
