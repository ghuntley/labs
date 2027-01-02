// Hotel corridor, x -1.4..1.4, z -20..20. The villa door is on the east wall at z -8; lifts at the south end.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import * as D from '../arch/dress.js';
import { SERIF, text } from '../arch/art.js';

export const build = place(async (k) => {
  const wall = k.m('wallpaper', '#c8bca4', { wear: 1.5, dirt: 1.2 }), trim = k.m('plaster', '#e6e0d2', { wear: 1.5, dirt: 1 }), wood = k.m('wood_dark', '#3a2216', { wear: 1.4, coat: 0.5 }), ceil = k.m('plaster', '#e0dacc'), brass = k.m('brass', { wear: 1.5 });
  const runner = k.atlas.cell('runner', 128, 256, (c, w, h) => {
    c.fillStyle = '#4a3a2c'; c.fillRect(0, 0, w, h); c.fillStyle = '#b89a68'; c.fillRect(8, 0, 5, h); c.fillRect(w - 13, 0, 5, h);
    c.strokeStyle = '#a88858'; c.lineWidth = 5; for (let y = 0; y <= h; y += 64) { c.beginPath(); c.arc(w / 2, y, 34, 0, 7); c.stroke(); c.beginPath(); c.moveTo(w / 2, y - 20); c.lineTo(w / 2 + 20, y); c.lineTo(w / 2, y + 20); c.lineTo(w / 2 - 20, y); c.closePath(); c.stroke(); }
  });
  k.room(wall, -1.4, -20, 1.4, 20, 3, { ceil, floor: k.m('carpet', '#6a5844', { wear: 1.5, dirt: 1.2 }),
    each: (k, len) => {
      // leave the villa doorway (east wall, z -8) and the lift opening clear
      const o = k.world(0, 0, 0), gap = len < 5 ? (o[2] > 0 ? [0.5, 2.3] : null) : o[0] > 0 ? [11, 13] : null;
      for (const [a, b] of gap ? [[0, gap[0]], [gap[1], len]] : [[0, len]]) { D.trimRun(k, a, b, 3, { m: trim, base: wood, dado: k.m('plaster', '#d2c8b6', { wear: 1.4, dirt: 1.2 }), dh: 0.9, pw: 1.0, picture: 2.55 }); D.wearWall(k, a, b, 2.85, 1.1, 0.035); }
    } });
  for (let z = -19; z < 20; z += 2) k.pic(runner, 1.3, 2.0, 0, 0.006, z, 0, { rx: -Math.PI / 2 });
  D.wearFloor(k, -1.4, -20, 1.4, 20, 1.2, { max: 36 });
  // polished stone at the lift lobby
  k.mirror(() => k.floor(k.m('marble_floor', '#c8bca8', { rough: 0.12 }), -1.4, 17.6, 1.4, 20, 0.012), { normal: [0, 1, 0], strength: 0.8 });
  k.box(brass, 2.8, 0.016, 0.04, 0, 0, 17.6, 0);
  // ceiling beams, coffer trim and downlights
  for (let z = -18; z <= 18; z += 4) {
    k.box(trim, 2.8, 0.2, 0.3, 0, 2.8, z, 0.02); k.box(trim, 2.8, 0.05, 0.4, 0, 2.95, z, 0.01);
    for (const s of [-1, 1]) k.on(s < 0 ? 'w' : 'e', s * 1.4, z, () => D.pilaster(k, trim, 0, 2.95, 0.26, 0.05));
    F.downlight(k, 0, 3, z + 2); k.atlas.halo(0, 0.015, z + 2, 2.6, 2.6, '#ffd8a8', 0.18);
    if (!k.lite) k.at(0, 2.995, z + 2, 0, () => D.surround(k, trim, 0, -1.5, 1.8, 3, 0.05, 0.03), 1, Math.PI / 2);
    if (z % 8 === 2 || z % 8 === -6) D.diffuser(k, 0.6, 3, z + 3, 0.4); else D.smoke(k, -0.6, 3, z + 1.2);
    D.sprinkler(k, 0.5, 3, z + 1);
  }
  D.domeCam(k, 0.9, 3, 18.8); D.domeCam(k, -0.9, 3, -18.8);
  const hanger = k.atlas.cell('dnd', 48, 128, (c, w, h) => { c.fillStyle = '#8a1a20'; c.fillRect(0, 0, w, h); c.fillStyle = '#222'; c.beginPath(); c.arc(w / 2, 18, 9, 0, 7); c.fill(); text(c, 'DO NOT', w / 2, 56, 11, '#f0d8a0'); text(c, 'DISTURB', w / 2, 72, 10, '#f0d8a0'); });
  let n = 2801, i = 0;
  for (let z = -16; z <= 16; z += 4) for (const s of ['w', 'e']) {
    const x = s === 'w' ? -1.4 : 1.4, hero = s === 'e' && z === -8; i++;
    k.on(s, x, z, () => {
      if (hero) {
        k.frame(wood, 0, 0, 1.8, 2.5, { d: 0.05, w: 0.14 }); k.quad(k.c('#120c08', 'matte'), 1.8, 2.5, 0, 0, 0.005);
        D.mould(k, wood, -1.15, 1.15, 2.64, { kind: 'cornice', d: 0.12, h: 0.14 });
        F.sign(k, '2806', 0.34, 0.14, 1.4, 1.6, 0.06, { bg: '#2a2018', fg: '#e0c080', f: SERIF, px: [128, 56], back: brass });
        D.plaque(k, 'IMPERIAL VILLA', 0.5, 0.1, 1.4, 1.42, { f: SERIF });
        for (const q of [-1.4, 1.4]) F.sconce(k, q, 2.05);
      } else if ((z / 4 + (s === 'w' ? 1 : 0)) % 2 === 0) {
        k.at(0, 0, 0.03, 0, () => {
          F.wallDoor(k, 0, { m: wood, frame: trim, w: 1.05, h: 2.25, num: String(n++), fw: 0.11 });
          D.mould(k, trim, -0.7, 0.7, 2.36, { kind: 'cornice', d: 0.08, h: 0.1 });
          k.cyl(brass, 0.012, 0.01, 0, 1.6, 0.06, { rx: Math.PI / 2, seg: 6 }); k.box(brass, 0.95, 0.18, 0.01, 0, 0.03, 0.06, 0);
          k.box(k.c('#1a1a1a', 'gloss'), 0.06, 0.1, 0.02, 0.44, 1.15, 0.065, 0);
          if (i % 3 === 0) k.pic(hanger, 0.09, 0.24, 0.4, 0.9, 0.12, 0, { rz: 0.06 });
        });
        k.wdecal('scuff', 0.9, 0.5, { size: 0.7, opacity: 0.5 }, 0.04);
        if (i % 4 === 1) { // a breakfast tray left outside
          k.at(-1.15, 0, 0.2, 0, () => { D.tray(k, 0, 0, 0, 0.5, 0.34); k.lathe(k.c('#c8ccd0', 'metal'), [[0.12, 0], [0.11, 0.06], [0.05, 0.11], [0, 0.12]], -0.08, 0.01, 0, { key: 'cloche', seg: 12 }); F.mug(k, 0.14, 0.01, 0.05); D.drink(k, 0.15, 0.01, -0.08, '#f0a020', { straw: false }); });
        } else if (i % 4 === 3) k.box(k.c('#d8d4c8', 'matte'), 0.3, 0.03, 0.22, -0.2, 0.012, 0.25, { ry: 0.3, b: 0 });
      } else if (s === 'w' && (z === 0 || z === 8)) {
        F.mirror(k, 0.9, 1.0, 0, 1.75, { frame: brass });
      } else if (i % 5 === 0) {
        D.gallery(k, 0, 1.7, 1.8, { frame: brass, i, kind: 'land' });
      } else {
        k.at(0, 0, 0, 0, () => D.surround(k, trim, 0, 1.15, 1.8, 1.2, 0.03, 0.02));
        F.picture(k, k.atlas.art(Math.abs(z / 4) | 0, z % 8 ? 'land' : 'abstract'), 1.0, 0.7, 0, 1.75, { mat: true });
        k.box(brass, 0.4, 0.04, 0.1, 0, 2.22, 0.1, 0.01); k.atlas.halo(0, 1.9, 0.05, 1.2, 0.8, '#ffd8a0', 0.2, 0, 0, 13);
      }
      if (!hero) F.sconce(k, 1.5, 1.9);
    });
  }
  // console with flowers in the middle, kept shallow
  for (const z of [0, 8]) k.on('w', -1.4, z, () => { k.box(wood, 1.0, 0.05, 0.26, 0, 0.8, 0.15); k.box(k.m('marble', '#e0d8c8', { rough: 0.1 }), 1.04, 0.025, 0.28, 0, 0.85, 0.15, 0.005); for (const s of [-0.45, 0.45]) k.box(brass, 0.04, 0.8, 0.04, s, 0, 0.24); F.on(k, 'flowers', -0.15, 0.875, 0.15, 0, { petal: k.c('#f0c020', 'leaf'), petal2: k.c('#e05020', 'leaf') }, 0.8); D.magazine(k, 0.3, 0.875, 0.15, 1.4); });
  // wayfinding and safety fittings
  for (const [s, z, t] of [['e', 18.9, '← 2801–2820\nVILLAS'], ['w', 18.9, '2821–2840 →\nICE · STAIRS'], ['w', -18.9, '← LIFTS']]) k.on(s, s === 'w' ? -1.4 : 1.4, z, () => D.plaque(k, t, 0.5, t.includes('\n') ? 0.24 : 0.14, 0, 1.6, { f: SERIF, back: brass, z: 0.06 }));
  k.on('e', 1.4, -18.9, () => { D.extinguisherCab(k, 0, 0.95); D.alarm(k, 0.4); }, 0.03);
  k.on('e', 1.4, 13.25, () => { k.pic(D.cell(k, 'evac'), 0.4, 0.3, 0, 1.55, 0.01); D.strobe(k, 0, 2.3); D.thermostat(k, 0, 1.15); });
  for (const z of [-12.8, 12.8]) D.hangSign(k, z < 0 ? 'EXIT →' : '← LIFTS', 0.8, 0.2, 0, 2.62, z, 0, { bg: '#2a2018', fg: '#e8c878', f: SERIF, ceil: 3, lit: 0.5 });
  // service door at the north end
  k.on('n', -20, 0, () => { F.wallDoor(k, 0, { m: k.m('painted_metal', '#6a6e70', { wear: 1.8, dirt: 1.4 }), frame: trim, panels: false, handle: k.m('steel') }); F.sign(k, 'STAFF ONLY', 0.6, 0.18, 0, 1.6, 0.08, { bg: '#f0f0f0', fg: '#c01818', px: [256, 76], weight: 900 }); D.exitSign(k, 0, 2.55, 0.08); k.box(k.m('steel'), 0.8, 0.05, 0.06, 0, 1.0, 0.1, 0); D.plaque(k, 'FLOOR 28', 0.4, 0.4, 0.95, 1.5, { bg: '#1a5a3a', fg: '#ffffff' }); }, 0.03);
  k.on('s', 20, 0, () => {
    k.quad(k.m('marble_dark'), 2.8, 3, 0, 0, 0.045); k.at(0, 0, 0.05, 0, () => {
      k.frame(brass, 0, 0, 1.5, 2.35, { d: 0.05, w: 0.15 }); k.quad(k.c('#3a2c1c', 'matte'), 1.5, 2.35, 0, 0, 0.005);
      F.sign(k, '▲ 28', 0.5, 0.16, 0, 2.68, 0.06, { bg: '#100800', fg: '#ffa030', lit: 2, px: [192, 64], back: brass });
      k.box(brass, 0.12, 0.3, 0.02, 1.12, 1.05, 0.01, 0.005); for (const y of [1.14, 1.26]) k.cyl(k.glow('#ffd090', 1.5), 0.025, 0.015, 1.12, y, 0.02, { rx: Math.PI / 2, seg: 10 });
      D.plaque(k, 'IN FIRE\nUSE STAIRS', 0.3, 0.18, -1.12, 1.5, { bg: '#a01a1a', fg: '#ffffff' });
    });
  });
  for (const z of [-15, -8, 0, 8, 16]) k.light([0, 2.6, z], '#ffdcb0', 7, 10, { pri: z === -8 ? 20 : 5 });
  return { env: { sun: false, ceiling: 3, wear: 1.3, reflect: 1.2, contrast: 1.14 } };
});
