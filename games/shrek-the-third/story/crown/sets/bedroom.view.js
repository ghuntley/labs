import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import { doubleDoor, coffers, royal, vista, flicker } from '../view/common.js';
import { lilybed } from '../view/models.js';
const PI = Math.PI;

export const build = stage(async S => {
  const G = S.G, king = S.is('king'), night = king || S.is('night');
  const wallM = king ? 'd#3a4a6a' : 'd#6a6aa8', trim = 'p#ece4d4', gold = 'm#d0a040', drape = king ? 'c#2a3a6a' : 'c#b8a8d8';
  const X0 = -8, X1 = 8, Z0 = -7, Z1 = 7, H = 6.5;
  G.floor('parquet', X0, Z0, X1, Z1, 0);
  coffers(G, X0, Z0, X1, Z1, H, 'w#6a4a30', 'p#c8b8a0', 2.3);
  A.rugOn(S, G, 0, -1.5, 8, 9, Pt.rug({ pal: king ? ['#2a3a5a', '#c8a050', '#6a1a24'] : ['#7a1e2a', '#d8b060', '#3a2a5a'] }));

  const winZ = [-4, -1, 2.5];
  A.walls(G, X0, Z0, X1, Z1, (s, w) => {
    const L = v => A.wallX(s, v, X0, Z0, X1, Z1);
    if (s === 'w') {
      const holes = winZ.map((z, i) => ({ x: L(z), y: i === 1 ? 0 : 0.9, w: 2.2, h: i === 1 ? 4.6 : 3.7 }));
      A.wall(G, wallM, w, H, holes, 0.5);
      A.wainscot(G, trim, 'p#d8ccb8', w, 0.85, [[L(-1) - 1.3, L(-1) + 1.3]]);
      for (const o of holes) {
        A.window_(G, o.x, o.y, o.w, o.h, { trim, bar: trim, cols: 3, z: -0.3, glass: o.y ? 't#c8d8f0' : null, bars: o.y ? undefined : false });
        for (const d of [-1, 1]) G.drape(drape, o.x + d * 1.25, 0.1, 0.3, 0.9, 5, { gather: 0.5, side: d });
        G.box(gold, o.x, 5.1, 0.3, 3.6, 0.12, 0.2); G.box(drape, o.x, 4.75, 0.35, 3.5, 0.4, 0.15, { b: 0.05 });
      }
    } else if (s === 'e') {
      const dx = L(2);
      A.wall(G, wallM, w, H, [{ x: dx, w: 3, h: 4.2 }], 0.4);
      A.frame(G, trim, dx, 0, 3, 4.2, 0.3, 0.5); A.frame(G, gold, dx, 0, 3.6, 4.5, 0.08, 0.3);
      A.wainscot(G, trim, 'p#d8ccb8', w, 1.2, [[dx - 1.4, dx + 1.4]]);
      for (let i = 0; i < 3; i++) A.picture(S, G, L(-3.5) + (i - 1) * 0.9, 2.2 + (i === 1 ? 0.5 : 0), 0.6, 0.75, royal(i + 1), { px: 128 });
      A.picture(S, G, L(5.4), 1.8, 1.3, 1.7, royal(king ? 4 : 0));
      for (const d of [-1, 1]) A.sconce(G, night ? S : null, dx + d * 2.3, 2.6);
    } else if (s === 'n') {
      A.wall(G, wallM, w, H);
      A.wainscot(G, trim, 'p#d8ccb8', w, 1.2);
      // tapestry behind the bed
      const tap = (x, cw, ch, r) => { Pt.grad(x, cw, ch, ['#8a7a50', '#5a6a40']); for (let i = 0; i < 9; i++) { const tx = r() * cw; x.fillStyle = '#4a3a24'; x.fillRect(tx, ch * 0.3, cw * 0.03, ch * 0.6); for (let k = 0; k < 8; k++) Pt.circ(x, tx + (r() - 0.5) * cw * 0.2, ch * (0.15 + r() * 0.3), cw * 0.06, r.pick(['#4a6a3a', '#6a7a40', '#3a5a3a'])); } Pt.circ(x, cw / 2, ch * 0.55, cw * 0.16, '#c8a050'); Pt.crownShape(x, cw / 2, ch * 0.55, cw * 0.1, '#7a2030'); x.strokeStyle = '#7a2030'; x.lineWidth = cw * 0.06; x.strokeRect(0, 0, cw, ch); Pt.grime(x, cw, ch, r, 30, 0.2); };
      S.pic(0, 1.6, 0.04, 4.4, 4, tap, { px: 384 }); G.rod(gold, [-2.4, 5.65, 0.1], [2.4, 5.65, 0.1], 0.05);
      for (const d of [-1, 1]) { A.picture(S, G, d * 5.2, 2, 1.6, 2.1, royal(d > 0 ? 1 : 2), { px: 256 }); A.candelabra(G, night ? S : null, d * 3.6, 0, 0.6, 1.7); }
    } else {
      A.wall(G, wallM, w, H);
      A.wainscot(G, trim, 'p#d8ccb8', w, 1.2, [[L(4.5) - 1.8, L(4.5) + 1.8]]);
      G.at(L(4.5), 0, 0, 0, () => { A.fireplace(G, S, 3.4, 2.2, 'p#e4dccc', { breast: 4.1, breastMat: 'p#d8ccb8', mantel: trim, lit: night }); G.at(0, 0, 0.6, 0, () => A.picture(S, G, 0, 2.9, 1.8, 2.2, king ? royal(4) : Pt.landscape(), { px: 256 })); for (const d of [-1, 1]) A.candle(G, d * 1.3, 2.38, 0.7, 0.3, night ? S : null); });
      A.picture(S, G, L(0), 2, 2.6, 1.8, Pt.landscape({ sky: ['#e8a070', '#f0d8a0'] }), { px: 256 });
    }
    A.moulding(G, trim, w, H - 0.5, 0.35, 0.25); G.box(gold, 0, H - 0.75, 0.03, w, 0.06, 0.06, { b: 0 });
    for (const d of [-1, 1]) G.box(trim, d * (w / 2 - 0.25), 0, 0.1, 0.5, H, 0.2);
  });

  // balcony and the view
  G.box('s#d8ccb8', -10, -0.4, -1, 3.2, 0.4, 12);
  A.balustrade(G, 'p#e0d8c8', -11.4, -7, -11.4, 5, 0, 1.1);
  for (const z of [-7, 5]) { A.balustrade(G, 'p#e0d8c8', -11.4, z, -8.4, z, 0, 1.1); A.column(G, 'p#e0d8c8', -11.4, z, 0.3, 6); }
  G.noShadow(g => g.at(-60, -22, -1, PI / 2, () => g.card(S.painted(1024, 512, vista(night), { glow: night ? 0.6 : 0.9 }), 0, 0, 0, 160, 80)));
  G.box('p#c8b8a8', -8.6, -20, -1, 0.4, 19.6, 40, { b: 0 });

  // corridor
  G.floor('marble_check', 8, 0, 16, 4, 0.001); G.box('c#7a1e2a', 12, 0, 2, 8, 0.02, 2, { b: 0 });
  for (const z of [-0.2, 4.2]) G.box('s#c8b8a0', 12, 0, z, 8, 5, 0.4, { b: 0 });
  G.box('s#c8b8a0', 16, 0, 2, 0.4, 5, 4.8, { b: 0 }); G.ceil('p#b8a890', 8, 0, 16, 4, 5);
  G.at(15.8, 0, 2, -PI / 2, () => A.picture(S, G, 0, 1.5, 1.6, 2, royal(3)));
  G.at(12, 0, 0, 0, () => A.sconce(G, S, 0, 2.6));
  doubleDoor(S, 'doors', 3, 4.2);

  await S.glb('bombe', 7.4, 0, -3.5, -PI / 2, 1.05);
  A.vase(G, 7.4, 1.22, -4, 0.7, 'g#4a6aa0', ['#e85a7a', '#f0f0f0']); S.blob(7.3, -3.5, 0.9, 1.4);

  if (king) {
    G.box('w#4a2a1a', 0, 0, -3, 5, 0.3, 4.4); G.box('c#2a3a6a', 0, 0.3, -3, 4.6, 0.02, 4, { b: 0 });
    G.at(0, 0.3, -3.4, 0, () => lilybed(G));
    // canopy over the lily bed
    for (const i of [-1, 1]) for (const j of [-1, 1]) { G.lathe(gold, i * 2.2, 0.3, -3 + j * 1.9, [[0.1, 0], [0.06, 0.3], [0.05, 3.6], [0.1, 3.8]], { seg: 8 }); G.drape(drape, i * 2.1, 0.3, -3 + j * 1.9, 0.6, 3.7, { gather: 0.6 }); }
    G.box('c#2a3a6a', 0, 4, -3, 4.7, 0.5, 4.1, { b: 0.05 }); G.box(gold, 0, 4.2, -3, 4.76, 0.08, 4.16, { b: 0 });
    G.drape('c#1e2a50', 0, 0.3, -4.95, 4.4, 3.7, { depth: 0.1 });
    for (const d of [-1, 1]) { G.at(d * 3.6, 0, -4.5, 0, () => { A.roundTable(G, 0.45, 0.8, 'w#4a2a1a'); for (let k = 0; k < 4; k++) A.candle(G, Math.sin(k * 1.6) * 0.2, 0.8, Math.cos(k * 1.6) * 0.2, 0.2 + k * 0.07, S); }); }
    S.light([0.5, 3, -1.8], '#ffc890', 14, 10, { name: 'key' }); S.glow([0, 1.3, -3.3], 3, '#ffd890', 0.2);
  } else {
    await S.glb('royalbed', 0, 0, -4.6, 0, 1);
    S.blob(0, -4.6, 2.6, 2.8);
    for (const d of [-1, 1]) { G.box('w#6a3a22', d * 2.7, 0, -6.4, 0.9, 0.8, 0.7); G.box(gold, d * 2.7, 0.5, -6.04, 0.3, 0.05, 0.03); G.lathe(gold, d * 2.7, 0.8, -6.4, [[0.12, 0], [0.03, 0.1], [0.03, 0.4], [0.08, 0.45]], { seg: 8 }); A.candle(G, d * 2.7, 1.25, -6.4, 0.2, night ? S : null); }
    // wardrobe
    G.at(-4.5, 0, 6.4, PI, () => { G.box('w#6a3a22', 0, 0, 0, 2.4, 2.9, 0.9); G.box('w#5a301c', 0, 2.9, 0, 2.6, 0.2, 1.05); G.extrude('w#6a3a22', A.archPts(1.6, 0.6, { rise: 0.5 }), 0.2, 0, 3.05, 0.3); for (const d of [-1, 1]) { G.box('w#7a4a2c', d * 0.58, 0.3, 0.46, 1, 2.3, 0.04); G.box(gold, d * 0.58, 0.5, 0.485, 0.7, 1.9, 0.01, { b: 0 }); G.box('w#7a4a2c', d * 0.58, 0.55, 0.49, 0.62, 1.8, 0.02, { b: 0 }); G.ball(gold, d * 0.1, 1.4, 0.52, 0.05); } });
    G.at(3.6, 0, 3.6, PI * 0.85, () => A.sofa(G, 1.2, 'c#8a6aa8'));
    S.blob(3.6, 3.6, 1);
  }
  A.chandelier(G, night ? S : null, 0, 4.6, 2, 1, 1.9);

  if (night) {
    S.light([4.5, 1.2, 5], '#ff8a40', 30, 12, { name: 'fire', flicker: 0.3 }); flicker(S, 'fire');
    S.light([0, 4.2, 2], '#ffc080', king ? 10 : 20, 16);
    S.light([-6, 3, -1], '#7090ff', 18, 12);
    S.light([0, 2.5, -3], '#ffb070', 10, 8);
  } else {
    S.light([-5, 3.5, -1], '#ffe0b0', 60, 20);
    S.light([3, 4.5, 2], '#ffd8b0', 40, 20);
    S.light([0, 3, 0], '#fff0d8', 20, 12);
    for (const z of winZ) S.shaft([-8, 3.6, z], [-2.5, 0, z + 1.4], 0.9, 1.5, '#ffd8a0', 0.16);
  }
  S.light([12, 3.5, 2], '#ffb070', 15, 10);
});
