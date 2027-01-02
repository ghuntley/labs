import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { COVER, HEDGES } from './courtyard.js';
const PI = Math.PI;

// Half-painted scenery: a forest with bare primer showing through.
const scenery = i => (x, w, h, r) => {
  x.fillStyle = '#d8c8a0'; x.fillRect(0, 0, w, h);
  x.save(); x.beginPath(); x.moveTo(0, 0); x.lineTo(w * (0.5 + (i % 3) * 0.2), 0); for (let k = 1; k <= 10; k++) x.lineTo(w * (0.45 + (i % 3) * 0.2 + r() * 0.2), h * k / 10); x.lineTo(0, h); x.fill(); x.clip();
  Pt.landscape({ seed: i, sky: ['#4a90c8', '#c8e0d0'], hills: ['#5a9a8a', '#3a8a50', '#2a6a40'], castle: i % 2 === 0 })(x, w, h, r);
  for (let k = 0; k < 6; k++) { const tx = r() * w; x.fillStyle = '#6a4a2a'; x.fillRect(tx - 6, h * 0.5, 12, h * 0.5); Pt.circ(x, tx, h * 0.45, h * 0.16, r.pick(['#2a7a4a', '#3a9a5a', '#c8a030'])); }
  x.restore();
  x.strokeStyle = 'rgba(60,40,20,0.5)'; x.lineWidth = 2; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(w * (0.7 + r() * 0.25), h * r.range(0.3, 0.7), h * 0.12, 0, 7); x.stroke(); }
};
const poster = (x, w, h, r) => {
  Pt.grad(x, w, h, ['#2a3a8a', '#6a3a8a']);
  for (let i = 0; i < 30; i++) Pt.star(x, r() * w, r() * h, 4 + r() * 6, '#f0d070');
  Pt.crownShape(x, w / 2, h * 0.4, w * 0.25, '#f0c040');
  Pt.lines(x, 'COMING SOON', w / 2, h * 0.12, w * 0.85, h * 0.09, { color: '#fff0c0' });
  Pt.lines(x, 'A Royal\nSpectacular', w / 2, h * 0.72, w * 0.85, h * 0.11, { color: '#fff0c0' });
  x.strokeStyle = '#f0c040'; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12);
};

export const build = stage(async S => {
  const G = S.G, R = S.rand, stone = 'stone_trim|~big', trim = 'p#e0d4c0', trim2 = 'p#c8b8a0', wood = 'w#8a6844', wood2 = 'w#6a4c30';
  G.floor('flagstone*#b8ac9c', -60, -70, 60, 50);

  // A palace front: buttresses, gothic windows, pinnacles.
  const front = (w, h, o = {}) => {
    A.wall(G, stone, w, h, o.holes || [], 2);
    if (!o.holes) G.box(trim2, 0, 0, 0.2, w, 1.2, 0.4); A.moulding(G, trim, w, h - 0.4, 0.6, 0.5); A.moulding(G, trim, w, h * 0.5, 0.3, 0.3);
    const n = Math.max(1, Math.round(w / 7));
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + i * w / n;
      if ((o.holes || []).some(q => Math.abs(q.x - x) < q.w / 2 + 1.5)) { if (i < n) win(x + w / n / 2, h * 0.6, 2.2, h * 0.3); continue; }
      G.box(trim2, x, 0, 0.6, 1.2, h * 0.55, 1.2); G.box(trim2, x, h * 0.55, 0.4, 1.0, h * 0.45, 0.8, { top: [0.9, 0.6] });
      G.box(trim, x, h, 0, 0.8, 2.5, 0.8); G.cone(trim, x, h + 2.5, 0, 0.6, 3.5, { seg: 4, flat: true });
      if (i === n) break;
      const c = x + w / n / 2;
      if ((o.holes || []).some(q => Math.abs(q.x - c) < q.w / 2 + 2) || (o.skip && o.skip(c))) { win(c, h * 0.6, 2.2, h * 0.3); continue; }
      win(c, 2.5, 2.6, h * 0.5 - 4); win(c, h * 0.6, 2.2, h * 0.3);
    }
    for (let i = 0; i < w / 1.2; i++) G.box(trim, -w / 2 + 0.6 + i * 1.2, h + 0.1, -0.3, 0.7, 0.9, 0.5, { b: 0 });
  };
  const win = (x, y, w, h) => { A.panel(G, 'g#4a5068', x, y, w, h, 0.1, { kind: 'point', z: 0.03 }); A.frame(G, trim, x, y, w, h, 0.3, 0.4, { kind: 'point', b: 0, n: 6 }); G.box(trim, x, y, 0.12, 0.14, h - 0.4, 0.14, { b: 0 }); G.box(trim, x, y + h * 0.45, 0.12, w, 0.12, 0.14, { b: 0 }); G.box(trim, x, y - 0.25, 0.25, w + 0.9, 0.25, 0.5); };
  // A long arcade.
  const arcade = (w, h) => {
    const n = Math.round(w / 4.5), holes = Array.from({ length: n }, (_, i) => ({ x: -w / 2 + (i + 0.5) * w / n, w: 3.4, h: h - 3 }));
    A.wall(G, stone, w, h, holes, 1.2);
    G.at(0, 0, -5, 0, () => A.wall(G, 'stone_trim*#a89c8c', w, h, [], 1));
    G.box(stone, 0, h - 0.5, -3, w, 0.6, 6, { b: 0 });
    for (let i = 0; i <= n; i++) { const x = -w / 2 + i * w / n; A.column(G, trim, x, 0.1, 0.35, h - 4.7, { seg: 10 }); }
    for (const q of holes) A.frame(G, trim, q.x, 0, 3.4, h - 3, 0.25, 0.3, { b: 0, n: 6 });
    A.moulding(G, trim, w, h - 0.6, 0.5, 0.5);
    for (let i = 0; i < w / 1.4; i++) G.box(trim, -w / 2 + 0.7 + i * 1.4, h, -0.4, 0.8, 1, 0.6, { b: 0 });
    G.at(0, h, -8, 0, () => front(w, 12));
  };

  G.at(-31, 0, -8, PI / 2, () => arcade(70, 10));
  G.at(-4, 0, -41, 0, () => arcade(56, 10));
  // south wall with the sewer grate
  G.at(-4, 0, 26, PI, () => {
    front(56, 16, { holes: [{ x: 23, w: 3.6, h: 2.6, rise: 1.8 }] });
    A.frame(G, trim2, 23, 0, 3.6, 2.6, 0.7, 0.6, { rise: 1.8 });
    A.panel(G, 'f#0c0a0a', 23, 0, 3.6, 2.6, 0.1, { z: -1.5, rise: 1.8 });
    for (let i = -3; i <= 3; i++) G.box('m#3a3430', 23 + i * 0.5, 0, -0.4, 0.1, 2.5 - Math.abs(i) * 0.25, 0.1, { b: 0 });
    for (const y of [0.5, 1.1, 1.7]) G.box('m#3a3430', 23, y, -0.4, 3.5 - y * 0.5, 0.1, 0.1, { b: 0 });
  });
  G.at(31, 0, 26, PI, () => front(14, 16));
  // dividing wall
  G.at(23, 0, -14, -PI / 2, () => front(44, 14));
  G.at(25, 0, -14, PI / 2, () => front(44, 14));
  G.box(stone, 24, 0, 8.2, 2.6, 14, 1.2); G.box(trim2, 24, 0, 8.4, 3, 1.4, 1.6);
  G.box(stone, 24, 0, 24.5, 2.4, 14, 5); G.box(trim2, 24, 0, 22, 3, 1.4, 1);
  G.at(24, 0, 15, PI / 2, () => { A.wall(G, stone, 14, 14, [{ x: 0, w: 12, h: 11, kind: 'round', rise: 4 }], 2, 0, 1); });
  // garden side
  G.at(38.5, 0, -8, -PI / 2, () => front(70, 18));
  G.at(31, 0, -40, 0, () => {
    front(16, 22, { skip: c => Math.abs(c) < 5 });
    A.door(G, 0, 3.6, 5.5, { kind: 'point', wood: 'w#6a3a20', trim, t: 0.5 });
    A.frame(G, trim2, 0, 0, 5, 6.6, 0.5, 1.2, { kind: 'point' });
    for (const s of [-1, 1]) { A.hangBanner(S, G, s * 4.2, 6.5, 1.6, 4.5, Pt.banner({ bg: '#2a3a8a', text: 'C' })); }
  });
  G.stairs(trim2, 31, 0, -38.6, 6, 0.3, 1.4, 2);
  // towers and the keep beyond
  for (const [x, z, r, h] of [[-40, -50, 7, 45], [10, -62, 6, 55], [50, -50, 8, 50], [48, 30, 6, 36], [-45, 30, 6, 40]]) A.tower(G, x, 0, z, r, h, { stone: 'p#d8ccb8', trim: trim2, roof: 'h#6a5a8a', windows: 6 });
  await S.glb('castle', -20, 0, -150, 0.3, 1.4);

  // ---- the work site
  G.span('planks*#8a6a48', -21, 0, -24, 9, 2, -12, { b: 0.03 });
  for (let x = -21; x <= 9; x += 3) { G.box(wood2, x, 0, -11.95, 0.3, 2, 0.2); if (x < 9) G.beam(wood2, [x, 0.1, -11.9], [x + 3, 1.9, -11.9], 0.15); }
  await S.glb('showtower', -12, 0, -20, 0, 1.3);
  // painted backdrop and clouds on wires
  G.box(wood2, 2, 2, -23.5, 13, 11, 0.3);
  G.card(S.painted(768, 512, Pt.landscape({ sky: ['#3a78c8', '#f0d8b0'] })), 2, 2.2, -23.3, 12.4, 10.4);
  for (const [x, y] of [[-2, 12], [5, 13.5], [8, 11]]) { S.bake('c-cloud', x, y, -21, 0, 0.45); G.cyl('f#333333', x, y, -21, 0.02, 8, { seg: 3 }); }
  for (const x of [-22, 10]) { for (const d of [-0.6, 0.6]) G.box(wood2, x + d, 0, -21, 0.25, 20, 0.25); for (let y = 2; y < 20; y += 3) G.beam(wood2, [x - 0.6, y, -21], [x + 0.6, y + 3, -21], 0.15); }
  G.box(wood2, -6, 19.5, -21, 34, 0.5, 0.5);
  // bleachers
  for (let i = 0; i < 8; i++) { G.box(i % 2 ? wood : 'w#7a5a3a', -6, 0, -28.5 - i, 40, 1 + i, 1, { b: 0 }); }
  for (let x = -26; x <= 14; x += 5) G.box(wood2, x, 0, -28, 0.3, 1.2, 0.3);
  // cover
  COVER.forEach(([x, z, sx, sy, sz, k], i) => G.at(x, 0, z, 0, () => {
    if (k === 'crates') { for (const [a, b, c, s] of [[-0.8, 0, -0.5, 1.3], [0.7, 0, -0.5, 1.3], [-0.7, 0, 0.7, 1.1], [0.8, 0, 0.7, 1.1], [0, 1.3, -0.4, 1.0]]) A.crate(G, a, b, c, s, R.range(-0.1, 0.1)); G.drape('c#a89878', 0, 0.6, -1.25, 2.6, 1.7, { depth: 0.05 }); }
    if (k === 'lumber') { for (let j = 0; j < 8; j++) for (let q = 0; q < 4; q++) G.box(R.pick([wood, wood2, 'w#a08058']), R.range(-0.15, 0.15), j * 0.2, -0.75 + q * 0.5, sx, 0.18, 0.45, { b: 0.02 }); }
    if (k === 'flat') { G.box(wood2, 0, 0, 0, sx, sy, 0.15); for (const f of [0, PI]) G.at(0, 0, 0, f, () => S.pic(0, 0.1, 0.09, sx - 0.2, sy - 0.2, scenery(i + (f ? 1 : 0)), { px: 320, seed: i })); for (const d of [-1.8, 1.8]) { G.box(wood2, d, 0, 0, 0.15, 0.15, 1.4); G.beam(wood2, [d, 0, 0.6], [d, 1.5, 0.1], 0.1); } }
  }));
  for (const [x, z] of COVER) S.blob(x, z, 2.4, 1.6);
  // painters' corner
  for (let i = 0; i < 10; i++) { const x = -24 + R() * 8, z = -6 + R() * 6; G.at(x, 0, z, i, () => { G.lathe(wood, 0, 0, 0, [[0.2, 0], [0.26, 0.45], [0.23, 0.45], [0.2, 0.1]], { seg: 10 }); G.disc('g' + R.pick(['#3a8a8a', '#c8a030', '#b83a48', '#3a6ab0']), 0, 0.4, 0, 0.23, { seg: 10 }); }); }
  G.at(-22, 0, -9, 0.5, () => { G.box(wood2, 0, 0, 0, 8, 4, 0.2); S.pic(0, 0.1, 0.11, 7.8, 3.8, scenery(2), { px: 384 }); });
  G.at(-30.2, 0, 8, PI / 2, () => S.pic(0, 2, 0.6, 3, 4.2, poster, { px: 256 }));
  G.at(10, 0, 25.3, PI, () => S.pic(0, 2, 0.6, 3, 4.2, poster, { px: 256 }));
  S.bake('c-cart', 18, 0, -4, 0.6, 1.3); S.bake('c-rope', -6, 0, -6, 0, 2); S.bake('c-rope', 14, 0, 4, 1, 2);
  for (let i = 0; i < 24; i++) Nt.decal(S, R.pick(['stain', 'crack', 'stain']), R.range(-26, 20), 0, R.range(-10, 24), R.range(1.5, 3.5));
  for (let i = 0; i < 20; i++) G.box(wood, R.range(-25, 20), 0, R.range(-10, 24), R.range(0.4, 1.2), 0.05, 0.15, { ry: R() * 3, b: 0 });

  // ---- garden walk
  for (const [x, z, sx, sz] of HEDGES) { if (sx > sz) Nt.hedge(S, G, x - sx / 2, z, x + sx / 2, z, 0, 1.3, sz); else Nt.hedge(S, G, x, z - sz / 2, x, z + sz / 2, 0, 1.3, sx); }
  for (const z of [14, 4, -8, -22]) { Nt.cypress(S, G, 37, 0, z, 9); if (z < 14) Nt.cypress(S, G, 26.2, 0, z - 5, 8); }
  for (const x of [27, 36]) { G.cyl(trim2, x, 0, -30, 1.5, 0.6, { seg: 16 }); A.bouquet(G, x, 0.5, -30, 1.3, ['#e86a8a', '#f4e0e8', '#e8a0b8']); }
  for (let i = 0; i < 16; i++) Nt.flowers(G, i % 2 ? 36.8 : 26.3, 0, 18 - i * 3, 0.8, undefined, 12);
  // climbing roses on the buttresses
  for (let i = 0; i < 8; i++) { const z = 24 - i * 7.8; for (let k = 0; k < 14; k++) G.ball(k % 3 ? 'l#3e6a30' : 'k#d84a6a', 37.2 + Math.sin(k) * 0.2, 0.8 + k * 0.5, z + Math.sin(k * 1.3) * 0.5, 0.3, 0.25, 0.3, { seg: 6 }); }
  G.box('gravel*#c8b8a0', 31, 0, -8, 5, 0.01, 60, { b: 0 });
});
