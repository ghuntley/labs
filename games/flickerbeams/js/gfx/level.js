// Turns the collision grid into static low-poly scenery and bakes its lamp light.
import { Mesh, rgb } from './mesh.js';
import { world, W, H, VOID, FLOOR, SOLID, LOW, GHOST, RAIL, MAT } from '../world.js';
import { rng, hash } from '../util.js';
import { traceCoast } from './coast.js';

export const SEA_Y = -1.8;
const CH = 32;

// Per-region look.
export const LOOKS = [
  { // cradle
    floor: { plate: '#8d949c', tile: '#a3a7a6', grate: '#8a8f96', dark: '#6d7480', carpet: '#8e2a2a', hazard: '#ffffff' },
    cliff: '#5d636b', wall: '#9aa0a4', trim: '#b3261e',
    sunDir: [-0.45, 0.8, 0.4], sunCol: [0.40, 0.45, 0.55], ambTop: [0.26, 0.29, 0.37], ambBot: [0.12, 0.12, 0.15],
    fogCol: [0.035, 0.045, 0.065], skyTop: [0.01, 0.015, 0.03],
    sea: { deep: [0.015, 0.03, 0.05], shallow: [0.05, 0.11, 0.15], crest: [0.25, 0.42, 0.55], ga: [1, 0.15, 0.2], gb: [0.2, 0.9, 1], storm: 0.25 },
    lift: [0.01, 0.012, 0.02], gain: [1, 1, 1.04],
  },
  { // court
    floor: { plate: '#9a948a', tile: '#9a9286', grate: '#8f8a84', dark: '#77706a', carpet: '#9c2424', marble: '#b3a590', moss: '#6f7f55', plank: '#8a6e55' },
    cliff: '#6a625a', wall: '#b0a696', trim: '#c8a050',
    sunDir: [-0.5, 0.75, 0.42], sunCol: [0.50, 0.40, 0.38], ambTop: [0.25, 0.24, 0.32], ambBot: [0.12, 0.09, 0.11],
    fogCol: [0.07, 0.05, 0.07], skyTop: [0.03, 0.025, 0.05],
    sea: { deep: [0.025, 0.03, 0.06], shallow: [0.09, 0.09, 0.14], crest: [0.55, 0.42, 0.45], ga: [1, 0.2, 0.15], gb: [1, 0.7, 0.3], storm: 0.15 },
    lift: [0.015, 0.01, 0.01], gain: [1.04, 1, 0.97],
  },
  { // saltworks
    floor: { plate: '#7f8c98', tile: '#93a0a8', grate: '#8494a0', dark: '#5f6c78', concrete: '#8e979c', plank: '#7d7468', hazard: '#e0e0e0' },
    cliff: '#56616b', wall: '#8794a0', trim: '#d06a20',
    sunDir: [-0.55, 0.72, 0.42], sunCol: [0.40, 0.50, 0.64], ambTop: [0.24, 0.30, 0.40], ambBot: [0.1, 0.12, 0.16],
    fogCol: [0.06, 0.085, 0.115], skyTop: [0.02, 0.035, 0.06],
    sea: { deep: [0.02, 0.05, 0.075], shallow: [0.07, 0.16, 0.2], crest: [0.4, 0.6, 0.72], ga: [1, 0.25, 0.15], gb: [0.3, 0.85, 1], storm: 0.45 },
    lift: [0.01, 0.015, 0.025], gain: [0.98, 1.02, 1.06],
  },
  { // gardens
    floor: { plate: '#8c8f80', tile: '#a8a48c', grate: '#8a8c7c', dark: '#6a6a58', moss: '#5f7a48', plank: '#8a7050', marble: '#b8b49a' },
    cliff: '#5a5a48', wall: '#a09c84', trim: '#c89030',
    sunDir: [-0.5, 0.74, 0.45], sunCol: [0.52, 0.50, 0.36], ambTop: [0.24, 0.30, 0.28], ambBot: [0.12, 0.12, 0.08],
    fogCol: [0.05, 0.065, 0.05], skyTop: [0.02, 0.035, 0.03],
    sea: { deep: [0.015, 0.04, 0.045], shallow: [0.05, 0.11, 0.1], crest: [0.4, 0.62, 0.52], ga: [1, 0.3, 0.5], gb: [0.7, 1, 0.3], storm: 0.3 },
    lift: [0.012, 0.015, 0.008], gain: [1.03, 1.02, 0.95],
  },
  { // throne
    floor: { dark: '#5a5058', marble: '#b9aab0', carpet: '#a01018', plate: '#665c64' },
    cliff: '#3a3036', wall: '#6a5c64', trim: '#e01818',
    sunDir: [-0.4, 0.8, 0.45], sunCol: [0.52, 0.42, 0.46], ambTop: [0.30, 0.24, 0.30], ambBot: [0.14, 0.05, 0.06],
    fogCol: [0.09, 0.012, 0.02], skyTop: [0.02, 0.0, 0.005],
    sea: { deep: [0.05, 0.005, 0.012], shallow: [0.2, 0.02, 0.03], crest: [0.85, 0.16, 0.16], ga: [1, 0.9, 0.9], gb: [1, 0.1, 0.15], storm: 0.7 },
    lift: [0.02, 0.0, 0.005], gain: [1.05, 0.97, 0.97],
  },
];
const MATN = Object.keys(MAT);
const isLand = c => c === FLOOR || c === SOLID || c === LOW;
const C = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? VOID : world.cell[j * W + i]);
const isBridge = (i, j) => { const g = world.gateAt[j * W + i]; return g >= 0 && world.gates[g].kind === 'bridge'; };
const land = (i, j) => isLand(C(i, j)) && !isBridge(i, j);
const mulc = (c, k) => { c = rgb(c); return [c[0] * k, c[1] * k, c[2] * k]; };

export function floorColor(reg, m) { const L = LOOKS[reg], n = MATN[m]; return L.floor[n] || L.floor.plate || '#888888'; }

export function buildLevel(R) {
  const chunks = new Map();
  const at = (x, z) => {
    const k = Math.floor(x / CH) + ',' + Math.floor(z / CH);
    let c = chunks.get(k);
    if (!c) { c = { m: new Mesh(), x0: Math.floor(x / CH) * CH, z0: Math.floor(z / CH) * CH }; c.m.jit = 0; chunks.set(k, c); }
    return c.m;
  };
  const r = rng(99);

  const uvs = n => (n === 'concrete' || n === 'moss' ? 0.25 : 0.5);
  const isThin = n => n === 'grate' || n === 'plank';
  // material drawn beneath any circular inlay
  const baseMat = k => (world.under[k] ? world.inlays[world.under[k] - 1].base : world.mat[k]);
  const floorCol = (g, m, i, j) => { const n = MATN[m]; return mulc(floorColor(g, m), n === 'moss' || n === 'concrete' ? 0.95 + hash(i >> 2, j >> 2, 5) * 0.08 : 1); };
  const carpet = (M, i, e, j, y) => {
    const m = MAT.carpet;
    if (e - i > 4) {
      for (let q = i; q < e; q++) {
        let j0 = j, j1 = j; while (world.mat[(j0 - 1) * W + q] === m) j0--; while (world.mat[(j1 + 1) * W + q] === m) j1++;
        const a = (j - j0) / (j1 - j0 + 1), b = (j + 1 - j0) / (j1 - j0 + 1);
        M.tri([q, y, j + 1], [q + 1, y, j + 1], [q + 1, y, j], [b, q / 2], [b, q / 2 + 0.5], [a, q / 2 + 0.5]); M.tri([q, y, j + 1], [q + 1, y, j], [q, y, j], [b, q / 2], [a, q / 2 + 0.5], [a, q / 2]);
      }
    } else M.quad([i, y, j + 1], [e, y, j + 1], [e, y, j], [i, y, j], 0, j / 2, 1, j / 2 - 0.5);
  };
  const runs = (pick, fn) => {
    for (let j = 0; j < H; j++) {
      let i = 0;
      while (i < W) {
        const m = pick(i, j);
        if (m < 0) { i++; continue; }
        const g = world.reg[j * W + i];
        let e = i + 1;
        while (e < W && e % CH !== 0 && pick(e, j) === m && world.reg[j * W + e] === g) e++;
        fn(i, e, j, m, g); i = e;
      }
    }
  };

  // ---- floors, merged into runs
  runs((i, j) => (land(i, j) && !isWallCell(i, j) ? baseMat(j * W + i) : -1), (i, e, j, m, g) => {
    const M = at(i, j), n = MATN[m], sc = uvs(n);
    M.set(floorCol(g, m, i, j), n);
    if (n === 'carpet') carpet(M, i, e, j, 0);
    else M.quad([i, 0, j + 1], [e, 0, j + 1], [e, 0, j], [i, 0, j], i * sc, j * sc, e * sc, (j + 1) * sc);
  });

  // ---- circular inlays, drawn as true circles
  world.inlays.forEach((d, n) => {
    const next = world.inlays[n + 1], inner = next && next.cx === d.cx && next.cz === d.cz ? next.r : 0;
    const depth = world.inlays.slice(0, n).filter(q => q.cx === d.cx && q.cz === d.cz).length;
    inlay(at(d.cx, d.cz), d, inner, 0.012 + depth * 0.008);
  });
  runs((i, j) => { const k = j * W + i; return world.under[k] && world.mat[k] === MAT.carpet ? MAT.carpet : -1; }, (i, e, j, m, g) => {
    const M = at(i, j); M.set(floorColor(g, m), 'carpet'); carpet(M, i, e, j, 0.04);
  });

  // ---- coastline: straightened outline, cliffs, lips, pilings
  const kind = (i, j) => MATN[baseMat(j * W + i)];
  const coast = traceCoast(W, H, land, (i, j, oi, oj) => !isWallCell(i, j) && !isThin(kind(i, j)) && C(oi, oj) !== GHOST && !isBridge(oi, oj));
  for (const f of coast.fills) {
    const k = f.j * W + f.i, m = baseMat(k), g = world.reg[k], n = MATN[m], sc = uvs(n), M = at(f.i, f.j);
    M.set(floorCol(g, m, f.i, f.j), n === 'carpet' ? 'cloth' : n);
    const P = q => [q[0], 0, q[1]], uv = q => [q[0] * sc, q[1] * sc];
    M.tri(P(f.a), P(f.b), P(f.k), uv(f.a), uv(f.b), uv(f.k));
  }
  for (const loop of coast.loops) {
    // merge straight neighbours that share a style
    const style = q => { const k = q.j * W + q.i; return world.reg[k] * 2 + (isThin(kind(q.i, q.j)) ? 1 : 0); };
    const N = loop.length, pts = [];
    const dirOf = n => { const a = loop[n % N], b = loop[(n + 1) % N]; return [b.x - a.x, b.z - a.z]; };
    const corner = n => { const a = loop[n], b = loop[(n + N - 1) % N], [ax, az] = dirOf((n + N - 1) % N), [bx, bz] = dirOf(n); return a.slant || b.slant || ax !== bx || az !== bz || style(a) !== style(b) || (a.x + a.z) % 8 === 0; };
    for (let n = 0; n < N; n++) if (corner(n)) pts.push(loop[n]);
    const M2 = pts.length;
    // outward normal of each edge, and a mitred inward offset per point
    const nrm = pts.map((a, n) => { const b = pts[(n + 1) % M2], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
    const inset = pts.map((a, n) => {
      const p = nrm[(n + M2 - 1) % M2], q = nrm[n];
      let x = p[0] + q[0], z = p[1] + q[1]; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
      const s = 1 / Math.max(0.5, x * q[0] + z * q[1]);
      return [-x * s, -z * s];
    });
    let along = 0;
    for (let n = 0; n < M2; n++) {
      const a = pts[n], b = pts[(n + 1) % M2], [ox, oz] = nrm[n];
      const k = a.j * W + a.i, g = world.reg[k], L = LOOKS[g], mt = kind(a.i, a.j), thin = isThin(mt);
      const len = Math.hypot(b.x - a.x, b.z - a.z); if (len < 1e-4) continue;
      const M = at(a.i, a.j), ia = inset[n], ib = inset[(n + 1) % M2];
      const u0 = along * 0.25, u1 = (along + len) * 0.25;
      const face = (y0, y1, o = 0) => M.quad([a.x + ox * o, y0, a.z + oz * o], [b.x + ox * o, y0, b.z + oz * o], [b.x + ox * o, y1, b.z + oz * o], [a.x + ox * o, y1, a.z + oz * o], u0, 0, u1, (y1 - y0) * 0.25);
      const band = (w0, w1, y) => M.quad([a.x + ia[0] * w0, y, a.z + ia[1] * w0], [b.x + ib[0] * w0, y, b.z + ib[1] * w0], [b.x + ib[0] * w1, y, b.z + ib[1] * w1], [a.x + ia[0] * w1, y, a.z + ia[1] * w1], u0, 0, u1, 0.1);
      const depth = thin ? -0.45 : SEA_Y - 1.5;
      M.set(thin ? mulc(L.cliff, 1.1) : L.cliff, thin ? 'rust' : g === 4 || g === 1 ? 'wall' : 'cliff');
      face(depth, 0);
      const lip = thin ? 0.14 : 0.32, y = 0.07;
      M.set(mulc(thin ? '#6a6a6a' : L.wall, thin ? 0.85 : 0.72), 'noise');
      band(0, lip, y); face(-0.3, y, 0.01);
      M.quad([b.x + ib[0] * lip, 0, b.z + ib[1] * lip], [a.x + ia[0] * lip, 0, a.z + ia[1] * lip], [a.x + ia[0] * lip, y, a.z + ia[1] * lip], [b.x + ib[0] * lip, y, b.z + ib[1] * lip]);
      if (!thin && g !== 3) { M.set(mulc(L.trim, 0.8), 'noise', g === 4 ? 0.35 : 0); band(lip + 0.12, lip + 0.24, 0.05); }
      // fittings spaced along the outline
      const step = thin ? 4 : 5;
      for (let s = Math.ceil(along / step) * step; s < along + len; s += step) {
        const t = (s - along) / len, px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t, rot = Math.atan2(ox, oz), h = hash(px * 3, pz * 3, 1);
        if (thin) {
          M.set('#4a4644', 'rust'); M.box(px - ox * 0.2, SEA_Y - 1, pz - oz * 0.2, 0.3, 2.4, 0.3);
          if (mt === 'grate' && g !== 4 && (s / step) % 2 === 0) { M.set(g === 3 ? '#ffb040' : g === 2 ? '#ff5030' : '#60e0ff', 'white', 1); M.box(px - ox * 0.08, 0.07, pz - oz * 0.08, 0.16, 0.08, 0.16); }
        } else {
          M.push(px, 0, pz, rot);
          M.set(mulc(L.cliff, 1.25), 'concrete'); M.box(0, SEA_Y - 1, 0.15, 0.7, 2.5, 0.5);
          if (g === 4) { M.set('#ff2020', 'white', 1); M.box(0, -0.75, 0.41, 0.14, 0.5, 0.04); }
          else if ((g === 0 || g === 2) && h < 0.4) { M.set(g === 2 ? '#ffa040' : '#ff3020', 'white', 1); M.box(0, -0.62, 0.41, 0.3, 0.1, 0.04); }
          M.pop();
        }
      }
      if (g === 3 && !thin && oz > -0.3) for (let s = 0; s + 1 <= len + 0.01; s += 1) {
        if (hash(a.x * 7 + s, a.z * 5, 2) > 0.3) continue;
        const t0 = s / len, t1 = Math.min(1, (s + 1) / len), o2 = 0.04;
        const x0 = a.x + (b.x - a.x) * t0 + ox * o2, z0 = a.z + (b.z - a.z) * t0 + oz * o2, x1 = a.x + (b.x - a.x) * t1 + ox * o2, z1 = a.z + (b.z - a.z) * t1 + oz * o2;
        M.set('#5d7a40', 'weed'); M.quad([x0, -1.7, z0], [x1, -1.7, z1], [x1, -0.1, z1], [x0, -0.1, z0], 0, 0, 0.5, 1);
      }
      along += len;
    }
  }

  // ---- walls
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!isWallCell(i, j)) continue;
    const g = world.reg[j * W + i], L = LOOKS[g], M = at(i, j), hgt = 3.6;
    const front = C(i, j + 1) === FLOOR;
    const side = !front;
    const hh = side ? 1.2 : hgt;
    const tex = hash(i >> 1, j, 3) < 0.3 ? 'wall2' : 'wall';
    M.set(L.wall, tex);
    if (!isWallCell(i, j + 1)) M.quad([i, 0, j + 1], [i + 1, 0, j + 1], [i + 1, hh, j + 1], [i, hh, j + 1], (i % 3) / 3, 0, (i % 3) / 3 + 1 / 3, 1);
    if (!isWallCell(i + 1, j)) M.quad([i + 1, 0, j + 1], [i + 1, 0, j], [i + 1, hh, j], [i + 1, hh, j + 1], 0, 0, 0.33, 1);
    if (!isWallCell(i - 1, j)) M.quad([i, 0, j], [i, 0, j + 1], [i, hh, j + 1], [i, hh, j], 0, 0, 0.33, 1);
    if (!isWallCell(i, j - 1)) M.quad([i + 1, 0, j], [i, 0, j], [i, hh, j], [i + 1, hh, j], 0, 0, 0.33, 1);
    M.set('#23252a', 'noise');
    M.quad([i, hh, j + 1], [i + 1, hh, j + 1], [i + 1, hh, j], [i, hh, j]);
    if (front) {
      M.set(L.trim, 'noise'); M.box(i + 0.5, 2.7, j + 1.03, 1, 0.18, 0.08);
      M.set('#3a3d42', 'rust'); M.box(i + 0.5, 0, j + 1.05, 1, 0.3, 0.12);
      if (i % 6 === 0) { M.set('#55585e', 'hull'); M.box(i + 0.5, 0, j + 1.1, 0.5, hh + 0.2, 0.3); }
      if (i % 6 === 3 && hash(i, j) < 0.7) { M.set(g === 3 ? '#ffd890' : '#d8ecff', 'white', 1); M.box(i + 0.5, 3.05, j + 1.06, 0.9, 0.12, 0.1); }
      if (hash(i >> 3, j, 9) < 0.5) { M.set('#6b4a3a', 'rust'); M.box(i + 0.5, 3.3, j + 1.15, 1, 0.16, 0.16); }
    }
  }

  for (const p of world.props) buildProp(at(p.x, p.z), p, r);
  scatter(at, r);
  paint(at);
  const extra = arenas(at, r);
  landmarks(at, r);

  const out = [];
  for (const c of chunks.values()) {
    if (!c.m.count) continue;
    const mesh = R.mesh(c.m.data());
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = 0;
    const v = c.m.v;
    for (let i = 0; i < v.length; i += 14) { x0 = Math.min(x0, v[i]); x1 = Math.max(x1, v[i]); z0 = Math.min(z0, v[i + 2]); z1 = Math.max(z1, v[i + 2]); y1 = Math.max(y1, v[i + 1]); }
    Object.assign(mesh, { x0, x1, z0, z1, y1 });
    out.push(mesh);
  }
  bake(R, extra);
  return out;
}
function isWallCell(i, j) { return C(i, j) === SOLID && world.mat[j * W + i] === MAT.dark && !propCells.has(j * W + i); }
const propCells = new Set();
for (const p of world.props) if (p.fw) for (let j = 0; j < p.fd; j++) for (let i = 0; i < p.fw; i++) propCells.add((Math.round(p.z - p.fd / 2) + j) * W + Math.round(p.x - p.fw / 2) + i);
for (let j = 126; j < 130; j++) for (let i = 148; i < 152; i++) propCells.add(j * W + i);

// ------------------------------------------------------------------ floor inlays and paint
const TAU = Math.PI * 2;
// flat annulus on the floor with polar or planar UVs
function annulus(M, cx, cz, r0, r1, y, { n = 0, a0 = 0, a1 = TAU, polar = false, sc = 0.5 } = {}) {
  n ||= Math.max(3, Math.ceil(((a1 - a0) / TAU) * Math.max(24, r1 * 4)));
  const P = (a, r) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  const rings = polar ? Math.max(1, Math.round((r1 - r0) / 2)) : 1;
  for (let q = 0; q < rings; q++) {
    const ra = r0 + ((r1 - r0) * q) / rings, rb = r0 + ((r1 - r0) * (q + 1)) / rings;
    const tiles = Math.max(4, Math.round((TAU * (ra + rb)) / 2 / 2.2));
    for (let i = 0; i < n; i++) {
      const A = a0 + ((a1 - a0) * i) / n, B = a0 + ((a1 - a0) * (i + 1)) / n;
      const p0 = P(A, ra), p1 = P(B, ra), p2 = P(B, rb), p3 = P(A, rb);
      const uv = (p, a, r) => (polar ? [(a / TAU) * tiles, ((r - ra) / (rb - ra))] : [p[0] * sc, p[2] * sc]);
      if (ra > 0.001) M.tri(p0, p1, p2, uv(p0, A, ra), uv(p1, B, ra), uv(p2, B, rb));
      M.tri(p0, p2, p3, uv(p0, A, ra), uv(p2, B, rb), uv(p3, A, rb));
    }
  }
}
// flat strip between two floor points
function line(M, x0, z0, x1, z1, w, y) {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
  M.quad([x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [x0 - nx, y, z0 - nz]);
}
function inlay(M, d, inner, y) {
  const n = MATN[d.m], L = LOOKS[d.reg];
  const col = n !== 'marble' ? floorColor(d.reg, d.m) : d.reg === 4 ? '#8c7c84' : d.reg === 3 && d.r < 10 ? '#7d7c68' : floorColor(d.reg, d.m);
  const polar = n === 'marble' || n === 'dark' || n === 'tile' || n === 'plate';
  M.set(col, n === 'marble' || n === 'tile' ? 'inlay' : n);
  annulus(M, d.cx, d.cz, inner, d.r, y, { polar, sc: n === 'moss' ? 0.25 : 0.5 });
  if (n === 'moss') return;
  M.set(d.reg === 2 ? '#9a7030' : L.trim, 'noise', d.reg === 4 ? 0.25 : 0);
  annulus(M, d.cx, d.cz, d.r - 0.1, d.r + 0.12, y + 0.004);
}

// 5x7 stencil face for floor markings
const FONT = {
  A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010', G: '0e11101711110f',
  H: '1111111f111111', I: '0e04040404040e', K: '11121418141211', L: '1010101010101f', M: '111b1515111111', N: '11111915131111', O: '0e11111111110e',
  P: '1e11111e101010', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', W: '1111111515150a',
  Y: '1111110a040404', '-': '0000001f000000', ':': '00040400040400',
  0: '0e11131519110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202', 5: '1f101e0101110e', 6: '0608101e11110e',
  7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c',
};
function stencil(M, text, x, z, size, y = 0.05) {
  const px = size / 7, adv = px * 6.4, x0 = x - (text.length * adv - px * 1.4) / 2, z0 = z - size / 2;
  [...text].forEach((ch, c) => {
    const f = FONT[ch]; if (!f) return;
    for (let row = 0; row < 7; row++) {
      const bitsRow = parseInt(f.slice(row * 2, row * 2 + 2), 16);
      for (let col = 0; col < 5; col++) {
        if (!(bitsRow & (16 >> col))) continue;
        let e = col; while (e < 4 && bitsRow & (16 >> (e + 1))) e++;
        const ax = x0 + c * adv + col * px, bx = x0 + c * adv + (e + 1) * px, az = z0 + row * px, bz = az + px * 0.92;
        M.quad([ax, y, bz], [bx, y, bz], [bx, y, az], [ax, y, az]);
        col = e;
      }
    }
  });
}

function paint(at) {
  const y = 0.05;
  for (const m of world.marks) {
    const M = at(m.x, m.z), L = LOOKS[m.reg];
    M.set(m.reg === 2 ? '#b08a3a' : m.reg === 0 ? '#8a2a24' : mulc(L.wall, 0.5), 'noise');
    stencil(M, m.text, m.x, m.z, m.size * 0.8, y);
  }
  // painted lanes and bays
  const frame = (x0, z0, x1, z1, col, w = 0.14) => { const M = at(x0, z0); M.set(col, 'noise'); line(M, x0, z0, x1, z0, w, y); line(M, x0, z1, x1, z1, w, y); line(M, x0, z0, x0, z1, w, y); line(M, x1, z0, x1, z1, w, y); };
  const dashes = (x0, z0, x1, z1, col, w = 0.18) => { const M = at(x0, z0), l = Math.hypot(x1 - x0, z1 - z0); M.set(col, 'noise'); for (let s = 0; s < l - 0.5; s += 2) { const a = s / l, b = Math.min(1, (s + 1.1) / l); line(M, x0 + (x1 - x0) * a, z0 + (z1 - z0) * a, x0 + (x1 - x0) * b, z0 + (z1 - z0) * b, w, y); } };
  const chevron = (x, z, a, col, s = 1) => { const M = at(x, z), c = Math.cos(a), n = Math.sin(a); M.set(col, 'noise'); for (const k of [1, -1]) line(M, x + c * s * 0.5, z + n * s * 0.5, x - c * s * 0.4 - n * k * s * 0.8, z - n * s * 0.4 + c * k * s * 0.8, 0.22 * s, y); };
  dashes(150, 151, 150, 165, '#a88a30'); dashes(62, 130, 83, 130, '#a88a30'); dashes(94, 130, 110, 130, '#a88a30'); dashes(256, 129.5, 282, 129.5, '#7a8a90');
  frame(144, 192, 156, 202, '#8a2a24'); frame(64, 92, 80, 104, '#a88a30');
  for (const d of world.dummies) { const M = at(d.x, d.z); M.set('#8a2a24', 'noise'); annulus(M, d.x, d.z, 1.0, 1.15, y); }
  for (let i = 0; i < 3; i++) { chevron(150, 226.5 - i * 1.3, -Math.PI / 2, '#a88a30', 1.2); chevron(68 - i * 1.3, 155, Math.PI, '#a88a30', 1.1); }
  for (const [x, z] of [[33, 126], [44, 131]]) frame(x, z, x + 4, z + 2.5, '#8a8478', 0.1);
  for (let i = 0; i < 4; i++) frame(256 + i * 7, 119, 261 + i * 7, 121.5, '#5a6a70', 0.1);

  // court compass around the Pharos
  {
    const M = at(150, 130);
    M.set('#a88440', 'noise');
    annulus(M, 150, 130, 5.6, 5.75, y); annulus(M, 150, 130, 7.3, 7.4, y);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r0 = 5.75, r1 = i % 4 === 0 ? 7.3 : i % 2 ? 6.2 : 6.7; line(M, 150 + Math.cos(a) * r0, 130 + Math.sin(a) * r0, 150 + Math.cos(a) * r1, 130 + Math.sin(a) * r1, i % 4 ? 0.1 : 0.24, y); }
  }
  // harbour dock: a landing target
  {
    const cx = 38, cz = 62, M = at(cx, cz);
    M.set('#8a6a30', 'noise');
    for (let i = 0; i < 24; i++) annulus(M, cx, cz, 13.2, 13.7, y, { a0: (i / 24) * TAU, a1: ((i + 0.6) / 24) * TAU, n: 3 });
    annulus(M, cx, cz, 4.2, 4.6, y); annulus(M, cx, cz, 8.6, 8.75, y);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16; line(M, cx + Math.cos(a) * 4.6, cz + Math.sin(a) * 4.6, cx + Math.cos(a) * 8.6, cz + Math.sin(a) * 8.6, 0.2, y); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; chevron(cx + Math.cos(a) * 15.2, cz + Math.sin(a) * 15.2, a + Math.PI, '#8a6a30', 1.8); }
    stencil(M, '01', cx, cz, 2.8, y);
    M.set('#ffffff', 'hazard');
    for (const [x, z] of [[cx - 12, cz - 15], [cx + 12, cz - 15], [cx - 12, cz + 15]]) M.quad([x - 3, y, z + 0.5], [x + 3, y, z + 0.5], [x + 3, y, z - 0.5], [x - 3, y, z - 0.5], 0, 0, 3, 0.5);
  }
  // mother reel's floor is one great spool
  {
    const cx = 240, cz = 62, M = at(cx, cz);
    M.set('#4a3a34', 'noise');
    for (let r = 5.8; r < 12.6; r += 0.7) annulus(M, cx, cz, r, r + 0.08, y);
    M.set('#a88440', 'noise');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU - Math.PI / 2, x = cx + Math.cos(a) * 9, z = cz + Math.sin(a) * 9;
      M.set('#1c1816', 'noise'); annulus(M, x, z, 0, 2.3, y + 0.004, { n: 24 });
      M.set('#a88440', 'noise'); annulus(M, x, z, 2.3, 2.5, y + 0.006, { n: 24 });
      for (const s of [-0.3, 0.3]) line(M, cx + Math.cos(a + s) * 5.2, cz + Math.sin(a + s) * 5.2, cx + Math.cos(a + s * 0.8) * 6.6, cz + Math.sin(a + s * 0.8) * 6.6, 0.16, y + 0.006);
    }
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; line(M, cx + Math.cos(a) * 13.6, cz + Math.sin(a) * 13.6, cx + Math.cos(a) * (i % 4 ? 14.2 : 15.4), cz + Math.sin(a) * (i % 4 ? 14.2 : 15.4), i % 4 ? 0.12 : 0.3, y); }
    annulus(M, cx, cz, 17.2, 17.4, y);
  }
  // the throne floor is a stopped clock
  {
    const cx = 150, cz = 28, M = at(cx, cz), yy = 0.034;
    M.set('#a88440', 'noise', 0.15);
    annulus(M, cx, cz, 10.9, 11.05, yy); annulus(M, cx, cz, 3, 3.15, yy); annulus(M, cx, cz, 17.5, 17.62, yy);
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, big = i % 5 === 0; line(M, cx + Math.cos(a) * 10.9, cz + Math.sin(a) * 10.9, cx + Math.cos(a) * (big ? 9.4 : 10.4), cz + Math.sin(a) * (big ? 9.4 : 10.4), big ? 0.36 : 0.12, yy); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(M, cx + Math.cos(a) * 13.2, cz + Math.sin(a) * 13.2, cx + Math.cos(a) * 17.5, cz + Math.sin(a) * 17.5, 0.12, yy); }
    // hands at 19:40
    M.set('#c01820', 'white', 0.45);
    const hand = (frac, len, w) => { const a = frac * TAU - Math.PI / 2; line(M, cx, cz, cx + Math.cos(a) * len, cz + Math.sin(a) * len, w, yy + 0.002); };
    hand((7 + 40 / 60) / 12, 6, 0.5); hand(40 / 60, 9, 0.3);
  }
}

// Scenery around the three warden arenas, all outside the fighting floor.
function arenas(at, r) {
  const extra = [];
  const glow = (x, z, color, rad, i) => extra.push({ x, z, color, r: rad, i });
  // dock: floodlight masts and stacked freight on pontoons
  for (const [x, z] of [[15, 48], [61, 48], [14, 64], [62, 62], [26, 41], [50, 41]]) {
    const M = at(x, z); M.push(x, SEA_Y - 1, z, Math.atan2(38 - x, 62 - z));
    M.set('#4a525a', 'concrete'); M.box(0, 0, 0, 3.4, 3.6, 3.4);
    M.set('#ffffff', 'hazard'); M.box(0, 3.6, 0, 3.4, 0.15, 3.4);
    M.set('#6a6e74', 'rust'); M.box(0, 3.7, 0, 0.5, 9, 0.5, { tx: 0.6, tz: 0.6 }); M.box(0, 12.4, 0.2, 3.2, 0.3, 0.4);
    M.set('#2a2e34', 'hull'); M.box(0, 12.6, 0.3, 3, 1.1, 0.6);
    M.set('#ffc070', 'white', 1); for (let i = -1; i <= 1; i++) M.box(i * 0.95, 12.75, 0.62, 0.7, 0.8, 0.05);
    M.pop();
  }
  for (const [x, z, rot] of [[10, 56, 1.4], [66, 55, 1.7], [12, 73, 0.9]]) {
    const M = at(x, z); M.push(x, SEA_Y - 1, z, rot);
    M.set('#3e444c', 'rust'); M.box(0, 0, 0, 8, 2.2, 5.5);
    [['#8a3b2a', -1.2, 2.2], ['#3d5a73', 1.2, 2.2], ['#7a6a3a', 0, 4.7]].forEach(([c, o, h]) => { M.set(c, 'container'); M.box(0, h, o, 6, 2.5, 2.2); });
    M.pop();
  }
  // archive: a ring of tape cabinets and trees standing in the shallows
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.2, x = 240 + Math.cos(a) * 22.5, z = 62 + Math.sin(a) * 22.5;
    if (Math.sin(a) > 0.55 || !clearOfLand(x, z, 2)) continue;
    const M = at(x, z); M.push(x, SEA_Y - 1, z, Math.atan2(240 - x, 62 - z));
    M.set('#5a5a48', 'concrete'); M.cyl(0, 0, 0, 2.4, 2, 3.4, 8);
    if (i % 2) {
      const h = 4 + r() * 4;
      M.set('#4a4a40', 'hull'); M.box(0, 3.4, 0, 2.6, h, 1.6);
      M.set('#ffffff', 'reels'); for (let k = 0; k + 1.8 <= h; k += 2) M.quad([-1.1, 3.6 + k, 0.82], [1.1, 3.6 + k, 0.82], [1.1, 5.4 + k, 0.82], [-1.1, 5.4 + k, 0.82]);
      M.set('#56703c', 'leaves'); M.jit = 0.3; M.ball(0, 3.6 + h, 0, 1.6, 0.8, 1.2, 7, 4, 0.5); M.jit = 0;
    } else { M.push(0, 3.4, 0); tree(M, 0, 0, 1.5, r, 3); M.pop(); }
    M.pop();
    glow(240 + Math.cos(a) * 20, 62 + Math.sin(a) * 20, i % 2 ? [1, 0.6, 0.3] : [0.5, 1, 0.5], 7, 0.6);
  }
  // throne: a colonnade of black spires and hanging banners
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + TAU / 32, x = 150 + Math.cos(a) * 23, z = 28 + Math.sin(a) * 23;
    if (Math.sin(a) > 0.6 || Math.sin(a) < -0.93) continue;
    const M = at(x, z); M.push(x, SEA_Y - 1, z, Math.atan2(150 - x, 28 - z));
    M.set('#2a2428', 'marble'); M.box(0, 0, 0, 3, 4, 3);
    M.set('#3a3238', 'dark'); M.box(0, 4, 0, 2, 12, 2, { tx: 0.7, tz: 0.7 }); M.cyl(0, 16, 0, 1, 0, 5, 4, { rot: Math.PI / 4 });
    M.set('#c8a050', 'noise', 0.2); M.box(0, 4, 0, 2.4, 0.3, 2.4); M.box(0, 14.5, 1.1, 2.6, 0.2, 0.2);
    M.set('#ffffff', 'banner'); M.quad([-1.8, 6, 1.15], [1.8, 6, 1.15], [1.8, 14.6, 1.15], [-1.8, 14.6, 1.15]);
    M.set('#ff2020', 'white', 1); M.gem(0, 21.6, 0, 0.4, 0.8);
    M.pop();
    glow(150 + Math.cos(a) * 21, 28 + Math.sin(a) * 21, [1, 0.15, 0.12], 8, 0.8);
  }
  // the throne itself, beyond the northern rim
  {
    const M = at(150, 7); M.push(150, SEA_Y - 1, 6.2);
    M.set('#2a2428', 'marble'); for (let i = 0; i < 4; i++) M.box(0, 0, -i * 0.5, 9 - i * 1.4, 3.2 + i * 0.45, 4 - i * 0.4);
    M.set('#1c161c', 'dark'); M.box(0, 4.5, -1.4, 3, 1.2, 2); M.box(0, 4.5, -2.3, 3.4, 7, 0.6, { tx: 0.6 });
    for (const k of [1, -1]) M.box(1.6 * k, 4.5, -1.4, 0.5, 2, 2.2);
    M.set('#a01018', 'cloth'); M.box(0, 5.7, -1.3, 2.4, 0.2, 1.7); M.box(0, 5.8, -1.95, 2.2, 4.5, 0.1, { tx: 0.7 });
    M.set('#c8a050', 'noise', 0.3); for (let i = -2; i <= 2; i++) M.rod([i * 0.5, 11.3, -2.3], [i * 0.8, 13.5 - Math.abs(i) * 0.6, -2.3], 0.2, 0, 4);
    M.pop();
  }
  // braziers flanking the north stair
  for (let z = 102; z <= 110; z += 4) for (const k of [-1, 1]) {
    const x = 150 + k * 3.2, M = at(x, z);
    M.set('#2a2428', 'dark'); M.box(x, SEA_Y - 1, z, 0.8, 4.6, 0.8, { tx: 0.7, tz: 0.7 });
    M.set('#ff3020', 'white', 1); M.gem(x, 2.4, z, 0.3, 0.5);
    glow(x, z, [1, 0.15, 0.12], 5, 0.6);
  }
  return extra;
}

// ------------------------------------------------------------------ props
function buildProp(M, p, r) {
  const L = LOOKS[p.reg], { x, z } = p, h = hash(x * 7, z * 13);
  M.push(x, 0, z, p.rot || 0);
  M.jit = 0.08;
  switch (p.kind) {
    case 'pillar':
      M.set(mulc(L.wall, 0.7), 'concrete'); M.box(0, 0, 0, 2, 0.5, 2);
      M.set(L.wall, 'hull'); M.box(0, 0.5, 0, 1.5, 3.6, 1.5, { tx: 0.9, tz: 0.9 });
      M.set('#ffffff', 'hazard'); M.box(0, 0.5, 0, 1.56, 0.5, 1.56);
      M.set(mulc(L.wall, 0.6), 'plate'); M.box(0, 4.1, 0, 1.9, 0.4, 1.9);
      M.set('#ff3020', 'white', 1); M.box(0, 3.2, 0.72, 0.5, 0.15, 0.1);
      break;
    case 'container': case 'containerZ': {
      if (p.kind === 'containerZ') M.push(0, 0, 0, Math.PI / 2);
      const cols = ['#8a3b2a', '#3d5a73', '#7a6a3a', '#4d6658', '#6e6e72'];
      const one = (y, c, rot) => {
        M.push(0, y, 0, rot); M.set(c, 'container');
        M.box(-1.5, 0, 0, 3, 2.5, 2.1); M.box(1.5, 0, 0, 3, 2.5, 2.1);
        M.set(mulc(c, 0.6), 'rust'); for (const sx of [-2.95, 2.95]) for (const sz of [-1.02, 1.02]) M.box(sx, 0, sz, 0.18, 2.55, 0.18);
        M.pop();
      };
      one(0, cols[(h * 5) | 0], 0);
      if (h > 0.45) one(2.5, cols[(h * 50) % 5 | 0], (h - 0.7) * 0.12);
      if (p.kind === 'containerZ') M.pop();
      break;
    }
    case 'crateStack':
      M.set('#8a7a5a', 'crate'); M.box(-0.45, 0, -0.4, 1.1, 1.1, 1.1); M.set('#6f7f86', 'crate'); M.box(0.5, 0, 0.35, 1, 1, 1);
      M.push(0, 1.1, 0, 0.3); M.set('#94503c', 'crate'); M.box(-0.3, 0, -0.3, 0.9, 0.9, 0.9); M.pop();
      M.set('#556b4a', 'rust'); M.cyl(0.55, 0, -0.6, 0.38, 0.38, 1.1, 8);
      break;
    case 'tank':
      M.set('#596068', 'concrete'); M.cyl(0, 0, 0, 1.6, 1.5, 0.5, 10);
      M.set('#a8b0b0', 'rust'); M.cyl(0, 0.5, 0, 1.35, 1.35, 3.6, 10, { u: 3 });
      M.set('#b0402a', 'noise'); M.cyl(0, 2.8, 0, 1.38, 1.38, 0.5, 10, { caps: false });
      M.set('#70787c', 'plate'); M.cyl(0, 4.1, 0, 1.35, 0.5, 0.8, 10);
      M.set('#ff3020', 'white', 1); M.box(0, 4.9, 0, 0.2, 0.25, 0.2);
      M.set('#3c4046', 'rust'); M.rod([1.3, 1, 0.5], [1.6, 1, 1.4], 0.18); M.box(0, 0.5, 1.42, 0.5, 3.6, 0.06);
      break;
    case 'rack': case 'rackZ':
      if (p.kind === 'rackZ') M.push(0, 0, 0, Math.PI / 2);
      for (let i = -1; i <= 1; i++) { M.set('#ffffff', 'rack'); M.box(i, 0, 0, 0.96, 2.5 + (i === 0 ? 0.3 : 0), 0.9, { top: ['#3a3e44', 'plate'] }); }
      M.set('#1c1c1c', 'noise'); M.rod([-1.4, 2.6, 0], [1.4, 2.9, 0.2], 0.07);
      if (p.kind === 'rackZ') M.pop();
      break;
    case 'console':
      M.set('#5c6168', 'hull'); M.box(0, 0, 0, 1.9, 0.9, 0.9, { top: ['#ffffff', 'console'] });
      M.set('#3a3e44', 'hull'); M.box(0, 0.9, -0.25, 1.7, p.forge ? 1.5 : 0.9, 0.4);
      M.set('#ffffff', 'screen'); M.quad([-0.7, 1.0, -0.03], [0.7, 1.0, -0.03], [0.7, p.forge ? 2.25 : 1.7, -0.03], [-0.7, p.forge ? 2.25 : 1.7, -0.03]);
      if (p.forge) { M.set('#c8a050', 'rust'); M.box(-1.2, 0, 0, 0.3, 2.8, 0.3); M.box(1.2, 0, 0, 0.3, 2.8, 0.3); M.box(0, 2.8, 0, 2.7, 0.3, 0.4); M.set('#60ffd8', 'white', 1); M.gem(0, 3.6, 0, 0.3, 0.45); }
      break;
    case 'planter':
      M.set('#8a8478', 'concrete'); M.box(0, 0, 0, 3, 0.6, 1.8);
      M.set('#4f6a3a', 'leaves'); M.jit = 0.3;
      for (let i = 0; i < 5; i++) M.ball(-1 + i * 0.5, 0.85, (r() - 0.5) * 0.8, 0.55, 0.45, 0.55, 6, 4, 0.4);
      M.set('#d8d0c0', 'white', 0.3); for (let i = 0; i < 6; i++) M.box(-1.2 + r() * 2.4, 1.15, (r() - 0.5) * 1.2, 0.12, 0.12, 0.12);
      break;
    case 'statue':
      M.set('#8f877a', 'marble'); M.box(0, 0, 0, 1.8, 0.9, 1.8); M.box(0, 0.9, 0, 1.4, 0.2, 1.4);
      M.set('#b5ad9e', 'noise'); M.jit = 0.15;
      M.cyl(0, 1.1, 0, 0.62, 0.25, 1.7, 7); M.cyl(0, 2.8, 0, 0.25, 0.33, 0.6, 6); M.ball(0, 3.65, 0, 0.24, 0.28, 0.24, 6, 4);
      M.rod([0.3, 3.3, 0], [0.75, 3.9, 0.2], 0.1, 0.07); M.rod([-0.3, 3.3, 0], [-0.5, 2.5, 0.2], 0.1, 0.07);
      M.set('#d8b060', 'white', 0.5); for (let i = 0; i < 5; i++) { const a = i * 1.256; M.cyl(Math.cos(a) * 0.2, 3.85, Math.sin(a) * 0.2, 0.05, 0, 0.3, 4); }
      M.gem(0.78, 4.1, 0.2, 0.12, 0.2);
      break;
    case 'bollard':
      M.set('#3a3e44', 'rust'); M.cyl(0, 0, 0, 0.35, 0.28, 0.7, 8); M.cyl(0, 0.7, 0, 0.42, 0.4, 0.18, 8);
      M.set('#c8a030', 'noise'); M.cyl(0, 0.4, 0, 0.33, 0.32, 0.12, 8);
      break;
    case 'machine': case 'generator':
      M.set(p.keeper ? '#7a5a40' : '#6a7078', 'hull'); M.box(0, 0, 0, 2.9, 1.8, 1.9, { top: ['#4a4e54', 'grate'] });
      M.set('#ffffff', p.keeper ? 'reels' : 'console'); M.quad([-1.2, 0.4, 0.97], [0.4, 0.4, 0.97], [0.4, 1.6, 0.97], [-1.2, 1.6, 0.97]);
      M.set('#4a4e54', 'rust'); M.cyl(0.8, 1.8, -0.3, 0.4, 0.35, 1.4, 8); M.cyl(-0.6, 1.8, 0, 0.6, 0.6, 0.5, 8);
      M.rod([1.45, 1.2, 0.3], [1.9, 0, 0.6], 0.12);
      M.set('#ffb040', 'white', 1); M.box(0.95, 1.1, 0.97, 0.5, 0.2, 0.05);
      if (p.keeper) { M.set('#a33a2a', 'cloth'); M.push(0, 3.3, 0.6, 0, 0.25); M.cbox(0, 0, 0.4, 3.6, 0.08, 2.2); M.pop(); M.set('#3a3030', 'rust'); M.box(-1.7, 0, 1.9, 0.1, 3.0, 0.1); M.box(1.7, 0, 1.9, 0.1, 3.0, 0.1); }
      break;
    case 'reelstack':
      M.set('#4a4a40', 'hull'); M.box(0, 0, 0, 2, 3.4, 2);
      M.set('#ffffff', 'reels');
      for (let i = 0; i < 4; i++) { M.push(0, 0, 0, i * Math.PI / 2); M.quad([-0.9, 0.3, 1.02], [0.9, 0.3, 1.02], [0.9, 1.7, 1.02], [-0.9, 1.7, 1.02]); M.quad([-0.9, 1.8, 1.02], [0.9, 1.8, 1.02], [0.9, 3.2, 1.02], [-0.9, 3.2, 1.02]); M.pop(); }
      M.set('#56703c', 'leaves'); M.jit = 0.3; M.ball(0.3, 3.6, 0, 1.3, 0.7, 1.2, 7, 4, 0.5); M.ball(-0.8, 3.3, 0.6, 0.7, 0.6, 0.7, 6, 4, 0.5);
      break;
    case 'obelisk':
      M.set('#2a2428', 'marble'); M.box(0, 0, 0, 1.9, 0.5, 1.9);
      M.set('#3a3238', 'dark'); M.box(0, 0.5, 0, 1.3, 5, 1.3, { tx: 0.55, tz: 0.55 });
      M.cyl(0, 5.5, 0, 0.5, 0, 1.2, 4, { rot: Math.PI / 4 });
      M.set('#ff2a20', 'white', 1); M.box(0, 1.2, 0.6, 0.12, 3.2, 0.12, { oz: -0.17 });
      M.box(0.6, 1.2, 0, 0.12, 3.2, 0.12, { ox: -0.17 }); M.box(-0.6, 1.2, 0, 0.12, 3.2, 0.12, { ox: 0.17 });
      break;
    case 'cradle': {
      M.set('#c8ccd0', 'hull'); M.box(0, 0, 0, 1.7, 0.7, 2.8, { tx: 0.95, tz: 0.97 });
      M.set(p.broken ? '#401010' : '#30363e', 'cloth'); M.box(0, 0.7, 0.1, 1.2, 0.06, 2.2);
      M.set('#8a9098', 'hull'); M.box(0, 0.7, -1.25, 1.7, 0.9, 0.4);
      M.set('#ffffff', p.broken ? 'screenRed' : 'screen'); M.quad([-0.5, 0.95, -1.03], [0.5, 0.95, -1.03], [0.5, 1.45, -1.03], [-0.5, 1.45, -1.03]);
      M.push(-0.85, 0.75, 0, 0, 0, p.empty ? 1.9 : 2.2); M.set('#9fb8c8', 'noise', 0.1); M.box(0.8, 0, 0.1, 1.6, 0.08, 2.3); M.pop();
      M.set(p.broken ? '#ff3020' : '#50ffc0', 'white', 1); M.box(0, 0.4, 1.41, 0.8, 0.08, 0.04);
      if (p.broken) { M.set('#4a0c0c', 'stain'); M.quad([-0.6, 0.02, 3], [1.6, 0.02, 3], [1.6, 0.02, 1.2], [-0.6, 0.02, 1.2]); }
      break;
    }
    case 'tree': tree(M, 0, 0, 1 + h * 0.3, r, p.reg); break;
    case 'bench':
      M.set('#6a5040', 'plank'); M.box(0, 0.45, 0, 2.8, 0.1, 0.7); M.box(0, 0.6, -0.35, 2.8, 0.5, 0.08);
      M.set('#2a2a2e', 'rust'); M.box(-1.2, 0, 0, 0.12, 0.45, 0.6); M.box(1.2, 0, 0, 0.12, 0.45, 0.6);
      break;
    case 'lamp': {
      M.set('#2e3136', 'rust'); M.cyl(0, 0, 0, 0.22, 0.14, 0.4, 6); M.cyl(0, 0.4, 0, 0.08, 0.07, 3.8, 5);
      M.rod([0, 4.1, 0], [0, 4.4, 0.7], 0.06); M.box(0, 4.25, 0.75, 0.4, 0.18, 0.6);
      M.set(p.color, 'white', 1); M.box(0, 4.17, 0.75, 0.3, 0.1, 0.45, { bottom: true });
      break;
    }
  }
  M.jit = 0;
  M.pop();
}
function tree(M, x, z, s, r, reg) {
  M.push(x, 0, z, r() * 6, 0, 0, s);
  M.set('#4a3c34', 'bark'); M.jit = 0.2;
  M.cyl(0, 0, 0, 0.45, 0.25, 2.2, 6); M.rod([0, 2, 0], [0.9, 3.4, 0.3], 0.22, 0.1); M.rod([0, 2, 0], [-0.8, 3.2, -0.4], 0.2, 0.1); M.rod([0, 2.1, 0], [0.1, 3.8, -0.2], 0.22, 0.1);
  const col = reg === 1 ? '#b8a8a0' : r() < 0.3 ? '#8a7a3a' : '#4e6e3c';
  M.set(col, 'leaves'); M.jit = 0.35;
  M.ball(0, 4.1, 0, 1.7, 1.2, 1.6, 7, 4, 0.45); M.ball(1.1, 3.5, 0.4, 1.1, 0.9, 1.1, 6, 4, 0.45); M.ball(-1, 3.4, -0.4, 1.2, 0.9, 1.1, 6, 4, 0.45);
  // tape ribbons caught in the branches
  M.jit = 0; M.set('#2a1c18', 'white');
  for (let i = 0; i < 4; i++) { const a = r() * 6.28, px = Math.cos(a) * 1.3, pz = Math.sin(a) * 1.3; M.extra = 1.5; M.quad([px, 1.6, pz], [px + 0.12, 1.7, pz], [px + 0.12, 3.2, pz], [px, 3.2, pz]); }
  M.extra = 0;
  M.pop();
}

function tuft(M, x, z, s, col, tex = 'grass') {
  M.set(col, tex);
  for (let k = 0; k < 2; k++) {
    const a = k * 1.57 + x, dx = Math.cos(a) * s * 0.6, dz = Math.sin(a) * s * 0.6;
    const i0 = M.v.length;
    M.quad([x - dx, 0, z - dz], [x + dx, 0, z + dz], [x + dx, s, z + dz], [x - dx, s, z - dz]);
    for (let i = i0; i < M.v.length; i += 14) { M.v[i + 3] = 0; M.v[i + 4] = 1; M.v[i + 5] = 0; if (M.v[i + 1] > 0.1) M.v[i + 13] = 1; }
  }
}
const nearThing = (x, z, d) => {
  for (const list of [world.keys, world.caches, world.memories, world.pads, world.switches, world.crystals, world.npcs, world.crates]) for (const o of list) if (Math.abs(o.x - x) < d && Math.abs(o.z - z) < d) return true;
  return Math.hypot(world.forge.x - x, world.forge.z - z) < d + 1 || Math.hypot(world.armory.x - x, world.armory.z - z) < d;
};

// Small dressing that never blocks movement.
function scatter(at, r) {
  const inArena = (x, z) => world.encs.some(e => x > e.x && x < e.x + e.w && z > e.z && z < e.z + e.h);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    if (C(i, j) !== FLOOR || world.gateAt[j * W + i] >= 0) continue;
    const k = j * W + i, g = world.reg[k], mt = MATN[world.mat[k]];
    const edge = !land(i + 1, j) || !land(i - 1, j) || !land(i, j + 1) || !land(i, j - 1) || C(i, j - 1) === SOLID;
    const h = hash(i, j, 77), x = i + r(), z = j + r();
    if (mt === 'grate' || mt === 'plank' || mt === 'carpet') continue;
    const M = at(i, j);
    if (mt === 'moss') {
      if (h < (edge ? 0.5 : inArena(x, z) ? 0.06 : 0.12)) tuft(M, x, z, 0.4 + r() * 0.45, r() < 0.2 ? '#a89a50' : '#6f8f4a');
      else if (h > 0.985) { M.set('#e8e0ff', 'white', 0.6); for (let q = 0; q < 3; q++) M.box(x + q * 0.2, 0.25, z + (q % 2) * 0.2, 0.1, 0.1, 0.1); }
      continue;
    }
    if (nearThing(x, z, 2.5)) continue;
    const arena = inArena(x, z);
    if (edge && h < 0.07 && !arena) {
      M.push(i + 0.5, 0, j + 0.5, r() * 3);
      const pick = r();
      if (g === 4) { M.set('#3a3036', 'marble'); M.jit = 0.3; M.cyl(0, 0, 0, 0.3, 0.05, 0.6 + r(), 5); M.jit = 0; }
      else if (pick < 0.35) { M.set(r.pick(['#7a3a2a', '#3d5a73', '#6a6a50']), 'rust'); M.cyl(0, 0, 0, 0.3, 0.3, 0.85, 7); }
      else if (pick < 0.7) { M.set('#7a7466', 'crate'); M.box(0, 0, 0, 0.6, 0.5, 0.5); }
      else { M.set('#c06020', 'noise'); M.cyl(0, 0, 0, 0.22, 0.04, 0.6, 6); M.set('#dddddd'); M.cyl(0, 0.25, 0, 0.15, 0.11, 0.12, 6); }
      M.pop();
    } else if (h > 0.93 && (g === 2 || g === 3) && edge) tuft(M, x, z, 0.4 + r() * 0.4, g === 2 ? '#7a8478' : '#6f8f4a');
    else if (h > 0.5 && h < (g === 1 || g === 4 ? 0.506 : 0.52)) { // litter
      M.set(r.pick(['#b8b4a8', '#8a8478', '#5a5e66']), 'noise');
      for (let q = 0; q < 3; q++) { M.push(x + r() - 0.5, 0.015 + q * 0.004, z + r() - 0.5, r() * 3); M.quad([-0.15, 0, 0.2], [0.15, 0, 0.2], [0.15, 0, -0.2], [-0.15, 0, -0.2]); M.pop(); }
    }
  }
}

const clearOfLand = (x, z, rad) => {
  for (let j = Math.floor(z - rad); j <= z + rad; j += 1) for (let i = Math.floor(x - rad); i <= x + rad; i += 1) { const c = C(i, j); if (c !== VOID && c !== RAIL) return false; }
  return true;
};
function nearestReg(x, z) {
  for (let d = 4; d < 80; d += 4) for (let a = 0; a < 8; a++) { const i = Math.floor(x + Math.cos(a * 0.785) * d), j = Math.floor(z + Math.sin(a * 0.785) * d); if (isLand(C(i, j))) return world.reg[j * W + i]; }
  return 2;
}

function landmarks(at, r) {
  // --- the Pharos in the court
  {
    const { x, z } = world.pharos, M = at(x, z), G = '#c8a050';
    M.push(x, 0, z);
    M.set('#8f877a', 'marble'); M.cyl(0, 0, 0, 2.7, 2.6, 0.35, 12); M.cyl(0, 0.35, 0, 2.2, 2.1, 0.4, 12);
    M.set('#a89c88', 'concrete'); M.cyl(0, 0.75, 0, 1.7, 1.4, 1.0, 8, { rot: 0.39 });
    M.set('#d8ccb4', 'concrete'); M.jit = 0.06;
    M.loft([[1.75, 1.3, 1.3], [4, 1.05, 1.05], [7.1, 0.85, 0.85]], 12, { caps: false });
    M.set('#9c2424', 'concrete'); M.loft([[3.3, 1.15, 1.15], [4.3, 1.06, 1.06]], 12, { caps: false }); M.loft([[5.8, 0.97, 0.97], [6.6, 0.92, 0.92]], 12, { caps: false });
    M.jit = 0;
    M.set('#3a3430', 'rust'); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; M.rod([Math.cos(a) * 2.0, 0.7, Math.sin(a) * 2.0], [Math.cos(a) * 1.0, 4.2, Math.sin(a) * 1.0], 0.16, 0.1, 4); }
    M.set('#2a2420', 'dark'); M.box(0, 1.75, 1.22, 0.7, 1.2, 0.2);
    M.set('#ffc070', 'white', 0.9); M.box(0, 4.8, 0.99, 0.22, 0.6, 0.06); M.box(0, 2.2, 1.33, 0.3, 0.5, 0.02);
    M.set('#3a3430', 'rust'); M.cyl(0, 7.1, 0, 0.9, 1.75, 0.6, 12);
    M.set(G, 'noise', 0.1); M.ring(0, 7.7, 0, 1.7, 0.12, 0.15, 12); M.ring(0, 8.3, 0, 1.7, 0.06, 0.06, 12);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; M.rod([Math.cos(a) * 1.7, 7.8, Math.sin(a) * 1.7], [Math.cos(a) * 1.7, 8.3, Math.sin(a) * 1.7], 0.04, 0.04, 3); }
    M.set('#3a3430', 'rust'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; M.rod([Math.cos(a) * 1.15, 7.7, Math.sin(a) * 1.15], [Math.cos(a) * 1.15, 10.1, Math.sin(a) * 1.15], 0.08, 0.08, 4); }
    M.set('#9c2424', 'noise'); M.loft([[10.1, 1.45, 1.45], [10.4, 1.3, 1.3], [11.2, 0.7, 0.7], [11.8, 0.1, 0.1]], 12, { bottom: true });
    M.set(G, 'noise', 0.1); M.rod([0, 11.7, 0], [0, 13.6, 0], 0.08, 0.02); M.ball(0, 12.1, 0, 0.2, 0.2, 0.2, 6, 4);
    // three sockets for the relays
    for (const a of [Math.PI, 0, -Math.PI / 2]) {
      const sx = Math.cos(a) * 2.9, sz = Math.sin(a) * 2.9;
      M.set('#8f877a', 'marble'); M.cyl(sx, 0, sz, 0.45, 0.3, 1.0, 6);
      M.set(G, 'noise', 0.1); M.cyl(sx, 1.0, sz, 0.3, 0.42, 0.15, 6);
    }
    M.pop();
  }
  // --- relay beacons behind each boss
  world.beacons.forEach((b, n) => {
    if (n === 2) b.z = -4;
    const M = at(b.x, b.z), L = LOOKS[b.reg];
    M.push(b.x, SEA_Y - 1, b.z);
    M.jit = 0.15;
    M.set(L.cliff, 'rock'); M.cyl(0, 0, 0, 7, 5, 4.5, 9, { u: 4 });
    if (n === 0) {
      for (let i = 0; i < 5; i++) { M.set(i % 2 ? '#a83228' : '#c8c8c0', 'concrete'); M.cyl(0, 4.5 + i * 3.2, 0, 3.2 - i * 0.3, 2.9 - i * 0.3, 3.2, 10, { u: 3 }); }
      M.set('#2a2e34', 'rust'); M.cyl(0, 20.5, 0, 2.8, 2.8, 0.5, 10); M.cyl(0, 24, 0, 2.2, 0, 2.5, 10);
      for (let i = 0; i < 6; i++) { const a = i * 1.047; M.rod([Math.cos(a) * 1.8, 21, Math.sin(a) * 1.8], [Math.cos(a) * 1.8, 24, Math.sin(a) * 1.8], 0.12); }
      b.top = 22.5 - 2.8;
    } else if (n === 1) {
      M.set('#6a6450', 'rust');
      for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; M.rod([Math.cos(a) * 4, 4, Math.sin(a) * 4], [Math.cos(a) * 0.8, 24, Math.sin(a) * 0.8], 0.35, 0.2); }
      for (let y = 7; y < 23; y += 4) { const rr = 4 - (y - 4) * 0.16; M.ring(0, y, 0, rr * 0.75, 0.3, 0.3, 4, 0.785, 0.785 + 6.2832); }
      M.set('#b8b4a0', 'hull'); for (const [y, a] of [[12, 0.5], [16, 2.6], [19, 4.4]]) { M.push(Math.cos(a) * 2.5, y, Math.sin(a) * 2.5, -a, 0, -1.2); M.cyl(0, 0, 0, 0.4, 2.4, 1.2, 10, { bottom: true }); M.pop(); }
      M.set('#4e6e3c', 'leaves'); M.jit = 0.35; for (let i = 0; i < 7; i++) M.ball(Math.cos(i) * 4.5, 4.5 + (i % 3), Math.sin(i * 2.4) * 4.5, 2.2, 1.6, 2.2, 7, 4, 0.5);
      b.top = 25 - 2.8;
    } else {
      M.set('#1e181c', 'dark');
      M.box(0, 4, 0, 12, 16, 3, { tx: 0.6, tz: 0.7 });
      for (let i = -3; i <= 3; i++) { const hgt = 14 + (3 - Math.abs(i)) * 5; M.box(i * 3.2, 4, -1 - Math.abs(i) * 0.3, 2.6, hgt, 2.6, { tx: 0.1, tz: 0.1 }); }
      M.jit = 0; M.set('#ff2018', 'white', 1);
      for (let i = -3; i <= 3; i++) M.box(i * 3.2, 6, 0.35 - Math.abs(i) * 0.3 + 0.1, 0.25, 6 + (3 - Math.abs(i)) * 3, 0.2, { oz: -0.4 });
      M.push(0, 30, 0, 0, Math.PI / 2); M.set('#c8a050', 'rust', 0.3); M.ring(0, 0, 0, 7, 0.6, 0.6, 24); M.pop();
      b.top = 30 - 2.8;
    }
    M.jit = 0; M.pop();
  });

  // --- set pieces in open water
  const crane = (x, z, rot, s = 1) => {
    const M = at(x, z); M.push(x, SEA_Y - 1, z, rot, 0, 0, s); M.jit = 0.12;
    M.set('#4a525a', 'concrete'); M.box(0, 0, 0, 7, 4, 7);
    M.set('#b8642a', 'rust');
    for (const [a, b] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) M.rod([a * 1.3, 4, b * 1.3], [a * 0.6, 20, b * 0.6], 0.3, 0.22, 4);
    for (let y = 6; y < 20; y += 3.5) { const w = 2.6 - (y - 4) * 0.087; M.rod([-w, y, w], [w, y + 3.5, w], 0.1, 0.1, 3); M.rod([w, y, -w], [-w, y + 3.5, -w], 0.1, 0.1, 3); M.rod([w, y, w], [w, y + 3.5, -w], 0.1, 0.1, 3); }
    M.box(4, 20, 0, 22, 1.2, 1.6); M.set('#c8c8c0', 'hull'); M.box(0, 17.5, 1.8, 3, 2.4, 2);
    M.set('#ffcf80', 'white', 1); M.box(0, 18.6, 2.82, 2.2, 0.7, 0.05);
    M.set('#555', 'concrete'); M.box(-6, 18.5, 0, 2.5, 2.5, 2.4);
    M.set('#222'); M.rod([11, 20, 0], [11, 9, 0], 0.06, 0.06, 3); M.set('#3d5a73', 'container'); M.box(11, 6.5, 0, 5, 2.4, 2.2);
    M.set('#ff2010', 'white', 1); M.box(15, 21.2, 0, 0.5, 0.5, 0.5); M.box(0, 21.2, 0, 0.5, 0.5, 0.5);
    M.jit = 0; M.pop();
  };
  const dome = (x, z, s) => { // drowned radome
    const M = at(x, z); M.push(x, SEA_Y - 1, z, r() * 3, 0.12, 0.1, s); M.jit = 0.1;
    M.set('#596068', 'concrete'); M.cyl(0, 0, 0, 5, 4.5, 7, 8, { u: 3 });
    M.set('#b8bcc0', 'noise'); M.jit = 0.18; M.ball(0, 11, 0, 6, 5.6, 6, 10, 7);
    M.jit = 0; M.set('#ff2010', 'white', 1); M.box(0, 3.5, 4.75, 1.5, 2, 0.2);
    M.pop();
  };
  const mast = (x, z, h) => {
    const M = at(x, z); M.push(x, SEA_Y - 1, z, r() * 3, (r() - 0.5) * 0.15, (r() - 0.5) * 0.15);
    M.set('#6a6e74', 'rust');
    for (let i = 0; i < 3; i++) { const a = i * 2.094; M.rod([Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4], [0, h, 0], 0.14, 0.06, 3); }
    for (let y = 3; y < h; y += 3) M.ring(0, y, 0, 1.4 * (1 - y / h), 0.1, 0.12, 3);
    M.set('#ff2010', 'white', 1); M.box(0, h, 0, 0.4, 0.4, 0.4); M.box(0.6, h * 0.6, 0, 0.3, 0.3, 0.3);
    M.pop();
  };
  const hulk = (x, z, rot, s) => { // a listing ship
    const M = at(x, z); M.push(x, SEA_Y, z, rot, 0.1, 0.22, s); M.jit = 0.15;
    M.set('#5a2e28', 'rust'); M.box(0, -2, 0, 5, 4, 16, { tx: 1.3, tz: 1.1, top: ['#55585c', 'plate'] });
    M.box(0, -2, 10, 5, 4, 4, { tx: 0.3, tz: 1.2, oz: 1.5 });
    M.set('#a8a8a0', 'windows'); M.box(0, 2, -4, 4, 3.5, 4, { top: ['#666', 'plate'] });
    M.set('#333', 'rust'); M.cyl(0, 5.5, -4.5, 0.9, 0.8, 2.5, 8);
    M.jit = 0; M.pop();
  };
  const glasshouse = (x, z, rot) => {
    const M = at(x, z); M.push(x, SEA_Y - 1, z, rot); M.jit = 0.1;
    M.set('#5a5a48', 'concrete'); M.box(0, 0, 0, 10, 3.5, 14);
    M.set('#b8b8a8', 'noise');
    for (let k = -6; k <= 6; k += 3) for (let i = 0; i < 6; i++) { const a0 = (i / 6) * Math.PI, a1 = ((i + 1) / 6) * Math.PI; if (r() < 0.15) continue; M.rod([Math.cos(a0) * 4.6, 3.5 + Math.sin(a0) * 5, k], [Math.cos(a1) * 4.6, 3.5 + Math.sin(a1) * 5, k], 0.12, 0.12, 3); }
    for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; M.rod([Math.cos(a) * 4.6, 3.5 + Math.sin(a) * 5, -6], [Math.cos(a) * 4.6, 3.5 + Math.sin(a) * 5, 6], 0.08, 0.08, 3); }
    M.set('#4e6e3c', 'leaves'); M.jit = 0.35; for (let i = 0; i < 8; i++) M.ball((r() - 0.5) * 6, 4.5 + r(), (r() - 0.5) * 11, 1.8, 1.6, 1.8, 6, 4, 0.5);
    M.jit = 0; M.set('#d0ff90', 'white', 1); for (let i = 0; i < 5; i++) M.box((r() - 0.5) * 6, 6.5, (r() - 0.5) * 10, 0.25, 0.25, 0.25);
    M.pop();
  };
  const spire = (x, z, h, s) => {
    const M = at(x, z); M.push(x, SEA_Y - 1, z, r() * 3, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2); M.jit = 0.25;
    M.set('#241c22', 'dark'); M.cyl(0, 0, 0, s, s * 0.6, h * 0.6, 5); M.cyl(0, h * 0.6, 0, s * 0.6, 0, h * 0.4, 5);
    M.jit = 0; M.set('#ff2018', 'white', 1); M.ring(0, h * 0.6, 0, s * 0.63, 0.15, 0.25, 5);
    M.pop();
  };
  const stack = (x, z, h) => { // sunken hab block
    const M = at(x, z); M.push(x, SEA_Y - 1, z, (r() - 0.5) * 0.6, (r() - 0.5) * 0.12, (r() - 0.5) * 0.12);
    const w = 5 + r() * 4;
    M.set('#8a8e96', 'windows'); M.uvs = 0.12; M.box(0, 0, 0, w, h, w, { fit: false, top: ['#3a3e44', 'concrete'] }); M.uvs = 0.5;
    M.set('#44484e', 'rust'); M.box(1, h, 1, 2, 1.2, 2); M.rod([-1, h, -1], [-1, h + 5, -1], 0.08, 0.04, 3);
    M.set('#ff2010', 'white', 1); M.box(-1, h + 5, -1, 0.3, 0.3, 0.3);
    M.pop();
  };

  const placed = [...world.beacons.map(b => [b.x, b.z, 14]), [38, 62, 30], [240, 62, 27], [150, 28, 28], [150, 106, 8]];
  const tryPlace = (x, z, rad, fn) => {
    if (!clearOfLand(x, z, rad)) return false;
    // keep tall things from hiding the floor north of them
    for (let d = 0; d < 16; d += 2) for (let o = -rad; o <= rad; o += 2) if (isLand(C(Math.floor(x + o), Math.floor(z - rad - d)))) return false;
    if (placed.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + rad)) return false;
    placed.push([x, z, rad]); fn(); return true;
  };
  for (let n = 0; n < 900; n++) {
    const x = -10 + r() * (W + 20), z = -10 + r() * (H + 20);
    if (clearOfLand(x, z, 22)) continue; // stay near the islands
    const g = nearestReg(x, z), k = r();
    if (g === 2) tryPlace(x, z, 7, () => (k < 0.3 ? crane(x, z, r() * 3, 0.8) : k < 0.5 ? dome(x, z, 0.8) : k < 0.75 ? hulk(x, z, r() * 3, 0.8) : mast(x, z, 16 + r() * 10)));
    else if (g === 3) tryPlace(x, z, 8, () => (k < 0.5 ? glasshouse(x, z, r() * 3) : k < 0.75 ? mast(x, z, 14 + r() * 8) : stack(x, z, 8 + r() * 8)));
    else if (g === 4) tryPlace(x, z, 4, () => spire(x, z, 10 + r() * 16, 1.5 + r() * 1.5));
    else tryPlace(x, z, 6, () => (k < 0.5 ? stack(x, z, 8 + r() * 10) : k < 0.8 ? mast(x, z, 14 + r() * 8) : dome(x, z, 0.7)));
  }
  // low flotsam, rocks and channel buoys
  for (let n = 0; n < 700; n++) {
    const x = r() * W, z = r() * H;
    if (!clearOfLand(x, z, 3.5) || clearOfLand(x, z, 12)) continue;
    if (placed.some(([a, b, c]) => Math.hypot(a - x, b - z) < c)) continue;
    // never clutter a dash gap
    let gap = false;
    for (const [ox, oz] of [[1, 0], [0, 1]]) { let A = false, B = false; for (let d = 1; d < 9; d++) { if (isLand(C(Math.floor(x + ox * d), Math.floor(z + oz * d)))) A = true; if (isLand(C(Math.floor(x - ox * d), Math.floor(z - oz * d)))) B = true; } if (A && B) gap = true; }
    if (gap) continue;
    const g = nearestReg(x, z), M = at(x, z), k = r();
    placed.push([x, z, 5]);
    M.push(x, SEA_Y - 0.3, z, r() * 6.28);
    if (k < 0.4) { M.jit = 0.3; M.set(g === 4 ? '#2a2026' : g === 3 ? '#4a4c3c' : '#4a5058', 'rock'); const s = 0.8 + r() * 1.6; M.ball(0, 0, 0, s * 1.3, s, s, 6, 4, 0.6); M.ball(s, -0.2, s * 0.5, s * 0.7, s * 0.6, s * 0.7, 5, 3, 0.5); }
    else if (k < 0.6) { M.set(g === 4 ? '#551018' : '#a83228', 'rust'); M.cyl(0, 0, 0, 0.6, 0.4, 0.9, 6); M.cyl(0, 0.9, 0, 0.15, 0.1, 1.2, 4); M.set(r() < 0.5 ? '#ff3020' : '#40ffa0', 'white', 1); M.box(0, 2.1, 0, 0.3, 0.3, 0.3); }
    else if (k < 0.8) { M.set('#3e3a36', 'bark'); for (let i = 0; i < 3; i++) M.cyl(i * 0.9 - 0.9, -0.5, (i % 2) * 0.7, 0.22, 0.18, 1.2 + r() * 1.6, 5); }
    else if (g === 3) { M.set('#5d7a40', 'leaves'); for (let i = 0; i < 5; i++) M.cyl((r() - 0.5) * 3, 0.45, (r() - 0.5) * 3, 0.5, 0.5, 0.03, 6); M.extra = 0; }
    else { M.push(0, 0.2, 0, 0, 0.3, 0.2); M.set(r.pick(['#8a3b2a', '#3d5a73', '#6e6e72']), g === 4 ? 'dark' : 'container'); M.box(0, -1, 0, 4, 2, 2); M.pop(); }
    M.jit = 0; M.pop();
  }
}

// ------------------------------------------------------------------ light bake
function bake(R, extra = []) {
  const S = 2, w = W * S, h = H * S;
  const acc = new Float32Array(w * h * 3);
  const occ = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) occ[k] = world.cell[k] === SOLID ? 2 : world.cell[k] === LOW ? 1 : 0;
  for (const l of [...world.lights, ...extra]) {
    const rad = l.r * 1.1, I = l.i * 0.7;
    const x0 = Math.max(0, Math.floor((l.x - rad) * S)), x1 = Math.min(w - 1, Math.ceil((l.x + rad) * S));
    const z0 = Math.max(0, Math.floor((l.z - rad) * S)), z1 = Math.min(h - 1, Math.ceil((l.z + rad) * S));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const x = (i + 0.5) / S, z = (j + 0.5) / S, dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz);
      if (d >= rad) continue;
      let k = 1 - d / rad; k = k * k * (0.6 + 0.4 * k) * 1.5;
      // soft occlusion march
      const steps = Math.floor(d / 0.7); let vis = 1;
      const self = occ[Math.floor(z) * W + Math.floor(x)];
      for (let s = 1; s < steps; s++) {
        const t = s / steps, o = occ[Math.floor(l.z + dz * t) * W + Math.floor(l.x + dx * t)];
        if (o === 2 && !(self && t > 0.8)) { vis *= 0.55; if (vis < 0.15) break; } else if (o === 1) vis *= 0.93;
      }
      const q = (j * w + i) * 3; k *= I * vis;
      acc[q] += l.color[0] * k; acc[q + 1] += l.color[1] * k; acc[q + 2] += l.color[2] * k;
    }
  }
  const px = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const q = j * w + i, ci = i >> 1, cj = j >> 1;
    let ao = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const o = occ[Math.min(H - 1, Math.max(0, cj + b)) * W + Math.min(W - 1, Math.max(0, ci + a))]; ao += o === 2 ? 1 : o * 0.5; }
    if (occ[cj * W + ci]) ao *= 0.3;
    for (let c = 0; c < 3; c++) { const v = acc[q * 3 + c]; px[q * 4 + c] = Math.min(255, (v / (1 + v * 0.6)) * 0.5 * 255 * 1.25); }
    px[q * 4 + 3] = 255 * Math.max(0, 1 - ao / 7);
  }
  R.lightTex = R.tex2d(w, h, px);
  // shore distance
  const dist = new Float32Array(W * H).fill(99);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (land(i, j)) dist[j * W + i] = 0;
  for (let pass = 0; pass < 2; pass++) {
    const s = pass ? -1 : 1;
    for (let jj = 0; jj < H; jj++) for (let ii = 0; ii < W; ii++) {
      const i = pass ? W - 1 - ii : ii, j = pass ? H - 1 - jj : jj, k = j * W + i;
      const t = (a, b, c) => { if (a >= 0 && b >= 0 && a < W && b < H && dist[b * W + a] + c < dist[k]) dist[k] = dist[b * W + a] + c; };
      t(i - s, j, 1); t(i, j - s, 1); t(i - 1, j - s, 1.41); t(i + 1, j - s, 1.41);
    }
  }
  const sp = new Uint8Array(W * H * 4);
  for (let k = 0; k < W * H; k++) { sp[k * 4] = Math.min(255, (dist[k] / 14) * 255); sp[k * 4 + 1] = dist[k] === 0 ? 255 : 0; sp[k * 4 + 3] = 255; }
  R.shoreTex = R.tex2d(W, H, sp);
  R.worldSize = [W, H];
}

// ------------------------------------------------------------------ title stage
// A lone pier far out at sea, used only behind the title and in capture.
export const STAGE = { x: 150, z: 700, lamps: [[-3.2, -0.8], [3.2, -0.8]] };
export function buildStage(R) {
  const M = new Mesh(), r = rng(1940), { x, z } = STAGE;
  M.push(x, 0, z);
  // pier running north, ending in a round landing
  M.set('#6e5a4c', 'plank'); M.box(0, -0.3, 16, 3.2, 0.3, 28, { fit: false });
  M.set('#5a5560', 'concrete'); M.cyl(0, SEA_Y - 1, 0, 4.2, 4, 2.8, 12, { u: 4 });
  M.set('#8a8490', 'inlay'); annulus(M, 0, 0, 0, 4, 0.01, { polar: true, n: 24 });
  M.set('#a88440', 'noise', 0.1); annulus(M, 0, 0, 3.5, 3.65, 0.02, { n: 36 }); annulus(M, 0, 0, 1.6, 1.7, 0.02, { n: 24 });
  M.set('#3a3434', 'rust');
  for (let k = 6; k < 30; k += 4) for (const s of [-1, 1]) { M.box(1.6 * s, SEA_Y - 1, k, 0.25, 3.9, 0.25); }
  for (const s of [-1, 1]) M.box(1.6 * s, 1.0, 17, 0.08, 0.08, 22);
  // low lanterns at the landing's edge
  for (const [lx, lz] of STAGE.lamps) { M.set('#2e3136', 'rust'); M.cyl(lx, 0, lz, 0.22, 0.14, 0.9, 6); M.cyl(lx, 1.3, lz, 0.24, 0.05, 0.2, 6); M.set('#ffb060', 'white', 1); M.cyl(lx, 0.9, lz, 0.14, 0.16, 0.4, 6); }
  M.set('#3a3e44', 'rust'); for (const a of [0.5, 2.6]) M.cyl(Math.cos(a) * 3.4, 0, Math.sin(a) * 3.4, 0.25, 0.2, 0.6, 6);

  // the drowned skyline
  const far = '#3a3440';
  for (let i = 0; i < 46; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 2.6, d = 90 + r() * 90, px = Math.cos(a) * d, pz = Math.sin(a) * d;
    if (Math.abs(px - 18) < 22) continue; // leave the moon clear
    const h = 6 + r() * r() * 30, w = 5 + r() * 8;
    M.push(px, SEA_Y - 2, pz, Math.atan2(-px, -pz) + (r() - 0.5) * 0.8, (r() - 0.5) * 0.1, (r() - 0.5) * 0.12);
    M.set(far, 'concrete'); M.box(0, 0, 0, w, h, w);
    for (let k = 0; k < 5; k++) if (r() < 0.6) { M.set(r() < 0.7 ? '#c08050' : '#c03020', 'white', 0.7); M.box((r() - 0.5) * w * 0.7, 4 + r() * (h - 6), w / 2 + 0.05, 1.2, 0.8, 0.1); }
    if (r() < 0.4) { M.set(far, 'rust'); M.rod([0, h, 0], [0, h + 10, 0], 0.4, 0.1, 3); M.set('#ff2010', 'white', 1); M.box(0, h + 10, 0, 0.8, 0.8, 0.8); }
    M.pop();
  }
  // the throne spire on the horizon
  M.push(-45, SEA_Y - 2, -170);
  M.set('#2a2430', 'dark');
  for (let i = -3; i <= 3; i++) M.box(i * 7, 0, Math.abs(i) * 2, 7, 40 + (3 - Math.abs(i)) * 14, 7, { tx: 0.08, tz: 0.08 });
  M.set('#ff2018', 'white', 1); for (let i = -2; i <= 2; i++) M.box(i * 7, 10, 3.6 + Math.abs(i) * 2, 0.8, 16 + (2 - Math.abs(i)) * 8, 0.5, { oz: -0.8 });
  M.push(0, 70, 0, 0, Math.PI / 2); M.set('#ff5040', 'white', 0.8); M.ring(0, 0, 0, 22, 1.2, 1.2, 32); M.pop();
  M.pop();
  // a lighthouse to the east and masts nearer by
  M.push(70, SEA_Y - 2, -110);
  for (let i = 0; i < 6; i++) { M.set(i % 2 ? '#6a2a28' : '#8a8490', 'concrete'); M.cyl(0, i * 6, 0, 6 - i * 0.5, 5.5 - i * 0.5, 6, 10); }
  M.set('#2a2e34', 'rust'); M.cyl(0, 36, 0, 5, 5, 1, 10); M.cyl(0, 42, 0, 4, 0, 5, 10);
  M.set('#ffc070', 'white', 1); M.cyl(0, 37, 0, 3, 3, 5, 10);
  M.pop();
  for (const [px, pz, h] of [[-16, -22, 14], [22, -40, 18], [-30, -50, 22], [-9, -40, 10]]) {
    M.push(px, SEA_Y - 1, pz, r() * 3, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2);
    M.set('#4a4a54', 'rust');
    for (let i = 0; i < 3; i++) { const a = i * 2.094; M.rod([Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4], [0, h, 0], 0.12, 0.05, 3); }
    for (let y = 3; y < h; y += 3) M.ring(0, y, 0, 1.4 * (1 - y / h), 0.1, 0.12, 3);
    M.set('#ff2010', 'white', 1); M.box(0, h, 0, 0.35, 0.35, 0.35);
    M.pop();
  }
  M.pop();
  return R.mesh(M.data());
}
