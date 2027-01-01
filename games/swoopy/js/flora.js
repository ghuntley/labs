// Procedural trees, shrubs and grass.
import { THREE, P, col, mixCol, jitter, noise3 } from './kit.js';
import { LEAF } from './paint.js';

// Smooth lumpy blob, shared by canopies, bushes, rocks and clouds.
export function blob(seed = 0, detail = 1, lump = 0.22) {
  return P.custom(`blob${seed}_${detail}_${lump}`, () => {
    const g = new THREE.SphereGeometry(1, [7, 10, 14][detail], [5, 7, 10][detail]);
    const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const k = 1 + lump * noise3(v.x * 1.6 + seed * 3.1, v.y * 1.6 + seed, v.z * 1.6 - seed * 1.7);
      n.setXYZ(i, v.x, v.y, v.z);
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    return g;
  });
}

export const PALETTES = {
  gum: { lo: 0x3d5a3a, hi: 0x9db36a, card: 'gum', bark: 0xd9cfc0, bark2: 0xa89a88 },
  green: { lo: 0x2a5230, hi: 0x86b45a, card: 'broad', bark: 0x6e5440, bark2: 0x54402f },
  deep: { lo: 0x1f4430, hi: 0x5f9a48, card: 'broad', bark: 0x5e4a3a, bark2: 0x4a3a2e },
  jacaranda: { lo: 0x54449a, hi: 0xb4a0f0, card: 'bloom', bark: 0x5a4638, bark2: 0x45362c },
  wattle: { lo: 0x8a8a2a, hi: 0xf4d44a, card: 'bloom', bark: 0x6a5440, bark2: 0x54402f },
  flame: { lo: 0xa3201c, hi: 0xff6a3a, card: 'bloom', bark: 0x7a6a5a, bark2: 0x5e5044 },
  frangi: { lo: 0x4f7a3a, hi: 0xa8c860, card: 'broad', bark: 0x9a8c80, bark2: 0x7a6e64 },
};

function shade(pal, r) {
  const lo = col(pal.lo), hi = jitter(pal.hi, r, 0.06);
  return (y) => { const u = Math.max(0, Math.min(1, y)); return [lo[0] + (hi[0] - lo[0]) * u, lo[1] + (hi[1] - lo[1]) * u, lo[2] + (hi[2] - lo[2]) * u]; };
}

// A clump of foliage: solid core plus leaf cards with shared spherical normals.
export function clump(W, x, y, z, rx, ry, rz, pal, o = {}) {
  const r = W.r, sh = shade(pal, r), sway = o.sway ?? 0.06, cards = o.cards ?? W.cards;
  const centre = o.centre ?? [x, y - ry * 0.4, z];
  const core = o.core ?? 0.82;
  if (core > 0) W.leaf.add(blob(Math.floor(r() * 4), o.detail ?? 1), (px, py) => sh(0.25 + py * 0.45 + (y - centre[1]) * 0.08), x, y, z, rx * core, ry * core, rz * core, 0, r() * 6, 0,
    { soft: [centre[0], centre[1], centre[2], 0.55], sway: sway * 0.5 });
  const uv = LEAF[o.card ?? pal.card];
  for (let i = 0; i < cards; i++) {
    const a = r() * 6.283, e = (r() - 0.3) * 1.6;
    const dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e);
    const k = 0.72 + r() * 0.25;
    const cx = x + dx * rx * k, cy = y + dy * ry * k, cz = z + dz * rz * k;
    const s = (o.size ?? Math.max(rx, ry) * (cards < 6 ? 0.85 : 0.62)) * (0.75 + r() * 0.5);
    // Card faces outward with random twist.
    const n = new THREE.Vector3(dx + (r() - 0.5) * 0.9, dy + (r() - 0.5) * 0.9, dz + 0.5 + (r() - 0.5) * 0.9).normalize();
    const t = new THREE.Vector3(0, 1, 0).cross(n); if (t.lengthSq() < 0.01) t.set(1, 0, 0); t.normalize().applyAxisAngle(n, (r() - 0.5) * 1.6);
    const b = new THREE.Vector3().crossVectors(n, t);
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [cx + (t.x * i + b.x * j) * s, cy + (t.y * i + b.y * j) * s, cz + (t.z * i + b.z * j) * s]);
    const nr = pts.map(p => { const v = new THREE.Vector3(p[0] - centre[0], (p[1] - centre[1]) * 1.2 + 0.3, p[2] - centre[2]).normalize(); return [v.x, v.y, v.z]; });
    const cs = pts.map(p => sh(0.5 + (p[1] - y) / ry * 0.4 + (y - centre[1]) * 0.08));
    W.card.quad(cs, ...pts, uv, nr, sway * 1.6);
  }
}

export function tree(W, x, z, h, kind = 'green', o = {}) {
  const r = W.r, pal = PALETTES[kind], y0 = o.y ?? 0, lod = o.lod ?? 0;
  const gum = kind === 'gum', spread = (o.spread ?? (kind === 'jacaranda' ? 0.55 : gum ? 0.36 : 0.42)) * h;
  const trunkH = h * (gum ? 0.55 : 0.42), tr = h * (gum ? 0.028 : 0.04);
  const lx = (r() - 0.5) * h * 0.12, lz = (r() - 0.5) * h * 0.08;
  const top = [x + lx, y0 + trunkH, z + lz];
  const bark = gum ? (px, py, pz, a, b, c, wx, wy) => mixCol(pal.bark, pal.bark2, 0.5 + 0.5 * Math.sin(wy * 3 + wx * 5)) : pal.bark;
  W.solid.rod(bark, [x, y0 - 0.3, z], top, tr * 1.35, tr * 0.8, lod ? 5 : 7);
  const cy = y0 + h * (gum ? 0.74 : 0.66), centre = [x + lx, cy - h * 0.12, z + lz];
  const n = lod ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + r(), d = i === 0 ? 0 : spread * (0.45 + r() * 0.3);
    const px = x + lx + Math.cos(a) * d, pz = z + lz + Math.sin(a) * d * 0.8;
    const py = cy + (i === 0 ? h * 0.14 : (r() - 0.4) * h * 0.16);
    const s = spread * (lod ? 0.75 : 0.55) * (0.8 + r() * 0.4);
    if (!lod && i > 0 && i < 5) W.solid.rod(pal.bark2, [top[0], top[1] - h * 0.06, top[2]], [px, py - s * 0.2, pz], tr * 0.6, tr * 0.25, 5);
    clump(W, px, py, pz, s, s * (gum ? 0.7 : kind === 'jacaranda' ? 0.62 : 0.8), s, pal, {
      centre, cards: lod ? (W.cards > 4 ? 3 : 0) : Math.max(4, Math.round(W.cards * 1.3)), detail: lod && W.cards < 5 ? 0 : 1, core: lod ? 1 : gum ? 0.68 : 0.8, sway: 0.05 + h * 0.006,
    });
  }
}

export function bush(W, x, z, s, kind = 'green', o = {}) {
  const r = W.r, pal = PALETTES[kind], y0 = o.y ?? 0;
  const n = o.n ?? 3;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = i ? s * 0.6 : 0, k = s * (i ? 0.6 + r() * 0.25 : 0.85);
    clump(W, x + Math.cos(a) * d, y0 + k * 0.55, z + Math.sin(a) * d * 0.6, k, k * 0.8, k, pal, {
      centre: [x, y0, z], cards: o.cards ?? Math.round(W.cards * 0.6), sway: 0.03, detail: o.detail ?? 1, core: 0.9,
    });
  }
  if (o.flowers) for (let i = 0; i < (o.count ?? 10); i++) {
    const a = r() * 6.283, e = r() * 1.3;
    W.solid.add(P.sph(5, 3), jitter(o.flowers, r, 0.1), x + Math.cos(a) * Math.cos(e) * s * 0.95, y0 + s * 0.45 + Math.sin(e) * s * 0.62, z + Math.sin(a) * Math.cos(e) * s * 0.8, s * 0.09, s * 0.07, s * 0.09);
  }
}

export function hedge(W, x0, x1, z, h = 0.9, kind = 'deep', flowers) {
  for (let x = x0; x < x1; x += h * 0.9) {
    clump(W, x + W.r() * 0.2, h * 0.5, z, h * 0.75, h * 0.62, h * 0.55, PALETTES[kind], { centre: [x, 0, z - 0.2], cards: Math.round(W.cards * 0.5), sway: 0.02, core: 0.95 });
    if (flowers) for (let i = 0; i < 4; i++) W.solid.add(P.sph(5, 3), jitter(flowers, W.r, 0.1), x + (W.r() - 0.5) * h, h * (0.4 + W.r() * 0.6), z + h * 0.5, 0.07, 0.07, 0.05);
  }
}

// Norfolk Island pine: tiered horizontal whorls.
export function pine(W, x, z, h, lod = 0) {
  const r = W.r;
  W.solid.rod(0x6a5444, [x, -0.2, z], [x, h, z], h * 0.022, h * 0.006, 6);
  const tiers = lod ? 6 : 11;
  for (let i = 0; i < tiers; i++) {
    const u = i / tiers, y = h * (0.25 + u * 0.75), len = h * 0.2 * (1 - u * 0.85) * (0.85 + r() * 0.3);
    const c = mixCol(0x1e4030, 0x4f7f45, u * 0.7 + r() * 0.3);
    W.leaf.add(P.cyl(lod ? 6 : 9, 0.15), c, x, y, z, len, h * (lod ? 0.1 : 0.06), len, 0, r() * 3, 0, { sway: 0.02 + u * 0.1, soft: [x, y - len * 2, z, 0.6] });
  }
}

export function palm(W, x, z, h) {
  const r = W.r, lean = (r() - 0.5) * 2.4;
  let prev = [x, -0.2, z];
  const segs = 7;
  for (let i = 1; i <= segs; i++) {
    const u = i / segs, p = [x + lean * u * u, h * u, z];
    W.solid.rod(i % 2 ? 0x8a7460 : 0x7a6654, prev, p, 0.24 - u * 0.08, 0.22 - u * 0.08, 7);
    prev = p;
  }
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + r() * 0.4, len = h * 0.42 * (0.8 + r() * 0.3), up = 0.3 + r() * 0.5;
    const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx;
    const c = jitter(0x5f9a3a, r, 0.12);
    let last = null;
    for (let k = 0; k <= 4; k++) {
      const u = k / 4, d = len * u, y = prev[1] + len * (up * u - 0.75 * u * u);
      const w = len * 0.3;
      const cur = { l: [prev[0] + dx * d + sx * w, y - w * 0.3, prev[2] + dz * d + sz * w], rr: [prev[0] + dx * d - sx * w, y - w * 0.3, prev[2] + dz * d - sz * w], u };
      if (last) {
        const uv = LEAF.frond, u0 = uv[0] + (uv[2] - uv[0]) * last.u, u1 = uv[0] + (uv[2] - uv[0]) * u;
        const nn = [dx * 0.4, 0.9, dz * 0.4];
        W.card.quad(c, last.l, cur.l, cur.rr, last.rr, [u0, uv[1], u1, uv[3]], nn, [last.u * 0.25, u * 0.25, u * 0.25, last.u * 0.25]);
      }
      last = cur;
    }
  }
  for (let i = 0; i < 3; i++) W.solid.ball(0x5a4028, prev[0] + Math.cos(i * 2) * 0.2, prev[1] - 0.25, prev[2] + Math.sin(i * 2) * 0.2, 0.14, 0.16, 0.14, 6, 4);
}

// Tuft of tapered blades (grass, lomandra, kangaroo paw stems).
export function tuft(W, x, y, z, h, color, n = 7, spread = 0.25) {
  const r = W.r, base = col(color, 0.55), tip = jitter(color, r, 0.1).map(v => v * 1.25);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = r() * spread, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    const hh = h * (0.6 + r() * 0.6), lean = hh * (0.2 + r() * 0.4), w = Math.max(0.025, h * 0.07);
    const ox = Math.cos(a) * lean, oz = Math.sin(a) * lean, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    const g = W.grass, k = g.n;
    const mid = [base[0] + (tip[0] - base[0]) * 0.6, base[1] + (tip[1] - base[1]) * 0.6, base[2] + (tip[2] - base[2]) * 0.6];
    const vs = [[bx - px, y, bz - pz, base, 0], [bx + px, y, bz + pz, base, 0],
      [bx + ox * 0.35 - px * 0.7, y + hh * 0.55, bz + oz * 0.35 - pz * 0.7, mid, 0.4], [bx + ox * 0.35 + px * 0.7, y + hh * 0.55, bz + oz * 0.35 + pz * 0.7, mid, 0.4],
      [bx + ox, y + hh, bz + oz, tip, 1]];
    for (const [vx, vy, vz, c, s] of vs) { g.pos.push(vx, vy, vz); g.nor.push(ox * 0.5, 1, oz * 0.5 + 0.3); g.col.push(c[0], c[1], c[2]); g.ext.push(s * h * 0.18, 0); g.uv.push(0, 0); }
    g.idx.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4);
    g.n += 5;
  }
}

export function flowers(W, x, z, w, d, colors, n, y = 0) {
  const r = W.r;
  for (let i = 0; i < n; i++) {
    const fx = x + (r() - 0.5) * w, fz = z + (r() - 0.5) * d, h = 0.2 + r() * 0.3;
    tuft(W, fx, y, fz, h, 0x4f8a3a, 2, 0.05);
    W.grass.sway = h * 0.15;
    W.grass.add(P.custom('flw', () => new THREE.OctahedronGeometry(1, 0)), jitter(colors[i % colors.length], r, 0.08), fx, y + h, fz, 0.07, 0.05, 0.07);
    W.grass.sway = 0;
  }
}
