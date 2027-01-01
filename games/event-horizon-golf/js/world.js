// Builds the static scenery for one hole.
import { Builder, MAT, sphere, lathe, cyl, box, torus, tube, noise3, contours, resample, xf } from './geo.js';
import { rng, hex } from './gl.js';
import { shapeDist, islandAt, surfaceAt } from './physics.js';

const lin = h => hex(h).map(v => v * v);
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// Course-wide surface map. R: edge distance, G: green, B: sand, A: ice.
export function surfaceMap(c, texel = 4) {
  const pad = 40;
  const x0 = -c.hw - pad, y0 = -c.hh - pad, w = c.w + pad * 2, h = c.h + pad * 2;
  const W = Math.ceil(w / texel), H = Math.ceil(h / texel);
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) data[i * 4] = 255;
  const chan = { green: 1, sand: 2, ice: 3 };
  for (const isl of c.islands) {
    const [bx0, by0, bx1, by1] = isl.box;
    const i0 = Math.max(0, Math.floor((bx0 - 32 - x0) / texel)), i1 = Math.min(W - 1, Math.ceil((bx1 + 32 - x0) / texel));
    const j0 = Math.max(0, Math.floor((by0 - 32 - y0) / texel)), j1 = Math.min(H - 1, Math.ceil((by1 + 32 - y0) / texel));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * texel, y = y0 + (j + 0.5) * texel;
      const d = shapeDist(isl.shape, x, y);
      const o = (j * W + i) * 4;
      const enc = Math.max(0, Math.min(255, Math.round(128 + d * 4)));
      if (enc >= data[o] && data[o] !== 255) continue;
      if (enc > data[o]) continue;
      data[o] = enc;
      const wts = [0, 0, 0, 0];
      if (chan[isl.surface]) wts[chan[isl.surface]] = 1;
      for (const p of isl.patches) {
        const pd = shapeDist(p.shape, x, y);
        const k = Math.max(0, Math.min(1, 0.5 - pd / 6));
        if (k <= 0) continue;
        for (let q = 1; q < 4; q++) wts[q] *= 1 - k;
        if (chan[p.surface]) wts[chan[p.surface]] += k;
      }
      data[o + 1] = wts[1] * 255; data[o + 2] = wts[2] * 255; data[o + 3] = wts[3] * 255;
    }
  }
  return { data, W, H, rect: [x0, y0, W * texel, H * texel] };
}

// Field map: R = dust, G = drift. 128 marks each boundary.
export function hazeMap(c, texel = 8) {
  const W = Math.ceil(c.w / texel), H = Math.ceil(c.h / texel);
  const data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = -c.hw + ((i + 0.5) / W) * c.w, y = -c.hh + ((j + 0.5) / H) * c.h, o = (j * W + i) * 4;
    let d = 1e9;
    for (const z of c.dust) if (x > z.box[0] - 70 && x < z.box[2] + 70 && y > z.box[1] - 70 && y < z.box[3] + 70) d = Math.min(d, shapeDist(z.shape, x, y));
    data[o] = Math.max(0, Math.min(255, Math.round(128 - d * 2)));
    const edge = Math.max(Math.abs(x) - c.hw, Math.abs(y) - c.hh);
    const f = c.drift ? Math.max(shapeDist(c.drift, x, y), edge) : edge;
    data[o + 1] = Math.max(0, Math.min(255, Math.round(128 - f)));
  }
  return { data, W, H };
}

function capMesh(b, field, box, cell, z, col) {
  // Filled marching squares.
  const [x0, y0, x1, y1] = box;
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  const W = nx + 1, f = new Float32Array(W * (ny + 1)), id = new Int32Array(W * (ny + 1)).fill(-1);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) f[j * W + i] = field(x0 + i * cell, y0 + j * cell);
  const gv = (i, j) => {
    const k = j * W + i;
    if (id[k] < 0) id[k] = b.vert(x0 + i * cell, y0 + j * cell, z, 0, 0, 1, col, 0, MAT.turf);
    return id[k];
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cs = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const vs = cs.map(([a, q]) => f[q * W + a]);
    const inside = vs.filter(v => v < 0).length;
    if (!inside) continue;
    if (inside === 4) { b.quad(gv(i, j), gv(i + 1, j), gv(i + 1, j + 1), gv(i, j + 1)); continue; }
    const poly = [];
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4, va = vs[k], vb = vs[k2];
      if (va < 0) poly.push(gv(...cs[k]));
      if ((va < 0) !== (vb < 0)) {
        const t = va / (va - vb);
        const x = x0 + (cs[k][0] + (cs[k2][0] - cs[k][0]) * t) * cell, y = y0 + (cs[k][1] + (cs[k2][1] - cs[k][1]) * t) * cell;
        poly.push(b.vert(x, y, z, 0, 0, 1, col, 0, MAT.turf));
      }
    }
    for (let k = 1; k < poly.length - 1; k++) b.tri(poly[0], poly[k], poly[k + 1]);
  }
}

function island(b, c, isl, T, seed, deco) {
  const R = rng(seed), N = noise3(seed);
  const field = (x, y) => shapeDist(isl.shape, x, y);
  const [x0, y0, x1, y1] = isl.box;
  const size = Math.max(...isl.shape.map(s => s[4]));
  capMesh(b, field, [x0 - 8, y0 - 8, x1 + 8, y1 + 8], 10, 0, [1, 1, 1]);
  const loops = contours(field, x0 - 8, y0 - 8, x1 + 8, y1 + 8, 6).map(l => resample(l, 9));
  const fringe = lin(T.fringe), soil = lin(T.soil), rock = lin(T.rock), rock2 = lin(T.rock2), glow = lin(T.glow);
  const depth = Math.min(190, 50 + size * 1.15);

  // Deepest interior point, used to gather the root.
  let cx = 0, cy = 0, best = 0;
  for (let x = x0; x <= x1; x += 10) for (let y = y0; y <= y1; y += 10) { const d = field(x, y); if (d < best) { best = d; cx = x; cy = y; } }

  for (const loop of loops) {
    const n = loop.length;
    const nor = loop.map((p, i) => {
      const a = loop[(i - 1 + n) % n], q = loop[(i + 1) % n];
      const tx = q[0] - a[0], ty = q[1] - a[1], l = Math.hypot(tx, ty) || 1;
      return [ty / l, -tx / l];
    });
    // Inward direction that follows the field for the deep root.
    const inward = loop.map((p, i) => {
      // walk down the gradient to the medial axis
      let x = p[0], y = p[1];
      for (let s = 0; s < 40; s++) {
        const e = 2, gx = field(x + e, y) - field(x - e, y), gy = field(x, y + e) - field(x, y - e), gl = Math.hypot(gx, gy);
        if (gl < 0.3) break;
        const st = Math.min(6, size / 8);
        const nx2 = x - (gx / gl) * st, ny2 = y - (gy / gl) * st;
        if (field(nx2, ny2) > field(x, y) - 0.2) break;
        x = nx2; y = ny2;
      }
      return [x, y];
    });
    // smooth the medial targets
    let sm = inward;
    for (let it = 0; it < 6; it++) sm = sm.map((p, i) => {
      const a = sm[(i - 1 + n) % n], q = sm[(i + 1) % n];
      return [(a[0] + p[0] * 2 + q[0]) / 4, (a[1] + p[1] * 2 + q[1]) / 4];
    });

    // profile rings: [outset, z, gather 0..1, colour, rough]
    const rings = [
      [0, 0, 0, mulc(fringe, 1.25), 0],
      [3.5, -2.5, 0, fringe, 0],
      [4, -7, 0, mulc(fringe, 0.7), 0.5],
      [1.5, -10, 0, soil, 1],
      [1, -20, 0.02, mixc(soil, rock, 0.5), 3],
      [0, -30, 0.08, rock, 6],
      [0, -depth * 0.32, 0.25, mixc(rock, rock2, 0.4), 10],
      [0, -depth * 0.52, 0.48, mixc(rock, rock2, 0.7), 12],
      [0, -depth * 0.72, 0.7, rock2, 10],
      [0, -depth * 0.9, 0.88, mulc(rock2, 0.8), 6],
      [0, -depth, 1.0, mulc(rock2, 0.7), 0],
    ];
    const grid = rings.map(([out, z, g, col, rough], ri) => loop.map((p, i) => {
      const tgt = [sm[i][0] + (cx - sm[i][0]) * g * 0.6, sm[i][1] + (cy - sm[i][1]) * g * 0.6];
      let x = p[0] + (tgt[0] - p[0]) * g + nor[i][0] * out, y = p[1] + (tgt[1] - p[1]) * g + nor[i][1] * out;
      const nz = N(x * 0.045, y * 0.045, ri * 0.7);
      x += nor[i][0] * nz * rough; y += nor[i][1] * nz * rough;
      const zz = z + (ri > 3 ? N(x * 0.03, y * 0.03, 9 + ri) * rough * 1.4 : ri === 3 ? nz * 3 : 0);
      return [x, y, zz];
    }));
    for (let ri = 0; ri < rings.length - 1; ri++) {
      for (let i = 0; i < n; i++) {
        const i2 = (i + 1) % n;
        const a = grid[ri][i], bb = grid[ri][i2], cc = grid[ri + 1][i2], d = grid[ri + 1][i];
        const v = ri < 3 ? 1 : 0.82 + R() * 0.36;
        const col = mulc(rings[ri + 1][3], v);
        const top = mulc(rings[ri][3], ri < 3 ? 1 : v);
        if (ri < 3) {
          const k = b.vert(...a, nor[i][0], nor[i][1], 0.5, top, 0, MAT.plain);
          b.vert(...d, nor[i][0], nor[i][1], 0, col); b.vert(...cc, nor[i2][0], nor[i2][1], 0, col); b.vert(...bb, nor[i2][0], nor[i2][1], 0.5, top);
          b.quad(k, k + 1, k + 2, k + 3);
        } else {
          b.flat(a, d, cc, col, 0, MAT.rock);
          b.flat(a, cc, bb, mulc(col, 0.94), 0, MAT.rock);
        }
      }
    }
    // glowing seam under the lip: the club's anti-grav trim
    const seam = loop.map((p, i) => [p[0] + nor[i][0] * 2.6, p[1] + nor[i][1] * 2.6, -12.5]);
    tube(b, seam.filter((_, i) => i % 2 === 0), 1.3, glow, { seg: 4, e: 1.6, mat: MAT.glow, closed: true });

    if (isl.rail) {
      const rail = loop.map((p, i) => [p[0] + nor[i][0] * 3, p[1] + nor[i][1] * 3, 5]);
      tube(b, rail, 4.5, lin(0xf2ead8), { seg: 8, closed: true, mat: MAT.plain });
      tube(b, rail.map(p => [p[0], p[1], 9.6]), 1.4, glow, { seg: 4, e: 1.5, mat: MAT.glow, closed: true });
    }

    // hanging crystals and roots
    const count = Math.floor(n / 9);
    for (let k = 0; k < count; k++) {
      const i = Math.floor(R() * n), ri = 5 + Math.floor(R() * 4);
      const p = grid[ri][i];
      const len = 14 + R() * 30;
      b.at(p[0], p[1], p[2] + 4, R() * 6, 1, Math.PI + (R() - 0.5) * 0.9, (R() - 0.5) * 0.9);
      if (R() < 0.55) lathe(b, [[5 + R() * 3, 0], [4, len * 0.6], [0, len]], lin(T.crystal), { seg: 5, smooth: false, e: 0.9, mat: MAT.crystal });
      else lathe(b, [[9, -4], [6, len * 0.5], [0, len * 1.5]], rock2, { seg: 5, smooth: false, mat: MAT.rock });
      b.pop();
    }
    // floating crumbs
    for (let k = 0; k < Math.min(7, n / 10); k++) {
      const i = Math.floor(R() * n), p = loop[i], o = 14 + R() * 40;
      deco.push({ x: p[0] + nor[i][0] * o, y: p[1] + nor[i][1] * o, z: -30 - R() * 70, s: 3 + R() * 7 });
    }
  }
  return { loops, cx, cy, depth };
}

// ---- props ----
export function tree(b, R, T, kind, s = 1) {
  const leaf = lin(T.leaf[Math.floor(R() * T.leaf.length)]), trunk = lin(T.trunk);
  if (kind === 0) { // round storybook tree
    cyl(b, 2.6 * s, 1.6 * s, 16 * s, trunk, { seg: 6, open: true });
    const blobs = [[0, 0, 24, 12], [7, 3, 19, 8], [-6, -4, 20, 8.5], [1, 5, 31, 8]];
    for (const [x, y, z, r] of blobs) {
      b.at(x * s, y * s, z * s);
      const col = mulc(leaf, 0.85 + R() * 0.3);
      sphere(b, r * s, (u, v) => mulc(col, 0.55 + v * 0.7), { seg: 9, rings: 6, mat: MAT.foliage });
      b.pop();
    }
  } else if (kind === 1) { // tiered conifer
    cyl(b, 2.4 * s, 1.8 * s, 10 * s, trunk, { seg: 6, open: true });
    for (let k = 0; k < 3; k++) {
      b.at(0, 0, (8 + k * 10) * s, k);
      lathe(b, [[0, 0], [(13 - k * 3) * s, 1], [0, 18 * s]], [mulc(leaf, 0.5), mulc(leaf, 0.8 + k * 0.15)], { seg: 8, smooth: false, mat: MAT.foliage });
      b.pop();
    }
  } else if (kind === 2) { // glow mushroom
    cyl(b, 2.2 * s, 1.5 * s, 18 * s, lin(0xe8dcc8), { seg: 6, open: true });
    b.at(0, 0, 17 * s, 0, [1, 1, 0.6]);
    sphere(b, 12 * s, leaf, { seg: 10, rings: 5, z0: 0, z1: 1, e: 0.25, mat: MAT.foliage });
    lathe(b, [[0, 0], [12 * s, 0]], lin(T.glow), { seg: 10, e: 1.2, mat: MAT.glow });
    b.pop();
  } else { // crystal cluster
    for (let k = 0; k < 4; k++) {
      const h = (14 + R() * 22) * s;
      b.at((R() - 0.5) * 8 * s, (R() - 0.5) * 8 * s, -2, R() * 6, 1, (R() - 0.5) * 0.9, (R() - 0.5) * 0.9);
      lathe(b, [[4 * s, 0], [3.4 * s, h * 0.7], [0, h]], lin(T.crystal), { seg: 5, smooth: false, e: 0.7, mat: MAT.crystal });
      b.pop();
    }
  }
}

function tuft(b, R, T) {
  const g = lin(T.fringe);
  for (let k = 0; k < 5; k++) {
    const a = R() * 6.28, h = 5 + R() * 6, x = Math.cos(a) * 2, y = Math.sin(a) * 2;
    const px = -Math.sin(a) * 1.6, py = Math.cos(a) * 1.6;
    const i = b.vert(x - px, y - py, 0, 0, 0, 1, mulc(g, 0.6), 0, MAT.foliage);
    b.vert(x + px, y + py, 0, 0, 0, 1, mulc(g, 0.6), 0, MAT.foliage);
    b.vert(x + Math.cos(a) * 4, y + Math.sin(a) * 4, h, 0, 0, 1, mulc(lin(T.green), 0.9), 0, MAT.foliage);
    b.tri(i, i + 1, i + 2);
  }
  if (R() < 0.3) { b.at(0, 0, 8); sphere(b, 1.8, lin(R() < 0.5 ? 0xfff0a0 : 0xffa0c0), { seg: 5, rings: 3, e: 0.5 }); b.pop(); }
}

function shrub(b, R, T, s) {
  const leaf = mulc(lin(T.leaf[0]), 0.7 + R() * 0.3);
  for (let k = 0; k < 3; k++) {
    b.at((R() - 0.5) * 9 * s, (R() - 0.5) * 9 * s, 3 * s);
    sphere(b, (4 + R() * 3) * s, (u, v) => mulc(leaf, 0.5 + v * 0.7), { seg: 7, rings: 4, mat: MAT.foliage });
    b.pop();
  }
  if (R() < 0.6) for (let k = 0; k < 4; k++) {
    b.at((R() - 0.5) * 12 * s, (R() - 0.5) * 12 * s, 8 * s);
    sphere(b, 1.5 * s, lin(R() < 0.5 ? 0xfff0a0 : 0xff9ab0), { seg: 5, rings: 3, e: 0.6 });
    b.pop();
  }
}

export function asteroid(b, r, seed, T, detail = 1) {
  const N = noise3(seed), R = rng(seed);
  const base = mixc(lin(T.rock), lin(0x9a8474), 0.55);
  const craters = Array.from({ length: 5 }, () => { const a = R() * 6.28, z = R() * 2 - 1, q = Math.sqrt(1 - z * z); return [q * Math.cos(a), q * Math.sin(a), z, 0.75 + R() * 0.15]; });
  const bump = (x, y, z) => {
    let k = 1 + N(x * 1.3 + 5, y * 1.3, z * 1.3) * 0.28 + N(x * 3.1, y * 3.1 + 3, z * 3.1) * 0.1;
    for (const c of craters) { const d = x * c[0] + y * c[1] + z * c[2]; if (d > c[3]) k -= (d - c[3]) * 1.3; }
    return k;
  };
  sphere(b, r, () => mulc(base, 0.75 + R() * 0.45), { seg: Math.round(14 * detail), rings: Math.round(10 * detail), bump, flatShade: true, mat: MAT.rock });
}

// Group wall segments that share endpoints into chains.
function chains(walls) {
  const out = [];
  for (const w of walls) {
    const last = out[out.length - 1], e = last?.segs[last.segs.length - 1];
    if (last && last.kind === w.kind && Math.hypot(e[2] - w.c[0], e[3] - w.c[1]) < 2) last.segs.push(w.c);
    else out.push({ kind: w.kind, segs: [w.c] });
  }
  return out;
}

function wall(b, ch, T, seed) {
  const R = rng(seed), segs = ch.segs, r = segs[0][4];
  const pts = [[segs[0][0], segs[0][1]], ...segs.map(s => [s[2], s[3]])];
  const lens = segs.map(s => Math.hypot(s[2] - s[0], s[3] - s[1])), L = lens.reduce((a, v) => a + v, 0);
  const along = d => { let i = 0; while (i < segs.length - 1 && d > lens[i]) d -= lens[i++]; const s = segs[i], t = lens[i] ? Math.min(1, d / lens[i]) : 0; return [s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t, Math.atan2(s[3] - s[1], s[2] - s[0])]; };

  if (ch.kind === 'rock') {
    // A reef of basalt crags.
    const n = Math.max(1, Math.round(L / (r * 1.5)));
    const base = mixc(lin(T.rock), lin(0x6d6470), 0.5);
    for (let i = 0; i <= n; i++) {
      const [x, y] = along((L * i) / n);
      const end = Math.min(1, 0.6 + Math.min(i, n - i) * 0.2);
      const s = r * (1.05 + R() * 0.35), h = (20 + R() * 32) * end, col = mulc(base, 0.7 + R() * 0.5);
      b.at(x + (R() - 0.5) * 6, y + (R() - 0.5) * 6, -6, R() * 6, 1, (R() - 0.5) * 0.25, (R() - 0.5) * 0.25);
      lathe(b, [[0, -h * 1.8 - 20], [s * 0.7, -h * 0.6], [s * 1.15, 0], [s, h * 0.45], [s * 0.6, h * 0.85], [s * 0.15, h]],
        [mulc(col, 0.5), mulc(col, 0.7), col, mulc(col, 1.15), mulc(col, 1.4)], { seg: 6, smooth: false, mat: MAT.rock, phase: R() });
      b.pop();
      if (R() < 0.28) { b.at(x, y, h * 0.5, R() * 6, 1, (R() - 0.5) * 1.2, 0.5); lathe(b, [[5, 0], [4, 14], [0, 24 + R() * 14]], lin(T.crystal), { seg: 5, smooth: false, e: 0.8, mat: MAT.crystal }); b.pop(); }
    }
    return;
  }
  const bumper = ch.kind === 'bumper';
  const body = bumper ? lin(0x3a2a5a) : lin(0x8d88a8), dark = bumper ? lin(0x1e1836) : lin(0x2c2944);
  const glow = bumper ? lin(0xff4fd8) : lin(T.glow);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), m = r + 6;
  const field = (x, y) => shapeDist(segs, x, y);
  const loops = contours(field, Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m, 4).map(l => resample(l, 7));
  const H = 16;
  const spine = p => {
    let best = null, bd = 1e9;
    for (const s of segs) {
      const ex = s[2] - s[0], ey = s[3] - s[1], l2 = ex * ex + ey * ey || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - s[0]) * ex + (p[1] - s[1]) * ey) / l2));
      const q = [s[0] + ex * t, s[1] + ey * t], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  };
  for (const loop of loops) {
    const n = loop.length;
    const prof = [[-8, -30, dark, 0], [-1, -12, dark, 0], [0, -6, mulc(body, 0.6), 0], [0.6, 2, glow, 1.6], [0.6, 6, glow, 1.6], [0, 7, body, 0], [0, H - 3, body, 0], [-3, H, mulc(body, 1.1), 0]];
    const nor = loop.map((p, i) => { const a = loop[(i - 1 + n) % n], q = loop[(i + 1) % n]; const tx = q[0] - a[0], ty = q[1] - a[1], l = Math.hypot(tx, ty) || 1; return [ty / l, -tx / l]; });
    for (let k = 0; k < prof.length - 1; k++) {
      const [o0, z0] = prof[k], [o1, z1, col, e] = prof[k + 1];
      const slope = (o0 - o1) / Math.max(1, z1 - z0), base = b.n;
      for (let i = 0; i <= n; i++) {
        const p = loop[i % n], q = nor[i % n];
        b.vert(p[0] + q[0] * o0, p[1] + q[1] * o0, z0, q[0], q[1], slope, col, e, e ? MAT.glow : MAT.metal);
        b.vert(p[0] + q[0] * o1, p[1] + q[1] * o1, z1, q[0], q[1], slope, col, e, e ? MAT.glow : MAT.metal);
      }
      for (let i = 0; i < n; i++) { const a = base + i * 2; b.quad(a, a + 2, a + 3, a + 1); }
    }
    const topc = mulc(dark, 1.5), sp = loop.map(spine);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, p = loop[i], q = loop[j];
      const k = b.vert(p[0] - nor[i][0] * 3, p[1] - nor[i][1] * 3, H, 0, 0, 1, topc, 0, MAT.metal);
      b.vert(q[0] - nor[j][0] * 3, q[1] - nor[j][1] * 3, H, 0, 0, 1, topc, 0, MAT.metal);
      b.vert(sp[j][0], sp[j][1], H, 0, 0, 1, topc, 0, MAT.metal); b.vert(sp[i][0], sp[i][1], H, 0, 0, 1, topc, 0, MAT.metal);
      b.quad(k, k + 1, k + 2, k + 3);
    }
  }
  const studs = Math.max(1, Math.round(L / 70));
  for (let i = 0; i <= studs; i++) {
    const [x, y, ang] = along((L * i) / studs);
    b.at(x, y, H, ang);
    if (i === 0 || i === studs) {
      b.at(0, 0, -40);
      lathe(b, [[0, -30], [r * 0.8, 0], [r * 1.4, 30], [r * 1.4, 60], [r * 1.05, 68], [0, 70]], [dark, dark, body, dark, body], { seg: 8, smooth: false, mat: MAT.metal });
      b.at(0, 0, 70); sphere(b, r * 0.55, glow, { seg: 10, rings: 6, e: 1.8, mat: MAT.glow }); b.pop();
      b.pop();
    } else { b.at(0, 0, 1); box(b, 26, r * 0.45, 2, glow, 0.8, MAT.glow); b.pop(); }
    b.pop();
  }
}

export function buildWorld(c, T, seed = 1) {
  const b = new Builder();
  const R = rng(seed * 977 + 13);
  const deco = [], lamps = [];
  const info = c.islands.map((isl, i) => island(b, c, isl, T, seed * 101 + i, deco));
  chains(c.walls).forEach((w, i) => wall(b, w, T, seed * 7 + i));

  // Tee box: mat and markers.
  const ta = Math.atan2(c.cup.y - c.tee.y, c.cup.x - c.tee.x);
  for (const s of [-1, 1]) {
    const x = c.tee.x + Math.cos(ta) * 12 - Math.sin(ta) * 20 * s, y = c.tee.y + Math.sin(ta) * 12 + Math.cos(ta) * 20 * s;
    if (islandAt(c, x, y) < 0) continue;
    b.at(x, y, 0);
    cyl(b, 1.2, 1.2, 4, lin(0xffffff), { seg: 6 });
    b.at(0, 0, 6); sphere(b, 3.6, lin(s < 0 ? 0xff5a4a : 0x4ab8ff), { seg: 10, rings: 6, e: 0.35 }); b.pop();
    b.pop();
  }


  // Groves sit on rocky shoulders just outside the rim, so the turf stays clear.
  const shoulders = [];
  const clear = (x, y, r) => {
    if (Math.abs(x) > c.hw + 60 || Math.abs(y) > c.hh + 60) return false;
    for (const o of c.islands) if (shapeDist(o.shape, x, y) < r) return false;
    for (const w of c.walls) if (shapeDist([w.c], x, y) < r + 20) return false;
    for (const o of c.bodies) if (Math.hypot(x - (o.orbit ? 1e5 : o.x), y - o.y) < o.r * (o.kind === 'hole' ? 3.2 : 1.6) + r) return false;
    for (const o of [...c.rocks, ...c.bodies]) {
      if (o.orbit) { if (Math.abs(Math.hypot(x - o.orbit.cx, y - o.orbit.cy) - o.orbit.radius) < o.r + r + 10) return false; }
      else if (Math.hypot(x - o.x, y - o.y) < o.r + r + 10) return false;
    }
    for (const p of c.portals) if (Math.hypot(x - p.ax, y - p.ay) < 90 || Math.hypot(x - p.bx, y - p.by) < 90) return false;
    for (const g of [...c.gates, ...c.motes, ...(c.comet ? [c.comet] : [])]) if (Math.hypot(x - g.x, y - g.y) < 70) return false;
    for (const s of shoulders) if (Math.hypot(x - s.x, y - s.y) < s.r + r + 6) return false;
    return true;
  };
  const kinds = c.def.flora || [0, 1, 0, 3];
  c.islands.forEach((isl, ii) => {
    if (isl.bare) return;
    const icy = isl.surface === 'ice';
    for (const loop of info[ii].loops) {
      const n = loop.length;
      // Prefer the side facing away from the middle of the course.
      let cx = 0, cy = 0; for (const p of loop) { cx += p[0] / n; cy += p[1] / n; }
      const other = ii === c.cupIsland ? c.tee : c.cup;
      let ax = cx - other.x, ay = cy - other.y; const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
      const want = Math.max(1, Math.min(4, Math.round(n / 22)));
      const order = loop.map((p, i) => ({ i, p, k: ((p[0] - cx) * ax + (p[1] - cy) * ay) / (Math.hypot(p[0] - cx, p[1] - cy) || 1) + R() * 0.9 })).sort((u, v) => v.k - u.k);
      let made = 0;
      for (const { p } of order) {
        if (made >= want) break;
        const e = 2, gx = shapeDist(isl.shape, p[0] + e, p[1]) - shapeDist(isl.shape, p[0] - e, p[1]), gy = shapeDist(isl.shape, p[0], p[1] + e) - shapeDist(isl.shape, p[0], p[1] - e);
        const gl = Math.hypot(gx, gy) || 1, nx = gx / gl, ny = gy / gl;
        const r = 16 + R() * 14;
        const x = p[0] + nx * (r + 4), y = p[1] + ny * (r + 4);
        if (!clear(x, y, r)) continue;
        if (shoulders.some(s => Math.hypot(s.x - x, s.y - y) < 70)) continue;
        shoulders.push({ x, y, r }); made++;
        const z = -16 - R() * 10;
        b.at(x, y, z, R() * 6);
        const top = icy ? lin(T.ice) : mulc(lin(T.turf), 0.62), rk = lin(T.rock), rk2 = lin(T.rock2);
        lathe(b, [[0, -r * 2.6], [r * 0.55, -r * 1.3], [r * 0.95, -r * 0.4], [r, -3], [r * 0.9, 0], [0, 1.5]], [rk2, rk, mulc(rk, 1.2), mulc(top, 0.7), top], { seg: 9, smooth: false, mat: MAT.rock });
        const cnt = 1 + Math.floor(r / 11);
        for (let t = 0; t < cnt; t++) {
          const a = t * 2.4 + R(), d = t ? r * 0.5 : 0;
          b.at(Math.cos(a) * d, Math.sin(a) * d, 0, R() * 6);
          const kind = icy ? 3 : kinds[Math.floor(R() * kinds.length)];
          if (t === 2) shrub(b, R, T, 1.1); else tree(b, R, T, kind, (t ? 0.75 : 1.15) + R() * 0.4);
          b.pop();
        }
        b.pop();
      }
      // sparse tufts right on the lip
      if (icy || isl.rail) continue;
      for (let i = 0; i < n; i += 3 + Math.floor(R() * 6)) {
        const p = loop[i];
        const x = p[0] + (cx - p[0]) * 0.04, y = p[1] + (cy - p[1]) * 0.04;
        if (Math.hypot(x - c.tee.x, y - c.tee.y) < 40 || surfaceAt(c, isl.index, x, y) === 'sand') continue;
        if (R() < 0.5) { b.at(x, y, -1, R() * 6); tuft(b, R, T); b.pop(); }
      }
    }
  });

  // Distant drifting rocks, far below the field so they never read as targets.
  for (let k = 0; k < 26; k++) {
    const a = R() * 6.283, d = 0.75 + R() * 0.9;
    const x = Math.cos(a) * c.hw * d * 1.3, y = Math.sin(a) * c.hh * d * 1.4, z = -500 - R() * 900;
    b.at(x, y, z, R() * 6, [1, 0.8 + R() * 0.4, 0.7]);
    const sub = new Builder(); asteroid(sub, 20 + R() * R() * 110, k * 13 + seed, T, 0.6);
    for (let v = 0; v < sub.n; v++) for (let q = 6; q < 9; q++) sub.v[v * 12 + q] *= 0.45;
    append(b, sub); b.pop();
  }
  for (const d of deco) {
    b.at(d.x, d.y, d.z, R() * 6);
    asteroid(b, d.s, Math.floor(R() * 1e6), T, 0.45);
    b.pop();
  }
  return { geo: b.build(), info, lamps };
}

export function append(b, sub) {
  const base = b.n;
  for (let v = 0; v < sub.n; v++) {
    const o = v * 12, s = sub.v;
    b.vert(s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5], [s[o + 6], s[o + 7], s[o + 8]], s[o + 9], s[o + 10], s[o + 11]);
  }
  for (const i of sub.i) b.i.push(base + i);
}
export { lin, mixc, mulc, xf, torus };
