// The hotel roof. Deck x -14..14, z -10..12; the boulevard runs away to the north.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import { skyline, facade } from '../../morning/arch/city.js';

const PI = Math.PI;

// From `medium` up the roof carries authored plant above the modelled city (roof-rich.js).
export const build = place(async (k, ctx) => (k.has('rtu_a') ? (await import('./roof-rich.js')).rich(k, ctx) : lite(k, ctx)), { packMin: 1, packs: ['assets/friday/roof'] });

async function lite(k, { def }) {
  const night = k.night, r = k.rand, Y = -60;
  const deck = k.m('concrete', night ? '#55585e' : '#8e8c88', { wear: 0.5, dirt: 0.6, scale: 1.5 }), wall = k.m('stucco', '#b8a890', { dirt: 0.5, wear: 0.4 }), cap = k.m('concrete', '#c8c0b4', { dirt: 0.4 });
  const metal = k.m('painted_metal', '#a8aca8', { wear: 0.5, dirt: 0.5 }), galv = k.m('steel', '#9a9ea0', { dirt: 0.4 }), rust = k.m('painted_metal', '#8a4a34', { wear: 0.7, dirt: 0.6 });
  const led = k.glow('#50e0ff', 3);

  k.floor(deck, -14.4, -10.4, 14.4, 12.4);
  // membrane seams and walkway pads
  if (!k.lite) { const seam = k.c('#6e6c68', 'matte'); for (let x = -12; x <= 12; x += 3) k.floor(seam, x, -10, x + 0.06, 12, 0.004); }

  // parapet: kept visually low so the skyline reads, with an uplight strip at its foot
  const P = 0.75;
  const parapet = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0);
    k.at(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
      k.box(wall, L, P, 0.4, L / 2, 0, -0.2, 0.01); k.box(cap, L + 0.1, 0.1, 0.55, L / 2, P, -0.2, 0.02);
      k.box(cap, L, 0.12, 0.25, L / 2, 0, 0.12, 0.02);
      if (night) { k.box(led, L, 0.03, 0.04, L / 2, 0.12, 0.2, 0); for (let x = 1.5; x < L; x += 3) { k.atlas.halo(x, 0.02, 1.3, 6, 4.5, '#30c8ff', 0.7); k.atlas.halo(x, 0.45, 0.012, 5, 1.1, '#30c8ff', 0.8, 0, 0); } }
      else k.box(k.c('#d8d8d0', 'gloss'), L, 0.03, 0.04, L / 2, 0.12, 0.2, 0);
    });
  };
  parapet(-14.4, -10, 14.4, -10); parapet(-14, 12.4, -14, -10); parapet(14, -10, 14, 12.4); parapet(14.4, 12, -14.4, 12);
  // the tower below
  k.box(facade(k, 'cream'), 29.2, -Y - 1, 23.2, 0, Y, 1, { b: 0, skip: 'tb' });
  k.box(cap, 30, 1.2, 24, 0, -1.25, 1, 0.05);
  if (night) k.box(k.glow('#ffd890', 2), 30.2, 0.15, 24.2, 0, -1.6, 1, 0);
  // a lower wing to the south and west
  k.box(facade(k, 'cream'), 60, -Y - 14, 24, -20, Y, 40, { b: 0 }); k.box(deck, 60, 0.5, 24, -20, -14, 40, 0);
  for (let i = 0; i < 6; i++) k.box(metal, 4, 2.5, 3, -42 + i * 9, -13.5, 36 + (i % 2) * 6, 0.05);

  // stair house
  k.at(8, 0, 9, 0, () => {
    k.box(rust, 4, 3, 4, 0, 0, 0.02, 0.02); k.box(cap, 4.3, 0.2, 4.3, 0, 3, 0, 0.03);
    k.at(0, 0, -2.0, PI, () => {
      k.frame(galv, 0, 0, 1.2, 2.2, { d: 0.05 });
      k.quad(night ? k.glow('#c89050', 0.5) : k.c('#2a2620', 'matte'), 1.2, 2.2, 0, 0, 0.03);
      F.sign(k, 'ROOF ACCESS', 0.7, 0.2, 1.3, 1.7, 0.06, { bg: '#e8e8e0', fg: '#b02020', px: [256, 72] });
      k.box(galv, 0.3, 0.2, 0.2, 0, 2.5, 0.08); k.box(k.glow('#ffc880', night ? 3 : 0.6), 0.24, 0.06, 0.16, 0, 2.46, 0.08, 0);
      if (night) { k.light([0, 2.4, 0.6], '#ffb870', 8, 9, { pri: 12 }); k.atlas.halo(0, 0.02, 1.2, 4, 3, '#ffa860', 0.4); }
    });
    k.cyl(galv, 0.25, 1.2, 1, 3.2, 0.8); k.cyl(galv, 0.4, 0.2, 1, 4.4, 0.8, { r2: 0.05 });
    k.tube(galv, [[-2.05, 0, 1], [-2.05, 2.6, 1], [-2.05, 2.6, -1.5]], 0.04);
  });

  // air handlers
  const fans = [];
  const hvac = (x, z, w, h, d) => k.at(x, 0, z, 0, () => {
    k.box(k.m('concrete'), w + 0.2, 0.15, d + 0.2, 0, 0, 0); k.box(metal, w, h - 0.15, d, 0, 0.15, 0, 0.03);
    for (const [ry, fw, off] of [[0, w, d / 2], [PI, w, d / 2], [PI / 2, d, w / 2], [-PI / 2, d, w / 2]]) k.at(0, 0, 0, ry, () => {
      F.vent(k, fw * 0.55, h * 0.5, -fw * 0.15, 0.5, off);
      k.box(metal, fw * 0.22, h * 0.6, 0.03, fw * 0.32, 0.4, off + 0.01, 0.01); k.box(k.c('#222222'), 0.03, 0.15, 0.04, fw * 0.25, h * 0.5, off + 0.04, 0);
      if (!k.lite) k.pic(k.atlas.sign('CAUTION', { w: 128, h: 48, bg: '#f0c020', fg: '#111111' }), 0.3, 0.11, fw * 0.32, h * 0.68, off + 0.03);
    });
    const n = Math.max(1, Math.floor(Math.max(w, d) / 1.6));
    for (let i = 0; i < n; i++) {
      const t = (i - (n - 1) / 2) * 1.5, fx = w > d ? t : 0, fz = w > d ? 0 : t;
      k.cyl(galv, 0.62, 0.25, fx, h, fz, { open: true, seg: 20 }); k.cyl(k.c('#151515', 'matte'), 0.6, 0.02, fx, h, fz, { seg: 20 });
      if (k.has('hvacfan')) { const f = k.object(() => k.piece('hvacfan', 0, 0, 0)); f.position.set(...k.world(fx, h + 0.08, fz)); k.add(f); fans.push(f); }
      if (!k.lo) for (let j = -2; j <= 2; j++) k.box(galv, 1.2 - Math.abs(j) * 0.15, 0.01, 0.015, fx, h + 0.25, fz + j * 0.22, 0);
    }
    k.ao(0, 0, w, d, 0.5);
  });
  for (const s of def.solids) if (s.tag === 'hvac') hvac(s.box[0], s.box[2], s.box[3], s.box[4], s.box[5]);
  k.tick(dt => fans.forEach((f, i) => { f.rotation.y += dt * (5 + i); }));
  // ducts and pipes
  k.box(galv, 1, 0.8, 3.5, -8, 0.6, 8.2, 0.03); k.box(galv, 3.2, 0.7, 0.8, -6, 0.5, 8.4, 0.03);
  for (let i = 0; i < 3; i++) { k.tube(i === 1 ? k.m('painted_metal', '#a03020', { wear: 0.5 }) : galv, [[10 + i * 0.3 - 0.3, 0.3, 2], [10 + i * 0.3 - 0.3, 0.3, 4], [12.5, 0.3, 4 + i * 0.3], [12.5, 0.3, 11.8]], 0.07); }
  k.tube(galv, [[-13.5, 0.25, -8], [-13.5, 0.25, 11]], 0.06);
  // the ledge where Alan sets out the glasses
  k.box(metal, 0.5, 1.0, 1.4, 8.5, 0, 0.5, 0.02); k.box(galv, 0.56, 0.05, 1.46, 8.5, 1.0, 0.5, 0.01);
  // vents; the low pipe Alan trips on
  for (const s of def.solids) if (s.tag === 'vent') { const [x, , z, w, h, d] = s.box; k.box(metal, w, h * 0.6, d, x, 0, z, 0.03); k.cyl(galv, w * 0.3, h * 0.3, x, h * 0.6, z); k.cyl(galv, w * 0.48, 0.25, x, h * 0.9, z, { r2: w * 0.2 }); }
  k.tube(galv, [[3.5, 0.08, 4.2], [6.5, 0.08, 1.8]], 0.06);
  // domed skylight in a steel cage
  k.at(-10.5, 0, -5.5, 0, () => {
    k.cyl(cap, 1.6, 0.5, 0, 0, 0, { seg: 8 });
    const prof = Array.from({ length: 7 }, (_, i) => { const t = i / 6 * PI / 2; return [Math.cos(t) * 1.45, 0.5 + Math.sin(t) * 1.1]; });
    k.lathe(night ? k.glow('#ffe8c8', 0.9) : k.m('glass', { color: '#c8d8e0', opacity: 0.6 }), prof, 0, 0, 0, { seg: 8 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; k.tube(k.m('iron'), prof.map(([rr, y]) => [Math.sin(a) * (rr + 0.02), y, Math.cos(a) * (rr + 0.02)]), 0.03, { seg: 4 }); }
    if (night) k.light([0, 2.2, 0], '#ffd8a8', 6, 8);
  });
  // antenna mast with an aircraft light
  k.at(-12.5, 0, 10.5, 0, () => { k.cyl(galv, 0.06, 7, 0, 1.5, 0, { r2: 0.03 }); for (let i = 0; i < 3; i++) k.rod(galv, [0, 7, 0], [Math.sin(i * 2.1) * 1.2, 0, Math.cos(i * 2.1) * 1.2], 0.01, 3); });
  const beacon = k.object(() => k.ball(k.glow('#ff2010', 5), 0.12, 0, 0, 0)); beacon.position.set(-12.5, 8.6, 10.5); k.add(beacon);
  k.tick((dt, t) => { beacon.visible = (t % 2) < 1; });

  for (let i = 0; i < 14; i++) k.decal(i % 3 ? 'stain' : 'crack', [r.range(-12, 12), 0.005, r.range(-9, 11)], [0, 1, 0], { size: r.range(1, 3), turn: r() * 6, opacity: 0.5 });

  skyline(k, { y: Y, x: 20, z: -60, seed: 21, lx: -160, lz: -640, near: 300, count: 110,
    heroes: [[150, -230, 110, 24, 125, 'white', 'curve', -0.6], [-170, -260, 100, 26, 95, 'blue', 'slab', 0.6], [60, -520, 70, 26, 150, 'gold', 'y'], [260, -480, 80, 24, 130, 'cream', 'slab'], [-300, -520, 90, 26, 120, 'rose', 'curve'], [-40, -900, 90, 30, 160, 'bronze', 'slab'], [330, -800, 100, 26, 140, 'silver', 'y']] });
  // neon names on the near towers
  if (!k.lite) {
    const nm = (s, x, y, z, ry, col) => k.pic(k.atlas.sign(s, { w: 512, h: 128, bg: null, fg: col, glow: col, style: 'italic', f: 'Georgia, serif' }), 60, 15, x, y, z, ry, { glow: night ? 2.5 : 0.3 });
    nm('Coralina', -150 + Math.sin(0.6) * 14, Y + 80, -320 + Math.cos(0.6) * 14, 0.6, '#ff4aa0'); nm('Rivage', 170, Y + 138, -290, -0.6, '#ffe0a0');
  }

  if (night) {
    // cyan spill from the parapet strip, a cold edge from the city and one dim warm key from the stair side
    k.light([0, 0.7, -9.2], '#30c0ff', 7, 9, { pri: 20, glow: 0.3 }); k.light([-8, 0.7, -9.2], '#30c0ff', 5, 8, { glow: 0.3 }); k.light([8, 0.7, -9.2], '#30c0ff', 5, 8, { glow: 0.3 });
    k.light([-3.5, 3.2, -11.5], '#50b8ff', 22, 14, { at: [0, 1.4, -6.4], angle: 0.6, penumbra: 0.8, pri: 24, glow: 0, shadow: true });
    k.light([4.5, 3.4, -4.0], '#ffe0c8', 24, 12, { at: [0, 1.4, -6.8], angle: 0.7, penumbra: 0.9, pri: 22, glow: 0, shadow: true });
    k.light([-4.5, 2.6, -3.5], '#80b8e0', 5, 10, { pri: 16, glow: 0, motivate: false });
  }
  return { env: night ? { fog: { density: 0.0006 } } : { sun: { az: 300, el: 40 }, shadowRange: 40 } };
}
