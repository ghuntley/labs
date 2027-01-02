// The Palace forecourt: porte-cochère over the drive at z 3, doors north, the emperor on his plinth to the south-east.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import { skyline, tower, carProxy } from '../arch/city.js';
import { SERIF } from '../arch/art.js';

const PI = Math.PI;

export const build = place(async (k, { variant, def }) => {
  const night = k.night, eve = k.dusk || night, r = k.rand, hasMattress = variant === 'mattress' || def.env?.mattress;
  const white = k.m('limestone', '#ece6da', { dirt: 0.2 }), trim = k.m('plaster', '#f0ece4'), marble = k.m('marble', '#eeeae2'), gold = k.m('gold');
  const gilt = k.m('gold', '#c8a050', { rough: 0.4 }), warm = k.glow('#ffd8a0', eve ? 2.4 : 1.0);

  // ground
  k.floor(k.m('asphalt', '#55565a', { wear: 0.4 }), -120, -10, 120, 60, -0.01);
  k.floor(k.m('pavers', '#8a8680', { scale: 1.5 }), -40, -1.5, 40, 9, 0.0);
  k.floor(k.m('marble_floor', '#cfc6b8'), -40, -10, 40, -1.5, 0.02);
  k.box(k.m('granite', '#8a8680'), 80, 0.03, 0.3, 0, 0, -1.5, 0);
  if (!k.lite) for (let x = -38; x < 40; x += 4) k.floor(k.c('#b8b0a4', 'matte'), x, -1.3, x + 0.12, 9, 0.004);
  // garden south of the drive
  k.floor(k.m('grass', '#5a7a34'), -40, 10, 40, 40, 0.01); k.box(trim, 80, 0.12, 0.3, 0, 0, 10, 0.02);
  k.floor(k.m('pavers', '#c8b8a0'), 0, 10, 5, 34, 0.02);
  k.lathe(k.m('pavers', '#c8b8a0'), [[7, 0.025], [0, 0.025]], 14, 0, 22, { seg: 40 }); k.lathe(k.m('pavers', '#c8b8a0'), [[9, 0.025], [0, 0.025]], -20, 0, 22, { seg: 40 });
  k.at(8, 0, 15, 0.9, () => k.floor(k.m('pavers', '#c8b8a0'), -1.5, -6, 1.5, 6, 0.022));

  // facade
  k.span(white, -60, 0, -14, 60, 12, -10, 0);
  k.box(trim, 122, 1.0, 5, 0, 12, -12, 0.05); k.box(trim, 121, 0.4, 4.6, 0, 11.4, -12, 0.03);
  F.balustrade(k, -40, -10.2, 40, -10.2, 13, { m: trim, gap: 0.7 });
  k.on('n', -10, 0, () => {
    for (let x = -36; x <= 36; x += 6) {
      const main = Math.abs(x) < 7;
      F.archway(k, trim, main ? 3.6 : 3, main ? 6 : 5.2, x, 0, { t: 0.4, d: 0.35, fill: gilt });
      if (main) { k.glazing(3.4, 3.2, x, 0, 0.05, { n: 4, rows: 1, frame: gold, glass: k.glow('#ffcf90', eve ? 1.4 : 0.7) }); k.box(gold, 3.6, 0.2, 0.1, x, 3.2, 0.06); }
      else { k.box(marble, 0.9, 1.1, 0.6, x, 0, 0.35, 0.03); if (Math.abs(x) < (k.lo ? 13 : 25)) F.put(k, (x / 6) % 2 ? 'muse' : 'emperor', x, 0.4, 0, { stone: marble }, 1.25, 1.1); else F.put(k, 'urn', x, 0.4, 0, { stone: marble }, 1.3, 1.1); if (eve) k.atlas.halo(x, 2.5, 0.04, 3.5, 5, '#ffc070', 0.5, 0, 0); }
      k.box(trim, 0.9, 11.4, 0.3, x + 3, 0, 0.15, 0.03);
    }
    for (let x = -33; x <= 33; x += 6) if (Math.abs(x) > 26) { k.box(k.c('#2a3440', 'gloss'), 1.8, 2.6, 0.05, x + 3 - 3, 7.6, 0.02, 0); }
  });
  // towers rising behind
  tower(k, 0, -60, 150, 26, 110, 'cream', { shape: 'curve', ry: PI, neon: '#ffd890' });
  tower(k, -95, -40, 80, 24, 90, 'white', { ry: 0.5, neon: '#ffd890', strips: true }); tower(k, 100, -45, 80, 24, 100, 'sand', { ry: -0.5, neon: '#ffd890' });
  k.box(white, 120, 14, 40, 0, 0, -34, 0);
  k.pic(k.atlas.sign('THE PALACE', { w: 768, h: 128, bg: null, fg: '#e8b850', f: SERIF, glow: '#ffb030' }), 60, 10, 0, 118, -58, 0, { glow: eve ? 3 : 0.4 });

  // porte-cochère: stepped canopy with a bowed front
  const CY = 7.2, edge = x => 8.5 + 3 * Math.cos(x / 28 * PI / 2);
  const outline = (inset) => { const p = [[-28 + inset, -10], [28 - inset, -10]]; for (let i = 0; i <= 16; i++) { const x = 28 - inset - (56 - inset * 2) * i / 16; p.push([x, edge(x) - inset]); } return p; };
  k.slab(trim, outline(0), 1.0, CY); k.slab(white, outline(0.6), 0.5, CY + 1.0); k.slab(trim, outline(-0.25), 0.25, CY + 0.9);
  k.slab(trim, outline(1.2), 0.3, CY - 0.3); k.slab(white, outline(2.4), 0.3, CY - 0.6);
  for (let x = -24; x <= 24; x += 4) for (let z = -7; z <= 6; z += 3.25) { k.box(warm, 2.6, 0.03, 0.5, x, CY - 0.63, z, 0); if (!k.lo) k.box(gilt, 2.8, 0.02, 0.7, x, CY - 0.615, z, 0); }
  if (eve) { const p = outline(-0.05).slice(2); k.tube(k.glow('#ffd890', 3), p.map(([x, z]) => [x, CY + 0.5, z]), 0.08, { seg: 4 }); }
  k.at(0, 0, edge(0) + 0.05, 0, () => F.sign(k, 'THE PALACE', 9, 0.9, 0, CY + 0.48, 0.02, { bg: null, fg: '#c89838', f: SERIF, lit: eve ? 2 : 0.2, px: [768, 80] }));
  for (const x of [-24, -12, 12, 24]) { F.put(k, 'column', x, -1, 0, { stone: marble }, [1.4, (CY - 0.6) / 8, 1.4]); k.ao(x, -1, 2, 2, 0.5); }
  for (const x of [-26, 26]) F.put(k, 'column', x, 8.6, 0, { stone: marble }, [1.2, CY / 8, 1.2]);

  // valet stand and benches
  F.put(k, 'podium', -4, -3, 0, { wood: k.m('wood_dark', '#3a1a14') }, [1.3, 1.05, 1.2]);
  k.at(-4, 0, -2.62, 0, () => F.sign(k, 'VALET', 0.7, 0.22, 0, 0.62, 0.03, { bg: '#2a1410', fg: '#e8c878', f: SERIF, px: [192, 64] }));
  for (const x of [-9, 8]) { k.box(marble, 2.2, 0.12, 0.6, x, 0.38, -6.6, 0.03); for (const s of [-0.8, 0.8]) k.box(marble, 0.25, 0.38, 0.5, x + s, 0, -6.6, 0.03); }
  for (const x of [-15, -3.2, 3.2, 15, 21, -21]) if (Math.abs(x) > 4) F.put(k, 'topiary', x, -9.2, 0, { stone: marble }, 1.2);
  // brass stanchions
  for (let i = 0; i < 5; i++) { const x = 14 + i * 2; k.cyl(gold, 0.03, 0.95, x, 0, -4); k.cyl(gold, 0.16, 0.04, x, 0, -4); k.ball(gold, 0.05, x, 0.97, -4); if (i < 4) k.tube(k.c('#8a1020', 'cloth'), [[x, 0.9, -4], [x + 1, 0.7, -4], [x + 2, 0.9, -4]], 0.02, { smooth: 6 }); }
  k.prop('luggage_cart', 6, 0, -8.8, 0.3, { size: [0.65, 1.9, 1.15] });

  // the emperor on his plinth
  const S = 3.0, top = 2.6, FACE = -PI + 0.75;
  k.at(14, 0, 22, FACE, () => {
    k.lathe(marble, [[3, 0], [3, 0.3], [2.6, 0.35], [2.6, 0.6], [2.0, 0.7], [1.7, 0.9], [1.6, 2.2], [1.9, 2.4], [1.9, top], [0, top]], 0, 0, 0, { seg: 8, crease: 0.9 });
    F.put(k, 'emperor', 0, 0, 0, { stone: marble }, S, top);
    if (eve) for (let i = 0; i < 4; i++) k.light([Math.sin(i * 1.57) * 3.5, 0.5, Math.cos(i * 1.57) * 3.5], '#ffe0b0', 20, 14, { at: [0, 6, 0], angle: 0.5, pri: i ? 1 : 15 });
  });
  // where the raised hand ends up
  const hand = (() => { const a = FACE, lx = -0.43 * S, lz = 0.15 * S; return [14 + lx * Math.cos(a) + lz * Math.sin(a), top + (0.12 + 1.92) * S, 22 - lx * Math.sin(a) + lz * Math.cos(a)]; })();
  let mattress = null, lift = 0, liftTo = 0;
  if (hasMattress) {
    mattress = k.object(() => {
      k.soft(k.m('linen', '#f0ece4', { dirt: 0.3 }), 2.0, 0.32, 2.3, 0, -0.16, 0, 0.1); k.soft(k.c('#c8b8d8', 'cloth'), 2.04, 0.1, 0.8, 0, 0.1, 0.6, 0.04);
      for (const y of [-0.13, 0.12]) k.box(k.c('#b8a888', 'cloth'), 2.02, 0.02, 2.32, 0, y, 0, 0);
      k.grid(k.c('#f8f8f8', 'cloth'), 8, 8, (u, v) => [0.6 + u * 0.5 + Math.sin(v * 9) * 0.05 * v, 0.17 - v * v * 1.6, -0.8 + u * 1.4 + Math.sin(u * 12) * 0.06], 1, 1);
    });
    k.add(mattress);
    const pose = () => { mattress.position.set(hand[0] + 0.2 + lift * 1.5, hand[1] - 0.2 + lift * 2.2, hand[2] - 0.2); mattress.rotation.set(-0.5 + lift * 0.3, 0.5 + lift * 0.5, 0.25 - lift * 0.2); };
    pose(); k.tick(dt => { if (lift !== liftTo) { lift += Math.sign(liftTo - lift) * Math.min(Math.abs(liftTo - lift), dt * 0.25); pose(); } });
    k.cues.lift = v => { liftTo = v; if (!v) { lift = 0; pose(); } };
  }

  // fountain basin
  k.at(-20, 0, 22, 0, () => {
    k.lathe(marble, [[6, 0], [6.1, 0.6], [6.2, 0.7], [5.6, 0.7], [5.6, 0.2], [0, 0.2]], 0, 0, 0, { seg: 48 });
    k.cyl(k.m('water', '#3a90b0'), 5.6, 0.02, 0, 0.5, 0, { seg: 40 });
    k.lathe(marble, [[1.2, 0.2], [0.8, 1.5], [2.4, 2.2], [2.4, 2.4], [0.5, 2.4], [0.4, 3.4], [1.3, 3.9], [1.3, 4.05], [0, 4.05]], 0, 0, 0, { seg: 24 });
    F.put(k, 'muse', 0, 0, 0.5, { stone: marble }, 1.3, 4.05);
    if (!k.lite) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, c = Math.cos(a), s = Math.sin(a); k.tube(k.glass('#e0f4ff', 0.35), [[s * 5, 0.5, c * 5], [s * 4.2, 2.6, c * 4.2], [s * 3, 2.8, c * 3], [s * 2.2, 2.3, c * 2.2]], 0.06, { smooth: 8, seg: 4 }); }
  });
  // planting
  F.hedge(k, -15, 34, 15, 34, 0.9, 1.6);
  for (let i = 0; i < 16; i++) { const x = -60 + i * 8 + r(); if (x > 4 && x < 44) continue; F.put(k, 'cypress', x, 37 + r() * 3, r() * 6, { leaf: k.c('#2e4a24', 'leaf') }, r.range(1.1, 1.6)); }
  for (const [x, z] of [[-8, 14], [-6, 28], [32, 13], [34, 28], [-32, 14], [-34, 30], [4, 31], [-12, 31]]) F.put(k, 'palm', x, z, r() * 6, {}, r.range(0.9, 1.2));
  for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; if (Math.abs(Math.sin(a / 2 + 0.6)) < 0.2) continue; k.piece('bush', 14 + Math.sin(a) * 3.6, 0, 22 + Math.cos(a) * 3.6, a, {}, 0.8); }
  for (const x of [-30, -10, 20, 34]) F.put(k, 'postlamp', x, 11, 0, { shade: k.glow('#ffe0b0', eve ? 3 : 0.5) });
  // parked cars along the far ends of the drive
  for (const [x, z, c] of [[-30, 7.5, '#e8e8e8'], [-22, 7.6, '#1a1a1e'], [32, 7.6, '#b0b4b8'], [44, 4, '#7a1a1a'], [-46, 3, '#d8a020']]) carProxy(k, x, z, PI / 2, c);
  for (let i = 0; i < 8; i++) k.decal('oil', [r.range(-30, 30), 0.005, r.range(1, 7)], [0, 1, 0], { size: r.range(0.8, 1.8), opacity: 0.35 });

  skyline(k, { y: -0.3, x: 0, z: 0, seed: 5, near: 260, clear: 200, lx: 160, lz: 420, heroes: [[-160, 260, 90, 24, 110, 'gold', 'curve'], [60, 330, 80, 24, 130, 'white', 'y'], [280, 200, 90, 24, 100, 'blue', 'slab'], [-300, 120, 80, 24, 120, 'bronze', 'slab'], [260, -200, 80, 24, 120, 'rose', 'curve']] });

  if (eve) { for (const x of [-16, 0, 16]) k.light([x, 6, 1], '#ffd098', 60, 24, { pri: 50 }); k.light([0, 3, -8], '#ffc080', 20, 12); }
  else k.light([0, 6, 0], '#fff0e0', 25, 26);
  k.crowd(16, { kind: 'tourist', area: [-30, -9, 30, -5], seed: 7 });
  return {
    env: { shadowRange: 60, looks: { vegas_day: { sky: 'clear', skySat: 1.1, sat: 0.98, fog: { density: 0.0006 } } } },
  };
});
