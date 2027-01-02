// Pieces shared by the homecoming sets.
import { PI, TAU } from '../../afternoon/view/kit.js';
import { bush, tree } from '../../afternoon/view/parts.js';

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
// The garden front of the Garner house, facing +Z with its face at z = 0.
export function houseFront(k, w, o = {}) {
  const wall = k.m('stucco', { color: '#d8ccb8', bump: 0.5, relief: 0.004 }), trim = k.m('limestone', { color: '#e4dccb', relief: false }), frame = k.m('painted_metal', '#1e1e1e');
  const glass = o.lit ? k.glow('#ffb868', o.lit) : k.m('lacquer', { color: '#1a2024', rough: 0.08 });
  const h = 7.5;
  k.box(wall, 0, 0, -4, w, h, 8, { b: 0 });
  k.trim(trim, 0, h - 0.5, 0, w, 'cornice', 0.4, 0.5); k.trim(trim, 0, 3.8, 0, w, 'ogee', 0.12, 0.2);
  k.box(trim, 0, 0, 0.05, w, 0.5, 0.1);
  k.box('roof_tile', 0, h + 0.6, -2.2, w + 1, 0.25, 6.2, { rx: 0.35, b: 0 });
  const n = Math.floor(w / 4.5);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 4.5;
    for (const [y, wh, ww] of [[0.1, 3.1, 2.2], [4.6, 2.0, 1.6]]) {
      k.box(trim, x, y - 0.1, 0.04, ww + 0.4, wh + 0.3, 0.1); k.quad(glass, x, y, 0.1, ww, wh);
      const c = 3, rr = Math.round(wh / 0.6);
      for (let j = 0; j <= c; j++) k.box(frame, x - ww / 2 + ww * j / c, y, 0.12, 0.05, wh, 0.04, { b: 0 });
      for (let j = 0; j <= rr; j++) k.box(frame, x, y + wh * j / rr, 0.12, ww, 0.04, 0.04, { b: 0 });
    }
    if (i < n - 1) { k.box(trim, x + 2.25, 0, 0.12, 0.5, 3.8, 0.24); if (Math.abs(x + 2.25) > 3) bush(k, x + 2.25, 0.8, 1.3); if (o.lit) k.model('lantern', x + 2.25, 2.6, 0.24); }
  }
}
export function treeLine(k, pts, s = 1.4) { for (const [x, z, q] of pts) tree(k, x, z, (q || s) * k.rand.range(0.85, 1.2)); }
