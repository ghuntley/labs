// What stands on the roofs of the city.
import { PI, TAU, arc, sag, lerp, mix } from './geo.js';
import { glow, col } from './kit.js';
import { PROF, truss, railing, ladder, bulkhead, cable, leaf, washing } from './parts.js';

export const IRON = 'paint#24262a', RUSTY = 'paint#4a3026', ZINC = 'paint#5c605e', TAR = 'tar#2c2c2a', STONE = 'ashlar#8a8470', AMBER = 0xffb860;

// Brick stack with clay pots.
export function stack(g, x, z, w = 1.6, h = 2.6, d = 0.8, yaw = 0, o = {}) {
  g.at(x, o.y || 0, z, yaw, () => {
    g.m(o.m || 'brick*0.8');
    g.cb(0, -0.1, 0, w, h + 0.1, d, { skip: 'd' });
    if (!g.min) { g.cb(0, h - 0.55, 0, w + 0.1, 0.12, d + 0.1, { bev: 0 }); g.cb(0, h - 0.43, 0, w + 0.2, 0.2, d + 0.2, { bev: 0 }); }
    g.m(TAR); g.cb(0, -0.05, 0, w + 0.08, 0.35, d + 0.08, { bev: 0, skip: 'd' });
    g.m(STONE); g.cb(0, h, 0, w + 0.16, 0.14, d + 0.16, { bev: 0.02 });
    const n = Math.max(1, Math.round(w / 0.5));
    for (let i = 0; i < n; i++) {
      const px = (i - (n - 1) / 2) * (w / n), ph = 0.45 + ((i * 7 + Math.round(x * 3)) % 3) * 0.12;
      g.m(i % 2 ? 'matte#6a3a28' : 'matte#7a5a40');
      g.lathe([[0.17, 0], [0.13, ph * 0.8], [0.16, ph * 0.85], [0.16, ph], [0.11, ph], [0.1, ph - 0.2]], px, h + 0.14, 0, { seg: 10 });
      if (o.cowl && i === 0) { g.m(ZINC); g.cyl(px, h + 0.14 + ph, 0, 0.1, 0.4, { seg: 8, caps: '' }); g.cyl(px, h + 0.6 + ph, 0, 0.2, 0.15, { r2: 0.02, seg: 8 }); }
    }
    g.shade(0, 0, 0, w, d, 0.6, 0.5);
    if (!g.min && g.decal && o.world !== false) g.at(0, 0, d / 2 + 0.005, () => g.decal('soot', 0, h - 0.9, [w, 1.4]));
  });
}
// Timber water tank on iron legs.
export function waterTower(g, x, z, s = 1, yaw = 0, y = 0) {
  g.at(x, y, z, { ry: yaw, s }, () => {
    const R = 1.9, leg = 2.6, th = 3.4, L = 1.3;
    g.m(IRON);
    const C = [[-L, -L], [L, -L], [L, L], [-L, L]];
    C.forEach(([a, b], i) => {
      g.cb(a, 0, b, 0.18, leg, 0.18, { bev: 0 }); g.cb(a, 0, b, 0.45, 0.2, 0.45, { bev: 0 });
      const [c, d] = C[(i + 1) % 4];
      g.beam([a, 0.3, b], [c, leg - 0.2, d], 0.05, 0.05, { bev: 0 }); g.beam([c, 0.3, d], [a, leg - 0.2, b], 0.05, 0.05, { bev: 0 });
      g.beam([a, leg - 0.15, b], [c, leg - 0.15, d], 0.15, 0.3, { bev: 0 });
    });
    g.cyl(0, 0, 0, 0.14, leg, { seg: 8, caps: '' });
    g.m('timber#4a3c30');
    for (let i = -3; i <= 3; i++) g.cb(i * 0.6, leg, 0, 0.2, 0.25, 4.2, { bev: 0 });
    g.cyl(0, leg + 0.25, 0, R + 0.35, 0.08, { seg: 20 });
    const y0 = leg + 0.33;
    g.m('timber#6a5440');
    if (g.hi) { // individual staves
      const n = 44;
      g.with({ jit: 0.22 }, () => { for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 0.96) / n * TAU, P = (a, yy, r) => [Math.cos(a) * r, y0 + yy, -Math.sin(a) * r]; g.quad(P(a0, 0, R), P(a1, 0, R), P(a1, th, R * 0.95), P(a0, th, R * 0.95), { edges: true, uv: [[0, i], [0, i + 0.27], [th, i + 0.27], [th, i]], k: [0.7, 0.7, 1.05, 1.05] }); } });
      g.cyl(0, y0, 0, R - 0.03, th, { r2: R * 0.95 - 0.03, seg: 16, caps: '' });
    } else g.cyl(0, y0, 0, R, th, { r2: R * 0.95, seg: 16, caps: '' });
    g.m(IRON);
    for (let i = 0; i < (g.lo ? 3 : 7); i++) { const yy = 0.2 + (i / (g.lo ? 3 : 7)) ** 1.3 * (th - 0.4); g.cyl(0, y0 + yy, 0, R * (1 - 0.05 * yy / th) + 0.02, 0.05, { seg: 20, caps: '' }); }
    if (!g.min) { railing(g, arc(0, 0, R + 0.3, 0.3, TAU - 0.1, 12).map(([a, b]) => [a, y0, b]), { h: 0.9, gap: 0.6, mid: true }); ladder(g, 0, 0, y0 + th + 0.3, R + 0.12); }
    g.m('tar#3a3632');
    g.lathe([[R + 0.2, -0.05], [R + 0.2, 0.05], [0.25, 1.5], [0, 1.6]], 0, y0 + th, 0, { seg: 20 });
    g.lathe([[0, 0], [R + 0.2, -0.05]], 0, y0 + th, 0, { seg: 20 });
    g.m(IRON); g.lathe([[0.12, 0], [0.16, 0.15], [0.05, 0.3], [0, 0.7]], 0, y0 + th + 1.5, 0, { seg: 8 });
    g.shade(0, 0, 0, 3.4, 3.4, 0.5, 0.8);
  });
}
// Stair head with a door facing +Z.
export function bulkheadHut(g, x, z, yaw, w = 2.6, d = 3, h = 2.8, o = {}) {
  g.at(x, 0, z, yaw, () => {
    const m = o.m || 'brick*0.85', dw = 1.05, dh = 2.15;
    g.m(m);
    g.box(-w / 2, -0.1, -d / 2, w / 2, h, d / 2 - 0.25, { skip: 'd' });
    g.box(-w / 2, -0.1, d / 2 - 0.25, -dw / 2, h, d / 2, { skip: 'db' }); g.box(dw / 2, -0.1, d / 2 - 0.25, w / 2, h, d / 2, { skip: 'db' });
    g.box(-dw / 2, dh, d / 2 - 0.25, dw / 2, h, d / 2, { skip: 'blr' });
    g.extX([[-d / 2, h], [d / 2, h], [d / 2, h + 0.5]], -w / 2, w / 2);
    g.m(TAR); g.beam([0, h + 0.05, -d / 2 - 0.15], [0, h + 0.57, d / 2 + 0.2], w + 0.3, 0.12);
    g.cb(0, -0.05, -0.12, w + 0.06, 0.3, d - 0.2, { bev: 0, skip: 'd' });
    g.m(STONE); g.cb(0, dh, d / 2 - 0.1, dw + 0.4, 0.2, 0.28); g.cb(0, 0, d / 2 + 0.1, dw + 0.3, 0.08, 0.5);
    const dz = d / 2 - 0.2;
    if (o.open) {
      g.m(glow(o.inside || 0xc08040, 0.5)); g.wall(-dw / 2, 0, dw / 2, dh, d / 2 - 0.24, { k: [0.3, 0.3, 1.4, 1.4] });
      g.at(-dw / 2, 0, d / 2, -1.9, () => leaf(g, 0, 0.02, dw, dh - 0.02, { m: o.door || 'paint#3c2a24', both: true }));
    } else leaf(g, -dw / 2, 0, dw, dh, { z: dz + 0.1, m: o.door || 'paint#34403a' });
    g.at(0, 0, d / 2, () => bulkhead(g, o.lampX ?? 0, dh + 0.45, o.lamp || AMBER, 5, 1.2));
    g.shade(0, 0, 0, w, d, 0.6, 0.7);
  });
}
// Glazed ridge skylight.
export function skylight(g, x, z, w = 2.4, d = 3.6, yaw = 0, lit = AMBER, k = 0.9) {
  g.at(x, 0, z, yaw, () => {
    const c = 0.4, r = w * 0.32;
    g.m(TAR); g.cb(0, -0.05, 0, w, c + 0.05, d, { skip: 'd' });
    const it = lit && g.D.paint('sky' + lit, 256, 256, (x, W, Hh, rnd) => {
      x.fillStyle = '#' + lit.toString(16).padStart(6, '0'); x.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { x.fillStyle = `rgba(10,8,4,${rnd() < 0.2 ? 0.85 : rnd() * 0.55})`; x.fillRect(i * W / 6, j * Hh / 2, W / 6, Hh / 2); }
      const gr = x.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, 'rgba(0,0,0,0.1)'); gr.addColorStop(1, 'rgba(0,0,0,0.7)'); x.fillStyle = gr; x.fillRect(0, 0, W, Hh);
      x.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < W; i += 6) x.fillRect(i, 0, 1, Hh); for (let i = 0; i < Hh; i += 6) x.fillRect(0, i, W, 1);
      for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(0,0,0,0.12)'; x.beginPath(); x.arc(rnd() * W, rnd() * Hh, rnd() * 30, 0, 7); x.fill(); }
    });
    g.m(lit ? glow(lit, k * 0.4) : 'window');
    for (const s of [-1, 1]) {
      const A = [s * w / 2, c, -d / 2], B = [s * w / 2, c, d / 2], C = [0, c + r, d / 2], D = [0, c + r, -d / 2], q = s > 0 ? [B, A, D, C] : [A, B, C, D];
      if (it) g.artQ(it, ...q, { lit: k }); else g.quad(...q);
      g.poly([[-w / 2, c], [w / 2, c], [0, c + r]], s * d / 2, { back: s < 0 });
    }
    g.m(IRON);
    g.cb(0, c + r - 0.03, 0, 0.08, 0.08, d + 0.05, { bev: 0 });
    const n = Math.round(d / (g.lo ? 1.2 : 0.6));
    for (let i = 0; i <= n; i++) { const zz = -d / 2 + d * i / n; for (const s of [-1, 1]) g.beam([s * w / 2, c, zz], [0, c + r, zz], 0.04, 0.05, { bev: 0 }); }
    for (const s of [-1, 1]) { g.cb(s * w / 2, c - 0.03, 0, 0.08, 0.07, d, { bev: 0 }); if (g.hi) g.beam([s * w / 4, c + r / 2, -d / 2], [s * w / 4, c + r / 2, d / 2], 0.03, 0.03, { bev: 0 }); }
    g.shade(0, 0, 0, w, d, 0.5, 0.5);
    if (lit) g.halo(0, c + r, 0, w * 1.1, lit, 0.04);
  });
}
// Mushroom ventilator.
export function vent(g, x, z, h = 1.4, r = 0.25, m = ZINC) {
  g.m(m);
  g.lathe([[r * 1.6, 0], [r * 1.1, 0.15], [r, 0.2], [r, h * 0.5], [r * 1.08, h * 0.52], [r, h * 0.54], [r, h]], x, 0, z, { seg: 12 });
  g.lathe([[r * 0.3, h + r * 0.9], [r * 1.8, h + r * 0.2], [r * 1.8, h + r * 0.35], [r * 0.4, h + r * 1.3], [0, h + r * 1.35]], x, 0, z, { seg: 12 });
  g.m('matte#0a0a0a'); g.cyl(x, h - 0.01, z, r, r * 0.5, { seg: 8, caps: '' });
  g.shade(x, 0, z, r * 2, r * 2, 0.5, 0.3);
}
// Gooseneck exhaust.
export function goose(g, x, z, h = 1.6, r = 0.2, yaw = 0, m = ZINC) {
  g.at(x, 0, z, yaw, () => {
    g.m(m); g.cb(0, 0, 0, r * 3, 0.15, r * 3);
    const p = [[0, 0, 0], [0, h, 0], ...arc(r * 1.5, h, r * 1.5, PI, -0.3, 8).map(([a, b]) => [a, b, 0])];
    g.tube(p, r, { seg: 10 });
    const e = p[p.length - 1]; g.aim(e, [0.3, -1, 0], () => { g.cyl(0, -0.02, 0, r * 1.15, 0.12, { seg: 10, caps: '' }); g.m('matte#080808'); g.cyl(0, 0.05, 0, r, 0.01, { seg: 8 }); });
    g.shade(0, 0, 0, r * 3, r * 3, 0.5, 0.3);
  });
}
// Louvred plant housing.
export function plant(g, x, z, w = 2, h = 1.3, d = 1.4, yaw = 0) {
  g.at(x, 0, z, yaw, () => {
    g.m(IRON); for (const s of [-1, 1]) g.cb(s * w * 0.35, 0, 0, 0.12, 0.2, d + 0.3, { bev: 0 });
    g.m(ZINC); g.cb(0, 0.2, 0, w, h, d, { bev: 0.02 }); g.cb(0, 0.2 + h, 0, w + 0.08, 0.06, d + 0.08);
    g.cyl(w * 0.2, h + 0.26, 0, d * 0.35, 0.25, { seg: 14, caps: '' }); g.m('matte#0c0c0c'); g.cyl(w * 0.2, h + 0.27, 0, d * 0.34, 0.2, { seg: 14 });
    if (!g.min) for (const s of [0, PI]) g.at(0, 0.2, 0, s, () => {
      g.m('matte#101010'); g.wall(-w * 0.4, 0.2, w * 0.4, h - 0.2, d / 2 + 0.005);
      g.m(ZINC); for (let y = 0.25; y < h - 0.2; y += g.lo ? 0.24 : 0.12) g.quad([-w * 0.4, y, d / 2 + 0.06], [w * 0.4, y, d / 2 + 0.06], [w * 0.4, y + 0.1, d / 2], [-w * 0.4, y + 0.1, d / 2]);
    });
    g.shade(0, 0, 0, w, d, 0.6, 0.5);
  });
}
// Duct along a path on the roof.
export function duct(g, pts, w = 0.6, h = 0.45, y = 0.5) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = [pts[i][0], y, pts[i][1]], b = [pts[i + 1][0], y, pts[i + 1][1]];
    g.m(ZINC); g.beam(a, b, w, h, { bev: 0.01 }); g.cb(b[0], y - h / 2, b[2], w, h, w, { bev: 0 });
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.5));
    if (!g.min) for (let j = 0; j < n; j++) { const p = mix(a, b, (j + 0.5) / n), q = mix(a, b, (j + 0.5) / n + 0.05 / L); g.m(IRON); g.beam(p, q, w + 0.05, h + 0.05, { bev: 0 }); g.cb(p[0], 0, p[2], 0.08, y, 0.08, { bev: 0 }); }
  }
}
// Parapet along a line on the roof edge; the outside lies to the left of travel in plan... see sweep: going +X the outside is +Z.
export function parapet(g, a, b, h = 0.9, o = {}) {
  const t = o.t || 0.4, L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  g.at(a[0], o.y || 0, a[1], yaw, () => {
    g.m(o.m || 'brick*0.8'); g.box(0, o.drop ?? -0.6, -t, L, h, 0.03, { skip: 'd' });
    g.m(o.cap || STONE); g.run(-0.02, L + 0.02, h, 0.03, PROF.cap(t + 0.08, 0.14));
    if (o.piers !== false && !g.min) {
      const n = Math.max(1, Math.round(L / (o.every || 4)));
      for (let i = 0; i <= n; i++) { const x = Math.min(L - 0.3, Math.max(0.3, L * i / n)); g.m(o.m || 'brick*0.8'); g.cb(x, -0.1, -t / 2, 0.6, h + 0.35, t + 0.14, { skip: 'd' }); g.m(o.cap || STONE); g.cb(x, h + 0.25, -t / 2, 0.72, 0.12, t + 0.26); if (o.finial) g.lathe([[0.2, 0], [0.12, 0.1], [0.18, 0.25], [0.12, 0.4], [0, 0.45]], x, h + 0.37, -t / 2, { seg: 10 }); }
    }
    g.shade(L / 2, 0, -t, L, 0.1, 0.45, 0.6);
  });
}
// Iron fire escape hung on a wall (wall at z = 0, outside +Z), floors going down from y = 0.
export function fireEscape(g, floors = 4, w = 4.5, fh = 3.4, o = {}) {
  const d = 1.3; g.m(o.m || IRON);
  for (let f = 0; f < floors; f++) {
    const y = -f * fh;
    g.box(-w / 2, y - 0.08, d - 0.05, w / 2, y, d, { bev: 0 }); g.box(-w / 2, y - 0.08, 0, w / 2, y, 0.05, { bev: 0 });
    for (const s of [-1, 1]) { g.box(s * w / 2 - 0.03, y - 0.08, 0, s * w / 2 + 0.03, y, d, { bev: 0 }); g.beam([s * w / 2 * 0.8, y - 1, 0], [s * w / 2 * 0.8, y - 0.05, d - 0.1], 0.05, 0.05, { bev: 0 }); }
    if (g.hi && f < 2) for (let x = -w / 2 + 0.15; x < w / 2; x += 0.15) g.box(x, y - 0.04, 0, x + 0.03, y, d, { bev: 0, skip: 'fb' });
    else g.box(-w / 2, y - 0.03, 0, w / 2, y, d, { bev: 0 });
    railing(g, [[-w / 2, y, 0], [-w / 2, y, d], [w / 2, y, d], [w / 2, y, 0]], { h: 1, gap: f < 2 ? 0.25 : 0.6, mid: true });
    if (f < floors - 1) {
      const s = f % 2 ? 1 : -1, a = [s * 1.4, y, 0.55], b = [-s * 1.4, y - fh, 0.55];
      for (const zz of [0.25, 0.85]) g.beam([a[0], a[1], zz], [b[0], b[1], zz], 0.03, 0.18, { bev: 0 });
      g.beam([a[0], a[1] + 0.9, 0.85], [b[0], b[1] + 0.9, 0.85], 0.03, 0.03, { bev: 0 });
      if (!g.min) for (let i = 1; i < 12; i++) { const p = mix(a, b, i / 12); g.cc(p[0], p[1], 0.55, 0.2, 0.03, 0.6, { bev: 0 }); }
    }
  }
  if (o.up) { ladder(g, w / 2 - 0.4, 0, o.up + 1, 0.25); }
}
// Lattice mast.
export function mast(g, x, z, h = 9, w = 1.2, y = 0) {
  g.at(x, y, z, () => {
    g.m(IRON);
    const P = (i, t) => { const a = i * TAU / 3, r = lerp(w / 2, 0.08, t); return [Math.cos(a) * r, t * h, Math.sin(a) * r]; };
    for (let i = 0; i < 3; i++) truss(g, P(i, 0), P(i, 1), P(i + 1, 0), P(i + 1, 1), Math.round(h / 1.2), 0.05);
    g.rod([0, h, 0], [0, h + 2, 0], 0.03);
    for (let i = 0; i < 3; i++) g.beam([-0.8 + i * 0.2, h - 1 - i * 0.7, 0], [0.8 - i * 0.2, h - 1 - i * 0.7, 0], 0.03, 0.03, { bev: 0 });
    g.m(glow(0xff3020, 5)); g.ball(0, h + 2, 0, 0.1, { seg: 8 }); g.halo(0, h + 2, 0, 1.5, 0xff3020, 0.3);
  });
}
// Washing line.
export function laundry(g, a, b, n = 5) {
  g.m(IRON); for (const p of [a, b]) { g.rod([p[0], 0, p[1]], [p[0], 2.3, p[1]], 0.04); g.cb(p[0], 0, p[1], 0.3, 0.1, 0.3); }
  const L = sag([a[0], 2.2, a[1]], [b[0], 2.2, b[1]], 0.25, 20); cable(g, L[0], L[20], 0.25, 0.01);
  if (g.min) return;
  for (let i = 0; i < n; i++) {
    const i0 = 1 + Math.floor(i * 18 / n), i1 = Math.min(19, i0 + Math.max(1, Math.floor(18 / n) - 1));
    g.m(col('cloth', [0x8a8478, 0x5a4a44, 0x4a5460, 0x7a6a50, 0x6a3030][(i + Math.round(a[0] + 50)) % 5]));
    washing(g, L[i0], L[i1], 0.6 + (i % 3) * 0.25, { shape: i % 2 ? u => (u > 0.4 && u < 0.6 ? 0.5 : 1) : null });
  }
}
// Pigeon coop.
export function coop(g, x, z, yaw) {
  g.at(x, 0, z, yaw, () => {
    g.m('timber#5a4a3a');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cb(sx * 1.1, 0, sz * 0.7, 0.08, 2.2, 0.08, { bev: 0 });
    g.cb(0, 0.5, 0, 2.3, 0.08, 1.5); g.box(-1.1, 0.5, -0.74, 1.1, 2.1, -0.68); g.box(-1.14, 0.5, -0.7, -1.08, 2.1, 0.7);
    g.m(TAR); g.beam([0, 2.1, -0.9], [0, 2.35, 0.9], 2.6, 0.06);
    g.m('timber#5a4a3a');
    if (!g.min) { for (let i = 0; i <= 14; i++) g.cb(-1.1 + i * 2.2 / 14, 0.55, 0.7, 0.025, 1.6, 0.025, { bev: 0 }); for (let i = 0; i <= 9; i++) g.cb(1.1, 0.55, -0.7 + i * 1.4 / 9, 0.025, 1.6, 0.025, { bev: 0 }); for (const y of [1.2, 2.1]) { g.cb(0, y, 0.7, 2.2, 0.05, 0.05, { bev: 0 }); g.cb(1.1, y, 0, 0.05, 0.05, 1.4, { bev: 0 }); } g.cb(0, 1.2, -0.5, 2.2, 0.04, 0.35); }
    g.m('matte#6a6c70'); if (g.hi) for (let i = 0; i < 5; i++) { const px = -0.8 + i * 0.4; g.ball(px, 1.33, -0.5, 0.08, { sx: 1, sz: 1.5, seg: 8 }); g.ball(px, 1.43, -0.4, 0.045, { seg: 6 }); }
    g.shade(0, 0, 0, 2.3, 1.5, 0.5, 0.5);
  });
}
// A square lattice column of the kind that carries roof signs.
export function latticeCol(g, x, z, h, w = 0.7, y = 0) {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * w / 2, z + b * w / 2]);
  g.m(IRON);
  for (let i = 0; i < 4; i++) { const [a, b] = c[i], [p, q] = c[(i + 1) % 4]; g.cb(a, y, b, 0.09, h, 0.09, { bev: 0 }); truss(g, [a, y, b], [a, y + h, b], [p, y, q], [p, y + h, q], Math.round(h / w), 0.06, { x: i % 2 === 0 && g.hi }); }
  g.cb(x, y, z, w + 0.3, 0.15, w + 0.3);
}
// Neon lettering on an iron scaffold, facing +Z.
export function roofSign(g, D, word, w, h, lift, o = {}) {
  const c = o.c || '#ffb050', hexc = parseInt(c.slice(1), 16);
  const it = D.paint('neon' + word + c, 1024 * Math.min(1, w / h / 3) + 256, (1024 * Math.min(1, w / h / 3) + 256) * h / w, (x, W, Hh) => {
    const f = `${Hh * 0.95}px Deco, Georgia, serif`; x.font = f; const m = x.measureText(word).width, k = Math.min(1, W * 0.94 / m);
    x.font = `${Hh * 0.95 * k}px Deco, Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.fillStyle = '#0c0a08'; x.strokeStyle = '#0c0a08'; x.lineWidth = Hh * 0.07; x.strokeText(word, W / 2, Hh * 0.54); x.fillText(word, W / 2, Hh * 0.54);
    x.strokeStyle = c; x.lineWidth = Hh * 0.03; x.strokeText(word, W / 2, Hh * 0.54);
    x.strokeStyle = '#fff4dc'; x.lineWidth = Hh * 0.01; x.strokeText(word, W / 2, Hh * 0.54);
  });
  const n = Math.max(2, Math.round(w / 3));
  g.m(IRON);
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + w * i / n;
    g.cb(x, 0, -0.15, 0.12, lift + h, 0.12, { bev: 0 });
    g.beam([x, 0, -0.15 - (lift + h) * 0.45], [x, lift + h * 0.8, -0.15], 0.1, 0.1, { bev: 0 });
    g.beam([x, lift * 0.5, -0.15 - (lift + h) * 0.45 * (1 - lift * 0.5 / (lift + h * 0.8))], [x, lift * 0.5, -0.15], 0.07, 0.07, { bev: 0 });
    if (i < n) truss(g, [x, 0.1, -0.15], [x + w / n, 0.1, -0.15], [x, lift, -0.15], [x + w / n, lift, -0.15], 1, 0.06, { x: true });
  }
  for (const y of [lift + 0.1, lift + h * 0.5, lift + h - 0.1]) g.beam([-w / 2, y, -0.08], [w / 2, y, -0.08], 0.08, 0.1, { bev: 0 });
  g.cb(0, lift - 0.25, 0.35, w, 0.06, 0.8, { bev: 0 });
  if (!g.min) railing(g, [[-w / 2, lift - 0.2, 0.75], [w / 2, lift - 0.2, 0.75]], { h: 0.8, gap: 1.5, mid: true });
  g.art(it, 0, lift + h / 2, 0.02, w, h, { lit: o.k ?? 3 });
  for (let i = 0; i < 3; i++) g.halo((i - 1) * w / 3, lift + h / 2, 0.4, h * 1.6, hexc, 0.1);
}
