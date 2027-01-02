// Fittings shared by the authored sets: framed art, glowing shades, sheers, rugs, screens and scattered debris.
import { geo } from './kit.js';
import { dataTex, fbm } from './mats.js';

const PI = Math.PI;

// A framed picture from a sheet, in a wall frame facing +Z. o: { frame, t, mat, d, glow, tilt }
export function framed(k, S, cell, w, h, x, y, o = {}) {
  h ||= w / S.aspect(cell);
  const f = o.frame || k.m('wood_dark', '#2a1c14'), t = o.t ?? 0.04, d = o.d ?? 0.035, m = o.mat ? (o.mat === true ? Math.min(w, h) * 0.14 : o.mat) : 0;
  k.at(x, y, o.z || 0, 0, () => {
    const W = w + m * 2, H = h + m * 2;
    k.box(f, W + t * 2, t, d, 0, H / 2, d / 2, 0.006); k.box(f, W + t * 2, t, d, 0, -H / 2 - t, d / 2, 0.006);
    for (const s of [-1, 1]) k.box(f, t, H, d, s * (W / 2 + t / 2), -H / 2, d / 2, 0.006);
    if (m) k.quad(k.c(o.matCol || '#e6e2d8', 'matte'), W, H, 0, -H / 2, d * 0.4);
    S.pic(cell, w, h, 0, 0, d * 0.4 + 0.003, 0, { kind: o.kind || 'matte', glow: o.glow, sub: o.sub, k: o.k });
    if (!o.z) k.atlas.stamp(1, 0, -0.03, 0.004, W + 0.25, H + 0.25, 0, 0.35, 0);
  }, 1, 0, o.tilt || 0);
}

// A flat screen in a wall frame.
export function screen(k, S, cell, w, x, y, o = {}) {
  const h = w * 0.5625;
  k.at(x, y, o.z || 0, 0, () => {
    k.box(k.c('#0c0c0e', 'satin'), w + 0.03, h + 0.03, 0.04, 0, -h / 2 - 0.015, 0.04, 0.006);
    if (cell && o.on !== false) S.pic(cell, w, h, 0, 0, 0.062, 0, { kind: 'gloss', glow: o.glow ?? 0.9, k: 0.3 });
    else k.quad(k.c('#08090b', 'gloss'), w, h, 0, -h / 2, 0.062);
  }, 1, 0, o.tilt || 0);
}

// A rug lying on the floor.
export function rug(k, S, cell, w, d, x, z, ry = 0, o = {}) {
  k.at(x, 0, z, ry, () => {
    k.box(k.c(o.edge || '#5a5048', 'matte'), w, 0.012, d, 0, 0, 0, 0.004);
    S.flat(cell, w, d, 0, 0.0135, 0, 0, { kind: 'matte', k: o.k, tint: o.tint });
  });
}

// Lampshade cloth. `lit` is the glow; 0 leaves it off.
export function shade(k, color = '#ffdcb0', lit = 1.4) {
  return k.custom(`shade${color}${lit}`, T => {
    const map = dataTex('shadeweave', 64, (u, v) => { const n = 0.93 + fbm(u, v, 16, 2, 4) * 0.1; return [n, n, n]; }, { srgb: true, metres: 0.3 });
    const m = new T.MeshStandardMaterial({ color, map, roughness: 0.9, side: T.DoubleSide });
    if (lit) { m.emissive.set(color); m.emissiveIntensity = lit; m.emissiveMap = map; }
    m.userData.avg = new T.Color(color);
    if (k.real) k.R.treat(m, { kind: 'lampshade', wear: 0, dirt: 0.1, edges: false });
    return m;
  }, { noShadow: !!lit });
}

// Translucent curtain. `glow` stands in for daylight coming through.
export function sheer(k, color = '#f2eee6', o = {}) {
  return k.custom(`sheer${color}${JSON.stringify(o)}`, T => {
    const map = dataTex('sheerweave', 64, (u, v) => { const n = 0.88 + fbm(u, v, 24, 2, 2) * 0.2; return [n, n, n]; }, { srgb: true, metres: 0.5 });
    const m = new T.MeshStandardMaterial({ color, map, roughness: 1, side: T.DoubleSide, transparent: true, opacity: o.opacity ?? 0.55, depthWrite: false });
    if (o.glow) { m.emissive.set(o.glowColor || color); m.emissiveIntensity = o.glow; m.emissiveMap = map; }
    m.userData.avg = new T.Color(color);
    if (k.real) k.R.treat(m, { kind: 'curtain', scatter: 0.8, trans: 0.8, wear: 0, dirt: 0, edges: false });
    return m;
  }, { noShadow: true });
}

// Heavy drapery, two-sided, carrying baked occlusion.
export function drapery(k, color, o = {}) {
  return k.tint(k.mt(o.id || 'curtain', '#ffffff', { double: true, relief: false, ...(o.p || {}) }), color);
}

// A quad with 0..1 UVs, base at y, facing +Z. sub crops it.
export function panel(k, h, w, ht, x, y, z, ry = 0, sub) {
  const g = geo.memo('panel01', () => { const g = new geo.G(); g.v(-0.5, 0, 0, 0, 0, 1, 0, 0); g.v(0.5, 0, 0, 0, 0, 1, 1, 0); g.v(0.5, 1, 0, 0, 0, 1, 1, 1); g.v(-0.5, 1, 0, 0, 0, 1, 0, 1); g.quad(0, 1, 2, 3); return g.done(); });
  return k.put(h, g, x, y, z, ry, [w, ht, 1], 0, 0, sub || [0, 0, 1, 1]);
}

// Fluted or slatted cladding in a wall frame.
export function slats(k, m, x0, x1, y0, y1, o = {}) {
  const p = o.pitch || 0.06, n = Math.max(1, Math.round((x1 - x0) / p)), w = (x1 - x0) / n, d = o.d || 0.025;
  k.box(o.back || k.c('#141210', 'matte'), x1 - x0, y1 - y0, 0.01, (x0 + x1) / 2, y0, 0.005 + (o.z || 0), 0);
  if (k.lite) return;
  for (let i = 0; i < n; i++) k.box(m, w * (o.fill || 0.7), y1 - y0, d, x0 + w * (i + 0.5), y0, 0.01 + d / 2 + (o.z || 0), o.round ? { b: Math.min(d, w * 0.3) * 0.9, seg: 2 } : 0.004);
}

// Points gathered in drifts around centres [[x, z, r, n], ...].
export function drifts(k, centres, fn, avoid) {
  const r = k.rand, f = k.lo ? 0.5 : k.d === 2 ? 0.75 : 1;
  for (const [cx, cz, R, n] of centres) for (let i = 0, t = 0; i < Math.round(n * f) && t < n * 5; t++) {
    const a = r() * 6.283, d = R * Math.sqrt(-Math.log(1 - r() * 0.95)) * 0.6, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (avoid?.(x, z)) continue; fn(x, z, i++);
  }
}

// A bottle, can or cup from a pack, upright or on its side.
export function loose(k, name, x, y, z, lying, rad = 0.04, s = 1) {
  const ry = k.rand() * 6.283;
  return lying ? k.piece(name, x, y + rad * s, z, ry, {}, s, PI / 2) : k.piece(name, x, y, z, ry, {}, s);
}

// Soft wash of light on a wall or floor.
export const wash = (k, x, y, z, w, h, col, a, i = 12) => k.atlas.halo(x, y, z, w, h, col, a, 0, 0, i);

// Glazed porcelain that keeps baked occlusion without picking up grime.
export const porcelain = (k, color = '#e8e6e0') => k.m('ceramic', color, { wear: 0, dirt: 0.05, imperfections: 0.3, dust: 0 });
