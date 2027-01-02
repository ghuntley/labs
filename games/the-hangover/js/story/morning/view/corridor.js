// Hotel corridor, x -1.4..1.4, z -20..20. The villa door is on the east wall at z -8; lifts at the south end.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import { SERIF } from '../arch/art.js';

export const build = place(async (k) => {
  const wall = k.m('wallpaper', '#cfc4ae'), trim = k.m('plaster', '#eee8dc'), wood = k.m('wood_dark', '#3a2216'), ceil = k.m('plaster', '#e6e0d4');
  const runner = k.atlas.cell('runner', 128, 256, (c, w, h) => {
    c.fillStyle = '#4a3a2c'; c.fillRect(0, 0, w, h); c.fillStyle = '#b89a68'; c.fillRect(8, 0, 5, h); c.fillRect(w - 13, 0, 5, h);
    c.strokeStyle = '#a88858'; c.lineWidth = 5; for (let y = 0; y <= h; y += 64) { c.beginPath(); c.arc(w / 2, y, 34, 0, 7); c.stroke(); c.beginPath(); c.moveTo(w / 2, y - 20); c.lineTo(w / 2 + 20, y); c.lineTo(w / 2, y + 20); c.lineTo(w / 2 - 20, y); c.closePath(); c.stroke(); }
  });
  k.room(wall, -1.4, -20, 1.4, 20, 3, { base: trim, bh: 0.16, crown: trim, wains: k.m('plaster', '#d8d0c0'), wh: 0.9, rail: trim, pw: 1.2, ceil, floor: k.m('carpet', '#6a5844') });
  for (let z = -19; z < 20; z += 2) k.pic(runner, 1.3, 2.0, 0, 0.006, z, 0, { rx: -Math.PI / 2 });
  // ceiling beams and downlights
  for (let z = -18; z <= 18; z += 4) { k.box(trim, 2.8, 0.18, 0.3, 0, 2.82, z, 0.02); F.downlight(k, 0, 3, z + 2); k.atlas.halo(0, 0.015, z + 2, 2.6, 2.6, '#ffd8a8', 0.18); }
  let n = 2801;
  for (let z = -16; z <= 16; z += 4) for (const s of ['w', 'e']) {
    const x = s === 'w' ? -1.4 : 1.4, hero = s === 'e' && z === -8;
    k.on(s, x, z, () => {
      if (hero) { k.frame(wood, 0, 0, 1.8, 2.5, { d: 0.05, w: 0.14 }); k.quad(k.c('#120c08', 'matte'), 1.8, 2.5, 0, 0, 0.005); F.sign(k, '2806', 0.3, 0.12, 1.3, 1.6, 0.03, { bg: '#2a2018', fg: '#e0c080', f: SERIF, px: [128, 56] }); }
      else if ((z / 4 + (s === 'w' ? 1 : 0)) % 2 === 0) F.wallDoor(k, 0, { m: wood, frame: trim, w: 1.05, h: 2.25, num: String(n++) });
      else { F.picture(k, k.atlas.art(Math.abs(z / 4) | 0, z % 8 ? 'land' : 'abstract'), 1.0, 0.7, 0, 1.65, { mat: true }); }
      F.sconce(k, 2.0, 1.9);
    });
  }
  // console with flowers in the middle, kept shallow
  for (const z of [-2, 10]) k.on('w', -1.4, z, () => { k.box(wood, 1.0, 0.05, 0.3, 0, 0.8, 0.15); for (const s of [-0.45, 0.45]) k.box(wood, 0.05, 0.8, 0.05, s, 0, 0.25); F.on(k, 'flowers', 0, 0.85, 0.15, 0, { petal: k.c('#f0c020', 'leaf'), petal2: k.c('#e05020', 'leaf') }, 1.1); });
  // service door at the north end
  k.on('n', -20, 0, () => { F.wallDoor(k, 0, { m: k.m('painted_metal', '#6a6e70'), frame: trim, panels: false, handle: k.m('steel') }); F.sign(k, 'STAFF ONLY', 0.6, 0.18, 0, 1.6, 0.08, { bg: '#f0f0f0', fg: '#c01818', px: [256, 76], weight: 900 }); F.sign(k, 'EXIT', 0.4, 0.16, 0, 2.55, 0.05, { bg: '#103018', fg: '#50ff80', lit: 2, px: [128, 52] }); });
  k.on('s', 20, 0, () => { k.frame(k.m('brass'), 0, 0, 1.5, 2.35, { d: 0.05, w: 0.15 }); k.quad(k.c('#1a1612', 'matte'), 1.5, 2.35, 0, 0, 0.0); k.box(k.glow('#ffb040', 2), 0.4, 0.1, 0.03, 0, 2.6, 0.03, 0); });
  for (const z of [-15, -8, 0, 8, 16]) k.light([0, 2.6, z], '#ffdcb0', 7, 10, { pri: z === -8 ? 20 : 5 });
  return { env: { sun: false } };
});
