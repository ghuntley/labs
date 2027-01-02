import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import { doubleDoor, royal, coffers } from '../view/common.js';
const PI = Math.PI;

export const build = stage(async S => {
  const G = S.G, stone = 'stone_trim*#b0a498', trim = 'p#c4b8aa', trim2 = 'p#a4988c';
  G.floor('flagstone*#8a8078', -10, -14, 10, 12); G.lathe('p#8a6a5a', 0, 0.005, 1, [[4.2, 0], [3.8, 0]], { seg: 40 }); G.lathe('p#8a6a5a', 0, 0.005, 1, [[1.5, 0], [0, 0]], { seg: 8 }); for (const s of [-1, 1]) G.floor('p#8a6a5a', s * 6 - 0.2, -14, s * 6 + 0.2, 12, 0.005);
  const glass = S.painted(256, 512, (x, w, h) => { Pt.grad(x, w, h, ['#ffe8c0', '#f0c890']); x.strokeStyle = '#6a5a48'; x.lineWidth = 5; for (let i = -h; i < w + h; i += 48) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h * 0.6, h); x.moveTo(i, 0); x.lineTo(i - h * 0.6, h); x.stroke(); } }, { glow: 1.3 });
  A.walls(G, -10, -14, 10, 12, (s, w) => {
    A.moulding(G, trim, w, 11.4, 0.6, 0.5);
    if (s === 's') { A.wall(G, stone, w, 12, [{ x: 0, w: 4, h: 6 }], 0.6); A.frame(G, trim, 0, 0, 4, 6, 0.5, 0.6); A.frame(G, trim2, 0, 0, 5.2, 6.8, 0.3, 0.4); for (const d of [-6.5, 6.5]) A.picture(S, G, d, 2.5, 2.4, 3, royal(d > 0 ? 1 : 3), { px: 256 }); }
    else { A.wall(G, stone, w, 12, [], 0.6); A.wainscot(G, trim2, trim, w, 1.4); }
    if (s === 'w') for (const x of [-8, -2, 4, 10]) { A.archCard(G, glass, x, 3, 0.05, 2.6, 6.5, { kind: 'point' }); A.frame(G, trim, x, 3, 2.6, 6.5, 0.3, 0.4, { kind: 'point' }); G.box(trim, x, 3, 0.1, 0.14, 6, 0.14); }
    if (s === 'e') for (const [x, i] of [[-8, 0], [-1, 2], [6, 4]]) { A.picture(S, G, x, 2.6, 3.6, 2.6, i === 2 ? Pt.landscape({}) : royal(i), { px: 256 }); A.hangBanner(S, G, x, 6.5, 1.8, 4, Pt.banner({ bg: '#2a3a8a', text: 'C' })); }
    if (s === 'n') { A.picture(S, G, 0, 2, 4.4, 3, Pt.landscape({ sky: ['#c89060', '#f0d8a0'] }), { px: 384 }); A.archCard(G, glass, 0, 8.6, 0.05, 3, 3, { kind: 'circle' }); }
  });
  coffers(G, -10, -14, 10, 12, 12, trim2, 'p#8a90b0', 3.3);
  // outside the doors
  G.floor('flagstone', -8, 12, 8, 20); G.box('e#ffe8c8', 0, 0, 19, 16, 10, 0.2, { b: 0 }); for (const s of [-1, 1]) G.box(stone, s * 8, 0, 16, 0.5, 10, 8);
  doubleDoor(S, 'doors', 4, 6, { wood: 'w#6a3a20' });

  // gallery on clustered columns
  const cluster = (x, z) => { G.box(trim2, x, 0, z, 1.7, 1.3, 1.7); G.box(trim, x, 1.3, z, 1.5, 0.2, 1.5); for (const i of [-1, 1]) for (const j of [-1, 1]) A.column(G, trim, x + i * 0.4, z + j * 0.4, 0.22, 3.6, { y: 1.5, seg: 10 }); G.box(trim, x, 5.1, z, 1.8, 0.4, 1.8); };
  for (const s of [-1, 1]) { cluster(s * 4, -7); for (const z of [-2, 4]) A.column(G, trim, s * 8.5, z, 0.5, 8); }
  G.span(trim2, -10, 7.4, -14, 10, 7.9, -6.2);
  G.at(0, 5.5, -6.4, 0, () => A.wall(G, stone, 20, 2.0, [{ x: 0, w: 6.4, h: 1.7, rise: 1.6 }, { x: -7.4, w: 5, h: 1.6, rise: 1.5 }, { x: 7.4, w: 5, h: 1.6, rise: 1.5 }], 1.2));
  A.balustrade(G, trim, -10, -6.5, 10, -6.5, 7.9, 1.1);
  for (const s of [-1, 1]) G.at(s * 8.5, 8, 2.8, PI / 2, () => A.wall(G, stone, 18.4, 4, [-7.2, -1.2, 4.8].map(x => ({ x, w: 5, h: 3, rise: 2.5 })), 0.8, 0, 0.4));
  // spiral topiaries
  for (const s of [-1, 1]) G.at(s * 3.6, 0, 9.5, 0, () => {
    A.vase(G, 0, 0, 0, 1.3, 'g#e8e0d0');
    const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * PI * 6, r = 0.4 * (1 - u * 0.8); pts.push([Math.sin(a) * r, 1 + u * 2.6, Math.cos(a) * r]); }
    G.tube('l#3a6a30', pts, u => 0.22 * (1 - u * 0.7), { seg: 7, steps: 60 }); G.cyl('w#5a4030', 0, 0.9, 0, 0.04, 2.6, { seg: 5 });
  });
  A.chandelier(G, S, 0, 8.5, 1, 1.6, 3.5);
  for (const s of [-1, 1]) A.candelabra(G, S, s * 6.5, 0, -12.5, 2);
  S.light([-6, 6, 2], '#ffd0a0', 70, 26); S.light([3, 5, -3], '#ffe0c0', 40, 20); S.light([0, 5, -10], '#ffc890', 40, 16); S.light([4, 4, 7], '#c8c8f0', 25, 16);
  for (const z of [-5, 1, 7]) S.shaft([-10, 8, z], [-1, 0, z - 3], 2.5, 4, '#ffd0a0', 0.22);

  // ---- the cell
  G.at(60, 0, 0, 0, () => {
    const w = 'brick*#6a5a50';
    G.floor('flagstone*#4a4440', -4, -4, 4, 6); G.ceil(w, -4, -4, 4, 6, 6);
    A.walls(G, -4, -4, 4, 6, (s, ww) => { A.wall(G, w, ww, 6); if (s === 'n') { G.box('e#8098d0', 0, 3.6, 0.02, 1.4, 1, 0.05, { b: 0 }); for (const d of [-0.35, 0, 0.35]) G.box('m#222226', d, 3.6, 0.08, 0.08, 1, 0.08, { b: 0 }); } });
    for (let i = -8; i < 8; i++) G.cyl('m#2a2a30', i * 0.5 + 0.25, 0, 0.5, 0.045, 6, { seg: 8 });
    for (const y of [0.3, 2.6, 4.5]) G.box('m#2a2a30', 0, y, 0.5, 8, 0.14, 0.14);
    G.box('c#8a7848', -2.5, 0, -3, 2.2, 0.3, 1.2, { b: 0.1 });
  });
  S.light([61.5, 3, 3], '#ff9040', 45, 14, { flicker: 'fire' }); S.light([60, 4, -3], '#7088d0', 25, 10);
});
