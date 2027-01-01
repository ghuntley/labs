// Procedural office workers. Origin at the feet, facing right, about 124 units tall.
import { makeRng } from './rng.js';

export const INK = '#2a1c2e';
const SKIN = ['#ffd9b8', '#f5c19a', '#e0a276', '#c68652', '#9a6440', '#6e4429', '#f8cfae'];
const HAIR = ['#2b1d1a', '#4a2c1d', '#7a4a26', '#c98b3c', '#e8c872', '#a33b20', '#1c1c28', '#8d8d99', '#d9d4cc'];
const PANTS = ['#34405e', '#4b4f5c', '#6b5a48', '#2f4f4f', '#5a3e5d', '#7d7466', '#283044'];
const SHIRT = ['#f4f1e8', '#cfe3f5', '#f7d6d0', '#d8ecd2', '#fbe7b5', '#e2d8f3', '#ffffff'];

export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export function mix(a, b, t) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const c = s => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t);
  return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`;
}

const cache = new Map();
// style: {dept color, role, rank}
export function lookFor(seed, o = {}) {
  const key = `${seed}|${o.role}|${o.color}|${o.rank}|${o.kind}`;
  let L = cache.get(key); if (L) return L;
  const r = makeRng(seed * 31 + 7);
  const fem = r.chance(0.5);
  L = { skin: r.pick(SKIN), hair: r.pick(HAIR.slice(0, 7)), style: fem ? r.pick([3, 4, 5, 6, 8, 1]) : r.pick([0, 1, 2, 7, 8, 2, 9]), glasses: r.chance(0.3), beard: !fem && r.chance(0.25), w: r.range(0.92, 1.14), h: r.range(0.95, 1.05),
    shirt: r.pick(SHIRT), pants: r.pick(PANTS), top: 'shirt', tie: null, coat: null, acc: null, fem };
  const col = o.color ?? '#888888';
  const dept = o.kind;
  if (dept === 'eng') { L.top = r.pick(['hoodie', 'tee', 'hoodie']); L.shirt = mix(col, r.pick(['#555a66', '#33384a', '#7a6f66', col]), 0.55); if (r.chance(0.4)) L.acc = 'phones'; }
  else if (dept === 'fin') { L.top = r.pick(['vest', 'shirt']); L.coat = mix(col, '#4a4a3a', 0.5); L.tie = r.chance(0.5) ? mix(col, '#223322', 0.4) : null; if (r.chance(0.3)) L.acc = 'visor'; }
  else if (dept === 'hr') { L.top = 'cardigan'; L.coat = mix(col, r.pick(['#b08968', '#e9c46a', '#c97b63']), 0.5); }
  else if (dept === 'mkt') { L.top = r.pick(['tee', 'turtle', 'blazer']); L.shirt = mix(col, r.pick(['#ffffff', '#ffcf5c', '#6a4c93', '#222222']), 0.35); L.coat = '#2f2a3a'; if (r.chance(0.3)) L.acc = 'beret'; if (r.chance(0.3)) L.hair = r.pick(['#e0568a', '#7b5cd6', '#2bb3a3']); }
  else if (dept === 'sales') { L.top = r.pick(['shirt', 'blazer', 'quarter']); L.coat = mix(col, '#2b3350', 0.45); L.tie = L.top === 'quarter' ? null : r.pick(['#e63946', '#f4a261', '#ffd166']); if (L.top === 'quarter') L.shirt = mix(col, '#dfe6f5', 0.4); }
  if (o.role === 'boss') { L.top = 'blazer'; L.coat = mix(col, '#2a2a3a', 0.55); L.shirt = '#f6f3ec'; L.tie = fem ? null : col; L.acc = null; }
  if (o.role === 'steward') { L.acc = 'keys'; }
  if (o.role === 'vp') { L.top = 'blazer'; L.coat = r.pick(['#3b3f5c', '#5c3b4a', '#2f4858']); L.shirt = '#ffffff'; L.tie = fem ? null : '#c9a227'; L.hair = r.pick(['#8d8d99', '#2b1d1a', '#d9d4cc', '#c98b3c']); }
  if (o.role === 'ceo') Object.assign(L, { top: 'blazer', coat: '#f3efe6', shirt: '#7a1f2b', tie: '#f2c14e', pants: '#e6e0d2', skin: '#f0b48c', hair: '#e8e4dc', style: 10, w: 1.3, h: 1.08, glasses: false, beard: false, stache: true, fem: false });
  if (o.role === 'vendor') Object.assign(L, { top: 'gilet', coat: '#273c75', shirt: '#bfe3ff', pants: '#c8b48a', acc: 'grin', glasses: false, beard: false, style: 2, hair: '#e0b050', w: 1.05 });
  if (o.role === 'player') {
    const k = o.rank ?? 0;
    Object.assign(L, PLAYER[seed % PLAYER.length]);
    L.top = k === 0 ? 'tee' : k < 3 ? 'shirt' : 'blazer'; L.shirt = k === 0 ? '#ffcf3f' : k < 3 ? '#fff6dc' : '#ffffff';
    L.coat = k >= 5 ? '#fff3d6' : k === 4 ? '#3a2d5c' : '#34495e'; L.tie = k >= 1 ? (k >= 4 ? '#f2b705' : '#e8452c') : null; L.pants = k >= 3 ? '#2c2f45' : '#3d5a80'; L.acc = k === 0 ? 'cap' : null;
    if (o.kind === 'hoodie' && k < 3) { L.top = 'hoodie'; L.shirt = '#ff8c42'; L.tie = null; }
  }
  if (cache.size > 400) cache.clear();
  cache.set(key, L); return L;
}
export const PLAYER = [
  { skin: '#f5c19a', hair: '#4a2c1d', style: 2, glasses: false, beard: false, w: 1, h: 1 },
  { skin: '#9a6440', hair: '#1c1c28', style: 4, glasses: false, beard: false, w: 0.96, h: 1 },
  { skin: '#ffd9b8', hair: '#c9542a', style: 3, glasses: true, beard: false, w: 0.96, h: 0.98 },
  { skin: '#c68652', hair: '#1c1c28', style: 0, glasses: true, beard: true, w: 1.08, h: 1.02 },
  { skin: '#6e4429', hair: '#1c1c28', style: 8, glasses: false, beard: false, w: 1.02, h: 1.03 },
  { skin: '#f8cfae', hair: '#e8c872', style: 5, glasses: false, beard: false, w: 0.95, h: 1 },
  { skin: '#e0a276', hair: '#2b1d1a', style: 6, glasses: true, beard: false, w: 1, h: 0.97 },
  { skin: '#f5c19a', hair: '#7b5cd6', style: 1, glasses: false, beard: false, w: 1.04, h: 1 },
];

function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function fs(c, fill, lw = 3) { c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); } }
function limb(c, x0, y0, x1, y1, x2, y2, col, w) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2);
  c.strokeStyle = INK; c.lineWidth = w + 5.5; c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.stroke();
}
function circ(c, x, y, r, fill, lw = 3) { c.beginPath(); c.arc(x, y, r, 0, 7); fs(c, fill, lw); }

function hairBack(c, L) {
  const h = L.hair;
  if (L.style === 3) { rr(c, -25, -22, 44, 58, 18); fs(c, h); }
  if (L.style === 4) { circ(c, -4, -30, 13, h); }
  if (L.style === 5) { c.beginPath(); c.ellipse(-27, 2, 9, 20, 0.35, 0, 7); fs(c, h); }
  if (L.style === 6) { rr(c, -26, -24, 50, 44, 18); fs(c, h); }
  if (L.style === 8) { circ(c, -3, -10, 31, h); }
}
function hairFront(c, L) {
  const h = L.hair; c.fillStyle = h;
  const capPath = (lo = -6, fringe = 0) => { c.beginPath(); c.moveTo(-24, 6); c.bezierCurveTo(-30, -34, 28, -38, 24, lo - 4); c.quadraticCurveTo(14, -16 + fringe, 4, -13 + fringe); c.quadraticCurveTo(-6, -10 + fringe, -12, -8); c.quadraticCurveTo(-14, 2, -16, 8); c.closePath(); fs(c, h); };
  switch (L.style) {
    case 0: capPath(-8); break;
    case 1: c.beginPath(); c.moveTo(-24, 6); for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.92 + i * 0.1), R = i % 2 ? 31 : 25; c.quadraticCurveTo(Math.cos(a - 0.12) * (R + 3), Math.sin(a - 0.12) * (R + 3) - 2, Math.cos(a) * R, Math.sin(a) * R - 3); } c.quadraticCurveTo(14, -14, 6, -11); c.quadraticCurveTo(-2, -15, -12, -7); c.lineTo(-16, 8); c.closePath(); fs(c, h); break;
    case 2: capPath(-8); c.beginPath(); c.moveTo(-14, -20); c.bezierCurveTo(-6, -42, 30, -36, 27, -14); c.quadraticCurveTo(10, -24, -14, -14); c.closePath(); fs(c, h); break;
    case 3: case 5: case 4: capPath(-4, 3); break;
    case 6: capPath(0, 8); break;
    case 7: c.beginPath(); c.ellipse(-19, -2, 6, 10, 0, 0, 7); fs(c, h); c.beginPath(); c.ellipse(4, -16, 7, 3, -0.2, 0, 7); c.fillStyle = '#ffffff66'; c.fill(); break;
    case 8: c.beginPath(); for (let i = 0; i < 7; i++) { const a = Math.PI * (1.0 + i * 0.16); c.moveTo(Math.cos(a) * 22 + 9, Math.sin(a) * 20 - 6); c.arc(Math.cos(a) * 22 - 1, Math.sin(a) * 20 - 6, 10, 0, 7); } c.fillStyle = h; c.fill(); break;
    case 9: c.beginPath(); c.moveTo(-23, 0); c.bezierCurveTo(-26, -30, 24, -32, 23, -10); c.quadraticCurveTo(0, -20, -14, -8); c.lineTo(-17, 4); c.closePath(); fs(c, h); break;
    case 10: c.beginPath(); c.moveTo(-26, 8); c.bezierCurveTo(-36, -36, 20, -46, 32, -22); c.bezierCurveTo(20, -26, 6, -14, -12, -10); c.lineTo(-15, 10); c.closePath(); fs(c, h); break;
  }
}

export function drawHead(c, L, o = {}) {
  const t = o.t ?? 0, mood = o.mood ?? 'idle';
  hairBack(c, L);
  circ(c, -19, 3, 6, L.skin);
  c.beginPath(); c.ellipse(0, 0, 23, 24, 0, 0, 7); fs(c, L.skin);
  if (L.beard) { c.beginPath(); c.moveTo(-18, 6); c.quadraticCurveTo(-14, 30, 6, 27); c.quadraticCurveTo(24, 24, 22, 8); c.quadraticCurveTo(10, 14, 2, 11); c.quadraticCurveTo(-8, 12, -18, 6); fs(c, L.hair, 2.5); }
  // cheeks
  c.fillStyle = '#ff6b6b40'; c.beginPath(); c.arc(15, 9, 5, 0, 7); c.arc(-6, 9, 4.5, 0, 7); c.fill();
  const blink = (t + (L.w * 100)) % 3.7 < 0.12;
  const ex = [1, 14], ey = 0;
  for (const x of ex) {
    if (mood === 'happy' || mood === 'cheer') { c.beginPath(); c.arc(x, ey + 2, 4, Math.PI * 1.1, Math.PI * 1.9); c.lineWidth = 2.8; c.strokeStyle = INK; c.stroke(); }
    else if (blink || mood === 'sleep') { c.beginPath(); c.moveTo(x - 4, ey + 1); c.lineTo(x + 4, ey + 1); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke(); }
    else {
      const big = mood === 'shock' ? 1.35 : 1;
      c.beginPath(); c.ellipse(x, ey, 4.6 * big, 6 * big, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
      c.beginPath(); c.arc(x + 1.5, ey + (o.lookY ?? 0.5), mood === 'shock' ? 1.8 : 2.7, 0, 7); c.fillStyle = INK; c.fill();
    }
  }
  // brows
  c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath();
  const by = -10 - (mood === 'shock' ? 4 : 0);
  if (mood === 'angry' || mood === 'focus') { c.moveTo(-4, by - 2); c.lineTo(5, by + 2); c.moveTo(10, by + 2); c.lineTo(18, by - 2); }
  else if (mood === 'sad') { c.moveTo(-4, by + 2); c.lineTo(5, by - 2); c.moveTo(10, by - 2); c.lineTo(18, by + 2); }
  else { c.moveTo(-3, by); c.lineTo(5, by - 1); c.moveTo(11, by - 1); c.lineTo(18, by); }
  c.stroke();
  if (L.glasses) { c.lineWidth = 2.4; c.strokeStyle = INK; c.fillStyle = '#bfe6ff44'; for (const x of ex) { c.beginPath(); c.arc(x, ey, 7.2, 0, 7); c.fill(); c.stroke(); } c.beginPath(); c.moveTo(-6, -1); c.lineTo(-20, -3); c.stroke(); }
  // mouth
  const mx = 8, my = 13; c.lineWidth = 2.6; c.strokeStyle = INK; c.beginPath();
  const talk = o.talk && Math.sin(t * 22) > -0.2;
  if (L.acc === 'grin' || mood === 'cheer') { c.moveTo(mx - 8, my - 3); c.lineTo(mx + 9, my - 3); c.quadraticCurveTo(mx, my + 12, mx - 8, my - 3); fs(c, mood === 'cheer' ? '#8c2f39' : '#fff', 2.4); }
  else if (talk || mood === 'shock') { c.ellipse(mx, my + 1, mood === 'shock' ? 4.5 : 5, mood === 'shock' ? 6 : 2.5 + Math.abs(Math.sin(t * 17)) * 3, 0, 0, 7); fs(c, '#8c2f39', 2.2); }
  else if (mood === 'sad' || mood === 'angry') { c.arc(mx, my + 5, 6, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); }
  else if (mood === 'happy') { c.arc(mx, my - 3, 7, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
  else if (mood === 'focus' || mood === 'sleep') { c.moveTo(mx - 4, my + 1); c.lineTo(mx + 4, my + 1); c.stroke(); }
  else { c.arc(mx, my - 3, 5.5, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); }
  if (L.stache) { c.beginPath(); c.ellipse(mx - 5, my - 4, 9, 4.5, 0.2, 0, 7); c.ellipse(mx + 7, my - 4, 9, 4.5, -0.2, 0, 7); fs(c, L.hair, 2.2); }
  hairFront(c, L);
  if (L.acc === 'phones') { c.beginPath(); c.arc(-2, -2, 27, Math.PI * 1.05, Math.PI * 1.75); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); rr(c, -20, -6, 12, 20, 5); fs(c, '#ff5d5d', 2.5); }
  if (L.acc === 'visor') { c.beginPath(); c.moveTo(-22, -14); c.lineTo(36, -10); c.lineTo(22, -20); c.lineTo(-22, -20); c.closePath(); fs(c, '#3fae6acc', 2.5); }
  if (L.acc === 'beret') { c.beginPath(); c.ellipse(-2, -22, 28, 11, -0.15, 0, 7); fs(c, '#d62839'); }
  if (L.acc === 'cap') { c.beginPath(); c.arc(0, -10, 24, Math.PI, 0); c.closePath(); fs(c, '#e8452c'); rr(c, 8, -15, 28, 7, 3); fs(c, '#b8321f', 2.5); }
  if (o.sweat) { const k = (t * 1.5) % 1; c.beginPath(); c.ellipse(-24, -8 + k * 14, 3.5, 5, 0, 0, 7); c.fillStyle = `rgba(120,200,255,${1 - k})`; c.fill(); }
}

// pose: idle walk run sit type talk cheer sad carry shock wave sneak
export function drawPerson(c, L, x, y, o = {}) {
  const t = o.t ?? 0, pose = o.pose ?? 'idle', face = o.face ?? 1, ph = o.ph ?? 0;
  const s = (o.scale ?? 1);
  c.save(); c.translate(x, y);
  if (!o.noShadow) { c.fillStyle = '#1a0f2a38'; c.beginPath(); c.ellipse(0, 0, 26 * s, 6 * s, 0, 0, 7); c.fill(); }
  const sq = o.squash ?? 0;
  c.scale(face * s * L.w * (1 + sq), s * L.h * (1 - sq));
  c.lineJoin = 'round'; c.lineCap = 'round';
  const moving = pose === 'walk' || pose === 'run' || pose === 'carry' && o.moving || pose === 'sneak' && o.moving;
  const run = pose === 'run';
  const sit = pose === 'sit' || pose === 'type';
  const sw = moving ? Math.sin(ph) : 0;
  const amp = run ? 20 : 13;
  let bob = moving ? -Math.abs(Math.cos(ph)) * (run ? 6 : 3.5) : Math.sin(t * 2.4 + L.w * 50) * 1.1;
  if (pose === 'cheer') bob = -Math.abs(Math.sin(t * 9)) * 16;
  const lean = (o.lean ?? 0) + (run ? 0.24 : moving ? 0.06 : pose === 'sneak' ? 0.2 : pose === 'sad' ? 0.08 : pose === 'type' ? 0.08 : 0);
  const hipY = (sit ? -30 : -40) + (moving ? bob * 0.5 : 0) + (pose === 'cheer' ? bob : 0) + (pose === 'sneak' ? 8 : 0);

  const sleeve = L.top === 'blazer' || L.top === 'cardigan' ? L.coat : L.top === 'vest' || L.top === 'gilet' ? L.shirt : L.shirt;
  const torso = L.top === 'shirt' || L.top === 'tee' || L.top === 'hoodie' || L.top === 'turtle' || L.top === 'quarter' ? L.shirt : L.coat;
  const back = shade(sleeve.startsWith('#') ? sleeve : '#888888', -0.18), backLeg = shade(L.pants, -0.22);

  // legs
  const shoe = (fx, fy) => { c.beginPath(); c.ellipse(fx + 4, fy - 4, 10, 6, 0, 0, 7); fs(c, o.role === 'ceo' ? '#6b3e26' : '#3a2a2e', 2.5); };
  const leg = (k, col) => {
    if (sit) { limb(c, k * 3, hipY, 18 + k * 2, hipY + 2, 18 + k * 3, -6, col, 11); shoe(18 + k * 3, 0); return; }
    const a = sw * k, lift = moving ? Math.max(0, Math.cos(ph) * k) * (run ? 12 : 6) : 0;
    const fx = moving ? a * amp : k * 7, fy = -lift + (pose === 'cheer' ? bob : 0);
    limb(c, k * 4, hipY, (k * 4 + fx) / 2 + (moving ? 5 : 1) + (pose === 'sneak' ? 8 : 0), (hipY + fy) / 2, fx, fy - 6, col, 11); shoe(fx, fy);
  };
  leg(-1, backLeg);

  const upper = () => { c.translate(0, hipY); c.rotate(lean); c.translate(0, moving ? bob * 0.5 : sit ? bob * 0.5 : bob * 0.6); };
  // arm targets relative to shoulder
  const arm = (k, col) => {
    const sx = k * 9 - 1, sy = -30; let hx, hy, ex, ey;
    const set = (a, b, bend = 6) => { hx = sx + a; hy = sy + b; ex = sx + a / 2 - bend * 0.3 + (b < 10 ? 4 : -2); ey = sy + b / 2 + bend; };
    switch (pose) {
      case 'walk': set(-sw * k * 14 + 2, 27, 3); break;
      case 'run': set(-sw * k * 20 + 8, 14 + sw * k * 6, 10); break;
      case 'type': set(26, 12 + Math.sin(t * 30 + k * 2) * 3, 8); break;
      case 'sit': set(18, 20, 6); break;
      case 'cheer': set(k * 16 + 4, -30 + Math.sin(t * 18) * 3, 0); break;
      case 'shock': set(16 + k * 6, -16, 8); break;
      case 'carry': set(24, 14, 8); break;
      case 'talk': if (k > 0) set(24, 2 + Math.sin(t * 7) * 7, 10); else set(4, 28, 2); break;
      case 'wave': if (k > 0) set(18 + Math.sin(t * 14) * 7, -28, 4); else set(2, 28, 2); break;
      case 'sneak': set(22, 4 + k * 3, 8); break;
      case 'sad': set(6, 30, 0); break;
      default: set(k * 5 + 1, 28, 2);
    }
    if (o.hold && k > 0 && !['cheer', 'carry', 'type', 'shock'].includes(pose)) set(20, 12, 8);
    limb(c, sx, sy, ex, ey, hx, hy, col, 9);
    circ(c, hx, hy, 5.5, L.skin, 2.5);
    return [hx, hy];
  };
  c.save(); upper(); arm(-1, back); c.restore();
  leg(1, L.pants);
  c.save(); upper();
  // torso
  c.beginPath(); c.moveTo(-15, 2); c.bezierCurveTo(-19, -14, -17, -36, -8, -38); c.lineTo(9, -38); c.bezierCurveTo(18, -36, 20, -14, 16, 2); c.quadraticCurveTo(0, 6, -15, 2); fs(c, torso);
  if (L.top === 'blazer' || L.top === 'cardigan' || L.top === 'vest' || L.top === 'gilet') {
    c.beginPath(); c.moveTo(-3, -37); c.lineTo(12, -37); c.lineTo(6, L.top === 'cardigan' ? 2 : -12); if (L.top === 'cardigan') c.lineTo(1, 2); c.closePath(); fs(c, L.shirt, 2);
    if (L.top === 'gilet') { c.strokeStyle = '#ffffff30'; c.lineWidth = 2; for (let i = -26; i < 0; i += 8) { c.beginPath(); c.moveTo(-15, i); c.lineTo(16, i); c.stroke(); } }
  }
  if (L.top === 'hoodie') { rr(c, -6, -14, 18, 10, 4); fs(c, shade(L.shirt, -0.12), 2); c.beginPath(); c.moveTo(2, -34); c.lineTo(2, -24); c.moveTo(8, -34); c.lineTo(8, -25); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
  if (L.top === 'quarter' || L.top === 'turtle') { rr(c, -8, -42, 18, 8, 3); fs(c, shade(L.shirt, -0.1), 2.2); }
  if (L.tie) { c.beginPath(); c.moveTo(3, -36); c.lineTo(9, -36); c.lineTo(10, -16); c.lineTo(6, -11); c.lineTo(2, -16); c.closePath(); fs(c, L.tie, 2); }
  if (L.top === 'shirt' || L.top === 'tee') { c.fillStyle = '#00000022'; c.fillRect(-15, -4, 31, 5); }
  if (o.lanyard) { c.beginPath(); c.moveTo(-4, -37); c.lineTo(5, -20); c.lineTo(12, -37); c.strokeStyle = o.lanyard; c.lineWidth = 3; c.stroke(); rr(c, 0, -21, 11, 13, 2); fs(c, '#fff', 2); c.fillStyle = o.lanyard; c.fillRect(2, -19, 7, 3); }
  if (L.acc === 'keys') { circ(c, -8, 2, 5, '#f2c14e', 2); }
  // head
  c.save(); c.translate(3, -60 + (pose === 'sad' ? 5 : 0)); c.rotate((o.tilt ?? 0) + (pose === 'sad' ? 0.18 : 0) - lean * 0.5); c.scale(1 / L.w, 1);
  const mood = o.mood ?? (pose === 'cheer' ? 'cheer' : pose === 'shock' ? 'shock' : pose === 'sad' || pose === 'carry' ? 'sad' : pose === 'type' || run ? 'focus' : 'idle');
  drawHead(c, L, { t: t + L.w * 10, mood, talk: o.talk || pose === 'talk', sweat: o.sweat || run, lookY: pose === 'type' ? 2 : 0.5 });
  c.restore();
  if (pose === 'carry') { // the cardboard box of shame
    c.beginPath(); c.moveTo(30, -34); c.quadraticCurveTo(22, -58, 34, -62); c.quadraticCurveTo(36, -50, 32, -34); fs(c, '#5aa85a', 2.5);
    c.beginPath(); c.moveTo(32, -34); c.quadraticCurveTo(48, -54, 50, -44); c.quadraticCurveTo(44, -36, 32, -32); fs(c, '#6fc26a', 2.5);
    rr(c, 20, -46, 7, 16, 2); fs(c, '#e9e4d8', 2);
    rr(c, 10, -36, 38, 28, 3); fs(c, '#c9955c'); c.fillStyle = '#a8743f'; c.fillRect(12, -34, 34, 6); rr(c, 23, -24, 12, 5, 2); c.fillStyle = INK; c.fill();
  }
  const [hx, hy] = arm(1, sleeve);
  if (o.hold === 'coffee' && !['cheer', 'carry', 'type', 'shock'].includes(pose)) drawCup(c, hx + 3, hy + 2, t);
  if (o.hold === 'laptop') { rr(c, hx - 12, hy - 16, 26, 18, 2); fs(c, '#c9d1dc', 2.5); circ(c, hx + 1, hy - 7, 2.5, '#fff', 0); }
  if (o.hold === 'folder') { rr(c, hx - 8, hy - 16, 20, 24, 2); fs(c, o.folder ?? '#ffd166'); c.fillStyle = '#fff'; c.fillRect(hx - 4, hy - 12, 12, 3); }
  if (o.hold === 'case') { rr(c, hx - 12, hy + 2, 26, 19, 3); fs(c, '#7a4a2a'); c.fillStyle = '#f2c14e'; c.fillRect(hx - 1, hy + 8, 5, 5); }
  c.restore();
  c.restore();
}
export function drawCup(c, x, y, t = 0) {
  c.beginPath(); c.moveTo(x - 7, y - 14); c.lineTo(x + 7, y - 14); c.lineTo(x + 5, y + 4); c.lineTo(x - 5, y + 4); c.closePath(); fs(c, '#fffaf0', 2.4);
  c.fillStyle = '#b5651d'; c.fillRect(x - 5.5, y - 8, 11, 6);
  rr(c, x - 8.5, y - 18, 17, 5, 2); fs(c, '#4a3b3b', 2);
  c.strokeStyle = '#ffffffaa'; c.lineWidth = 2; c.beginPath(); const k = Math.sin(t * 4) * 2; c.moveTo(x - 1, y - 21); c.quadraticCurveTo(x + 4 + k, y - 26, x + k, y - 31); c.stroke();
}

// Head-and-shoulders portrait for UI.
export function drawPortrait(c, L, size, o = {}) {
  c.save(); c.clearRect(0, 0, size, size);
  const g = c.createLinearGradient(0, 0, 0, size); g.addColorStop(0, o.bg ?? '#ffe8c2'); g.addColorStop(1, shade(o.bg ?? '#ffe8c2', -0.15));
  c.fillStyle = g; c.fillRect(0, 0, size, size);
  const k = size / 100;
  c.scale(k, k);
  drawPerson(c, { ...L, w: 1, h: 1 }, 46, 168, { t: o.t ?? 1, mood: o.mood ?? 'happy', noShadow: true, scale: 1.25, lanyard: o.lanyard, talk: o.talk });
  c.restore();
}
