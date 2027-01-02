// Small procedural props shared by the quest sets. Each draws into a Geo at the origin, front +Z.
import { SHARED } from './scene.js';
import { arch, archCurve, rrect, circle, star, shield } from './geo.js';
const TAU = Math.PI * 2, PI = Math.PI;

export const P = {
  barrel(g, o = {}) {
    const h = o.h || 1, r = o.r || 0.36;
    g.use(o.mat || 'plank'); g.with({ uvRot: true, uvK: 0.6 }, () => g.lathe([[r * 0.82, 0], [r * 0.95, h * 0.25], [r, h * 0.5], [r * 0.95, h * 0.75], [r * 0.82, h], [r * 0.74, h], [r * 0.74, h - 0.05], [0, h - 0.05]], 0, 0, 0, { seg: 14 }));
    g.use('iron'); for (const [t, k] of [[0.12, 0.9], [0.3, 0.975], [0.7, 0.975], [0.88, 0.9]]) g.cyl(r * k + 0.012, 0.05, 0, h * t - 0.025, 0, { open: true, seg: 14 });
  },
  crate(g, o = {}) {
    const s = o.s || 0.9, w = o.w || s, h = o.h || s, d = o.d || s, t = 0.08;
    g.use(o.mat || 'worn').box(w - 0.04, h - 0.04, d - 0.04, 0, 0.02, 0, { bev: 0 });
    g.use('wood');
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(t, h, t, x * (w / 2 - t / 2), 0, z * (d / 2 - t / 2), { bev: 0.01 });
    for (const y of [0, h - t]) { for (const z of [-1, 1]) g.box(w, t, t, 0, y, z * (d / 2 - t / 2), { bev: 0.01 }); for (const x of [-1, 1]) g.box(t, t, d, x * (w / 2 - t / 2), y, 0, { bev: 0.01 }); }
    if (g.fine) for (const z of [-1, 1]) g.beam([-w / 2 + t, t, z * (d / 2 - 0.02)], [w / 2 - t, h - t, z * (d / 2 - 0.02)], 0.07, 0.03, { bev: 0 });
  },
  sack(g, o = {}) { g.use('canvas', o.col); g.lathe([[0, 0], [0.22, 0.01], [0.3, 0.15], [0.27, 0.4], [0.12, 0.58], [0.06, 0.62], [0.12, 0.72], [0, 0.7]], 0, 0, 0, { seg: 10, sz: 0.8, wob: (a, y) => Math.sin(a * 3 + y * 5) * 0.06 }); g.use('rope').torus(0.065, 0.015, 0, 0.62, 0, { seg: 8, tube: 4 }); },
  table(g, o = {}) {
    const w = o.w || 1.8, d = o.d || 0.9, h = o.h || 0.8; g.use(o.mat || 'fine');
    g.box(w, 0.07, d, 0, h - 0.07, 0); g.box(w - 0.2, 0.1, d - 0.2, 0, h - 0.17, 0, { bev: 0 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.lathe([[0.05, 0], [0.04, 0.1], [0.06, h * 0.4], [0.035, h * 0.6], [0.05, h - 0.15], [0.05, h - 0.07]], x * (w / 2 - 0.14), 0, z * (d / 2 - 0.14), { seg: 8 });
  },
  stool(g, o = {}) { g.use(o.mat || 'wood').cyl(0.2, 0.05, 0, 0.42, 0, { bottom: true, seg: 12 }); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; g.beam([Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2], [Math.sin(a) * 0.1, 0.43, Math.cos(a) * 0.1], 0.04, 0.04, { bev: 0 }); } },
  bench(g, o = {}) { const w = o.w || 2; g.use(o.mat || 'plank').box(w, 0.07, 0.4, 0, 0.4, 0); g.use('wood'); for (const x of [-1, 1]) g.box(0.08, 0.4, 0.34, x * (w / 2 - 0.25), 0, 0); g.box(w - 0.5, 0.08, 0.05, 0, 0.15, 0); },
  chair(g, o = {}) {
    g.use(o.mat || 'fine').box(0.48, 0.05, 0.46, 0, 0.43, 0);
    for (const x of [-1, 1]) { g.box(0.05, 0.43, 0.05, x * 0.2, 0, 0.19, { bev: 0 }); g.box(0.05, 1.0, 0.05, x * 0.2, 0, -0.2, { bev: 0 }); }
    g.box(0.44, 0.1, 0.04, 0, 0.88, -0.2); g.box(0.3, 0.3, 0.03, 0, 0.55, -0.2, { bev: 0 });
    if (o.col) g.use('velvet', o.col).box(0.42, 0.06, 0.4, 0, 0.48, 0.01, { bev: 0.02 });
  },
  bucket(g) { g.use('worn').lathe([[0, 0], [0.14, 0], [0.18, 0.32], [0.16, 0.32], [0.13, 0.03], [0, 0.03]], 0, 0, 0, { seg: 10 }); g.use('iron').cyl(0.165, 0.03, 0, 0.2, 0, { open: true, seg: 10 }); g.tube([[-0.18, 0.3, 0], [0, 0.5, 0], [0.18, 0.3, 0]], 0.008); },
  chest(g, o = {}) {
    const w = o.w || 1, h = 0.5, d = 0.6; g.use(o.mat || 'fine').box(w, h, d);
    g.push(0, h, 0, 0, 1, 0, PI / 2); g.lathe([[d / 2, -w / 2], [d / 2, w / 2]], 0, 0, 0, { a0: 0, a1: PI, seg: 10, sx: 0.7 }); g.pop();
    g.use(o.trim || 'iron'); for (const x of [-0.35, 0.35]) { g.box(0.07, h, d + 0.02, x * w, 0, 0, { bev: 0 }); g.push(x * w, h, 0, 0, 1, 0, PI / 2); g.lathe([[d / 2 + 0.01, -0.035], [d / 2 + 0.01, 0.035]], 0, 0, 0, { a0: 0, a1: PI, seg: 10, sx: 0.7 }); g.pop(); }
    for (const x of [-1, 1]) { g.use(o.mat || 'fine'); g.push(x * w / 2, h, 0, x * PI / 2); g.poly(Array.from({ length: 11 }, (_, i) => [Math.cos(i / 10 * PI) * d / 2, Math.sin(i / 10 * PI) * d / 2 * 0.7])); g.pop(); }
    g.use('gold').box(0.12, 0.14, 0.04, 0, h - 0.1, d / 2 + 0.01);
  },
  candle(g, o = {}) { const h = o.h || 0.2; g.use('wax').cyl(0.025, h, 0, 0, 0, { seg: 6, bev: 0 }); g.use('glow', '#ffb050').ball(0.018, 0, h + 0.03, 0, { sy: 1.8, rows: 4 }); },
  candles(g, o = {}) { for (let i = 0; i < (o.n || 5); i++) { const a = i * 2.4, r = i ? 0.08 + i * 0.02 : 0; g.at(Math.sin(a) * r, 0, Math.cos(a) * r, () => P.candle(g, { h: 0.1 + ((i * 7) % 5) * 0.05 })); } if (o.light !== false) g.light(0, 0.5, 0, { color: '#ffa850', intensity: o.light || 3, range: 5, flicker: 'candle' }); },
  lantern(g, o = {}) {
    g.use('iron').lathe([[0, 0], [0.1, 0.02], [0.13, 0.06], [0, 0.06]], 0, 0, 0, { seg: 6 }); g.lathe([[0, 0.34], [0.16, 0.34], [0.05, 0.46], [0, 0.48]], 0, 0, 0, { seg: 6 });
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; g.box(0.02, 0.3, 0.02, Math.sin(a) * 0.12, 0.05, Math.cos(a) * 0.12, { bev: 0 }); }
    g.torus(0.05, 0.01, 0, 0.52, 0, { seg: 8, tube: 3 });
    g.use(o.always ? 'glow' : 'lamp', o.col || '#ffb860').cyl(0.1, 0.28, 0, 0.06, 0, { seg: 6, bev: 0 });
    if (o.light !== false) g.light(0, 0.2, 0, { color: o.col || '#ffb060', intensity: o.light || 8, range: o.range || 9, flicker: 'candle' });
  },
  // Wall torch, mounted at origin, sticking out toward +Z.
  torch(g, o = {}) {
    g.use('iron').box(0.12, 0.3, 0.04, 0, -0.15, 0.02); g.beam([0, -0.05, 0], [0, 0.05, 0.25], 0.04); g.cyl(0.07, 0.08, 0, 0.05, 0.27, { seg: 8, open: true });
    g.use('wood').along([0, -0.2, 0.2], [0, 0.3, 0.32], L => g.cyl(0.025, L, 0, 0, 0, { r2: 0.04, seg: 6 }));
    g.use('ember').ball(0.06, 0, 0.32, 0.32, { rows: 4 });
    g.light(0, 0.55, 0.45, { color: '#ff9a48', intensity: o.light ?? 10, range: o.range || 10, flicker: 'fire', fx: 'torch', scale: 0.8, at: [0, 0.36, 0.33] });
  },
  brazier(g, o = {}) {
    g.use('iron'); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; g.tube([[Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4], [Math.sin(a) * 0.2, 0.5, Math.cos(a) * 0.2], [Math.sin(a) * 0.3, 0.95, Math.cos(a) * 0.3]], 0.03); }
    g.lathe([[0, 0.8], [0.2, 0.82], [0.42, 1.0], [0.45, 1.15], [0.41, 1.15], [0.3, 1.0], [0, 0.95]], 0, 0, 0, { seg: 14 });
    g.use('ember').blob(0.3, 0, 1.05, 0, { sy: 0.35, det: 1 });
    g.light(0, 1.5, 0, { color: '#ff9040', intensity: o.light ?? 16, range: 12, flicker: 'fire', fx: 'fire', scale: 0.7, at: [0, 1.1, 0] });
  },
  lamppost(g, o = {}) {
    const h = o.h || 3.2; g.use('iron').lathe([[0.16, 0], [0.14, 0.3], [0.07, 0.5], [0.05, h], [0, h]], 0, 0, 0, { seg: 8 });
    g.tube([[0, h - 0.3, 0], [0, h, 0.2], [0, h, 0.5], [0, h - 0.1, 0.6]], 0.03);
    g.at(0, h - 0.65, 0.6, () => P.lantern(g, o));
  },
  books(g, o = {}) { let y = 0; const cols = ['#7a2a20', '#2a4a6a', '#3a5a2a', '#6a4a20', '#4a2a5a']; for (let i = 0; i < (o.n || 4); i++) { const h = 0.05 + g.r() * 0.04; g.at(0, y, 0, g.r() * 0.6 - 0.3, () => { g.use('leather', cols[(i + (o.k || 0)) % 5]).box(0.24, h, 0.32, 0, 0, 0, { bev: 0.008 }); g.use('paper').box(0.22, h * 0.7, 0.3, 0.015, h * 0.15, 0, { bev: 0 }); }); y += h; } },
  shelf(g, o = {}) {
    const w = o.w || 2, h = o.h || 2.4, d = 0.45, n = Math.round(h / 0.5); g.use(o.mat || 'fine');
    for (const x of [-1, 1]) g.box(0.06, h, d, x * w / 2, 0, 0); g.box(w, h, 0.03, 0, 0, -d / 2, { bev: 0 }); g.box(w + 0.16, 0.1, d + 0.08, 0, h, 0);
    for (let i = 0; i < n; i++) { const y = 0.05 + i * (h - 0.1) / n; g.use(o.mat || 'fine').box(w, 0.04, d, 0, y, 0, { bev: 0 }); g.use('books').box(w - 0.1, (h / n) * 0.78, d * 0.7, 0, y + 0.04, 0, { bev: 0, skip: 'nb' }); }
  },
  bottle(g, o = {}) { g.use('gloss', o.col || '#2e6a3a').lathe([[0, 0], [0.045, 0], [0.05, 0.15], [0.018, 0.22], [0.016, 0.3], [0, 0.3]], 0, 0, 0, { seg: 8 }); },
  potion(g, o = {}) { g.with({ mat: 'gloss', col: o.col || '#c040e0', glow: 0.8 }, () => g.lathe([[0, 0], [0.06, 0.01], [0.09, 0.08], [0.03, 0.16], [0.025, 0.22], [0, 0.22]], 0, 0, 0, { seg: 10 })); g.use('wood').cyl(0.025, 0.04, 0, 0.21, 0, { seg: 6, bev: 0 }); },
  mug(g) { g.use('wood').cyl(0.06, 0.14, 0, 0, 0, { seg: 8, bev: 0 }); g.use('soft', '#fff4e0').ball(0.06, 0, 0.14, 0, { sy: 0.5, rows: 4 }); },
  pot(g, o = {}) { g.use(o.mat || 'clay', o.col).lathe([[0, 0], [0.12, 0], [0.22, 0.18], [0.2, 0.32], [0.12, 0.4], [0.15, 0.45], [0.12, 0.45], [0.1, 0.38], [0, 0.36]], 0, 0, 0, { seg: 12 }); },
  vase(g, o = {}) { g.use('gloss', o.col || '#3a6aa8').lathe([[0, 0], [0.12, 0], [0.1, 0.05], [0.24, 0.3], [0.2, 0.5], [0.09, 0.62], [0.14, 0.75], [0.11, 0.75], [0, 0.6]], 0, 0, 0, { seg: 14 }); g.use('gold').torus(0.235, 0.012, 0, 0.32, 0, { tube: 4 }); },
  cauldron(g, o = {}) {
    g.use('iron').lathe([[0, 0.15], [0.3, 0.18], [0.52, 0.45], [0.45, 0.8], [0.5, 0.88], [0.42, 0.88], [0.4, 0.7]], 0, 0, 0, { seg: 16 });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3; g.cyl(0.04, 0.3, Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3, { seg: 6 }); }
    g.with({ mat: 'gloss', col: o.col || '#70c040', glow: 0.6 }, () => g.cyl(0.42, 0.02, 0, 0.74, 0, { seg: 14, bev: 0 }));
  },
  fence(g, len = 3, o = {}) {
    const h = o.h || 1.1, n = Math.max(1, Math.round(len / 2)); g.use(o.mat || 'wood');
    for (let i = 0; i <= n; i++) { const x = -len / 2 + len * i / n; g.box(0.14, h, 0.14, x, -0.1, 0, { jit: 0.02 }); g.cyl(0.1, 0.1, x, h - 0.1, 0, { r2: 0, seg: 4 }); }
    for (const y of [0.4, 0.8]) g.box(len, 0.1, 0.05, 0, h * y - 0.1, 0.08, { bev: 0.01 });
  },
  post(g, h = 2, o = {}) { g.use(o.mat || 'wood').box(o.w || 0.16, h, o.w || 0.16, 0, 0, 0); },
  signpost(g, o = {}) { g.use('wood').box(0.14, 2.4, 0.14); for (let i = 0; i < (o.n || 2); i++) g.at(0, 1.9 - i * 0.4, 0.09, (i ? -0.3 : 0.2), () => g.use('light').extrude([[-0.1, -0.13], [0.8, -0.13], [1, 0], [0.8, 0.13], [-0.1, 0.13]].map(([x, y]) => [i ? -x : x, y]), 0.04)); },
  hay(g) { g.use('hay').box(1.3, 0.7, 0.8, 0, 0, 0, { bev: 0.08 }); g.use('rope'); for (const x of [-0.35, 0.35]) g.box(0.03, 0.72, 0.82, x, -0.01, 0, { bev: 0 }); },
  log(g, o = {}) { const L = o.len || 2.5, r = o.r || 0.28; g.use('bark').tube([[-L / 2, r, 0], [0, r * 1.02, 0.03], [L / 2, r, 0]], t => r * (1 - t * 0.12), { seg: 10, n: 4 }); g.use('light'); for (const s of [-1, 1]) { g.push(s * L / 2, r, 0, 0, 1, 0, -s * PI / 2); g.lathe([[r * (s > 0 ? 0.88 : 1), 0], [0, 0.01]], 0, 0, 0, { seg: 10 }); g.pop(); } },
  stump(g, o = {}) { const r = o.r || 0.45, h = o.h || 0.6; g.use('bark').lathe([[r * 1.4, -0.1], [r * 1.05, 0.2], [r, h]], 0, 0, 0, { seg: 12, wob: (a, y) => Math.sin(a * 5) * 0.12 * (1 - y / h) }); g.use('light').lathe([[r, h], [0, h]], 0, 0, 0, { seg: 12 }); },
  rock(g, r = 1, o = {}) { g.use(o.mat || 'rock', o.col).blob(r, 0, r * 0.3, 0, { sy: o.sy || 0.7, sx: o.sx || 1.2, amp: o.amp ?? 0.3, flat: o.flat ?? true, det: o.det ?? (r > 2 ? 2 : 1), floor: -0.4, seed: o.seed, lo: 0.55 }); },
  mushroom(g, o = {}) { const s = o.s || 1; g.push(0, 0, 0, 0, s); g.use('soft', '#efe4cc').cyl(0.05, 0.2, 0, 0, 0, { r2: 0.035, seg: 8 }); g.with({ mat: 'gloss', col: o.col || '#c8321e', glow: o.glow || 0 }, () => g.lathe([[0.03, 0.17], [0.14, 0.16], [0.15, 0.19], [0.1, 0.27], [0, 0.3]], 0, 0, 0, { seg: 12 })); g.pop(); },
  wheel(g, r = 0.6, o = {}) { // in the YZ plane (axle along X)
    g.push(0, 0, 0, 0, 1, 0, PI / 2); g.use(o.mat || 'wood').torus(r, 0.05, 0, 0, 0, { seg: 20, tube: 5, sy: 1.3 }); g.cyl(0.1, 0.24, 0, -0.12, 0, { bottom: true, seg: 8 });
    for (let i = 0; i < (o.n || 10); i++) { const a = i * TAU / (o.n || 10); g.beam([0, 0, 0], [Math.sin(a) * r, 0, Math.cos(a) * r], 0.04, 0.04, { bev: 0 }); }
    g.use('iron').torus(r + 0.045, 0.015, 0, 0, 0, { seg: 20, tube: 4, sy: 3 }); g.pop();
  },
  cart(g, o = {}) {
    g.use('worn').box(1.5, 0.1, 2.4, 0, 0.7, 0); for (const x of [-1, 1]) g.box(0.06, 0.45, 2.4, x * 0.72, 0.8, 0); for (const z of [-1, 1]) g.box(1.5, 0.45, 0.06, 0, 0.8, z * 1.17);
    g.use('wood'); for (const x of [-1, 1]) g.beam([x * 0.5, 0.72, 1.1], [x * 0.4, 0.3, 2.8], 0.07);
    for (const x of [-1, 1]) g.at(x * 0.88, 0.6, -0.1, () => P.wheel(g, 0.58));
    if (o.load !== false) { g.at(-0.3, 0.8, -0.5, () => P.sack(g)); g.at(0.3, 0.8, 0.4, 0.3, () => P.crate(g, { s: 0.6 })); g.at(0.25, 0.8, -0.6, () => P.barrel(g, { h: 0.7, r: 0.26 })); }
  },
  tent(g, o = {}) {
    const r = o.r || 2.2, h = o.h || 2.2, n = 12, c1 = o.col || '#b02a2a', c2 = o.col2 || '#efe2c4';
    for (let i = 0; i < n; i++) { g.use('canvas', i % 2 ? c1 : c2); const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; if (i !== 0) g.lathe([[r, 0], [r, h]], 0, 0, 0, { a0, a1, seg: 2, min: 1 }); g.lathe([[r * 1.08, h - 0.25], [r * 1.08, h], [r * 0.6, h + r * 0.35], [r * 0.2, h + r * 0.8], [0, h + r * 1.15]], 0, 0, 0, { a0, a1, seg: 2, min: 1 }); }
    g.use('wood').cyl(0.05, h + r * 1.15 + 1, 0, 0, 0, { seg: 6 }); g.use('cloth', c1).face([[0, h + r * 1.15 + 0.95, 0], [0, h + r * 1.15 + 0.55, 0], [0.9, h + r * 1.15 + 0.75, 0.1]]);
  },
  // Pennant string between two points.
  bunting(g, a, b, o = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), sag = o.sag ?? L * 0.06, n = Math.floor(L / (o.gap || 0.6)), cols = o.cols || ['#b02a3a', '#e8b83a', '#3a5aa8'];
    g.use('rope').rope(a, b, 0.012, sag, { n: 10 });
    const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i++) { const p = at((i + 0.15) / n), q = at((i + 0.85) / n), m = at((i + 0.5) / n); g.with({ mat: 'cloth', col: cols[i % cols.length], wind: (x, y) => (y < m[1] - 0.1 ? 0.8 : 0) }, () => g.face([p, [m[0], m[1] - (o.drop || 0.45), m[2]], q])); }
  },
  flag(g, o = {}) {
    const h = o.h || 5; g.use('wood').cyl(0.06, h, 0, 0, 0, { r2: 0.04, seg: 6 }); g.use('gold').ball(0.09, 0, h + 0.05, 0, { rows: 4 });
    g.with({ mat: 'cloth', col: o.col || '#b02a3a', wind: x => x * 0.9 }, () => g.grid(8, 3, (u, v) => [u * 1.6, h - 0.1 - v * (0.9 - u * (o.pennant ? 0.8 : 0)) - (o.pennant ? u * 0.4 : 0), Math.sin(u * 7) * 0.08 * u]));
  },
  // Draped curtain hanging from y=h down to 0, width w, in local XY.
  curtain(g, w, h, o = {}) {
    const folds = o.folds || Math.max(3, Math.round(w * 2.5)), tie = o.tie;
    g.use(o.mat || 'velvet', o.col).grid(g.seg(folds * 4, 6), g.seg(8, 3), (u, v) => {
      let x = (u - 0.5) * w, k = 1;
      if (tie) { const t = Math.exp(-(((v - 0.62) / 0.22) ** 2)); k = 1 - t * 0.7; x = (tie * w / 2) + (x - tie * w / 2) * k; }
      const f = Math.sin(u * folds * TAU); return [x, h * (1 - v), f * (o.depth || 0.09) * (0.6 + v * 0.6) / Math.max(0.5, k), 0.72 + 0.28 * (f * 0.5 + 0.5)];
    });
    if (tie) g.use('gold').torus(w * 0.16, 0.03, tie * w * 0.35, h * 0.38, 0, { seg: 10, tube: 4 });
  },
  rug(g, w, d, o = {}) { g.use(o.mat || 'carpet', o.col).box(w, 0.02, d, 0, 0, 0, { bev: 0, skip: 'b' }); },
  ladder(g, h = 3, o = {}) { g.use('wood'); for (const x of [-0.25, 0.25]) g.box(0.06, h, 0.06, x, 0, 0, { bev: 0 }); for (let y = 0.3; y < h; y += 0.35) g.box(0.5, 0.04, 0.04, 0, y, 0, { bev: 0 }); },
  chain(g, a, b, sag = 0.2, o = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), s = o.s || 0.08, n = Math.max(2, Math.round(L / (s * 1.5))); g.use(o.mat || 'iron');
    if (g.lod < 0.5) return g.rope(a, b, s * 0.35, sag);
    const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i++) g.along(at(i / n), at((i + 1) / n), l => { g.push(0, l / 2, 0, 0, 1, PI / 2); g.torus(s * 0.5, s * 0.16, 0, 0, 0, { seg: 8, tube: 4, sz: 1.6, min: 6 }); g.pop(); }, (i % 2) * PI / 2);
  },
  shield(g, o = {}) { g.use('paint', o.col || '#8a2030').extrude(shield(0.7, 0.85), 0.05, 0, -0.42, 0); g.use('gold').extrude(star(0.2, 0.09), 0.03, 0, 0.05, 0.03, { bev: 0 }); },
  weaponRack(g) { g.use('wood'); for (const x of [-0.8, 0.8]) g.box(0.08, 1.5, 0.08, x, 0, 0); g.box(1.8, 0.08, 0.1, 0, 1.2, 0); g.box(1.8, 0.08, 0.4, 0, 0.1, 0); for (let i = 0; i < 5; i++) { const x = -0.6 + i * 0.3; g.use('light').cyl(0.02, 2.1, x, 0.15, 0.08, { seg: 5, bev: 0 }); g.use('steel').lathe([[0.02, 0], [0.05, 0.08], [0, 0.35]], x, 2.25, 0.08, { seg: 4, sz: 0.4 }); } },
  target(g) { g.use('wood'); for (const x of [-0.4, 0.4]) g.beam([x, 0, 0.2], [x * 0.5, 1.6, -0.1], 0.07); g.beam([0, 0, -0.7], [0, 1.5, -0.1], 0.07); g.push(0, 1.1, 0.1, 0, 1, PI / 2 - 0.2); g.use('hay').cyl(0.6, 0.2, 0, -0.1, 0, { bottom: true }); ['#f0e8d0', '#2a4a9a', '#c02a20', '#f0c030'].forEach((c, i) => g.use('plain', c).cyl(0.52 - i * 0.13, 0.01, 0, 0.1 + i * 0.006, 0, { bev: 0 })); g.pop(); },
  dummy(g) { g.use('wood').box(0.12, 1.8, 0.12); g.box(1.2, 0.1, 0.1, 0, 1.3, 0); g.use('canvas').lathe([[0, 0.8], [0.25, 0.85], [0.3, 1.2], [0.22, 1.5], [0, 1.52]], 0, 0, 0, { seg: 10 }); g.ball(0.18, 0, 1.7, 0); g.use('paint', '#b02a20').box(0.3, 0.06, 0.02, 0, 1.15, 0.3, { bev: 0 }); },
  anvil(g) { P.stump(g, { r: 0.3, h: 0.5 }); g.use('iron').box(0.3, 0.15, 0.2, 0, 0.5, 0); g.box(0.6, 0.16, 0.24, 0, 0.65, 0); g.along([0.3, 0.74, 0], [0.6, 0.78, 0], L => g.cone(0.08, L, 0, 0, 0, { seg: 8 })); },
  campfire(g, o = {}) {
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; g.at(Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75, a, () => P.rock(g, 0.2, { det: 1 })); }
    g.use('ash').cyl(0.7, 0.03, 0, 0, 0, { bev: 0 });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.use('bark', '#3a2a20').tube([[Math.sin(a) * 0.55, 0.05, Math.cos(a) * 0.55], [Math.sin(a) * 0.05, 0.5, Math.cos(a) * 0.05]], 0.07, { seg: 6, cap: true }); }
    if (o.lit !== false) { g.use('ember').blob(0.35, 0, 0.05, 0, { sy: 0.3, det: 1 }); g.light(0, 1.0, 0, { color: '#ff8a3a', intensity: o.light ?? 30, range: 16, flicker: 'fire', priority: 2 }); }
  },
  bedroll(g, o = {}) { g.use('cloth1', o.col || '#7a5a8a').box(0.9, 0.08, 2, 0, 0, 0, { bev: 0.03 }); g.use('cloth1', '#e0d4b8').box(0.6, 0.12, 0.35, 0, 0.06, -0.75, { bev: 0.05 }); },
  // Door leaf hinged at x=0, extending to +x.
  door(g, w = 1.2, h = 2.3, o = {}) {
    g.use(o.mat || 'plank', o.col); if (o.arch) g.extrude(arch(w, h, o.arch, w / 2, 0), 0.1, 0, 0, 0); else g.box(w, h, 0.1, w / 2, 0, 0);
    g.use(o.trim || 'iron'); for (const y of [0.2, 0.7]) for (const z of [-1, 1]) g.box(w * 0.8, 0.08, 0.02, w * 0.4, h * y, z * 0.055, { bev: 0 });
    g.use('brass'); for (const z of [-1, 1]) { g.push(w * 0.82, h * 0.45, z * 0.07, 0, 1, PI / 2); g.torus(0.07, 0.015, 0, 0, 0, { seg: 10, tube: 4 }); g.pop(); }
  },
  sandbag(g) { g.use('canvas', '#a89878').lathe([[0, 0], [0.14, 0.02], [0.17, 0.2], [0.1, 0.4], [0.04, 0.45], [0, 0.46]], 0, 0, 0, { seg: 8 }); },
  apple(g, o = {}) { g.use('gloss', o.col || '#c8201a').lathe([[0, 0.01], [0.04, 0], [0.065, 0.05], [0.06, 0.09], [0.03, 0.115], [0, 0.1]], 0, 0, 0, { seg: 10 }); g.use('wood').cyl(0.006, 0.04, 0, 0.1, 0, { seg: 4, bev: 0 }); },
  crown(g) {
    g.use('gold').lathe([[0.13, 0], [0.14, 0.07], [0.125, 0.07], [0.12, 0]], 0, 0, 0, { seg: 20 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.at(Math.sin(a) * 0.135, 0.06, Math.cos(a) * 0.135, a, () => { g.use('gold').extrude([[-0.04, 0], [0.04, 0], [0, 0.1]], 0.015, 0, 0, 0, { bev: 0 }); g.ball(0.016, 0, 0.105, 0, { rows: 4 }); g.use('gloss', i % 2 ? '#c01030' : '#2050c0').ball(0.018, 0, -0.025, 0.005, { rows: 4 }); }); }
    g.use('velvet', '#8a1020').ball(0.12, 0, 0.05, 0, { half: true, sy: 0.8 });
  },
  // A cluster of clutter.
  clutter(g, o = {}) { const k = o.k ?? Math.floor(g.r() * 3); if (k === 0) { P.barrel(g); g.at(0.8, 0, 0.2, () => P.barrel(g, { h: 0.9 })); g.at(0.3, 0, 0.85, () => P.sack(g)); } else if (k === 1) { P.crate(g); g.at(0.1, 0.9, 0, 0.4, () => P.crate(g, { s: 0.6 })); g.at(0.95, 0, 0.1, () => P.barrel(g)); } else { P.sack(g); g.at(0.6, 0, 0.1, 1, () => P.sack(g)); g.at(-0.5, 0, 0.4, () => P.bucket(g)); g.at(0.2, 0, -0.7, 0.2, () => P.crate(g, { s: 0.8 })); } },
};

// Run-time props: g.addProp(id, { data: { make: 'barrel' } })
for (const k of Object.keys(P)) SHARED[k] = (g, d) => P[k](g, typeof d.v === 'object' ? d.v : d.v ?? {});
