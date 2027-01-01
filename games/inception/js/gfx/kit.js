// Shared scenery helpers.
import { Mesh, MAT, mixc, scalec } from './mesh.js';
import { M4 } from './gl.js';

export class Chunks {
  constructor(size = 40, o = {}) { this.size = size; this.map = new Map(); this.o = o; }
  at(x, layer = 0) {
    const k = layer * 10000 + Math.floor(x / this.size);
    let m = this.map.get(k);
    if (!m) { m = new Mesh(2048); m.layer = layer; this.map.set(k, m); }
    return m;
  }
}

// mat4 from translation, z-rotation, y-rotation, x-rotation and scale. Order: T * Rz * Ry * Rx * S
export function mat(x, y, z, rz = 0, ry = 0, rx = 0, sx = 1, sy = sx, sz = sx, o = new Float32Array(16)) {
  const cz = Math.cos(rz), sz_ = Math.sin(rz), cy = Math.cos(ry), sy_ = Math.sin(ry), cx = Math.cos(rx), sx_ = Math.sin(rx);
  // Rz*Ry
  const a0 = cz * cy, a1 = sz_ * cy, a2 = -sy_;
  const b0 = cz * sy_ * sx_ - sz_ * cx, b1 = sz_ * sy_ * sx_ + cz * cx, b2 = cy * sx_;
  const c0 = cz * sy_ * cx + sz_ * sx_, c1 = sz_ * sy_ * cx - cz * sx_, c2 = cy * cx;
  o[0] = a0 * sx; o[1] = a1 * sx; o[2] = a2 * sx; o[3] = 0;
  o[4] = b0 * sy; o[5] = b1 * sy; o[6] = b2 * sy; o[7] = 0;
  o[8] = c0 * sz; o[9] = c1 * sz; o[10] = c2 * sz; o[11] = 0;
  o[12] = x; o[13] = y; o[14] = z; o[15] = 1;
  return o;
}
export { Mesh, MAT, mixc, scalec, M4 };

export const norm = v => { const l = Math.hypot(...v); return v.map(a => a / l); };

// Ground height lookup along x from the collision boxes (top of the highest static floor).
export function profile(L) {
  const fl = L.boxes.filter(b => b.grp === undefined && b.one === undefined && b.y0 < -20 && b.m !== 'edge');
  return x => { let y = null; for (const b of fl) if (x >= b.x0 && x <= b.x1 && (y === null || b.y1 > y)) y = b.y1; return y; };
}

// ------------------------------------------------------------ scanned props and baked cards
import { KITS } from './manifest.js';
import { loadPack, loadImage } from './assets.js';
import { xf, mul34 } from './mesh.js';

export const NEUTRAL = [186, 186, 186]; // tint that leaves raw textures unchanged
const loaded = new Map();

export function decodeKit(name, pk) {
  const K = { name, models: {}, cards: KITS[name].cards, sizes: KITS[name].models };
  for (const [k, m] of Object.entries(pk.meta.m)) {
    const dv = new DataView(pk.buf, pk.off + m.v[0], m.v[1]), n = m.n;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), E = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      for (let c = 0; c < 3; c++) { P[i * 3 + c] = dv.getInt16(o + c * 2, true) / 32767 * m.sc; N[i * 3 + c] = dv.getInt8(o + 8 + c) / 127; }
      E[i * 2] = dv.getUint8(o + 6); E[i * 2 + 1] = dv.getUint8(o + 7);
      UV[i * 2] = dv.getUint16(o + 12, true) / 65535; UV[i * 2 + 1] = dv.getUint16(o + 14, true) / 65535;
    }
    K.models[k] = { n, P, N, UV, E, idx: pk.u16(m.i) };
  }
  loaded.set(name, K); return K;
}
export async function loadKit(R, name) {
  const sc = R.q.atlas;
  const [pk, a, n] = await Promise.all([loadPack(`kit/${name}.bin`), loadImage(`kit/${name}.webp`), loadImage(`kit/${name}_n.webp`)]);
  const kit = loaded.get(name) || decodeKit(name, pk);
  return { kit, atlas: R.texture(a, { scale: sc }), atlasN: R.texture(n, { srgb: false, scale: Math.max(0.5, sc) }) };
}
// Builders work with or without geometry loaded; without it props are skipped.
export function kit(name) {
  const K = loaded.get(name), meta = KITS[name];
  return {
    has: !!K, cards: meta.cards, size: k => meta.models[k],
    // stamp a prop into a mesh. o: {ry, s, sx, sy, sz, rx, rz, tint, ao, glow, mat}
    put(m, k, x, y, z, o = {}) {
      const M = K?.models[k]; if (!M) return false;
      const s = o.s || 1, T = xf(x, y, z, o.ry || 0, o.rz || 0, o.rx || 0, (o.sx || 1) * s, (o.sy || 1) * s, (o.sz || 1) * s);
      m.push(T);
      const base = m.n, ao = m.ao, col = o.tint || NEUTRAL, mat = o.mat || MAT.prop;
      m.ao = ao * (o.ao ?? 1); m.set(col, mat, 0, 0);
      if (!m.uv) m.uv = new Float32Array(m.cap * 2);
      for (let i = 0; i < M.n; i++) {
        const e = M.E[i * 2]; m.em = e ? (o.glow ?? e / 50) : 0; m.bone = M.E[i * 2 + 1];
        const j = m.v(M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2], M.N[i * 3], M.N[i * 3 + 1], M.N[i * 3 + 2]);
        m.uv[j * 2] = M.UV[i * 2]; m.uv[j * 2 + 1] = M.UV[i * 2 + 1];
      }
      for (let i = 0; i < M.idx.length; i++) m.idx.push(base + M.idx[i]);
      m.ao = ao; m.bone = 0; m.em = 0; m.pop();
      return true;
    },
    mesh(k, o) { const m = new Mesh(1024); this.put(m, k, 0, 0, 0, o); return m; },
    // front-facing card
    card(m, k, x0, y0, x1, y1, z, o = {}) {
      const r = meta.cards[k]; if (!r) return;
      m.set(o.tint || NEUTRAL, o.mat || MAT.card, o.em || 0); m.bone = o.metal || 0;
      m.card([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], o.flip ? [r[2], r[1], r[0], r[3]] : r, o.n || [0, 0, 1], o.sh);
      m.bone = 0;
    },
    // a run of repeated railing panels between two points on the ground
    rail(m, k, ax, az, bx, bz, y, h = 1, seg = 2, tint = NEUTRAL) {
      const r = meta.cards[k], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / seg));
      m.set(tint, MAT.card);
      for (let i = 0; i < n; i++) {
        const x0 = ax + (bx - ax) * i / n, z0 = az + (bz - az) * i / n, x1 = ax + (bx - ax) * (i + 1) / n, z1 = az + (bz - az) * (i + 1) / n;
        m.card([x0, y, z0], [x1, y, z1], [x1, y + h, z1], [x0, y + h, z0], r);
      }
    },
  };
}
export { xf, mul34 };

// Bake practical lamps into the spare vertex channel. lamps: [[x,y,z,radius,power,box?]]
// A lamp with a box [x0,y0,x1,y1] only reaches inside it.
export function bakeLamps(meshes, lamps) {
  const bins = new Map();
  for (const l of lamps) for (let b = Math.floor((l[0] - l[3]) / 10); b <= Math.floor((l[0] + l[3]) / 10); b++) { if (!bins.has(b)) bins.set(b, []); bins.get(b).push(l); }
  for (const m of meshes) for (let i = 0; i < m.n; i++) {
    const x = m.f[i * 6], y = m.f[i * 6 + 1], z = m.f[i * 6 + 2], L = bins.get(Math.floor(x / 10)); if (!L) continue;
    const o = i * 24, nx = m.i8[o + 12] / 127, ny = m.i8[o + 13] / 127, nz = m.i8[o + 14] / 127;
    let s = 0;
    for (const l of L) {
      const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz, R = l[3];
      if (d2 > R * R) continue;
      const B = l[5]; if (B && (x < B[0] - 0.05 || x > B[2] + 0.05 || y < B[1] - 0.05 || y > B[3] + 0.05)) continue;
      const d = Math.sqrt(d2) + 1e-4, w = 1 - d2 / (R * R);
      const nd = Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.75 + 0.25);
      s += l[4] * w * w * nd / (1 + d2 * 0.25);
    }
    m.i8[o + 15] = Math.min(127, s * 40);
  }
}
