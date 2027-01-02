// Pieces shared by the homecoming sets.
import { PI, TAU } from '../../afternoon/view/kit.js';
import { bush } from '../../afternoon/view/parts.js';

export const KIT2 = 'assets/homecoming/kit.glb';

// A swag of cloth between two points.
export function swag(k, mat, a, b, sag = 0.4, depth = 0.5) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
  k.grid(mat, k.lo ? 8 : 16, k.lo ? 3 : 8, (u, v) => {
    const s = Math.sin(PI * u), f = Math.sin(v * 5 * PI) * 0.03 + Math.sin(v * PI) * 0.08;
    return [a[0] + dx * u + nx * f, a[1] + (b[1] - a[1]) * u - sag * s - depth * (0.2 + 0.8 * s) * v, a[2] + dz * u + nz * f];
  }, { su: L, sv: depth });
}
// A curtain gathered at the waist, hanging from (x, top, z).
export function tiedDrape(k, mat, x, z, top, w = 1.4, ry = 0, dir = 1) {
  k.at(x, 0, z, ry, () => k.grid(mat, k.lo ? 10 : 20, k.lo ? 8 : 14, (u, v) => {
    const y = top * v, tie = 1.4, g = y > tie ? Math.exp(-(((y - tie) / 1.3) ** 2)) : Math.max(0.5, 1 - (tie - y) * 0.4);
    return [dir * u * w * (1 - 0.85 * g), y, 0.07 * Math.sin(u * 5 * TAU) * (1 - g * 0.6)];
  }, { su: w, sv: top }));
}
// A great curtain of silk hung from a beam, billowing down into a tie at x = 0. `dir` points away from the opening.
export function greatDrape(k, mat, top, tie, w, dir, o = {}) {
  const folds = o.folds || 9, nu = k.lo ? 18 : 40, nv = k.lo ? 10 : 20, neck = 0.2, back = o.back || 0, lean = o.lean || 0;
  const at = (u, v) => {
    const y = top * v;
    let inner, outer, full;
    if (y >= tie) {
      const q = (y - tie) / (top - tie);               // 0 at the tie, 1 at the beam
      const belly = 1 - (1 - q) ** 2.6;                 // swells out quickly above the tie
      inner = -neck - (w * 0.62 - neck) * belly - lean * q;
      outer = neck + (w * 0.38 - neck) * (1 - (1 - q) ** 1.8);
      full = 0.25 + 0.75 * Math.min(1, q * 2.2);
    } else {
      const q = 1 - y / tie;
      inner = -neck - 0.42 * q ** 1.4; outer = neck + 0.3 * q ** 1.4; full = 0.25 + 0.5 * q;
    }
    const x = inner + (outer - inner) * u, ph = u * folds * TAU + Math.sin(u * 9 + 0.7) * 1.1 + Math.sin(u * 5 + v * 4) * 0.6;
    const amp = (0.02 + 0.05 * full) * (0.7 + 0.45 * Math.sin(u * 17.3 + 1));
    const bulge = Math.sin(u * PI) * 0.28 * full;
    const pool = y < 0.12 ? (0.12 - y) * 1.5 : 0;
    return [dir * (x + (u - 0.5) * pool), y, Math.sin(ph) * amp + bulge + back + pool];
  };
  k.grid(mat, nu, nv, at, { su: w * 1.6, sv: top, flip: dir < 0 });
}
// Festoon of bulbs.
export function festoon(k, a, b, sag = 0.5, gap = 0.6, mat = k.glow('#ffc070', 5)) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(L / (k.lo ? gap * 1.6 : gap)));
  const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * sag, a[2] + (b[2] - a[2]) * t];
  k.flat(() => {
    if (!k.min) k.tube('rubber', [0, 0.25, 0.5, 0.75, 1].map(at), 0.008, 3);
    for (let i = 1; i < n; i++) { const p = at(i / n); k.ball(mat, p[0], p[1] - 0.06, p[2], 0.04, [1, 1.3, 1], 6); }
  });
}
// Clipped hedge with a softened silhouette.
export function hedge(k, w, h, d) {
  k.box('hedge', 0, 0, 0, w, h, d, { b: 0 });
  if (k.min) return;
  const n = Math.round(w / (k.lo ? 2.5 : 1.1)), leaf = k.m('foliage');
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * w / n, s = 0.9 + k.rand() * 0.5;
    for (const f of [-1, 1]) k.quad(leaf, x, k.rand.range(0.2, Math.max(0.3, h - s * 0.7)), f * (d / 2 + 0.06), s, s, { ry: (f < 0 ? PI : 0) + k.rand.range(-0.5, 0.5), rx: -0.15 });
    k.quad(leaf, x, h - 0.35, k.rand.range(-0.2, 0.2), s, s * 0.7, { ry: k.rand() * 3 });
  }
}
// A window with glazing bars on a wall at z = 0.
export function frenchWindow(k, x, y, w, h, glass, o = {}) {
  const trim = o.trim || k.m('plaster', '#ece4d4'), frame = o.frame || k.m('painted_metal', '#1e1e1e'), z = o.z || 0;
  k.quad(glass, x, y, z + 0.02, w, h);
  for (const s of [-1, 1]) k.box(trim, x + s * (w / 2 + 0.1), y, z + 0.06, 0.2, h, 0.14);
  k.box(trim, x, y + h, z + 0.08, w + 0.5, 0.22, 0.18); k.box(trim, x, y - 0.1, z + 0.1, w + 0.5, 0.1, 0.22);
  const c = o.cols || Math.max(2, Math.round(w / 0.6)), rr = Math.max(2, Math.round(h / 0.55));
  for (let j = 0; j <= c; j++) k.box(frame, x - w / 2 + w * j / c, y, z + 0.05, j % c ? 0.035 : 0.07, h, 0.04, { b: 0 });
  for (let j = 0; j <= rr; j++) k.box(frame, x, y + h * j / rr - 0.02, z + 0.05, w, j % rr ? 0.03 : 0.07, 0.04, { b: 0 });
}
// The garden front of the Garner house, facing +Z with its face at z = 0.
export function houseFront(k, w, o = {}) {
  const wall = k.m('plaster', { color: '#d9cdb8', wear: 1.5, dirt: 1.5 }), trim = k.m('plaster', '#ece4d4'), stone = k.m('limestone', { color: '#cfc4b0' });
  const glass = o.glass || (o.lit ? k.glow('#ffb868', o.lit) : k.m('lacquer', { color: '#1c2428', rough: 0.08 })), dim = o.dim || (o.lit ? k.glow('#ffb868', o.lit * 0.35) : glass);
  const block = (x, bw, h, z, n) => k.at(x, 0, z, 0, () => {
    k.box(wall, 0, 0, -5, bw, h, 10, { b: 0 });
    k.box(stone, 0, 0, 0.04, bw + 0.1, 0.6, 0.12, { b: 0 });
    k.trim(trim, 0, h - 0.45, 0, bw + 0.4, 'cornice', 0.45, 0.45); k.trim(trim, 0, 3.7, 0, bw, 'ogee', 0.1, 0.18);
    for (const s of [-1, 1]) for (let i = 0; i < h / 0.5 - 1; i++) k.box(trim, s * (bw / 2 - (i % 2 ? 0.2 : 0.3)), 0.6 + i * 0.5, 0.03, i % 2 ? 0.44 : 0.64, 0.44, 0.08, { b: 0 });
    // hipped roof
    const rh = 2.6, e = 0.6, hw = bw / 2 + e, r0 = Math.max(0.5, hw - 5);
    k.grid('roof_tile', 1, 1, (u, v) => [(u * 2 - 1) * (hw + (r0 - hw) * v), h + rh * v, e - (5 + e) * v], { su: bw, sv: 6 });
    k.grid('roof_tile', 1, 1, (u, v) => [-(u * 2 - 1) * (hw + (r0 - hw) * v), h + rh * v, -10 - e + (5 + e) * v], { su: bw, sv: 6 });
    for (const s of [-1, 1]) k.grid('roof_tile', 1, 1, (u, v) => [s * (hw + (r0 - hw) * v), h + rh * v, -5 - s * (u * 2 - 1) * (5 + e) * (1 - v)], { su: 10, sv: 6 });
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * (bw - 2) / n;
      frenchWindow(k, u, 0.15, 2.0, 3.0, i % 3 === 1 ? dim : glass, { trim });
      frenchWindow(k, u, 4.5, 1.4, 1.9, i % 2 ? dim : glass, { trim });
      if (o.lit && i % 2 === 0) { if (o.lamp) o.lamp(u + 1.7); else k.model('lantern', u + 1.7, 2.5, 0); }
      if (o.plant) { if (Math.abs(x + u - (o.door ?? 1e9)) > 2.5) o.plant(u + (bw - 2) / n / 2, i); }
      else if (Math.abs(x + u - (o.door ?? 1e9)) > 2.5) { bush(k, u + (bw - 2) / n / 2, 0.9, 1.4); if (i % 2) k.model('cypress', u + (bw - 2) / n / 2, 0, 0.8, i, 0.55); }
    }
  });
  const mid = Math.min(22, w * 0.5), wing = (w - mid) / 2;
  block(0, mid, 7.6, 0, Math.round(mid / 4.4));
  for (const s of [-1, 1]) { block(s * (mid / 2 + wing / 2), wing, 6.9, -1.5, Math.max(1, Math.round(wing / 4.6))); k.box(stone, s * (mid / 2 - 3), 8, -5, 1.2, 3.6, 1, { b: 0 }); k.box(trim, s * (mid / 2 - 3), 11.6, -5, 1.5, 0.25, 1.3); }
  // portico
  for (const x of [-3.2, -1.4, 1.4, 3.2]) k.column(trim, x, 0, 2.2, 0.2, 3.7);
  k.box(trim, 0, 3.7, 1.3, 7.4, 0.4, 2.8); k.box(stone, 0, 0, 1.4, 7.6, 0.08, 3, { b: 0 });
  if (!k.min) for (let i = 0; i <= 20; i++) k.model('baluster', -3.5 + i * 0.35, 4.1, 2.5, 0, 1, { stone: trim });
  k.box(trim, 0, 4.8, 2.5, 7.4, 0.1, 0.3);
}
