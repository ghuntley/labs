// Timber-framed Chinese architecture: swept tiled roofs, bracket sets, painted beams and marble balustrades.
import * as THREE from '../gfx/three.js';
import { model } from './exteriors_arch.js';
import { lerp, smooth, clamp } from '../util.js';

const PI = Math.PI;
export const GOLD = 0xd8a030, VERMILION = 0x8a3026, LACQUER = 0x7c1c14, MARBLE = 0xc4beb2;

export function palette(m, { roof = GOLD, wall = VERMILION, col = LACQUER, stone = MARBLE, glazed = true } = {}) {
  const R = glazed ? 'glaze' : 'rooftile';
  return {
    roof: m.c(R, roof), ridge: m.c(R, roof), red: m.c('redwall', wall), col: m.c('satin', col), wood: m.c('satin', 0x4a1a12),
    stone: m.c('plaster', stone), brick: m.c('citybrick', 0x77746e), gold: m.c('metal', 0xd8a848),
    blue: m.c('satin', 0x243e6c), green: m.c('satin', 0x2a6450), dark: m.c('matte', 0x1c1210), o: m.o(),
  };
}

/* A swept roof over a w by d rectangle with its eaves at y.
 * kind: 'hip' (wudian), 'gable' (xieshan: hipped skirt under a gabled top), 'skirt' (lower eave only, stopping at `cut`).
 * Returns the height of the ridge. */
export function roof(m, P, x, y, z, w, d, h, { kind = 'hip', lift = 0.6, cut = 1, over = 1.6, gable = 0.45, beasts = 5, fine = !m.lo, ribs = fine, top = 0, finial = false, cross = false } = {}) {
  if (d > w || x || z) { m.at(x, 0, z, d > w ? PI / 2 : 0, () => roof(m, P, 0, y, 0, Math.max(w, d), Math.min(w, d), h, { kind, lift, cut, over, gable, beasts, fine, ribs, top, finial, cross })); return y + h; }
  const hw = w / 2, hd = d / 2, run = hd - top, sc = clamp(d / 12, 0.6, 2.2);
  const prof = v => h * (0.35 * v + 0.65 * v * v);
  const inset = v => run * v;
  const gv = kind === 'gable' ? gable : kind === 'skirt' ? cut : 1;
  const corner = (u, v) => lift * Math.abs(u) ** 4 * (1 - v) ** 2;
  const flare = (u, v) => lift * 0.5 * Math.abs(u) ** 4 * (1 - v) ** 2;
  // long sides
  const L = (u, v, s) => { const vi = Math.min(v, gv), X = hw - inset(vi); return [s * u * (X + flare(u, v)), y + prof(v) + corner(u, v), s * (hd - inset(v) + flare(u, v))]; };
  const E = (u, v, s) => { const Z = hd - inset(v); return [s * (hw - inset(v) + flare(u, v)), y + prof(v) + corner(u, v), -s * u * (Z + flare(u, v))]; };
  const nu = fine ? clamp(Math.round(w / 1.2), 8, 28) : 6, nv = fine ? 8 : 4, vmax = kind === 'skirt' ? cut : 1;
  const tile = 1;
  const surf = (f, len, v1, n, ax) => {
    P.roof.grid(n, nv, (a, b) => f(a * 2 - 1, b * v1), { uvf: (a, b, p) => [p[ax] * tile, -b * v1 * Math.hypot(run, h) * tile], shade: (a, b) => 0.82 + 0.18 * b + 0.05 * Math.sin(a * 40) });
    // underside
    P.wood.grid(Math.max(4, n >> 1), 2, (a, b) => { const p = f(a * 2 - 1, b * Math.min(v1, over / run)); return [p[0], p[1] - 0.18 * sc, p[2]]; }, { flip: true, shade: (a, b) => 0.9 - b * 0.5 });
    // fascia
    P.col.grid(Math.max(4, n >> 1), 1, (a, b) => { const p = f(a * 2 - 1, 0); return [p[0], p[1] - (1 - b) * 0.2 * sc, p[2]]; }, { su: len, sv: 0.2 });
  };
  for (const s of [1, -1]) {
    surf((u, v) => L(u, v, s), w, vmax, nu, 0);
    surf((u, v) => E(u, v, s), d, gv, Math.max(4, Math.round(nu * d / w)), 2);
    if (ribs) {
      // raised cover tiles running down the slope, with round ends at the eave
      const gap = 0.4, rr = 0.06;
      const rib = (f, half) => {
        for (let t = -half + gap / 2; t < half; t += gap) {
          // follow a straight line up the slope until it meets a hip
          const pts = [];
          for (let i = 0; i <= 5; i++) {
            const v = i / 5 * (f === L ? vmax : gv), X = f === L ? hw - inset(Math.min(v, gv)) : hd - inset(v);
            if (Math.abs(t) > X - 0.1) { const ve = f === L && kind === 'gable' && Math.abs(t) < hw - inset(gv) ? v : (half - Math.abs(t) - 0.1) / run; if (ve > 0.02) { const Xe = half - inset(ve); pts.push(f(t / Xe, ve, s)); } break; }
            pts.push(f(t / X, v, s));
          }
          if (pts.length < 2) continue;
          const sh = 0.95 + 0.08 * Math.sin(t * 12.9898);
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i], b = pts[i + 1], ox = f === L ? rr : 0, oz = f === L ? 0 : rr;
            const A0 = [a[0] - ox, a[1], a[2] - oz], A1 = [a[0] + ox, a[1], a[2] + oz], A2 = [a[0], a[1] + rr * 1.3, a[2]], B0 = [b[0] - ox, b[1], b[2] - oz], B1 = [b[0] + ox, b[1], b[2] + oz], B2 = [b[0], b[1] + rr * 1.3, b[2]];
            P.roof.qn(A0, A2, B2, B0, [-ox, rr, -oz], sh, [a[0] + a[2], 0, a[0] + a[2], 0.1, b[0] + b[2], 1, b[0] + b[2], 1.1]); P.roof.qn(A2, A1, B1, B2, [ox, rr, oz], sh, [a[0] + a[2], 0, a[0] + a[2], 0.1, b[0] + b[2], 1, b[0] + b[2], 1.1]);
          }
          const a = pts[0], n = f === L ? [0, 0, s] : [s, 0, 0], ox = f === L ? rr * 1.2 : 0, oz = f === L ? 0 : rr * 1.2;
          P.roof.qn([a[0] - ox, a[1] - rr * 0.6, a[2] - oz], [a[0] + ox, a[1] - rr * 0.6, a[2] + oz], [a[0] + ox, a[1] + rr * 1.5, a[2] + oz], [a[0] - ox, a[1] + rr * 1.5, a[2] - oz], n, 1.1);
        }
      };
      rib(L, hw); rib(E, hd);
    }
  }
  // hip ridges with their file of beasts
  const rw = 0.22 * sc, rh = 0.34 * sc;
  for (const s of [1, -1]) for (const u of [1, -1]) {
    const pts = []; for (let i = 0; i <= 6; i++) { const p = L(u, i / 6 * gv * 0.98, s); pts.push([p[0], p[1] + rh * 0.35, p[2]]); }
    const a = pts[0], b = pts[1], dx = a[0] - b[0], dz = a[2] - b[2], dl = Math.hypot(dx, dz);
    P.ridge.beam([[a[0] + dx / dl * 0.5 * sc, a[1] + 0.35 * sc, a[2] + dz / dl * 0.5 * sc], ...pts], rw, rh, 0.9, { w2: rw, h2: rh * 1.2 });
    if (fine) for (let i = 0; i < beasts; i++) {
      const v = (0.06 + i * 0.055 * Math.min(1, 12 / d + 0.3)) * Math.max(0.6, gv); if (v > gv * 0.8) break;
      const p = L(u, v, s), q = (i === beasts - 1 ? 1.5 : 1) * 0.16 * sc;
      P.ridge.taper(p[0], p[1] + rh * 0.7, p[2], q, q, q * 2.2, q * 0.5, q * 0.5, 1.05);
    }
  }
  if (kind === 'skirt') return y + prof(cut);
  const X = hw - inset(gv), top_ = y + h;
  if (kind === 'gable') for (const s of [1, -1]) {
    // the gable wall, set back under the verge
    const Z = hd - inset(gv), gx = s * (X - 0.35 * sc), y0 = y + prof(gv);
    P.red.tn([gx, y0 - 0.2, s * Z], [gx, y0 - 0.2, -s * Z], [gx, top_, 0], [s, 0, 0]);
    const k = 0.8, zz = Z * k;
    P.o.picq('gable', [gx + s * 0.03, y0, s * zz], [gx + s * 0.03, y0, -s * zz], [gx + s * 0.03, lerp(y0, top_, k), -s * 0.05], [gx + s * 0.03, lerp(y0, top_, k), s * 0.05]);
    for (const q of [1, -1]) {
      const pts = []; for (let i = 0; i <= 5; i++) { const v = lerp(gv, 0.97, i / 5); pts.push([s * (X - 0.1), y + prof(v) + rh * 0.3, q * (hd - inset(v))]); }
      P.ridge.beam(pts, rw, rh * 1.2, 0.9, { side: [1, 0, 0] });
      P.col.beam(pts.map(p => [p[0] + s * 0.08, p[1] - rh * 1.1, p[2]]), 0.1, rh * 1.1, 1, { side: [1, 0, 0] });
    }
    P.ridge.box(s * X, y0 - 0.1, 0, rw * 1.4, rh, Z * 2, 0.9);
  }
  if (finial) { P.gold.lathe(0, top_ - 0.3, 0, [[0.7 * sc, 0], [0.5 * sc, 0.5 * sc], [0.25 * sc, 0.7 * sc], [0.45 * sc, 1.1 * sc], [0.4 * sc, 1.5 * sc], [0.15 * sc, 1.8 * sc], [0.25 * sc, 2.1 * sc], [0.02, 2.9 * sc]], fine ? 12 : 6); return top_; }
  // main ridge and its dragon-tail finials
  P.ridge.box(0, top_ - 0.2 * sc, 0, X * 2 + 0.2, 0.75 * sc, 0.4 * sc, 0.95);
  P.ridge.box(0, top_ + 0.55 * sc, 0, X * 2 + 0.3, 0.12 * sc, 0.5 * sc, 1.05, '');
  if (!cross) for (const s of [1, -1]) chiwen(P.ridge, s * X, top_ - 0.1, 0, s, 1.5 * sc);
  return top_;
}
// The curled finial at each end of a main ridge.
export function chiwen(g, x, y, z, s, k) {
  const O = [[0.25, 0], [0.3, 0.5], [0.22, 0.85], [0.0, 1.05], [-0.25, 1.0], [-0.32, 0.85], [-0.2, 0.78], [-0.1, 0.86], [-0.05, 0.7], [-0.15, 0.45], [-0.4, 0.25], [-0.45, 0.05], [-0.3, 0]];
  g.prism(O.map(p => [x + s * p[0] * k, y + p[1] * k]), z - 0.13 * k, z + 0.13 * k, 1);
  g.bar([x + s * 0.2 * k, y + 0.8 * k, z], [x + s * 0.42 * k, y + 1.1 * k, z], 0.08 * k, 0.1 * k);
}

// A band of bracket clusters around a w by d rectangle.
export function brackets(m, P, x, y, z, w, d, k = 1, gap = 1.3, which = 'frkl') {
  const H = 0.75 * k;
  m.faces(w, d, (len, s) => {
    P.red.q([-len / 2, 0, 0], [len / 2, 0, 0], [len / 2, H, 0], [-len / 2, H, 0], 0.6);
    const n = Math.max(1, Math.round(len / (gap * k)));
    if (m.lo) { P.green.taper(0, 0, 0.3 * k, len, 0.6 * k, H, len + k, 1.4 * k, 0.8, { oz: 0.4 * k, skip: 'tk' }); return; }
    for (let i = 0; i <= n; i++) {
      const px = -len / 2 + i * len / n, A = i % 2 ? P.blue : P.green, B = i % 2 ? P.green : P.blue;
      for (let j = 0; j < 3; j++) {
        const yy = j * H / 3, out = (j + 1) * 0.3 * k, arm = (0.5 + j * 0.35) * k;
        (j % 2 ? B : A).box(px, yy, out / 2, 0.16 * k, H / 3, out, 0.9, 'tk');
        (j % 2 ? A : B).box(px, yy + H / 6, out - 0.1 * k, arm, H / 6, 0.14 * k, 1, 'tk');
      }
      P.gold.box(px, H * 0.45, 0.75 * k, 0.1 * k, 0.1 * k, 0.5 * k, 1, 'tk');
    }
  }, which, x, y, z);
  return y + H;
}

// Painted architraves between columns around a rectangle.
export function architrave(m, P, x, y, z, w, d, h, bays, which = 'frkl', hollow = false) {
  P.blue.box(x, y, z, w + 0.3, h, d + 0.3, 0.8, hollow ? 'tb' : 't');
  m.faces(w + 0.3, d + 0.3, (len, s) => {
    const n = bays || Math.max(1, Math.round(len / (h * 7)));
    for (let i = 0; i < n; i++) P.o.pic(i % 2 ? 'beam2' : 'beam', -len / 2 + (i + 0.5) * len / n, 0, 0.02, len / n, h);
  }, which, x, y, z);
}

export function pillar(P, x, y, z, r, h, n = 12) {
  P.col.lathe(x, y, z, [[r, 0], [r * 0.92, h]], n);
  P.stone.lathe(x, y, z, [[r * 1.5, 0], [r * 1.5, 0.12], [r * 1.25, 0.25], [r, 0.3]], n);
}

// Lattice doors filling a bay in the plane z.
export function doors(m, P, x, y, z, w, h, { kind = 'door', glow = 0, win = false } = {}) {
  const n = Math.max(2, Math.round(w / 0.9 / 2) * 2), g = glow ? m.o(glow) : P.o;
  if (win) {
    P.brick.box(x, y, z - 0.1, w, h * 0.32, 0.3, 1, 'bk');
    for (let i = 0; i < n; i++) g.picq(kind, [x - w / 2 + i * w / n, y + h * 0.32, z], [x - w / 2 + (i + 1) * w / n, y + h * 0.32, z], [x - w / 2 + (i + 1) * w / n, y + h, z], [x - w / 2 + i * w / n, y + h, z]);
    return;
  }
  for (let i = 0; i < n; i++) g.pic(kind, x - w / 2 + (i + 0.5) * w / n, y, z, w / n, h, 1, i % 2 === 1);
  P.col.box(x, y + h, z, w, 0.2, 0.2, 1, 'k');
}

// One storey of a hall: colonnade, walls, doors, beams and brackets. Returns the height of the eaves.
export function storey(m, P, x, y, z, w, d, h, { porch = 1.2, bay = 3.6, glow = 0, k = 1, which = 'frkl', open = false, solidEnds = true } = {}) {
  const iw = w - porch * 2, id = d - porch * 2, r = clamp(h * 0.055, 0.14, 0.5);
  P.red.box(x, y, z, iw, h, id, 0.85, 'bt');
  P.wood.q([x - w / 2, y + h, z - d / 2], [x + w / 2, y + h, z - d / 2], [x + w / 2, y + h, z + d / 2], [x - w / 2, y + h, z + d / 2], 0.6);
  const nx = Math.max(1, Math.round(w / bay) | 1), nz = Math.max(1, Math.round(d / bay));
  m.faces(w, d, (len, s) => {
    const n = s === 'f' || s === 'k' ? nx : nz, b = len / n;
    for (let i = 0; i < n; i++) pillar(P, -len / 2 + i * b, 0, 0, r, h, m.lo ? 6 : 12);
    if (porch > 0.3 && !m.lo) for (let i = 0; i < n; i++) P.green.box(-len / 2 + i * b, h - 0.5 * k, -porch / 2, 0.25 * k, 0.4 * k, porch, 0.8, 'tfk');
    for (let i = 0; i < n; i++) {
      const c = -len / 2 + (i + 0.5) * b, mid = Math.abs(i - (n - 1) / 2), lim = len / 2 - porch;
      const x0 = Math.max(-lim + 0.2, c - b / 2 + 0.2), x1 = Math.min(lim - 0.2, c + b / 2 - 0.2); if (x1 - x0 < 0.8) continue;
      const front = s === 'f' || s === 'k' || open;
      if (!front && solidEnds) { P.brick.box((x0 + x1) / 2, 0, -porch + 0.03, x1 - x0 + 0.4, 1.1 * k, 0.1, 1, 'bk'); continue; }
      doors(m, P, (x0 + x1) / 2, 0, -porch + 0.03, x1 - x0, h - 1.0 * k, { glow, win: mid > 1.1 && !open });
    }
  }, which, x, y, z);
  architrave(m, P, x, y + h - 0.7 * k, z, w, d, 0.7 * k, 0, which);
  return brackets(m, P, x, y + h, z, w, d, k, 1.3, which);
}

// White marble balustrade from a to b.
export function balustrade(m, g, x0, z0, x1, z1, y = 0, { h = 1.1, gap = 1.8, fine = !m.lo, carve = true } = {}) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / gap)), b = len / n, a = Math.atan2(-(z1 - z0), x1 - x0), k = h / 1.1;
  m.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, () => {
    const G = g(), t = 0.22 * k;
    G.box(0, 0, 0, len, 0.14 * k, t * 1.5);
    for (let i = 0; i <= n; i++) {
      const px = -len / 2 + i * b;
      G.box(px, 0, 0, t * 1.15, h, t * 1.15);
      if (fine) G.lathe(px, h, 0, [[t * 0.6, 0], [t * 0.45, 0.05 * k], [t * 0.62, 0.14 * k], [t * 0.55, 0.26 * k], [t * 0.25, 0.36 * k], [0, 0.4 * k]], 8);
      else G.taper(px, h, 0, t, t, 0.3 * k, t * 0.3, t * 0.3);
      if (i === n) break;
      const c = px + b / 2, iw = b - t * 1.15;
      G.box(c, 0.14 * k, 0, iw, 0.5 * k, t * 0.6, 1, 'blr');
      G.box(c, 0.86 * k, 0, iw, 0.1 * k, t * 0.7, 1, 'lr');
      if (fine) { for (const o of [-0.25, 0.25]) G.lathe(c + o * iw, 0.64 * k, 0, [[0.08 * k, 0], [0.05 * k, 0.06 * k], [0.09 * k, 0.12 * k], [0.04 * k, 0.22 * k]], 6); }
      else G.box(c, 0.64 * k, 0, iw, 0.22 * k, 0.04, 0.7, 'tblr');
      if (fine && carve) { const o = m.o(); o.pic('carving', c, 0.17 * k, t * 0.3 + 0.005, iw - 0.1, 0.44 * k); m.at(c, 0, 0, PI, () => m.o().pic('carving', 0, 0.17 * k, t * 0.3 + 0.005, iw - 0.1, 0.44 * k)); }
    }
  });
}

// A moulded stone terrace (xumizuo).
export function terrace(g, x, y, z, w, d, h) {
  const p = [[0.15, 0], [0.15, 0.12], [0.05, 0.16], [0.05, 0.25], [-0.1, 0.35], [-0.12, 0.4], [-0.12, 0.62], [-0.1, 0.66], [0.05, 0.78], [0.12, 0.82], [0.12, 1], [-0.2, 1]].map(q => [q[0] * h, q[1] * h]);
  g.ring(x, y, z, w, d, p);
  g.q([x - w / 2, y + h, z + d / 2], [x + w / 2, y + h, z + d / 2], [x + w / 2, y + h, z - d / 2], [x - w / 2, y + h, z - d / 2]);
}

// A palace hall on a terrace.
export function palaceHall(m, P, x, y, z, ry, { w = 20, d = 11, h = 5, base = 1.2, tiers = 1, kind = 'hip', glow = 0, which = 'frkl', fine, ribs, rail = false, k } = {}) {
  k ??= clamp(h / 5, 0.7, 1.8);
  m.at(x, y, z, ry, () => {
    if (base > 0) {
      terrace(P.stone, 0, 0, 0, w + 4 * k, d + 4 * k, base);
      const n = Math.max(3, Math.round(base / 0.25));
      for (let i = 0; i < n; i++) P.stone.box(0, 0, d / 2 + 2 * k + (n - i - 0.5) * 0.4, w * 0.3, base * (i + 1) / n, 0.4, 0.95);
      if (rail) { const X = w / 2 + 1.8 * k, Z = d / 2 + 1.8 * k, G = () => m.c('plaster', MARBLE); balustrade(m, G, -X, Z, -w * 0.16, Z, base); balustrade(m, G, w * 0.16, Z, X, Z, base); balustrade(m, G, -X, -Z, -X, Z, base); balustrade(m, G, X, -Z, X, Z, base); }
    }
    let top = storey(m, P, 0, base, 0, w, d, h, { glow, k, which, porch: 1.3 * k, bay: 3.8 * k });
    const over = 1.8 * k; let W = w, D = d;
    for (let t = 1; t < tiers; t++) {
      const rh = D * 0.5, cut = (over + 1.2 * k) / ((D + over * 2) / 2);
      const yy = roof(m, P, 0, top - 0.1, 0, W + over * 2, D + over * 2, rh, { kind: 'skirt', cut, over, lift: 0.7 * k, fine, ribs, beasts: 3 });
      W -= 2.6 * k; D -= 2.6 * k;
      P.red.box(0, top, 0, W, yy - top + 1.6 * k, D, 0.85, 'bt');
      m.faces(W, D, len => { const n = Math.max(1, Math.round(len / (4 * k))); for (let i = 0; i < n; i++) (glow ? m.o(glow) : P.o).pic('door', -len / 2 + (i + 0.5) * len / n, 0.2, 0.03, len / n * 0.6, 0.8 * k); }, which, 0, yy, 0);
      architrave(m, P, 0, yy + 1.1 * k, 0, W, D, 0.55 * k, 0, which);
      top = brackets(m, P, 0, yy + 1.65 * k, 0, W, D, k * 0.9, 1.4, which);
    }
    roof(m, P, 0, top - 0.1, 0, W + over * 2, D + over * 2, (D + over * 2) * 0.36, { kind, over, lift: 0.8 * k, fine, ribs });
  });
}

// The corner tower of the Forbidden City: a cross-shaped plan under three tiers of interlocking eaves.
export function cornerTower(k, x, y, z, ry = 0, s = 1) {
  model(k, x, y, z, ry, m => m.at(0, 0, 0, 0, () => {
    const P = palette(m), fine = !m.lo, o = { fine, ribs: fine, lift: 0.75, beasts: 5, cross: true };
    const C = 9, A = 6.4, R = 9.5; // core width, arm width, reach of each arm
    terrace(P.stone, 0, 0, 0, C + 3, C + 3, 0.8);
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, () => { const Q = palette(m); terrace(Q.stone, 0, 0, R / 2 + 1.2, A + 2.6, R - 0.6, 0.78); });
    const y0 = 0.8, h1 = 4.2;
    // ground storey
    const cross = (yy, c, a, r, h, kk) => {
      storey(m, P, 0, yy, 0, c, c, h, { porch: 0.9, bay: 3, k: kk, open: true, solidEnds: false });
      for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, () => { const Q = palette(m); storey(m, Q, 0, yy, (c / 2 + r) / 2 - 0.5, a, r - c / 2 + 1, h, { porch: 0.9, bay: 2.4, k: kk, which: 'frl', open: true, solidEnds: false }); });
    };
    cross(y0, C, A, R, h1, 0.9);
    const e1 = y0 + h1 + 0.6;
    // lowest eaves wrap the whole cross
    roof(m, P, 0, e1, 0, C + 3.4, C + 3.4, 4, { ...o, kind: 'skirt', cut: 0.5, over: 1.7 });
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, () => { const Q = palette(m); roof(m, Q, 0, e1, R / 2 + 0.6, A + 3.2, R + 2.4, 3.6, { ...o, kind: 'skirt', cut: 0.55, over: 1.6 }); });
    // middle storey
    const y1 = e1 + 0.8, c2 = C - 1.6, a2 = A - 1.6, r2 = R - 1.4, h2 = 3.0;
    const upper = (yy, c, a, r, h) => {
      const body = (Q, cx, cz, w, d, which) => {
        Q.red.box(cx, yy, cz, w, h, d, 0.85, 'bt');
        m.faces(w, d, len => { const n = Math.max(1, Math.round(len / 2.2)); for (let i = 0; i < n; i++) { const px = -len / 2 + (i + 0.5) * len / n; doors(m, Q, px, 0.7, 0.03, len / n - 0.5, h - 1.5); Q.col.box(-len / 2 + i * len / n, 0, 0.05, 0.3, h, 0.3, 1, 'k'); } }, which, cx, yy, cz);
        architrave(m, Q, cx, yy + h - 0.6, cz, w, d, 0.6, 0, which);
        brackets(m, Q, cx, yy + h, cz, w, d, 0.8, 1.3, which);
      };
      body(P, 0, 0, c, c, 'frkl');
      if (r) for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, () => body(palette(m), 0, (c / 2 + r) / 2, a, r - c / 2, 'frl'));
    };
    upper(y1, c2, a2, r2, h2);
    const e2 = y1 + h2 + 0.55;
    // gabled roofs over each arm
    for (let i = 0; i < 2; i++) m.at(0, 0, 0, i * PI / 2, () => roof(m, palette(m), 0, e2 + i * 0.02, 0, r2 * 2 + 3, a2 + 3, 3.6, { ...o, kind: 'gable', gable: 0.42, over: 1.5 }));
    roof(m, P, 0, e2 + 0.3, 0, c2 + 3, c2 + 3, 4, { ...o, kind: 'skirt', cut: 0.45, over: 1.5 });
    // top storey under crossed gables
    const y2 = e2 + 1.2, c3 = 5.6, h3 = 3.4;
    upper(y2, c3, 0, 0, h3);
    const e3 = y2 + h3 + 0.55;
    for (let i = 0; i < 2; i++) m.at(0, 0, 0, i * PI / 2, () => roof(m, palette(m), 0, e3 + i * 0.02, 0, c3 + 3.4, c3 + 3.0, 4.2, { ...o, kind: 'gable', gable: 0.4, over: 1.5, lift: 0.9 }));
    P.gold.lathe(0, e3 + 3.9, 0, [[0.8, 0], [0.6, 0.5], [0.3, 0.7], [0.6, 1.2], [0.55, 1.7], [0.2, 2.1], [0.35, 2.4], [0.3, 2.7], [0.03, 3.6]], fine ? 14 : 6);
  }, s));
}

// A stretch of the palace wall along x, its outer face at z = 0 looking toward +z.
export function palaceWall(m, len, { h = 10, d = 8, fine = !m.lo, seed = 1 } = {}) {
  const P = palette(m), bat = 1.3;
  // battered red face over a grey brick plinth
  const n = Math.max(1, Math.round(len / (fine ? 6 : 30)));
  P.red.grid(n, fine ? 6 : 2, (u, v) => [(u - 0.5) * len, v * h, -bat * v], { uvf: (u, v, p) => [p[0], -p[1]], shade: (u, v, p) => (0.78 + 0.22 * smooth(0, 0.5, v)) * (0.92 + 0.1 * Math.sin(p[0] * 0.37 + seed)) * (1 - 0.15 * smooth(0.85, 1, v)) });
  P.red.q([len / 2, 0, -d], [-len / 2, 0, -d], [-len / 2, h, -d + bat], [len / 2, h, -d + bat]);
  P.brick.grid(n, 1, (u, v) => [(u - 0.5) * len, v * 1.6, 0.08 - bat * 0.16 * v], { uvf: (u, v, p) => [p[0], -p[1]], shade: (u, v) => 0.7 + 0.3 * v });
  P.stone.box(0, 1.6, -0.15, len, 0.2, 0.3, 0.8, 'k');
  P.brick.q([-len / 2, h, -bat], [len / 2, h, -bat], [len / 2, h, -d + bat], [-len / 2, h, -d + bat]);
  // corbelled brick courses under the parapet
  const z = -bat;
  P.red.run(-len / 2, len / 2, h - 0.7, z + 0.1, [[-0.1, 0], [0.05, 0], [0.05, 0.2], [0.15, 0.2], [0.15, 0.4], [0.25, 0.4], [0.25, 0.7], [-0.6, 0.7]], 0.9);
  P.red.box(0, h, z - 0.25, len, 0.7, 0.9, 1, 'b');
  // crenellations, each with a loophole and a glazed coping
  const step = 3.6, c = Math.floor(len / step);
  for (let i = 0; i < c; i++) {
    const x = -len / 2 + (i + 0.5) * len / c, w = 2.5, mh = 1.25, zz = z - 0.25;
    if (fine) {
      P.red.wall(x - w / 2, h + 0.7, x + w / 2, h + 0.7 + mh, zz + 0.4, [{ x, y: h + 1.05, w: 0.4, h: 0.45 }], 0.8);
      P.dark.fill({ x, y: h + 1.05, w: 0.4, h: 0.45 }, zz);
      P.red.box(x, h + 0.7, zz, w, mh, 0.8, 1, 'bft');
    } else P.red.box(x, h + 0.7, zz, w, mh, 0.8, 1, 'bt');
    P.roof.taper(x, h + 0.7 + mh, zz, w + 0.3, 1.15, 0.35, w - 0.2, 0.15, 1, { skip: '' });
  }
  P.roof.taper(0, h + 0.7, z - 0.25, len, 1.1, 0.12, len, 0.9, 0.9);
  // inner parapet with a tiled cap
  P.red.box(0, h, -d + bat + 0.3, len, 1.1, 0.6);
  P.roof.taper(0, h + 1.1, -d + bat + 0.3, len, 1.0, 0.35, len, 0.1);
  // stone drain spouts
  if (fine) for (let x = -len / 2 + 10; x < len / 2; x += 24) { P.stone.bar([x, h - 0.9, z], [x, h - 1.0, z + 1.3], 0.4, 0.35); }
}

// A low courtyard wall with a tiled coping, along local x.
export function yardWall(m, len, { h = 3.2, t = 0.6, wall = VERMILION, cap = GOLD, glazed = true, mat = 'redwall' } = {}) {
  const W = m.c(mat, wall), B = m.c('greybrick', 0x6e6c68), T = m.c(glazed ? 'glaze' : 'rooftile', cap);
  B.box(0, 0, 0, len, 0.9, t + 0.08);
  W.box(0, 0.9, 0, len, h - 0.9, t, 1, 'bt');
  W.run(-len / 2, len / 2, h - 0.3, t / 2, [[0, 0], [0.1, 0.05], [0.1, 0.15], [0.22, 0.2], [0.22, 0.3], [0, 0.3]]);
  m.at(0, 0, 0, PI, () => m.c(mat, wall).run(-len / 2, len / 2, h - 0.3, t / 2, [[0, 0], [0.1, 0.05], [0.1, 0.15], [0.22, 0.2], [0.22, 0.3], [0, 0.3]]));
  const o = t / 2 + 0.45, r = 0.55;
  for (const s of [1, -1]) {
    T.grid(Math.max(1, Math.round(len / 4)), 2, (u, v) => [s * (u - 0.5) * (len + 0.4), h + r * (v * 0.6 + v * v * 0.4), s * o * (1 - v)], { uvf: (u, v, p) => [p[0], -v * 1.2] });
    m.c('satin', 0x3a1a12).qn([-len / 2, h, s * o], [len / 2, h, s * o], [len / 2, h, 0], [-len / 2, h, 0], [0, -1, 0]);
    for (const e of [-1, 1]) W.tn([e * len / 2, h, s * o * 0.8], [e * len / 2, h, 0], [e * len / 2, h + r, 0], [e, 0, 0]);
  }
  T.box(0, h + r - 0.08, 0, len + 0.4, 0.22, 0.24);
  m.foot(0, 0, 0, len, h, t);
}

// ---------------------------------------------------------------- the Forbidden City seen across its moat
// The south wall runs east from a corner at (cx, cz); the west wall runs north from it. Water lies outside both.
export function forbiddenCity(k, cx, cz) {
  model(k, 0, 0, 0, 0, m => {
    const fine = !m.lo, P = palette(m), y = 0.6, H = 10, D = 8.5;
    const quay = m.c('ashlar', 0x8e8a80), walk = m.c('brickfloor', 0x7a766e);
    // embankment
    const ex = cx - 9, ez = cz + 9;
    const bank = (len) => {
      quay.grid(Math.round(len / 10), 3, (u, v) => [(u - 0.5) * len, lerp(-3, y, v), lerp(0.6, 0, v)], { uvf: (u, v, p) => [p[0], -p[1]], shade: (u, v) => 0.45 + 0.55 * smooth(0.2, 0.7, v) });
      quay.box(0, y - 0.25, -0.3, len, 0.4, 1.0, 1, 'b');
    };
    m.at(ex + 250, 0, ez, 0, () => bank(500)); m.at(ex, 0, ez - 250, -PI / 2, () => bank(500));
    walk.q([ex, y, ez], [ex + 500, y, ez], [ex + 500, y, ez - 500], [ex, y, ez - 500]);
    // walls
    const seg = (x, z, ry, len, f) => m.at(x, y, z, ry, () => palaceWall(m, len, { h: H, d: D, fine: f && fine, seed: x + z }));
    seg(cx + 80, cz, 0, 120, true); seg(cx + 320, cz, 0, 360, false);
    seg(cx, cz - 70, -PI / 2, 100, true); seg(cx, cz - 300, -PI / 2, 360, false);
    // the bastion under the tower
    const B = 26, bx = cx + 10, bz = cz - 10;
    P.red.taper(bx, y, bz, B, B, H, B - 2.6, B - 2.6, [0.8, 0.8, 1, 1], { skip: 'bt' });
    P.brick.taper(bx, y, bz, B + 0.16, B + 0.16, 1.6, B - 0.26, B - 0.26, 0.85, { skip: 'bt' });
    P.stone.ring(bx, y + 1.6, bz, B - 0.4, B - 0.4, [[0, 0], [0.15, 0], [0.15, 0.2], [0, 0.2]], 0.8);
    P.red.ring(bx, y + H - 0.7, bz, B - 2.4, B - 2.4, [[-0.1, 0], [0.1, 0], [0.1, 0.25], [0.25, 0.3], [0.3, 0.7], [-1, 0.7]], 0.9);
    P.brick.box(bx, y + H - 0.1, bz, B - 2.4, 0.1, B - 2.4);
    m.faces(B - 2.2, B - 2.2, len => {
      P.red.box(0, 0, -0.4, len, 0.7, 0.8);
      for (let i = 0; i < 7; i++) { const px = -len / 2 + (i + 0.5) * len / 7; P.red.box(px, 0.7, -0.4, 2.4, 1.2, 0.8, 1, 'bt'); P.dark.box(px, 1.05, 0.01, 0.4, 0.45, 0.02); P.roof.taper(px, 1.9, -0.4, 2.7, 1.15, 0.35, 2.2, 0.15, 1, { skip: '' }); }
    }, 'fl', bx, y + H, bz);
    // halls rising behind the walls
    const cheap = { fine: false, ribs: false, which: 'fl' };
    palaceHall(m, P, cx + 150, y, cz - 110, 0, { w: 60, d: 30, h: 11, base: 8, tiers: 2, k: 2.2, ...cheap });
    palaceHall(m, P, cx + 150, y, cz - 190, 0, { w: 44, d: 22, h: 9, base: 7, tiers: 2, kind: 'gable', k: 1.8, ...cheap });
    palaceHall(m, P, cx + 75, y, cz - 60, PI / 2, { w: 36, d: 16, h: 8, base: 4, kind: 'gable', k: 1.5, ...cheap, which: 'fk' });
    palaceHall(m, P, cx + 60, y, cz - 140, 0, { w: 30, d: 14, h: 8, base: 5, tiers: 2, kind: 'gable', k: 1.4, ...cheap });
    palaceHall(m, P, cx + 230, y, cz - 70, 0, { w: 40, d: 18, h: 9, base: 5, tiers: 2, k: 1.6, ...cheap });
    palaceHall(m, P, cx + 110, y, cz - 40, 0, { w: 50, d: 10, h: 8, base: 3, k: 1.2, ...cheap });
    // a gate tower far down the west wall
    m.at(cx + 4, y, cz - 260, -PI / 2, () => { P.red.taper(0, 0, 0, 70, 22, 12, 67, 19); for (const o of [-14, 0, 14]) P.dark.fill({ x: o, y: 0, w: 5, h: 8, arch: 1 }, 11.05); palaceHall(m, P, 0, 12, 0, 0, { w: 44, d: 14, h: 7, base: 0.5, tiers: 2, k: 1.5, ...cheap, which: 'f' }); });
  });
  cornerTower(k, cx + 10, 10.6, cz - 10, 0, 1.1);
}

// The open-fronted hall of a mountain temple and the walls around its court.
export function templeCourt(k, hz) {
  model(k, 0, 0, 0, 0, m => {
    const P = palette(m, { roof: 0x4e5256, wall: 0x7e2c22, stone: 0x9a968c, glazed: false }), y = 0.6, h = 5.6;
    terrace(P.stone, 0, 0, hz, 21, 11.4, y);
    P.red.box(0, y, hz - 4.5, 18, h, 0.5); for (const s of [-1, 1]) { P.red.box(s * 9, y, hz, 0.5, h, 9); P.brick.box(s * 9, y, hz, 0.6, 1.2, 9.1); P.brick.box(s * 6.5, y, hz + 4.3, 5, 1.1, 0.4); }
    for (let i = -3; i <= 3; i++) { pillar(P, i * 3, y, hz + 4.8, 0.28, h); pillar(P, i * 3, y, hz - 4.3, 0.26, h); if (Math.abs(i) === 1) pillar(P, i * 3, y, hz - 0.5, 0.26, h); }
    for (const s of [-1, 1]) for (const i of [1, 2]) doors(m, P, s * (i * 3 + 1.5), y + 1.1, hz + 4.4, 2.5, h - 2.0, { glow: 0.25 });
    P.wood.q([-9, y + h, hz - 4.5], [9, y + h, hz - 4.5], [9, y + h, hz + 4.8], [-9, y + h, hz + 4.8], 0.5);
    for (let i = -3; i <= 3; i++) P.green.box(i * 3, y + h - 0.6, hz, 0.35, 0.5, 9.4, 0.8, 't');
    architrave(m, P, 0, y + h - 0.7, hz + 0.2, 18.2, 9.4, 0.7, 0, 'frkl', true);
    P.col.box(0, y + h - 0.7, hz + 4.8, 18.4, 0.7, 0.4, 0.8, 'tf');
    const e = brackets(m, P, 0, y + h, hz + 0.2, 18.2, 9.4, 1.1, 1.4);
    roof(m, P, 0, e - 0.1, hz + 0.2, 23, 14.5, 5.4, { kind: 'gable', lift: 0.9, over: 2.2 });
    m.with(new THREE.Matrix4().makeRotationX(0.25).setPosition(0, y + h - 0.9, hz + 5.5), () => { P.gold.box(0, -0.6, 0, 2.9, 1.25, 0.1, 1, ''); P.o.pic('s_temple', 0, -0.55, 0.06, 2.7, 1.12); });
    // hanging lanterns
    for (const s of [-1, 1]) { m.g(1.6, 0xff5a28).ball(s * 4.5, y + 3.9, hz + 5.6, 0.35, 12, 1, 1.2); P.gold.cyl(s * 4.5, y + 4.28, hz + 5.6, 0.18, 0.1, 8); P.gold.cyl(s * 4.5, y + 3.42, hz + 5.6, 0.18, 0.1, 8); P.dark.rod([s * 4.5, y + 4.3, hz + 5.6], [s * 4.5, e, hz + 5.6], 0.015, 3); }
    // court walls
    const wall = { h: 3.5, wall: 0x7e2c22, cap: 0x4e5256, glazed: false };
    for (const s of [-1, 1]) { m.at(s * 15, 0, -2, s * PI / 2, () => yardWall(m, 36, wall)); m.at(s * 9.3, 0, 16, PI, () => yardWall(m, 11.4, wall)); m.at(s * 12.5, 0, -20, 0, () => yardWall(m, 5, wall)); }
    // side halls beyond the walls
    for (const s of [-1, 1]) palaceHall(m, P, s * 24, 0, -4, -s * PI / 2, { w: 18, d: 8, h: 4.5, base: 0.8, kind: 'gable', glow: 0.25, which: 'frl', ribs: false });
    // gate
    for (const s of [-1, 1]) for (const q of [-1, 1]) pillar(P, s * 3.2, 0, 16 + q * 1.2, 0.25, 4.4);
    architrave(m, P, 0, 3.8, 16, 6.6, 2.6, 0.6); const g = brackets(m, P, 0, 4.4, 16, 6.6, 2.6, 0.8);
    roof(m, P, 0, g - 0.1, 16, 9.5, 5.5, 2.4, { kind: 'gable', lift: 0.6, over: 1.4 });
    // stone kerb around the court and a paved way to the hall
    const K = m.c('ashlar', 0x8a867e);
    for (let z = -13; z < 14; z += 1.5) K.box(0, -0.05, z, 3, 0.07, 1.44, 0.85 + 0.1 * Math.sin(z * 3.1));
    for (const [x, z] of [[-10, -2], [10.5, 8]]) { K.lathe(x, 0, z, [[1.5, 0], [1.5, 0.45], [1.25, 0.45], [1.25, 0.3]], 8, { flat: true }); m.c('dirt', 0x3a2e24).lathe(x, 0.35, z, [[1.25, 0], [0, 0]], 8); }
  });
}
