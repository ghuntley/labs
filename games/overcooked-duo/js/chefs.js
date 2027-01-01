// The two chefs: chibi proportions, big heads, stubby limbs.
import * as THREE from 'three';
import { FX } from '../core/tuning.js';
import { Kit, MAT, sphGeo, canvasTex, at, group, mix } from './kit.js';

export const CHEFS = [
  { key: 'poteto', name: 'poteto', color: '#ff5fa2', hex: 0xff5fa2, dark: '#b8326f' },
  { key: 'elon', name: 'Elon', color: '#3aa0ff', hex: 0x3aa0ff, dark: '#1f62b8' },
];

export const HATS = [
  { name: 'Classic Toque', need: 0 },
  { name: 'Sweet Spud', need: 2 },
  { name: 'Rocket', need: 4 },
  { name: 'Hard Hat', need: 6 },
  { name: 'Propeller Cap', need: 9 },
  { name: 'Traffic Cone', need: 12 },
  { name: 'Space Helmet', need: 15 },
  { name: 'Golden Crown', need: 18 },
];

const LOOK = [
  { skin: 0xffdcc4, skin2: 0xf2b89c, hair: 0x3b2722, hair2: 0x55392e, top: 0x2e2c38, top2: 0x3d3a4a, apron: 0xfff3e6, trim: 0xff5fa2, legs: 0x3a4468, shoe: 0xf4f1ea, w: 0.92 },
  { skin: 0xf6c7a4, skin2: 0xe0a583, hair: 0x4a3226, hair2: 0x6a4a36, top: 0x24262c, top2: 0x34373f, apron: 0xf4f6fa, trim: 0x3aa0ff, legs: 0x2c3346, shoe: 0x1e1f24, w: 1.1 },
];

// ------------------------------------------------------------ face decals
const faces = new Map();
function faceTex(who, mood) {
  const key = who + mood;
  if (faces.has(key)) return faces.get(key);
  const t = canvasTex(256, 192, (c, W, H) => {
    const ink = '#2a1a1c';
    c.lineCap = 'round'; c.lineJoin = 'round';
    const ex = 50, ey = 90, cx = W / 2;
    // blush
    for (const s of [-1, 1]) {
      const g = c.createRadialGradient(cx + s * 74, 124, 2, cx + s * 74, 124, 24);
      g.addColorStop(0, who ? 'rgba(255,120,100,.35)' : 'rgba(255,105,120,.7)'); g.addColorStop(1, 'rgba(255,110,120,0)');
      c.fillStyle = g; c.fillRect(cx + s * 74 - 30, 94, 60, 60);
    }
    const eye = s => {
      const x = cx + s * ex;
      c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 8;
      if (mood === 'happy') { c.beginPath(); c.arc(x, ey + 8, 15, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); return; }
      if (mood === 'blink') { c.beginPath(); c.moveTo(x - 14, ey + 2); c.quadraticCurveTo(x, ey + 10, x + 14, ey + 2); c.stroke(); return; }
      if (mood === 'dizzy') { c.lineWidth = 5; c.beginPath(); for (let a = 0; a < 12; a += 0.3) { const r = a * 1.4; c.lineTo(x + Math.cos(a) * r, ey + Math.sin(a) * r); } c.stroke(); return; }
      if (mood === 'shock') {
        c.fillStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.ellipse(x, ey, 17, 20, 0, 0, 7); c.fill(); c.stroke();
        c.fillStyle = ink; c.beginPath(); c.arc(x, ey, 6, 0, 7); c.fill(); return;
      }
      const rx = who ? 10.5 : 12.5, ry = who ? 14 : 17;
      if (who) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, ey, 18, 16, 0, 0, 7); c.fill(); c.fillStyle = '#5b6b52'; c.beginPath(); c.ellipse(x, ey + 1, 12.5, 14.5, 0, 0, 7); c.fill(); c.fillStyle = ink; c.beginPath(); c.arc(x, ey + 1, 7.5, 0, 7); c.fill();
        c.lineWidth = 6; c.beginPath(); c.ellipse(x, ey + 2, 19, 17, 0, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); }
      else { c.beginPath(); c.ellipse(x, ey, rx, ry, 0, 0, 7); c.fill(); c.fillStyle = '#6a3c34'; c.beginPath(); c.ellipse(x, ey + 7, 8, 7, 0, 0, 7); c.fill();
        c.lineWidth = 6; c.beginPath(); c.moveTo(x - 15, ey - 10); c.quadraticCurveTo(x, ey - 24, x + 15, ey - 10); c.stroke();
        c.beginPath(); c.moveTo(x + s * 13, ey - 12); c.lineTo(x + s * 20, ey - 17); c.stroke(); }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 4, ey - 6, who ? 4 : 5, 0, 7); c.fill();
      if (!who) { c.beginPath(); c.arc(x - 4, ey + 6, 2.5, 0, 7); c.fill(); }
    };
    eye(-1); eye(1);
    // brows
    c.strokeStyle = who ? '#4a3226' : '#3b2722'; c.lineWidth = who ? 10 : 5;
    for (const s of [-1, 1]) {
      const x = cx + s * ex, y = who ? 62 : 58;
      c.beginPath();
      if (mood === 'focus') { c.moveTo(x + s * 16, y - 5); c.lineTo(x - s * 14, y + 5); }
      else if (mood === 'sad' || mood === 'shock') { c.moveTo(x + s * 15, y + 3); c.lineTo(x - s * 13, y - 8); }
      else if (who) { c.moveTo(x - s * 17, y + 3); c.quadraticCurveTo(x, y - 6 - (s > 0 ? 6 : 0), x + s * 18, y + (s > 0 ? -3 : 2)); }
      else { c.moveTo(x - 15, y + 2); c.quadraticCurveTo(x, y - 8, x + 15, y + 2); }
      c.stroke();
    }
    // mouth
    const my = who ? 142 : 136;
    c.strokeStyle = ink; c.lineWidth = 6;
    if (mood === 'happy' || mood === 'talk') {
      const w = mood === 'talk' ? 13 : who ? 26 : 18;
      c.fillStyle = '#8a2a34'; c.beginPath(); c.moveTo(cx - w, my - 6); c.quadraticCurveTo(cx, my - 2, cx + w, my - 6); c.quadraticCurveTo(cx + w * 0.8, my + 22, cx, my + 22); c.quadraticCurveTo(cx - w * 0.8, my + 22, cx - w, my - 6); c.fill();
      c.save(); c.clip(); c.fillStyle = '#ff7a86'; c.beginPath(); c.ellipse(cx, my + 22, w * 0.7, 10, 0, 0, 7); c.fill();
      if (who) { c.fillStyle = '#fff'; c.fillRect(cx - w, my - 8, w * 2, 11); } c.restore();
      c.lineWidth = 4; c.stroke();
    } else if (mood === 'shock') { c.fillStyle = '#8a2a34'; c.beginPath(); c.ellipse(cx, my + 6, 11, 14, 0, 0, 7); c.fill(); c.lineWidth = 4; c.stroke(); }
    else if (mood === 'sad' || mood === 'dizzy') { c.beginPath(); c.moveTo(cx - 14, my + 10); c.quadraticCurveTo(cx, my - 4, cx + 14, my + 10); c.stroke(); }
    else if (mood === 'focus') { c.beginPath(); c.moveTo(cx - 10, my + 4); c.lineTo(cx + 10, my + 2); c.stroke(); if (!who) { c.fillStyle = '#ff7a86'; c.beginPath(); c.arc(cx + 7, my + 6, 6, 0, Math.PI); c.fill(); } }
    else if (who) { c.fillStyle = '#fff'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(cx - 27, my - 6); c.quadraticCurveTo(cx + 2, my + 1, cx + 29, my - 11); c.quadraticCurveTo(cx + 4, my + 30, cx - 27, my - 6); c.fill(); c.stroke(); }
    else { c.beginPath(); c.moveTo(cx - 13, my); c.quadraticCurveTo(cx - 6, my + 10, cx, my + 2); c.quadraticCurveTo(cx + 6, my + 10, cx + 13, my); c.stroke(); }
  });
  faces.set(key, t);
  return t;
}

function emblemTex(who) {
  return canvasTex(128, 128, c => {
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (who === 0) {
      // a roasted sweet potato
      c.translate(64, 66); c.rotate(-0.5);
      c.fillStyle = '#a8325a'; c.strokeStyle = '#5a1830'; c.lineWidth = 7;
      c.beginPath(); c.ellipse(0, 0, 50, 28, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#ffc531'; c.beginPath(); c.ellipse(4, -4, 28, 14, 0, 0, 7); c.fill();
    } else {
      c.translate(64, 64); c.rotate(0.6);
      c.strokeStyle = '#1c2a44'; c.lineWidth = 6;
      c.fillStyle = '#ff9a2a'; c.beginPath(); c.moveTo(-12, 26); c.lineTo(0, 58); c.lineTo(12, 26); c.fill();
      c.fillStyle = '#ff4a3d';
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 14, 4); c.lineTo(s * 32, 32); c.lineTo(s * 14, 26); c.fill(); c.stroke(); }
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -54); c.quadraticCurveTo(24, -24, 16, 28); c.lineTo(-16, 28); c.quadraticCurveTo(-24, -24, 0, -54); c.fill(); c.stroke();
      c.fillStyle = '#3aa0ff'; c.beginPath(); c.arc(0, -10, 9, 0, 7); c.fill(); c.stroke();
    }
  });
}

// ------------------------------------------------------------ hats
export function hatGeo(i, who) {
  const k = new Kit(), trim = CHEFS[who].hex;
  switch (i) {
    case 1: // sweet potato
      k.ball(0.3, 0, 0.16, 0, 0x9c2f55, { sx: 1.35, sy: 0.75, sz: 0.95, c2: 0xc4507a, warp: v => { v.y *= 1 - Math.abs(v.x) * 0.3; v.z *= 1 - Math.abs(v.x) * 0.3; } });
      k.ball(0.2, 0, 0.31, 0.03, 0xffb52e, { sx: 1.3, sy: 0.4, sz: 0.8, c2: 0xffe066 });
      k.cbox(0.1, 0.06, 0.1, 0.03, 0.4, 0.03, 0xfff3b0, 0.015, { ry: 0.5 });
      break;
    case 2: // rocket
      k.lathe([[0.2, 0], [0.22, 0.1], [0.21, 0.35], [0.15, 0.55], [0.06, 0.7], [0, 0.74]], 0, 0, 0, 0xf2f4f8);
      k.lathe([[0.158, 0.54], [0.065, 0.705], [0, 0.75]], 0, 0, 0, 0xff4a3d);
      k.ball(0.075, 0, 0.32, 0.19, 0x3aa0ff, { sz: 0.5 });
      k.ring(0.08, 0.018, 0, 0.32, 0.2, 0x39404f, { rx: 0 });
      for (let a = 0; a < 3; a++) { k.push(0, 0, 0, a * 2.094 + 1.047); k.slab([[0.18, 0.25], [0.36, -0.02], [0.2, 0.0]], 0.04, 0, 0, 0, 0xff4a3d); k.pop(); }
      break;
    case 3: // hard hat
      k.dome(0.36, 0, 0.02, 0, 0xffc21a, { sy: 0.85 });
      k.cyl(0.44, 0.46, 0.04, 0, 0, 0.05, 0xf0a800);
      k.cbox(0.1, 0.1, 0.66, 0, 0.27, 0, 0xffd84a, 0.04);
      k.cbox(0.16, 0.08, 0.04, 0, 0.15, 0.33, trim, 0.02, { rx: -0.4 });
      break;
    case 4: // propeller cap
      for (let a = 0; a < 6; a++) k.add(sphGeo(4, 6, 0, Math.PI / 2, a * Math.PI / 3, Math.PI / 3), [0xff4a3d, 0xffc21a, 0x3aa0ff][a % 3], { s: 0.34, sy: 0.8 });
      k.cyl(0.02, 0.02, 0.16, 0, 0.26, 0, 0x555a66);
      k.ball(0.04, 0, 0.42, 0, 0xffc21a);
      break;
    case 5: // cone
      k.box(0.56, 0.06, 0.56, 0, 0, 0, 0xff6a1a, 0.03);
      k.cyl(0.05, 0.22, 0.62, 0, 0.05, 0, 0xff7a22);
      k.cyl(0.125, 0.165, 0.14, 0, 0.25, 0, 0xffffff);
      break;
    case 6: // space helmet collar + antenna (bubble added separately)
      k.ring(0.36, 0.07, 0, -0.62, 0, 0xe8ecf2);
      k.ring(0.37, 0.03, 0, -0.56, 0, trim);
      k.rod(0.015, 0.3, 0.3, 0.3, -0.1, 0x8890a0, { rz: -0.3 });
      k.ball(0.05, 0.35, 0.45, -0.1, 0xff4a3d);
      break;
    case 7: // crown
      k.cyl(0.3, 0.27, 0.16, 0, 0, 0, 0xffc21a, { open: true, seg: 20 });
      k.cyl(0.28, 0.26, 0.16, 0, 0, 0, 0xd99a00, { seg: 20 });
      for (let a = 0; a < 6; a++) { const an = a / 6 * Math.PI * 2; k.cone(0.09, 0.2, Math.sin(an) * 0.25, 0.15, Math.cos(an) * 0.25, 0xffd23a, { seg: 6 }); k.ball(0.04, Math.sin(an) * 0.25, 0.36, Math.cos(an) * 0.25, 0xfff0a0); k.ball(0.04, Math.sin(an) * 0.29, 0.08, Math.cos(an) * 0.29, a % 2 ? 0xff3a5a : 0x3aa0ff); }
      break;
    default: // toque
      k.cyl(0.29, 0.28, 0.2, 0, 0, 0, 0xf4f4f8, { seg: 20 });
      k.cyl(0.297, 0.29, 0.06, 0, 0.01, 0, trim, { seg: 20 });
      k.lathe([[0.29, 0.18], [0.33, 0.26], [0.39, 0.36], [0.4, 0.44], [0.34, 0.52], [0.2, 0.57], [0, 0.58]], 0, 0, 0, 0xe9ebf3, { seg: 36, c2: 0xffffff, warp: v => { const a = Math.atan2(v.z, v.x), f = 1 + 0.07 * Math.cos(a * 6) * Math.min(1, (v.y - 0.18) * 6); v.x *= f; v.z *= f; } });
  }
  return k.geo();
}

// ------------------------------------------------------------ body parts
const geoCache = new Map();
const cached = (key, f) => { if (!geoCache.has(key)) geoCache.set(key, f()); return geoCache.get(key); };
const HR = 0.36; // head radius

function headGeo(who) {
  const L = LOOK[who], k = new Kit();
  const warp = who ? v => { if (v.y < 0) { const j = Math.sin(-v.y * Math.PI); v.x *= 1 + 0.1 * j; v.y *= 1.1; } } : v => { if (v.y < 0) v.x *= 1 + 0.05 * Math.sin(-v.y * 3); };
  k.add(sphGeo(24, 18), L.skin, { sx: HR * 1.06, sy: HR * 0.95, sz: HR * 0.98, warp });
  for (const s of [-1, 1]) k.ball(0.07, s * HR * 1.04, -0.03, 0, L.skin2, { sx: 0.6 });
  k.ball(who ? 0.042 : 0.026, 0, -0.075, HR * 0.965, L.skin2, { sy: 0.85 });
  if (who === 0) {
    // hair cap
    k.add(sphGeo(24, 14, 0, Math.PI * 0.62), L.hair, { y: 0.03, z: -0.03, sx: HR * 1.14, sy: HR * 1.06, sz: HR * 1.1, rx: -0.42, c2: L.hair2 });
    k.ball(HR, 0, -0.06, -0.13, L.hair, { sx: 1.13, sy: 1.05, sz: 0.92 });
    // bangs
    const bangs = [[-0.27, 0.16, 0.2, 0.45], [-0.18, 0.205, 0.275, 0.25], [-0.08, 0.225, 0.315, 0.15], [0.03, 0.235, 0.322, -0.1], [0.13, 0.22, 0.3, -0.25], [0.22, 0.19, 0.25, -0.35], [0.29, 0.15, 0.18, -0.5]];
    bangs.forEach(([x, y, z, r], i) => k.ball(0.1, x, y, z, i % 2 ? mix(L.hair, L.hair2, 0.5) : L.hair, { sx: 0.72, sy: 1.25 + (i % 2) * 0.15, sz: 0.5, rz: r, rx: -0.5, ry: x * 1.6, c2: L.hair2, warp: v => { if (v.y < 0) v.x *= 1 + v.y * 0.65; } }));
    // side locks
    for (const s of [-1, 1]) {
      k.ball(0.12, s * 0.335, 0.04, 0.04, L.hair, { sx: 0.62, sy: 1.9, sz: 1.5 });
      k.ball(0.14, s * 0.3, -0.14, -0.08, L.hair, { sx: 0.7, sy: 1.7, sz: 1.2 });
      k.tube([[s * 0.34, 0.08, 0.1], [s * 0.365, -0.12, 0.11], [s * 0.34, -0.3, 0.1], [s * 0.29, -0.44, 0.13]], 0.07, L.hair, { taper: t => 1 - t * 0.75, rs: 8 });
    }
    // round gold glasses
    for (const s of [-1, 1]) {
      k.ring(0.098, 0.011, s * 0.138, -0.02, HR * 0.93 + 0.012, 0xc8902e, { rx: 0, ry: s * 0.38, ts: 24 });
      k.tube([[s * 0.228, -0.01, 0.305], [s * 0.33, 0.0, 0.2], [s * 0.385, 0.0, 0.02]], 0.009, 0xc8902e, { rs: 4 });
    }
    k.rod(0.01, 0.1, 0, -0.01, HR + 0.022, 0xc8902e, { rz: Math.PI / 2, seg: 5 });
    // hair clip
    k.cbox(0.05, 0.045, 0.14, 0.36, 0.13, 0.16, 0xffc531, 0.015, { rx: 0.4, ry: 0.5 });
  } else {
    k.add(sphGeo(24, 12, 0, Math.PI * 0.56), L.hair, { y: 0.035, z: -0.035, sx: HR * 1.12, sy: HR * 1.05, sz: HR * 1.08, rx: -0.55, c2: L.hair2 });
    // swept quiff
    k.ball(0.2, 0.03, 0.275, 0.16, L.hair, { sx: 1.5, sy: 0.55, sz: 1.0, rz: 0.1, rx: -0.35, c2: L.hair2 });
    k.ball(0.13, -0.16, 0.255, 0.2, L.hair2, { sx: 1.25, sy: 0.6, sz: 0.9, rz: 0.3, c2: 0x7a5842 });
    k.ball(0.12, 0.2, 0.24, 0.16, L.hair, { sx: 1.1, sy: 0.65, sz: 1.1, rz: -0.45, c2: L.hair2 });
    for (const s of [-1, 1]) {
      k.ball(0.1, s * 0.335, 0.13, 0.02, L.hair, { sx: 0.6, sy: 1.1, sz: 1.5 });
      k.ball(0.05, s * 0.36, 0.06, 0.1, L.hair, { sx: 0.5, sy: 1.3, sz: 0.9 });
    }
    k.ball(HR * 0.95, 0, 0.0, -0.1, L.hair, { sx: 1.1, sy: 0.95, sz: 0.95 });
  }
  return k.geo();
}
function hairTailGeo() {
  const L = LOOK[0], k = new Kit();
  k.ball(0.3, 0, -0.2, -0.04, L.hair, { sx: 1.25, sy: 1.25, sz: 0.6 });
  for (let i = -2; i <= 2; i++) k.tube([[i * 0.12, 0, 0], [i * 0.15, -0.25, -0.08], [i * 0.16 + 0.03, -0.45, -0.06], [i * 0.15, -0.6 + Math.abs(i) * 0.04, -0.1]], 0.11, i % 2 ? L.hair2 : L.hair, { taper: t => 1 - t * 0.75, rs: 8 });
  return k.geo();
}
function bodyGeo(who) {
  const L = LOOK[who], k = new Kit(), w = L.w;
  k.lathe([[0, 0], [0.2, 0.0], [0.25, 0.06], [0.25, 0.2], [0.22, 0.34], [0.15, 0.42], [0, 0.44]], 0, 0, 0, L.top, { sx: w, sz: 0.85, seg: 18, c2: L.top2 });
  // apron wraps the front
  k.lathe([[0.262, 0.02], [0.266, 0.2], [0.245, 0.3]], 0, 0, 0, L.apron, { sx: w, sz: 0.87, p0: -1.25, pl: 2.5, seg: 14 });
  k.lathe([[0.25, 0.28], [0.215, 0.37], [0.17, 0.415]], 0, 0, 0, L.apron, { sx: w, sz: 0.9, p0: -0.6, pl: 1.2, seg: 8 });
  k.lathe([[0.268, 0.015], [0.27, 0.06]], 0, 0, 0, L.trim, { sx: w, sz: 0.885, p0: -1.26, pl: 2.52, seg: 14 });
  k.ring(0.255, 0.022, 0, 0.22, 0, L.trim, { sx: w, sy: 0.87 });
  // neckerchief
  k.ring(0.15, 0.045, 0, 0.42, 0, L.trim, { rs: 8 });
  k.cone(0.06, 0.1, 0, 0.36, 0.16, L.trim, { rx: Math.PI, seg: 4 });
  // bow at the back
  for (const s of [-1, 1]) k.ball(0.06, s * 0.06, 0.22, -0.23, L.trim, { sx: 1.2, sz: 0.5 });
  return k.geo();
}
function armGeo(who) {
  const L = LOOK[who], k = new Kit();
  k.ball(0.085, 0, -0.02, 0, L.top2);
  k.rod(0.07, 0.16, 0, -0.1, 0, who ? L.skin : L.top, { taper: 0.9 });
  if (who) k.rod(0.082, 0.08, 0, -0.06, 0, L.top2);
  k.ball(0.085, 0, -0.22, 0, L.skin);
  return k.geo();
}
function legGeo(who) {
  const L = LOOK[who], k = new Kit();
  k.rod(0.075, 0.16, 0, -0.07, 0, L.legs);
  k.ball(0.1, 0, -0.17, 0.04, L.shoe, { sy: 0.65, sz: 1.35 });
  if (!who) k.ball(0.1, 0, -0.2, 0.04, L.trim, { sy: 0.3, sz: 1.38, sx: 1.03 });
  return k.geo();
}
function knifeGeo() {
  const k = new Kit();
  k.cbox(0.04, 0.05, 0.12, 0, 0, 0, 0x5a3420, 0.015);
  k.slab([[0, -0.02], [0.26, -0.02], [0.3, 0.03], [0, 0.08]], 0.012, 0, 0, 0.06, 0xe4eaf2, { ry: -Math.PI / 2, bev: 0.004 });
  return k.geo();
}

const part = (g, mat = MAT.char) => { const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; };
let faceGeo, emblemGeo, bubbleMat;
const emblems = [];

export class ChefModel {
  constructor(who, hat = 0) {
    this.who = who;
    const L = LOOK[who];
    this.root = new THREE.Group();
    this.body = group(); this.root.add(this.body);       // squash pivot at the feet
    this.torso = at(group(part(cached('b' + who, () => bodyGeo(who)))), 0, 0.2, 0); this.body.add(this.torso);
    emblemGeo ??= new THREE.CylinderGeometry(0.275, 0.275, 0.17, 8, 1, true, -0.36, 0.72);
    emblems[who] ??= new THREE.MeshLambertMaterial({ map: emblemTex(who), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const em = at(new THREE.Mesh(emblemGeo, emblems[who]), 0, 0.14, 0); em.scale.set(L.w, 1, 0.88); this.torso.add(em);

    this.head = at(group(part(cached('h' + who, () => headGeo(who)))), 0, 0.72, 0); this.torso.add(this.head);
    faceGeo ??= new THREE.SphereGeometry(1, 16, 12, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.5 - 0.62, 1.36);
    this.faceMat = new THREE.MeshLambertMaterial({ map: faceTex(who, 'idle'), emissive: 0xffffff, emissiveMap: faceTex(who, 'idle'), emissiveIntensity: 0.35, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.face = new THREE.Mesh(faceGeo, this.faceMat);
    this.face.scale.set(HR * 1.06 * (who ? 1.06 : 1.03), HR * 0.95 * (who ? 1.06 : 1.012), HR * 0.98 * 1.015);
    this.face.position.y = -0.01;
    this.face.renderOrder = 1;
    this.head.add(this.face);
    if (who === 0) { this.tail = at(part(cached('tail', hairTailGeo)), 0, -0.05, -0.2); this.head.add(this.tail); }

    this.hatPivot = at(group(), 0, 0.27, -0.03); this.head.add(this.hatPivot);
    this.setHat(hat);

    this.arms = [-1, 1].map(s => { const a = at(group(part(cached('a' + who, () => armGeo(who)))), s * 0.24 * L.w, 0.33, 0); this.torso.add(a); return a; });
    this.legs = [-1, 1].map(s => { const l = at(group(part(cached('l' + who, () => legGeo(who)))), s * 0.11, 0.23, 0); this.body.add(l); return l; });
    this.knife = at(part(cached('knife', knifeGeo)), 0, -0.24, 0.05); this.knife.visible = false; this.arms[0].add(this.knife);
    this.hold = at(group(), 0, 0.5, 0.42); this.body.add(this.hold);

    this.mood = 'idle'; this.phase = who * 2; this.sq = 0; this.sqv = 0; this.blink = 2 + who; this.t = who * 1.7;
    this.lean = 0; this.yaw = 0; this.hatV = 0; this.hatA = 0; this.expr = null; this.exprT = 0; this.hop = 0; this.hopV = 0;
  }
  setHat(i) {
    if (this.hat === i) return;
    this.hat = i;
    this.hatPivot.clear();
    const m = part(cached(`hat${i}.${this.who}`, () => hatGeo(i, this.who)));
    if (i === 0) m.scale.set(0.85, 0.62, 0.85);
    this.hatPivot.add(m);
    this.hatPivot.rotation.z = i === 0 ? (this.who ? -0.08 : 0.1) : 0;
    this.prop = null;
    if (i === 4) {
      this.prop = at(part(cached('prop', () => new Kit().cbox(0.6, 0.02, 0.09, 0, 0, 0, 0x3ad07a, 0.01).cbox(0.09, 0.02, 0.6, 0, 0, 0, 0xff5fa2, 0.01).geo())), 0, 0.42, 0);
      this.hatPivot.add(this.prop);
    }
    if (i === 6) {
      bubbleMat ??= new THREE.MeshPhongMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.25, shininess: 120, specular: 0xffffff, depthWrite: false });
      const b = at(new THREE.Mesh(sphGeo(20, 14), bubbleMat), 0, -0.27, 0.03); b.scale.setScalar(0.56); b.renderOrder = 3;
      this.hatPivot.add(b);
    }
  }
  setMood(m) {
    if (m === this.mood) return;
    this.mood = m;
    const t = faceTex(this.who, m);
    this.faceMat.map = t; this.faceMat.emissiveMap = t;
  }
  feel(m, sec = 1.2) { this.expr = m; this.exprT = sec; }
  pop(a = 1) { this.sqv -= 5 * a; }
  jump(v = 3) { if (this.hop <= 0.01) { this.hopV = v; this.hop = 0.011; this.sqv += 4; } }

  // s: { speed, carry, work (0/1/2), dash, stun, spray, pose, talk }
  update(dt, s) {
    this.t += dt;
    const sp = Math.min(1.4, s.speed ?? 0);
    this.phase += dt * (sp > 0.05 ? 9 + sp * 7 : 0);
    const sw = Math.sin(this.phase) * Math.min(1, sp);
    // spring squash
    const n = Math.ceil(dt * 60 - 1e-6), h = n ? dt / n : 0;
    for (let i = 0; i < n; i++) { this.sqv += (-this.sq * FX.springK - this.sqv * FX.springDamp) * h; this.sq += this.sqv * h; }
    this.sq = Math.max(-FX.squashMax, Math.min(FX.squashMax, this.sq));
    if (this.hop > 0) { this.hopV -= 16 * dt; this.hop += this.hopV * dt; if (this.hop <= 0) { this.hop = 0; this.sqv -= 3; } }
    const breathe = Math.sin(this.t * 3) * 0.012;
    const st = this.sq + breathe + (s.dash ? 0.08 : 0);
    this.body.scale.set(1 - st * 0.5, 1 + st, 1 - st * 0.5);
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.06 * Math.min(1, sp) + this.hop;

    const k = 1 - Math.exp(-18 * dt);
    const to = (o, p, v) => { o[p] += (v - o[p]) * k; };
    this.lean += ((s.dash ? 0.38 : sp * FX.leanDeg * Math.PI / 180) - this.lean) * k;
    this.torso.rotation.x = this.lean + (s.work ? 0.15 : 0);
    this.torso.rotation.z = sw * 0.07 + (s.stun ? Math.sin(this.t * 8) * 0.2 : 0);
    this.legs[0].rotation.x = sw * 0.9; this.legs[1].rotation.x = -sw * 0.9;
    this.legs[0].position.y = 0.23 + Math.max(0, sw) * 0.04; this.legs[1].position.y = 0.23 + Math.max(0, -sw) * 0.04;

    const [A, B] = this.arms;
    let ax = -sw * 0.8, bx = sw * 0.8, az = -0.25, bz = 0.25, hx = -0.08 - (s.tilt ?? 0), hz = 0, hy = 0;
    this.knife.visible = s.work === 1;
    if (s.pose === 'cheer') { const w = Math.sin(this.t * 12) * 0.25; ax = bx = -0.3; az = -2.0 + w; bz = 2.0 - w; hz = Math.sin(this.t * 6) * 0.1; if (s.carry) { ax = bx = -1.5; az = 0.12; bz = -0.12; } if (this.hop <= 0 && Math.sin(this.t * 5) > 0.95) this.jump(3.2); }
    else if (s.pose === 'wave') { bz = 2.0 + Math.sin(this.t * 10) * 0.35; bx = -0.4; hz = -0.08; }
    else if (s.pose === 'sad') { az = -0.1; bz = 0.1; hx = 0.3; this.torso.rotation.x = 0.12; }
    else if (s.pose === 'panic') { const w = Math.sin(this.t * 25) * 0.4; az = -1.9 + w; bz = 1.9 + w; }
    else if (s.pose === 'present') { ax = bx = -1.3; az = 0.1; bz = -0.1; }
    else if (s.stun) { az = -1.2 + Math.sin(this.t * 10) * 0.4; bz = 1.2 + Math.cos(this.t * 10) * 0.4; hz = Math.sin(this.t * 7) * 0.25; }
    else if (s.work === 1) { const ch = Math.abs(Math.sin(this.t * 12.5)); ax = -1.0 - ch * 0.7; az = 0.15; bx = -1.2; bz = -0.2; hx = 0.12 + ch * 0.05; }
    else if (s.work === 2) { const w = Math.sin(this.t * 16); ax = -1.2 + w * 0.25; bx = -1.2 - w * 0.25; az = 0.2 + w * 0.15; bz = -0.2 + w * 0.15; hx = 0.15; hz = w * 0.05; }
    else if (s.carry) { ax = bx = -1.35; az = 0.12; bz = -0.12; }
    if (s.look !== undefined) hy = s.look;
    const kk = s.work ? 1 : k;
    A.rotation.x += (ax - A.rotation.x) * kk; B.rotation.x += (bx - B.rotation.x) * kk;
    to(A.rotation, 'z', az); to(B.rotation, 'z', bz);
    const reach = Math.abs(az) > 1.5 || Math.abs(bz) > 1.5 ? 1.35 : 1;
    A.scale.setScalar(Math.abs(az) > 1.5 ? reach : 1); B.scale.setScalar(Math.abs(bz) > 1.5 ? reach : 1);
    to(this.head.rotation, 'x', hx - this.lean * 0.5); to(this.head.rotation, 'z', hz);
    this.head.rotation.y += (hy - this.head.rotation.y) * (1 - Math.exp(-6 * dt));
    this.hold.position.y = 0.46 + Math.sin(this.phase * 2) * 0.015 * sp + (s.holdUp ?? 0);

    // follow-through on hat and hair
    const target = -this.lean * 0.6 + this.sqv * 0.02;
    for (let i = 0; i < n; i++) { this.hatV += ((target - this.hatA) * 120 - this.hatV * 9) * h; this.hatA += this.hatV * h; }
    this.hatPivot.rotation.x = this.hat === 6 ? 0 : this.hatA - 0.12;
    if (this.tail) this.tail.rotation.x = 0.12 + this.lean * 1.3 + Math.sin(this.phase) * 0.05 * sp + Math.max(-0.1, this.hopV * 0.03);
    if (this.prop) this.prop.rotation.y += dt * (6 + sp * 20);

    // face
    this.exprT -= dt; this.blink -= dt;
    if (this.blink < -0.12) this.blink = 2 + ((this.t * 13.7) % 3);
    let m = s.mood ?? 'idle';
    if (s.stun) m = 'dizzy';
    else if (this.exprT > 0) m = this.expr;
    else if (s.talk) m = Math.sin(this.t * 22) > 0 ? 'talk' : 'idle';
    else if (s.work) m = 'focus';
    else if (s.pose === 'cheer' || s.pose === 'wave' || s.pose === 'present') m = 'happy';
    else if (s.pose === 'sad') m = 'sad';
    else if (s.pose === 'panic') m = 'shock';
    if (m === 'idle' && this.blink < 0) m = 'blink';
    this.setMood(m);
  }
}
