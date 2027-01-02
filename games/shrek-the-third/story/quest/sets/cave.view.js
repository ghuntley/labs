import { Scene, SHARED } from '../kit/scene.js';
import { P } from '../kit/props.js';
import { terrain } from '../kit/land.js';
import { flames, halos, motes, smoke } from '../kit/glow.js';
import { star } from '../kit/geo.js';
import '../kit/things.js';
import { fbm2, smooth } from '../../../core/math.js';
import { ROOMS, inside, H, LAYOUT } from './cave.js';

const COLS = ['#a070ff', '#50d0ff', '#ff80c0', '#70ffa0'];

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 8, kit: { moss: 0.3, grime: 0.6 } }), g = S.geo, r = S.r;
  const B = [-16, -35, 16, 17];
  terrain(S, { bounds: B, res: 110, height: H, layers: [{ id: 'dirt', tint: '#6a5a50' }, { id: 'rock', tint: '#6e6478', tri: true }, { id: 'moss' }],
    splat: (x, z) => { const d = inside(x, z), w = 1 - smooth((d - 0.8) / 1.2), m = smooth(fbm2(x * 0.3, z * 0.3, 2, 5) * 3) * 0.6; return [(1 - w) * (1 - m), w, (1 - w) * m]; } });
  // vaulted ceiling
  const roof = (x, z) => { const d = inside(x, z); return 1.2 + Math.sqrt(Math.max(0, d + 0.8)) * 2.3 + fbm2(x * 0.25, z * 0.25, 3, 9) * 1.8 * smooth(d / 2); };
  const n = S.lod > 0.5 ? 70 : 40;
  g.use('rock', '#625a6c').grid(n, Math.round(n * 1.6), (u, v) => { const x = B[0] + u * (B[2] - B[0]), z = B[1] + v * (B[3] - B[1]); return [x, roof(x, z), z, 0.5 + 0.4 * smooth(inside(x, z) / 5)]; });
  // stalactites and roots
  for (let i = 0; i < 160 * Math.max(0.4, S.lod); i++) {
    const x = r.range(-12, 12), z = r.range(-31, 13); if (inside(x, z) < 0.5) continue; const y = roof(x, z) + 0.3, l = r.range(0.4, 1.8);
    if (i % 5 === 0) g.use('bark', '#5a4636').tube([[x, y, z], [x + 0.3, y - l * 0.6, z], [x - 0.1, y - l * 1.3, z + 0.3]], t => 0.08 * (1 - t) + 0.01, { seg: 5, n: 6 });
    else g.use('rock', '#6e6478').lathe([[0, -l], [l * 0.12, -l * 0.5], [l * 0.25, 0]], x, y, z, { seg: 7, wob: a => Math.sin(a * 3 + i) * 0.2 });
  }
  const glow = [];
  for (const it of LAYOUT.items) g.at(it.x, 0, it.z, it.yaw, () => {
    switch (it.kind) {
      case 'crystal': g.push(0, 0, 0, 0, it.s * 1.6); SHARED.crystal(g, { col: COLS[it.c] }); g.pop(); if (glow.length < 40) glow.push([it.x, 0.6 * it.s, it.z, 1.2 * it.s, COLS[it.c]]); break;
      case 'shroom': for (let k = 0; k < 5; k++) g.at(r.range(-0.6, 0.6), 0, r.range(-0.6, 0.6), () => P.mushroom(g, { s: r.range(1, 3.5) * it.s * 0.8, col: COLS[it.c], glow: 1.3 })); break;
      case 'altar': g.use('rubble', '#7a7080').lathe([[1, 0], [0.9, 0.3], [0.5, 0.5], [0.45, 0.9], [0.8, 1.05], [0.8, 1.15], [0, 1.15]], 0, 0, 0, { seg: 12 }); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.at(Math.sin(a) * 1.5, 0, Math.cos(a) * 1.5, () => P.candles(g, { n: 3, light: false })); } break;
      case 'bed': g.use('wood').box(1.4, 0.4, 2.4); g.box(1.5, 1.1, 0.1, 0, 0, -1.2); g.use('cloth1', '#e0d4b8').box(1.3, 0.2, 2.3, 0, 0.4, 0, { bev: 0.08 }); g.use('cloth1', '#5a4a8a').box(1.36, 0.24, 1.5, 0, 0.42, 0.4, { bev: 0.08 }); g.use('cloth1', '#f0e8d8').box(0.8, 0.15, 0.4, 0, 0.6, -0.85, { bev: 0.06 }); break;
      case 'shelf': P.shelf(g, { w: 2.4, h: 2.6, mat: 'wood' }); for (let i = 0; i < 4; i++) g.at(-0.8 + i * 0.5, 2.7, 0, () => (i % 2 ? P.potion(g, { col: COLS[i] }) : P.pot(g))); break;
      case 'table': P.table(g, { mat: 'wood' }); g.at(-0.4, 0.8, 0, () => P.books(g)); g.at(0.4, 0.8, 0.1, () => P.candles(g, { light: 4 })); g.at(0.1, 0.8, -0.2, () => SHARED.scroll(g)); g.use('gloss', '#d8e8ff').with({ glow: 0.8 }, () => g.ball(0.16, 0.6, 0.98, -0.2)); break;
      case 'cauldron': g.push(0, 0.1, 0, 0, 1.7); P.cauldron(g, { col: '#60e0a0' }); g.pop(); break;
      case 'pool': g.use('rubble', '#7a7080').lathe([[1.8, 0], [1.75, 0.5], [1.5, 0.5], [1.45, 0.1]], 0, 0, 0, { seg: 20 }); break;
      case 'hammock': g.use('wood'); for (const s of [-1, 1]) g.cyl(0.08, 2, s * 1.6, 0, 0, { seg: 6 }); g.use('canvas', '#b06a4a').grid(10, 4, (u, v) => [(u - 0.5) * 3, 1.5 - Math.sin(u * Math.PI) * 0.8 + Math.abs(v - 0.5) * 0.4, (v - 0.5) * Math.sin(u * Math.PI) * 1.1]); break;
      case 'chest': P.chest(g, { w: 1.2, trim: 'gold' }); break;
    }
  });
  // rugs, clutter, hanging charms
  for (const [x, z, rr] of ROOMS) {
    const k = ROOMS.findIndex(q => q[0] === x); g.use('cloth1', ['#5a3a5a', '#2a4a5a', '#5a402a'][k]).cyl(rr * 0.4, 0.03, x, 0.04, z, { seg: 28, bev: 0 }); g.use('cloth1', '#b08a40'); for (const q of [0.36, 0.25]) g.torus(rr * q, 0.05, x, 0.07, z, { seg: 32, tube: 3, sy: 0.2 });
    for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = r.range(1, rr - 2), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, y = roof(px, pz), l = r.range(1, 2.2); g.use('rope').tube([[px, y, pz], [px, y - l, pz]], 0.01, { seg: 3 }); g.with({ mat: 'glow', col: i % 2 ? '#ffd070' : '#a0c0ff' }, () => g.extrude(star(0.15, 0.07), 0.03, px, y - l - 0.12, pz, { bev: 0 })); }
  }
  for (const [x, z] of [[-5, 9.5], [5, 2], [-8.5, -5], [0, -14.5], [9.5, -21], [-1, -23]]) g.at(x, 0, z, x, () => { P.clutter(g, { k: Math.abs(x | 0) % 3 }); });
  for (let i = 0; i < 14; i++) { const [x, z, rr] = ROOMS[i % 3], a = r() * 6.28, px = x + Math.sin(a) * (rr - 2.2), pz = z + Math.cos(a) * (rr - 2.2); if (inside(px, pz) < 3) g.at(px, 0, pz, a, () => P.books(g, { n: 3 + (i % 5), k: i })); }
  // the way out
  g.at(0, 0, 12.6, Math.PI, () => { for (let i = 0; i < 5; i++) g.use('wood', '#7a5634').box(0.27, 2.2, 0.08, -0.56 + i * 0.28, 0, 0); g.use('iron'); for (const y of [0.4, 1.6]) g.box(1.3, 0.1, 0.12, 0, y, 0); g.with({ mat: 'glow', col: '#ffe0b0', glow: 1 }, () => g.box(1.7, 2.4, 0.05, 0, 0, -0.1)); });
  S.volume({ type: 'shaft', pos: [0, 2.2, 12.4], to: [0, 0, 8], radius: 1, intensity: 0.5 });
  S.R.addWater({ kind: 'pond', pos: [2.5, 0.4, -9], radius: 1.5, color: '#2a6a9a' });

  S.light([0, 3.5, 6], { color: '#ffb070', intensity: 14, range: 14, flicker: 'candle' });
  S.light([-3, 2.4, -8], { color: '#60e0a0', intensity: 12, range: 13, flicker: 'magic' });
  S.light([4, 3, -26], { color: '#a080ff', intensity: 14, range: 14, flicker: 'magic' });
  S.light([2.5, 1.5, -9], { color: '#50b0ff', intensity: 6, range: 8 });
  S.light([-1.5, 3, -1], { color: '#c0a0ff', intensity: 6, range: 9 }); S.light([0.5, 3, -15.5], { color: '#c0a0ff', intensity: 6, range: 9 });
  halos(S, glow, { k: 0.35 });
  flames(S, [[-3, 0, -8, 0.7]], { per: 3, k: 1.2 }); smoke(S, [-3, 1.5, -8], { h: 4, r: 0.6, col: '#70c0a0', alpha: 0.25, n: 14 });
  motes(S, { center: [0, 2.5, -9], size: [22, 5, 44], n: 220, col: '#a0c0ff', col2: '#e0a0ff', vel: [0.1, 0.15, 0.05], r: 0.035, sway: 0.6, k: 2.5 });
  S.wear(['moss', 'papers', 'rune', 'crack', 'moss'], [-10, -30, 11, 12], 26, { height: H, ok: (x, z) => inside(x, z) > 2 });
  return S.done({ ao: { cell: 0.4 } });
}
