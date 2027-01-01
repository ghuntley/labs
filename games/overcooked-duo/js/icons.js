// Outlined 2D food icons for tickets, crate labels and menus.
import { INGS, PARTS, DISHES } from '../core/menu.js';

export const INK = '#3a2230';
const TAU = Math.PI * 2;

export function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function fs(c, fill, lw = 5) { c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); } }
const el = (c, x, y, rx, ry, fill, rot = 0, lw = 5) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); fs(c, fill, lw); };
const ci = (c, x, y, r, fill, lw = 5) => el(c, x, y, r, r, fill, 0, lw);
const box = (c, x, y, w, h, r, fill, lw = 5) => { rr(c, x, y, w, h, r); fs(c, fill, lw); };
const path = (c, d, fill, lw = 5) => { const p = new Path2D(d); if (fill) { c.fillStyle = fill; c.fill(p); } if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(p); } };
const line = (c, d, col, lw = 4) => { c.lineWidth = lw; c.strokeStyle = col; c.stroke(new Path2D(d)); };
const shine = (c, x, y, r = 6) => el(c, x, y, r, r * 0.6, 'rgba(255,255,255,.7)', -0.6, 0);

// Each draws in a 100x100 box centred on 0,0.
const I = {
  lettuce(c) {
    c.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, r = 36 + Math.sin(a * 8) * 4; c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.92 + 3); } c.closePath(); fs(c, '#5cb83e');
    ci(c, 0, 4, 24, '#9be06a', 0);
    line(c, 'M0 34 Q-4 6 2 -24 M-1 14 Q-14 6 -22 -4 M0 4 Q12 -4 20 -12 M-1 24 Q12 18 22 10', '#3f8f2e', 4);
  },
  tomato(c) {
    el(c, 0, 6, 38, 33, '#ee4030'); shine(c, -16, -6, 9);
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 8 : 20; c.lineTo(Math.cos(a) * r, -22 + Math.sin(a) * r * 0.6); } c.closePath(); fs(c, '#4fae3a', 4);
  },
  cucumber(c) {
    c.save(); c.rotate(-0.6); box(c, -44, -16, 88, 32, 16, '#3f9a4a'); line(c, 'M-28 -6 L24 -6', '#8fd67a', 5); c.restore();
    ci(c, 18, 20, 17, '#3f9a4a'); ci(c, 18, 20, 12, '#d4f2b0', 0); for (let i = 0; i < 3; i++) ci(c, 18 + Math.cos(i * 2.1) * 5, 20 + Math.sin(i * 2.1) * 5, 2, '#8fc070', 0);
  },
  onion(c) {
    path(c, 'M0 -42 C6 -24 38 -16 38 10 C38 32 20 40 0 40 C-20 40 -38 32 -38 10 C-38 -16 -6 -24 0 -42Z', '#e8b45a');
    line(c, 'M0 -30 C-18 -8 -18 22 -6 36 M0 -30 C18 -8 18 22 6 36', '#b8823a', 4); shine(c, -22, 6, 7);
  },
  mushroom(c) {
    path(c, 'M-13 4 L-16 32 Q0 42 16 32 L13 4Z', '#f6ead6');
    path(c, 'M-42 8 C-42 -44 42 -44 42 8 Q0 18 -42 8Z', '#c08a5e');
    ci(c, -16, -12, 7, '#f0d8b8', 0); ci(c, 12, -18, 5, '#f0d8b8', 0); ci(c, 24, -2, 5, '#f0d8b8', 0);
  },
  spud(c) {
    c.save(); c.rotate(-0.6);
    path(c, 'M-46 0 C-30 -30 26 -30 46 -2 C28 28 -28 30 -46 0Z', '#b8456a');
    line(c, 'M-14 -8 l6 3 M10 6 l6 -2 M-4 10 l4 1', '#7a2444', 4); shine(c, -8, -12, 8); c.restore();
  },
  meat(c) {
    path(c, 'M-40 4 C-42 -26 -6 -36 18 -28 C44 -20 44 14 26 26 C8 38 -6 22 -20 26 C-34 30 -39 18 -40 4Z', '#fff0e6');
    path(c, 'M-32 4 C-33 -18 -6 -27 14 -21 C34 -15 35 10 21 19 C8 28 -6 14 -18 18 C-28 21 -31 14 -32 4Z', '#e04a56', 0);
    ci(c, 12, -4, 8, '#fff0e6', 3); line(c, 'M-20 -2 q8 -8 16 -6 M-16 8 q6 -4 12 -2', '#ff9aa0', 3.5);
  },
  bun(c) {
    box(c, -36, 12, 72, 20, 9, '#f0c078');
    path(c, 'M-40 8 C-40 -40 40 -40 40 8 Q0 14 -40 8Z', '#e8a24a');
    for (const [x, y] of [[-18, -8], [0, -16], [16, -8], [-4, -2], [24, 0], [-26, 2]]) el(c, x, y, 4, 2.4, '#fff4d8', x * 0.05, 0);
  },
  cheese(c) {
    path(c, 'M-40 0 L30 -28 L40 0Z', '#ffe066'); box(c, -40, 0, 80, 32, 4, '#ffc928');
    ci(c, -20, 16, 7, '#e8a010', 0); ci(c, 8, 12, 5, '#e8a010', 0); ci(c, 24, 22, 6, '#e8a010', 0);
  },
  fish(c) {
    path(c, 'M24 0 L46 -20 L40 0 L46 20Z', '#5a7a9a');
    path(c, 'M-44 0 C-30 -30 10 -28 30 0 C10 28 -30 30 -44 0Z', '#7a9ab8');
    path(c, 'M-40 4 C-20 22 10 20 26 3 C6 8 -20 8 -40 4Z', '#e4ecf4', 0);
    line(c, 'M-14 0 L20 0', '#ff8a6a', 5); ci(c, -26, -5, 5, '#fff', 3); ci(c, -27, -5, 2.5, INK, 0);
  },
  prawn(c) {
    path(c, 'M-10 -36 C30 -40 44 0 30 22 C20 38 0 40 -14 34 L-10 18 C6 20 16 8 14 -4 C12 -16 0 -16 -12 -12Z', '#ff7a6a');
    line(c, 'M14 -32 L8 -15 M30 -16 L14 -8 M34 6 L15 4 M26 26 L10 14', '#c8402e', 4);
    path(c, 'M-12 26 L-34 18 L-28 30 L-34 42Z', '#e84a3a', 4);
    ci(c, -4, -26, 4, INK, 0); line(c, 'M-12 -24 Q-34 -30 -38 -10', INK, 3);
  },
  rice(c) {
    path(c, 'M-26 -36 L26 -36 L32 38 L-32 38Z', '#f6efdc'); box(c, -29, -6, 58, 26, 2, '#3a7ad8', 0);
    path(c, 'M-26 -36 L26 -36 L32 38 L-32 38Z', null); line(c, 'M-26 -26 L26 -26', INK, 3);
    for (const [x, y] of [[-10, 6], [2, 2], [10, 10], [-2, 12]]) el(c, x, y, 5, 3, '#fff', 0.6, 0);
  },
  nori(c) { c.save(); c.rotate(0.15); box(c, -34, -34, 68, 68, 6, '#2f5a3c'); line(c, 'M-20 -18 l14 4 M4 -8 l16 -4 M-18 10 l12 -2 M2 18 l14 2', '#4a7a54', 4); c.restore(); },
  pasta(c) {
    c.save(); c.rotate(0.5);
    path(c, 'M-18 -42 L18 -42 L8 0 L18 42 L-18 42 L-8 0Z', '#f6d56a');
    line(c, 'M-8 -40 L-3 0 L-8 40 M0 -40 L0 40 M8 -40 L3 0 L8 40', '#d8a840', 3);
    box(c, -12, -9, 24, 18, 3, '#3a6ad8', 4); c.restore();
  },
  chicken(c) {
    c.save(); c.rotate(-0.7);
    box(c, 6, -6, 30, 12, 4, '#fff4e4'); ci(c, 38, -7, 8, '#fff4e4'); ci(c, 38, 7, 8, '#fff4e4'); ci(c, 34, 0, 6, '#fff4e4', 0);
    path(c, 'M-42 0 C-42 -32 0 -30 14 -8 L14 8 C0 30 -42 32 -42 0Z', '#f6b8a8'); shine(c, -22, -10, 8); c.restore();
  },
};

const SOUPC = { onionSoup: '#d99a3a', tomatoSoup: '#e8452c', mushSoup: '#b08a68' };
function plate(c) { el(c, 0, 14, 46, 28, '#dfe8f2'); el(c, 0, 10, 44, 25, '#ffffff', 0, 0); c.beginPath(); c.ellipse(0, 11, 32, 17, 0, 0, TAU); c.lineWidth = 3; c.strokeStyle = '#9cc8ec'; c.stroke(); }
function bowl(c, key) {
  line(c, 'M-12 -18 q-6 -8 0 -14 q6 -6 0 -12 M10 -18 q-6 -8 0 -14 q6 -6 0 -12', 'rgba(160,150,160,.8)', 4);
  path(c, 'M-42 -2 C-40 44 40 44 42 -2Z', '#ffffff');
  line(c, 'M-34 12 Q0 24 34 12', '#e8604a', 5);
  el(c, 0, -2, 42, 14, SOUPC[key]);
  if (key === 'tomatoSoup') { line(c, 'M-16 -2 q14 -10 28 0 q-12 8 -18 0', '#fff0e0', 4); }
  else if (key === 'onionSoup') el(c, 0, -3, 18, 7, '#ffe08a', 0, 3);
  else for (const x of [-16, 2, 18]) el(c, x, -2 + (x % 3), 7, 4, '#f0dcc0', 0, 2.5);
}
function burger(c, has, x = 0, s = 1) {
  c.save(); c.translate(x, 6); c.scale(s, s);
  let y = 22;
  box(c, -32, y - 12, 64, 16, 8, '#f0c078'); y -= 12;
  if (has('lettuce')) { c.beginPath(); c.moveTo(-38, y); for (let i = 0; i <= 8; i++) c.lineTo(-38 + i * 9.5, y + (i % 2 ? 5 : -1)); c.lineTo(36, y - 8); c.lineTo(-36, y - 8); c.closePath(); fs(c, '#6cc04a', 4); y -= 7; }
  box(c, -35, y - 15, 70, 17, 8, '#7a3f22'); y -= 14;
  if (has('cheese')) { path(c, `M-36 ${y - 5} L36 ${y - 5} L36 ${y + 1} L22 ${y + 1} L14 ${y + 12} L6 ${y + 1} L-36 ${y + 1}Z`, '#ffc928', 4); y -= 5; }
  if (has('tomato')) { box(c, -33, y - 9, 66, 10, 5, '#ee4030', 4); y -= 8; }
  path(c, `M-36 ${y + 2} C-36 ${y - 40} 36 ${y - 40} 36 ${y + 2}Z`, '#e8a24a');
  for (const [a, b] of [[-16, -14], [0, -20], [15, -13], [-3, -8]]) el(c, a, y + b, 3.5, 2.2, '#fff4d8', a * 0.05, 0);
  c.restore();
}
function fries(c, x = 0, s = 1) {
  c.save(); c.translate(x, 4); c.scale(s, s);
  for (let i = -3; i <= 3; i++) { c.save(); c.translate(i * 7, -6); c.rotate(i * 0.1); box(c, -5, -34 + Math.abs(i * 7 % 3) * 5, 10, 44, 3, i % 2 ? '#ff9a2a' : '#ffb84a', 3.5); c.restore(); }
  path(c, 'M-30 -8 Q0 6 30 -8 L22 36 L-22 36Z', '#e8352a');
  ci(c, 0, 16, 9, '#ffd23a', 0);
  c.restore();
}
function nuggets(c, x = 0, s = 1) {
  c.save(); c.translate(x, 6); c.scale(s, s);
  for (const [a, b, r] of [[-18, 8, 0.3], [16, 10, -0.4], [0, -6, 0.1], [-4, 14, -0.2]]) { el(c, a, b, 17, 12, '#e8a040', r, 4.5); ci(c, a - 5, b - 3, 2.5, '#b8701e', 0); ci(c, a + 6, b + 2, 2.5, '#b8701e', 0); }
  c.restore();
}
function sushi(c, fill) {
  for (const [x, y] of [[-20, 8], [20, 8], [0, -8]]) {
    path(c, `M${x - 19} ${y - 6} L${x - 19} ${y + 12} A19 10 0 0 0 ${x + 19} ${y + 12} L${x + 19} ${y - 6}Z`, '#2a4a34', 4.5);
    el(c, x, y - 6, 19, 11, '#2a4a34', 0, 4.5); el(c, x, y - 6, 15, 8, '#fffdf6', 0, 0); el(c, x, y - 6, 7, 4, fill, 0, 2.5);
  }
}
function pastaDish(c, meat) {
  path(c, 'M-36 14 C-36 -26 36 -26 36 14 Q0 30 -36 14Z', '#f6d56a');
  line(c, 'M-26 10 q10 -20 24 -8 M-8 18 q14 -14 30 -6 M-20 0 q20 -6 30 4', '#d8a840', 3.5);
  path(c, 'M-22 0 C-24 -22 24 -22 22 0 Q14 8 8 2 Q0 12 -8 2 Q-16 8 -22 0Z', meat ? '#a8402a' : '#e8352a', 4);
  if (meat) for (const [x, y] of [[-9, -8], [8, -9], [0, -2]]) ci(c, x, y, 7, '#6a3420', 3);
  else el(c, 2, -12, 9, 5, '#4fae3a', -0.4, 3);
}

function drawDish(c, d) {
  const has = k => d.parts.some(p => PARTS[p].key === k);
  const key = d.key;
  if (SOUPC[key]) return bowl(c, key);
  plate(c);
  if (has('bun')) { if (has('fries')) { fries(c, 20, 0.7); burger(c, has, -12, 0.8); } else burger(c, has); return; }
  if (has('nori')) return sushi(c, has('fish') ? '#ff8a5c' : '#6cc04a');
  if (has('pasta')) return pastaDish(c, has('patty'));
  if (has('fries') || has('nuggets')) { if (has('fries') && has('nuggets')) { fries(c, -14, 0.8); nuggets(c, 16, 0.75); } else if (has('fries')) fries(c); else nuggets(c, 0, 1.15); return; }
  if (has('lettuce')) {
    for (const [x, y, col] of [[-20, 8, '#5cb83e'], [20, 8, '#5cb83e'], [0, 0, '#7ccf50'], [-10, 14, '#8fdc62'], [12, 14, '#6cc04a'], [0, -8, '#9be06a']]) el(c, x, y, 17, 12, col, x * 0.03, 4);
    if (has('tomato')) for (const [x, y] of [[-16, 4], [14, 10], [8, -6]]) { ci(c, x, y, 8, '#ee4030', 3.5); ci(c, x - 2, y - 2, 2.5, '#ffb0a0', 0); }
    if (has('cucumber')) for (const [x, y] of [[-4, 12], [22, 0], [-8, -8]]) { ci(c, x, y, 7.5, '#3f9a4a', 3); ci(c, x, y, 5, '#d4f2b0', 0); }
    return;
  }
  if (has('fish')) { for (let i = 0; i < 4; i++) { c.save(); c.translate(-24 + i * 16, 6 - (i % 2) * 3); c.rotate(0.35); box(c, -9, -18, 18, 36, 7, '#ff8a5c', 4); line(c, 'M-6 -6 L6 -10 M-6 4 L6 0 M-6 12 L6 9', '#ffd8c4', 3); c.restore(); } return; }
  if (has('prawn')) { for (const x of [-14, 14]) { c.save(); c.translate(x, 4); c.scale(0.6, 0.6); I.prawn(c); c.restore(); } }
}

// Small cookware badges.
function wareIcon(c, w) {
  if (w === 0) { line(c, 'M-44 -6 L44 -6', INK, 10); path(c, 'M-34 -14 L34 -14 L30 30 Q0 38 -30 30Z', '#a8b4c4', 7); box(c, -38, -22, 76, 12, 5, '#d0d8e4', 6); }
  else if (w === 1) { line(c, 'M14 0 L44 -14', INK, 16); line(c, 'M18 -2 L42 -13', '#a8703a', 7); el(c, -10, 6, 34, 26, '#4a4e5a', 0, 7); el(c, -10, 4, 24, 17, '#6a6e7a', 0, 0); }
  else { line(c, 'M20 -4 L44 -26', INK, 14); path(c, 'M-40 -14 L28 -14 L20 30 L-32 30Z', '#c4cad4', 7); line(c, 'M-22 -12 L-18 28 M-6 -12 L-6 28 M10 -12 L6 28 M-36 8 L24 8', '#6a707c', 4); }
}
export function flame(c, s = 1) {
  c.save(); c.scale(s, s);
  path(c, 'M0 -44 C10 -24 34 -14 32 12 C30 34 14 42 0 42 C-14 42 -30 34 -32 12 C-33 -4 -20 -12 -16 -24 C-10 -16 -8 -12 -6 -10 C-6 -24 -4 -34 0 -44Z', '#ff6a1a', 5);
  path(c, 'M0 -6 C8 6 18 12 16 24 C14 34 8 38 0 38 C-8 38 -16 34 -16 24 C-16 14 -6 8 0 -6Z', '#ffd23a', 0);
  c.restore();
}

const cache = new Map();
function sprite(key, size, draw) {
  let cv = cache.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d');
  c.translate(size / 2, size / 2); c.scale(size / 110, size / 110);
  c.lineJoin = 'round'; c.lineCap = 'round';
  draw(c);
  cache.set(key, cv);
  return cv;
}
export const ingIcon = g => sprite('i' + g, 96, c => I[INGS[g].key](c));
export const dishIcon = d => sprite('d' + d, 160, c => drawDish(c, DISHES[d]));
export const wareBadge = w => sprite('w' + w, 64, c => wareIcon(c, w));
export const flameIcon = () => sprite('flame', 64, c => flame(c));
export const partIcon = p => ingIcon(PARTS[p].ing);
export const iconURL = cv => (cv.url ??= cv.toDataURL());
