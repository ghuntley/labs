import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { building, shopInside, farTown } from '../view/town.js';
import { cart } from '../view/models.js';
import { showPoster } from '../view/models4.js';
import { LOTS, STREET_TREES, WRECKS } from './rodeo.js';
const PI = Math.PI;

const TAGS = [['Charming rules!', '#f0f0e8'], ['Villains 4ever', '#e8c040'], ['No ogres', '#e85a4a'], ['C ♥ R', '#f08ab0'], ['Boo!', '#a0e070'], ['Hex was here', '#c0a0f0']];
const graffiti = i => (x, w, h, r) => { const [t, c] = TAGS[i % TAGS.length]; x.save(); x.translate(w / 2, h / 2); x.rotate(-0.08 + (i % 3) * 0.07); Pt.fit(x, t, 0, 0, w * 0.9, h * 0.5, { color: c, font: Pt.BODY, weight: 900, stroke: '#1a1410', sw: h * 0.08 }); x.restore(); x.fillStyle = c; for (let k = 0; k < 8; k++) x.fillRect(w * (0.15 + r() * 0.7), h * 0.6, 3, h * (0.1 + r() * 0.25)); };
const posterDraw = mood => (x, w, h, r) => {
  Pt.parchment('', '')(x, w, h, r);
  if (mood === 'occupied') showPoster(x, w, h, r);
  else if (mood === 'mourning') {
    x.fillStyle = '#1e1c22'; x.fillRect(w * 0.05, h * 0.04, w * 0.9, h * 0.92);
    x.save(); x.translate(w * 0.2, h * 0.12); x.beginPath(); x.rect(0, 0, w * 0.6, h * 0.48); x.clip(); Pt.portrait({ frog: true, bg: ['#3a3a40'] })(x, w * 0.6, h * 0.48, r); x.restore();
    Pt.lines(x, 'IN MEMORY OF\nKING HAROLD', w / 2, h * 0.76, w * 0.8, h * 0.08, { color: '#e8e0d0' });
  } else {
    Pt.lines(x, 'RODEO DRIVE', w / 2, h * 0.14, w * 0.84, h * 0.1, { color: '#7a1a2a' });
    Pt.crownShape(x, w / 2, h * 0.42, w * 0.22, '#c8982a');
    Pt.lines(x, 'Royal Sale\nAll week long', w / 2, h * 0.75, w * 0.8, h * 0.08, { color: '#3a2414', font: Pt.BODY });
  }
};
const mosaic = gag => (x, w, h, r) => {
  x.fillStyle = '#1e3a6a'; x.fillRect(0, 0, w, h);
  const t = 12; for (let i = 0; i < w; i += t) for (let j = 0; j < h; j += t) { x.fillStyle = r.pick(['#24488a', '#2a5a9a', '#1e4078', '#3a6aa8', '#2a6a8a']); x.fillRect(i + 1, j + 1, t - 2, t - 2); }
  for (let i = 0; i < 30; i++) Pt.star(x, r() * w, r() * h, 5, 'rgba(255,230,150,0.5)', 4);
  Pt.fit(x, 'Ye Olde', w / 2, h * 0.3, w * 0.5, h * 0.14, { color: '#f0a040', stroke: '#3a1a08' });
  Pt.fit(x, gag ? 'BOO ERY' : 'BOOTERY', w / 2, h * 0.58, w * 0.86, h * 0.3, { color: '#f08a20', stroke: '#3a1a08' });
  if (gag) { Pt.ell(x, w * 0.5, h * 0.58, w * 0.04, h * 0.13, '#f4f4ff'); for (const d of [-1, 1]) Pt.circ(x, w * 0.5 + d * w * 0.014, h * 0.55, 4, '#111'); Pt.fit(x, 'Haunted footwear', w / 2, h * 0.84, w * 0.6, h * 0.08, { color: '#f4f4ff', font: Pt.BODY }); }
};

export const build = stage(async S => {
  const G = S.G, R = S.rand, mood = S.variant || '', occ = mood === 'occupied', mourn = mood === 'mourning', night = mood === 'night', attack = mood === 'attack';
  const stone = 'castle_stone', trim = 'p#d0c4b0';

  // ---- ground
  G.floor(occ ? 'cobble|~old|~big' : 'cobble|~big', -6.6, -52, 6.6, 72, 0);
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [6.5, 24] : [-24, -6.5];
    G.span('flagstone', a, -0.2, -50, b, 0.04, 72, { b: 0 });
    G.box(trim, s * 6.5, -0.1, 11, 0.3, 0.17, 122, { b: 0.03 });
  }
  // medallion in the square
  G.cyl('flagstone|#b8a890', 0, 0, 20, 6, 0.015, { seg: 40 }); G.lathe('p#8a7a68', 0, 0.02, 20, [[6.1, 0], [5.7, 0]], { seg: 40 }); G.lathe('p#8a7a68', 0, 0.02, 20, [[3, 0], [2.8, 0]], { seg: 32 });
  G.rot(0, 0.02, 20, -PI / 2, 0, 0, () => G.extrude('p#a89478', A.starPts(2.6, 1, 8), 0.01));
  // outside the gate
  const grass = Nt.rgb('#5a7a3a'), grass2 = Nt.rgb('#6a7a40'), dirt = Nt.rgb('#8a7458');
  const hOut = (x, z) => { const d = Math.max(0, Math.abs(x) - 26) + Math.max(0, -z - 85); return Math.min(40, d * 0.35) * (0.6 + Nt.fbm2(x * 0.02, z * 0.02, 3, 4)) - (z > -50 && Math.abs(x) < 26 ? 0.3 : 0.02); };
  Nt.ground(S, [-260, -300, 260, 300], hOut, (x, z, y) => Nt.mixc(Nt.mixc(grass, grass2, 0.5 + Nt.noise2(x * 0.1, z * 0.1)), dirt, z < -50 ? Math.max(0, 1 - Math.max(0, Math.abs(x) - 4) / 2) : 0), { res: 110 });
  G.floor('cobble|~worn', -5, -90, 5, -52, 0.01);

  // ---- buildings
  const insideTex = S.tex(1024, 256, (x, w, h, r) => { for (let i = 0; i < 4; i++) { x.save(); x.translate(i * w / 4, 0); x.beginPath(); x.rect(0, 0, w / 4, h); x.clip(); shopInside(i, night || i % 2 === 0)(x, w / 4, h, r); x.restore(); } });
  const insideMat = S.texMat(insideTex, { glow: night ? 0.9 : occ || mourn ? 0.1 : 0.35, rough: 0.2 });
  const inside = [0, 1, 2, 3].map(i => [i / 4 + 0.003, 0, (i + 1) / 4 - 0.003, 1]);
  LOTS.forEach(([s, z0, z1, f, h, style, sign], i) => {
    const zc = (z0 + z1) / 2, w = z1 - z0, special = sign.includes('Bootery') || sign.includes('Bakery');
    G.at(s * f, 0, zc, -s * PI / 2, () => building(S, G, w, h, { style, sign, seed: i + 3, lit: night, mood, inside, insideMat, skipWindow: special }));
  });
  // square corners and alley
  for (const s of [-1, 1]) for (const [z, ry] of [[13, 0], [27, PI]]) G.at(s * 12.5, 0, z, ry, () => { A.wall(G, 'stucco*#c8b8a0', 5, 11); A.moulding(G, trim, 5, 10.7, 0.4, 0.3); A.moulding(G, trim, 5, 4.6, 0.3, 0.2); for (const y of [1.2, 6]) { A.panel(G, night ? 'e#e8a050' : 'g#3a4454', 0, y, 1.6, 2.6, 0.06, { z: 0.02 }); A.frame(G, trim, 0, y, 1.6, 2.6, 0.15, 0.25); } A.hangBanner(S, G, 0, 5.5, 1.6, 3.6, Pt.banner(occ ? { bg: '#5a1a6a', text: 'C' } : mourn ? { bg: '#1e1c22', fg: '#8a8a90' } : { bg: '#8a1a24' })); });
  G.box('brick|~old', -21.5, 0, -40, 1, 10, 8, { b: 0 });
  for (const z of [-43.2, -36.8]) G.box('brick|~old', -16, 0, z, 12, 10, 0.4, { b: 0 });
  A.crate(G, -20, 0, -42, 1, 0.2); A.barrel(G, -20.2, 0, -38); A.barrel(G, -19.4, 0, -37.7, 0.9); A.crate(G, -20, 1, -42, 0.7, 0.7);
  G.at(-20.95, 0, -40, PI / 2, () => { A.door(G, 0, 1.5, 2.8, { z: 0.06 }); A.sconce(G, S, 1.5, 2.8); });

  // ---- special windows
  {
    const one = S.painted(512, 256, mosaic(false), { glow: 0.25, rough: 0.3 }), two = S.painted(512, 256, mosaic(true), { glow: 0.25, rough: 0.3 });
    const g = new THREE.Group(), mk = m => S.make(q => A.archCard(q, m, 0, -0.4, -0.25, 5, 2.8, { rise: 0.6 }));
    const a = mk(one), b = mk(two); g.add(a, b); b.visible = false; g.userData.set = v => { a.visible = v < 0.5; b.visible = v >= 0.5; }; S.prop('bootery', g);
  }
  {
    const g = S.make(q => { if (!occ) q.box('w#3a2414', 0, -0.06, -0.03, 1.12, 1.52, 0.04); q.card(S.painted(occ ? 384 : 256, occ ? 540 : 360, posterDraw(mood)), 0, 0, 0, 1, 1.4); });
    S.prop('poster', g);
  }
  {
    // bakery display behind breakable glass
    G.at(-10, 0, 40.5, PI / 2, () => {
      const wx = 1.1; G.box('w#6a4a30', wx, 0.8, -0.55, 5, 0.1, 0.5); G.box('w#6a4a30', wx, 1.7, -0.75, 5, 0.06, 0.3); G.card('p#c8a888', wx, 0.8, -0.95, 5, 2.8);
      A.cake(G, wx - 1.4, 0.9, -0.5, 1.1); A.cake(G, wx + 1.3, 0.9, -0.5, 0.9, 'k#f0e0c0', 'k#8a4a2a');
      for (let i = 0; i < 8; i++) G.ball('k#c88840', wx - 2 + i * 0.55, 1.85, -0.75, 0.2, 0.1, 0.12, { seg: 8 });
      for (let i = 0; i < 5; i++) { G.cyl('k#c08050', wx - 0.6 + i * 0.3, 0.9, -0.45, 0.08, 0.1, { r2: 0.11, seg: 8 }); G.ball('k#f0a0c0', wx - 0.6 + i * 0.3, 1.04, -0.45, 0.11, 0.08, 0.11, { seg: 8 }); }
    });
    S.prop('bakeryGlass', S.make(q => A.archCard(q, 't#c8dcf0', 0.6, -0.1, -0.2, 5, 2.8, { rise: 0.6 })));
  }

  // ---- street furniture
  await S.glb('booth', 8.9, 0, -40, -PI / 2);
  {
    const g = new THREE.Group(), parts = [];
    for (const s of [-1, 1]) { const c = S.make(q => q.drape('c#b02a20', -s * 0.36, 0, 0, 0.74, 1.3, { depth: 0.03, folds: 6 })); c.position.x = s * 0.72; g.add(c); parts.push(c); }
    g.userData.set = v => { for (const c of parts) c.scale.x = 0.2 + 0.8 * v; }; g.userData.set(0); S.prop('curtain', g);
  }
  G.at(7.3, 0, -20, -PI / 2, () => { G.box('m#2a4a8a', 0, 0.3, 0, 0.55, 0.8, 0.55); G.rot(0, 1.1, 0, 0, 0, PI / 2, () => G.cyl('m#2a4a8a', 0, -0.275, 0, 0.275, 0.55, { bottom: true, seg: 12 })); for (const i of [-1, 1]) for (const j of [-1, 1]) G.box('m#1a2a5a', i * 0.22, 0, j * 0.22, 0.07, 0.3, 0.07, { b: 0 }); G.box('f#111111', 0, 1.0, 0.28, 0.35, 0.05, 0.02, { b: 0 }); G.box('m#d0a040', 0, 0.6, 0.28, 0.3, 0.2, 0.02, { b: 0 }); });
  for (const z of [28.6, 32.6]) {
    G.at(-8.4, 0, z, 0, () => { A.roundTable(G, 0.55, 0.78, 'm#2a2c30'); G.cyl('w#6a4a30', 0, 0.8, 0, 0.03, 1.8, { seg: 6 }); for (let i = 0; i < 8; i++) { G.lathe(i % 2 ? 'c#2a6a4a' : 'c#f0e8d8', 0, 2.2, 0, [[1.4, 0], [0, 0.5]], { a0: i * PI / 4, a1: (i + 1) * PI / 4, seg: 2 }); G.lathe(i % 2 ? 'c#2a6a4a' : 'c#f0e8d8', 0, 2.19, 0, [[0, 0.5], [1.4, 0]], { a0: i * PI / 4, a1: (i + 1) * PI / 4, seg: 2 }); } for (const d of [-1, 1]) G.cyl('g#f4f4f4', d * 0.25, 0.78, 0.1, 0.05, 0.1, { seg: 8 }); });
    for (const d of [-1, 1]) G.at(-8.4, 0, z + d, d > 0 ? PI : 0, () => A.chair(G, 'm#2a2c30', 'c#2a6a4a'));
  }
  STREET_TREES.forEach(([x, z, k], i) => {
    G.cyl(trim, x, 0, z, 0.6, 0.25, { seg: 12 }); G.disc('f#3a2a1a', x, 0.26, z, 0.5, { seg: 12 });
    if (k === 'palm') Nt.palm(S, G, x, 0, z, 10 + (i % 3) * 1.5, i + 1);
    else if (occ) Nt.deadTree(G, x, 0.2, z, 6.5, { seed: i + 5 });
    else Nt.tree(S, G, x, 0.2, z, 6.5, { color: mourn ? '#7a4a3a' : i % 4 === 1 ? '#a04a3a' : '#b0603a', r: 2.1, n: 28 });
  });
  for (const s of [-1, 1]) for (const z of [s > 0 ? -43.5 : -44.5, -20 + (s > 0 ? 2.5 : 0), 0, 20, 40, 60]) { const x = s * (z === 20 ? 9 : 6.9); if (s < 0 && z === 40) continue; A.lamppost(G, S, x, 0, z, night || occ); if (night && z % 40 === 0) S.light([x, 3.6, z], '#ffb060', 30, 16); }

  // ---- town gate and welcome sign
  await S.glb('gate', 0, 0, -51, 0);
  for (const s of [-1, 1]) {
    G.at(s * 21, 0, -50.7, PI, () => { A.wall(G, stone, 20, 8, [], 1.5, 0, 0.75); A.crenels(G, stone, 20, 8, 1.2, 0); });
    A.tower(G, s * 31, 0, -51, 3, 13, { stone, trim, roof: 'h#8a4a3a' });
    for (let i = 0; i < 6; i++) Nt.cypress(S, G, s * (8.5 + (i % 2) * 5), 0, -66 - i * 6, 9 + (i % 3));
    for (let i = 0; i < 5; i++) Nt.bush(S, G, s * (12 + i * 3.5), 0, -54 - R() * 2, 1.3);
  }
  G.at(7.4, 0, -60, PI - 0.35, () => {
    G.box('w#5a3a24', 0, 0, -0.1, 0.25, 2.2, 0.25);
    const sh = [[-1.3, 3.6], [1.3, 3.6], [1.3, 2.4], [0.8, 1.7], [0, 1.3], [-0.8, 1.7], [-1.3, 2.4]];
    G.extrude('w#6a4428', sh, 0.14, 0, 0, 0, { b: 0.03 });
    const m = S.painted(512, 512, (x, w, h, r) => { x.fillStyle = '#6a4428'; x.fillRect(0, 0, w, h); Pt.grime(x, w, h, r, 30, 0.3); Pt.fit(x, 'Welcome to', w / 2, h * 0.14, w * 0.6, h * 0.1, { color: '#f0d8a0' }); if (occ) { Pt.fit(x, 'FAR FAR', w / 2, h * 0.36, w * 0.85, h * 0.2, { color: '#8a7050' }); Pt.fit(x, 'GO GO', w / 2, h * 0.36, w * 0.85, h * 0.24, { color: '#f4ecd8', font: Pt.BODY, weight: 900 }); } else Pt.fit(x, 'FAR FAR', w / 2, h * 0.36, w * 0.85, h * 0.22, { color: '#f0d8a0' }); Pt.fit(x, 'AWAY', w / 2, h * 0.62, w * 0.6, h * 0.22, { color: '#f0d8a0' }); });
    const pts = sh.map(([x, y]) => [x * 0.95, 1.3 + (y - 1.3) * 0.97 + 0.03]);
    G.face(m, [pts[0], pts[5], pts[4], pts[3], pts[2], pts[1]].map(([x, y]) => [x, y, 0.08]), [pts[0], pts[5], pts[4], pts[3], pts[2], pts[1]].map(([x, y]) => [x / 2.6 + 0.5, (y - 1.3) / 2.3]));
  });

  // ---- castle forecourt and the palace beyond
  for (const s of [-1, 1]) {
    G.at(s * 10, 0, 64, -s * PI / 2, () => { A.wall(G, stone, 16, 6, [], 1); A.balustrade(G, trim, -8, -0.3, 8, -0.3, 6, 1); for (let i = -1; i <= 1; i++) A.hangBanner(S, G, i * 5, 1.5, 1.8, 4, Pt.banner(occ ? { bg: '#5a1a6a', text: 'C' } : mourn ? { bg: '#1e1c22', fg: '#8a8a90' } : { bg: '#8a1a24' })); });
    Nt.hedge(S, G, s * 9.3, 57, s * 9.3, 70, 0, 1, 0.9);
    for (let i = 0; i < 4; i++) Nt.cypress(S, G, s * 12.5, 4, 58 + i * 4, 9);
    A.tower(G, s * 11, 0, 72, 3.4, 20, { stone, trim, roof: 'h#7a4a58', lit: night });
  }
  G.at(0, 0, 71, PI, () => {
    A.wall(G, stone, 22, 16, [{ x: 0, w: 7, h: 10, kind: 'point' }], 2); A.crenels(G, stone, 22, 16, 1, -0.5); A.moulding(G, trim, 22, 15.5, 0.5, 0.4);
    A.door(G, 0, 7, 10, { kind: 'point', wood: 'w#5a3420', trim, t: 0.6, z: -1 });
    for (let i = -3; i <= 3; i++) G.box('m#2a2a2e', i, 6.5, -0.4, 0.12, 3.5 - Math.abs(i) * 0.6, 0.12, { b: 0 });
    G.box('m#2a2a2e', 0, 7, -0.4, 6.6, 0.12, 0.12, { b: 0 });
    G.extrude('m#d0a040', [[-1.4, 3], [1.4, 3], [1.4, 1.5], [0, 0], [-1.4, 1.5]], 0.3, 0, 11.3, 0.1, { b: 0.05 }); G.extrude(occ ? 'w#5a1a6a' : 'w#8a1c28', [[-1.1, 2.7], [1.1, 2.7], [1.1, 1.6], [0, 0.4], [-1.1, 1.6]], 0.36, 0, 11.3, 0.1);
  });
  G.box(stone, 0, -2, 150, 160, 16, 120, { b: 0 });
  await S.glb('castle', 0, 14, 160, PI, 1.15);
  for (let i = -10; i <= 10; i++) if (Math.abs(i) > 1) Nt.cypress(S, G, i * 6, 14, 95, 12);
  G.cyl('m#c8c8c8', 0, 50, 150, 0.3, 50, { seg: 6 }); G.ball('m#d0a040', 0, 100, 150, 0.8);
  const flag = S.make(q => q.surf(occ ? 'c#6a2a7a' : 'c#a01c2c', 8, 2, (u, v) => [u * 9, v * 5, Math.sin(u * 7) * 0.6 * u], { su: 9, sv: 5 }));
  flag.add(S.make(q => q.surf(occ ? 'c#6a2a7a' : 'c#a01c2c', 8, 2, (u, v) => [u * 9, v * 5, Math.sin(u * 7) * 0.6 * u], { su: 9, sv: 5, flip: true })));
  const fy = mourn ? 80 : 94; S.add(flag, 0, fy, 150);
  S.hooks.flag = v => { flag.userData.to = 94 - v * 14; if (!v) flag.position.y = 94; }; S.onReset(() => { flag.position.y = fy; flag.userData.to = fy; });
  S.tick((dt, t) => { flag.rotation.y = Math.sin(t * 1.3) * 0.15; if (flag.userData.to !== undefined) flag.position.y += (flag.userData.to - flag.position.y) * Math.min(1, dt * 0.8); });

  // ---- skyline
  farTown(G, S.lo ? 30 : 70, r => { const s = r() < 0.5 ? -1 : 1, x = s * r.range(30, 110), z = r.range(-40, 90); return [x, hOut(x, z), z]; }, 7, night);
  Nt.hills(S, { r: 330, h: 90, color: '#5a6a48', seed: 5 });
  Nt.farForest(S, G, 160, r => { const x = r.range(-200, 200), z = r.range(-260, -70); return Math.abs(x) < 30 && z > -110 ? null : [x, hOut(x, z), z]; }, { h: 14 });
  // the famous hillside sign
  G.ball('l#5a6a40', -170, -10, 250, 120, 110, 70, { seg: 20 });
  G.noShadow(g => g.at(-150, 62, 178, PI + 0.6, () => g.card(S.painted(1024, 128, (x, w, h) => Pt.fit(x, 'FAR FAR AWAY', w / 2, h / 2, w * 0.98, h * 0.9, { color: '#f4f0e8', font: Pt.BODY, weight: 900 }), { cut: 0.5, glow: night ? 0.3 : 0 }), 0, 0, 0, 110, 14)));

  // ---- wear
  for (let i = 0; i < 26; i++) Nt.decal(S, ['stain', 'crack', 'leaves', 'stain'][i % 4], R.range(-6, 6), 0.02, R.range(-48, 68), R.range(1.5, 3.5));

  // ---- moods
  if (!occ && !mourn) {
    for (const z of [-30, -10, 8, 32, 50]) A.bunting(G, [-10, 8.5, z], [10, 8.5, z + 4], 1.5, ['#c83a3a', '#f0c040', '#3a60b0', '#f0f0f0']);
    for (const s of [-1, 1]) for (const z of [14.5, 25.5]) A.planter(G, s * 14, 0, z, 1.6);
    const spots = []; for (let i = 0; i < 80; i++) { const s = i % 2 ? 1 : -1, z = R.range(-45, 55); spots.push([s * R.range(8, 9.3), 0.04, z, R() < 0.5 ? 0 : PI]); }
    if (!night) S.crowd(attack ? 30 : 40, 'townsfolk', spots, attack ? 'panic' : 'idle', { name: 'crowd' });
  }
  if (mourn) { for (const z of [-30, 0, 40]) for (const s of [-1, 1]) G.at(s * 9.9, 0, z, -s * PI / 2, () => G.drape('c#1a181e', 0, 6.5, 0.4, 1.2, 3.5, { back: false })); }
  if (attack || occ) for (let i = 0; i < 10; i++) Nt.decal(S, i % 2 ? 'scorch' : 'splat', R.range(-5, 5), 0.02, R.range(-45, 60), R.range(2, 4));
  if (occ) {
    for (const [x, z, r] of WRECKS) { G.rot(x, 0.5, z, 0.2, x, 1.3, () => cart(G, false)); A.crate(G, x + 0.3, 0, z + 1.3, 0.8, 0.6); G.rot(x - 0.2, 0.35, z - 1.4, PI / 2, 0.7, 0, () => A.barrel(G, 0, -0.5, 0)); for (let i = 0; i < 6; i++) G.box('w#6a4a2a', x + R.range(-1, 1), 0.02, z + R.range(-1.8, 1.8), 0.2, 0.05, 1.4, { ry: R() * 3, rx: 0.1 }); }
    for (const z of [-30, -8, 10, 34, 50]) { A.bunting(G, [-10, 9, z], [10, 9, z + 3], 2.2, ['#6a3a2a', '#8a6a3a', '#4a3a4a'], 14); }
    for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1; G.box(i % 3 ? 'f#c8b898' : 'w#5a4030', s * R.range(5, 9.5), 0.05, R.range(-48, 68), R.range(0.2, 0.5), 0.03, R.range(0.3, 1), { ry: R() * 3, b: 0 }); }
    const uv = S.tile(192, 270, posterDraw('occupied'));
    // a wall of posters beside the booth and inside the alley
    for (const [z, y, a] of [[-37.3, 1.5, 0.06], [-34.8, 1.0, -0.05], [-37.4, 0.2, -0.04], [-33.0, 1.3, 0.04], [-31.9, 1.6, -0.05]]) G.at(9.9, y, z, -PI / 2, () => G.rot(0, 0, 0, 0, 0, a, () => G.card(S.atlasMat, 0, 0, 0, 0.8, 1.12, uv)));
    for (const [x, y, a] of [[-13, 1.2, 0.05], [-14.2, 1.5, -0.06], [-15.5, 1.1, 0.03]]) G.at(x, y, -37.03, PI, () => G.rot(0, 0, 0, 0, 0, a, () => G.card(S.atlasMat, 0, 0, 0, 0.9, 1.26, uv)));
    const tags = S.painted(1024, 512, (x, w, h, r) => { for (let i = 0; i < 6; i++) { x.save(); x.translate((i % 2) * w / 2, Math.floor(i / 2) * h / 3); graffiti(i)(x, w / 2, h / 3, r); x.restore(); } }, { alpha: true });
    const tag = (i, w = 3) => { const u = (i % 2) / 2, v = 1 - (Math.floor((i % 6) / 2) + 1) / 3; G.card(tags, 0, 0, 0, w, w / 3, [u, v, u + 0.5, v + 1 / 3]); };
    [[-16, 2.6, -42.97, 0], [-18, 1.2, -37.03, PI], [9.6, 1.6, -46.5, -PI / 2], [-9.6, 1.4, -46, PI / 2], [9.6, 1.8, -29, -PI / 2], [-9.6, 1.6, -20, PI / 2], [9.6, 1.5, -10, -PI / 2], [-9.6, 1.8, 0, PI / 2], [14.6, 1.8, 20, -PI / 2], [-14.6, 1.8, 20, PI / 2], [9.6, 1.6, 50, -PI / 2], [-9.6, 1.6, 51, PI / 2], [14, 3, -51.5, PI], [-15, 2.5, -51.5, PI]].forEach(([x, y, z, ry], i) => G.at(x, y, z, ry, () => tag(i)));
    // coin slot on the puppet booth
    S.bake('c-coinslot', 8.22, 0.45, -40.42, -PI / 2, 0.9);
    S.light([7.6, 2.6, -40], '#ffc890', 8, 6);
    S.light([3.5, 3.6, -34.5], '#ffd8b0', 22, 10);
    // more wreckage along the pavements
    for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, z = -32 + i * 4.8 + R() * 2; if (z > 12 && z < 28) continue; const x = s * R.range(9.0, 9.5); if (i % 3 === 0) G.rot(x, 0.3, z, 1.4, R() * 3, 0, () => A.chair(G)); else if (i % 3 === 1) A.crate(G, x, 0, z, 0.7, R()); else G.ball('c#8a7a60', x, 0.3, z, 0.35, 0.35, 0.3, { lump: 0.15, seed: i }); }
    for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, z = -45 + i * 8.3; if (z > 12 && z < 28) continue; if (s < 0 && z < -36 && z > -44) continue; G.at(s * 9.75, 0, z, -s * PI / 2, () => G.card(S.atlasMat, 0, 4.9 + 1.2, 0.05, 1.3, 1.8, uv)); }
    for (const s of [-1, 1]) G.at(s * 7, 0, 70.6, PI, () => A.hangBanner(S, G, 0, 3, 3.4, 10, Pt.banner({ bg: '#5a1a6a', text: 'C' })));
    for (const [x, z] of [[-7.8, -12], [7.8, 30], [-7.8, 52]]) { G.lathe('m#2a2a2e', x, 0, z, [[0.3, 0], [0.08, 0.2], [0.08, 0.9], [0.45, 1.2], [0.4, 1.25], [0, 1.1]], { seg: 10 }); G.cone('E#ff7020', x, 1.15, z, 0.3, 0.6, { seg: 7 }); S.glow([x, 1.6, z], 4, '#ff7020', 0.5); S.light([x, 2.2, z], '#ff8030', 20, 12, { flicker: 'fire' }); }
  }
});
