// What fills a street between its fronts: goods outside shops, wires and lanterns overhead,
// tram lines, kerbs, and a landmark closing each end.
import * as THREE from '../three.js';
import { plain, LIB, modelSize } from '../build.js';
import { rng, hash } from '../../../core/util.js';
import { T } from '../../../core/tuning.js';
import { Pen } from './kit.js';
import { fronts, GROUPS } from './windows.js';
import { building } from './arch.js';
import { sf, tinted } from './surfaces.js';
import { budget } from './budget.js';
import { grove } from '../nature.js';

const PI = Math.PI;
const paint = (b, c, rough = 0.6, metal = 0, cls) => new Pen(b, plain(0xffffff, rough < 0.45 ? 0.35 : rough > 0.75 ? 0.85 : 0.6, metal), { cls: cls ?? (metal >= 0.5 ? 3 : 1) }).col(c);
const tn = (n, c, a) => { const [spec, tint] = tinted(n, c, a); return { spec, tint }; };

// A distant block: massing with setbacks and a skin of windows.
export function tower(S, x, z, ry, w, d, floors, o) {
  const b = S.far, r = rng(hash(`t${x | 0}:${z | 0}`)), F = fronts(S), y0 = o.y ?? -1, modern = S.name === 'modern';
  if (!modern) { // low old town behind the walls
    const n = Math.min(floors, 4), h = n * 3.4, P = new Pen(b, tn('lime', 0xe0d0b0, 0.3)), R = new Pen(b, 'roof');
    b.at(x, y0, z, ry, () => { P.box(w, h, d, 0, 0, -d / 2, 'd'); const t = [0, h + 4, -d / 2], c = [[-w / 2, h, 0], [w / 2, h, 0], [w / 2, h, -d], [-w / 2, h, -d]]; for (let i = 0; i < 4; i++) R.q(c[i], c[(i + 1) % 4], t, t); });
    return;
  }
  const H = floors * 3.5, col = r.pick([0x8a8e94, 0x9a948a, 0x6e7884, 0xa8a090]), P = new Pen(b, tn('concrete', col, 0.2));
  const tiers = r() < 0.5 ? [[1, 0, 0.7], [0.7, 0.7, 1]] : [[1, 0, 1]];
  b.at(x, y0, z, ry, () => {
    for (const [k, a, c] of tiers) {
      const tw = w * k, td = d * k, z0 = -(d - td) / 2; P.box(tw, (c - a) * H, td, 0, a * H, z0 - td / 2, 'd');
      const rows = Math.floor((c - a) * H / 3.5), n = Math.max(2, Math.floor(tw / 4));
      for (let f = 1; f < rows; f++) {
        const y = a * H + f * 3.5;
        if (o.lit) { for (let i = 0; i < n; i++) if (r() < o.lit * 1.3) F.pane(b, tw / n - 0.8, 1.8, -tw / 2 + (i + 0.5) * tw / n, y, z0 + 0.1, { room: r() < 0.7 ? 'office90' : 'flat90', level: T.windowLitK * r.range(0.4, 1.1), tint: r() < 0.6 ? 0xc8e0ff : 0xffd0a0, bars: [3, 1] }); }
        else F.pane(b, tw - 1.5, 1.6, 0, y, z0 + 0.1, { room: 'office90', bars: [Math.min(15, n * 2), 1], level: 0.1 });
      }
    }
    if (r() < 0.5) { P.box(0.6, 14, 0.6, 0, H, -d / 2, 'd'); if (o.lit) b.box(plain(0xff2010, 0.5, 0, 3), 1.2, 1.2, 1.2, 0, H + 14, -d / 2); }
  });
}

const put = (b, n, x, y, z, ry = 0, s = 1) => { if (LIB.models.has(n)) { b.put(n, x, y, z, ry, s); return modelSize(n)[1] * s; } return 0; };
function wire(P, a, c, sag, r = 0.012, n = 8) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t]); } P.tube(pts, r, 3); return pts; }

// goods set out in front of a shop; local +z points into the street
function stall(S, b, r, kind, w) {
  const y = 0.15, wood = new Pen(b, tn('boards', 0xffffff, 0.14));
  const trestle = (x, len) => { wood.box(len, 0.05, 0.7, x, y + 0.75, 0.55); for (const i of [-1, 1]) for (const j of [-1, 1]) wood.box(0.05, 0.75, 0.05, x + i * (len / 2 - 0.08), y, 0.55 + j * 0.28, 'dt'); };
  const produce = (x, yy, z, rad) => { const P = paint(b, r.pick([0xb04020, 0xd08a20, 0x6a8a30, 0xc8b040, 0x7a2a40, 0x8aa040]), 0.5, 0, 0); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = rad * Math.sqrt(i / 9); P.lathe([[0, 0], [0.06, 0.03], [0.06, 0.08], [0, 0.11]], x + Math.cos(a) * d, yy + (1 - d / rad) * 0.08, z + Math.sin(a) * d, 6); } };
  const k = r.int(0, 4), L = Math.min(w - 0.4, 2.2);
  if (kind === 'old') {
    if (k === 0) { trestle(0, L); for (let i = -1; i <= 1; i++) { put(b, 'basket2', i * L / 3, y + 0.8, 0.55, r(), 1.5); produce(i * L / 3, y + 1.02, 0.55, 0.16); } put(b, 'tallcrate', 0.2, y, 0.5, PI / 2); }
    else if (k === 1) { for (let i = 0; i < 3; i++) put(b, 'pot', -0.8 + i * 0.75, y, 0.45, r() * 6, r.range(1.1, 1.6)); put(b, 'claypot', 1.3, y, 0.5, 0, 1.6); put(b, 'bucket', -1.4, y, 0.8, r()); }
    else if (k === 2) { const h = put(b, 'tallcrate', -0.5, y, 0.45, PI / 2 + 0.1); put(b, 'crate', -0.5, y + h, 0.45, 0.2); put(b, 'wbarrel', 0.7, y, 0.5, r()); for (let i = 0; i < 3; i++) put(b, 'sack', 0.1 + (i % 2) * 0.1, y + (i >> 1) * 0.2, 1.0 - (i % 2) * 0.1, 1.4 + i * 0.3, 1.1); }
    else if (k === 3) { put(b, 'stool', -0.6, y, 0.6, r()); put(b, 'stool', 0.5, y, 0.8, r()); wood.box(0.7, 0.04, 0.7, 0, y + 0.7, 0.5); wood.box(0.08, 0.7, 0.08, 0, y, 0.5); put(b, 'basket2', 0, y + 0.74, 0.5, 0, 1.2); put(b, 'broom', 1.1, y, 0.15, 0); }
    else { put(b, 'handcart', -0.7, y, 0.5, 0.4); put(b, 'ladder', 0.6, y, 0.35, 0); for (let i = 0; i < 4; i++) put(b, 'sack', 0.1, y + i * 0.19, 0.95, 1.57 + r.range(-0.2, 0.2), 1.1); }
  } else if (kind === 'london') {
    if (k < 2) { for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - (i > 1); j++) put(b, 'sack', -0.9 + j * 0.6 + (i % 2) * 0.2, y + i * 0.19, 0.35, PI / 2 + r.range(-0.1, 0.1), 1.1); }
    else if (k === 2) { const P = paint(b, 0xa01818, 0.4); P.lathe([[0.3, 0], [0.3, 0.1], [0.26, 0.12], [0.26, 1.3], [0.31, 1.35], [0.31, 1.42], [0.24, 1.5], [0.1, 1.6], [0, 1.62]], 0, y, 2.9, 16); paint(b, 0x111111).box(0.25, 0.04, 0.05, 0, y + 1.2, 3.15); }
    else if (k === 3) { put(b, 'bin', 0, y, 0.4, 0); put(b, 'tallcrate', 0.9, y, 0.4, PI / 2); }
  } else {
    const F = fronts(S), g = F.night ? T.signGlowK * 0.8 : 0;
    if (k === 0 && kind === 'tokyo') for (let i = 0; i < 2; i++) { const P = paint(b, i ? 0xd8d8d8 : 0xa02020, 0.4); P.box(1.0, 1.85, 0.7, i * 1.05 - 0.5, y, 0.4, 'b'); F.pic(b, 'vending', 0.95, 1.8, i * 1.05 - 0.5, y + 0.03, 0.76, { glow: g, flip: !!i }); }
    else if (k <= 1) { for (let i = 0; i < 5; i++) put(b, 'pcrate', (i % 2) * 0.55 - 0.6, y + (i >> 1) * 0.25, 0.4, r.range(-0.1, 0.1)); put(b, 'trashbag', 0.8, y, 0.5, r()); put(b, 'trashbag', 1.2, y, 0.4, r(), 0.9); }
    else if (k === 2) { put(b, 'chalkboard', -0.5, y, 0.9, 0.3, 0.8); put(b, 'planter', 0.7, y, 0.35, 0, 1.3); }
    else if (k === 3) { for (let i = 0; i < 4; i++) put(b, 'carton', (i % 3) * 0.45 - 0.5 + (i > 2) * 0.4, y + (i > 2) * 0.34, 0.4, r.range(-0.2, 0.2)); put(b, 'aircon', 1.0, y, 0.3, 0); }
    else { put(b, 'utility', -0.6, y, 0.3, 0); put(b, 'bin', 0.4, y, 0.4, 0); }
  }
}

// Landmarks that close the view down a street. Front at z=0 facing +z.
function landmark(S, b, kind, r) {
  const F = fronts(S), night = F.night, Q = budget().orn;
  const stone = new Pen(b, tn('ashlar', 0xe0d4bc, 0.34)), dark = paint(b, 0x15120f, 0.9, 0, 0), copper = paint(b, 0x5a8a78, 0.5, 0.5);
  const dome = (P, x, y, z, R, k = 1) => P.lathe(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * PI / 2; return [Math.max(0.01, R * Math.cos(a)), R * k * Math.sin(a)]; }), x, y, z, 20);
  const wins = (w, y0, rows, n, z = 0.05, ww = 1.6, wh = 2.4, gap = 4) => { for (let f = 0; f < rows; f++) for (let i = 0; i < n; i++) F.arch(b, ww, wh - ww / 2, ww / 2, -w / 2 + (i + 0.5) * w / n, y0 + f * gap, z, { room: r.pick(GROUPS.home), lit: night && r() < 0.4, bars: [2, 3], tint: night ? 0xffd0a0 : 0xc8d4e0 }, 6); };
  if (kind === 'shanghai') { // a domed bank with a clock tower, after the Bund
    stone.box(60, 20, 20, 0, 0, -10, 'd'); stone.box(61, 1.2, 21, 0, 20, -10); stone.box(44, 6, 16, 0, 21, -11, 'd'); stone.box(45, 0.8, 17, 0, 27, -11);
    wins(56, 2, 1, 13, 0.05, 2.2, 4.5); wins(56, 9, 2, 13, 0.05, 1.8, 3.4, 5); wins(40, 22.5, 1, 10, -2.95, 1.6, 2.6);
    for (let i = 0; i < 8; i++) { const x = -14 + i * 4; stone.lathe([[0.8, 0], [0.6, 0.8], [0.52, 11.5], [0.85, 12.5]], x, 7, 1.2, 12); }
    stone.box(32, 1.6, 2.6, 0, 19.5, 1.0); stone.box(32, 7, 2.4, 0, 0, 0.6, 'd'); for (let i = 0; i < 7; i++) F.arch(b, 2.4, 3.6, 1.2, -12 + i * 4, 0.6, 1.85, { room: 'office40', bars: [3, 4] });
    stone.box(16, 8, 16, 0, 27, -11, 'd'); stone.lathe([[7.5, 0], [7.5, 7], [8, 7.2], [8, 8], [7, 8]], 0, 35, -11, 24);
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; stone.lathe([[0.4, 0], [0.35, 6.5]], Math.cos(a) * 7.8, 35.3, -11 + Math.sin(a) * 7.8, 6); }
    copper.lathe(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * PI / 2; return [Math.max(0.01, 7.2 * Math.cos(a)), 8 * Math.sin(a)]; }), 0, 43, -11, 24);
    stone.lathe([[1.4, 0], [1.2, 4], [1.5, 4.2], [0.2, 7], [0.05, 10]], 0, 50.5, -11, 10);
    // clock tower to one side
    stone.box(9, 44, 9, 24, 0, -8, 'd'); stone.box(10, 1, 10, 24, 44, -8); stone.box(7, 8, 7, 24, 45, -8, 'd'); stone.lathe([[5, 0], [3.5, 4], [1.5, 9], [0.1, 14]], 24, 53, -8, 4, PI / 4);
    F.pic(b, 'clock', 5, 5, 24, 37, -3.45);
    for (let f = 0; f < 3; f++) F.pane(b, 2, 3, 24, 23 + f * 4.5, -3.45, { room: 'office40', bars: [2, 3] });
  } else if (kind === 'manila') { // a baroque church front with a bell tower
    const lime = new Pen(b, tn('ashlar', 0xd8c4a0, 0.32));
    lime.box(24, 14, 30, 0, 0, -15, 'd'); lime.box(25, 0.8, 1.2, 0, 7, 0.3); lime.box(25, 0.9, 1.4, 0, 14, 0.3);
    lime.box(14, 6, 2, 0, 14.9, -1); lime.q([-8, 20.9, 0], [8, 20.9, 0], [0, 25, 0], [0, 25, 0]); lime.q([8, 20.9, 0], [8, 20.9, -2], [0, 25, -2], [0, 25, 0]); lime.q([0, 25, 0], [0, 25, -2], [-8, 20.9, -2], [-8, 20.9, 0]);
    for (const s of [-1, 1]) lime.q(s > 0 ? [7, 14.9, -0.5] : [-12, 14.9, -0.5], s > 0 ? [12, 14.9, -0.5] : [-7, 14.9, -0.5], s > 0 ? [7, 19, -0.5] : [-7, 19, -0.5], [s * 7, 19, -0.5]);
    for (const x of [-11, -6.5, -3, 3, 6.5, 11]) for (const y of [0, 7.8]) lime.lathe([[0.6, 0], [0.45, 0.5], [0.4, y ? 5.6 : 6.4], [0.65, y ? 6.2 : 7]], x, y, 0.5, 10);
    F.pic(b, 'door2', 3.6, 5.5, 0, 0, 0.05);
    F.arch(b, 3, 2.5, 1.5, 0, 9, 0.05, { room: 'colonial', lit: night, bars: [3, 3], tint: 0xffc080 }); F.arch(b, 2, 2, 1, 0, 16, 0.05, { room: 'colonial', lit: night, bars: [2, 2] });
    for (const s of [-1, 1]) { F.arch(b, 1.8, 2.4, 0.9, s * 8.75, 9, 0.05, { room: 'colonial', lit: night && s > 0, bars: [2, 3] }); dark.box(1.6, 3, 0.1, s * 8.75, 2, 0.02); }
    lime.box(0.4, 3, 0.4, 0, 25, -0.5); lime.box(1.8, 0.4, 0.4, 0, 26.6, -0.5);
    for (let i = 0; i < 4; i++) { const w = 8 - i * 1.1, y = i ? 14 + (i - 1) * 6 : 0, h = i ? 6 : 14; lime.box(w, h, w, 16, y, -5, 'd'); lime.box(w + 0.8, 0.6, w + 0.8, 16, y + h - 0.6, -5); if (i) for (const s of [-1, 1]) { dark.box(1.3, 3, 0.1, 16 + s * 1.2 * (w / 7), y + 1.2, -5 + w / 2); dark.box(0.1, 3, 1.3, 16 - w / 2, y + 1.2, -5 + s * 1.2 * (w / 7)); } }
    dome(lime, 16, 32, -5, 2.4, 1.3); lime.lathe([[6, 0], [6, 5]], 0, 14, -24, 16); dome(copper, 0, 19, -24, 6.2);
  } else if (kind === 'london') { // a church spire over a terrace
    stone.box(8, 22, 8, 0, 0, -6, 'd'); stone.box(9, 1, 9, 0, 22, -6); stone.lathe([[3.6, 0], [3.6, 7], [4, 7.5], [3, 8]], 0, 23, -6, 12); stone.lathe([[3, 0], [2.2, 6], [2.4, 6.5], [1.6, 8], [0.1, 24]], 0, 31, -6, 12);
    F.pic(b, 'clock', 3.4, 3.4, 0, 16.5, -1.95); for (let i = -2; i <= 2; i++) stone.lathe([[0.5, 0], [0.4, 9]], i * 2.2, 1, 0.5, 10);
    stone.box(12, 1.2, 3, 0, 10, -0.5); stone.q([-6, 11.2, 1], [6, 11.2, 1], [0, 14, 1], [0, 14, 1]); stone.box(12, 1, 3, 0, 0, -0.5, 'd');
  } else { // a slab tower across the end
    const P = new Pen(b, tn('tilewall', 0xa0a4a8, 0.22)); P.box(50, 60, 20, 0, 0, -10, 'd');
    for (let f = 2; f < 17; f++) for (let i = 0; i < 12; i++) if (!night || r() < 0.45) F.pane(b, 3.2, 1.8, -22 + i * 4, f * 3.5, 0.05, { room: 'office90', lit: night, r: r(), bars: [3, 1], tint: r() < 0.7 ? 0xc8e0ff : 0xffd8b0 });
    if (night) { F.pic(b, kind === 'tokyo' ? 'jp2' : 'as2', 24, 3.75, 0, 61, -1, { glow: T.signGlowK * 1.4 }); for (const s of [-1, 1]) F.pic(b, kind === 'tokyo' ? 'vjp' + (s + 1) : 'vas' + (s + 1), 4, 16, s * 16, 20, 0.4, { glow: T.signGlowK * 1.3 }); }
  }
}

export function dressStreet(S) {
  const st = S.streetOf; if (!st) return;
  const { half, len, end0, end1 } = st, b = S.b, r = rng(hash('street' + S.seed)), Q = budget(), F = fronts(S), night = F.night;
  const city = S.name === 'modern' ? S.v.kind || 'asia' : S.name, modern = S.name === 'modern', face = half + 4;
  // kerbstones and gutters
  const kerb = new Pen(b, tn('ashlar', 0xb0aca4, 0.26)), gut = paint(b, 0x2a2826, 0.8, 0, 0);
  for (const s of [-1, 1]) {
    kerb.box(0.3, 0.17, end1 - end0, s * (half + 0.1), 0, (end0 + end1) / 2, 'd');
    gut.q([s * half - 0.05 - (s > 0 ? 0.4 : 0), 0.012, end1], [s * half + 0.05 + (s < 0 ? 0.4 : 0), 0.012, end1], [s * half + 0.05 + (s < 0 ? 0.4 : 0), 0.012, end0], [s * half - 0.05 - (s > 0 ? 0.4 : 0), 0.012, end0]);
  }
  const iron = paint(b, 0x1c1c1e, 0.6, 0.5);
  if (city === 'shanghai' || city === 'manila') { // tram rails and their overhead line
    const rail = paint(b, 0x6a6660, 0.35, 0.9);
    for (const t of [-2.6, 2.6]) { for (const g of [-0.72, 0.72]) { rail.box(0.07, 0.02, end1 - end0, t + g, 0, (end0 + end1) / 2, 'd'); gut.box(0.06, 0.015, end1 - end0, t + g - Math.sign(g) * 0.065, 0, (end0 + end1) / 2, 'd'); } iron.tube([[t, 6.2, end0], [t, 6.2, end1]], 0.012, 3); }
    for (let z = end0 + 10; z < end1; z += 24) wire(iron, [-face, 7, z], [face, 7, z], 0.8);
  }
  if (modern && Q.orn) { const ln = paint(b, 0xc8c8c0, 0.7, 0, 0); for (let z = end0; z < end1; z += 8) ln.box(0.14, 0.012, 3.5, 0, 0, z, 'd'); for (let i = -6; i <= 6; i++) ln.box(0.5, 0.012, 3, i * 1.0, 0, -len + 6, 'd'); }
  // wires strung across and along
  if (Q.orn) {
    const nW = city === 'london' ? 3 : modern ? 14 : 9;
    for (let i = 0; i < nW; i++) { const z = r.range(end0 + 5, end1 - 5), y = r.range(6.5, 10); wire(iron, [-face, y, z], [face, y + r.range(-1, 1), z + r.range(-8, 8)], r.range(0.5, 1.4)); }
    if (city !== 'london' && city !== 'suburb') for (const s of [-1, 1]) { // poles along the kerb
      const pole = new Pen(b, modern ? 'concrete' : 'pine'); let prev = null;
      for (let z = end0 + 6 + (s > 0 ? 12 : 0); z < end1; z += 26) {
        const x = s * (half + 0.5); pole.lathe([[0.16, 0], [0.11, 9.5], [0, 9.6]], x, 0, z, 8); pole.box(1.8, 0.12, 0.12, x, 8.6, z); pole.box(1.4, 0.12, 0.12, x, 7.9, z);
        if (modern && r() < 0.5) paint(b, 0x707478, 0.5, 0.5).lathe([[0, 0], [0.3, 0], [0.3, 0.9], [0, 0.9]], x - s * 0.4, 6.3, z, 10);
        if (prev !== null) for (const [dx, y] of [[-0.8, 8.75], [0, 8.75], [0.8, 8.75], [-0.6, 8.05], [0.6, 8.05]].slice(0, Q.orn > 1 ? 5 : 3)) wire(iron, [x + dx, y, prev], [x + dx, y, z], 0.5 + Math.abs(dx) * 0.3);
        prev = z;
      }
    }
  }
  // lanterns and bunting over the old streets
  if (Q.orn && (city === 'shanghai' || city === 'asia' || city === 'manila')) {
    const red = paint(b, 0x8a2418, 0.7, 0, 4), gold = paint(b, 0xc8a040, 0.5, 0.6);
    for (let z = -len - 16; z < (city === 'manila' ? 0 : len - 6); z += city === 'manila' ? 40 : 21) {
      const pts = wire(iron, [-face, 8.5, z], [face, 8.5, z + 3], 1.6, 0.012, 12);
      for (let i = 1; i < 12; i++) {
        const [x, y, zz] = pts[i];
        if (city === 'manila') { const P = paint(b, [0xa88848, 0x8a3a30, 0x4a5a78, 0xb8b0a0][i % 4], 0.9, 0, 4); for (let k = 0; k < 3; k++) { const q = pts[i + 1], t = k / 3, px = x + (q[0] - x) * t, py = y + (q[1] - y) * t, pz = zz + (q[2] - zz) * t; P.grid(1, 1, (u, v) => [px + (u - 0.5) * 0.45 * v, py - 0.5 * (1 - v), pz], { two: true }); } }
        else if (i % 2 && i > 1 && i < 11) {
          if (night) b.add(new THREE.SphereGeometry(0.3, 10, 8).scale(1, 0.85, 1).translate(x, y - 0.5, zz), plain(0xff3018, 0.5, 0, 1.6));
          else red.lathe([[0.12, -0.26], [0.26, -0.15], [0.3, 0], [0.26, 0.15], [0.12, 0.26]], x, y - 0.5, zz, 10);
          gold.lathe([[0.13, -0.3], [0.13, -0.25]], x, y - 0.5, zz, 8); gold.lathe([[0.13, 0.25], [0.13, 0.3]], x, y - 0.5, zz, 8); red.tube([[x, y - 0.8, zz], [x, y - 1.15, zz]], 0.03, 4); iron.tube([[x, y, zz], [x, y - 0.2, zz]], 0.01, 3);
        }
      }
    }
  }
  // goods outside the shops
  if (Q.orn) {
    const kind = city === 'london' ? 'london' : modern ? (city === 'tokyo' ? 'tokyo' : 'modern') : 'old';
    let list = (S.shops || []).filter(s => Math.abs(s.z) < len + 25);
    if (city === 'london' || city === 'manila') for (let z = -len - 10; z < len + 10; z += 7) for (const s of [-1, 1]) list.push({ x: s * face, z: z + r.range(-2, 2), nx: -s, nz: 0, w: 2.6 });
    for (const s of list) {
      if (r() > (s.open ? 0.95 : 0.6) * Q.clutter + 0.1) continue;
      const near = Math.abs(s.z) < len;
      b.at(s.x + s.nx * 0.25, 0, s.z + s.nz * 0.25, Math.atan2(s.nx, s.nz), () => stall(S, b, r, kind, s.w));
      if (near && !S.arena && Math.abs(s.nx) > 0.5) { S.solid(s.x + s.nx * 0.6, s.z, 1.0, 2.2, 0, true); }
    }
    if (city === 'suburb' || city === 'london') for (let z = -len; z < len; z += 19) put(b, city === 'suburb' ? 'hydrant' : 'bin', (r() < 0.5 ? -1 : 1) * (half + 0.6), 0.15, z + 5, r() * 6);
  }
  // close both ends with a cross street and something worth looking at
  for (const [z, ry, main] of [[end0 - 14, 0, true], [end1 + 14, PI, false]]) {
    const dir = Math.cos(ry);
    b.box(sf('paving', { alb: 0.24, desat: 0.6 }), 160, 0.15, 4, 0, 0, z + dir * 2);
    const gap = main && city !== 'suburb' ? (city === 'shanghai' ? 30 : city === 'manila' ? 22 : city === 'london' ? 8 : 25) : 0;
    if (gap) (Q.orn ? b : S.far).at(0, 0, z - (city === 'london' ? 0 : 4) * dir, ry, () => landmark(S, Q.orn ? b : S.far, city, r));
    for (const s of [-1, 1]) for (let x = gap; x < 75;) {
      const w = r.range(10, 15), cx = s * (x + w / 2); x += w;
      building(S, cx, z, ry, w, 10, city === 'manila' || city === 'suburb' ? 2 : r.int(3, modern ? 8 : 5), { far: true, lod: Q.orn > 1 && Math.abs(cx) < 30 ? 1 : 0, shop: r() < 0.6, lit: night ? 0.45 : 0, y: 0 });
    }
    // fill the corner blocks' exposed flanks
    for (const s of [-1, 1]) { const P = new Pen(S.far, tn('render', 0xb8ac98, 0.22)); for (let i = 0; i < 4; i++) P.box(14, r.range(10, modern ? 40 : 20), 14, s * (face + 20 + i * 15), 0, z + dir * (24 + r() * 6), 'd'); }
  }
  if (city === 'manila' || city === 'suburb') { const l = []; for (let i = -3; i <= 3; i++) if (i) l.push({ x: i * 9, z: end0 - 11, y: 0, s: 1.1, ry: i }); S.add(grove(city === 'manila' ? 'palm' : 'broad', l, { shadow: false })); }
}
