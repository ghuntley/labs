// Lift car x -1.3..1.3, z -1.2..1.2. Doors on the north side open onto a landing.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import { liftdoors } from '../arch/models.js';

export const build = place(async (k, { V }) => {
  const cream = k.m('leather', '#c8b088', { rough: 0.5 }), wood = k.m('wood_dark', '#2a1a12'), brass = k.m('brass'), gold = k.m('gold', '#c8a060', { rough: 0.45 });
  k.floor(k.m('marble_floor', '#b8a890', { rough: 0.15 }), -1.3, -1.4, 1.3, 1.2);
  k.floor(k.m('marble_dark'), -0.7, -0.6, 0.7, 0.6, 0.003); k.floor(k.m('marble', '#d8ccb8'), -0.62, -0.52, 0.62, 0.52, 0.005);
  const weave = k.atlas.cell('weave', 256, 256, (c, w, h, r) => { c.fillStyle = '#8a6a38'; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) { const v = 120 + r() * 100 | 0; c.fillStyle = `rgb(${v},${v * 0.8 | 0},${v * 0.45 | 0})`; (i + j) % 2 ? c.fillRect(i * 8, j * 8 + 1, 8, 6) : c.fillRect(i * 8 + 1, j * 8, 6, 8); } });
  k.room(wood, -1.3, -1.2, 1.3, 1.2, 2.7, { doors: [{ side: 'n', at: 0, w: 1.4, h: 2.2 }], frame: brass, t: 0.1, ceil: k.m('plaster', '#e8e0d0') });
  const side = (w, back) => {
    const n = 3, pw = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const x = -w / 2 + pw * (i + 0.5), y = [0.15, 1.0, 1.8][j], h = [0.8, 0.75, 0.7][j];
      if (back && j > 0) k.pic(weave, pw - 0.06, h, x, y + h / 2, 0.012, 0, { glow: 0.25 }); else k.soft(cream, pw - 0.06, h, 0.04, x, y, 0.02, 0.015);
    }
    k.rod(brass, [-w / 2 + 0.1, 0.97, 0.09], [w / 2 - 0.1, 0.97, 0.09], 0.02, 8);
    for (const s of [-1, 1]) k.rod(brass, [s * (w / 2 - 0.2), 0.97, 0], [s * (w / 2 - 0.2), 0.97, 0.09], 0.012);
  };
  k.on('s', 1.2, 0, () => side(2.6, true)); k.on('w', -1.3, 0, () => side(2.4)); k.on('e', 1.3, 0, () => side(2.4));
  // button panel
  k.on('n', -1.2, 1.0, () => {
    k.box(brass, 0.3, 1.0, 0.02, 0, 0.8, 0.01, 0.005);
    for (let i = 0; i < 12; i++) k.cyl(i === 7 ? k.glow('#ffb040', 3) : k.m('chrome'), 0.018, 0.012, (i % 2 - 0.5) * 0.1, 1.0 + (i >> 1) * 0.1, 0.02, { rx: Math.PI / 2, seg: 10 });
  });
  k.on('n', -1.2, 0, () => F.sign(k, '▼ 28', 0.4, 0.14, 0, 2.45, 0.03, { bg: '#100800', fg: '#ffa030', lit: 2, px: [160, 56] }));
  // lit ceiling
  k.box(gold, 2.4, 0.04, 2.2, 0, 2.66, 0); k.box(k.glow('#fff0d8', 1.6), 1.8, 0.02, 1.6, 0, 2.645, 0, 0);
  for (let i = -1; i <= 1; i++) k.box(brass, 0.03, 0.03, 1.6, i * 0.45, 2.63, 0, 0);

  // landing
  const wall = k.m('marble', '#d8ccb8');
  k.room(wall, -2.5, -5, 2.5, -1.4, 3, { doors: [{ side: 's', at: 0, w: 1.4, h: 2.2 }], frame: brass, fw: 0.15, t: 0.08, base: wood, crown: k.m('plaster'), floor: k.m('carpet_casino', '#6a2a24'), ceil: k.m('plaster') });
  k.on('n', -5, 0, () => { F.picture(k, k.atlas.art(0, 'mural'), 2.2, 1.3, 0, 1.7); F.sconce(k, -1.7, 1.9); F.sconce(k, 1.7, 1.9); });
  k.on('w', -2.5, -3.2, () => F.wallDoor(k, 0, { double: true, w: 1.6 })); F.put(k, 'topiary', 2.0, -4.5, 0, {}, 0.9);
  F.downlight(k, 0, 3, -3.2);
  k.light([0, 2.4, 0], '#ffe8c8', 5, 6, { pri: 10 }); k.light([0, 2.6, -3.2], '#ffd8a8', 7, 7);
  return { things: { doors: liftdoors(V, { size: [1.4, 2.2] }) }, env: { sun: false } };
});
