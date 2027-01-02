// Poolside café at the Palace. Terrace x -13..13, z -3..12; the pool garden lies to the north.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import * as G from '../arch/green.js';
import { tower } from '../arch/city.js';
import { SERIF } from '../arch/art.js';

const PI = Math.PI;

export const build = place(async k => {
  const r = k.rand, white = k.m('plaster', '#f0ece2'), stone = k.m('limestone', '#e2d8c4'), marble = k.m('marble', '#eeeae2');
  const deck = k.m('pavers', '#d0c4b0', { scale: 1.6, recolor: 0.9 });

  // terrace and deck around the pool (x -14..14, z -26..-9)
  k.floor(k.m('terrazzo', '#cfc6b6'), -14, -3.4, 14, 13, 0);
  for (const [a, b, c, d] of [[-60, -9, 60, -3.4], [-60, -60, 60, -26], [-60, -26, -14, -9], [14, -26, 60, -9]]) k.floor(deck, a, b, c, d, -0.3);
  k.span(stone, -14, -0.3, -3.6, 14, 0, -3.4, 0);
  const tile = k.m('tile_pool');
  k.floor(tile, -14, -26, 14, -9, -1.8);
  k.room(tile, -14, -26, 14, -9, 1.5, { y: -1.8, t: 0.1 });
  k.floor(k.m('pool_water', '#30b0c8'), -14, -26, 14, -9, -0.45);
  for (const [x, z, w, d] of [[0, -8.8, 28.8, 0.4], [0, -26.2, 28.8, 0.4], [-14.2, -17.5, 0.4, 17], [14.2, -17.5, 0.4, 17]]) k.box(white, w, 0.08, d, x, -0.32, z, 0.02);
  for (let i = -2; i <= 2; i++) k.floor(k.c('#1a4a8a'), i * 5 - 0.15, -24, i * 5 + 0.15, -11, -1.79);
  // a fountain island mid-pool
  k.lathe(marble, [[2.2, -1], [2.2, 0], [1.0, 0.1], [0.6, 1.2], [1.4, 1.6], [1.4, 1.75], [0.4, 1.75], [0.3, 2.6], [0.8, 2.9], [0, 3]], 0, -0.3, -17.5, { seg: 24 });
  F.put(k, 'muse', 0, -17.5, 0.3, { stone: marble }, 1.1, 2.7);
  // floats
  if (!k.lite) for (let i = 0; i < 3; i++) { const f = k.object(() => k.torus(k.c(['#f06a8a', '#f0c030', '#40c0a0'][i], 'gloss'), 0.45, 0.16, 0, 0, 0)); f.position.set(-9 + i * 8.5, -0.4, -13 - i * 4); k.add(f); const x0 = f.position.x; k.tick((dt, t) => { f.position.x = x0 + Math.sin(t * 0.1 + i) * 1.5; f.position.y = -0.4 + Math.sin(t * 1.3 + i) * 0.02; }); }

  // balustrade with urns
  F.balustrade(k, -13, -3.4, 13, -3.4, 0, { m: white, h: 0.9, gap: 0.4 });
  for (const x of [-13, -4.33, 4.33, 13]) { F.put(k, 'urn', x, -3.4, 0, { stone: marble }, 0.8, 0.94); G.blooms(k, Array.from({ length: 10 }, () => [x + r.range(-0.3, 0.3), 1.8 + r() * 0.25, -3.4 + r.range(-0.3, 0.3)]), r.pick(['#f0d040', '#ffffff', '#f08a60']), 0.18); }

  // tables
  const chairS = { cloth: k.m('fabric', '#e8e0c8'), cloth2: k.c('#2a2a28') }, umb = { cloth: k.c('#d8d040', 'cloth'), cloth2: k.c('#c8b830', 'cloth') }, umb2 = { cloth: k.c('#f4f0e0', 'cloth'), cloth2: k.c('#d8c840', 'cloth') };
  const set = (x, z, seats, hero) => {
    F.put(k, 'rtable', x, z, 0, { stone: k.m('marble', '#e8e4dc') }, hero ? 1 : 0.92);
    for (const a of seats) F.put(k, 'cchair', x + Math.sin(a) * (hero ? 1.1 : 1.05), z + Math.cos(a) * (hero ? 1.1 : 1.05), a + PI, chairS);
    if (hero) { F.tumbler(k, 0.42, 0.76, z + 0.25); F.plate(k, 0, 0.76, z - 0.4, '#e8c060'); }
    else { F.put(k, 'umbrella', x, z, r() * 3, umb, 1.05); for (const a of seats) { F.plate(k, x + Math.sin(a) * 0.35, 0.76, z + Math.cos(a) * 0.35, r.pick(['#e8c060', '#c87a40', '#80a040'])); F.tumbler(k, x + Math.sin(a + 0.6) * 0.3, 0.76, z + Math.cos(a + 0.6) * 0.3); } }
  };
  set(0, 2, [-PI / 2, PI / 2, PI], true);
  set(-6.5, 1, [-PI / 2, PI / 2, PI]); set(6.5, 0.5, [PI / 2, -PI / 2, 0]); set(-7, 7, [0, PI, PI / 2]); set(7, 6.5, [PI / 2, -PI / 2, PI]);
  // busier tables toward the rail, filled by background diners
  const spots = [];
  for (const [x, z] of [[-3.6, -1.2], [4.2, -1.3], [10.5, 2.5], [-9.6, -1.0]]) {
    const seats = [-PI / 2, PI / 2, PI]; set(x, z, seats);
    for (const a of seats) if (r() < 0.8) spots.push([x + Math.sin(a) * 1.0, 0, z + Math.cos(a) * 1.0, a + PI, r.pick(['sit_table', 'sit_eat', 'sit_talk'])]);
  }
  spots.push([-6.5, 0, 0, 0, 'sit_eat'], [6.5, 0, 1.5, PI, 'sit_talk'], [-7, 0, 8, PI, 'sit_table'], [6, 0, 6.5, PI / 2, 'sit_eat']);
  k.crowd(spots.length, { kind: 'tourist', area: [-11, -2.5, 12, 9], seed: 12 }, spots);

  // buffet
  k.at(-11.5, 0, 4, PI / 2, () => {
    k.box(k.m('linen', '#f4f0e8'), 5, 1.0, 1.1, 0, 0, 0, 0.02); k.box(marble, 5.1, 0.05, 1.2, 0, 1.0, 0, 0.01);
    for (let i = 0; i < 5; i++) { const x = -2 + i; if (i % 2) { k.box(k.m('steel'), 0.7, 0.12, 0.45, x, 1.1, 0); k.lathe(k.m('chrome'), [[0.3, 0], [0.28, 0.1], [0.15, 0.2], [0, 0.22]], x, 1.22, 0, { s: [1.1, 1, 0.7], key: 'chafer' }); } else { k.cyl(k.c('#f4f4f0', 'gloss'), 0.35, 0.03, x, 1.05, 0); for (let j = 0; j < 9; j++) k.ball(k.c(r.pick(['#e08a20', '#c02a2a', '#e8d040', '#70a030'])), 0.06, x + r.range(-0.2, 0.2), 1.13 + (j > 6 ? 0.08 : 0), r.range(-0.2, 0.2), null, 8); } }
    for (let i = 0; i < 6; i++) F.plate(k, 2.3, 1.05 + i * 0.015, 0.35);
    k.quad(k.glass(), 5, 0.4, 0, 1.4, 0.4, 0, -0.5);
  });
  for (const x of [-11.8, 11.8]) { k.box(white, 1.1, 0.8, 1.1, x, 0, -1.5, 0.03); G.tree(k, 'fern', x, -1.5, 1.8, { y: 0.3 }); }

  // colonnade and hotel front to the south
  for (const x of [-3.5, 3.5, -10.5, 10.5]) F.put(k, 'column', x, 9.5, 0, { stone: marble }, [0.8, 0.6, 0.8]);
  k.box(white, 30, 0.7, 4.2, 0, 4.8, 11.2, 0.03); k.box(stone, 30.4, 0.3, 4.6, 0, 5.5, 11.2, 0.03);
  k.span(stone, -40, -0.3, 13, 40, 12, 16, 0);
  k.at(0, 0, 13, PI, () => {
    for (let x = -36; x <= 36; x += 6) F.archway(k, white, 3.4, 4.2, x, 0, { t: 0.35, d: 0.3, fill: Math.abs(x) < 13 ? k.glow('#e8c898', 0.7) : k.c('#3a4048', 'gloss') });
    k.glazing(3.2, 2.6, 0, 0, 0.06, { n: 4, frame: k.m('brass'), glass: false });
    F.sign(k, 'CAFÉ AUGUSTA', 5, 0.5, 0, 5.15, 4.12, { bg: null, fg: '#a8803a', f: SERIF });
    for (let x = -36; x <= 36; x += 4) k.quad(k.c('#3a4650', 'gloss'), 1.8, 2.4, x, 7.5, 0.03);
  });
  for (const s of [-1, 1]) { F.hedge(k, s * 13.8, -3, s * 13.8, 9, 1.3, 0.8); k.span(stone, s * 13.3, -0.3, -3.4, s * 14.3, 0.3, 9, 0.02); }

  // loungers, cabanas, palms
  const lng = { linen: k.c('#f4f0e8', 'cloth') };
  for (let x = -12; x <= 12; x += 1.6) { if (Math.abs(x) < 2) continue; k.rep('lng', () => F.put(k, 'lounger', 0, 0, 0, lng), x, -0.3, -6.4, PI); k.rep('lng', () => F.put(k, 'lounger', 0, 0, 0, lng), x, -0.3, -28.5, 0); }
  for (let z = -24; z <= -11; z += 1.8) for (const s of [-1, 1]) k.rep('lng', () => F.put(k, 'lounger', 0, 0, 0, lng), s * 16.5, -0.3, z, -s * PI / 2);
  for (let x = -11; x <= 11; x += 4.4) k.rep('umb', () => F.put(k, 'umbrella', 0, 0, 0, umb2, 1.1), x, -0.3, -29.8);
  const cabana = (x, z, ry) => k.at(x, -0.3, z, ry, () => {
    for (const a of [-1.6, 1.6]) for (const b of [-1.4, 1.4]) k.box(white, 0.15, 2.8, 0.15, a, 0, b);
    k.box(white, 3.6, 0.3, 3.2, 0, 2.8, 0); k.cyl(k.c('#f4f0e8', 'cloth'), 2.5, 0.9, 0, 3.1, 0, { r2: 0.1, seg: 4, ry: PI / 4 });
    k.box(k.c('#a02a30', 'cloth'), 3.3, 2.8, 0.05, 0, 0, -1.4, 0);
    for (const s of [-1, 1]) { k.drape(k.c('#f4f0e8', 'cloth'), 0.9, 2.8, s * 1.15, 0, 1.4, { tie: 0.6, side: s }); k.drape(k.c('#f4f0e8', 'cloth'), 2.8, 2.8, s * 1.6, 0, 0, { ry: PI / 2 }); }
    k.soft(k.c('#e8e0d0', 'cloth'), 2.2, 0.5, 1.8, 0, 0, -0.3, 0.1);
  });
  for (let x = -15; x <= 15; x += 5) cabana(x, -34, 0);
  for (let z = -24; z <= -12; z += 6) for (const s of [-1, 1]) cabana(s * 21, z, -s * PI / 2);
  for (let i = 0; i < 22; i++) { const a = -1.9 + i / 21 * 3.8, d = 27 + r() * 10; G.many(k, i % 3 ? 'palm' : 'palm2', Math.sin(a) * d, -0.3, -12 - Math.cos(a) * d * 1.05, r.range(0.9, 1.3)); }
  for (const [x, z] of [[-16, -5], [16, -5], [-17, 3], [17, 4]]) G.tree(k, 'palm', x, z, 1.1, { y: -0.3 });
  F.hedge(k, -30, -38, 30, -38, 2.5, 1.5);
  for (let x = -28; x <= 28; x += 4) G.many(k, 'bush', x, -0.3, -36.5, 1.6);
  // the hotel's own towers wrap the garden
  tower(k, 0, -110, 160, 26, 100, 'cream', { shape: 'curve', ry: PI });
  tower(k, -110, -20, 100, 24, 80, 'white', { ry: PI / 2 + 0.2 }); tower(k, 115, -30, 100, 24, 90, 'sand', { ry: -PI / 2 - 0.2 });
  tower(k, 0, 70, 120, 24, 90, 'cream');
  k.crowd(20, { kind: 'tourist', area: [-13, -8.4, 13, -7.7], y: -0.3, seed: 3 }); k.crowd(14, { kind: 'tourist', area: [-13, -27.4, 13, -26.7], y: -0.3, seed: 4 });
  return { env: { sun: { az: 300, el: 48 }, shadowRange: 45, looks: { vegas_day: { sky: 'clear', sat: 1.0, exposure: -0.15, fog: { density: 0.0006 } } } } };
});
