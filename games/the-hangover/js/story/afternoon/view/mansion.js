// The Champ's estate at night.
import { Kit, PI, TAU, label, random } from './kit.js';
import { KIT, FURN, shell, onWall, casing, picture, sconce, lamp, rug, bottles, palm, tree, bush, cypress, fenceRun, poolBasin, deckAround, skyline, mountains, SANS } from './parts.js';

function fightPoster(i) {
  return (c, W, H) => {
    const [a, b, t] = [['#b01818', '#ffd040', 'TITLE NIGHT'], ['#101830', '#f0f0f0', 'THE REMATCH'], ['#e0a020', '#201010', 'UNDISPUTED']][i % 3];
    c.fillStyle = a; c.fillRect(0, 0, W, H);
    label(c, t, W / 2, H * 0.12, H * 0.09, b, { font: SANS, weight: 900, max: W * 0.9 });
    c.fillStyle = b; // a glove
    c.beginPath(); c.ellipse(W / 2, H * 0.45, W * 0.24, H * 0.2, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(W * 0.3, H * 0.52, W * 0.09, H * 0.1, -0.4, 0, 7); c.fill(); c.fillRect(W * 0.36, H * 0.6, W * 0.28, H * 0.12);
    label(c, 'CHAMP', W / 2, H * 0.84, H * 0.13, b, { font: SANS, weight: 900 }); label(c, 'HEAVYWEIGHT CHAMPIONSHIP', W / 2, H * 0.94, H * 0.035, b, { font: SANS, max: W * 0.9 });
  };
}

export async function build(ctx) {
  const k = new Kit(ctx, 17); await k.load(KIT);
  const [foyer, den] = ctx.def.rooms, r = k.rand;
  k.env({ indoor: false, sky: 'night', hdri: 'city_night', skyK: 0.06, skyTint: [0.6, 0.75, 1.2], skyGlow: 0.05, sun: { az: 160, el: 45, color: '#9fb8ff', power: 0.5 }, ambient: 0.3, ambientTint: [0.8, 0.88, 1.15],
    fog: { color: '#1a1c2a', density: 0.002, max: 0.9 }, haze: 0.008, autoLight: false, shadowRange: 40, key: 0.06, exposure: -0.2, autoExposure: 0.45, contrast: 1.18, sat: 0.72, tint: [0.9, 1.0, 1.1], charFill: 0.1, rim: { power: 0.4 }, vignette: 0.6,
    shotLight: { preset: 'lowkey', zones: [{ box: [4, 0, -12, 16, 4, 0], light: { preset: 'lowkey', from: [7.6, 1.3, -2.9], color: '#ffd0a0' } }] },
    probes: [{ pos: [0, 2, -4], color: '#ffd0a0', power: 0.35, radius: 7 }, { pos: [10, 1.6, -4], color: '#ffd0a0', power: 0.18, radius: 6 }] });
  const cream = k.m('plaster', '#e6dcc8'), stone = k.m('limestone', { color: '#d8ccb4' }), stucco = k.m('plaster', { color: '#d8c8ae', wear: 1.5, dirt: 1.5 }), gold = k.m('gold');

  // ---- foyer
  shell(k, foyer, { wall: cream, floor: 'marble_floor', ceil: cream, base: cream, crown: gold, crownH: 0.2, wainscot: cream, panels: true, wainscotH: 1.1, trim: cream, casing: gold, outer: stucco });
  k.disc('marble_dark', 0, 0.006, -4.6, 2.2); k.disc(gold, 0, 0.01, -4.6, 2.3, { inner: 2.2 });
  k.model('chandelier', 0, 4.5, -4.6, 0, 1.3); k.light([0, 3.4, -4.2], '#ffc890', 30, 12, { priority: 2 });
  onWall(k, foyer.r, 'n', 0, () => { // painted grand stair beyond an arch
    k.box('wood_dark', 0, 0, 0.05, 3, 3.4, 0.1); for (const s of [-0.72, 0.72]) k.panel('wood_dark', s, 0.05, 0.1, 1.4, 3.3, { cols: 1, rows: 3 });
    for (const s of [-2.4, 2.4]) sconce(k, s, 2.3, 0, 4);
  });
  onWall(k, foyer.r, 'w', -4, () => { picture(k, 0, 2.4, 0, 2.4, 1.7, 3, { frame: 'gold', t: 0.1 }); for (const s of [-2, 2]) sconce(k, s, 2.3, 0, 4); });

  // ---- den
  const wood = k.m('wood_panel'), dwood = 'wood_dark';
  shell(k, den, { wall: k.m('damask', { color: '#5a3a28', scale: 1.3 }), floor: 'parquet', ceil: k.m('plaster', '#6a5a48'), base: dwood, crown: dwood, crownH: 0.25, wainscot: dwood, panels: true, wainscotH: 1.2, trim: dwood, outer: stucco });
  // west wall, shared with the foyer
  k.at(4.23, 0, -6.1, PI / 2, () => {
    const u = z => -6.1 - z, d0 = u(-3.3), d1 = u(-5.7), L = 5.9;
    for (const [a, b] of [[-L, d0], [d1, L]]) { k.box(wood, (a + b) / 2, 0, -0.1, b - a, 4, 0.2, { b: 0 }); }
    k.box(wood, (d0 + d1) / 2, 3, -0.1, d1 - d0, 1, 0.2, { b: 0 }); casing(k, dwood, (d0 + d1) / 2, 2.4, 3);
    k.trim(dwood, 0, 3.75, 0, 11.8, 'crown', 0.22, 0.25);
  });
  for (let x = 6; x < 16; x += 2.5) k.box(dwood, x, 3.75, -6.1, 0.25, 0.25, 11.8); for (let z = -10; z < 0; z += 2.6) k.box(dwood, 10.1, 3.76, z, 11.8, 0.24, 0.25);
  rug(k, 10, -5, 7.5, 5.5, { tint: '#8a98a0' });
  k.model('chandelier', 10, 4, -6.5, 0, 0.8); k.light([10, 3.0, -6.5], '#ffe0c4', 8, 10, { priority: 1, glow: 0.3, motivate: false });
  // Pools of light on the seats; the corners stay dark.
  k.light([8.6, 3.6, -6.4], '#ffe0c4', 26, 10, { at: [10, 0.8, -3.3], angle: 0.5, pen: 0.9, shadow: true, priority: 3, glow: 0.2 });
  k.light([11.6, 3.6, -6.8], '#ffe0c4', 18, 9, { at: [12.9, 1.0, -5.2], angle: 0.4, pen: 0.9, priority: 2, glow: 0.2 });
  k.light([14.5, 3.4, -6], '#ffd090', 8, 6, { at: [15.6, 1.5, -6], angle: 0.7 });
  const tv = k.sign('tv', 16, 9, (c, W, H) => {
    c.fillStyle = '#101410'; c.fillRect(0, 0, W, H); const q = random(4);
    for (let i = 0; i < 4; i++) { const x = (i % 2) * W / 2, y = (i >> 1) * H / 2; const g = c.createLinearGradient(0, y, 0, y + H / 2); g.addColorStop(0, '#1c241c'); g.addColorStop(1, '#6a7a6a'); c.fillStyle = g; c.fillRect(x + 3, y + 3, W / 2 - 6, H / 2 - 6);
      c.fillStyle = '#2a322a'; c.beginPath(); c.ellipse(x + W / 4, y + H * 0.33, W * 0.12, H * 0.07, 0, 0, 7); c.fill(); for (let j = 0; j < 5; j++) c.fillRect(x + q() * W * 0.45, y + H * 0.1, 8, H * 0.2); label(c, 'CAM ' + (i + 1), x + 40, y + 20, 16, '#cfe', { font: SANS }); }
  }, { glow: 1.2 });
  k.quad(tv, 10, 1.08, -11.78, 3.14, 1.78); k.light([10, 2, -10.8], '#a0c0d0', 8, 9, { at: [10, 1, -4], angle: 1.0, glow: 0.2 });
  onWall(k, den.r, 'n', 14.1, () => { picture(k, 0, 2.3, 0, 1.3, 1.8, 0, { mat: k.sign('fight1', 3, 4, fightPoster(1), { px: 256 }), frame: 'gold', t: 0.07 }); });
  onWall(k, den.r, 'n', 10, () => { for (const s of [-2.3, 2.3]) { k.model('belt', s, 2.6, 0.05, 0, 0.9); } });
  onWall(k, den.r, 's', 10, () => { for (let i = -1; i <= 1; i++) picture(k, i * 2.4, 2.3, 0, 1.3, 1.8, 0, { mat: k.sign('fight' + (i + 1), 3, 4, fightPoster(i + 1), { px: 256 }), frame: 'gold', t: 0.07 }); for (const s of [-3.8, 3.8]) sconce(k, s, 2.2, 0, 4); });
  onWall(k, den.r, 'w', -9.5, () => { picture(k, 0, 2.3, 0, 2.2, 1.5, 1, { frame: 'gold', t: 0.08 }); sconce(k, 1.8, 2.2, 0, 4); });
  for (const x of [7.6, 12.4]) { k.model('sidetable', x, 0, -2.9); lamp(k, x, 0.6, -2.9, 6); }
  k.box(k.glow('#ffb060', 0.5), 6.2, 1.3, -11.97, 3, 1.4, 0.03, { b: 0 });
  for (let j = 0; j < 2; j++) { k.box('glass', 6.2, 1.6 + j * 0.5, -11.85, 3, 0.03, 0.25, { b: 0 }); bottles(k, 6.2, 1.63 + j * 0.5, -11.85, 2.8, 14); }
  k.clutter('hotel', [9.3, -5.3, 10.7, -4.7], { y: 0.46, count: 4, only: ['books', 'bowl', 'candle', 'remote'] });

  // ---- facade
  const lit = k.glow('#ffc080', 1.3), dimlit = k.glow('#ffb070', 0.5);
  const win = (x, y, w, h, m) => {
    k.box(stone, x, y - 0.15, 0.05, w + 0.4, h + 0.3, 0.1); k.quad(m, x, y, 0.11, w, h);
    for (let i = 1; i < 3; i++) k.box('iron', x - w / 2 + w * i / 3, y, 0.13, 0.05, h, 0.04, { b: 0 });
    for (let j = 1; j < h / 0.7; j++) k.box('iron', x, y + j * 0.7, 0.13, w, 0.04, 0.04, { b: 0 });
    k.box(stone, x, y + h + 0.15, 0.12, w + 0.7, 0.2, 0.25);
  };
  k.span(stucco, -24, 0, -14, -4.2, 8, 0, { b: 0 }); k.span(stucco, 16.2, 0, -14, 28, 8, 0, { b: 0 });
  k.span(stucco, -4.2, 0, -14, 4.2, 8, -8.2, { b: 0 }); k.span(stucco, 4.2, 0, -14, 16.2, 8, -12.2, { b: 0 });
  k.span(stucco, -4.2, 4.7, -8.2, 4.2, 10, 0, { b: 0 }); k.span(stucco, 4.2, 4.2, -12.2, 16.2, 8, 0, { b: 0 }); k.span(stucco, -4.2, 8, -14, 4.2, 10, -8.2, { b: 0 });
  for (const [a, b] of [[-24, -4.2], [4.2, 28]]) {
    const c = (a + b) / 2, w = b - a; k.trim(stone, c, 7.5, 0, w, 'cornice', 0.5, 0.5); k.trim(stone, c, 4.1, 0, w, 'ogee', 0.15, 0.2);
    k.grid('roof_tile', 1, 1, (u, v) => [a - 0.5 + (w + 1) * u + (u ? -4 : 4) * v, 8 + 3 * v, 0.5 - 7.5 * v], { su: w, sv: 8 });
    for (const s of [-1, 1]) k.grid('roof_tile', 1, 1, (u, v) => [c + s * (w / 2 + 0.5 - 4 * v), 8 + 3 * v, -7 - s * (u * 2 - 1) * 7.5 * (1 - v)], { su: 14, sv: 6 });
    for (let x = a + 2.5; x < b - 1.5; x += 4.2) { win(x, 0.8, 1.8, 2.8, r() < 0.7 ? lit : dimlit); win(x, 5, 1.6, 2, r() < 0.5 ? lit : dimlit); k.box(stone, x + 2.1, 0, 0.1, 0.6, 7.5, 0.2); }
  }
  // portico
  for (const x of [-4.4, 4.4]) { k.column(stone, x, 0, 3.2, 0.38, 7); k.column(stone, x, 0, 0.3, 0.38, 7); }
  k.box(stone, 0, 7, 1.8, 10.4, 0.9, 4.4); k.trim(stone, 0, 7.9, 4, 10.6, 'cornice', 0.3, 0.3);
  k.ext(stone, [[-5.3, 0], [5.3, 0], [0, 2.6]], 4.2, 0, 8.2, 1.8);
  k.at(0, 9.2, 3.92, 0, () => k.disc(gold, 0, 0, 0, 0.7), 1, PI / 2);
  k.box('roof_tile', 0, 10, -7, 9, 0.4, 14.5, { b: 0 });
  for (const x of [-2.2, 0, 2.2]) win(x, 5.0, 1.2, 1.7, lit);
  for (const s of [-1, 1]) { k.model('lantern', s * 1.8, 2.6, 0, 0, 1.6); k.box(stone, s * 1.25, 0, 0.08, 0.3, 3.3, 0.16); }
  k.box(stone, 0, 3.0, 0.1, 2.8, 0.4, 0.2); k.quad(lit, 0, 3.45, 0.02, 2.2, 0.8);
  k.box(gold, 1.25, 1.3, 0.17, 0.1, 0.16, 0.03);
  k.light([0, 5.5, 2], '#ffc890', 40, 14, { priority: 2 }); k.light([0, 3, 6], '#ffd0a0', 14, 10);
  for (const x of [-20, -12, -7, 8, 14, 22]) k.light([x, 0.4, 2.5], '#ffc890', 45, 14, { at: [x, 7, 0], angle: 0.6, pen: 0.8, glow: 0.5 });

  // ---- grounds
  const hole = [-26.5, 8, -17.5, 24];
  deckAround(k, 'grass', [-300, -300, 300, 300], [-30, 5, -13, 27], -0.04);
  deckAround(k, 'pavers', [-30, 5, -13, 27], hole);
  poolBasin(k, ...hole, { glow: 0.5 });
  for (const z of [11, 16, 21]) k.light([-22, 0.6, z], '#40c8ff', 30, 14);
  k.flat(() => {
    k.floor('pavers', -30, 0, 30, 5, 0.01); k.disc('pavers', 0, 0.015, 17, 11.5, { seg: 64 }); k.disc(stone, 0, 0.02, 17, 11.8, { inner: 11.5, seg: 64 });
    k.floor('pavers', -4, 4, 4, 8, 0.012); k.floor('pavers', 6, 26, 13, 120, 0.012); k.floor('pavers', -13, 15, -10, 19, 0.012); k.floor('pavers', 11, 16.5, 19, 19.5, 0.012);
  });
  k.dress({
    ...FURN, column() {},
    fountain() {
      k.model('fountain'); const w = k.m('pool_water', { glow: '#40b0d0', glowK: 0.4 });
      k.flat(() => { k.disc(w, 0, 0.58, 0, 3.16); k.disc(w, 0, 2.06, 0, 1.62); k.disc(w, 0, 3.07, 0, 0.86); });
      if (!k.min) { const fall = k.m('glass', { color: '#c0e8ff', opacity: 0.12 }); k.cyl(fall, 0, 0.58, 0, 1.85, 1.5, { rt: 1.74, open: true }); k.cyl(fall, 0, 2.06, 0, 1.05, 1.02, { rt: 0.95, open: true }); }
      k.light([0, 4.5, 2.6], '#80d0ff', 20, 12); k.light([0, 4.5, -2.6], '#80d0ff', 20, 12);
    },
    poolbasin() {},
    enclosure(k, w, h, d) {
      const o = { bars: true, post: 'iron' }, x = w / 2, z = d / 2;
      fenceRun(k, -x, z, -1.5, z, h, o); fenceRun(k, 1.5, z, x, z, h, o); fenceRun(k, -x, -z, x, -z, h, o); fenceRun(k, -x, -z, -x, z, h, o); fenceRun(k, x, -z, x, z, h, o);
      k.at(-1.5, 0, z, -1.2, () => fenceRun(k, 0, 0, 3, 0, h, o));
      for (const s of [-1.6, 1.6]) { k.box(stone, s, 0, z, 0.5, h + 0.4, 0.5, { b: 0 }); k.ball(k.glow('#ffc880', 3), s, h + 0.65, z, 0.22); }
      k.model('rock0', 3, 0, -2, 0, [3, 2.2, 2.5]); k.model('rock1', -3.5, 0, -2.5, 1, [2, 1.4, 2]); k.model('rock2', 4.5, 0, 1.5, 2, 1.2);
      k.beam('bark', [-2, 0.3, 1], [2, 0.5, -0.5], 0.5); palm(k, -5, -3, 0.8); bush(k, 0, -3.5, 2); bush(k, 5.5, -3.5, 1.8);
      k.flat(() => k.disc('pool_water', -3, 0.03, 1.5, 1.6));
      k.decal('sign_keepout', [2.6, 1.6, z + 0.05], [0, 0, 1], { size: [0.9, 0.7] });
      k.light([0, 4, 0], '#ffd0a0', 25, 12);
    },
  });
  // lamps along the drive for the cameras
  for (const [px, pz] of [[-12.5, 21], [-11.5, 11], [13.5, 21], [15, 8], [16, 31], [14.5, 38], [4.5, 38], [-4, 30]]) {
    k.cyl('iron', px, 0, pz, 0.07, 3.2, { seg: 8 }); k.ball(k.glow('#ffc880', 4), px, 3.4, pz, 0.22); k.light([px, 3.6, pz], '#ffc890', 40, 16);
  }
  for (const [x, z] of [[-16, 3], [20, 3], [-27, 3], [30, 3], [-18, 32], [20, 34], [3, 38], [17, 42], [3, 44], [32, 10], [32, 28], [-32, 16]]) { palm(k, x, z, r.range(1, 1.4)); if (Math.abs(x) < 20) k.light([x + 0.8, 0.3, z + 0.8], '#ffd8a0', 30, 14, { at: [x, 10, z], angle: 0.4 }); }
  for (let x = -23; x < 28; x += 2.4) if (Math.abs(x) > 6) bush(k, x, 0.9, r.range(1, 1.5));
  k.box('hedge', -35, 0, 20, 1.5, 3.5, 50, { b: 0 }); k.box('hedge', 35, 0, 20, 1.5, 3.5, 50, { b: 0 }); k.box('hedge', -15, 0, 45, 40, 3.5, 1.5, { b: 0 }); k.box('hedge', 25, 0, 45, 22, 3.5, 1.5, { b: 0 });
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, x = Math.cos(a) * 48, z = 15 + Math.sin(a) * 45; if (Math.abs(x - 9.5) > 8 || z < 0) (i % 2 ? cypress : tree)(k, x, z, 1.6); }
  for (let i = 0; i < 6; i++) bush(k, -2 + i * 1.2, 31.5 + (i % 2), 1.1);
  k.scatter(['pawprints', 'leaves'], 6, [8, 20, 18, 30], { opacity: 0.5 });
  skyline(k, -200, 700, { spread: 800, s: 1.4, night: true });
  mountains(k, k.vc('rock', '#5a5460', { relief: false, scale: 12, mapping: 'world' }), { r0: 900, r1: 1600, h: 260 });
  return k.done();
}
