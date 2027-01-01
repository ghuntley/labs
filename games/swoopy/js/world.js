// The street: three districts laid end to end along x, with suburb between.
import { THREE, Kit, P, col, jitter } from './kit.js';
import { rng } from './course.js';
import { U, ATMO, NOISE, surface, swayDepth } from './light.js';
import { leafAtlas, Signs, glowTexture } from './paint.js';
import { cloudMaterial } from './sky.js';
import { blob, tree, bush, hedge, pine, palm, tuft, flowers } from './flora.js';
import * as Pr from './props.js';

export const SPAN = 90;                 // metres between district centres
export const districtX = i => i * SPAN;
export const KERB = 0.75, ROAD_Y = -0.12, BACK = -2.3;
export const LANES = [-1.25, -0.7, -0.15, 1.55, 2.5];

function paintSigns() {
  const S = new Signs(2048), r = rng(11), A = {};
  const L = (k, w, h, t, o) => (A[k] = S.label(w, h, t, o));
  L('milk', 640, 128, 'MILK BAR', { bg: '#1f5fbf', fg: '#ffffff', border: '#ffffff', size: 0.7 });
  L('sunny', 400, 110, 'Sunny', { bg: '#ffcf1f', fg: '#1f5fbf', sub: 'ICE CREAM · LOLLIES' });
  L('herald', 300, 90, 'The Daily Swoop', { bg: '#f4f1e8', fg: '#c0262d' });
  L('pies', 200, 90, 'HOT PIES', { bg: '#c0262d', fg: '#ffe14a' });
  L('open', 128, 64, 'OPEN', { bg: '#201018', fg: '#ff5a7a', border: '#ff5a7a' });
  L('cafe', 512, 110, 'Little Fern Café', { bg: '#2f5d4a', fg: '#f6e7c1' });
  L('fish', 512, 110, 'Snapper & Chips', { bg: '#f6f1e4', fg: '#1769aa', stripe: '#f2a03a' });
  L('books', 512, 110, 'Dog-Eared Books', { bg: '#7a2e3a', fg: '#f6e7c1' });
  L('fresh', 900, 180, 'FreshWay', { bg: '#1d7a3e', fg: '#ffffff', sub: 'THE MOSTLY FRESH PEOPLE', subFg: '#ffe14a' });
  L('half', 160, 200, '½ PRICE', { bg: '#ffd21f', fg: '#d0202a', sub: 'AVOS $1' });
  L('chemist', 512, 110, 'Chemist Shed', { bg: '#e8402a', fg: '#ffe14a' });
  L('bottle', 512, 110, 'Bottlo', { bg: '#1c2a4a', fg: '#ffcf1f', sub: 'COLD ONES' });
  L('bakery', 512, 110, 'Golden Crust', { bg: '#f2b134', fg: '#6a2e14', sub: 'BAKERY' });
  L('kiosk', 512, 120, 'Salty Kiosk', { bg: '#ff7a59', fg: '#ffffff', sub: 'GELATO · COFFEE' });
  L('slsc', 700, 120, 'BANKSIA SURF CLUB', { bg: '#ffd21f', fg: '#d0202a', border: '#d0202a' });
  L('surf', 512, 110, 'Swell Surf Co.', { bg: '#1aa3a3', fg: '#ffffff' });
  L('post', 160, 60, 'POST', { bg: '#d0202a', fg: '#ffffff' });
  L('bus', 128, 128, 'BUS', { bg: '#f2a03a', fg: '#ffffff', size: 0.4 });

  // Warning diamond, drawn rotated because the quad is rotated 45°.
  A.warn = S.add(256, 256, (g, w, h) => {
    g.fillStyle = '#ffcc00'; g.fillRect(-3, -3, w + 6, h + 6);
    g.strokeStyle = '#111'; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28);
    g.translate(128, 128); g.rotate(Math.PI / 4); g.fillStyle = '#111';
    g.beginPath(); g.moveTo(-70, -50); g.quadraticCurveTo(-20, -50, 0, -10); g.quadraticCurveTo(20, -50, 70, -50); g.quadraticCurveTo(30, -20, 8, 10); g.lineTo(0, 28); g.lineTo(-8, 10); g.quadraticCurveTo(-30, -20, -70, -50); g.fill();
    g.beginPath(); g.arc(0, 62, 18, 0, 7); g.fill(); g.fillRect(-26, 84, 52, 30);
  });

  const interior = (wall, draw) => S.add(384, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, wall[0]); gr.addColorStop(1, wall[1]);
    g.fillStyle = gr; g.fillRect(-3, -3, w + 6, h + 6);
    g.fillStyle = 'rgba(255,250,230,.9)'; for (let i = 30; i < w; i += 110) g.fillRect(i, 8, 60, 6);
    draw(g, w, h);
    const sh = g.createLinearGradient(0, 0, w, h); sh.addColorStop(0.3, 'rgba(255,255,255,0)'); sh.addColorStop(0.4, 'rgba(220,240,255,.22)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
  });
  const hues = ['#e84a3a', '#ffc21a', '#3a9ae8', '#5ac85a', '#ff8a2a', '#c86ae8', '#ffffff', '#ff6aa0'];
  const shelves = (g, w, h, x0 = 0, x1 = w) => {
    for (let y = 50; y < h - 20; y += 36) {
      for (let x = x0 + 6; x < x1 - 12; x += 9 + r() * 8) { g.fillStyle = hues[Math.floor(r() * 8)]; const bh = 14 + r() * 14; g.fillRect(x, y + 28 - bh, 8 + r() * 5, bh); }
      g.fillStyle = 'rgba(60,40,30,.8)'; g.fillRect(x0, y + 28, x1 - x0, 5);
    }
  };
  A.inShop = interior(['#f3e2c0', '#c8a880'], (g, w, h) => {
    shelves(g, w, h, 0, 250);
    g.fillStyle = '#dff4ff'; g.fillRect(270, 30, 100, 160); g.strokeStyle = '#3a7ac8'; g.lineWidth = 6; g.strokeRect(270, 30, 100, 160);
    for (let y = 50; y < 180; y += 32) for (let x = 278; x < 360; x += 14) { g.fillStyle = hues[Math.floor(r() * 8)]; g.fillRect(x, y, 9, 22); }
  });
  A.inCafe = interior(['#e8c8a0', '#8a5a3a'], (g, w, h) => {
    g.fillStyle = '#2a2a2a'; g.fillRect(40, 28, 120, 60); g.fillStyle = '#eee'; for (let i = 0; i < 5; i++) g.fillRect(50, 36 + i * 10, 60 + r() * 40, 3);
    g.fillStyle = '#5a3420'; g.fillRect(0, 130, w, 70); g.fillStyle = '#c8ccd0'; g.fillRect(200, 90, 80, 40);
    for (let i = 0; i < 4; i++) { g.fillStyle = '#ffcf70'; g.beginPath(); g.arc(200 + i * 50, 50, 10, 0, 7); g.fill(); g.fillStyle = '#333'; g.fillRect(199 + i * 50, 0, 2, 45); }
    g.fillStyle = '#4a8a4a'; g.beginPath(); g.arc(30, 120, 26, 0, 7); g.fill();
  });
  A.inBooks = interior(['#d8c0a0', '#7a5a40'], (g, w, h) => shelves(g, w, h));
  A.inSuper = interior(['#f4f8f0', '#c8d8c8'], (g, w, h) => {
    shelves(g, w, 120);
    const fruit = ['#e83a2a', '#ffa020', '#7ac83a', '#ffe040', '#8a3a8a'];
    for (let i = 0; i < 6; i++) { g.fillStyle = '#a87a4a'; g.fillRect(i * 64 + 4, 150, 58, 44); g.fillStyle = fruit[i % 5]; for (let j = 0; j < 14; j++) { g.beginPath(); g.arc(i * 64 + 12 + r() * 42, 150 - r() * 12, 7, 0, 7); g.fill(); } }
  });
  A.inSurf = interior(['#bfe8e8', '#e8d8b8'], (g, w, h) => {
    for (let i = 0; i < 9; i++) { g.fillStyle = hues[i % 8]; g.beginPath(); g.ellipse(24 + i * 42, 110, 15, 75, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(22 + i * 42, 40, 4, 140); }
  });
  // Posters and a mural.
  const poster = (bg, fg, t1, t2) => S.add(128, 170, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(-3, -3, w + 6, h + 6); g.fillStyle = fg; g.textAlign = 'center';
    g.font = '34px Lilita, Impact'; g.fillText(t1, 64, 44, 116); g.font = '22px Lilita, Impact'; g.fillText(t2, 64, 152, 116);
    g.beginPath(); g.arc(64, 92, 30, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(74, 84, 8, 0, 7); g.fill();
  });
  A.posters = [poster('#ff4f8a', '#1a1030', 'GIG', 'FRI NIGHT'), poster('#2ad0c0', '#10203a', 'MARKET', 'SUNDAY 9AM'), poster('#ffe14a', '#d0202a', 'LOST', 'ONE PIE'), poster('#6a4ae8', '#ffffff', 'TRIVIA', 'AT THE ROYAL')];
  A.mural = S.add(768, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff9a6a'); gr.addColorStop(1, '#ffd88a'); g.fillStyle = gr; g.fillRect(-3, -3, w + 6, h + 6);
    g.fillStyle = '#fff3c0'; g.beginPath(); g.arc(560, 120, 70, 0, 7); g.fill();
    ['#e8506a', '#8a4ab0', '#3a5ab8', '#1a8a9a'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, 120 + i * 32 + Math.sin(x * 0.012 + i * 2) * 26); g.lineTo(w, h); g.fill(); });
    g.fillStyle = '#15151c';
    for (const [x, y, s] of [[200, 90, 1.3], [330, 60, 0.8], [400, 120, 0.6]]) { g.beginPath(); g.moveTo(x - 60 * s, y - 20 * s); g.quadraticCurveTo(x - 20 * s, y - 30 * s, x, y); g.quadraticCurveTo(x + 20 * s, y - 30 * s, x + 60 * s, y - 20 * s); g.quadraticCurveTo(x + 20 * s, y, x, y + 16 * s); g.quadraticCurveTo(x - 20 * s, y, x - 60 * s, y - 20 * s); g.fill(); }
  });
  A.bricks = S.add(256, 256, (g, w, h) => {
    g.fillStyle = '#d8c8b0'; g.fillRect(-3, -3, w + 6, h + 6);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { const v = r() * 30; g.fillStyle = `rgb(${160 + v},${82 + v * 0.6},${60 + v * 0.4})`; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14); }
  });
  return { S, A };
}

// ---------- districts ----------

function frontYard(W, x, w, o = {}) {
  const r = W.r, z = BACK - 0.5;
  Pr.house(W, x, -9.5 - r() * 1.5, { w: w - 3, ...o });
  const style = o.fence ?? Math.floor(r() * 3);
  if (style === 0) Pr.pickets(W, x - w / 2 + 0.3, x + w / 2 - 0.3, z, 0xf6f1e6, 0.95, [x + 1, x + 2.2]);
  else if (style === 1) { Pr.brickWall(W, x - w / 2 + 0.3, x + 1, z); Pr.brickWall(W, x + 2.2, x + w / 2 - 0.3, z); }
  else hedge(W, x - w / 2 + 0.6, x + w / 2 - 0.6, z - 0.2, 0.8, 'deep', r() < 0.5 ? 0xff6a8a : null);
  W.ground.glow = -1; flat(W.ground, 0xb8ae9e, x + 1, x + 2.2, -8, BACK, 0.02); W.ground.glow = 0;
  Pr.gardenBed(W, x - w / 2 + 0.5, x + 0.8, z - 1.3);
  Pr.letterbox(W, x + 2.6, z + 0.25, [0xc0392b, 0x2a6ab0, 0x2f7a4a][Math.floor(r() * 3)]);
}

function flat(k, c, x0, x1, z0, z1, y = 0) { k.quad(c, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], undefined, [0, 1, 0]); }

function milkBar(W, A) {
  const k = W.solid, x = 1.5, z = -4.2, w = 7.4, h = 5.0;
  k.blk(0xb0604a, x, 0, z - 4, w, h, 8);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) Pr.sign(W, A.bricks, x - w / 2 + (i + 0.5) * w / 3, (j + 0.5) * h / 2, z + 0.01, w / 3, h / 2);
  k.blk(0xe8dcc8, x, h, z - 0.1, w + 0.2, 0.2, 0.5);
  k.blk(0xb0604a, x, h, z - 0.2, 3.4, 0.7, 0.4); k.blk(0xe8dcc8, x, h + 0.7, z - 0.2, 3.6, 0.15, 0.5);
  // front
  k.blk(0x2a5aa8, x, 0, z + 0.05, w - 0.8, 0.7, 0.12);
  for (let i = 0; i < 22; i++) k.box(i % 2 ? 0xf4f1e8 : 0x2a5aa8, x - (w - 0.8) / 2 + (i + 0.5) * (w - 0.8) / 22, 0.55, z + 0.12, (w - 0.8) / 22, 0.14, 0.02);
  Pr.sign(W, A.inShop, x - 1.75, 1.75, z + 0.04, 3.0, 2.1, 0, 0.5);
  Pr.sign(W, A.inShop, x + 2.0, 1.75, z + 0.04, 2.5, 2.1, 0, 0.5);
  k.blk(0xf4f1e8, x + 0.25, 0, z + 0.05, 1.1, 2.8, 0.1);
  k.glow = -1.6; k.box(0x35506a, x + 0.25, 1.6, z + 0.11, 0.8, 1.9, 0.02); k.glow = 0;
  for (const fx of [-3.3, -0.27, 0.77, 3.3]) k.blk(0xf4f1e8, x + fx, 0, z + 0.08, 0.1, 2.85, 0.12);
  Pr.sign(W, A.open, x + 2.3, 2.3, z + 0.08, 0.8, 0.4, 0, 1.8);
  Pr.sign(W, A.pies, x - 2.4, 1.1, z + 0.08, 1.1, 0.5);
  // cantilever awning with fascia signs
  k.box(0xf4f1e8, x, 3.0, z + 0.9, w + 0.2, 0.5, 1.9);
  Pr.sign(W, A.milk, x, 3.0, z + 1.87, 4.2, 0.84, 0, 0.5);
  k.box(0x1f5fbf, x, 3.0, z + 1.8, 4.3, 0.92, 0.1);
  Pr.sign(W, A.herald, x - 2.95, 3.0, z + 1.87, 1.4, 0.44); Pr.sign(W, A.herald, x + 2.95, 3.0, z + 1.87, 1.4, 0.44);
  Pr.board(W, A.sunny, x, 4.25, z + 0.16, 3.4, 0.94, 0x1f5fbf, 0.4);
  for (const s of [-1, 1]) k.rod(0x444444, [x + s * 3, 4.6, z], [x + s * 3, 3.25, z + 1.7], 0.02);
  // giant ice-cream cone on the roof
  k.add(P.cyl(12, 0.02), 0xd8a060, x, h + 1.55, z - 0.6, 0.55, 1.4, 0.55, Math.PI);
  k.ball(0xff9ac0, x, h + 2.4, z - 0.6, 0.62, 0.55, 0.62, 14, 10); k.ball(0xfff0d0, x, h + 2.95, z - 0.6, 0.48, 0.45, 0.48, 14, 10); k.ball(0xd0202a, x, h + 3.45, z - 0.6, 0.14);
  // clutter: ice chest, crates, A-frame, post box
  k.add(P.rbox(0.08), 0xf4f4f4, x - 4.6, 0.5, z + 0.5, 1.3, 1.0, 0.8); k.box(0x2a7ad0, x - 4.6, 0.6, z + 0.91, 1.0, 0.3, 0.02);
  for (let i = 0; i < 3; i++) k.blk([0x2a6ad0, 0xe8b020, 0x2a6ad0][i], x + 4.3, i * 0.32, z + 0.4, 0.45, 0.3, 0.45, i * 0.2);
  k.add(P.box(), 0x333333, x + 3.0, 0.5, -2.6, 0.7, 1.0, 0.05, -0.2); Pr.sign(W, A.posters[2], x + 3.0, 0.55, -2.52, 0.55, 0.72);
  k.cyl(0xd0202a, -4.6, 0, -2.0, 0.3, 1.2, 14); k.add(P.dome(14, 5), 0xd0202a, -4.6, 1.2, -2.0, 0.3, 0.2, 0.3); Pr.sign(W, A.post, -4.6, 0.85, -1.69, 0.4, 0.15);
  W.ground.glow = -1; flat(W.ground, 0xb8ae9e, x - 6, x + 5, z, BACK, 0.01); W.ground.glow = 0;
}

function district0(W, A) {
  const r = W.r;
  milkBar(W, A);
  // paling fence with posters and a big jacaranda to the left
  Pr.paling(W, -16, -4.6, -4.0, 1.8, 0x8f9a86);
  A.posters.forEach((p, i) => Pr.sign(W, p, -7.2 - i * 0.95 - (i > 1 ? 3 : 0), 1.05, -3.9, 0.75, 1.0));
  tree(W, -15.5, -11, 9.5, 'jacaranda', { spread: 0.55 });
  tree(W, -8, -17, 6.5, 'jacaranda', { spread: 0.6 });
  tree(W, -24, -20, 13, 'gum');
  tree(W, 13.5, -13, 8, 'green');
  tree(W, 16.5, -7.5, 5, 'wattle');
  // fallen jacaranda blossom
  for (let i = 0; i < 260 * W.density; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 7, px = -13 + Math.cos(a) * d, pz = -6 + Math.sin(a) * d * 0.9;
    if (pz > KERB + 1.5) continue;
    const y = pz > KERB ? ROAD_Y + 0.012 : 0.025, s = 0.05 + r() * 0.06;
    W.solid.quad(jitter(0xa888f0, r, 0.1), [px - s, y, pz + s], [px + s, y, pz + s], [px + s, y, pz - s], [px - s, y, pz - s], undefined, [0, 1, 0]);
  }
  Pr.gardenBed(W, -16, -5.5, -3.3);
  Pr.bench(W, -8.5, -2.75);
  Pr.warnSign(W, 7.2, -2.6, A.warn);
  Pr.shop(W, 22, -4.5, 7, { wall: 0xe8d8b8, trim: 0x2f5d4a, kick: 0x2f5d4a, frame: 0x2f5d4a, inside: A.inCafe, sign: A.cafe, awning: [0x2f5d4a, 0xf6e7c1] });
  W.ground.glow = -1; flat(W.ground, 0xb8ae9e, 18, 26, -4.5, BACK, 0.01); W.ground.glow = 0;
  Pr.planter(W, 18.8, -3.2, 'green', 0xff70b0); Pr.planter(W, 25.2, -3.2);
  Pr.wheelie(W, 12.5, -3.0, 0xd03030, 0.2); Pr.wheelie(W, 13.3, -3.1, 0xf0c020, -0.1);
  hedge(W, 6.5, 17.5, -4.6, 1.3, 'green', 0xffffff);
  frontYard(W, -24, 13, { fence: 0, wall: 0xb9cfd0, roof: 0xb5523a });
  frontYard(W, 33, 12, { fence: 1 });
  Pr.house(W, 11, -15, { wall: 0xf0e6d8, roof: 0x5a6a72 });
  Pr.house(W, -3, -19, { wall: 0xe8c8a8 });
  Pr.lamp(W, -13.8, -2.55);
  Pr.car(W, -27, 6.2, 0x4a90c0, 0, 0); Pr.car(W, 27, 6.2, 0xe8e0d0, Math.PI, 1);
}

function district1(W, A) {
  const k = W.solid, x = 0, z = -6.5, w = 17, h = 5.6;
  W.ground.glow = -1; flat(W.ground, 0xbab2a6, -30, 30, z - 1, BACK, 0.01); W.ground.glow = 0;
  k.blk(0xece6da, x, 0, z - 7, w, h, 14);
  for (let i = 0; i < 6; i++) k.box(0xd8d0c2, x, 3.6 + i * 0.33, z + 0.01, w, 0.04, 0.03);
  k.blk(0x1d7a3e, x, h, z - 7, w + 0.4, 0.35, 14.4);
  for (let i = 0; i < 4; i++) Pr.sign(W, A.inSuper, x - 6 + i * 4, 1.5, z + 0.03, 3.9, 2.9, 0, 0.55);
  for (let i = 0; i <= 8; i++) k.blk(0x5a6066, x - 8 + i * 2, 0, z + 0.06, 0.1, 3.0, 0.1);
  // entrance canopy on raked orange columns
  k.box(0xf6f2ea, x, 3.35, z + 1.4, 11, 0.4, 3.0);
  k.box(0x1d7a3e, x, 3.35, z + 2.92, 11, 0.42, 0.06);
  for (const s of [-4.6, 4.6]) { k.rod(0xe8702a, [x + s, 0, z + 2.2], [x + s * 1.08, 5.6, z + 2.6], 0.16, 0.13, 8); }
  k.box(0x1d7a3e, x, 5.3, z + 2.6, 10.6, 0.2, 0.3);
  Pr.board(W, A.fresh, x, 4.75, z + 0.5, 7.5, 1.5, 0x145a2c, 0.7, 0.4);
  // rooftop plant and a big apple logo
  k.blk(0xb8bcc0, x - 5, h + 0.3, z - 6, 2.5, 1.2, 2); k.blk(0xb8bcc0, x + 5, h + 0.3, z - 8, 3, 1.0, 2);
  k.ball(0x7ac83a, x + 6.3, 4.6, z + 0.3, 0.75, 0.7, 0.4, 16, 12); k.ball(0x2f7a2a, x + 6.6, 5.45, z + 0.3, 0.35, 0.14, 0.1);
  Pr.sign(W, A.half, x - 6.9, 1.6, z + 0.14, 1.0, 1.25); Pr.sign(W, A.half, x + 6.9, 1.6, z + 0.14, 1.0, 1.25);
  // produce crates out front
  const fruit = [0xe83a2a, 0xffa020, 0x7ac83a, 0xffe040, 0x8a3a8a];
  for (let i = 0; i < 5; i++) {
    const cx = x - 7.6 + i * 0.95 + (i > 2 ? 10.6 : 0);
    k.blk(0xa87a4a, cx, 0, z + 0.8, 0.85, 0.75, 0.7);
    for (let j = 0; j < 9; j++) k.add(P.sph(6, 4), jitter(fruit[i], W.r, 0.1), cx - 0.27 + (j % 3) * 0.27, 0.82, z + 0.58 + Math.floor(j / 3) * 0.22, 0.12);
  }
  // trolley bay
  for (let i = 0; i < 5; i++) { const tx = x + 9.8 + i * 0.35; k.box(0xb8c0c8, tx, 0.75, -4.2, 0.8, 0.4, 0.55); k.box(0xd03030, tx - 0.4, 1.0, -4.2, 0.05, 0.05, 0.55); k.box(0x707880, tx, 0.3, -4.2, 0.7, 0.04, 0.5); }
  for (const s of [9.2, 12.2]) for (const d of [-4.8, -3.6]) k.cyl(0x5a6066, s, 0, d, 0.05, 2.2, 6);
  k.box(0x1d7a3e, 10.7, 2.25, -4.2, 3.4, 0.1, 1.6);
  Pr.shop(W, -13, -5.5, 7.5, { wall: 0xf2e2c8, trim: 0xc88a2a, kick: 0x8a4a2a, frame: 0x6a2e14, inside: A.inCafe, sign: A.bakery, awning: [0xd8402a, 0xfff0d0] });
  Pr.shop(W, -20.6, -5.5, 7.5, { wall: 0xc8d8e0, trim: 0x7a2e3a, kick: 0x7a2e3a, frame: 0x4a2a2a, inside: A.inBooks, sign: A.books, awning: [0x7a2e3a, 0xf0d8b0] });
  Pr.shop(W, 17, -5.5, 7.5, { wall: 0xfff0c0, trim: 0xe8402a, kick: 0xe8402a, frame: 0xdddddd, inside: A.inShop, sign: A.chemist });
  Pr.shop(W, 24.6, -5.5, 7.5, { wall: 0x3a4a6a, trim: 0x1c2a4a, kick: 0x1c2a4a, frame: 0x1c2a4a, inside: A.inShop, sign: A.bottle, awning: [0x1c2a4a, 0xffcf1f] });
  for (const px of [-9.2, 13.2, -24.8]) { k.blk(0xb8b0a4, px, 0, -3.0, 1.6, 0.5, 1.0); bush(W, px, -3.0, 0.6, 'green', { y: 0.4, flowers: 0xffa030 }); }
  tree(W, -27.5, -4, 8, 'flame');
  tree(W, -16, -22, 13, 'gum'); tree(W, 17, -24, 13, 'green'); tree(W, 2, -34, 12, 'gum'); tree(W, 30, -22, 12, 'gum'); tree(W, 40, -30, 13, 'green');
  Pr.bench(W, -3.5, -3.4); Pr.lamp(W, -16.8, -2.6); Pr.lamp(W, 13.2, -2.6);
  Pr.bunting(W, [-16.8, 4.6, -2.6], [-4.9, 5.5, -3.9], 0.8, [0xe8402a, 0xffcf1f, 0x2a9a5a, 0x2a7ad0]);
  Pr.bunting(W, [4.9, 5.5, -3.9], [13.2, 4.6, -2.6], 0.8, [0xe8402a, 0xffcf1f, 0x2a9a5a, 0x2a7ad0]);
  Pr.warnSign(W, -11, -2.7, A.warn);
  // bus shelter
  k.box(0x5a6066, 22, 2.5, -3.3, 3.6, 0.1, 1.5); for (const s of [-1.7, 1.7]) k.blk(0x5a6066, 22 + s, 0, -3.9, 0.08, 2.5, 0.08);
  Pr.sign(W, A.mural, 22, 1.4, -3.9, 3.3, 1.6); Pr.bench(W, 22, -3.5);
  Pr.car(W, -28, 6.2, 0xd04a3a, 0, 0); Pr.car(W, 31, 6.2, 0x3a8a6a, 0, 2);
}

function district2(W, A) {
  const k = W.solid, r = W.r;
  // sea wall and railing
  k.blk(0xd8c8b0, 20, -1.6, -4.4, 130, 1.75, 0.5);
  for (let x = -40; x <= 40; x += 2.5) k.cyl(0xf4f4f0, x, 0.15, -4.4, 0.05, 0.95, 6);
  k.add(P.cyl(6), 0x3a8ab0, 0, 1.1, -4.4, 0.05, 80, 0.05, 0, 0, Math.PI / 2);
  k.add(P.cyl(6), 0xf4f4f0, 0, 0.65, -4.4, 0.03, 80, 0.03, 0, 0, Math.PI / 2);
  // kiosk
  const kx = -6.5, kz = -5.2;
  k.blk(0xf6efe2, kx, -1.5, kz - 1.8, 5.4, 4.6, 3.6);
  for (let i = 0; i < 9; i++) k.box(0x7fd0d0, kx - 2.4 + i * 0.6, 0.5, kz + 0.01, 0.3, 1.0, 0.03);
  Pr.sign(W, A.inCafe, kx, 1.9, kz + 0.03, 4.2, 1.5, 0, 0.7);
  k.box(0xa8703f, kx, 1.12, kz + 0.25, 4.8, 0.1, 0.5);
  k.add(P.hip(0.4), 0xff7a59, kx, 3.1, kz - 1.6, 6.6, 1.3, 5.2);
  Pr.awning(W, kx, 3.05, kz, 5.2, 1.1, 0xff7a59, 0xffffff, 0.35);
  Pr.board(W, A.kiosk, kx, 4.75, kz - 1.2, 3.8, 0.9, 0xffffff, 0.7);
  for (const s of [-1.4, 1.4]) k.blk(0xffffff, kx + s, 3.8, kz - 1.3, 0.1, 0.6, 0.1);
  // surf club
  const sx = 17, sz = -9;
  k.blk(0xf4ecd8, sx, -1.5, sz - 4, 12, 5.0, 8); k.blk(0xf4ecd8, sx - 1, 3.5, sz - 4.5, 8, 2.8, 6);
  k.add(P.hip(0.5), 0xd0402a, sx - 1, 6.3, sz - 4.5, 9.2, 1.6, 7.2);
  k.box(0xffffff, sx, 3.55, sz + 0.6, 12.4, 0.25, 1.6);
  for (let i = -6; i <= 6; i += 1.5) k.blk(0xffffff, sx + i, 3.6, sz + 1.3, 0.08, 1.0, 0.08);
  k.box(0xffffff, sx, 4.6, sz + 1.3, 12.2, 0.08, 0.08);
  for (let i = 0; i < 4; i++) { k.blk(i % 2 ? 0xe8b020 : 0xc0302a, sx - 4.5 + i * 3, 0, sz + 0.06, 2.4, 2.6, 0.1); }
  for (let i = 0; i < 3; i++) Pr.windowAt(W, sx - 3.5 + i * 2.5, 5.0, sz - 1.48, 1.6, 1.3, 0xffffff, 0.9);
  Pr.board(W, A.slsc, sx, 3.0, sz + 1.5, 6.4, 0.9, 0xd0302a, 0.5);
  // tower
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.rod(0xffffff, [sx + 4.6 + a, 3.5, sz - 3 + b], [sx + 4.6 + a * 0.8, 8, sz - 3 + b * 0.8], 0.08);
  k.blk(0xffc21a, sx + 4.6, 8, sz - 3, 2.4, 1.6, 2.4); k.glow = -1.7; k.box(0x35506a, sx + 4.6, 9.0, sz - 1.79, 2.0, 0.7, 0.04); k.glow = 0;
  k.add(P.hip(0.1), 0xd0302a, sx + 4.6, 9.6, sz - 3, 3, 1, 3);
  // flags
  const flag = (x, y, z, h) => {
    k.cyl(0xeeeeee, x, y, z, 0.04, h, 6);
    const g = W.grass;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const c = (i < 2) === (j === 0) ? 0xe0202a : 0xffd21f, x0 = x + i * 0.3, y0 = y + h - 0.8 + j * 0.4;
      g.quad(c, [x0, y0, z], [x0 + 0.3, y0, z], [x0 + 0.3, y0 + 0.4, z], [x0, y0 + 0.4, z], undefined, [0, 0.4, 0.9], [i * 0.06, (i + 1) * 0.06, (i + 1) * 0.06, i * 0.06]);
    }
  };
  flag(sx + 4.6, 10.4, sz - 3, 2.2); flag(3, -1.2, -16, 4); flag(9, -1.2, -17, 4);
  // surfboards rack and umbrellas on the sand
  [0x7fe0d0, 0xffb040, 0xff6a8a, 0xf4f4f0].forEach((c, i) => k.add(P.sph(10, 8), c, kx + 3.4 + i * 0.55, 1.0, kz + 0.2, 0.26, 1.05, 0.05, -0.12, 0, 0.05));
  for (let i = 0; i < 9; i++) {
    const ux = -30 + i * 7 + r() * 3, uz = -11 - r() * 9; if (ux > 9 && ux < 25) continue;
    const c = [0xff5a5a, 0x3ab0e0, 0xffc21a, 0x5ac87a][i % 4];
    k.cyl(0xeeeeee, ux, -1.3, uz, 0.03, 2.3, 5); k.add(P.cyl(8, 0.05), c, ux, 1.15, uz, 1.3, 0.5, 1.3);
    k.box(jitter(c, r, 0.3), ux + 0.8, -1.18, uz + 0.8, 0.8, 0.03, 1.7, r());
  }
  for (const [x, z, h] of [[-14, -3.6, 7.5], [-1.2, -6.5, 8.5], [12.5, -6, 7.5], [27, -3.6, 8], [-24, -3.6, 7]]) palm(W, x, z, h);
  for (const x of [-32, -19, 32, 40]) pine(W, x, -6.5, 13 + r() * 4);
  for (let x = -30; x < 30; x += 1.6 + r() * 2) if (Math.abs(x - kx) > 3.5) tuft(W, x, 0, -3.9, 0.7, 0x7a9a50, 10, 0.3);
  Pr.bench(W, 3.5, -3.5); Pr.bench(W, -17, -3.5);
  Pr.lamp(W, -10.5, -3.9); Pr.lamp(W, 9.5, -3.9);
  Pr.festoon(W, [-10.5, 4.4, -3.9], [kx, 3.2, kz + 0.5], 0.3); Pr.festoon(W, [kx + 2.5, 3.2, kz + 0.5], [9.5, 4.4, -3.9], 1.0); Pr.festoon(W, [9.5, 4.4, -3.9], [11.2, 3.6, -7.6], 0.3);
  Pr.shop(W, -34, -5, 7, { wall: 0xf6efe2, trim: 0x1aa3a3, kick: 0x1aa3a3, frame: 0xffffff, inside: A.inSurf, sign: A.surf, awning: [0x1aa3a3, 0xffffff] });
  // headland and a distant pier
  for (let i = 0; i < 14; i++) Pr.rock(W, 60 + r() * 50, -1 + r() * 3, -40 - r() * 60, 6 + r() * 8, 0xb08060);
  W.solid.add(blob(1, 2, 0.15), 0x5a7a48, 95, 4, -80, 45, 14, 40);
  for (let i = 0; i < 8; i++) pine(W, 70 + i * 6, -60 - r() * 20, 14, 1);
  W.solid.add(blob(2, 2, 0.15), 0x6a7a68, -150, -4, -260, 110, 30, 50);
  // lighthouse
  k.cyl(0xf4f4f0, 88, 14, -70, 2.2, 14, 12, 0.7); k.cyl(0xd0302a, 88, 22, -70, 1.86, 2.5, 12, 0.93);
  k.glow = 2.2; k.cyl(0xffe0a0, 88, 28, -70, 1.3, 2, 10); k.glow = 0; k.add(P.dome(10, 4), 0xd0302a, 88, 30, -70, 1.7, 1.5, 1.7);
  W.glows.push([88, 29, -68, 14, 0xffd090]);
  // sail boats
  for (const [bx, bz, s] of [[-40, -90, 2], [30, -140, 2.5], [-90, -180, 3], [5, -230, 3]]) {
    k.ball(0xffffff, bx, -1.6, bz, 3 * s, 0.7 * s, 1 * s);
    k.add(P.prism(), 0xfff8f0, bx, -1, bz, 2.6 * s, 6 * s, 0.1);
  }
}

function between(W, x0, x1) {
  const r = W.r;
  for (let x = x0 + 6.5; x < x1 - 5; x += 13) {
    frontYard(W, x, 12.5);
    if (r() < 0.8) tree(W, x - 5.5, -5.5 - r() * 2, 6 + r() * 4, ['green', 'jacaranda', 'gum', 'flame', 'wattle'][Math.floor(r() * 5)]);
  }
  Pr.lamp(W, (x0 + x1) / 2, -2.55);
}

// ---------- terrain ----------

function hills(W, seed) {
  // Layered ridges far behind the suburb.
  const r = rng(seed);
  const layers = [[-150, 16, 0x4f7a4a, 0.012], [-260, 34, 0x4a6a6a, 0.008], [-420, 60, 0x5a6a8a, 0.005]];
  for (const [z, h, c, f] of layers) {
    const k = W.far, off = r() * 100;
    let prev = null;
    for (let x = -500; x <= 330; x += 12) {
      // Ridges sink toward the coast on the right.
      const coast = Math.max(0, Math.min(1, (districtX(2) + 60 - x - (-z) * 0.3) / 160));
      const y = (h * (0.55 + 0.45 * Math.sin(x * f + off) + 0.25 * Math.sin(x * f * 2.7 + off * 2) + 0.08 * Math.sin(x * f * 9 + off))) * coast - 6 * (1 - coast);
      const cur = [x, y];
      if (prev) {
        const top = col(c, 1.15), bot = col(c, 0.7);
        k.quad([bot, bot, top, top], [prev[0], -10, z + 40], [cur[0], -10, z + 40], [cur[0], cur[1], z], [prev[0], prev[1], z], undefined, [0, 0.75, 0.65]);
      }
      prev = cur;
    }
  }
}

function backdrop(W) {
  const r = W.r;
  // rows of backyards climbing gently behind districts 0 and 1
  for (let row = 0; row < 4; row++) {
    const z = -30 - row * 17, y = row * 2.2;
    for (let x = -110; x < districtX(1) + 42 - row * 14; x += 11 + r() * 6) {
      const nearD = Math.min(Math.abs(x), Math.abs(x - SPAN));
      if (r() < 0.55) Pr.house(W, x, z - r() * 5, { lod: true, y: y - 0.2, w: 9 });
      else if (r() < 0.12 && row > 1 && x > 40) { W.solid.push(0, y, 0); Pr.flats(W, x, z - 4, 12, 3 + Math.floor(r() * 3), [0xc8a080, 0xd8c8b0, 0xb87a60][row % 3]); W.solid.pop(); }
      tree(W, x + 6, z + 2 - r() * 8, (nearD < 16 && row < 2 ? 6 : 9) + r() * (nearD < 16 && row < 2 ? 3 : 8), ['gum', 'green', 'deep', 'gum', 'jacaranda'][Math.floor(r() * 5)], { lod: 1, y });
    }
  }
  // ground under the rising rows
  const g = W.ground;
  for (let i = 0; i < 6; i++) {
    const z0 = -24 - i * 17, z1 = z0 - 17, y0 = Math.max(0, (i - 0.4) * 2.2), y1 = (i + 0.6) * 2.2;
    g.quad(0x5f8a45, [-200, y0, z0], [districtX(1) + 50 - i * 14, y0, z0], [districtX(1) + 36 - i * 14, y1, z1], [-200, y1, z1], undefined, [0, 1, 0.13]);
  }
  // a water tower and a church spire as landmarks
  const k = W.solid;
  for (const [a, b] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) k.rod(0x8a8a90, [40 + a * 1.3, 4, -70 + b * 1.3], [40 + a, 20, -70 + b], 0.25);
  k.cyl(0xd8d0c0, 40, 20, -70, 4.5, 6, 16); k.add(P.cyl(16, 0.1), 0x8a5a4a, 40, 27, -70, 4.8, 2, 4.8);
  k.blk(0xc8b090, -45, 4, -75, 5, 16, 5); k.add(P.cyl(4, 0.02), 0x5a7a70, -45, 26, -75, 3.6, 12, 3.6, 0, Math.PI / 4);
}

function sea(group) {
  const mat = new THREE.ShaderMaterial({
    uniforms: U, fog: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: ATMO + NOISE + `varying vec3 vW;
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        vec2 p = vW.xz;
        float t = uTime;
        float dist = length(cameraPosition - vW);
        float att = 1.0 / (1.0 + dist * 0.02);
        vec2 g = vec2(vn(p * vec2(0.35, 1.2) + vec2(t * 0.3, t * 0.8)) + vn(p * vec2(0.9, 2.6) - vec2(t * 0.5, -t * 0.6)),
                      vn(p * vec2(0.5, 1.5) + 9.0 + t * 0.4) + vn(p * 2.3 + t)) - 1.0;
        vec3 n = normalize(vec3(g.x * 0.22 * att + g.x * 0.03, 1.0, g.y * 0.3 * att + g.y * 0.05));
        vec3 R = reflect(-V, n); R.y = abs(R.y);
        float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        float shore = smoothstep(-60.0, -26.0, vW.z);
        vec3 body = mix(vec3(0.02, 0.12, 0.25), vec3(0.05, 0.45, 0.45), shore) * (uSkyAmb + uSunCol * 0.25);
        vec3 c = mix(body, skyCol(R), clamp(fr * 1.1 + 0.1, 0.0, 1.0));
        float sp = max(dot(R, uSkySun), 0.0);
        c += uGlow * (pow(sp, 400.0) * 8.0 + pow(sp, 40.0) * 0.25);
        // rolling foam lines
        float wv = sin(vW.z * 0.9 - t * 1.4 + vn(p * 0.15) * 6.0);
        float foam = smoothstep(0.75, 1.0, wv) * smoothstep(-48.0, -30.0, vW.z) * (0.5 + vn(p * 1.5 + t * 0.2));
        foam += smoothstep(-31.0, -27.5, vW.z + sin(t + vW.x * 0.2) * 0.8);
        c = mix(c, (uSkyAmb + uSunCol * 0.5) * 0.9, clamp(foam, 0.0, 0.9));
        gl_FragColor = vec4(atmo(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1400).rotateX(-Math.PI / 2), mat);
  m.position.set(districtX(2) + 300, -1.9, -725);
  group.add(m);
}

function glowField(list) {
  // Camera-facing additive halos for lamps; brightness follows dusk.
  const n = list.length, pos = new Float32Array(n * 12), crn = new Float32Array(n * 8), cl = new Float32Array(n * 16), idx = [];
  list.forEach(([x, y, z, s, c], i) => {
    const cc = col(c);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => {
      pos.set([x, y, z], i * 12 + j * 3); crn.set([a, b], i * 8 + j * 2); cl.set([...cc, s], i * 16 + j * 4);
    });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('crn', new THREE.BufferAttribute(crn, 2)); g.setAttribute('cl', new THREE.BufferAttribute(cl, 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uNight: U.uNight, map: { value: glowTexture() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 crn; attribute vec4 cl; varying vec2 vU; varying vec3 vC; uniform float uNight;
      void main(){ vU = crn * 0.5 + 0.5; vC = cl.rgb * uNight * 0.4; vec4 mv = viewMatrix * vec4(position, 1.0); mv.xy += crn * cl.a; mv.z += 0.3; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(map, vU).a, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

function clouds(group) {
  const r = rng(99), k = new Kit();
  for (let i = 0; i < 16; i++) {
    const a = -1.5 + (i / 15) * 3.0 + (r() - 0.5) * 0.15, d = 700 + r() * 250;
    const cx = 90 + Math.sin(a) * d, cz = -Math.cos(a) * d, cy = 70 + r() * 90, s = 40 + r() * 45;
    const n = 7 + Math.floor(r() * 5);
    for (let j = 0; j < n; j++) {
      const u = j / (n - 1) - 0.5, rad = s * (1 - Math.abs(u) * 1.3) * (0.6 + r() * 0.5);
      const ox = u * s * 3.2, oy = rad * 0.35 + r() * rad * 0.4;
      k.add(blob(j % 4, 1, 0.12), (px, py) => { const v = Math.max(0, Math.min(1, (oy + py * rad) / (s * 1.1))); return [v, v, v]; },
        cx + ox * Math.cos(a), cy + oy, cz + ox * Math.sin(a) + (r() - 0.5) * s * 0.5, rad * 1.2, rad * 0.85, rad,
        0, 0, 0, { warp: (x, y, z) => [x, Math.max(y, -0.45), z] });
    }
  }
  const m = k.mesh(cloudMaterial(), false, false); m.frustumCulled = false;
  group.add(m);
  return m;
}

export function buildWorld(scene, q) {
  const { S, A } = paintSigns();
  const leafTex = leafAtlas(), signTex = S.texture();
  const mats = {
    solid: surface('solid'), leaf: surface('leaf'), ground: surface('ground'),
    card: surface('card', { map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide }),
    grass: surface('grass', { side: THREE.DoubleSide }),
    sign: surface('sign', { map: signTex }),
  };
  const cardDepth = swayDepth(leafTex), leafDepth = swayDepth();
  const root = new THREE.Group(); scene.add(root);
  const chunks = [];
  const make = (seed, ox, fn, near = true) => {
    const W = { r: rng(seed), solid: new Kit(), leaf: new Kit(), card: new Kit(), grass: new Kit(), ground: new Kit(), sign: new Kit(), far: new Kit(), glows: [], cards: q.cards, density: q.density, roadY: ROAD_Y };
    fn(W);
    const g = new THREE.Group(); g.position.x = ox;
    const add = (kit, mat, cast, recv, depth) => {
      if (!kit.n) return;
      const m = kit.mesh(mat, cast && near, recv);
      if (depth) m.customDepthMaterial = depth;
      g.add(m);
    };
    add(W.solid, mats.solid, true, true); add(W.leaf, mats.leaf, true, true, leafDepth); add(W.card, mats.card, q.cardShadows, true, cardDepth);
    add(W.grass, mats.grass, false, true); add(W.ground, mats.ground, false, true); add(W.sign, mats.sign, false, true); add(W.far, mats.solid, false, false);
    if (W.glows.length) g.add(glowField(W.glows));
    root.add(g); chunks.push({ g, x: ox, near });
    return W;
  };

  // Continuous ground: lawn, footpath, kerb, road, far verge.
  make(1, 0, W => {
    const g = W.ground, x0 = -220, x1 = districtX(2) + 200, coast = districtX(2) - 45;
    flat(g, 0x6a9a48, x0, coast, -26, BACK, 0);
    flat(g, 0x7a9a58, coast, x1, -4.4, BACK, 0);
    g.glow = -1; flat(g, 0xb4ab9e, x0, x1, BACK, KERB, 0); g.glow = 0;
    W.solid.box(0xb8b4ac, (x0 + x1) / 2, -0.06, KERB + 0.08, x1 - x0, 0.14, 0.16);
    g.glow = -0.3; flat(g, 0x55585e, x0, x1, KERB, 9, ROAD_Y); g.glow = 0;
    flat(g, 0x8a8a88, x0, x1, KERB + 0.16, KERB + 0.5, ROAD_Y + 0.005);
    for (let x = x0; x < x1; x += 6) flat(g, 0xe8e4d8, x, x + 3, 4.6, 4.75, ROAD_Y + 0.008);
    W.solid.box(0xb8b4ac, (x0 + x1) / 2, -0.06, 9.08, x1 - x0, 0.14, 0.16);
    flat(g, 0x6a9a48, x0, x1, 9.1, 80, 0);
    // beach
    const sand = col(0xe8d0a0), wet = col(0xb8a080);
    g.quad([sand, sand, sand, sand], [coast - 20, -1.2, -4.6], [x1 + 200, -1.2, -4.6], [x1 + 200, -1.25, -18], [coast - 20, -1.25, -18], undefined, [0, 1, 0]);
    g.quad([sand, sand, wet, wet], [coast - 20, -1.25, -18], [x1 + 200, -1.25, -18], [x1 + 200, -2.6, -36], [coast - 20, -2.6, -36], undefined, [0, 1, -0.07]);
    // headland closing the suburb off from the beach
    for (let i = 0; i < 8; i++) { const hx = coast - 12 - i * 13, hz = -32 - i * 13; W.solid.add(blob(i % 4, 2, 0.12), 0x5f7f4a, hx, -3, hz, 26, 9 + i * 1.5, 20); for (let j = 0; j < 3; j++) tree(W, hx + 8 + j * 5 - 6, hz + 6 - j * 5, 9, j % 2 ? 'gum' : 'deep', { lod: 1, y: 2 + i }); }
  }, false);
  root.children[0].children.forEach(m => (m.receiveShadow = true));

  make(10, districtX(0), W => district0(W, A));
  make(11, districtX(1), W => district1(W, A));
  make(12, districtX(2), W => district2(W, A));
  make(13, 49, W => between(W, -12, 12));
  make(14, -54, W => between(W, -24, 24));
  make(15, 128, W => { for (let i = 0; i < 4; i++) pine(W, -6 + i * 5, -8 - (i % 2) * 5, 11 + i); for (let i = 0; i < 6; i++) bush(W, -8 + i * 3.5, -4 - (i % 3), 1.1, i % 2 ? 'deep' : 'green'); });
  make(16, 0, W => { backdrop(W); hills(W, 5); }, false);

  // Foreground verge planting, kept low so it frames rather than hides.
  for (let i = -1; i < 4; i++) make(30 + i, i * 68, W => {
    const cx = 0;
    for (let x = cx - 34; x < cx + 34; x += 0.5 / W.density + W.r() * 0.6) tuft(W, x, 0, 9.4 + W.r() * 5, 0.35 + W.r() * 0.3, 0x5f9a40, 6, 0.3);
    for (let x = cx - 34; x < cx + 34; x += 5 + W.r() * 5) flowers(W, x, 10.5 + W.r() * 2, 3, 1.5, [0xffffff, 0xffd21f, 0xc070ff, 0xff7a9a], Math.floor(18 * W.density));
  });
  sea(root);
  const cl = clouds(root);
  return { root, chunks, clouds: cl, mats };
}
