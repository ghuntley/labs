// The Palace lobby. x -14..14, z -12..14. Reception north, entrance south, lifts east.
import { place, arch } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as D from '../../morning/arch/dress.js';
import * as G from '../../morning/arch/green.js';
import { SERIF, text } from '../../morning/arch/art.js';

const PI = Math.PI;

export function slotRow(k, n, o = {}) {
  for (let i = 0; i < n; i++) k.at((i - (n - 1) / 2) * 0.8, 0, 0, 0, () => {
    const col = ['#c01830', '#1840c0', '#c08010', '#7020a0'][(i + (o.seed || 0)) % 4];
    k.box(k.c('#1a1a20', 'gloss'), 0.7, 1.0, 0.6, 0, 0, 0, 0.03); k.box(k.c(col, 'gloss'), 0.7, 0.75, 0.4, 0, 1.0, -0.1, 0.04);
    k.box(k.m('chrome'), 0.72, 0.06, 0.3, 0, 0.95, 0.25, 0.01);
    k.pic(k.atlas.screen('slots'), 0.56, 0.4, 0, 1.35, 0.105, 0, { glow: 1.4 });
    k.box(k.glow(col, 2.5), 0.6, 0.22, 0.2, 0, 1.78, -0.1, 0.03);
    for (let b = 0; b < 4; b++) k.box(k.glow(['#ff4040', '#40ff80', '#ffd040', '#ffffff'][b], 2), 0.07, 0.02, 0.05, -0.2 + b * 0.13, 1.01, 0.3, 0);
  });
}

export const build = place(async (k) => {
  const H = 8;
  const stone = k.m('limestone', '#e0d2b4'), cream = k.m('plaster', '#e8dcc4'), ochre = k.m('marble', '#c89a48', { rough: 0.15 }), onyx = k.m('marble', '#d8a860', { rough: 0.12 });
  const gold = k.m('gold'), dark = k.m('marble_dark', '#2a2420'), floor = k.m('marble_floor', '#d8ccb8', { rough: 0.12 }), white = k.m('marble', '#eee8dc');
  k.floor(floor, -14, -12, 14, 14);
  // floor medallion
  for (const [r0, r1, m] of [[3.2, 3.5, dark], [4.6, 4.75, dark], [5.6, 6.0, ochre]]) k.lathe(m, [[r1, 0.004], [r0, 0.004]], 0, 0, 3, { seg: 64 });
  if (!k.lite) for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; k.box(i % 2 ? dark : ochre, 0.12, 0.005, 1.1, Math.sin(a) * 4.05, 0, 3 + Math.cos(a) * 4.05, { ry: a, b: 0 }); }
  for (const s of [-1, 1]) { k.floor(dark, s * 9 - 0.1, -11, s * 9 + 0.1, 13, 0.004); k.floor(dark, -13, s > 0 ? 12.8 : -11, 13, s > 0 ? 13 : -10.8, 0.004); }

  k.room(cream, -14, -12, 14, 14, H, { base: dark, bh: 0.3, crown: stone, wains: stone, wh: 1.2, rail: ochre, pw: 2 });
  F.coffers(k, cream, -14, -12, 14, 14, H, 7, 6, { cove: '#ffd8a0', k: 1.4, trim: gold, d: 0.5, bw: 0.5, panel: k.m('plaster', '#d8c8a8') });
  // entablature
  for (const [x, z, w, d] of [[0, -11.8, 28, 0.4], [0, 13.8, 28, 0.4], [-13.8, 1, 0.4, 26], [13.8, 1, 0.4, 26]]) { k.box(stone, w, 0.7, d, x, 6.6, z, 0.03); k.box(gold, w + 0.02, 0.06, d + 0.02, x, 6.55, z, 0); }

  // columns
  for (const x of [-7, 7]) for (const z of [-2, 6]) { F.put(k, 'column', x, z, 0, { stone: ochre }, [1.25, 0.94, 1.25]); k.ao(x, z, 1.8, 1.8, 0.5); }
  for (const z of [-5, 10]) k.piece('chandelier', 0, H - 0.3, z, 0, { shade: k.glow('#ffd8a0', 3) }, 2.0);
  k.piece('chandelier', 0, H - 0.3, 3, 0.3, { shade: k.glow('#ffd8a0', 3) }, 2.6);

  // fountain with three muses
  k.at(0, 0, 3, 0, () => {
    k.lathe(white, [[2.0, 0], [2.05, 0.1], [1.95, 0.15], [1.95, 0.5], [2.08, 0.58], [2.05, 0.68], [1.8, 0.68], [1.78, 0.3], [0, 0.3]], 0, 0, 0, { seg: 48 });
    k.cyl(k.m('water', '#3a8aa0'), 1.79, 0.01, 0, 0.55, 0, { seg: 40 });
    k.lathe(white, [[0.9, 0.3], [0.9, 0.9], [0.75, 1.0], [0.7, 1.5], [0.85, 1.6], [0.85, 1.7], [0, 1.7]], 0, 0, 0, { seg: 32 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; F.put(k, i ? 'muse' : 'emperor', Math.sin(a) * 0.38, Math.cos(a) * 0.38, a, { stone: white }, 1.05, 1.7); }
    if (!k.lite) for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; k.copy('fl' + (i % 2), () => k.piece('flowers', 0, 0, 0, 0, { petal: k.c(i % 2 ? '#f0f0e0' : '#e8c040', 'leaf'), ceramic: k.c('#e8e0d0', 'gloss') }, 1.1), Math.sin(a) * 2.5, 0, Math.cos(a) * 2.5, a); }
    G.garland(k, Array.from({ length: 13 }, (_, i) => [Math.sin(i / 12 * PI * 2) * 1.0, 1.0, Math.cos(i / 12 * PI * 2) * 1.0]), { colors: ['#f8f0e0', '#e8b040', '#e07040'], size: 0.2, step: 0.2 });
  });

  // reception desk
  const key = k.atlas.cell('greekkey', 512, 64, (c, w, h) => { c.fillStyle = '#c8a060'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2a2018'; c.lineWidth = 6; for (let x = 0; x < w; x += 64) { c.beginPath(); c.arc(x + 32, 32, 22, 0, 7); c.stroke(); c.beginPath(); c.arc(x + 32, 32, 9, 0, 7); c.stroke(); } });
  k.box(dark, 12, 0.15, 1.1, 0, 0, -8); k.box(onyx, 12, 0.9, 1.0, 0, 0.15, -8, 0.02); k.box(onyx, 12.3, 0.08, 0.7, 0, 1.05, -7.65, 0.02);
  k.box(k.m('wood_dark'), 12, 0.05, 0.6, 0, 0.85, -8.4); k.box(dark, 12.02, 0.2, 0.02, 0, 0.72, -7.495, 0);
  for (let i = 0; i < 8; i++) k.pic(key, 1.5, 0.19, -5.25 + i * 1.5, 0.82, -7.48);
  for (let i = -3; i <= 3; i++) { k.box(gold, 0.05, 0.55, 0.03, i * 1.9, 0.16, -7.49, 0); }
  for (const x of [-3.5, 0, 3.5]) { F.monitor(k, x + 1.3, 0.8, -8.3, PI); k.box(white, 0.25, 0.12, 0.06, x - 0.6, 1.13, -7.6, 0.01); k.cyl(gold, 0.04, 0.03, x + 0.4, 1.13, -7.55); k.ball(gold, 0.035, x + 0.4, 1.16, -7.55, [1, 0.7, 1]); }
  // the working clutter of a front desk
  for (const x of [-3.5, 0, 3.5]) {
    k.box(k.c('#1c1c20', 'gloss'), 0.09, 0.05, 0.17, x + 0.75, 1.13, -7.6, { ry: 0.3, b: 0.01 }); k.box(k.glow('#60c0ff', 1.5), 0.06, 0.005, 0.05, x + 0.74, 1.18, -7.63, { ry: 0.3, b: 0 });
    D.penCup(k, x - 0.95, 1.13, -7.7); D.paperStack(k, x - 0.25, 1.13, -7.62, 1, 1.4);
    k.at(x - 0.6, 1.13, -7.565, 0, () => D.plaque(k, x ? 'CHECK IN' : 'PRIORITY', 0.24, 0.08, 0, 0.06, { z: 0.0, back: false, f: SERIF }));
    D.keyboard(k, x + 1.2, 0.9, -8.55, PI); D.phoneDesk(k, x + 0.6, 0.9, -8.5, PI); D.paperStack(k, x - 0.8, 0.9, -8.5, 5, 0.3);
    if (x <= 0) k.box(k.c('#3a3c40'), 0.4, 0.25, 0.35, x - 1.6, 0.9, -8.5, 0.02);
  }
  for (const x of [-1.75, 1.75]) { F.lamp(k, x, 1.13, -7.7, { kind: 'lamp2', s: 0.75 }); for (let i = 0; i < 3; i++) k.at(x + 0.45 + i * 0.13, 1.13, -7.6, 0, () => k.pic(D.cell(k, 'mag', i + (x > 0 ? 2 : 0)), 0.11, 0.2, 0, 0.1, 0), 1, -0.25); }
  for (const x of [-5.5, 5.5]) F.on(k, 'flowers', x, 1.13, -7.65, 0, { petal: k.c('#f8f4e8', 'leaf'), petal2: k.c('#e0a030', 'leaf') }, 1.3);
  // mosaic behind the desk
  k.on('n', -12, 0, () => {
    k.box(stone, 14, 6.5, 0.2, 0, 0, 0.1);
    k.at(0, 0, 0.2, 0, () => F.picture(k, k.atlas.art(0, 'mural'), 7.5, 3.6, 0, 3.6, { t: 0.25 }));
    for (const s of [-1, 1]) { k.box(ochre, 0.8, 6.5, 0.4, s * 5.2, 0, 0.2, 0.03); k.box(gold, 0.9, 0.3, 0.5, s * 5.2, 6.2, 0.25); k.at(0, 0, 0.2, 0, () => F.wallDoor(k, s * 6.3, {})); }
    F.sign(k, 'RECEPTION', 3.2, 0.5, 0, 6.0, 0.25, { bg: null, fg: '#b88a30', f: SERIF });
    // back counter with pigeonholes and world clocks
    k.at(0, 0, 0.2, 0, () => {
      F.counter(k, 8.4, 0, { h: 0.95, d: 0.5, body: k.m('wood_dark'), top: dark, handle: gold });
      D.top(k, 'office', -2.4, 0.95, 0.25, 3, 0.35, { gap: 0.45 }); D.top(k, 'office', 2.4, 0.95, 0.25, 3, 0.35, { gap: 0.45 });
      for (const s of [-1, 1]) { k.box(k.m('wood_dark'), 0.7, 1.6, 0.3, s * 4.4, 1.0, 0.15, 0.01); for (let i = 0; i < 18; i++) k.box(k.c(i % 3 ? '#e8dcc0' : '#1a120c', 'matte'), 0.16, 0.18, 0.01, s * 4.4 + (i % 3 - 1) * 0.21, 1.1 + (i / 3 | 0) * 0.24, 0.305, 0); F.sconce(k, s * 4.4, 3.4); }
      D.mould(k, gold, -4.2, 4.2, 1.55, { kind: 'bead', d: 0.05, h: 0.06 });
    });
  });
  // queue lanes
  for (const x of [-4.8, 6.4]) D.stanchions(k, [[x, -6.0], [x, -4.5], [x, -3.0]]);
  D.aFrame(k, -4.8, -2.3, 0.2, 'PLEASE\nWAIT\nHERE', { bg: '#2a1a10', fg: '#e8c878' });

  // lifts on the east wall, casino arch beyond
  k.on('e', 14, -2.5, () => {
    k.box(ochre, 7, 4.5, 0.15, 0, 0, 0.07);
    for (const x of [-1.5, 1.5]) { k.box(gold, 1.9, 2.7, 0.2, x, 0, 0.1, 0.02); for (const s of [-1, 1]) k.box(k.m('brushed_metal', '#c0a070'), 0.74, 2.4, 0.05, x + s * 0.375, 0, 0.2, 0.005); k.ext(gold, arch(1.2, 0.6, 10), 0.05, x, 2.85, 0.18); k.box(k.glow('#ffb040', 2), 0.3, 0.08, 0.02, x, 3.05, 0.21, 0); }
    F.sign(k, 'TOWER ELEVATORS', 3.4, 0.4, 0, 4.0, 0.17, { bg: null, fg: '#5a3a18', f: SERIF });
    k.box(gold, 0.14, 0.36, 0.03, 0, 1.05, 0.16, 0.005); for (const y of [1.16, 1.3]) k.cyl(k.glow('#ffd090', 2), 0.03, 0.02, 0, y, 0.17, { rx: PI / 2, seg: 10 });
    for (const s of [-1, 1]) { k.at(s * 3.0, 0, 0.15, 0, () => F.sconce(k, 0, 2.3)); k.cyl(gold, 0.18, 0.75, s * 3.0, 0, 0.5, { seg: 12 }); }
  });
  // directory and show posters
  const dir = k.atlas.cell('directory', 256, 320, (c, w, h) => { c.fillStyle = '#1e1610'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c8a050'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16); text(c, 'THE PALACE', w / 2, 44, 30, '#e8c878', { f: SERIF }); ['↑ Reception', '→ Casino', '→ Elevators', '← Spa & Fitness', '← Pool Garden', '↓ Forum Shops', '↓ Valet'].forEach((t, i) => text(c, t, 36, 96 + i * 30, 20, '#f0e4c8', { a: 'left', f: SERIF, w: 400 })); });
  k.at(12.6, 0, 1.3, -PI / 2 - 0.5, () => { k.box(dark, 0.9, 0.3, 0.4, 0, 0, 0, 0.02); k.box(gold, 1.0, 1.9, 0.1, 0, 0.3, 0, 0.01); for (const s of [1, -1]) k.pic(dir, 0.9, 1.15, 0, 1.5, s * 0.055, s > 0 ? 0 : PI, { glow: 0.5 }); });
  for (const [s, p, a, i] of [['e', 14, 7.4, 0], ['e', 14, 11.2, 2], ['w', -14, -1.2, 3], ['n', -12, -11, 2]]) k.on(s, p, a, () => F.picture(k, k.atlas.poster(i), 1.2, 1.6, 0, 2.6, { frame: gold, t: 0.08, glow: 0.75 }), 0.02);
  const portal = (side, plane, a, label, inner) => k.on(side, plane, a, () => {
    F.archway(k, stone, 3.6, 4.6, 0, 0, { t: 0.45, d: 0.4, fill: inner });
    F.sign(k, label, 3, 0.5, 0, 5.6, 0.05, { bg: null, fg: '#a87a28', f: SERIF, lit: 0.6 });
  });
  const casinoGlow = k.custom('casinoglow', T => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#2a1008'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 160; i++) { g.fillStyle = ['#ffb040', '#ff4060', '#40a0ff', '#ffe0a0'][i % 4]; g.globalAlpha = 0.3 + Math.random() * 0.6; g.beginPath(); g.arc(Math.random() * 128, 30 + Math.random() * 80, 1 + Math.random() * 4, 0, 7); g.fill(); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.repeat.set(0.25, 0.2); t.wrapS = t.wrapT = T.RepeatWrapping; const m = new T.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.5 }); return m; });
  portal('e', 14, 4, 'CASINO', casinoGlow);
  portal('w', -14, -4.5, 'SPA & FITNESS', k.m('wood_dark', '#4a3020'));
  k.on('w', -14, -4.5, () => { for (const s of [-1, 1]) k.box(k.glass('#a0c0c8', 0.5), 1.5, 2.6, 0.04, s * 0.8, 0.1, 0.05); });
  // entrance
  k.on('s', 14, 0, () => { for (const x of [-5, 0, 5]) { F.archway(k, stone, 3.4, 5, x, 0, { t: 0.4, d: 0.4, fill: k.glow('#fff0d8', 1.6) }); k.glazing(3.4, 3.3, x, 0, 0.06, { n: 4, rows: 2, frame: gold, glass: false }); } });
  // arched niches with busts
  for (const [s, p, a] of [['w', -14, 8], ['w', -14, 11.5], ['e', 14, -9], ['n', -12, 10.5], ['s', 14, -10], ['s', 14, 10]]) k.on(s, p, a, () => { F.archway(k, stone, 1.4, 3, 0, 1.4, { t: 0.2, d: 0.25, fill: ochre }); k.box(white, 0.5, 0.9, 0.4, 0, 1.4, 0.25); k.piece('bust', 0, 2.3, 0.25, 0, { stone: white }, 1.5); });

  // lounge, concierge, slots, planters
  F.put(k, 'sofa', -12.6, 2, PI / 2, { cloth: k.m('velvet', '#7a1e24'), cloth2: k.m('fabric', '#c8a050') }, [0.95, 1, 0.95]);
  k.box(dark, 1.0, 0.06, 1.6, -10.8, 0.39, 2, 0.02); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(gold, 0.05, 0.4, 0.05, -10.8 + sx * 0.42, 0, 2 + sz * 0.72);
  F.on(k, 'flowers', -10.8, 0.45, 2); F.rug(k, 3.6, 5, -11.6, 2, k.m('rug', '#7a2a24'), 0, k.m('carpet', '#b08a40'));
  for (const z of [-0.4, 4.4]) { F.put(k, 'stable', -12.8, z); F.lamp(k, -12.8, 0.6, z, { kind: 'lamp2' }); }
  k.box(k.m('wood_dark'), 3, 1.05, 1, -11, 0, -9.5, 0.02); k.box(onyx, 3.1, 0.06, 1.1, -11, 1.05, -9.5, 0.02); k.at(-11, 0, -8.99, 0, () => F.sign(k, 'CONCIERGE', 1.6, 0.3, 0, 0.7, 0.02, { bg: '#2a1a10', fg: '#e0c080', f: SERIF }));
  F.lamp(k, -12, 1.11, -9.6, { kind: 'lamp2', s: 0.8 });
  k.at(10.5, 0, 9, -PI / 2, () => slotRow(k, 5));
  for (const x of [-12.5, 12.5]) { F.put(k, 'urn', x, 12.5, 0, { stone: white }, 1.3); k.piece('plant', x, 0.9, 12.5, 0, { ceramic: white }, 1.6); }
  for (const [x, z] of [[-8.5, -10.8], [8.5, -10.8]]) F.put(k, 'topiary', x, z, 0, { stone: white }, 1.3);

  // more seating, a bell desk, luggage and greenery
  const vel = { cloth: k.m('velvet', '#7a1e24'), cloth2: k.m('fabric', '#c8a050') };
  for (const [z, a] of [[-0.4, 0], [4.4, PI]]) F.put(k, 'armchair', -10.8, z, a, vel);
  D.magazine(k, -10.7, 0.45, 1.5, 0.4); D.drink(k, -10.9, 0.45, 2.5); D.drink(k, -10.6, 0.45, 2.6, '#c83a3a');
  F.rug(k, 4.4, 3.6, -10.5, 9.4, k.m('rug', '#7a2a24'), 0, k.m('carpet', '#b08a40'));
  F.put(k, 'sofa2', -10.5, 10.5, PI, vel, [1.2, 1, 1]);
  k.box(dark, 1.6, 0.06, 0.9, -10.5, 0.39, 9, 0.02); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(gold, 0.05, 0.4, 0.05, -10.5 + sx * 0.72, 0, 9 + sz * 0.37);
  D.top(k, 'home', -10.5, 0.45, 9, 1.3, 0.6, { gap: 0.4 });
  F.lamp(k, -12.5, 0, 10.6, { kind: 'flamp' }); D.suitcase(k, -8.6, 0, 10.4, 0.5); D.suitcase(k, -8.4, 0, 9.8, 1.4, null, 0.8);
  D.top(k, 'office', -10.6, 1.11, -9.5, 1.8, 0.6, { gap: 0.4 }); D.phoneDesk(k, -11.4, 1.11, -9.6);
  k.box(k.m('wood_dark'), 2.4, 1.05, 0.8, 9.5, 0, -9.6, 0.02); k.box(onyx, 2.5, 0.06, 0.9, 9.5, 1.05, -9.6, 0.02); k.at(9.5, 0, -9.19, 0, () => F.sign(k, 'BELL DESK', 1.4, 0.28, 0, 0.7, 0.02, { bg: '#2a1a10', fg: '#e0c080', f: SERIF }));
  D.top(k, 'office', 9.5, 1.11, -9.6, 2, 0.5, { gap: 0.4 });
  D.bellCart(k, 11.2, -8.2, 0.1); D.bellCart(k, -7.6, -8.4, -0.1); D.bellCart(k, 5.2, 11.6, 0.15);
  for (const [x, z] of [[-5.6, -6.6], [-6.1, -6.3], [6.4, 11.2], [8.4, -8.7], [-5.3, -5.9]]) D.suitcase(k, x, 0, z, k.rand() * 3, null, k.rand.range(0.8, 1.15));
  D.duffel(k, 6.3, 0, 12.0, 0.4);
  for (const [x, z] of [[-7, 0.2], [7, -4.2], [-7, 8.2], [7, 8.2]]) D.pot(k, x, z, 1.7, { m: white, kind: 'fern', ps: 1.3, colors: '#f0c040' });
  D.planter(k, -5.4, 11.8, 2.4, 0.8, 0, { m: white, rim: gold, h: 0.6, s: 0.8, colors: ['#f8f0e0', '#f0b030', '#e06a40'] });
  for (let i = 0; i < 5; i++) if (i !== 1) F.put(k, 'stool', 9.75, 7.4 + i * 0.8, 0, { leather: k.c('#6a1a20', 'gloss') }, 0.85);
  // banners hung from the entablature
  const ban = k.atlas.cell('lobban', 96, 288, (c, w, h) => { c.fillStyle = '#6a1420'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8b060'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16); c.beginPath(); c.arc(w / 2, 110, 30, 0, 7); c.stroke(); text(c, 'P', w / 2, 112, 44, '#e8c070', { f: SERIF }); text(c, 'MMIX', w / 2, 200, 20, '#e8c070', { f: SERIF }); });
  for (const [s, p, a] of [['w', -14, 0.8], ['w', -14, 3.2], ['s', 14, -7.8], ['s', 14, 7.8], ['n', -12, -8.4], ['n', -12, 8.4]]) k.on(s, p, a, () => { k.pic(ban, 1.0, 3.0, 0, 4.9, 0.45); k.rod(gold, [-0.6, 6.42, 0.46], [0.6, 6.42, 0.46], 0.03); });
  D.wearFloor(k, -14, -12, 14, 14, 0.7, { edge: 0.8, max: 30 });

  // light
  k.light([0, 5.5, 3], '#ffd8a0', 60, 26, { pri: 100 }); k.light([0, 4, -5.5], '#ffe0b0', 35, 16, { pri: 90 });
  k.light([-10, 4.5, 2], '#ffd0a0', 25, 14); k.light([10, 4.5, -2], '#ffd0a0', 25, 14); k.light([0, 4.5, 11], '#fff0d8', 30, 14); k.light([12, 2.5, 4], '#ff8040', 12, 9);
  k.light([-9, 4, -8], '#ffd0a0', 15, 12); k.light([9, 4, 9], '#ff60a0', 8, 8);
  k.crowd(12, { kind: 'tourist', area: [-9, -1, 9, 12], seed: 4, avoid: [[0, 3, 3.6], [4, 1.2, 3.2], [0, 11.5, 2.5], [0, 7, 1.8], [-4.3, 5.5, 1.6], [8, 4, 1.5], [-4.5, 3, 1.2], [4.5, 3, 1.2], [9, 1, 4.5]] });
  k.crowd(12, { kind: 'casino', seed: 5 }, [[-12.4, 0, 1.2, PI / 2, 'sit_talk', 0.45], [-12.4, 0, 2.9, PI / 2, 'sit', 0.45], [-10.8, 0, 4.4, PI, 'sit_talk', 0.45], [-11.1, 0, 10.4, PI, 'sit', 0.45], [-9.9, 0, 10.4, PI, 'sit_talk', 0.45],
    [9.75, 0, 7.4, PI / 2, 'sit_table', 0.66], [9.75, 0, 9.0, PI / 2, 'sit_table', 0.66], [9.75, 0, 10.6, PI / 2, 'sit_cheer', 0.66], [-5.4, 0, -4.8, 2.8, 'idle'], [-5.6, 0, -3.6, 3.0, 'phone'], [12.4, 0, -6.4, PI / 2, 'idle'], [12.8, 0, 6.2, -1.8, 'walk']]);
  k.crowd(3, { kind: 'tourist', dress: 'valet', seed: 6 }, [[9.5, 0, -10.5, 0, 'write'], [5.2, 0, 10.8, 0.3, 'arms_crossed']]);

  return { env: { ceiling: H, contrast: 1.14, reflect: 1.25 } };
});
