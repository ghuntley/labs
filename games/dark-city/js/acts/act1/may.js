// May's cramped rooms above the Automat: a sitting room with a kitchenette, a bead curtain, and the bedroom beyond.
import { define, N, S, E, W } from './set.js';
import { room, C, leaf, windowIn, framed, radiator, tableLamp, rose, lightSwitch, coat, hat, cup, plate, bottle, tumbler, towel, books, litter, swingDoor, PR } from './arch.js';
import { ART, text, fill, blob, paper, spiral, speckle } from './art.js';
import { beadCurtain, place, shroud, heel, halos } from './pieces.js';
import { arc, archway, rrect } from './geo.js';

const H = 3.0;
const TRIM = ['woodPainted', { color: 0x4a3424, wear: 1.3 }];
const WALL = ['plaster', { color: 0x7e6a40, grime: 1.5 }];
const CREAM = ['woodPainted', { color: 0x6e7460, wear: 1.4 }];
const AMBER = 0xffb070, RED = 0xff4a30;

export const MAY = { radio: [-3.08, 0.95, 0.55], seat: [0.9, -0.75], seatYaw: -1.25, vanity: [4.5, -2.72], stool: [4.5, -2.05], arch: -1.0, teddy: [1.45, 1.3] };

const look = { amb: [0.1, 0.1, 0.07], gnd: [0.06, 0.05, 0.035], envI: 0.3, lampCast: 0.2, lampCol: [1, 0.8, 0.55], tame: 0.3, meter: 0.014, exp: 1.35, sat: 0.95, con: 1.13, olive: 0.55,
  shadow: [0.92, 1.06, 0.98], mid: [1.04, 1.04, 0.88], high: [1.04, 1.02, 0.94], haze: 0.8, vol: 1.1, fog: 0.01, fogCol: [0.018, 0.014, 0.01], rim: [0.1, 0.07, 0.06], fill: [0.075, 0.068, 0.058], vig: 0.9 };
const cold = { ...look, amb: [0.06, 0.075, 0.085], gnd: [0.035, 0.04, 0.045], meter: 0.011, exp: 1.45, sat: 0.8, lamps: 0.85, shadow: [0.85, 1.03, 1.14], mid: [0.96, 1.03, 1.02], high: [0.98, 1.02, 1.04], olive: 0.3, rim: [0.07, 0.09, 0.12], fill: [0.065, 0.07, 0.078] };

// ---------------------------------------------------------------- pictures
const floral = (bg, cols, n = 60, R = 22) => (g, w, h, r) => {
  fill(g, w, h, bg);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = R * (0.6 + r() * 0.7), c = r.pick(cols);
    g.fillStyle = 'rgba(70,90,50,.8)'; for (let j = 0; j < 3; j++) { g.beginPath(); g.ellipse(x + Math.cos(j * 2 + i) * s, y + Math.sin(j * 2 + i) * s, s * 0.7, s * 0.3, j * 2 + i, 0, 7); g.fill(); }
    g.fillStyle = c; for (let j = 0; j < 6; j++) { g.beginPath(); g.arc(x + Math.cos(j) * s * 0.4, y + Math.sin(j) * s * 0.4, s * 0.42, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(60,20,10,.5)'; g.beginPath(); g.arc(x, y, s * 0.22, 0, 7); g.fill();
  }
  speckle(g, w, h, r, 1500, 'rgba(0,0,0,.08)', 2);
};
const rugArt = (a, b2, c) => (g, w, h, r) => {
  fill(g, w, h, a); g.strokeStyle = b2; g.lineWidth = 14; g.strokeRect(24, 24, w - 48, h - 48); g.strokeStyle = c; g.lineWidth = 4; g.strokeRect(44, 44, w - 88, h - 88); g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = b2; g.beginPath(); g.moveTo(w / 2, 70); g.lineTo(w - 110, h / 2); g.lineTo(w / 2, h - 70); g.lineTo(110, h / 2); g.fill();
  g.fillStyle = a; g.beginPath(); g.ellipse(w / 2, h / 2, 70, 50, 0, 0, 7); g.fill();
  g.fillStyle = c; for (let i = 0; i < 12; i++) { const t = i / 12 * 6.28; g.beginPath(); g.arc(w / 2 + Math.cos(t) * 50, h / 2 + Math.sin(t) * 34, 7, 0, 7); g.fill(); }
  for (let x = 70; x < w - 60; x += 36) for (let y = 70; y < h - 60; y += 36) if (Math.abs(x - w / 2) / (w / 2 - 110) + Math.abs(y - h / 2) / (h / 2 - 70) > 1.15) { g.fillRect(x - 4, y - 4, 8, 8); }
  for (let i = 0; i < 10; i++) blob(g, r() * w, r() * h, 60 + r() * 80, 'rgba(30,20,10,.35)');
  speckle(g, w, h, r, 5000, 'rgba(0,0,0,.12)', 2);
};
// Wrought iron scrollwork for the folding screen.
const scrolls = (g, w, h) => {
  g.strokeStyle = '#3a302a'; g.lineCap = 'round'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
  g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  const rows = 7, rh = (h - 20) / rows;
  for (let j = 0; j < rows; j++) for (const q of [-1, 1]) {
    const cx = w / 2 + q * w * 0.23, cy = 10 + (j + 0.5) * rh, R = Math.min(w * 0.21, rh * 0.48);
    g.lineWidth = 9; spiral(g, cx, cy, R, 2.2, { dir: q * (j % 2 ? 1 : -1), ph: q > 0 ? Math.PI : 0, r0: 0.12 });
    g.beginPath(); g.moveTo(w / 2, cy); g.lineTo(cx - q * R, cy); g.stroke();
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.lineWidth = 7; g.stroke();
  }
};
const tiffany = (g, w, h, r) => {
  const cols = ['#d88a20', '#c84a20', '#e8c060', '#4a8a50', '#3a6aa0', '#e0a040'];
  fill(g, w, h, '#1a120c');
  for (let j = 0; j < 6; j++) for (let i = 0; i < 12; i++) { g.fillStyle = j > 3 ? cols[3 + ((i + j) % 2)] : cols[(i * 7 + j * 3) % 3]; if (r() < 0.2) g.fillStyle = cols[5]; g.beginPath(); const x = i * w / 12, y = j * h / 6, cw = w / 12, ch = h / 6; g.moveTo(x + 2, y + 3 + (i % 2) * 5); g.lineTo(x + cw - 2, y + 3 + ((i + 1) % 2) * 5); g.lineTo(x + cw - 2, y + ch - 2); g.lineTo(x + 2, y + ch - 2); g.fill(); }
};
const crayon = kind => (g, w, h, r) => {
  paper(g, w, h, r, '#e4dcc8', 0.4); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 5;
  const scrib = (x, y, ww, hh, c) => { g.strokeStyle = c; g.beginPath(); for (let i = 0; i < 14; i++) g.lineTo(x + (i % 2) * ww + r() * 6, y + i / 14 * hh); g.stroke(); };
  scrib(10, 10, w - 20, 50, 'rgba(80,120,200,.5)'); scrib(10, h - 50, w - 20, 40, 'rgba(70,150,60,.6)');
  if (kind === 0) { g.strokeStyle = '#c03020'; g.strokeRect(60, 100, 90, 80); g.beginPath(); g.moveTo(50, 100); g.lineTo(105, 55); g.lineTo(160, 100); g.stroke(); g.strokeStyle = '#e0a020'; g.beginPath(); g.arc(200, 50, 22, 0, 7); g.stroke(); for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(200 + Math.cos(i * 0.8) * 28, 50 + Math.sin(i * 0.8) * 28); g.lineTo(200 + Math.cos(i * 0.8) * 40, 50 + Math.sin(i * 0.8) * 40); g.stroke(); } }
  else if (kind === 1) { for (const [x, s, c] of [[90, 1, '#c03060'], [160, 0.65, '#3050c0']]) { g.strokeStyle = c; const y = h - 50; g.beginPath(); g.arc(x, y - 110 * s, 16 * s, 0, 7); g.moveTo(x, y - 94 * s); g.lineTo(x - 25 * s, y - 30 * s); g.lineTo(x + 25 * s, y - 30 * s); g.closePath(); g.moveTo(x - 10 * s, y - 30 * s); g.lineTo(x - 10 * s, y); g.moveTo(x + 10 * s, y - 30 * s); g.lineTo(x + 10 * s, y); g.moveTo(x - 35 * s, y - 70 * s); g.lineTo(x + 35 * s, y - 70 * s); g.stroke(); } text(g, 'ME + MOM', w / 2, 80, 24, { font: 'child', color: '#8030a0' }); }
  else for (let i = 0; i < 4; i++) { const x = 40 + i * 58, y = 110 + r() * 30; g.strokeStyle = '#308030'; g.beginPath(); g.moveTo(x, h - 40); g.lineTo(x, y); g.stroke(); g.fillStyle = r.pick(['#d04040', '#e0a020', '#c050c0', '#e07030']); for (let j = 0; j < 6; j++) { g.beginPath(); g.arc(x + Math.cos(j * 1.05) * 13, y + Math.sin(j * 1.05) * 13, 9, 0, 7); g.fill(); } }
};

// ---------------------------------------------------------------- furniture
// A lamp with a leaded glass shade.
function glassLamp(b, x, y, z, s = 1) {
  b.push(x, y, z, 0, 0, 0, s);
  b.with('brass', () => b.lathe(0, 0, 0, [[0.08, 0], [0.08, 0.02], [0.03, 0.05], [0.015, 0.12], [0.015, 0.36], [0, 0.37]], { seg: 10 }));
  b.keep(() => { const uv = b.pic('tiff'); b.grid(16, 4, (u, v) => { const a = u * 6.2832, r = 0.17 * Math.cos(v * 1.35) + 0.01; return [Math.cos(a) * r, 0.26 + Math.sin(v * 1.35) * 0.14, -Math.sin(a) * r]; }, { uv, two: true }); });
  b.pop();
}
function glassSconce(b, x, y) {
  b.with('brass', () => { b.turn(x, y, 0, [[0.06, 0], [0.06, 0.02], [0, 0.03]], { seg: 10 }); b.rod([x, y, 0], [x, y - 0.05, 0.12], 0.012); });
  b.keep(() => { const uv = b.pic('tiff'); b.grid(12, 4, (u, v) => { const a = (u - 0.5) * Math.PI, r = 0.05 + 0.13 * Math.sin(v * 1.9); return [x + Math.sin(a) * r, y - 0.12 + v * 0.3, 0.03 + Math.cos(a) * r]; }, { uv, two: true }); });
}
function cushion(b, x, y, z, c, yaw = 0, tilt = 0.3, s = 0.22) { b.keep(() => { C.cloth(b, c); b.at(x, y, z, yaw, () => b.box(0, 0, 0, s * 2, s * 2, s * 0.6, { c: true, bev: s * 0.28 }), -tilt); }); }

// A bed with a cloth cover, head toward -Z.
function bed(b, w, L, top, cover, o = {}) {
  const hw = w / 2, hl = L / 2, under = o.under ?? 0.3;
  b.use(o.frame || ['brass', { color: 0x8a7040 }]);
  for (const [z, h] of [[-hl, o.head || 1.15], [hl, o.foot || 0.8]]) {
    for (const q of [-1, 1]) { b.cyl(q * hw, 0, z, 0.022, h, { seg: 8 }); b.ball(q * hw, h + 0.03, z, 0.04, { seg: 8 }); }
    b.tube([[-hw, h - 0.1, z], [0, h + 0.04, z], [hw, h - 0.1, z]], 0.016, { n: 10 }); b.rod([-hw, under, z], [hw, under, z], 0.014);
    for (let i = 1; i < 8; i++) { const x = -hw + i * w / 8; b.rod([x, under, z], [x, h - 0.1 + 0.12 * (1 - (x / hw) ** 2), z], 0.008, { seg: 4 }); }
  }
  b.use(['fabric', { color: 0x9a9080 }]); b.box(0, under, 0, w - 0.04, top - under - 0.02, L - 0.04, { bev: 0.04 });
  b.use('rubber'); b.box(0, 0, -0.1, w - 0.5, under, L - 0.5, { bev: 0 });
  const uv = b.pic(cover), n = b.level > 1 ? 28 : 12, drop = o.drop ?? 0.3, z0 = -hl + L * 0.25;
  b.grid(n, n, (u, v) => {
    const x = (u - 0.5) * (w + drop * 2), z = z0 + v * (hl - z0 + drop * 0.6), ox = Math.max(0, Math.abs(x) - hw), oz = Math.max(0, z - hl + 0.03), over = Math.max(ox, oz);
    const ru = (Math.sin(x * 8 + z * 5) * Math.sin(z * 6 - x * 3) * 0.015) * (o.rumple ?? 1);
    return [Math.sign(x) * (Math.min(Math.abs(x), hw) + Math.min(ox, 0.03) + Math.sin(z * 13) * 0.01 * Math.min(1, ox * 8)), top + 0.012 + ru - over, Math.min(z, hl - 0.03) + Math.min(oz, 0.01), 0.85 + ru * 8];
  }, { uv, flip: true, two: true });
  b.use(['fabric', { color: 0xb0a898 }]);
  const np = w > 1.1 ? 2 : 1; for (let i = 0; i < np; i++) b.at((i - (np - 1) / 2) * w / 2, top + 0.05, -hl + 0.26, (i - 0.5) * 0.1, () => b.ball(0, 0, 0, Math.min(0.3, w / np / 2), { sy: 0.28, sz: 0.62, seg: 12 }), -0.15);
  b.shadeAt(0, 0, 0, w + 0.6, L + 0.5);
}

// A dressing table with a scalloped triple mirror.
function vanity(b, messy) {
  const wood = ['woodPainted', { color: 0x9a8a78, wear: 1.3 }], gilt = ['brass', { color: 0xa08048 }];
  b.use(wood); b.box(0, 0.72, 0, 1.15, 0.04, 0.48, { bev: 0.012 }); b.box(0, 0.6, 0, 1.08, 0.12, 0.44);
  for (const q of [-1, 1]) for (const z of [-0.19, 0.19]) b.lathe(q * 0.5, 0, z, [[0.018, 0], [0.025, 0.1], [0.018, 0.3], [0.03, 0.5], [0.025, 0.6]], { seg: 8 });
  // skirt
  const uv = b.pic('skirt'); b.drape(0, 0.12, 0.235, 1.1, 0.5, { folds: 9, depth: 0.015, uv, nv: 2 });
  for (const q of [-1, 1]) b.at(q * 0.55, 0, 0, q * Math.PI / 2, () => b.drape(0, 0.12, 0, 0.46, 0.5, { folds: 4, depth: 0.015, uv, nv: 1 }));
  // mirror
  const shape = (s, cx = 0) => { const P = []; for (let i = 0; i <= 40; i++) { const a = -Math.PI * 0.5 + i / 40 * Math.PI * 2, k = 1 + 0.06 * Math.cos(a * 8) * (Math.sin(a) > -0.3 ? 1 : 0); P.push([cx + Math.cos(a) * 0.3 * s * k, 1.22 + Math.sin(a) * 0.4 * s * k]); } P.pop(); return P; };
  b.use(gilt); b.extrude(shape(1.1), 0.03, 0, 0, -0.22);
  b.use('mirror', { color: 0x9a9890, rough: 0.1 }); b.extrude(shape(1), 0.005, 0, 0, -0.19);
  for (const q of [-1, 1]) b.at(q * 0.33, 0, -0.2, -q * 0.5, () => { b.use(gilt); b.extrude(archway(0.24, 0.62, 0.12, 8, q * 0.12, 0.86), 0.025); b.use('mirror', { color: 0x9a9890, rough: 0.1 }); b.extrude(archway(0.2, 0.58, 0.1, 8, q * 0.12, 0.88), 0.005, 0, 0, 0.025); });
  b.use(gilt); b.box(0, 0.76, -0.2, 0.06, 0.08, 0.03);
  // bottles, pots and brushes
  const r = b.r;
  for (let i = 0; i < (b.level ? 9 : 4); i++) { const x = (i % 2 ? 1 : -1) * r.range(0.15, 0.5), z = r.range(-0.12, 0.15); if (i % 3 === 2) { C.gloss(b, r.pick([0xc8a0a0, 0xd8d0c0, 0x8aa0b0])); b.cyl(x, 0.76, z, 0.04, 0.04, { seg: 10 }); } else bottle(b, x, 0.76, z, r.pick([0xc08040, 0x80a0c0, 0xc06070, 0x90b090]), r.range(0.35, 0.5), 2); }
  C.wood(b, 0x5a3a24); b.box(0.05, 0.76, 0.1, 0.2, 0.025, 0.06, { yaw: 0.4 });
  C.gloss(b, 0x6a1a24); b.box(-0.38, 0.76, -0.05, 0.2, 0.1, 0.14, { bev: 0.01 });
  glassLamp(b, 0.42, 0.76, -0.08, 0.9);
  if (b.level) { b.card('snap', -0.22, 1.5, -0.18, 0.09, 0.11, { rz: 0.2 }); b.card('snap2', 0.24, 1.42, -0.18, 0.08, 0.1, { rz: -0.15 }); }
  // stool
  b.at(messy ? 0.25 : 0, 0, 0.67, messy ? 0.6 : 0, () => { b.use(wood); for (let i = 0; i < 4; i++) b.cyl(Math.cos(i * 1.57 + 0.78) * 0.14, 0, Math.sin(i * 1.57 + 0.78) * 0.14, 0.015, 0.38, { seg: 6 }); C.cloth(b, 0x8a3a44); b.lathe(0, 0.36, 0, [[0.19, 0], [0.2, 0.05], [0.17, 0.09], [0, 0.1]], { seg: 14 }); });
}

// A cream bakelite wireless. The dial is lit separately.
function wireless(b) {
  const body = ['enamel', { color: 0x8a7448, grime: 0.8 }];
  b.use(body); b.extrude(rrect(0.42, 0.25, 0.07, 0, 0.135), 0.18, 0, 0, -0.09); b.box(0, 0, 0, 0.4, 0.02, 0.17);
  C.cloth(b, 0x6a5030); b.face(-0.08, 0.14, 0.092, 0.18, 0.15);
  b.use(body); for (let i = 0; i < 6; i++) b.box(-0.08, 0.075 + i * 0.026, 0.096, 0.19, 0.012, 0.01, { bev: 0 });
  b.use('brass'); b.ring(0.1, 0.15, 0.095, 0.075, 0.008, { seg: 20 });
  C.gloss(b, 0x4a2a18); for (const x of [0.04, 0.16]) b.turn(x, 0.045, 0.09, [[0.018, 0], [0.016, 0.02], [0, 0.022]], { seg: 10 });
}

// Three leaves of wrought iron scrollwork.
function scrollScreen(b) {
  const w = 0.55, h = 1.8;
  [[-w * 0.95, 0.12, 0.45], [0, 0, 0], [w * 0.95, 0.12, -0.45]].forEach(([x, z, a]) => b.at(x, 0, z, a, () => {
    b.use('iron', { color: 0x2a2420 }); for (const q of [-1, 1]) b.box(q * w / 2, 0, 0, 0.025, h, 0.025, { bev: 0 }); b.box(0, h - 0.02, 0, w, 0.025, 0.025, { bev: 0 }); b.box(0, 0.08, 0, w, 0.025, 0.025, { bev: 0 });
    b.card('scroll', 0, h / 2 + 0.04, 0, w, h - 0.1);
  }));
}

function kitchenette(b, messy) {
  // drawn against a wall, 2.2 m wide
  b.use(CREAM); b.box(0, 0.1, 0.28, 1.5, 0.76, 0.56); b.use('rubber'); b.box(0, 0, 0.26, 1.46, 0.1, 0.5, { bev: 0 });
  b.use(CREAM); for (let i = 0; i < 3; i++) { const x = -0.5 + i * 0.5; b.box(x, 0.16, 0.565, 0.44, 0.5, 0.02, { bev: 0.008 }); b.box(x, 0.7, 0.565, 0.44, 0.12, 0.02, { bev: 0.006 }); }
  b.use('chrome'); for (let i = 0; i < 3; i++) { b.box(-0.5 + i * 0.5, 0.755, 0.585, 0.1, 0.015, 0.02); b.ball(-0.5 + i * 0.5 + 0.16, 0.58, 0.585, 0.015, { seg: 6 }); }
  b.use(['linoleum', { color: 0x6a3a30 }]); b.box(0, 0.86, 0.3, 1.54, 0.04, 0.6, { bev: 0.01 });
  b.use(['tileWhite', { color: 0x8a9080, grime: 1.4 }]); b.face(0.34, 1.2, 0.04, 2.2, 0.6);
  // basin and taps
  b.use(['porcelain', { color: 0xb8b4a4 }]); b.box(-0.3, 0.9, 0.3, 0.5, 0.012, 0.38, { bev: 0.005 }); C.matte(b, 0x3a3a36); b.flat(-0.3, 0.913, 0.31, 0.4, 0.28);
  b.use('chrome'); b.tube([[-0.3, 0.9, 0.08], [-0.3, 1.08, 0.08], [-0.3, 1.08, 0.2], [-0.3, 1.03, 0.22]], 0.012, { n: 8 }); for (const q of [-0.1, 0.1]) b.cyl(-0.3 + q, 0.9, 0.08, 0.02, 0.05, { seg: 6 });
  // wall cupboards and an open shelf of tins
  b.use(CREAM); b.box(-0.2, 1.5, 0.16, 1.1, 0.65, 0.32); for (const q of [-0.47, 0.07]) b.box(q, 1.55, 0.325, 0.48, 0.55, 0.02, { bev: 0.008 });
  b.use('chrome'); for (const q of [-0.27, -0.13]) b.ball(q, 1.62, 0.345, 0.015, { seg: 6 });
  b.use(CREAM); for (const y of [1.45, 1.8]) b.box(0.95, y, 0.12, 1.0, 0.03, 0.24);
  const r = b.r;
  for (const y of [1.48, 1.83]) for (let i = 0; i < 7; i++) { if (!b.level && i % 2) continue; const x = 0.55 + i * 0.135, h = r.range(0.1, 0.2); C.paint(b, r.pick([0x8a3a2a, 0xb09040, 0x4a6a5a, 0xc8c0a8, 0x5a6a8a])); if (i % 3) b.cyl(x, y, 0.12, 0.05, h, { seg: 10 }); else b.box(x, y, 0.12, 0.1, h + 0.04, 0.07); }
  for (let i = 0; i < 4; i++) plate(b, 0.3, 0.9 + i * 0.014, 0.3, 0.11);
  cup(b, 0.55, 0.9, 0.4); cup(b, 0.62, 0.9, 0.22, 0x90a8a0); bottle(b, 0.1, 0.9, 0.12, 0xc8c8c0, 0.8, 1); bottle(b, 0.65, 0.9, 0.1, 0x6a3a14, 0.9);
  towel(b, -0.3, 0.66, 0.6, 0.25, 0.3, 0x9a8a70);
  // two-ring stove
  b.at(1.12, 0, 0.3, 0, () => {
    b.use(['enamel', { color: 0xa8a898, grime: 1.3 }]); b.box(0, 0.1, 0, 0.6, 0.78, 0.56, { bev: 0.02 }); b.box(0, 0.88, -0.25, 0.6, 0.25, 0.06);
    b.use('iron'); for (const q of [-0.14, 0.14]) { b.cyl(q, 0.88, 0.05, 0.1, 0.015, { seg: 12 }); b.cyl(q * 1.3, 0, 0.2, 0.02, 0.1, { seg: 6 }); b.cyl(q * 1.3, 0, -0.2, 0.02, 0.1, { seg: 6 }); }
    b.box(0, 0.25, 0.285, 0.44, 0.4, 0.01); b.use('chrome'); b.rod([-0.18, 0.6, 0.32], [0.18, 0.6, 0.32], 0.012);
    C.gloss(b, 0x7a2a20); b.lathe(-0.14, 0.895, 0.05, [[0.09, 0], [0.1, 0.06], [0.07, 0.13], [0.03, 0.15], [0, 0.16]], { seg: 12 }); b.rod([-0.06, 0.95, 0.05], [0.0, 1.02, 0.05], 0.015); b.ring(-0.14, 1.05, 0.05, 0.06, 0.008, { arc: Math.PI, seg: 8 });
  });
  if (messy) { C.gloss(b, 0xd8d2c4); for (let i = 0; i < 6; i++) b.box(r.range(-0.6, 0.6), 0.005, r.range(0.8, 1.3), 0.06, 0.01, 0.05, { yaw: r() * 3, bev: 0 }); }
}

// Later visits ask for a dimmer light than the first.
const chill = (R, g) => { if (g.look === 'dim' && g.kit.def.lookOpts === look) g.kit.vary({ lookOpts: cold }); };

export default define({ look: 'warm', lookOpts: look, load: chill, env: { probe: [0, 1.6, 0] }, mats: ['plaster', 'woodPainted', 'floorboards', 'fabric', 'brass'] }, (s, k, o) => {
  const after = !!o.after, L = after ? 0.55 : 1;
  if (after) k.vary({ look: 'dim', lookOpts: cold });

  // ---------------------------------------------------------------- pictures
  s.file('rosewall', { surf: true, kind: 'paper', grime: 0.8, color: 0xb0a090, flat: 0x8a7060, or: 'wallpaper' });
  s.pic('view', 512, 384, ART.city({ density: 0.2, signs: [['EAT', '#ff5030', 0.4, 0.55], ['HOTEL', '#60c0a0', 0.8, 0.35]], signK: 0.12 }), 'lit');
  s.pic('tiff', 256, 128, tiffany, 'lit');
  s.pic('dial', 128, 128, (g, w) => { fill(g, w, w, '#e8b060'); blob(g, 64, 64, 64, 'rgba(255,240,200,.8)', 'rgba(120,60,10,.6)'); g.strokeStyle = '#3a2008'; g.lineWidth = 3; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.28; g.beginPath(); g.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); g.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); g.stroke(); } g.strokeStyle = '#a01010'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 64); g.lineTo(100, 30); g.stroke(); }, 'lit');
  s.pic('scroll', 256, 800, scrolls, 'cut');
  s.pic('quilt', 512, 512, floral('#6a2420', ['#b88a50', '#c8b090', '#a04a38'], 110, 16));
  s.pic('patch', 256, 256, (g, w, h, r) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = r.pick(['#8a6a7a', '#6a7a8a', '#b0a080', '#7a8a6a', '#a07060']); g.fillRect(i * 32, j * 32, 32, 32); g.strokeStyle = 'rgba(40,30,20,.4)'; g.strokeRect(i * 32, j * 32, 32, 32); } });
  s.pic('skirt', 256, 128, floral('#a87a78', ['#e0c0b0', '#8a3a44'], 30, 10));
  s.pic('throw', 256, 256, floral('#5a4a2a', ['#b07a30', '#8a3a2a', '#c8b080'], 30, 18));
  s.pic('rug', 512, 360, rugArt('#5a2420', '#2a2a34', '#a88a58'));
  s.pic('rug2', 384, 270, rugArt('#4a3a4a', '#7a5a40', '#b0a080'));
  s.pic('gingham', 128, 128, (g, w, h) => { fill(g, w, h, '#d8d0c0'); g.fillStyle = 'rgba(160,40,40,.45)'; for (let i = 0; i < 8; i++) { g.fillRect(i * 16, 0, 8, h); g.fillRect(0, i * 16, w, 8); } });
  for (let i = 0; i < 3; i++) s.pic('kid' + i, 256, 220, crayon(i));
  s.photo('art', 'painting4', 320, 240); s.photo('art2', 'painting0', 320, 190);
  s.photo('snap', 'portrait2', 80, 100); s.photo('snap2', 'portrait5', 80, 100); s.photo('snap3', 'may', 120, 150);
  s.pic('cal', 160, 240, ART.calendar());
  s.pic('mag', 160, 210, ART.poster('SCREEN', 'ROMANCES  10¢', '#8a2a3a', '#d8c8b0', 3));
  s.pic('mag2', 160, 210, ART.poster('TRUE STORY', 'NOVEMBER', '#2a4a6a', '#d8ccb0', 1));
  s.photo('drawing', 'drawing', 256, 190);
  if (after) s.pic('spirals', 512, 512, (g, w, h, r) => { g.lineCap = 'round'; for (const [x, y, R, t, r0] of [[256, 256, 230, 3, 0.5], [90, 120, 45, 3, 0]]) for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(50,10,8,${0.3 - i * 0.07})`; g.lineWidth = (R > 100 ? 10 : 6) * (1 - i * 0.2); g.setLineDash([70 + r() * 60, 10, 30, 6]); spiral(g, x + i, y, R, t, { r, wob: 3, ph: i * 0.05, r0 }); } g.setLineDash([]); }, 'clear');
  s.sheetOpts = { lit: { k: after ? 0.9 : 1.5 }, cut: { rough: 0.45, metal: 0.3, kind: 'metal' } };

  // ---------------------------------------------------------------- shell
  const AZ = MAY.arch, AW = 2.0, AH = 2.45;
  const live = room(s, -3.5, -3, 3.4, 3, { h: H, wall: WALL, floor: ['floorboards', { color: 0x4a3424 }], ceil: ['plaster', { color: 0x7a7058, grime: 1.5 }], trim: TRIM, crownH: 0.14, picture: 2.55,
    dado: { h: 0.95, mat: ['woodPainted', { color: 0x5a4a30, wear: 1.3 }], boards: 0.12 },
    gaps: { e: [{ at: AZ, w: AW, h: AH, pass: true, casing: false, reveal: TRIM }], n: [{ at: 1.7, w: 1.3, h: 1.6, y: 0.9 }], s: [{ at: -1, w: 1.0, h: 2.2, reveal: TRIM }] } });
  const bedr = room(s, 3.6, -3, 7.5, 1.5, { h: H, wall: b => b.img('rosewall'), tile: 0.9, floor: ['floorboards', { color: 0x4a3424 }], ceil: ['plaster', { color: 0x7a6a60, grime: 1.5 }], trim: TRIM, crownH: 0.12, revealMat: ['plaster', { color: 0x8a7060 }],
    gaps: { w: [{ at: AZ, w: AW, h: AH, pass: true, bare: true }], n: [{ at: 6.3, w: 1.1, h: 1.5, y: 1.0 }] } });
  s.slab(3.3, AZ - 1, 3.7, AZ + 1);
  // the arch and its beads
  const archShape = archway(AW, AH, 0.45, 14);
  for (const [x, yaw] of [[3.4, W], [3.6, E]]) s.g(b => b.at(x, 0, AZ, yaw, () => {
    b.use(x < 3.5 ? WALL : ['plaster', { color: 0x8a7060 }]);
    for (const q of [-1, 1]) b.extrude([...arc(0, AH - 0.45, AW / 2, q > 0 ? 0 : Math.PI, Math.PI / 2 - q * 0.02, 8, 0.45), [q * 0.02, AH + 0.01], [q * (AW / 2 + 0.01), AH + 0.01]], 0.1, 0, 0, -0.1);
    b.use(TRIM); b.tube([...archShape.slice(1), archShape[0]].map(p => [p[0] * 1.02, p[1] + (p[1] > 1 ? 0.02 : 0), 0.01]), 0.035, { hard: true, seg: 6 });
  }));
  s.g(b => { b.use(TRIM); b.box(3.5, 0, AZ, 0.24, 0.015, AW, { bev: 0 }); });
  k.draw(place(3.5, 0, AZ, beadCurtain(AW - 0.1, 2.2, [0xa01818, 0xd8c8b0, 0x701010, 0xc06030], { mix: true, glow: 0x140202, gap: 0.085, per: 26, r: 0.013 }), E));

  // ---------------------------------------------------------------- sitting room
  s.g(b => { b.lie('rug', -0.9, 0.006, -1.0, 3.0, 2.1); b.lie('rug2', 5.2, 0.006, 0.5, 1.8, 1.25, 0.1); rose(b, 0, H, 0, 0.3); });
  // sofa heaped with cushions and a throw
  s.prop('sofa', -1, -2.45, S, { variant: 'poor', color: 0x6a2a24 });
  s.g(b => {
    const uv = b.pic('throw');
    // a throw over the arm of the sofa
    b.grid(12, 12, (u, v) => { const a = (v - 0.5) * 5, z = -2.7 + u * 0.6, f = Math.sin(u * 18) * 0.012, over = Math.max(0, Math.abs(a) - 1.5); return [-0.13 + Math.sin(Math.max(-1.5, Math.min(1.5, a))) * 0.13 + Math.sign(a) * (over * 0.04 + f), 0.56 + Math.cos(Math.max(-1.5, Math.min(1.5, a))) * 0.1 - over * 0.3, z, 0.8 + f * 12]; }, { uv, two: true });
    cushion(b, -1.68, 0.66, -2.55, 0xa87a30, 0.4); cushion(b, -0.35, 0.66, -2.55, 0x7a3a50, -0.4);
    if (after) cushion(b, -0.2, 0.08, -0.9, 0x4a5a4a, 1, 1.5); else cushion(b, -0.55, 0.64, -2.5, 0x4a5a4a, -0.1, 0.4, 0.18);
  });
  live.n.on(-1, b => framed(b, 'art', 0, 1.75, 1.0, 0.75, { gilt: true, mat: ['brass', { color: 0x8a6a38 }], fw: 0.07, rz: after ? 0.08 : 0 }));
  // standard lamp in the corner
  s.g(b => b.at(-2.75, 0, -2.5, 0, () => {
    b.use('brass'); b.lathe(0, 0, 0, [[0.16, 0], [0.15, 0.03], [0.03, 0.08], [0.015, 0.2], [0.015, 1.35]], { seg: 10 });
    b.glow(after ? 0x806050 : 0xff8a50, after ? 0.5 : 1.5); b.grid(24, 3, (u, v) => { const a = u * 6.2832, r = 0.26 - v * 0.12; return [Math.cos(a) * r, 1.25 + v * 0.3, -Math.sin(a) * r, 0.7 + 0.4 * Math.sin(v * 3) - (Math.round(u * 24) % 2) * 0.12]; }, { two: true });
    C.cloth(b, 0x8a2a20); b.cyl(0, 1.19, 0, 0.262, 0.06, { open: true, seg: 20 });
  }));
  k.block(-2.75, 0, -2.5, 0.3, 1.5, 0.3);
  s.light(-2.6, 1.45, -2.3, 9 * L, 0xff9a60, 8, { priority: 2, shadow: !after });

  // low table
  s.prop('coffeeTable', -1, -1.15, after ? 0.25 : 0, { variant: 'poor' });
  if (!after) {
    s.puts([['ashtray', -0.8, 0.45, -1.1, 0], ['bottle', -1.3, 0.45, -1.2, 0, 'wine']]);
    s.g(b => { tumbler(b, -1.15, 0.45, -1.05, 0x6a1018); tumbler(b, -1.38, 0.45, -1.02, 0x6a1018); b.lie('mag', -0.68, 0.455, -1.25, 0.2, 0.26, 0.3); b.lie('mag2', -0.98, 0.453, -1.28, 0.2, 0.26, -0.2); });
    s.emit('cigarette', -0.8, 0.5, -1.1, 0.3);
  } else { s.bit('bottleDown', -0.4, 0, -0.75, 1); s.bit('glass', -1.6, 0, -0.7); s.some(b => { b.lie('mag', -1.2, 0.012, -0.6, 0.2, 0.26, 1); b.lie('mag2', -0.6, 0.012, -0.55, 0.2, 0.26, 2); }); }

  // sideboard with the wireless and telephone
  s.prop('sideboard', -3.12, 0.8, E, { variant: 'plain', color: 0x6a4a30, state: after ? { open: 0.7 } : undefined });
  const [rx, ry, rz] = MAY.radio;
  k.thing('radio', { at: [rx, ry, rz], yaw: E + 0.15, lift: 0.14, size: 0.25, prop: 'radio' }, t => t.draw(async c => {
    await s.piece(wireless)(c);
    let dial; await s.piece(b => { const uv = b.pic('dial'); b.disc(0.1, 0.15, 0.093, 0.07, { uv, seg: 20 }); }, { shadow: false, then: g => { dial = g; } })(c);
    const l = c.R.light({ type: 'point', pos: [0.1, 0.15, 0.3], color: 0xffa040, intensity: 0, range: 2, parent: c.root });
    return { set: v => { dial.visible = v > 0.05; l?.set({ intensity: 1.2 * v }); }, dispose: () => l?.remove() };
  }));
  k.item('phone', 'phone', -3.1, 0.95, 1.3, E - 0.3);
  s.g(b => { glassLamp(b, -3.15, 0.95, 0.15, 1.1); b.use(['fabric', { color: 0xb8b0a0 }]); b.flat(-3.12, 0.953, 0.8, 0.3, 1.3); });
  s.put('vase', -3.15, 0.95, 1.0, 0, { variant: 'poor', s: 0.8 });
  s.light(-2.7, 1.5, 0.1, 3.2 * L, AMBER, 5.5);
  live.w.on(0.8, b => { framed(b, 'art2', 0, 1.75, 0.9, 0.54, { mat: TRIM, fw: 0.05 }); framed(b, 'snap3', -0.75, 1.6, 0.16, 0.2, { mat: 'brass', fw: 0.02 }); framed(b, 'snap', 0.72, 1.68, 0.14, 0.18, { mat: TRIM, fw: 0.02, rz: 0.05 }); });
  live.w.on(-1.2, b => { radiator(b, 0, 0.9, 0.65); b.use(TRIM); b.box(0, 1.5, 0.1, 0.9, 0.03, 0.2); books(b, -0.4, 0.1, 1.53, 0.1, { h: 0.22, d: 0.16 }); }, 0);
  s.prop('clockWall', -3.39, -1.2, E, { y: 1.95, variant: 'poor' });

  // window with the street's neon behind net curtains
  live.n.on(1.7, b => {
    windowIn(b, 1.3, 1.6, 0.9, { mat: TRIM, view: 'view', back: 2.2, blinds: 0.45, tilt: 0.7, rows: 1, curtain: 0x6a1a1c, tie: 0.42, valance: true });
  });
  live.n.beam(1.7, 1.7, [1.3, 1.6], 'blinds', after ? 260 : 200, after ? 0x90a8c8 : 0xff6a48, { drop: 0.55, slant: -0.35, slats: 12, cast: false, shadow: after, priority: after ? 3 : 1, shaft: { length: 4.5, intensity: 0.4 } });
  if (!after) live.n.light(1.7, 1.8, 0.5, 3, RED, 5, { flicker: 'neon', cast: false });
  s.prop('plant', 3.0, -2.6, 0.5, { variant: 'poor', s: 0.9 });

  // John's armchair
  const [cx, cz] = MAY.seat;
  s.prop('armchair', cx, cz, MAY.seatYaw, { variant: 'poor', color: 0x5a5a34, solid: false });
  k.mark('chair', cx + Math.sin(MAY.seatYaw) * 0.08, cz + Math.cos(MAY.seatYaw) * 0.08, MAY.seatYaw);

  // kitchenette on the south wall
  live.s.on(1.15, b => kitchenette(b, after));
  s.solid(0.82, 0, 2.7, 2.2, 0.9, 0.6);
  live.s.on(1.15, b => { b.card('kid2', -0.47, 1.85, 0.34, 0.2, 0.17, { rz: 0.06 }); });
  live.e.on(0.75, b => b.card('cal', 0, 1.6, 0.01, 0.26, 0.39));
  s.g(b => { b.use('brass'); b.cyl(0.8, 2.3, 2.2, 0.008, 0.7, { seg: 4 }); b.glow(0xffa060, after ? 0.2 : 0.7); b.lathe(0.8, 2.12, 2.2, [[0.16, 0], [0.12, 0.1], [0.03, 0.18]], { seg: 14 }); b.glow(0xffc890, after ? 0.3 : 2.5); b.disc(0.8, 2.13, 2.2, 0.15, { up: true, back: true }); });
  if (!after) s.spot(0.8, 2.05, 2.1, [0.8, 0, 2.3], 14, 0xffc088, 1.0, { priority: 1, penumbra: 0.8, range: 6 });

  // front door, stained glass lamp and hats
  live.s.on(-1, b => {
    b.use(TRIM); b.frame(PR.casing(0.12, 0.04), 0, 1.1, 0, 1.0, 2.2, { open: true });
    // landing outside
    b.at(0, 0, -0.2, 0, () => {
      b.use(['floorboards', { color: 0x3a2c20 }]); b.flat(0, 0, -0.9, 4, 1.8);
      b.use(['plaster', { color: 0x5a5a48 }]); b.flat(0, 2.8, -0.9, 4, 1.8, { down: true }); b.face(0, 1.4, -1.8, 4, 2.8);
      for (const q of [-1, 1]) b.at(q * 2, 0, -0.9, -q * Math.PI / 2, () => b.face(0, 1.4, 0, 1.8, 2.8));
      b.at(0, 0, 0, Math.PI, () => { b.face(-1.25, 1.4, 0, 1.5, 2.8); b.face(1.25, 1.4, 0, 1.5, 2.8); b.face(0, 2.5, 0, 1, 0.6); });
      b.with(['glassFrosted', { emit: 0xa0c0d0, emitK: 0.6, color: 0x708088 }], () => b.face(0.3, 1.6, -1.79, 0.8, 1.2));
      b.use(TRIM); for (const q of [-0.1, 0.3, 0.7]) b.box(q, 1.0, -1.77, 0.04, 1.2, 0.04, { bev: 0 }); b.box(0.3, 1.6, -1.77, 0.8, 0.04, 0.04, { bev: 0 });
    });
    glassSconce(b, 0.9, 1.85); lightSwitch(b, 0.72, 1.2);
    b.use(TRIM); b.box(1.65, 1.75, 0.015, 0.8, 0.1, 0.03);
    [[1.4, 1.82, 0xb09a70, 1.3], [1.85, 1.8, 0x6a2030, 1.0], [1.62, 1.45, 0x2a3a4a, 0.95]].forEach(([x, y, c, sc]) => b.at(x, y, 0.06, 0, () => hat(b, 0, 0, 0, c, sc), 1.35));
    coat(b, 1.7, 1.3, 0.02, 0x3a4a3a, 0.9);
  });
  live.s.light(-1.95, 1.85, 0.35, 3.5 * (after ? 0.7 : 1), 0xffa860, 5);
  s.light(-1, 2.0, 4.2, 4, 0xa0b8c8, 4);
  swingDoor(s, 'entry', -0.5, 3.1, N, (b, w) => leaf(b, w, 2.18, { mat: ['woodPainted', { color: 0x3e3028, wear: 1.3 }] }), { w: 1.0, v: after ? 0.25 : 0 });

  // the child's corner behind the iron screen
  s.g(b => b.at(2.2, 0, 1.85, 0.6 + Math.PI, () => scrollScreen(b)));
  k.block(2.2, 0, 1.85, 1.4, 1.8, 0.3, { yaw: 0.6 });
  s.g(b => {
    b.at(2.98, 0, 2.25, 0, () => bed(b, 0.7, 1.35, 0.42, 'patch', { under: 0.2, head: 0.7, foot: 0.55, drop: 0.18, frame: ['painted', { color: 0x8a9098 }] }));
    // toy box, blocks and a doll
    b.at(2.3, 0, 2.78, N, () => { C.paint(b, 0x4a6a8a); b.box(0, 0, 0, 0.6, 0.36, 0.36, { bev: 0.01 }); C.paint(b, 0xb08a40); b.box(0, 0.36, 0, 0.63, 0.04, 0.39); });
    const r = b.r; for (let i = 0; i < b.n(10); i++) { C.paint(b, r.pick([0xa03a30, 0xc8a030, 0x3a6a90, 0x4a8a50])); b.box(2.2 + r() * 0.35, i > 7 ? 0.05 : 0, 2.3 + r() * 0.2, 0.05, 0.05, 0.05, { yaw: r() * 3, bev: 0 }); }
    // paper stars strung over the cot
    b.use('rubber'); b.cable([3.38, 2.3, 1.5], [3.38, 2.3, 2.95], 0.15, 0.003);
  });
  k.block(2.98, 0, 2.25, 0.7, 0.5, 1.35); k.block(2.3, 0, 2.78, 0.6, 0.4, 0.36);
  live.e.on(null, (b, w) => { b.card('kid0', w.l(1.9), 1.25, 0.03, 0.3, 0.26, { rz: 0.05 }); b.card('kid1', w.l(2.3), 1.4, 0.03, 0.3, 0.26, { rz: -0.06 }); b.card('kid2', w.l(2.65), 1.2, 0.03, 0.26, 0.22, { rz: 0.08 }); });
  s.g(b => { b.glow(0xffb070, 2.5); b.ball(3.3, 0.75, 2.85, 0.06, { seg: 8 }); });
  s.light(3.0, 1.3, 2.5, 4, 0xb8a0e8, 4, { cast: false });
  s.bit('toys', 2.3, 0.4, 2.78, 0.5, { keep: true });
  k.item('teddy', 'teddy', MAY.teddy[0], 0, MAY.teddy[1], -2.2);

  // ---------------------------------------------------------------- bedroom
  s.solid(6.35, 0, -1.25, 2.05, 0.8, 1.45, { cam: false });
  s.g(b => b.at(6.35, 0, -1.25, W, () => { bed(b, 1.45, 2.05, 0.58, 'quilt', { under: 0.36, drop: 0.2, rumple: after ? 2.2 : 1 }); cushion(b, 0.2, 0.72, -0.5, 0xb08030, 0.3, 0.5, 0.18); }));
  const [vx, vz] = MAY.vanity;
  s.solid(vx, 0, vz, 1.15, 0.8, 0.5, { cam: false });
  s.g(b => b.at(vx, 0, vz, 0, () => vanity(b, after)));
  s.light(vx + 0.4, 1.25, vz + 0.35, 6 * (after ? 0.6 : 1), 0xffb078, 6, { priority: 2 });
  s.light(vx - 0.3, 2.2, vz + 1.2, 3 * L, 0xff9070, 5);
  bedr.n.on(6.3, b => windowIn(b, 1.1, 1.5, 1.0, { mat: TRIM, view: 'view', back: 2, vk: 0.7, curtain: 0x5a2a3a, short: true, tie: 0.4, rows: 1, shade: 0.4, shadeCol: 0x9a6a58 }));
  bedr.n.beam(6.3, 1.7, [1.1, 1.4], 'window', after ? 160 : 90, after ? 0x8098c0 : 0xc06050, { drop: 0.6, slant: 0.3, shadow: false, cast: false });
  s.prop('nightstand', 7.25, -2.4, W, { variant: 'poor', s: 0.9, solid: false });
  s.g(b => tableLamp(b, 7.28, 0.585, -2.4, { glow: 0xff7050, k: after ? 0.6 : 1.6, s: 1.2 }));
  s.light(7.0, 1.0, -2.3, 3.5 * L, 0xff7050, 5, { cast: false });
  // wardrobe and clothes
  s.prop('wardrobe', 6.6, 1.18, N, { variant: 'poor', color: 0x6a5040, state: { open: after ? 0.9 : 0.35 } });
  s.prop('dresser', 4.6, 1.22, N, { variant: 'poor', color: 0x7a6458, state: after ? { open: 0.8 } : undefined });
  s.puts([['photo', 4.3, 0.9, 1.3, N + 0.3, 'family'], ['vase', 4.95, 0.9, 1.3, 0, 'plain']]);
  s.bit('hatbox', 6.4, 1.94, 1.2, 0.3, { keep: true }); s.bit('hatbox', 6.85, 1.94, 1.2, 1, { v: 1 });
  bedr.s.on(5.55, b => { b.use('brass'); b.rod([0, 1.75, 0], [0, 1.78, 0.1], 0.01); coat(b, 0, 1.76, 0.03, 0x8a1a24, 1.2); coat(b, 0.05, 1.7, 0.08, 0x2a2a3a, 1.0); });
  bedr.e.on(0.6, b => framed(b, 'art', 0, 1.6, 0.5, 0.38, { gilt: true, mat: 'brass', fw: 0.04 }));
  s.puts([['shoes', 5.5, 0, 0.95, 2.6, 'heels'], ['shoes', 4.0, 0, 0.9, 0.4, 'slippers']]);
  s.g(b => { // a small chandelier
    b.at(5.5, H, -0.6, 0, () => { b.use('brass'); b.cyl(0, -0.45, 0, 0.01, 0.45, { seg: 5 }); for (let i = 0; i < 5; i++) b.at(0, -0.45, 0, i * 1.2566, () => { b.use('brass'); b.tube([[0, 0, 0], [0.15, -0.08, 0], [0.25, 0.02, 0]], 0.008, { n: 6, seg: 4 }); b.glow(0xff6a40, after ? 0.4 : 1.8); b.cyl(0.25, 0.03, 0, 0.06, 0.09, { r2: 0.035, seg: 8 }); }); });
  });
  s.light(5.5, 2.3, -0.6, 4 * L, 0xff8060, 6, { cast: false });

  s.thing('drawing', { at: [5.9, 0.61, -1.0], yaw: 0.3, show: after, lift: 0.05, size: 0.3, piece: { shadow: false } }, b => b.lie('drawing', 0, 0.01, 0, 0.3, 0.22));

  // ---------------------------------------------------------------- afterwards
  if (after) {
    s.thing('victim', { at: [0.2, 0, 0.9], yaw: 0.4, lift: 0.3, size: 0.9 }, b => shroud(b, { color: 0x6c6a66, ph: 2.1 }));
    s.g(b => b.lie('spirals', 0.2, 0.012, 0.9, 2.5, 2.5, 1.1));
    s.decal('blood', 0.55, 0.014, 1.1, 0.7);
    s.g(b => b.at(-0.7, 0.035, 1.5, 2, () => heel(b), 0, 1.35));
    s.puts([['clothes', 5.6, 0, 0.75, 0.5], ['clothes', 4.4, 0, 0.6, 2, 'poor'], ['clothes', 6.0, 0.6, -1.4, 1]]);
    s.some(b => litter(b, -2.8, 0, -1.8, 1.8, 10));
    s.bit('chairDown', 1.6, 0, -1.6, 0.8, { keep: true });
    s.spot(0.8, 2.9, 0.2, [0.2, 0, 0.9], 14, 0x98b0d0, 0.6, { cast: false, penumbra: 0.8 });
  } else {
    s.put('clothes', 6.0, 0.6, -1.5, 0.7, { variant: 'folded' });
    s.light(0.8, 2.3, 1.0, 2.5, 0xffb080, 6);
  }
  s.hook(c => { halos(c, [[-2.75, 1.4, -2.5, 0.7, 0xff8a50, L], [-3.15, 1.3, 0.15, 0.45, AMBER, 1], [vx + 0.42, 1.05, vz - 0.08, 0.4, AMBER, 1], [-1.95, 1.88, 2.85, 0.45, 0xffa860, 1], [7.28, 0.88, -2.4, 0.4, 0xff7050, L]], { k: 0.1 }); }, 1);
  live.n.decal('leak', -2.9, 2.3, 1.2); live.w.decal('stain', 2.3, 2.2, 1.2); live.e.decal('grime', 0.6, 2.3, 0.9); s.decal('stain', -1.5, H - 0.004, 1.2, 1.8, { n: [0, -1, 0] });
  s.bit('basket', -3.15, 0, 2.0, 0.3); s.bit('mat', -1, 0, 2.65, 0);

  // ---------------------------------------------------------------- places
  s.marks([['vanity', MAY.stool[0], MAY.stool[1], N], ['bedroom', 4.4, -0.9, W], ['corner', 2.5, -2.3, -0.8], ['nook', 2.75, 0.85, -1.6], ['nookIn', 3.1, 1.1, N], ['way1', -1.2, 0.3], ['way2', 2.6, -0.9], ['way3', 4.2, -1.1]]);
  k.shot('wide', [3.0, 2.4, 1.0], [-1.5, 0.8, -1.3], { fov: 62 });
  k.shot('main', [-2.6, 2.0, 2.6], [1.5, 1.0, -1.5], { fov: 60 });
  k.bounds = [-3.5, 0, -3, 7.5, H, 3];
  s.inherit();
});
