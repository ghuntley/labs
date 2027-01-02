import { Kit, PI } from './kit.js';
import { KIT, FURN, poolBasin, deckAround, parasol, tree, bush, palm, cypress } from './parts.js';

export async function build(ctx) {
  const k = new Kit(ctx, 31); await k.load(KIT);
  k.env({ sun: { az: 300, el: 35 }, shadowRange: 30 });
  const hole = [-7, -9, 7, -1.5];
  deckAround(k, 'pavers', [-14, -14, 14, 12], hole);
  poolBasin(k, ...hole);
  k.dress({ ...FURN, sidetable: (k, w, h, d) => { FURN.sidetable(k, w, h, d, { lamp: false }); k.cyl(k.m('glass', { color: '#f0c060', opacity: 0.6 }), 0.05, h, 0, 0.04, 0.14); k.box(k.m('fabric', '#e8e0d0'), -0.1, h, 0.05, 0.14, 0.03, 0.2); } });
  parasol(k, 7, 2.8); parasol(k, -4.5, 3, '#c8d8d8');
  // the house behind the loungers
  const wall = k.m('plaster', '#e0d4c0'), trim = k.m('plaster', '#f0e8da'), glass = k.m('lacquer', { color: '#1c2428', rough: 0.08 });
  k.at(0, 0, 9, PI, () => {
    k.box(wall, 0, 0, -4, 30, 7, 8, { b: 0 }); k.trim(trim, 0, 6.6, 0, 30, 'cornice', 0.4, 0.4); k.box('roof_tile', 0, 7.6, -2.5, 31, 0.25, 7, { rx: 0.35, b: 0 });
    for (let x = -12; x <= 12; x += 4) {
      for (const [y, h] of [[0.1, 2.9], [4.2, 1.8]]) { k.box(trim, x, y - 0.1, 0.03, 2.4, h + 0.3, 0.08); k.quad(glass, x, y, 0.08, 2, h); for (let i = -1; i <= 1; i++) k.box('iron', x + i * 0.6, y, 0.1, 0.04, h, 0.03, { b: 0 }); for (let j = 1; j < h / 0.6; j++) k.box('iron', x, y + j * 0.6, 0.1, 2, 0.03, 0.03, { b: 0 }); }
      bush(k, x + 2, 0.7, 1.2);
    }
  });
  k.box('hedge', 0, 0, -14, 30, 3, 1.4, { b: 0 }); for (const s of [-1, 1]) k.box('hedge', s * 14, 0, -2, 1.4, 3, 26, { b: 0 });
  for (let x = -13; x <= 13; x += 2.2) { bush(k, x, -12.8, 1.6); if (Math.round(x) % 2) cypress(k, x, -15, 1.2); }
  for (let z = -11; z < 8; z += 2.5) for (const s of [-1, 1]) bush(k, s * 12.8, z, 1.4);
  for (let i = 0; i < 10; i++) tree(k, -30 + i * 7, -22 - (i % 3) * 4, 1.8);
  for (let i = 0; i < 6; i++) { tree(k, -24 - i * 6, 18 + (i % 2) * 5, 1.8); tree(k, 22 + i * 6, 16 + (i % 2) * 6, 1.8); palm(k, -10 + i * 9, 22, 1.3); }
  for (const [x, z] of [[-9, -1], [9, -1], [-9, -10], [9, -10]]) k.at(x, 0, z, 0, () => FURN.urn(k, 1, 1.4));
  k.flat(() => { k.floor('grass', -200, -200, 200, -14, -0.02); k.floor('grass', -200, 12, 200, 200, -0.02); k.floor('grass', -200, -14, -14, 12, -0.02); k.floor('grass', 14, -14, 200, 12, -0.02); });
  // a drifting float
  const f = k.group(() => k.torus(k.m('plastic', '#f0f0e8'), 0, 0, 0, 0.45, 0.14));
  f.position.set(3, -0.1, -5); k.tick((dt, t) => { f.position.x = 3 + Math.sin(t * 0.2) * 1.5; f.rotation.y = t * 0.1; });
  k.clutter('garden', [-12, -12.5, 12, -11], { count: 30, only: ['blooms', 'grass'] });
  return k.done();
}
