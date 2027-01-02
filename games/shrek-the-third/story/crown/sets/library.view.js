import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { doubleDoor, royal } from '../view/common.js';
import { farTown } from '../view/town.js';
import { TEA } from './library.js';
const PI = Math.PI;

// Pale leaded window with two red tulips.
const tulips = (x, w, h, r) => {
  Pt.grad(x, w, h, ['#e8eef4', '#f4ecd8']);
  x.strokeStyle = '#5a5048'; x.lineWidth = 3;
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(w * i / 4, 0); x.lineTo(w * i / 4, h); x.stroke(); }
  for (let j = 1; j < 8; j++) { x.beginPath(); x.moveTo(0, h * j / 8); x.lineTo(w, h * j / 8); x.stroke(); }
  for (const d of [-1, 1]) { const cx = w / 2 + d * w * 0.18; x.fillStyle = '#4a8a4a'; x.fillRect(cx - 5, h * 0.4, 10, h * 0.5); Pt.ell(x, cx + d * 22, h * 0.7, 26, 10, '#5a9a50', -d * 0.6); Pt.poly(x, [[cx - 30, h * 0.3], [cx - 12, h * 0.34], [cx, h * 0.28], [cx + 12, h * 0.34], [cx + 30, h * 0.3], [cx + 24, h * 0.4], [cx, h * 0.44], [cx - 24, h * 0.4]], '#d03a3a'); }
  Pt.circ(x, w / 2, h * 0.14, w * 0.16, '#e8b040');
  x.strokeStyle = '#6a8ac8'; x.lineWidth = 14; x.strokeRect(7, 7, w - 14, h - 14);
};
const vault = (x, w, h, r) => { Pt.grad(x, w, h, ['#3a4a8a', '#5a6aa8']); for (let i = 0; i < 80; i++) Pt.star(x, r() * w, r() * h, 4 + r() * 6, '#e8c870', 4); };

export const build = stage(async S => {
  const G = S.G, R = S.rand, tea = S.is('tea'), siege = S.is('siege') || tea;
  const stone = 'castle_stone*#c8bcae', trim = 'p#d4c8b8', wood = 'w#6a4630', dark = 'w#4a3020', gold = 'm#c89838';
  const X0 = -11, X1 = 11, Z0 = -9, Z1 = 9, H = 8;
  G.floor('flagstone*#c8b8a4', X0, Z0, X1, Z1);
  const glass = S.painted(256, 512, tulips, { glow: siege ? 0.6 : 1.1 });
  const win = (x, y = 2, w = 2, h = 4.6) => { A.archCard(G, glass, x, y, 0.05, w, h, { kind: 'point' }); A.frame(G, trim, x, y, w, h, 0.25, 0.35, { kind: 'point' }); G.box(trim, x, y - 0.2, 0.15, w + 0.8, 0.2, 0.5); G.box(trim, x, y, 0.1, 0.1, h - 0.3, 0.1, { b: 0 }); };
  const books = (x, w, h = 4.2, seed = 1) => G.at(x, 0, 0.35, 0, () => { A.shelf(G, w, h, 0.6, wood, 'books', seed); G.box(dark, 0, h + 0.08, 0, w + 0.3, 0.2, 0.75); for (let i = 0; i <= Math.round(w / 1.5); i++) G.box(dark, -w / 2 + i * w / Math.round(w / 1.5), 0, 0.3, 0.1, h, 0.1); });
  const vine = (x, top = 7.5) => { G.tube('w#5a4a3a', [[x, 0, 0.3], [x + 0.3, 2, 0.4], [x - 0.3, 4, 0.4], [x + 0.2, top, 0.4]], 0.06, { seg: 5 }); for (let i = 0; i < 12; i++) { const y = 1 + i * (top - 1) / 12; G.ball(i % 3 ? 'l#4a7a3a' : 'k#e88aa8', x + Math.sin(i * 1.7) * 0.35, y, 0.45, 0.22, 0.18, 0.16, { seg: 6 }); } };

  A.walls(G, X0, Z0, X1, Z1, (s, w) => {
    const L = v => A.wallX(s, v, X0, Z0, X1, Z1);
    A.moulding(G, trim, w, H - 0.3, 0.5, 0.35);
    if (s === 'n') {
      A.wall(G, stone, w, H, [{ x: 3, w: 2.6, h: 2.8 }], 0.5);
      books(-7, 6, 4.4, 2); books(8.6, 3.6, 4.4, 3); win(-7, 5, 1.6, 2.6); win(8.6, 5, 1.6, 2.6);
      G.at(-1.8, 0, 0, 0, () => { A.picture(S, G, 0, 2.2, 1.8, 2.2, royal(4), { px: 256 }); });
      // ladder
      for (const d of [-0.3, 0.3]) G.beam(dark, [-8 + d, 0, 1.6], [-8 + d, 4.4, 0.7], 0.07); for (let i = 1; i < 11; i++) G.box(dark, -8, i * 0.4, 1.6 - i * 0.082, 0.6, 0.05, 0.05, { b: 0 });
    }
    if (s === 's') {
      A.wall(G, stone, w, H, [], 0.5); A.wainscot(G, wood, dark, w, 1.4);
      for (const x of [-6.5, -2, 2.5, 7]) win(L(x));
      for (const x of [-4.2, 0.2, 4.8]) vine(L(x));
      G.at(L(-8.8), 0, 0, 0, () => A.picture(S, G, 0, 2, 1.6, 2, royal(0)));
    }
    if (s === 'e') {
      A.wall(G, stone, w, H, [{ x: 0, w: 3.6, h: 5 }], 0.5);
      A.frame(G, trim, 0, 0, 3.6, 5, 0.4, 0.5); A.frame(G, wood, 0, 0, 4.4, 5.4, 0.2, 0.3);
      books(L(-5.5), 4, 4.4, 5); books(L(5.8), 4.4, 4.4, 6);
      A.archCard(G, glass, 0, 5.8, 0.05, 1.8, 1.8, { kind: 'circle' });
      for (const d of [-1, 1]) A.sconce(G, S, d * 2.9, 2.8);
    }
    if (s === 'w') {
      A.wall(G, stone, w, H, [{ x: 0, w: 7, h: 7.4, kind: 'round', rise: 3 }], 1.0);
      A.frame(G, trim, 0, 0, 7, 7.4, 0.45, 0.6, { rise: 3 });
      // tracery cusps
      for (let i = 1; i < 12; i++) { const a = i / 12 * PI, cx = Math.cos(a) * 3.3, cy = 4.4 + Math.sin(a) * 2.8; G.rot(cx, cy, -0.4, PI / 2, 0, 0, () => G.ring(trim, 0, 0, 0, 0.28, 0.07, { seg: 10 })); }
      for (const d of [-1, 1]) { A.column(G, trim, d * 3.9, 0.3, 0.3, 4.6); vine(d * 4.6); win(d * 6.6, 1.8, 2, 4.8); }
    }
  });
  // vaulted ceiling
  const vm = S.painted(512, 512, vault, { glow: 0.15 });
  G.surf(vm, 16, 8, (u, v) => { const a = u * PI; return [X0 + v * 22, H + Math.sin(a) * 3.5, Math.cos(a) * 9]; }, { su: 2, sv: 3 });
  for (const x of [X0, X1]) G.at(x, H, 0, x < 0 ? PI / 2 : -PI / 2, () => { const p = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * PI; p.push([Math.cos(a) * 9, Math.sin(a) * 3.5]); } G.extrude(stone, p, 0.3, 0, 0, -0.15); });
  for (let i = 0; i <= 4; i++) { const x = X0 + 0.2 + i * 5.4, p = []; for (let k = 0; k <= 10; k++) { const a = k / 10 * PI; p.push([x, H + Math.sin(a) * 3.4, Math.cos(a) * 8.9]); } G.tube(trim, p, 0.25, { seg: 6, steps: 16 }); if (i > 0 && i < 4) for (const z of [Z0 + 0.25, Z1 - 0.25]) { if (z < 0 && x > -4.5 && x < 6) continue; G.box(trim, x, 0, z, 0.7, H, 0.5); } }
  for (const x of [-5.5, 5.5]) A.chandelier(G, S, x, 6.2, 0, 1.2, 5);
  // garlands and bunting for the shower
  const pastels = ['#f0a0c0', '#a0c8f0', '#f8e0a0', '#c0a0e0'];
  for (const z of [-5, 5]) A.garland(G, [-10.5, 7.4, z], [10.5, 7.4, z + 1], 1.6, pastels);
  A.bunting(G, [-10.5, 6.5, -8], [10.5, 6.5, 8], 1.2, pastels); A.bunting(G, [-10.5, 6.5, 8], [10.5, 6.5, -8], 1.2, pastels);
  G.at(-1.5, 5.2, 8.4, PI, () => G.card(S.painted(768, 128, Pt.sign('Welcome, Little Ogre!', { bg: '#f4d0dc', fg: '#8a3a6a', wood: false, border: '#c87aa0' })), 0, 0, 0, 6, 1));

  // hearth and passage
  const hg = S.geo(); await S.glb('hearth', 0, 0, 0, 0, 1, { into: hg });
  const hearth = new S.THREE.Group(), hm = hg.done(); hearth.add(hm); hearth.userData.set = v => { hm.position.x = -v * 3.6; }; S.prop('hearth', hearth);
  G.floor('stone_rough*#5a5048', 1.5, -16, 4.5, -9, 0.005); G.ceil('stone_rough*#4a4038', 1.5, -16, 4.5, -9, 3.4);
  for (const [x, r] of [[1.5, PI / 2], [4.5, -PI / 2]]) G.at(x, 0, -12.7, r, () => { A.wall(G, 'stone_rough*#5a5048', 7, 3.4); A.sconce(G, S, 0, 2); });
  G.at(3, 0, -16, 0, () => A.wall(G, 'f#0a0808', 3, 3.4));
  S.light([3, 2.2, -12.5], '#ff9040', 10, 8, { flicker: 'fire' });
  doubleDoor(S, 'doors', 3.6, 5);
  // corridor
  G.floor('marble_check', 11, -3, 26, 3); G.ceil(stone, 11, -3, 26, 3, 6); G.box('c#8a1a24', 18.5, 0, 0, 15, 0.02, 2.4, { b: 0 });
  A.walls(G, 11.5, -3, 26, 3, (s, w) => { if (s === 'w') return; A.wall(G, stone, w, 6); if (s !== 'e') for (let i = -1; i <= 1; i++) { A.hangBanner(S, G, i * 4.5, 1.5, 1.3, 3.4, Pt.banner({ bg: '#7a1a2a' })); A.sconce(G, S, i * 4.5 + 2.2, 2.8); } else win(0, 1, 2.4, 4.4); });
  S.light([18, 4.5, 0], '#ffc080', 40, 16);

  // terrace and the view beyond
  G.span(stone, -26, -40, -14, -11.5, 0, 14, { b: 0 }); G.floor('flagstone*#b8ac9c', -26, -14, -11.5, 14, 0.005);
  for (const [a, b, c, d] of [[-25.6, -14, -25.6, 14], [-25.6, -13.7, -12, -13.7], [-25.6, 13.7, -12, 13.7]]) { G.span(trim, Math.min(a, c) - 0.25, 0, Math.min(b, d) - 0.25, Math.max(a, c) + 0.25, 1.0, Math.max(b, d) + 0.25); const n = Math.round(Math.hypot(c - a, d - b) / 1.6); for (let i = 0; i <= n; i++) G.box(trim, a + (c - a) * i / n, 1, b + (d - b) * i / n, 0.8, 0.5, 0.8); }
  G.at(-12, -40, 0, -PI / 2, () => { A.wall(G, stone, 60, 54, [{ x: 0, y: 40, w: 7, h: 7.4, rise: 3 }], 0.4); for (const d of [-14, -8, 8, 14]) { A.panel(G, 'f#3a3444', d, 42, 2.4, 5, 0.1, { kind: 'point', z: 0.05 }); A.frame(G, trim, d, 42, 2.4, 5, 0.3, 0.3, { kind: 'point' }); } A.crenels(G, stone, 60, 54, 0.8, -0.2); });
  for (const [x, z, r, h] of [[-14, -22, 5, 60], [-14, 22, 5, 64], [-40, -26, 4, 52], [-45, 28, 4.5, 56], [-80, -10, 3, 46], [-90, 14, 3.5, 48]]) A.tower(G, x, -40, z, r, h, { stone: 'p#cfc2b2', trim, roof: 'h#7a4a58', windows: 6 });
  G.noShadow(g => { g.floor('l#5a7a40', -500, -400, -20, 400, -40); farTown(g, 60, r => [r.range(-220, -100), -40, r.range(-150, 150)], 5); });
  Nt.hills(S, { r: 320, h: 90, y: -45, x: -20, a0: PI, a1: PI * 2, color: '#5a7a50' });

  // furnishings
  A.rugOn(S, G, -1.5, -1, 9, 6.5, Pt.rug({ pal: ['#7a5a7a', '#e0c8a0', '#4a5a7a'] }));
  if (!tea) {
  G.at(-3, 0, -3.2, 0, () => A.sofa(G, 3.4, 'c#c8a8b8', wood));
  await S.glb('tuftchair', 1.6, 0, -1.6, -0.9, 1.05);
  G.lathe('p#d8ccb8', -2.6, 0, -0.8, [[0.4, 0], [0.2, 0.15], [0.15, 0.4], [0.7, 0.55], [0.7, 0.62], [0, 0.62]], { seg: 18 });
  S.bake('c-teapot', -2.6, 0.62, -0.8, 0.5, 1.2); for (let i = 0; i < 3; i++) S.bake('c-teacup', -2.6 + Math.sin(i * 2.1) * 0.45, 0.62, -0.8 + Math.cos(i * 2.1) * 0.45, i, 1.2);
  S.blob(-3, -3.2, 2, 0.9); S.blob(1.6, -1.6, 1); S.blob(-2.6, -0.8, 0.9);
  }
  // buffet
  G.at(2, 0, 7.6, PI, () => { A.table(G, 5, 1.3, 0.9, wood, { cloth: 'c#f4e4ec', drop: 0.75 }); A.food(G, 0, 0.92, 0, 4.6, 1, 8); });
  A.cake(G, 2, 0.92, 7.7, 1.5); S.bake('c-ham', 0.3, 0.92, 7.5, 0.4, 1.3);
  for (let i = 0; i < 6; i++) S.bake('c-cupcake', 3.2 + (i % 3) * 0.35, 0.92, 7.3 + (i >> 1) % 2 * 0.4 + (i > 2 ? 0.2 : 0), i, 1.2, { color: pastels[i % 4] });
  // long table
  G.at(-7, 0, 6.5, 0, () => A.table(G, 3, 1.4, 0.85, wood, { cloth: 'c#8a9a6a', drop: 0.6 }));
  for (const d of [-1, 1]) for (const x of [-7.8, -6.2]) G.at(x, 0, 6.5 + d * 1.15, d > 0 ? PI : 0, () => A.chair(G, wood, 'c#a8b088'));
  if (tea) {
    const [tx, , tz] = TEA;
    G.at(tx, 0, tz, 0, () => A.table(G, 3.4, 1.3, 0.62, wood, { cloth: 'c#8a9a6a', drop: 0.45, turned: true }));
    for (const d of [-1.1, 0, 1.1]) { G.at(tx + d, 0, tz + 1.05, PI, () => A.chair(G, wood, 'c#a8b088', { h: 0.5 })); G.cyl('g#f4f4ff', tx + d, 0.64, tz + 0.35, 0.16, 0.015, { seg: 14 }); S.bake('c-teacup', tx + d + 0.3, 0.64, tz + 0.3, d, 1.3); }
    S.bake('c-teapot', tx - 0.55, 0.64, tz - 0.1, 0.4, 1.0); S.bake('c-cake', tx + 1.4, 0.64, tz - 0.35, 0, 0.4);
    for (let i = 0; i < 5; i++) G.ball('k' + ['#c82020', '#e8a020', '#70a030'][i % 3], tx + 0.45 + (i % 3) * 0.13, 0.71 + (i > 2 ? 0.1 : 0), tz - 0.2 + (i % 2) * 0.1, 0.07, 0.07, 0.07, { seg: 8 });
    S.blob(tx, tz, 2.2, 1.2);
    S.light([tx + 1, 3.5, tz - 3.5], '#ffe0c0', 30, 12);
  }
  await S.glb('globe', 8, 0, -6.5, 0.4, 1.1);
  // gifts, flowers, balloons
  const cols = ['#e88aa8', '#8ac0e8', '#f0d070', '#a8d890', '#c0a0e8'];
  for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.4 + (i % 5) * 0.3, s = R.range(0.3, 0.6); A.gift(G, 7.5 + Math.sin(a) * d, i > 11 ? 0.5 : 0, 5.5 + Math.cos(a) * d, s, cols[i % 5], '#fff4f4', a); }
  for (const [x, z] of [[-10, -4.6], [-10, 4.6], [10, -2.8], [10, 2.8], [-4.5, 8.2], [6.5, 8.2]]) { A.planter(G, x, 0, z, 2, ['#c88ad8', '#e8a0c8', '#f4e8f4', '#a87ad0']); }
  for (const [x, z] of siege ? [] : [[-9.5, -7.5], [9.6, -7.8], [9.3, 3.9], [-9.8, 7.8]]) S.bake('c-balloons', x, 0, z, x, 1.1);
  for (let i = 0; i < 5; i++) G.box('f' + ['#7a2020', '#2a4a6a', '#3a5a2a'][i % 3], -9.8, i * 0.1, -7.6, 0.5, 0.1, 0.36, { ry: i * 0.4 });
  if (siege) for (let i = 0; i < 20; i++) G.box(i % 2 ? 'f#f0e8d0' : 'c' + cols[i % 5], R.range(-8, 9), 0.01, R.range(-6, 6), 0.3, 0.01, 0.22, { ry: R() * 3, b: 0 });

  S.light([-8, 5, 0], siege ? '#ffb080' : '#ffe8c8', 60, 26); S.light([0, 6, 2], '#ffd8b0', 35, 22); S.light([6, 5, -3], '#ffc890', 35, 18); S.light([-2, 4, 6], '#ffd8c0', 30, 16);
  S.shaft([-11, 5, 0], [-3, 0, -2], 4, 6, '#ffe0b0', 0.2);
});
