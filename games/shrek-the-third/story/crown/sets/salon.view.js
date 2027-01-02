import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import { coffers, royal } from '../view/common.js';
const PI = Math.PI;
const FAB = ['#8a2a4a', '#3a4a9a', '#c87a3a', '#5a8a5a', '#d8a0b8', '#6a3a8a', '#d8b850'];

export const build = stage(async S => {
  const G = S.G, R = S.rand, gold = 'm#d0a040', trim = 'p#d8c0a0';
  G.floor('parquet', -7, -6, 7, 6); coffers(G, -7, -6, 7, 6, 5.5, 'w#5a3420', 'p#b89878', 2);
  A.rugOn(S, G, 0, 0, 7, 7, Pt.rug({ pal: ['#5a2a4a', '#d8b060', '#2a3a5a'] }));
  const mirror = (x, y, w, h) => { A.archCard(G, 'g#a8b8c8', x, y, 0.06, w, h); A.frame(G, gold, x, y, w, h, 0.18, 0.2); G.box(gold, x, y - 0.15, 0.1, w + 0.4, 0.15, 0.2); };
  A.walls(G, -7, -6, 7, 6, (s, w) => {
    A.wall(G, 'd#7a3a48', w, 5.5); A.wainscot(G, trim, 'p#c0a888', w, 1.1); A.moulding(G, trim, w, 5, 0.3, 0.25);
    if (s === 'n') { mirror(-2, 1.3, 1.8, 2.8); mirror(2, 1.3, 1.8, 2.8); A.picture(S, G, 0, 2, 1.2, 1.5, royal(0)); for (const d of [-4.5, 4.5]) A.sconce(G, S, d, 2.5); }
    if (s === 'e') { mirror(1, 1.1, 2.6, 3.2); for (const d of [-1, 1]) G.drape('c#6a2a4a', 1 + d * 1.8, 0, 0.3, 1, 4.8, { gather: 0.5, side: d }); }
    if (s === 's') { A.door(G, 0, 2.6, 3.8, { trim }); A.picture(S, G, -4, 1.8, 1.4, 1.8, royal(2)); A.picture(S, G, 4, 1.8, 1.4, 1.8, royal(1)); }
    if (s === 'w') for (let i = 0; i < 3; i++) A.picture(S, G, -3 + i * 3, 2.8, 1.1, 1.4, (x, cw, ch, r) => { Pt.parchment('', '')(x, cw, ch, r); Pt.circ(x, cw / 2, ch * 0.25, cw * 0.08, '#6a4a3a'); Pt.poly(x, [[cw / 2, ch * 0.3], [cw * 0.8, ch * 0.85], [cw * 0.2, ch * 0.85]], FAB[i * 2]); Pt.ell(x, cw / 2, ch * 0.36, cw * 0.2, ch * 0.04, '#fff'); }, { px: 128, frame: 'w#5a3a24' });
  });
  // salon chairs
  for (const x of [-2, 2]) {
    G.at(x, 0, -2.5, 0, () => {
      G.lathe(gold, 0, 0, 0, [[0.5, 0], [0.45, 0.08], [0.1, 0.15], [0.1, 0.4]], { seg: 14 });
      G.box('c#8a1e2a', 0, 0.38, 0, 1.2, 0.18, 1.1, { b: 0.06 }); G.box('c#8a1e2a', 0, 0.5, -0.52, 1.2, 1.3, 0.18, { b: 0.07 }); G.box(gold, 0, 1.8, -0.52, 1.25, 0.08, 0.22);
      G.box('c#8a1e2a', 0, 1.9, -0.55, 0.5, 0.3, 0.14, { b: 0.05 });
      for (const s of [-1, 1]) { G.box(gold, s * 0.62, 0.5, 0, 0.08, 0.3, 0.9); G.box('c#8a1e2a', s * 0.62, 0.8, 0, 0.16, 0.1, 0.95, { b: 0.04 }); }
      G.box(gold, 0, 0.15, 0.75, 0.7, 0.05, 0.4);
    }); S.blob(x, -2.5, 1.1);
  }
  G.at(0, 0, -5.4, 0, () => { A.table(G, 3, 0.9, 0.9, 'w#e0d0c0', { turned: true }); for (let i = 0; i < 9; i++) A.bottle(G, -1.3 + i * 0.32, 0.9, -0.25, R.pick(['#c86a9a', '#6a9ac8', '#c8a040', '#8ac88a']), R.range(0.6, 1.1)); });
  // costume rack
  G.at(-6.4, 0, 0, PI / 2, () => { G.rod(gold, [-2, 2.1, 0], [2, 2.1, 0], 0.03); for (const s of [-2, 2]) { G.rod(gold, [s, 0, 0], [s, 2.1, 0], 0.03); G.box(gold, s, 0, 0, 0.06, 0.06, 0.8); } for (let i = 0; i < 11; i++) G.at(-1.8 + i * 0.36, 0.3, 0, PI / 2, () => G.lathe('c' + FAB[i % 7], 0, 0, 0, [[0.4, 0], [0.3, 0.6], [0.14, 1.1], [0.2, 1.5], [0.05, 1.7]], { sz: 0.4, seg: 10 })); });
  G.at(6.4, 0, 1, -PI / 2, () => { A.table(G, 3, 0.8, 0.9, 'w#e0d0c0', { turned: true }); for (let i = 0; i < 4; i++) { const x = -1.1 + i * 0.72; G.cyl('w#6a4a30', x, 0.9, 0, 0.03, 0.3, { seg: 6 }); G.ball('c#f0ecf4', x, 1.35 + (i % 2) * 0.1, 0, 0.17, 0.22 + (i % 2) * 0.1, 0.17); for (const s of [-1, 1]) G.ball('c#e4e0ec', x + s * 0.16, 1.25, 0, 0.07, 0.1, 0.1, { seg: 6 }); } });
  // dress forms
  [[4.8, -4.6, 0], [-4.8, -4.6, 1], [5.8, 4.2, 4]].forEach(([x, z, c]) => { G.cyl('w#4a2a1a', x, 0, z, 0.03, 1, { seg: 6 }); G.cyl('w#4a2a1a', x, 0, z, 0.25, 0.05); G.lathe('d' + FAB[c], x, 0.2, z, [[0.55, 0], [0.45, 0.4], [0.18, 0.95], [0.22, 1.2], [0.2, 1.35], [0.06, 1.45], [0.05, 1.6], [0, 1.62]], { seg: 16 }); G.ring('c#f8f4f8', x, 1.65, z, 0.2, 0.06); });
  for (let i = 0; i < 6; i++) G.cyl('c' + FAB[i], -6.5 + (i % 3) * 0.3, 0, 4 + Math.floor(i / 3) * 0.35, 0.14, 1.3 + (i % 2) * 0.2, { seg: 10 });
  A.chandelier(G, S, 0, 3.9, 0, 0.9, 1.6);
  S.light([0, 3.6, 1.5], '#ffc890', 40, 16); S.light([-3, 3, -1], '#ffc8a0', 18, 10); S.light([3, 3, -1], '#ffc8a0', 18, 10);
});
