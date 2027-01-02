// Hangings and floor coverings: woven rugs, framed paintings, tapestries, banners and curtains.
import { ART, PROF, rect, shade, crop } from './in-kit.js';

/** A woven rug with thickness, a slight ripple and fringed ends. Its long side runs along local z. */
export function rug(room, x, z, w, d, { way = 0, ry = 0, cell, c = '#b8b0a8', y, fringe = true } = {}) {
  room.laid = (room.laid || 0) + 1; y ??= room.laid > 1 ? 0.02 + 0.002 * (room.laid % 4) : 0.004;
  const cl = cell || ART.rug[way], k = room.s.at(x, y, z, ry), n = k.fine ? 8 : 2, t = 0.012, ph = x * 3.1 + z;
  const lift = (u, v) => t + 0.003 * Math.sin(u * 9 + ph) * Math.sin(v * 7 + ph * 2) * Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
  k.grid(cl.m, n, n, (i, j) => { const u = i / n, v = j / n; return [(u - 0.5) * w, lift(u, v), (0.5 - v) * d, cl.u0 + (cl.u1 - cl.u0) * u, cl.v1 + (cl.v0 - cl.v1) * v, 1]; }, c, { raw: true });
  const e = crop(cl, 0.02, 0.02, 0.98, 0.03);
  for (const s of [-1, 1]) {
    k.grid(cl.m, 1, 1, (i, j) => [(i - 0.5) * w * s, j * t, (s * d) / 2 + (j ? 0 : s * 0.015), i ? e.u1 : e.u0, j ? e.v0 : e.v1, 0.6], shade(c, 0.6), { raw: true });
    k.grid(cl.m, 1, 1, (i, j) => [(s * w) / 2 + (j ? 0 : s * 0.015), j * t, -(i - 0.5) * d * s, i ? e.u1 : e.u0, j ? e.v0 : e.v1, 0.6], shade(c, 0.6), { raw: true });
    if (fringe) { const m = k.fine ? Math.floor(w * 14) : 1; for (let i = 0; i < m; i++) { const fx = -w / 2 + ((i + 0.5) * w) / m, fw = k.fine ? (w / m) * 0.55 : w; k.floor('cloth', fx, 0.002, s * (d / 2 + 0.06), fw, 0.1 + ((i * 7) % 3) * 0.01, '#b8ac94'); } }
  }
  const sw = Math.abs(Math.sin(ry)) > 0.7; room.W.rugs.push([x, z, (sw ? d : w) / 2, (sw ? w : d) / 2]);
}

/** A long runner made of lengths of one weave. */
export function runner(room, x, z0, z1, w, way = 0, c = '#a8a098') {
  const cl = ART.rug[way], n = Math.max(1, Math.round((z1 - z0) / (w / cl.aspect))), d = (z1 - z0) / n;
  for (let i = 0; i < n; i++) rug(room, x, z0 + (i + 0.5) * d, w, d, { cell: cl, c, fringe: false, y: 0.006 });
  for (const s of [-1, 1]) room.s.floor('cloth', x + s * (w / 2 + 0.04), 0.012, (z0 + z1) / 2, 0.08, z1 - z0, '#8a7450');
}

/** An oil painting in a moulded frame. `size` is its longer side. */
export function painting(f, x, y, size, cl, { frame = 'gilt', fc = '#ffffff', z = 0, crest = false } = {}) {
  const w = cl.aspect >= 1 ? size : size * cl.aspect, h = cl.aspect >= 1 ? size / cl.aspect : size, fw = Math.max(0.07, size * 0.075), d = fw * 0.8;
  f.pic(cl, x, y, z + d * 0.35, w, h, '#e8e0d8', { n: 2, aoAt: (a, b) => (a === 0.5 && b === 0.5 ? 1 : 0.8) });
  f.sweep(frame, rect(x, y, w, h), PROF.frame(fw, d), fc, { closed: true, z });
  if (crest) { f.slab(frame, [[x - w * 0.2, y + h + fw * 0.8], [x + w * 0.2, y + h + fw * 0.8], [x + w * 0.08, y + h + fw * 2], [x, y + h + fw * 2.8], [x - w * 0.08, y + h + fw * 2]], z, z + d * 0.8, fc); }
  return { w: w + fw * 2, h: h + fw * 2 };
}

/** A tapestry hung in soft folds from a rod. */
export function tapestry(f, x, y, w, cl, { h = w / cl.aspect, z = 0.12, c = '#d8d0c8', rod = 'bronze', folds = 5 } = {}) {
  const nx = f.fine ? folds * 5 : 8, ny = f.fine ? 6 : 2;
  f.grid(cl.m, nx, ny, (i, j) => { const u = i / nx, v = j / ny, g = Math.sin(u * folds * 6.283 + 0.7), amp = 0.012 + 0.03 * (1 - v) * Math.min(1.5, w / 2);
    return [x + (u - 0.5) * w, y + v * h - 0.03 * Math.sin(u * Math.PI) * v, z + g * amp, cl.u0 + (cl.u1 - cl.u0) * u, cl.v1 + (cl.v0 - cl.v1) * v, 0.85 + 0.15 * g]; }, c, { raw: true });
  f.tube(rod, [[x - w / 2 - 0.2, y + h + 0.04, z], [x + w / 2 + 0.2, y + h + 0.04, z]], 0.025 + w * 0.006, '#ffffff', { n: 6 });
  for (const s of [-1, 1]) { f.box(rod, 0.04, 0.04, z, x + s * (w / 2 - 0.1), y + h + 0.02, z / 2, '#ffffff', { bevel: 0 }); f.lathe(rod, [[0.001, -0.06], [0.06, 0], [0.001, 0.06]], x + s * (w / 2 + 0.22), y + h + 0.04, z, '#ffffff', { n: 6 }); }
  if (f.fine) for (let i = 0; i < Math.floor(w * 12); i++) f.face('cloth', x - w / 2 + (i + 0.5) / 12, y - 0.12, z, 0.04, 0.12, '#9a8458');
}

/** A swallow-tailed banner bearing a woven device. */
export function banner(f, x, top, w, h, way, c, { z = 0.3, rod = 'bronze' } = {}) {
  const cl = ART.flag[way]; w = Math.min(w, h * 0.5); const nx = f.fine ? 12 : 6, ny = f.fine ? 10 : 4, tail = w * 0.35;
  f.grid(cl.m, nx, ny, (i, j) => { const u = i / nx, v = j / ny, g = Math.sin(u * 12.5 + v * 1.5), cutY = tail * (1 - Math.abs(u * 2 - 1)) * (1 - v) ** 3;
    return [x + (u - 0.5) * w, top - h + v * h + cutY, z + g * 0.04 * (1.2 - v) * Math.min(2, w), cl.u0 + (cl.u1 - cl.u0) * (1 - v), cl.v0 + (cl.v1 - cl.v0) * (1 - u), 0.85 + 0.15 * g]; }, c || '#d0c8c0', { raw: true });
  f.tube(rod, [[x - w / 2 - 0.25, top + 0.03, z], [x + w / 2 + 0.25, top + 0.03, z]], 0.03 + w * 0.01, '#ffffff', { n: 6 });
  for (const s of [-1, 1]) f.box(rod, 0.04, 0.04, z, x + s * w * 0.4, top, z / 2, '#ffffff', { bevel: 0 });
}

/** Heavy curtains tied back on either side of an opening, under a swagged valance. */
export function curtains(f, x, w, top, c, { z = 0.3, cw = 0.8, bottom = 0.02, rod = 'bronze', valance = true } = {}) {
  const span = w / 2 + cw * 0.75, H = top - bottom, nx = f.fine ? 20 : 10, ny = f.fine ? 12 : 6;
  f.tube(rod, [[x - span - 0.15, top + 0.05, z], [x + span + 0.15, top + 0.05, z]], 0.025, '#ffffff', { n: 6 });
  for (const s of [-1, 1]) {
    f.grid('cloth', nx, ny, (i, j) => { const u = i / nx, v = j / ny, tie = 0.38, g = Math.exp(-(((v - tie) / 0.2) ** 2)), wd = cw * (1 - 0.6 * g) * (v < tie ? 1 - 0.25 * (v / tie) : 1);
      const fold = Math.sin(u * 5 * 6.283 + v * 2) * (0.05 + 0.03 * g), px = x + s * (span - u * wd);
      return [px, bottom + v * H, z + fold + 0.04 * g, u * cw, -v * H, 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(u * 5 * 6.283 + v * 2))]; }, c, { flip: s > 0 });
    f.box('gilt', cw * 0.45, 0.05, 0.16, x + s * (span - cw * 0.18), bottom + 0.38 * H, z, '#ffffff');
  }
  if (valance) {
    const n = Math.max(2, Math.round(span)), W2 = span * 2 + 0.1;
    f.grid('cloth', n * 8, 4, (i, j) => { const u = i / (n * 8), v = j / 4, q = Math.sin(((u * n) % 1) * Math.PI), drop = 0.18 + 0.3 * q;
      return [x + (u - 0.5) * W2, top + 0.12 - (1 - v) * drop, z + 0.12 + 0.04 * q * (1 - v) + 0.015 * Math.sin(v * 12), u * W2, -v * 0.5, 0.75 + 0.25 * v]; }, shade(c, 0.85));
    f.box('timber', W2 + 0.1, 0.06, 0.08, x, top + 0.1, z + 0.12, '#5a4434');
  }
}

/** A plain hanging of cloth in folds. */
export function hanging(f, x, top, w, h, c, { z = 0.1, folds = Math.round(w * 3), depth = 0.06, sag = 0 } = {}) {
  const nx = f.seg(folds * 4), ny = 4;
  f.grid('cloth', nx, ny, (i, j) => { const u = i / nx, v = j / ny, g = Math.sin(u * folds * 6.283 + Math.sin(u * 7) * 1.5); return [x + (u - 0.5) * w, top - (1 - v) * h - sag * Math.sin(u * Math.PI) * v, z + g * depth * (1.2 - v * 0.6), u * w, -v * h, 0.72 + 0.28 * (0.5 + 0.5 * g)]; }, c);
}

/** A swag of cloth slung between two points. */
export function swag(k, a, b, drop, width, c) {
  const n = k.seg(16), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
  k.grid('cloth', n, 4, (i, j) => { const u = i / n, v = j / 4 - 0.5, s = Math.sin(u * Math.PI), wd = width * (0.3 + 0.7 * s), o = v * wd;
    return [a[0] + dx * u + nx * o, a[1] + (b[1] - a[1]) * u - drop * s + v * v * wd * 0.8, a[2] + dz * u + nz * o, u * l, o, 0.8 + 0.2 * s]; }, c);
}
