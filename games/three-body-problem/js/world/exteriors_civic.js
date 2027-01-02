// Masonry landmarks and working buildings of Beijing: the cathedral, the university, the compound and their streets.
import { model } from './exteriors_arch.js';
import { roof, palette, brackets, architrave } from './exteriors_palace.js';
import { rng, lerp } from '../util.js';
import { leafOf, cellUV, CELL } from '../gfx/exteriors_flora.js';

const PI = Math.PI;
// moulding profiles [out, up]
export const cornice = (k = 1) => [[0, 0], [0.08, 0.04], [0.08, 0.14], [0.16, 0.2], [0.2, 0.3], [0.42, 0.36], [0.46, 0.4], [0.46, 0.56], [0.52, 0.62], [0.52, 0.7], [0, 0.74]].map(p => [p[0] * k, p[1] * k]);
export const course = (k = 1) => [[0, 0], [0.1, 0.05], [0.14, 0.1], [0.14, 0.28], [0.1, 0.32], [0, 0.34]].map(p => [p[0] * k, p[1] * k]);
export const plinth = (h = 1, k = 1) => [[0.14 * k, -0.5], [0.14 * k, h - 0.15], [0.1 * k, h - 0.08], [0, h]];

// A classical column with base, entasis and capital.
export function column(g, x, y, z, r, h, { n = 16, ionic = false, half = false } = {}) {
  const a = half ? { a0: -PI / 2, a1: PI / 2 } : {}, b = r * 0.9, c = r * (ionic ? 0.9 : 1.0), s0 = b, s1 = h - c;
  if (!half) g.box(x, y, z, r * 2.7, r * 0.35, r * 2.7);
  else g.box(x, y, z + r * 0.6, r * 2.7, r * 0.35, r * 1.2, 1, 'k');
  g.lathe(x, y, z, [[r * 1.3, r * 0.35], [r * 1.35, r * 0.5], [r * 1.2, r * 0.62], [r * 1.12, r * 0.7], [r * 1.18, r * 0.8], [r, b], [r, lerp(s0, s1, 0.35)], [r * 0.95, lerp(s0, s1, 0.7)], [r * 0.86, s1 - r * 0.15], [r * 0.95, s1 - r * 0.1], [r * 0.95, s1], [r * 0.9, s1 + r * 0.05], [r * 1.05, s1 + c * 0.4], [r * 1.25, s1 + c * 0.7]], n, a);
  g.box(x, y + h - c * 0.3, z + (half ? r * 0.65 : 0), r * 2.7, c * 0.3, half ? r * 1.3 : r * 2.7, 1, half ? 'k' : '');
  if (ionic) for (const s of [-1, 1]) {
    const zz = half ? r * 0.9 : r * 1.05;
    g.arc(x + s * r * 1.05, y + h - c * 0.62, z + zz - r * 0.3, 0, r * 0.42, r * 0.5, 0, PI * 2, 10);
    g.arc(x + s * r * 1.05, y + h - c * 0.62, z + zz + r * 0.2, r * 0.1, r * 0.25, r * 0.05, 0, PI * 2, 8, 0.8);
  }
}
// A flat pilaster on the face z = 0.
export function pilaster(g, x, y, w, h, d = 0.15, cap = g) {
  g.box(x, y, d / 2, w, h, d, 1, 'kb');
  cap.box(x, y, d * 0.7, w + 0.16, Math.min(0.5, h * 0.1), d * 1.4, 1, 'kb');
  cap.box(x, y + h - 0.3, d * 0.8, w + 0.2, 0.3, d * 1.6, 1, 'k'); cap.box(x, y + h - 0.45, d * 0.6, w + 0.08, 0.15, d * 1.2, 1, 'k');
}
// Alternating corner stones up the edge at x, running inward by `dir`.
export function quoins(g, x, y0, y1, dir, k = 1) {
  let i = 0; for (let y = y0; y < y1 - 0.3; y += 0.5 * k, i++) { const w = (i % 2 ? 0.55 : 0.9) * k; g.box(x + dir * (w / 2 - 0.04), y, 0.03, w, 0.44 * k, 0.1, 1, 'k'); }
}
// A row of small arches under a cornice (Lombard band).
export function corbelTable(g, x0, x1, y, s = 0.6) {
  const n = Math.max(1, Math.round((x1 - x0) / s)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * w; g.arc(x, y, 0, w * 0.3, w * 0.5, 0.12, 0, PI, 6); g.taper(x - w / 2, y - w * 0.5, 0.06, w * 0.2, 0.12, w * 0.5, w * 0.2, 0.14, 1, { skip: 'tk' }); }
}
export function dentils(g, x0, x1, y, z = 0.1, s = 0.2) { for (let x = x0 + s / 2; x < x1; x += s * 1.8) g.box(x, y, z, s, s * 1.2, s * 1.2, 0.95, 'tk'); }

// A window in an opening of a wall at z = 0.
export function windowIn(m, o, { depth = 0.25, frame, trim, kind = 'win0', glow = 0, bars = [2, 3], sill = true, head = false, seg = 8, sur = 0.12, shade = 1 } = {}) {
  const z = -depth;
  (glow ? m.o(glow) : m.o()).picf(kind, o, z, shade, seg);
  if (frame) {
    const t = 0.06, fz = z + 0.04, top = o.arch === 1 ? o.y + o.h - o.w / 2 : o.y + o.h;
    frame.surround({ ...o, x: o.x, y: o.y + t, w: o.w - 2 * t, h: o.h - 2 * t }, z, t, 0.06, 1, seg);
    if (!m.lo) {
      for (let i = 1; i < bars[0]; i++) frame.box(o.x - o.w / 2 + i * o.w / bars[0], o.y, fz, t * 0.8, (o.arch === 1 ? o.h - o.w / 2 + Math.sqrt(Math.max(0, (o.w / 2) ** 2 - (i * o.w / bars[0] - o.w / 2) ** 2)) : o.h), 0.05, 1, 'tbk');
      for (let j = 1; j < bars[1]; j++) frame.box(o.x, lerp(o.y, top, j / bars[1]), fz, o.w, t * 0.8, 0.05, 1, 'klr');
      if (o.arch === 1) frame.box(o.x, top, fz, o.w, t, 0.05, 1, 'klr');
    }
  }
  if (trim) {
    if (sur) trim.surround(o, 0, sur, 0.05, 1, seg, false);
    if (sill) trim.box(o.x, o.y - 0.12, 0.06, o.w + sur * 2 + 0.16, 0.12, 0.24, 1, 'k');
    if (head && o.arch === 1) trim.prism([[o.x - 0.14, o.y + o.h - 0.05], [o.x + 0.14, o.y + o.h - 0.05], [o.x + 0.2, o.y + o.h + sur + 0.15], [o.x - 0.2, o.y + o.h + sur + 0.15]], 0, 0.12);
    else if (head === 2) { const w = o.w / 2 + 0.3, y = o.y + o.h + 0.3; trim.box(o.x, y - 0.15, 0.1, w * 2, 0.15, 0.2, 1, 'k'); trim.prism([[o.x - w, y], [o.x + w, y], [o.x, y + w * 0.4]], 0, 0.16); }
    else if (head) trim.run(o.x - o.w / 2 - 0.2, o.x + o.w / 2 + 0.2, o.y + o.h + sur, 0, course(0.6));
  }
}
const pickWin = R => 'win' + R.pick([0, 0, 1, 2, 3, 4, 5, 0, 1]);

// A flight of steps rising toward -z, ending at z.
export function steps(g, x, y, z, w, h, { rise = 0.16, tread = 0.34, cheeks = true } = {}) {
  const n = Math.max(1, Math.round(h / rise)), r = h / n;
  for (let i = 0; i < n; i++) g.box(x, y, z + (n - i - 0.5) * tread, w, r * (i + 1), tread, 0.92 + (i % 2) * 0.05, 'bk');
  if (cheeks) for (const s of [-1, 1]) {
    const X = x + s * (w / 2 + 0.3), L = n * tread;
    const A = [[0, 0], [L, 0], [L, 0.35], [0.3, h + 0.3], [0, h + 0.3]];
    // extruded sideways
    for (const e of [-0.3, 0.3]) for (let i = 1; i < 4; i++) g.tn([X + e, y, z], [X + e, y + A[i][1], z + A[i][0]], [X + e, y + A[i + 1][1], z + A[i + 1][0]], [e, 0, 0]);
    for (let i = 1; i < 4; i++) { const a = A[i], b = A[i + 1]; g.qn([X - 0.3, y + a[1], z + a[0]], [X + 0.3, y + a[1], z + a[0]], [X + 0.3, y + b[1], z + b[0]], [X - 0.3, y + b[1], z + b[0]], [0, 1, 0.5]); }
  }
}
// Classical balustrade with turned balusters.
export function balusters(m, g, x0, x1, y, z, h = 0.9) {
  g.box((x0 + x1) / 2, y, z, x1 - x0, 0.15, 0.4); g.box((x0 + x1) / 2, y + h - 0.15, z, x1 - x0 + 0.05, 0.15, 0.42, 1, '');
  if (m.lo) { g.box((x0 + x1) / 2, y + 0.15, z, x1 - x0, h - 0.3, 0.15, 0.7, 'tb'); return; }
  const n = Math.floor((x1 - x0) / 0.32), H = h - 0.3;
  for (let i = 0; i < n; i++) g.lathe(x0 + (i + 0.5) * (x1 - x0) / n, y + 0.15, z, [[0.09, 0], [0.06, H * 0.1], [0.11, H * 0.35], [0.05, H * 0.75], [0.08, H]], 6);
}

// ---------------------------------------------------------------- St Joseph's, Wangfujing
// Grey brick Romanesque front with three belfries. The front faces +z; the facade plane is z = 0.
export function cathedral(k, x, y, z, ry = 0) {
  model(k, x, y, z, ry, m => {
    const fine = !m.lo, seg = fine ? 12 : 6;
    const B = m.c('greybrick', 0x8a8a8a), B2 = m.c('greybrick', 0x808082), T = m.c('concrete', 0xa8a49c), S = m.c('ashlar', 0x8a8884), Rf = m.c('rooftile', 0x4c4e52), D = m.c('matte', 0x141414), I = m.c('metal', 0x3a3a3a), Au = m.c('metal', 0xc8a050);
    const base = 1.0, W = 25;
    // podium and steps
    S.box(0, -0.5, -20, W + 1.5, base + 0.5, 44); m.foot(0, 0, -20, W, 20, 42);
    steps(S, 0, 0, 2, 22, base, { tread: 0.4 });
    const portal = (px, w, h, open) => {
      const o = { x: px, y: base + 0.01, w, h, arch: 1 };
      // receding orders of arches on colonnettes
      for (let i = 0; i < 3; i++) {
        const e = i * 0.28, oo = { x: px, y: o.y, w: w + e * 2, h: h + e, arch: 1 };
        T.surround(oo, 0.02 + i * 0.0, 0.26, 0.12 + i * 0.14, 1 - i * 0.04, seg, false);
        if (fine) for (const s of [-1, 1]) T.lathe(px + s * (w / 2 + e + 0.13), o.y, 0.12 + i * 0.14, [[0.16, 0], [0.16, 0.3], [0.1, 0.4], [0.1, h - w / 2 - 0.3], [0.16, h - w / 2 - 0.1], [0.16, h - w / 2]], 8);
      }
      const spring = o.y + h - w / 2;
      if (open) { m.o(6).pic('win0', px, o.y, -0.9, w, spring - o.y, [1.6, 1.05, 0.6]); for (const s of [-1, 1]) m.at(px + s * w / 2, 0, -0.85, -s * 1.2, () => { m.o().pic('tdoor', -s * w / 4, o.y, 0, w / 2, spring - o.y); m.c('satin', 0x3a2418).box(-s * w / 4, o.y, -0.05, w / 2, spring - o.y, 0.08); }); }
      else m.o().pic('tdoor', px, o.y, -0.9, w, spring - o.y);
      T.box(px, spring - 0.1, -0.8, w, 0.3, 0.2, 1, 'k');
      m.o(0.7).picf('rose', { x: px, y: spring - w / 2 + 0.1, w, h: w, arch: 4 }, -0.92, 1, 20);
      return o;
    };
    const lancet = (px, py, w, h, glow = 1.0, kind = 'stained') => ({ x: px, y: py, w, h, arch: 1, glow: glow * 0.6, kind });
    const dress = o => {
      if (o.kind === 'louvre') { windowIn(m, o, { depth: 0.6, trim: T, kind: 'louvre', seg, sur: 0.2, head: true }); return; }
      windowIn(m, o, { depth: 0.45, trim: T, kind: o.kind, glow: o.glow, seg, sur: 0.2, head: true, frame: I, bars: [2, 4] });
    };
    // the three towers
    const tower = (cx, w, hgt, mid) => {
      const d = w, z0 = mid ? 0.8 : 0.4, cz = z0 - d / 2;
      const tiers = mid ? [base, 11, 19.5, hgt] : [base, 11, 18, hgt];
      m.faces(w, d, (len, s) => {
        const front = s === 'f';
        for (let t = 0; t < 3; t++) {
          const y0 = tiers[t], y1 = tiers[t + 1], holes = [];
          let door = null;
          if (t === 0 && front) { door = portal(0, mid ? 3.2 : 2.4, mid ? 6.2 : 5, mid); holes.push(door); }
          if (t === 1 && (front || !mid)) {
            if (mid) holes.push({ x: 0, y: y0 + 1.6, w: 4.6, h: 4.6, arch: 4, rose: true });
            else for (const o of [-1.05, 1.05]) holes.push(lancet(o, y0 + 1.3, 1.3, 4.2, front ? 1.1 : 0.6));
          }
          if (t === 2) for (const o of mid ? [-1.9, 0, 1.9] : [-1.05, 1.05]) holes.push(lancet(o, y0 + 1.2, mid ? 1.25 : 1.3, y1 - y0 - 3.0, 0, 'louvre'));
          if (!front && t < 2 && (mid || s === 'k' || (s === 'r') === (cx < 0))) { B.box(0, y0, -0.1, len, y1 - y0, 0.2, 1, 'tbk'); continue; }
          if (!front && t === 0) { B.box(0, y0, -0.1, len, y1 - y0, 0.2, 1, 'tbk'); S.run(-len / 2, len / 2, y0, 0, plinth(1.2)); continue; }
          B.wall(-len / 2, y0, len / 2, y1, 0, holes, door ? 0.95 : 0.65, 1, seg);
          for (const o of holes) {
            if (o === door) continue;
            if (o.rose) {
              const cy = o.y + o.h / 2, r = o.w / 2;
              m.o(0.8).picf('rose', o, -0.5, 1, 24);
              T.arc(0, cy, -0.05, r, r + 0.3, 0.2, 0, PI * 2, 32); T.arc(0, cy, 0.1, r + 0.3, r + 0.5, 0.15, 0, PI * 2, 32, 0.95);
              T.arc(0, cy, -0.5, r * 0.3, r * 0.38, 0.15, 0, PI * 2, 16);
              for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; T.bar([Math.cos(a) * r * 0.35, cy + Math.sin(a) * r * 0.35, -0.42], [Math.cos(a) * r, cy + Math.sin(a) * r, -0.42], 0.1, 0.12); if (fine) T.arc(Math.cos(a + 0.26) * r * 0.78, cy + Math.sin(a + 0.26) * r * 0.78, -0.5, r * 0.14, r * 0.19, 0.12, 0, PI * 2, 10); }
              continue;
            }
            dress(o);
          }
          // corner piers and paired shafts
          for (const e of [-1, 1]) {
            B2.box(e * (len / 2 - 0.45), y0, 0.12, 0.9, y1 - y0, 0.24, 1, 'kb');
            if (front || t === 2) column(T, e * (len / 2 - 1.15), y0 + (t ? 0.3 : 1.2), 0.05, 0.2, y1 - y0 - (t ? 1.2 : 2.1), { n: fine ? 10 : 6, half: true });
          }
          if (fine && (front || t === 2)) corbelTable(T, -len / 2 + 1.4, len / 2 - 1.4, y1 - 0.75, 0.55);
          if (t === 0 && front) { for (const e of [-1, 1]) S.run(e < 0 ? -len / 2 : door.w / 2 + 0.9, e < 0 ? -door.w / 2 - 0.9 : len / 2, y0, 0.1, plinth(1.2)); }
        }
        if (mid && front) { T.box(0, 8.75, 0.1, 4.2, 1.5, 0.2, 1, 'k'); m.o().pic('s_church', 0, 8.85, 0.21, 3.9, 1.3); }
      }, 'frkl', cx, 0, cz);
      for (let t = 1; t < 3; t++) T.ring(cx, tiers[t] - 0.35, cz, w + 0.4, d + 0.4, cornice(0.7));
      T.ring(cx, hgt - 0.4, cz, w + 0.4, d + 0.4, cornice(1.1));
      B.box(cx, hgt, cz, w + 0.6, 0.45, d + 0.6);
      // corner pinnacles
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const px = cx + i * (w / 2 - 0.2), pz = cz + j * (d / 2 - 0.2); B2.box(px, hgt + 0.4, pz, 0.8, 1.2, 0.8); T.box(px, hgt + 1.6, pz, 1.0, 0.15, 1.0, 1, ''); T.lathe(px, hgt + 1.75, pz, [[0.45, 0], [0.3, 0.4], [0.02, 2.0]], 8); }
      // octagonal drum and ribbed dome
      const r = w * 0.4, y = hgt + 0.4, dh = mid ? 3.6 : 3.0, n = 8, fw = 2 * r * Math.tan(PI / 8);
      for (let i = 0; i < n; i++) m.at(cx, y, cz, i * PI / 4, () => m.at(0, 0, r, 0, () => {
        const o = { x: 0, y: 0.6, w: fw * 0.42, h: dh - 1.2, arch: 1 };
        B.wall(-fw / 2, 0, fw / 2, dh, 0, [o], 0.3, 1, 6); windowIn(m, o, { depth: 0.28, trim: T, kind: 'louvre', seg: 6, sur: 0.1, sill: false });
        T.lathe(fw / 2, 0, 0, [[0.14, 0], [0.12, dh]], 6);
      }));
      const R8 = r / Math.cos(PI / 8), oct = { a0: PI / 8, a1: PI / 8 + PI * 2, flat: true };
      T.lathe(cx, y + dh - 0.2, cz, [[R8, 0], [R8 + 0.25, 0.15], [R8 + 0.4, 0.3], [R8 + 0.4, 0.5], [R8, 0.55]], 8, oct);
      const prof = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI / 2; prof.push([Math.max(0.35, R8 * Math.cos(a) * (1 + 0.06 * Math.sin(a * 2))), R8 * 1.25 * Math.sin(a) ** 0.9]); }
      const dy = y + dh + 0.3;
      Rf.lathe(cx, dy, cz, prof, fine ? 32 : 16);
      for (let i = 0; i < 8; i++) { const a = PI / 8 + i * PI / 4; T.tube(prof.map(p => [cx + Math.sin(a) * (p[0] + 0.03), dy + p[1], cz + Math.cos(a) * (p[0] + 0.03)]), 0.09, 5); }
      const ty = dy + prof[10][1];
      T.lathe(cx, ty - 0.2, cz, [[0.6, 0], [0.6, 0.3], [0.4, 0.4], [0.4, 1.3], [0.55, 1.4], [0.3, 1.8], [0.1, 2.2]], 8);
      Au.ball(cx, ty + 2.3, cz, 0.25, 10);
      Au.box(cx, ty + 2.4, cz, 0.16, 3.0, 0.16, 1, ''); Au.box(cx, ty + 4.3, cz, 1.6, 0.16, 0.16, 1, '');
      for (const [a, b] of [[0.8, 4.38], [-0.8, 4.38], [0, 5.4]]) Au.ball(cx + a, ty + b, cz, 0.14, 6);
    };
    tower(0, 8.4, 27, true); tower(-9.2, 6.6, 23.5, false); tower(9.2, 6.6, 23.5, false);
    // bays between the towers
    for (const s of [-1, 1]) {
      const bx = s * 5.05, bw = 1.9;
      m.at(bx, 0, -0.4, 0, () => {
        const hs = [lancet(0, 4, 0.9, 4.5, 0.8), lancet(0, 12.5, 0.9, 3.5, 0.8)];
        B.wall(-bw / 2, base, bw / 2, 17.5, 0, hs, 0.5, 0.95, seg); hs.forEach(dress);
        S.run(-bw / 2, bw / 2, base, 0, plinth(1.2)); T.run(-bw / 2, bw / 2, 10.65, 0, cornice(0.6)); T.run(-bw / 2, bw / 2, 17.2, 0, cornice(0.8));
        balusters(m, T, -bw / 2, bw / 2, 17.8, -0.2);
      });
    }
    // nave and aisles
    const L = 40, nh = 18;
    B.box(0, base, -4 - L / 2, 12, nh, L, 0.95, 'b');
    m.at(0, base + nh, -4 - L / 2, PI / 2, () => gableRoof(Rf, B, L, 12, 5, 0.5));
    for (const s of [-1, 1]) {
      m.at(s * 11.5, 0, -4 - L / 2, s * PI / 2, () => {
        const n = 7, bay = L / n, hs = [];
        for (let i = 0; i < n; i++) hs.push(lancet(-L / 2 + (i + 0.5) * bay, 4, 1.8, 5.5, 0.7));
        B.wall(-L / 2, base, L / 2, 12, 0, hs, 0.5, 0.95, 6); hs.forEach(o => windowIn(m, o, { depth: 0.45, trim: T, kind: 'stained', glow: 0.5, seg: 6, sur: 0.18 }));
        for (let i = 0; i <= n; i++) { const px = -L / 2 + i * bay; B2.box(px, base, 0.5, 0.9, 7, 1.0, 1, 'kb'); B2.taper(px, base + 7, 0.5, 0.9, 1.0, 3.5, 0.9, 0.1, 1, { oz: -0.45, skip: 'kb' }); }
        S.run(-L / 2, L / 2, base, 0, plinth(1.2)); T.run(-L / 2, L / 2, 11.7, 0, cornice(0.7));
        Rf.q([-L / 2, 12.2, 0.3], [L / 2, 12.2, 0.3], [L / 2, 14.5, -5.5], [-L / 2, 14.5, -5.5], 1, [0, 0, L, 0, L, -6, 0, -6]);
        for (let i = 0; i < n; i++) { const o = { x: -L / 2 + (i + 0.5) * bay, y: 15.2, w: 1.6, h: 2.8, arch: 1 }; m.o(0.6).picf('stained', o, -5.45); T.surround(o, -5.5, 0.15, 0.1, 1, 6); }
      });
      B.box(s * 8.75, base, -4 - L, 5.5, 11, 0.3); B.tn([s * 11.5, 12, -4 - L], [s * 6, 12, -4 - L], [s * 6, 14.5, -4 - L], [0, 0, -1]); B.box(s * 8.75, base, -4.6, 5.5, 11, 0.3);
    }
  });
}
// A plain pitched roof along x.
export function gableRoof(R, W, w, d, h, o = 0.4, hip = false) {
  if (hip) { const i = Math.min(d / 2, w / 2); R.taper(0, 0, 0, w + o * 2, d + o * 2, h, Math.max(0.01, w - d), 0.01, 1, { skip: 't' }); R.box(0, h - 0.1, 0, Math.max(0.2, w - d), 0.25, 0.3); return; }
  const L = Math.hypot(h, d / 2 + o);
  for (const s of [1, -1]) {
    R.q([-s * (w / 2 + o), -o * h / (d / 2), s * (d / 2 + o)], [s * (w / 2 + o), -o * h / (d / 2), s * (d / 2 + o)], [s * (w / 2 + o), h, 0], [-s * (w / 2 + o), h, 0], 1, [0, 0, w, 0, w, -L, 0, -L]);
    R.qn([-w / 2 - o, -o * h / (d / 2), s * (d / 2 + o)], [w / 2 + o, -o * h / (d / 2), s * (d / 2 + o)], [w / 2 + o, -o * h / (d / 2), 0], [-w / 2 - o, -o * h / (d / 2), 0], [0, -1, 0], 0.4);
    W.tn([s * w / 2, 0, s * d / 2], [s * w / 2, 0, -s * d / 2], [s * w / 2, h, 0], [s, 0, 0]);
  }
  R.box(0, h - 0.1, 0, w + o * 2, 0.25, 0.3);
}

// ---------------------------------------------------------------- the Grand Auditorium at Tsinghua
export function auditorium(k, x, y, z, ry = 0, { s = 1, lit = 0 } = {}) {
  model(k, x, y, z, ry, m => m.at(0, 0, 0, 0, () => {
    const fine = !m.lo, seg = fine ? 10 : 6, R = rng(4);
    const B = m.c('brick', 0x8a4a38), T = m.c('concrete', 0xc4bcaa), Cu = m.c('precast', 0x5c7a6c), Cu2 = m.c('precast', 0x4c665a), F = m.c('satin', 0x3a2a20), Rf = m.c('rooftile', 0x55585a);
    const base = 1.6, W = 30, H = 13;
    const win = o => windowIn(m, o, { depth: 0.35, frame: F, trim: T, kind: pickWin(R), glow: R() < lit ? 1.5 : 0, seg, sur: 0.22, head: true, bars: [3, 4] });
    // cross-shaped body
    T.box(0, -0.5, -16, W + 1, base + 0.5, 34);
    const body = (w, d, cx, cz, which, bays) => m.faces(w, d, len => {
      const n = bays || Math.max(1, Math.round(len / 6)), hs = [];
      for (let i = 0; i < n; i++) hs.push({ x: -len / 2 + (i + 0.5) * len / n, y: base + 2.2, w: 2.8, h: 7.5, arch: 1 });
      B.wall(-len / 2, base, len / 2, base + H, 0, hs, 0.4, 1, seg); hs.forEach(win);
      T.run(-len / 2, len / 2, base, 0, plinth(1.4, 1.5)); 
      quoins(T, -len / 2, base + 1.4, base + H - 1, 1, 1.4); quoins(T, len / 2, base + 1.4, base + H - 1, -1, 1.4);
      T.run(-len / 2, len / 2, base + H - 1.2, 0, [[0, 0], [0.15, 0], [0.15, 1.2], [0, 1.2]]);
    }, which, cx, 0, cz);
    const ent = (w, d, cx, cz) => { T.ring(cx, base + H, cz, w, d, cornice(1.6)); T.box(cx, base + H + 1, cz, w + 0.4, 1.0, d + 0.4); m.at(cx, base + H + 1.6, cz, w >= d ? 0 : PI / 2, () => gableRoof(Rf, B, Math.max(w, d), Math.min(w, d), 3, 0, true)); };
    body(W + 12, 16, 0, -17, 'frl', 0); ent(W + 12, 16, 0, -17);
    body(22, 34, 0, -17, 'k'); ent(22, 34, 0, -17);
    B.box(0, base, -17, 21, H, 33, 1, 'bt'); B.box(0, base, -17, W + 11, H, 15, 1, 'bt');
    // portico of four Ionic columns
    m.at(0, 0, 0, 0, () => {
      const hs = [-6, 0, 6].map(px => ({ x: px, y: base + 0.01, w: 3.2, h: 8.5, arch: 1 }));
      B.wall(-11, base, 11, base + H, 0, hs, 0.6, 1, seg);
      for (const o of hs) { m.o(lit ? 1.5 : 0).pic('tdoor', o.x, o.y, -0.55, o.w, 5.5); m.o(lit ? 1.5 : 0).picf('win4', { ...o, y: o.y + 5.5, h: 3 }, -0.55, 1, seg); T.box(o.x, o.y + 5.4, -0.5, o.w, 0.3, 0.2); T.surround(o, 0, 0.3, 0.1, 1, seg, false); }
      for (const px of [-9, -3, 3, 9]) { column(T, px, base, 4.2, 0.75, H - 1.2, { n: fine ? 20 : 10, ionic: true }); pilaster(T, px, base, 1.4, H - 1.2, 0.3); }
      T.box(0, -0.5, 2.8, 23, base + 0.5, 5.6);
      steps(T, 0, 0, 5.6, 20, base, { tread: 0.4 });
      T.box(0, base + H - 1.2, 2.6, 21.5, 1.2, 5.4, 1, 'k');
      T.ring(0, base + H, 2.6, 21.5, 5.4, cornice(1.6));
      // pediment
      const py = base + H + 1.15, pw = 11.6, ph = 4.2;
      T.prism([[-pw + 0.8, py], [pw - 0.8, py], [0, py + ph - 0.4]], 0, 5.0, 0.9);
      for (const e of [-1, 1]) { T.bar([e * (pw + 0.6), py - 0.1, 5.2], [0, py + ph + 0.2, 5.2], 1.4, 0.6, 1, { side: [0, 0, 1] }); Rf.qn([e * (pw + 0.6), py + 0.2, 5.9], [0, py + ph + 0.5, 5.9], [0, py + ph + 0.5, -2], [e * (pw + 0.6), py + 0.2, -2], [e, 2, 0]); }
      if (fine) dentils(T, -10.5, 10.5, base + H + 0.25, 5.6, 0.22);
    });
    // drum and copper dome
    const dz = -17, dy = base + H + 1.5, r = 11.5;
    B.lathe(0, dy, dz, [[r, 0], [r, 6]], 32);
    T.lathe(0, dy + 5.6, dz, [[r, 0], [r + 0.3, 0.2], [r + 0.7, 0.5], [r + 0.7, 0.9], [r, 1.0]], 32);
    for (let i = 0; i < 16; i++) m.at(0, dy, dz, i / 16 * PI * 2, () => m.at(0, 0, r - 0.05, 0, () => { const o = { x: 0, y: 2.6, w: 1.6, h: 2.4, arch: 1 }; m.o().picf('win0', o, 0.08); T.surround(o, 0, 0.2, 0.2); pilaster(T, 2.25, 1.5, 0.8, 4.1, 0.3); }));
    const prof = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI / 2 * 0.93; prof.push([r * 0.98 * Math.cos(a), r * 0.78 * Math.sin(a)]); }
    Cu.lathe(0, dy + 6.5, dz, prof, fine ? 48 : 20);
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; Cu2.tube(prof.map(p => [Math.sin(a) * (p[0] + 0.05), dy + 6.5 + p[1], dz + Math.cos(a) * (p[0] + 0.05)]), 0.16, 5); }
    const ty = dy + 6.5 + prof[12][1];
    T.lathe(0, ty - 0.3, dz, [[1.8, 0], [1.8, 0.6], [1.4, 0.7], [1.4, 2.6], [1.7, 2.8]], 12); Cu.lathe(0, ty + 2.5, dz, [[1.7, 0], [1.2, 1], [0.3, 1.8], [0.05, 3.5]], 12);
    m.foot(0, 0, -16, W, 15, 34);
  }, s));
}

// ---------------------------------------------------------------- teaching blocks and offices
/* A long institutional block. style: 'campus' red brick with stone dressings, 'soviet' 1950s with a Chinese roof,
 * 'office' 1980s tiled concrete with a porte-cochère. Front faces +z, centred on the origin. */
export function institute(k, x, y, z, ry, { w = 60, d = 14, floors = 3, fh = 3.8, style = 'campus', wall, wc, roofC, lit = 0, seed = 1, which = 'frl', detail = 1, entry = true, ac = 0, broken = 0 } = {}) {
  model(k, x, y, z, ry, m => {
    const R = rng(seed), fine = !m.lo && detail > 0.5;
    const st = { campus: ['brick', 0x8c4c3a, 0xc8c0b0, 0x4a4c50, 0xd8d4c8], soviet: ['brick', 0x8a5a48, 0xc4bcae, 0x4e6a5c, 0x5a6a58], office: ['tile', 0xc8c4b8, 0x9a968e, 0x666666, 0x8a8e90], grey: ['greybrick', 0x7c7c7c, 0xb8b4aa, 0x48494c, 0x6a2a20] }[style];
    const B = m.c(wall || st[0], wc || st[1]), T = m.c('concrete', st[2]), Rf = m.c('rooftile', roofC || st[3]), F = m.c('satin', st[4]);
    const base = style === 'office' ? 0.9 : 1.0, H = base + floors * fh, office = style === 'office';
    const bayW = office ? 3.6 : 3.8;
    m.foot(0, 0, 0, w, H, d);
    const S = m.c('ashlar', 0x8a867e);
    S.box(0, -0.5, 0, w + 0.3, base + 0.5, d + 0.3, 1, 'bt'); S.ring(0, 0, 0, w, d, plinth(base, 1.2));
    const facade = (len, front, proj) => {
      let n = Math.max(1, Math.floor(len / bayW)); if (front && entry) n |= 1; const b = len / n, hs = [];
      for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
        const px = -len / 2 + (i + 0.5) * b, py = base + f * fh;
        if (front && entry && f === 0 && i === n >> 1) { hs.push({ x: px, y: base + 0.01, w: Math.min(3, b - 0.8), h: fh - 0.6, arch: style === 'campus' ? 1 : 0, door: true }); continue; }
        if (front && entry && proj && office && f === 0 && Math.abs(i - (n >> 1)) === 1) { hs.push({ x: px, y: base + 0.01, w: b - 0.8, h: fh - 0.6, door: true }); continue; }
        const arch = style === 'campus' && (f === 0 || (proj && f === floors - 1)) ? 1 : 0;
        hs.push({ x: px, y: py + 0.95, w: office ? b * 0.68 : b * 0.48, h: fh - (office ? 1.7 : 1.6), arch, f });
      }
      const dep = fine ? 0.28 : 0.15;
      B.wall(-len / 2, base, len / 2, H, 0, hs, dep, 1, 6);
      for (const o of hs) {
        if (o.door) { m.o(lit ? 0.6 : 0).picf(office ? 'gdoor' : 'tdoor', o, -dep, lit ? [1.2, 1, 0.8] : 1); T.surround(o, 0, 0.25, 0.12, 1, 6, false); continue; }
        const on = R() < lit, kind = broken && R() < broken ? R.pick(['win6', 'win7']) : office ? R.pick(['win0', 'win2', 'win2', 'win3', 'win1']) : pickWin(R);
        if (fine) windowIn(m, o, { depth: dep - 0.02, frame: F, trim: T, kind, glow: on ? (office ? 1.6 : 1.3) : 0, seg: 6, sur: office ? 0 : 0.12, head: style === 'campus' && o.arch === 1, bars: office ? [3, 2] : [2, 3], shade: on ? (v => [v * 1.25, v, v * 0.7])(R.range(0.6, 1.2)) : 1 });
        else { m.o(on ? 1.4 : 0).picf(kind, o, -dep + 0.02, 1, 6); T.box(o.x, o.y - 0.12, 0.05, o.w + 0.2, 0.12, 0.2, 1, 'kb'); F.box(o.x, o.y, -dep + 0.05, 0.07, o.h, 0.04, 1, 'tbk'); }
        if (ac && R() < ac) { const ax = o.x + o.w / 2 - 0.4; m.c('satin', 0xb8b6b0).box(ax, o.y - 0.85, 0.2, 0.8, 0.55, 0.3, 1, 'k'); m.o().pic('ac', ax, o.y - 0.85, 0.36, 0.8, 0.55); }
      }
      if (office) {
        for (let i = 0; i <= n; i++) T.box(-len / 2 + i * b, base, 0.15, 0.5, H - base, 0.3, 1, 'kb');
        for (let f = 1; f <= floors; f++) T.box(0, base + f * fh - 0.3, 0.1, len, 0.35, 0.2, 0.95, 'k');
      } else {
        T.run(-len / 2, len / 2, base + fh - 0.15, 0, course(1));
        if (style === 'soviet') for (let i = 0; i <= n; i += proj ? 1 : 2) pilaster(proj ? T : B, -len / 2 + i * b, base + fh + 0.2, 0.7, H - base - fh - 0.8, 0.18, T);
        if (style !== 'soviet' && fine) { quoins(T, -len / 2, base, H - 0.6, 1, 1.2); quoins(T, len / 2, base, H - 0.6, -1, 1.2); }
      }
      if (fine) for (let i = 2; i < n; i += 5) m.c('metal', 0x555555).rod([-len / 2 + i * b + 0.5, 0.2, 0.15], [-len / 2 + i * b + 0.5, H, 0.15], 0.06, 5);
    };
    const cw = entry && w > 30 ? Math.min(20, Math.round(w * 0.28 / bayW) * bayW + 0.4) : 0, pj = office ? 1.5 : 2.2, ch = H + (office ? 1.5 : fh * 0.6);
    m.faces(w, d, (len, s) => {
      if (s === 'f' && cw) { const side = (w - cw) / 2; for (const e of [-1, 1]) m.at(e * (cw / 2 + side / 2), 0, 0, 0, () => facade(side, false)); }
      else facade(len, s === 'f');
    }, which);
    for (const s of 'frkl') if (!which.includes(s)) m.faces(w, d, len => B.q([-len / 2, base, 0], [len / 2, base, 0], [len / 2, H, 0], [-len / 2, H, 0]), s);
    const crown = (cx, cz, W, D, top) => {
      if (office) { T.box(cx, top, cz, W + 0.5, 1.1, D + 0.5, 1, ''); m.c('concrete', 0x555555).box(cx, top + 1.1, cz, W - 0.5, 0.02, D - 0.5); return; }
      T.ring(cx, top - 0.6, cz, W, D, cornice(1.2));
      if (style === 'soviet') {
        const P = palette(m, { roof: roofC || st[3], wall: 0x8a3a2c });
        P.red.box(cx, top + 0.2, cz, W - 0.4, 0.5, D - 0.4, 1, 'bt');
        architrave(m, P, cx, top + 0.3, cz, W - 0.4, D - 0.4, 0.6, 0, which);
        const e = brackets(m, P, cx, top + 0.9, cz, W - 0.4, D - 0.4, 1, 1.8, which);
        roof(m, P, cx, e - 0.1, cz, W + 2.6, D + 2.6, Math.min(W, D) * 0.36, { kind: 'gable', lift: 0.7, over: 1.5, ribs: false, fine, beasts: 3 });
      } else {
        m.at(cx, top + 0.25, cz, W >= D ? 0 : PI / 2, () => gableRoof(Rf, B, Math.max(W, D), Math.min(W, D), Math.min(W, D) * 0.3, 0.5, true));
        if (W > 20) for (let i = -1; i <= 1; i += 2) { B.box(cx + i * W * 0.3, top, cz - 1, 1.2, D * 0.3 + 1.5, 1.6); T.box(cx + i * W * 0.3, top + D * 0.3 + 1.5, cz - 1, 1.5, 0.25, 1.9, 1, ''); }
      }
    };
    crown(0, 0, w, d, H);
    if (cw) {
      const cz = d / 2 + pj - d / 2;
      m.at(0, 0, d / 2 + pj, 0, () => { facade(cw, true, true); if (ch > H) { B.box(0, H, -0.1, cw, ch - H, 0.2, 1, 'k'); if (!office) { T.box(0, H + 0.3, 0.05, cw * 0.5, ch - H - 1.0, 0.1, 1, 'k'); } } });
      for (const e of [-1, 1]) B.box(e * cw / 2, base, d / 2 + pj / 2 - 0.5, 0.3, ch - base, pj + 1);
      B.box(0, H, cz - 0.1, cw, ch - H, d - 0.2, 1, 'bf');
      S.box(0, -0.5, d / 2 + pj / 2, cw + 0.3, base + 0.5, pj + 0.3);
      crown(0, cz, cw, d, ch);
      const fz = d / 2 + pj;
      if (office) {
        // porte-cochère
        S.box(0, -0.3, fz + 3, cw, base + 0.3, 6); steps(S, 0, 0, fz + 6, cw - 2, base, { cheeks: false });
        T.box(0, base + 4.2, fz + 3.2, cw + 1, 0.9, 6.6, 1, 'k'); m.c('satin', 0x6a2a24).box(0, base + 4.5, fz + 6.52, cw + 1.05, 0.25, 0.05);
        for (const e of [-1, 1]) for (const q of [0.5, 0.85]) { T.cbox(e * cw * q / 2 * 1.05, base, fz + 5.6, 0.7, 4.2, 0.7, 0.05); m.foot(e * cw * q / 2, 0, fz + 5.6, 0.7, 4, 0.7); }
        if (lit) for (let i = -2; i <= 2; i++) m.g(3, 0xffe0b0).box(i * cw / 6, base + 4.15, fz + 3.2, 0.8, 0.05, 0.8, 1, 't');
        // plant and a mast on the roof
        T.box(w * 0.3, H + 1, -2, 6, 3, 5); m.c('metal', 0x777777).rod(-w * 0.3, H, 0, -w * 0.3, H + 12, 0, 0.12, 5, 1, 0.04);
      } else {
        S.box(0, -0.3, fz + 1.5, 10, base + 0.3, 3); steps(S, 0, 0, fz + 3, 8, base);
        for (const e of [-1, 1]) for (const q of [2.2, 4.2]) column(T, e * q, base, fz + 2.4, 0.32, fh + 0.2, { n: fine ? 14 : 8 });
        T.box(0, base + fh + 0.2, fz + 1.45, 10, 0.7, 2.9, 1, 'k'); T.ring(0, base + fh + 0.9, fz + 1.45, 10, 2.9, course(1.2));
        balusters(m, T, -4.9, 4.9, base + fh + 1.3, fz + 2.7);
      }
    } else if (entry) { S.box(0, -0.3, d / 2 + 0.8, 5, base + 0.3, 1.6); steps(S, 0, 0, d / 2 + 1.6, 4, base); T.box(0, base + fh - 0.3, d / 2 + 0.9, 5, 0.3, 1.8, 1, 'k'); }
  });
}

// ---------------------------------------------------------------- smaller things of the street
// A hutong courtyard house: grey brick, tiled roof, along x.
export function siheyuan(m, x, y, z, ry, { w = 12, d = 6, h = 3.4, R = Math.random, gate = false } = {}) {
  m.at(x, y, z, ry, () => {
    const B = m.c('greybrick', 0x74757a), W = m.c('satin', 0x6e2a20), Rf = m.c('rooftile', 0x55575a), T = m.c('concrete', 0x8a8884);
    B.box(0, 0, 0, w, h, d, 0.9 + R() * 0.2, 'bt');
    T.box(0, 0, 0, w + 0.2, 0.45, d + 0.2);
    const n = Math.max(1, Math.round(w / 3.5));
    for (let i = 0; i < n; i++) { const px = -w / 2 + (i + 0.5) * w / n; W.box(px - w / n / 2 + 0.3, 0.45, d / 2 + 0.03, 0.25, h - 0.45, 0.1, 1, 'k'); m.o().pic(i === (n >> 1) ? 'door' : 'door2', px, i === (n >> 1) ? 0.45 : 1.2, d / 2 + 0.02, w / n - 1.2, i === (n >> 1) ? h - 0.9 : h - 1.7, 0.8); }
    m.at(0, h, 0, 0, () => {
      const rh = d * 0.36, o = 0.6;
      for (const s of [1, -1]) {
        Rf.grid(2, 4, (u, v) => [s * (u - 0.5) * (w + 0.5), rh * (0.5 * v + 0.5 * v * v) - 0.2 * (1 - v), s * (d / 2 + o) * (1 - v)], { uvf: (u, v, p) => [p[0], -v * d * 0.6] });
        W.qn([-w / 2, h - 0.2, s * (d / 2 + o)], [w / 2, h - 0.2, s * (d / 2 + o)], [w / 2, h, s * d / 2], [-w / 2, h, s * d / 2], [0, -1, 0], 0.5);
        B.tn([s * w / 2, h, s * d / 2], [s * w / 2, h, -s * d / 2], [s * w / 2, h + rh, 0], [s, 0, 0]);
      }
      Rf.box(0, rh - 0.1, 0, w + 0.5, 0.35, 0.35);
      for (const s of [-1, 1]) Rf.bar([s * (w / 2 - 0.2), rh + 0.1, 0], [s * (w / 2 + 0.4), rh + 0.7, 0], 0.25, 0.3, 1, { w2: 0.15, h2: 0.12 });
    });
  });
}

// Iron railings between masonry piers, along local x.
export function railings(m, len, { h = 2.2, every = 4, pier = ['greybrick', 0x77787a], iron = 0x222426, base = 0.6 } = {}) {
  const P = m.c(...pier), T = m.c('concrete', 0x9a9890), I = m.c('metal', iron), n = Math.max(1, Math.round(len / every)), b = len / n;
  P.box(0, 0, 0, len, base, 0.4); T.box(0, base, 0, len, 0.1, 0.5, 1, '');
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + i * b;
    P.cbox(x, 0, 0, 0.6, h + 0.3, 0.6, 0.03); T.cbox(x, h + 0.3, 0, 0.75, 0.14, 0.75, 0.03); T.taper(x, h + 0.44, 0, 0.6, 0.6, 0.2, 0.2, 0.2); T.ball(x, h + 0.75, 0, 0.16, 8);
    if (i === n) break;
    for (const y of [base + 0.3, h - 0.25, h - 0.5]) I.box(x + b / 2, y, 0, b, 0.05, 0.05, 1, 'lr');
    const gap = m.lo ? 0.4 : 0.16;
    for (let t = 0.4; t < b - 0.35; t += gap) { I.box(x + t, base + 0.1, 0, 0.025, h - base - 0.1, 0.025, 1, 'tb'); if (!m.lo) I.taper(x + t, h, 0, 0.06, 0.06, 0.14, 0.005, 0.005); }
  }
  m.foot(0, 0, 0, len, base, 0.4);
}

// A rendered perimeter wall with piers and coping, along local x.
export function perimeter(m, len, { h = 2.8, c = 0xb0aa9c, mat = 'plaster', every = 5, wire = false } = {}) {
  const W = m.c(mat, c), T = m.c('concrete', 0x8a8880), n = Math.max(1, Math.round(len / every)), b = len / n;
  W.grid(n * 2, 3, (u, v) => [(u - 0.5) * len, v * h, 0.15], { uvf: (u, v, p) => [p[0], -p[1]], shade: (u, v) => 0.75 + 0.25 * v });
  W.box(0, 0, 0, len, h, 0.3, 0.95, 'bft');
  T.box(0, 0, 0, len, 0.5, 0.36); T.taper(0, h, 0, len, 0.5, 0.15, len, 0.15, 1, { skip: '' });
  for (let i = 0; i <= n; i++) { const x = -len / 2 + i * b; W.box(x, 0, 0, 0.55, h + 0.15, 0.55); T.taper(x, h + 0.15, 0, 0.7, 0.7, 0.2, 0.3, 0.3, 1, { skip: '' }); if (wire) m.c('metal', 0x444444).bar([x, h + 0.2, 0], [x, h + 0.8, 0.3], 0.04); }
  if (wire) for (let j = 1; j <= 3; j++) m.c('metal', 0x444444).rod([-len / 2, h + 0.2 + j * 0.18, j * 0.09], [len / 2, h + 0.2 + j * 0.18, j * 0.09], 0.008, 3);
  m.foot(0, 0, 0, len, h, 0.4);
}

// A kerbed planting bed.
export function bed(m, x, z, w, d, { h = 0.4, c = 0x9a968e, y = 0 } = {}) {
  const T = m.c('concrete', c), E = m.c('dirt', 0x4a3a2c);
  for (const s of [-1, 1]) { T.cbox(x, y, z + s * d / 2, w + 0.2, h, 0.2, 0.03); T.cbox(x + s * w / 2, y, z, 0.2, h, d - 0.2, 0.03); }
  E.q([x - w / 2, y + h - 0.08, z + d / 2], [x + w / 2, y + h - 0.08, z + d / 2], [x + w / 2, y + h - 0.08, z - d / 2], [x - w / 2, y + h - 0.08, z - d / 2]);
  m.foot(x, y, z, w, h, d);
}

// A clipped hedge: a dark core clothed in sprays of leaf.
export function hedge(m, x0, z0, x1, z1, { h = 0.9, w = 0.8, y = 0, c = 0x34461e, seed = 1 } = {}) {
  const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), G = m.c('grass', c);
  m.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, () => {
    const n = Math.max(2, Math.round(len / (m.lo ? 1.5 : 0.5)));
    const sec = [[0.5, 0], [0.55, 0.5], [0.5, 0.85], [0.3, 1], [-0.3, 1], [-0.5, 0.85], [-0.55, 0.5], [-0.5, 0]];
    const P = (u, v, k = 0.9) => { const f = v * 7, i = Math.min(6, Math.floor(f)), t = f - i, X = (u - 0.5) * len, e = Math.min(1, Math.min(u, 1 - u) * len / 0.3), j = 1 + 0.06 * Math.sin(X * 5.1 + v * 9 + seed) + 0.04 * Math.sin(X * 11.3 - v * 7); return [X, lerp(sec[i][1], sec[i + 1][1], t) * h * j * k * (0.7 + 0.3 * e), lerp(sec[i][0], sec[i + 1][0], t) * w * j * k * (0.5 + 0.5 * e)]; };
    G.grid(n, 7, (u, v) => P(u, v), { uvf: (u, v) => [u * len * 2, v * 4], shade: (u, v) => 0.25 + 0.35 * Math.sin(v * PI) });
    const R = rng(Math.abs(Math.round(seed * 31 + len * 7)) + 1), o = m.world(0, 0, 0), S = leafOf(m.k, o.x, o.z);
    const far = Math.hypot(o.x, o.z) > 55, size = (far ? 0.9 : 0.55) * (m.lo ? 1.4 : 1), count = Math.round(len * (2 * h + w) / (size * size) * 2.2);
    for (let i = 0; i < count; i++) {
      const u = R(), v = R.range(0.04, 0.96), p = P(u, v, 0.97), q = P(u, Math.min(1, v + 0.03), 0.97);
      // outward normal of the section
      let ny = -(q[2] - p[2]), nz = q[1] - p[1]; const l = Math.hypot(ny, nz) || 1; ny /= l; nz /= l;
      const C = m.world(p[0], p[1], p[2]), N = m.world(p[0] + R.range(-0.5, 0.5), p[1] + ny, p[2] + nz).sub(C).normalize();
      // a card lying roughly along the surface, turned at random
      const A = m.world(p[0] + 1, p[1], p[2]).sub(C).normalize(), B = N.clone().cross(A).normalize(); A.crossVectors(B, N);
      const r = R() * 6.28, cs = Math.cos(r), sn = Math.sin(r), s = size * R.range(0.8, 1.25) / 2, lift = R.range(0.1, 0.45);
      const U = A.clone().multiplyScalar(cs).addScaledVector(B, sn), V = A.clone().multiplyScalar(-sn).addScaledVector(B, cs).addScaledVector(N, lift).normalize();
      const [u0, v0, u1, v1] = cellUV(R() < 0.6 ? CELL.birch : CELL.broad), b = S.k, t = R.range(0.6, 0.95), open = 0.35 + 0.65 * Math.sin(v * PI) ** 0.7;
      for (const [i2, j2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const X = C.x + (U.x * i2 + V.x * j2) * s, Y = Math.max(o.y, C.y + (U.y * i2 + V.y * j2) * s), Z = C.z + (U.z * i2 + V.z * j2) * s;
        S.v(X, Y, Z, N.x + U.x * i2 * 0.3, N.y + 0.35, N.z + U.z * i2 * 0.3, i2 < 0 ? u0 : u1, j2 < 0 ? v0 : v1, t * 0.85, t, t * 0.8, 0.01, 0.004, open, 0);
      }
      S.quad(b, b + 1, b + 2, b + 3);
    }
  });
}

// A shop-lined street block of the 1990s, front at z = 0.
export function shophouse(m, w, { floors = 4, d = 14, R, c = 0xb8b0a0, mat = 'tile', lit = 0.3, glow = 0 } = {}) {
  const B = m.c(mat, c), T = m.c('concrete', 0x8a8884), F = m.c('metal', 0x8a8c8e), fh = 3.2, g0 = 4.5, H = g0 + floors * fh;
  B.box(0, 0, -d / 2 - 0.3, w, H, d - 0.6, 1, 'b');
  const n = Math.max(1, Math.round(w / 6)), b = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * b, open = R() < 0.6;
    T.box(x - b / 2, 0, -0.15, 0.6, g0, 0.6, 1, 'kb');
    m.o(open ? glow : 0).pic(open ? 'shop' : 'shutter', x, 0, -0.28, b - 0.6, 3.2);
    const sg = ['s_shop1', 's_shop2', 's_shop3', 's_shop4'][Math.floor(R() * 4)];
    T.box(x, 3.3, 0.1, b - 0.2, 1.2, 0.4, 0.8, 'k'); m.o(glow).pic(sg, x, 3.35, 0.31, Math.min(b - 0.4, sg === 's_shop4' ? 2.2 : 4.4), 1.1);
    if (R() < 0.3) m.at(x + b / 2, 0, 0.8, PI / 2, () => { const v = R() < 0.5; for (const e of [0, PI]) m.at(0, 0, 0, e, () => m.o(glow).pic(v ? 's_v1' : 's_v2', 0, g0 + 1, 0.06, 1, v ? 4 : 2.6)); F.box(0, g0 + 1, 0, 1.05, v ? 4 : 2.6, 0.1); });
  }
  const k = Math.max(1, Math.floor(w / 3.4)), kb = w / k, hs = [];
  for (let f = 0; f < floors; f++) for (let i = 0; i < k; i++) hs.push({ x: -w / 2 + (i + 0.5) * kb, y: g0 + f * fh + 0.9, w: kb * 0.6, h: 1.6 });
  B.wall(-w / 2, g0, w / 2, H, 0, hs, 0.25);
  for (const o of hs) { const on = R() < lit; m.o(on ? 1.5 : 0).picf(pickWin(R), o, -0.22, on ? R.range(0.5, 1.1) : 1); F.box(o.x, o.y, -0.18, 0.06, o.h, 0.04, 1, 'tbk'); T.box(o.x, o.y - 0.1, 0.05, o.w + 0.2, 0.1, 0.2, 1, 'kb'); if (R() < 0.35) { m.c('satin', 0xb0aea8).box(o.x + 0.5, o.y - 0.75, 0.18, 0.8, 0.55, 0.3, 1, 'k'); m.o().pic('ac', o.x + 0.5, o.y - 0.75, 0.34, 0.8, 0.55); } }
  T.box(0, H, -d / 2, w + 0.3, 0.8, d + 0.3, 1, '');
}
