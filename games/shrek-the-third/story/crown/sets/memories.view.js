import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { cookie, cookiePts, cane, lolly, gum, daisy, SPRINKLES } from '../view/models4.js';
import { MEM, roadX, roadY, roadH, fieldH, CHAPEL_Y, SLAB_Y } from './memories.js';
import { clamp } from '../../../core/math.js';
const PI = Math.PI;
const GB = 'gingerbread*#a8682c', GB2 = 'gingerbread*#7a4620', ICE = 'k#f8f0f0';

const doodle = (x, cx, cy, s, col) => { x.strokeStyle = col; x.lineWidth = s * 0.08; x.beginPath(); cookiePts(s).forEach(([a, b], i) => (i ? x.lineTo(cx + a, cy - b) : x.moveTo(cx + a, cy - b))); x.closePath(); x.stroke(); Pt.circ(x, cx - s * 0.07, cy - s * 0.83, s * 0.025, col); Pt.circ(x, cx + s * 0.07, cy - s * 0.83, s * 0.025, col); };
const board = (x, w, h, r) => {
  x.fillStyle = '#2a3a30'; x.fillRect(0, 0, w, h); Pt.grime(x, w, h, r, 30, 0.12, '220,230,220');
  Pt.fit(x, 'Baking 101', w * 0.3, h * 0.16, w * 0.5, h * 0.14, { color: '#f0f0e8', font: Pt.BODY });
  Pt.lines(x, '2 + 2 = 4 gumdrops\nFlour + Spice = Us\nNever trust a fox', w * 0.3, h * 0.58, w * 0.5, h * 0.1, { color: '#e8e8d8', font: Pt.BODY, weight: 600, lh: 1.6 });
  doodle(x, w * 0.78, h * 0.85, h * 0.7, '#f0f0e8');
};
const drawing = i => (x, w, h, r) => { x.fillStyle = ['#f8f0d8', '#e0ecf8', '#f8e0e8'][i % 3]; x.fillRect(0, 0, w, h); Pt.circ(x, w * 0.8, h * 0.2, w * 0.12, '#f0c030'); x.fillStyle = '#70b050'; x.fillRect(0, h * 0.8, w, h * 0.2); doodle(x, w * 0.4, h * 0.85, h * 0.6, SPRINKLES[i % 5]); if (i % 2) Pt.heart(x, w * 0.75, h * 0.55, w * 0.1, '#e04060'); };
const clock = (x, w, h) => { Pt.circ(x, w / 2, h / 2, w / 2, '#5a3420'); Pt.circ(x, w / 2, h / 2, w * 0.43, '#f8f0dc'); for (let i = 0; i < 12; i++) Pt.circ(x, w / 2 + Math.sin(i / 12 * 6.283) * w * 0.36, h / 2 - Math.cos(i / 12 * 6.283) * w * 0.36, w * 0.02, '#3a2414'); x.strokeStyle = '#3a2414'; x.lineWidth = w * 0.04; x.beginPath(); x.moveTo(w / 2, h / 2); x.lineTo(w / 2, h * 0.22); x.moveTo(w / 2, h / 2); x.lineTo(w * 0.7, h * 0.58); x.stroke(); };
// An old romance on the cinema screen: two silhouettes under a moon.
const film = (x, w, h, r) => {
  Pt.grad(x, w, h, ['#3a3632', '#8a8278', '#4a443e']);
  const g = x.createRadialGradient(w * 0.5, h * 0.4, 10, w * 0.5, h * 0.4, w * 0.4); g.addColorStop(0, 'rgba(255,250,240,0.9)'); g.addColorStop(1, 'rgba(255,250,240,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  Pt.circ(x, w * 0.5, h * 0.36, h * 0.2, '#f4eee4');
  x.fillStyle = '#2a2622'; x.fillRect(0, h * 0.82, w, h * 0.2);
  const fig = (cx, d) => { Pt.ell(x, cx, h * 0.42, h * 0.07, h * 0.085, '#2a2622'); Pt.poly(x, [[cx - h * 0.1, h * 0.52], [cx + h * 0.1, h * 0.52], [cx + h * (d > 0 ? 0.2 : 0.1), h * 0.9], [cx - h * (d > 0 ? 0.2 : 0.1), h * 0.9]], '#2a2622'); if (d < 0) { x.fillRect(cx - h * 0.12, h * 0.35, h * 0.24, h * 0.02); x.fillRect(cx - h * 0.07, h * 0.28, h * 0.14, h * 0.08); } else Pt.circ(x, cx + h * 0.07, h * 0.4, h * 0.04, '#2a2622'); };
  fig(w * 0.44, -1); fig(w * 0.56, 1);
  Pt.heart(x, w * 0.5, h * 0.2, h * 0.05, '#5a544c');
  for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.15})`; x.fillRect(r() * w, 0, 1.5, h); }
  Pt.vignette(x, w, h, 0.8, '10,8,6');
};
const pulse = (x, w, h) => {
  Pt.grad(x, w, h, ['#2a1a14', '#4a2c1c', '#2a1a14']);
  const P = u => { const k = (u * 5) % 1; return k > 0.4 && k < 0.45 ? -0.1 : k > 0.45 && k < 0.5 ? 0.32 : k > 0.5 && k < 0.55 ? -0.18 : k > 0.65 && k < 0.8 ? 0.06 * Math.sin((k - 0.65) / 0.15 * PI) : Math.sin(u * 90) * 0.008; };
  for (const [lw, c] of [[h * 0.07, 'rgba(160,90,255,0.25)'], [h * 0.035, 'rgba(180,120,255,0.6)'], [h * 0.012, '#e8d0ff']]) { x.strokeStyle = c; x.lineWidth = lw; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i <= 400; i++) { const u = i / 400; x.lineTo(u * w, h * (0.55 - P(u))); } x.stroke(); }
};
const wheatDraw = (x, w, h, r) => {
  for (let i = 0; i < 130; i++) {
    const px = 20 + r() * (w - 40), L = h * r.range(0.6, 0.97), lean = r.range(-30, 30), k = 200 + r() * 55, c = `rgb(${k},${k * 0.86},${k * 0.55})`;
    x.strokeStyle = c; x.lineWidth = 4; x.beginPath(); x.moveTo(px, h); x.quadraticCurveTo(px, h - L * 0.5, px + lean, h - L); x.stroke();
    for (let j = 0; j < 7; j++) for (const s of [-1, 1]) Pt.ell(x, px + lean * (1 - j * 0.02) + s * 5, h - L + j * 9, 6, 10, c, s * 0.5);
  }
};

export const build = stage(async S => {
  const R = S.rand, main = S.G, groups = {};
  const scene = async (name, fn) => {
    const G = S.geo(), M = MEM[name]; S.G = G; G.push(M.x, 0, M.z);
    const L = (p, c, i, r, o) => S.light([M.x + p[0], p[1], M.z + p[2]], c, i, r, o);
    await fn(G, L, M);
    G.pop(); groups[name] = G.done(S.root); S.G = main;
  };
  const shell = (G, x0, z0, x1, z1, h, wall, floor, ceil = wall, y = 0) => { G.floor(floor, x0, z0, x1, z1, y); G.ceil(ceil, x0, z0, x1, z1, h); A.walls(G, x0, z0, x1, z1, (s, w) => A.wall(G, wall, w, h - y), y); };
  const icing = (G, a, b, amp = 0.12, r = 0.05) => { const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.3)); G.tube(ICE, Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + (i % 2 ? amp : -amp), a[2] + (b[2] - a[2]) * u]; }), r, { seg: 4, steps: n * 2 }); };

  // ------------------------------------------------------------ bakery: a counter top seen from cookie height
  await scene('bakery', async (G, L, M) => {
    shell(G, -16, -16, 16, 14, 14, 'plaster*#c8a878', 'flagstone*#7a6a5a', 'w#5a3a24', -3.2);
    for (let i = -3; i <= 3; i++) G.box('w#4a2e1c', i * 4.5, 13.2, -1, 0.6, 0.8, 30);
    G.span('w#7a5030', -11, -3.2, -5, 11, -0.4, 9, { b: 0.05 });
    G.span('wood_light*#b08a60', -11.3, -0.4, -5.3, 11.3, 0, 9.3, { b: 0.06 });
    // flour dusting
    const fl = S.painted(128, 128, (x, w, h, r) => { for (let i = 0; i < 40; i++) { const px = w / 2 + r.range(-30, 30), py = h / 2 + r.range(-30, 30), g = x.createRadialGradient(px, py, 0, px, py, 30); g.addColorStop(0, 'rgba(255,250,240,0.25)'); g.addColorStop(1, 'rgba(255,250,240,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } }, { alpha: true });
    for (let i = 0; i < 14; i++) G.at(R.range(-8, 8), 0.01, R.range(-3, 7), R() * 6, () => G.floor(fl, -1.6, -1.6, 1.6, 1.6, 0, [0, 0, 1, 1]));
    await S.glb('oven', -4.5, 0, -5.2, 0, 1);
    L([-4.5, 1.8, -6.5], '#ff7020', 40, 14, { flicker: 'fire' }); L([-4.5, 2.5, -3], '#ff9040', 25, 14, { flicker: 'fire' });
    S.glow([M.x - 4.5, 1.2, -7.5], 6, '#ff7020', 0.5);
    // golden glow behind the baker
    G.at(5, -3, -15.9, 0, () => { A.archCard(G, S.painted(256, 256, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 5, w / 2, h / 2, w / 2); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, '#f0b040'); g.addColorStop(1, '#8a5a20'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, { glow: 1.6 }), 0, 3, 0, 9, 11); A.frame(G, 'w#5a3a24', 0, 3, 9, 11, 0.6, 0.6); for (const d of [-1.5, 1.5]) G.box('w#5a3a24', d, 3, 0.1, 0.25, 10.5, 0.2); G.box('w#5a3a24', 0, 8, 0.1, 9, 0.25, 0.2); });
    L([5, 6, -11], '#ffc060', 120, 26); L([3, 6, 6], '#ffe0b0', 50, 22);
    S.shaft([M.x + 5, 7, -15], [M.x + 3, 0, 2], 5, 8, '#ffc870', 0.18);
    // shelves of loaves and jars on the walls
    G.at(-15.9, 0, 2, PI / 2, () => { for (const y of [2, 5.5, 9]) { G.box('w#6a4428', 0, y, 1, 18, 0.3, 2); for (let i = 0; i < 9; i++) { const x = -8 + i * 2; if ((i + y) % 3 < 1) G.lathe('g' + R.pick(['#c86a40', '#e8dcc0', '#6a8a9a']), x, y + 0.3, 1, [[0.5, 0], [0.8, 0.8], [0.5, 1.6], [0.6, 1.9], [0, 1.9]], { seg: 10 }); else G.ball('k#c88840', x, y + 0.75, 1, 0.9, 0.5, 0.55, { seg: 10 }); } } });
    G.at(15.9, 0, 0, -PI / 2, () => { for (let i = 0; i < 6; i++) { G.rod('w#8a6038', [-7 + i * 2.6, 1, 0.4], [-7 + i * 2.6, 7, 0.4], 0.12); G.ball(i % 2 ? 'm#c87a40' : 'w#b08858', -7 + i * 2.6, 7.8, 0.5, 0.9, 1.2, 0.25, { seg: 10 }); } });
    G.at(0, 0, 13.9, PI, () => { for (let i = 0; i < 5; i++) G.ball('c#d8c8a8', -10 + i * 2.4, -1.6, 1.5, 1.3, 1.7, 1.1, { lump: 0.1, seed: i }); A.door(G, -6, 5, 10); });
    // giant kitchen things around the edges of the counter
    G.rod('w#c89a68', [-10, 0.55, 3], [-7, 0.55, 7.5], 0.55, { seg: 14 }); G.rod('w#a87a48', [-10.7, 0.55, 1.95], [-6.3, 0.55, 8.55], 0.2);
    G.lathe('g#e8e0d0', 8.5, 0, 5.5, [[0, 0], [1.2, 0], [2.2, 1.2], [2.4, 2.2], [2.2, 2.2], [2, 1.2], [0, 0.3]], { seg: 20 }); G.disc('k#d8b080', 8.5, 1.7, 5.5, 2.1);
    for (let i = 0; i < 3; i++) G.ball('k#f4e8d8', 9.5 - i * 1.1, 0.7, 1.5 + (i % 2) * 1.2, 0.6, 0.75, 0.6, { seg: 12 });
    G.lathe('t#d8ecff', -9.5, 0, -1.5, [[1.2, 0], [1.3, 0.3], [1.3, 2.8], [1, 3.2]], { seg: 16 }); G.cyl('m#c8a040', -9.5, 3.2, -1.5, 1.05, 0.4);
    for (let i = 0; i < 14; i++) gum(G, -9.5 + Math.sin(i * 2.4) * 0.7, (i % 4) * 0.55, -1.5 + Math.cos(i * 2.4) * 0.7, 0.35, SPRINKLES[i % 5]);
    G.ball('c#e0d4b8', 9, 1.6, -3, 1.5, 1.8, 1.3, { lump: 0.08 }); G.cone('c#e0d4b8', 9, 3.1, -3, 0.6, 0.9);
    // piping bag
    G.rot(-2, 0.5, 7.8, 0, 0.3, PI / 2 - 0.15, () => { G.cone('c#f0ece4', 0, 0, 0, 0.6, 3, { seg: 12 }); G.cone('m#c0c4cc', 0, 2.6, 0, 0.14, 0.7, { seg: 8 }); });
  });

  // ------------------------------------------------------------ gingerbread classroom
  await scene('school', async (G, L) => {
    shell(G, -8, -8, 8, 8, 7, GB, 'planks*#7a4a28', GB2);
    for (let i = -2; i <= 2; i++) G.box(GB2, i * 3.2, 6.6, 0, 0.4, 0.4, 16);
    A.walls(G, -8, -8, 8, 8, (s, w) => {
      icing(G, [-w / 2, 6.4, 0.08], [w / 2, 6.4, 0.08], 0.15, 0.08); icing(G, [-w / 2, 0.3, 0.08], [w / 2, 0.3, 0.08], 0.1, 0.07);
      for (let i = 0; i < 16; i++) G.rot(-7.5 + i, 6.0, 0.05, PI / 2, 0, 0, () => gum(G, 0, 0, 0, 0.16, SPRINKLES[i % 5]));
      if (s === 'n') {
        G.box(GB2, 0, 1.2, 0.1, 7.4, 3.8, 0.2); S.pic(0, 1.4, 0.21, 7, 3.4, board, { px: 512 });
        G.box(GB2, 0, 1.1, 0.3, 7.4, 0.12, 0.5);
        A.archCard(G, S.atlasMat, 5.6, 3.6, 0.1, 1.8, 1.8, { kind: 'circle', uv: S.tile(192, 192, clock) });
        for (let i = 0; i < 3; i++) S.pic(-6.6 + (i % 2) * 1.5, 1.6 + i * 1.1, 0.05, 1.2, 1.0, drawing(i), { px: 128, seed: i });
        S.pic(5.6, 1.5, 0.05, 1.4, 1.2, drawing(4), { px: 128, seed: 4 });
      }
      if (s === 'w') for (const x of [-4, 0, 4]) { A.archCard(G, 'e#ffe8b8', x, 1.8, 0.05, 2.2, 3.2, { kind: 'circle' }); G.rot(x, 3.4, 0.1, PI / 2, 0, 0, () => G.ring(ICE, 0, 0, 0, 1.2, 0.14, { sz: 1.4, seg: 20 })); G.box(ICE, x, 1.8, 0.1, 0.12, 3.2, 0.1); G.box(ICE, x, 3.35, 0.1, 2.2, 0.12, 0.1); }
      if (s === 'e') { A.door(G, -4, 2.4, 4.2, { wood: 'w#4a2a18', trim: ICE }); for (let i = 0; i < 5; i++) S.pic(-0.5 + i * 1.6, 2 + (i % 2) * 0.6, 0.05, 1.3, 1.1, drawing(i + 5), { px: 128, seed: i + 5 }); }
      if (s === 's') { G.at(0, 0, 0.4, 0, () => A.shelf(G, 6, 2.4, 0.7, 'w#6a3a1c', 'books', 4)); S.pic(0, 3.4, 0.06, 6, 1.2, Pt.sign('Sweet Valley School', { bg: '#f4e4f0', fg: '#8a3a6a', wood: false }), { px: 384 }); }
    });
    for (const x of [-7.4, 7.4]) for (const z of [-7.4, 0, 7.4]) cane(G, [[x, 0, z], [x, 3.5, z], [x, 7, z]], 0.22, 'g#8060c0');
    // biscuit desks
    for (const x of [-3.6, -1.2, 1.2, 3.6]) for (const z of [-2.5, 0.5, 3.5]) G.at(x, 0, z, 0, () => {
      G.box('k#d8a050', 0, 0.55, 0, 1.5, 0.1, 0.9, { b: 0.03 });
      for (let i = 0; i < 6; i++) G.cyl('k#d8a050', -0.62 + i * 0.25, 0.55, 0.45, 0.12, 0.1, { seg: 8 });
      for (const i of [-1, 1]) for (const j of [-1, 1]) { G.cyl(ICE, i * 0.62, 0, j * 0.35, 0.05, 0.55, { seg: 6 }); for (let k = 0; k < 4; k++) G.cyl('g#d82838', i * 0.62, 0.05 + k * 0.13, j * 0.35, 0.055, 0.05, { seg: 6, open: true }); }
      G.box('f' + R.pick(['#7a2020', '#2a4a6a', '#3a5a2a']), 0.4, 0.65, 0, 0.4, 0.08, 0.5, { ry: R() }); G.box('f#f8f4e8', -0.3, 0.65, 0.05, 0.45, 0.01, 0.35, { ry: 0.2, b: 0 });
      G.box(GB2, 0, 0.28, 0.85, 0.6, 0.06, 0.5); for (const i of [-1, 1]) G.box(GB2, i * 0.26, 0, 0.85, 0.06, 0.3, 0.4, { b: 0 });
    });
    G.at(-3.5, 0, -5.6, 0, () => { G.box(GB2, 0, 0, 0, 2.6, 0.9, 1.2, { b: 0.05 }); icing(G, [-1.3, 0.8, 0.62], [1.3, 0.8, 0.62]); G.ball('g#d02020', 0.8, 1.1, 0, 0.2); });
    A.bunting(G, [-7.5, 5.8, -3], [7.5, 5.8, -3], 0.8, SPRINKLES.slice(0, 5)); A.bunting(G, [-7.5, 5.8, 3], [7.5, 5.8, 3], 0.8, SPRINKLES.slice(0, 5));
    L([-5, 4, 0], '#ffe0a8', 50, 20); L([3, 5, 3], '#ffd8b0', 35, 18); L([0, 4, -5], '#ffe8c8', 25, 14);
    S.shaft([MEM.school.x - 8, 4, 0], [MEM.school.x - 1, 0, 2], 2.5, 4, '#ffe0a0', 0.2);
  });

  // ------------------------------------------------------------ cinema
  await scene('cinema', async (G, L, M) => {
    shell(G, -8, -10, 8, 8, 9, 'velvet*#4a1a24', 'carpet_royal*#3a1820', 'f#1a1014');
    const scr = S.painted(768, 432, film, { glow: 1.4 });
    G.box('f#0a0a0a', 0, 1.2, -9.9, 12.6, 7.4, 0.1, { b: 0 }); G.card(scr, 0, 1.5, -9.8, 12, 6.75);
    for (const s of [-1, 1]) { G.drape('c#8a1424', s * 6.9, 0, -9.4, 2.2, 9, { depth: 0.2, gather: 0.4, side: s }); for (let i = 0; i < 4; i++) { G.box('m#a88030', s * 7.9, 0, -6 + i * 4, 0.2, 9, 0.5); G.ball('e#ffb060', s * 7.7, 4, -4 + i * 4, 0.15, 0.3, 0.3, { seg: 8 }); } }
    G.drape('c#8a1424', 0, 8.2, -9.3, 16, 0.8, { depth: 0.15 });
    for (const z of [-5, -2.5, 2, 4.5]) for (let i = -4; i <= 4; i++) { const x = (i + 0.5) * 1.2; if (i === 4) continue; G.at(x, 0, z, PI, () => { G.box('c#7a1a28', 0, 0.2, 0, 0.95, 0.14, 0.7, { b: 0.05 }); G.box('c#7a1a28', 0, 0.2, -0.38, 0.95, 0.75, 0.14, { b: 0.05 }); G.box('w#3a2018', 0.55, 0, 0, 0.1, 0.55, 0.7, { b: 0.02 }); }); if (z !== 2 && R() < 0.45) G.at(x, 0.15, z, PI, () => cookie(G, (i + 20 + z * 2) | 0)); }
    L([0, 4.5, -7], '#c8d0f0', 60, 24, { flicker: 0.15 }); L([0, 3, 6], '#ffb080', 14, 12); L([1.5, 2.8, -0.5], '#e0e4ff', 22, 10);
    S.shaft([M.x, 7.5, 8], [M.x, 4.8, -9.5], 0.4, 5, '#c8d0ff', 0.12);
    S.tick((dt, t) => { scr.mat.emissiveIntensity = 1.3 + Math.sin(t * 23) * 0.08 + Math.sin(t * 7.1) * 0.06; });
  });

  // ------------------------------------------------------------ chapel with broad wooden steps
  await scene('chapel', async (G, L, M) => {
    shell(G, -8, -12, 8, 14, 11, 'plaster*#8a6a58', 'planks*#5a3420', 'w#3a2418');
    G.stairs('w#6a3e24', 0, 0, 0, 16, CHAPEL_Y, 6, 9);
    G.span('w#6a3e24', -8, 0, -12, 8, CHAPEL_Y, -6, { b: 0 });
    for (let i = 0; i < 9; i++) G.box('c#f0e0e8', 0, (i + 1) * 0.2, -(i + 0.5) * 6 / 9, 3.4, 0.02, 6 / 9, { b: 0 });
    G.box('c#f0e0e8', 0, 0, 7, 3.4, 0.02, 14, { b: 0 }); G.box('c#f0e0e8', 0, CHAPEL_Y, -8, 3.4, 0.02, 4, { b: 0 });
    const glass = S.painted(256, 512, Pt.stained({ pal: ['#e86a9a', '#f0c060', '#8a6ad0', '#f8e0a0', '#e89ac0', '#70b090'] }), { glow: 1.2 });
    A.walls(G, -8, -12, 8, 14, (s, w) => {
      if (s === 'n') { A.archCard(G, glass, 0, 6.5, 0.05, 3.4, 3.4, { kind: 'circle' }); G.rot(0, 8.2, 0.1, PI / 2, 0, 0, () => G.ring('w#4a2a18', 0, 0, 0, 1.75, 0.15, { seg: 24 })); }
      if (s === 'w' || s === 'e') for (let i = -2; i <= 2; i++) { A.archCard(G, glass, i * 5, 3.5, 0.05, 1.8, 4.5, { kind: 'point' }); A.frame(G, 'w#4a2a18', i * 5, 3.5, 1.8, 4.5, 0.2, 0.3, { kind: 'point' }); G.box('w#4a2a18', i * 5 + 2.5, 0, 0.25, 0.5, 11, 0.5); }
      if (s === 's') A.door(G, 0, 4, 6, { wood: 'w#5a3420', trim: ICE });
    });
    for (let i = -2; i <= 2; i++) { const z = 1 + i * 5; G.beam('w#3a2418', [-8, 9, z], [0, 10.8, z], 0.4); G.beam('w#3a2418', [8, 9, z], [0, 10.8, z], 0.4); }
    // candy arch over the altar
    const arc = []; for (let i = 0; i <= 12; i++) { const a = 0.05 + i / 12 * (PI - 0.1); arc.push([Math.cos(a) * 2.6, CHAPEL_Y + 2 + Math.sin(a) * 2.2, -10]); }
    cane(G, [[2.6, CHAPEL_Y, -10], ...arc, [-2.6, CHAPEL_Y, -10]], 0.16, 'g#e86a9a');
    for (let i = 0; i < 14; i++) { const a = i / 13 * PI; G.ball(i % 2 ? 'k#f8e8f0' : 'k#e88aa8', Math.cos(a) * 2.6, CHAPEL_Y + 2 + Math.sin(a) * 2.2, -9.8, 0.25, 0.25, 0.2, { seg: 7 }); }
    G.box('c#f8f4f0', 0, CHAPEL_Y, -11, 3, 1, 1); A.cake(G, 0, CHAPEL_Y + 1, -11, 1.6);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) { const z = 2 + i * 2.4; G.box('w#5a3420', s * 4.8, 0.3, z, 5, 0.1, 0.6); G.box('w#5a3420', s * 4.8, 0.3, z + 0.3, 5, 0.6, 0.1); for (const d of [-2.4, 2.4]) G.box('w#4a2a18', s * 4.8 + d, 0, z, 0.12, 0.9, 0.7); G.ball('k#f0a0c0', s * 2.35, 1.0, z, 0.2, 0.2, 0.2, { seg: 7 }); }
      lolly(G, s * 5, CHAPEL_Y, -10.5, 2.4, 0.8, '#e86a9a'); A.candelabra(G, S, s * 3.6, CHAPEL_Y, -10.8, 1.8);
    }
    for (let i = 0; i < 120; i++) { const x = R.range(-5, 5), z = R.range(-9, 12), y = z < -6 ? CHAPEL_Y : z < 0 ? (Math.floor(-z / 6 * 9) + 1) * 0.2 : 0; G.box('g' + SPRINKLES[i % 6], x, y + 0.02, z, 0.03, 0.03, 0.14, { ry: R() * 3, b: 0 }); }
    L([0, 6, -6], '#ffd0a0', 60, 22); L([0, 5, 5], '#ffc8a0', 45, 22); L([4, 4, 0], '#ffb0c0', 20, 14);
    S.shaft([M.x - 8, 7, 1], [M.x, 0.5, -1], 2, 4, '#ffc8d8', 0.2);
  });

  // ------------------------------------------------------------ Farquaad's dungeon
  await scene('jail', async (G, L, M) => {
    shell(G, -8, -8, 8, 8, 10, 'stone_rough|~big', 'flagstone|~big', 'stone_rough');
    // cell on the left
    G.span('stone_rough|~big', -1.2, 0, -8, -0.6, 10, -2, { b: 0 });
    G.span('stone_rough|~big', -8, 4.2, -2.4, -0.6, 10, -1.8, { b: 0 });
    G.box('m#3a3c44', -4.6, 0, -2, 6.8, 0.15, 0.2); G.box('m#3a3c44', -4.6, 4.0, -2, 6.8, 0.2, 0.2);
    for (const x of [-7.6, -7.0, -6.6, -2.6, -2.0, -1.5]) G.cyl('m#4a4c54', x, 0, -2, 0.07, 4.1, { seg: 8 });
    G.box('c#a89050', -6.5, 0, -6.5, 2.4, 0.3, 1.6, { b: 0.1 });
    for (let i = 0; i < 8; i++) G.rot(-3, 3.5 - i * 0.3, -7.8, PI / 2, i % 2 ? 0 : 1.57, 0, () => G.ring('m#4a4c54', 0, 0, 0, 0.16, 0.04, { seg: 8 }));
    // barred window high up
    G.at(-4.6, 0, -7.95, 0, () => { G.box('e#8098d8', 0, 5, 0.02, 2.4, 2, 0.05, { b: 0 }); for (let i = -1; i <= 1; i++) G.box('m#2a2c34', i * 0.6, 5, 0.1, 0.12, 2, 0.12); });
    S.shaft([M.x - 4.6, 6, -7.8], [M.x - 4.4, 0, -3], 2, 3.5, '#90a8ff', 0.3);
    // interrogation slab on the right
    G.span('stone_rough*#8a8a90', 1.5, 0, -2.5, 6.5, SLAB_Y, 2.5, { b: 0.05 }); G.span('m#5a5c64', 2.3, SLAB_Y, -1.6, 5.7, SLAB_Y + 0.04, 1.6);
    G.at(4, 0, -7.95, 0, () => { A.hangBanner(S, G, 0, 3.5, 2.6, 5, Pt.banner({ bg: '#8a1420', text: 'D' })); A.sconce(G, S, -3, 3.5); A.sconce(G, S, 3, 3.5); });
    G.at(7.95, 0, 0, -PI / 2, () => { A.door(G, 0, 4, 7, { wood: 'w#3a2a20', trim: 's#6a6a70' }); });
    for (let i = 0; i < 16; i++) G.ball('f#c8d0e0', R.range(-7.8, -1.4), 0.0, R.range(-7.8, -6.5), R.range(0.2, 0.6), 0.08, R.range(0.2, 0.5), { seg: 6 });
    L([-4.5, 4, -4], '#90a8ff', 40, 14); L([-4.5, 2.5, 0.5], '#a0b8ff', 18, 10); L([4, 5, 1], '#ffe8c0', 70, 14, { type: 'spot', target: [M.x + 4, 0, 0], angle: 0.6, beam: 0.5 }); L([4, 3.5, -6.5], '#ff9040', 25, 14, { flicker: 'fire' });
  });

  // ------------------------------------------------------------ rehab gym
  await scene('gym', async (G, L, M) => {
    shell(G, -8, -6, 8, 8, 8, 'plaster*#5a3a28', 'parquet*#6a4428', 'w#2a1a12');
    G.card(S.painted(1024, 384, pulse, { glow: 1.3 }), 0, 0.6, -5.9, 15, 5.6);
    await S.glb('treadmill', 0, 0, 0, PI / 2, 1);
    // dumbbell rack of gumdrops and a poster
    G.at(7.95, 0, 0, -PI / 2, () => { S.pic(0, 2.5, 0.05, 3, 3.6, Pt.parchment('No Crumb\nLeft Behind', 'Rehab Week 6\n\nRun. Stretch.\nBelieve.', { bg: '#f0d8a0', ts: 0.13, ty: 0.22 }), { px: 256 }); });
    G.at(-7.95, 0, 0, PI / 2, () => { G.box('w#4a2a18', 0, 1, 0.5, 6, 0.1, 1); for (let i = 0; i < 5; i++) { const x = -2.4 + i * 1.2; G.rod(ICE, [x, 1.35, 0.1], [x, 1.35, 0.9], 0.05); for (const z of [0.2, 0.8]) G.ball('g' + SPRINKLES[i], x, 1.35, z, 0.25, 0.25, 0.12, { seg: 10 }); } });
    G.box('c#4a6aa0', -4, 0, 2, 1.6, 0.04, 3.4); G.ball('g#e85a8a', 4.5, 0.8, -2.5, 0.8);
    for (let i = 0; i < 3; i++) gum(G, 4 + i * 0.9, 0, 3, 0.35, SPRINKLES[i]);
    L([2, 5, 3], '#ffc890', 60, 18); L([-3, 3, 2], '#a070ff', 25, 14); L([0, 3, -4], '#9060ff', 20, 12);
  });

  // ------------------------------------------------------------ candy road
  await scene('road', async (G, L, M) => {
    const g1 = Nt.rgb('#5a9a3a'), g2 = Nt.rgb('#7ab048');
    Nt.ground(S, [-110, -280, 110, 80], roadH, (x, z) => Nt.mixc(g1, g2, 0.5 + Nt.noise2(x * 0.08, z * 0.08)), { res: 90 });
    G.surf('k#e88aa0', 4, 160, (u, v) => { const z = 70 - v * 340; return [roadX(z) + (u - 0.5) * 10, roadY(z) + 0.06, z]; }, { su: 10, sv: 340 });
    for (let z = 60; z > -260; z -= 6) { const a = Math.atan2(roadX(z - 1) - roadX(z), -1); G.box('k#fff4f4', roadX(z), roadY(z) + 0.06, z, 0.3, 0.03, 2.5, { ry: a, b: 0 }); }
    for (const s of [-1, 1]) G.surf(ICE, 1, 120, (u, v) => { const z = 70 - v * 340; return [roadX(z) + s * 5 + (u - 0.5) * 0.5, roadY(z) + 0.1, z]; });
    const n = S.lo ? 90 : 260;
    for (let i = 0; i < n; i++) {
      const z = R.range(-250, 50), s = i % 2 ? 1 : -1, x = roadX(z) + s * R.range(6.5, 30), y = roadH(x, z), k = i % 9;
      if (k === 0 && Math.abs(x - roadX(z)) > 9) lolly(G, x, y - 0.3, z, R.range(3, 6), R.range(1.2, 2), R.pick(SPRINKLES.slice(0, 5)), R() * 3);
      else if (k === 1) gum(G, x, y - 0.2, z, R.range(1, 2.2), R.pick(SPRINKLES.slice(0, 5)));
      else if (k === 2) cane(G, [[x, y - 0.3, z], [x, y + 3, z], [x, y + 4.5, z], [x - s * 0.8, y + 5.2, z], [x - s * 1.6, y + 4.4, z]], 0.25);
      else daisy(G, x, y, z, R.range(0.5, 1.1), R.range(0.35, 0.6), '#fff8f0', R() * 6);
    }
    // gingerbread cottages and the schoolhouse at the start
    const house = (x, z, ry, s = 1, sign) => G.at(x, roadH(x, z) - 0.5, z, ry, () => {
      G.box(GB, 0, 0, 0, 8, 6, 6, { b: 0.1 }); G.gable('k#f4eef4', 0, 6, 0, 8.4, 4, 6.4, { wall: GB, t: 0.4, over: 0.6 });
      for (let i = 0; i < 9; i++) gum(G, -4 + i, 10.2, 0, 0.3, SPRINKLES[i % 5]);
      icing(G, [-4, 5.8, 3.1], [4, 5.8, 3.1], 0.2, 0.12);
      G.at(0, 0.4, 3.1, 0, () => A.door(G, 0, 1.8, 3, { wood: 'w#5a2a18', trim: ICE }));
      for (const d of [-2.6, 2.6]) { G.box('e#ffd890', d, 2.2, 3.02, 1.4, 1.4, 0.05, { b: 0 }); G.box(ICE, d, 2.2, 3.06, 0.12, 1.4, 0.08); G.box(ICE, d, 2.85, 3.06, 1.4, 0.12, 0.08); cane(G, [[d * 1.55, 0, 3.1], [d * 1.55, 3, 3.1], [d * 1.55, 6, 3.1]], 0.2); }
      // windows and icing on the other three sides too
      for (const [ry2, hw, hd] of [[PI, 4, 3], [PI / 2, 3, 4], [-PI / 2, 3, 4]]) G.at(0, 0, 0, ry2, () => {
        icing(G, [-hw, 5.8, hd + 0.1], [hw, 5.8, hd + 0.1], 0.2, 0.12);
        for (const d of [-hw * 0.5, hw * 0.5]) { G.box(ICE, d, 2.05, hd, 1.7, 1.7, 0.08, { b: 0 }); G.box('e#ffd890', d, 2.2, hd + 0.03, 1.4, 1.4, 0.05, { b: 0 }); G.box(ICE, d, 2.2, hd + 0.07, 0.12, 1.4, 0.08, { b: 0 }); G.box(ICE, d, 2.85, hd + 0.07, 1.4, 0.12, 0.08, { b: 0 }); }
        for (let i = 0; i < 6; i++) G.ball('g' + SPRINKLES[i % 5], -hw + 0.7 + i * (hw * 2 - 1.4) / 5, 1.3, hd, 0.25, 0.25, 0.15, { seg: 8 });
      });
      if (sign) { S.pic(0, 3.8, 3.08, 5, 1.2, Pt.sign(sign, { bg: '#f4e4f0', fg: '#8a3a6a', wood: false }), { px: 384 }); G.box(GB, 0, 9, 0, 2, 3.5, 2); G.cone('k#e86a9a', 0, 12.5, 0, 1.6, 3, { seg: 8 }); }
    }, s);
    house(roadX(40) - 16, 44, 2.4, 1.2, 'Class of Crumbs');
    // candy-cane arches over the road and a kerb of gumdrops
    for (const z of [-20, -75, -125, -175]) { const x = roadX(z), y = roadY(z); G.at(x, y, z, Math.atan2(roadX(z - 1) - roadX(z), -1), () => cane(G, [[-6.5, -1, 0], [-6.5, 4, 0], [-4.5, 7.5, 0], [0, 8.8, 0], [4.5, 7.5, 0], [6.5, 4, 0], [6.5, -1, 0]], 0.4)); }
    for (let z = 40, i = 0; z > -230; z -= S.lo ? 8 : 4, i++) for (const s of [-1, 1]) gum(G, roadX(z) + s * 5.8, roadY(z) - 0.1, z, 0.4, SPRINKLES[(i + (s > 0 ? 2 : 0)) % 5]);
    for (const [z, s] of [[-40, 1], [-90, -1], [-150, 1], [-200, -1]]) house(roadX(z) + s * 24, z, -s * 1.2, 1);
    Nt.hills(S, { z: -100, r: 260, h: 70, y: -10, color: '#6a9a50' });
  });

  // ------------------------------------------------------------ flower meadow and wheat hill
  await scene('field', async (G, L, M) => {
    const g1 = Nt.rgb('#4a9a2a'), g2 = Nt.rgb('#7ab83a'), wh = Nt.rgb('#e0b048'), wh2 = Nt.rgb('#c89838');
    const isW = (x, z) => clamp((-z - 24 + Nt.noise2(x * 0.1, 3) * 4) / 6);
    Nt.ground(S, [-120, -160, 120, 100], fieldH, (x, z) => { const n = 0.5 + Nt.noise2(x * 0.1, z * 0.1); return Nt.mixc(Nt.mixc(g1, g2, n), Nt.mixc(wh, wh2, n), isW(x, z)); }, { res: 100 });
    const n = S.lo ? 120 : 420;
    for (let i = 0; i < n; i++) { const x = R.range(-32, 32), z = R.range(-26, 30); if (Math.abs(x - Math.sin(z * 0.2) * 1.5) < 2.2 && z > -22) continue; const out = Math.abs(x) > 15 || z > 17; daisy(G, x, fieldH(x, z), z, out ? R.range(1.6, 3) : R.range(0.5, 1.1), out ? R.range(0.45, 0.7) : R.range(0.25, 0.4), R.pick(['#d81828', '#e02a30', '#c81030', '#e8402a']), R() * 6); }
    for (let i = 0; i < (S.lo ? 150 : 900); i++) { const x = R.range(-30, 30), z = R.range(-26, 28); Nt.tuft(S, G, x, fieldH(x, z), z, R.range(0.4, 0.9), R.pick(['#5aa030', '#6ab03a', '#4a9028'])); }
    // wheat
    const tex = S.tex(512, 512, wheatDraw), mat = S.own(S.mats.custom({ map: tex, alphaTest: 0.4, side: S.THREE.DoubleSide, roughness: 0.8, color: '#ffd070', emissive: '#6a4a10', emissiveMap: tex }, { kind: 'foliage', wind: 0.6, softNormals: true, sss: 0.6 }));
    const spec = { mat, shadow: false };
    for (let i = 0; i < (S.lo ? 400 : 1800); i++) { const x = R.range(-60, 60), z = -26 - (R() ** 1.5) * 80, y = fieldH(x, z); if (isW(x, z) < 0.4) continue; G.at(x, y - 0.3, z, R() * 3, () => G.card(spec, 0, 0, 0, 4, R.range(2, 3))); }
    // a lone tree hiding the secret, and a few far ones
    Nt.tree(S, G, -14, fieldH(-14, -14), -14, 11, { color: '#4a8a30' });
    for (let i = 0; i < 6; i++) Nt.bush(S, G, -14 + Math.sin(i) * 2.5, 0, -14 + Math.cos(i) * 2.5, 1.1, '#4a8a30');
    Nt.farForest(S, G, 80, r => { const a = r.range(-2.2, 2.2), d = r.range(70, 110), x = Math.sin(a) * d, z = Math.cos(a) * d; return [x, fieldH(x, z), z]; }, { h: 14, pine: 0.2, cols: ['#4a7a34', '#5a8a3a'] });
    Nt.hills(S, { z: -20, r: 200, h: 45, y: -8, color: '#7a9a50' });
  });

  // Only the memory around the camera is drawn.
  const names = Object.keys(groups);
  S.tick((dt, t, g) => {
    const x = g.cam.pos[0]; let best = names[0];
    for (const n of names) if (Math.abs(MEM[n].x - x) < Math.abs(MEM[best].x - x)) best = n;
    for (const n of names) groups[n].visible = n === best;
  });
});
