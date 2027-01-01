// Cartoon caricatures, drawn in code. Origin is between the feet; a figure
// stands about 120 units tall and faces right (flip with dir = -1).
import { INK, TAU, rr, circ, ell, poly, fs, line, limb, star } from './paint.js';

export const TEAM = [
  { main: '#22c8ff', dark: '#1466d8', light: '#b8f1ff', deep: '#0d2a6b' },
  { main: '#ff7a45', dark: '#c9452a', light: '#ffd9b8', deep: '#6b2416' },
];

export const LOOKS = [
  { id: 'classic', name: 'Keynote Black', coat: '#2c2b3a', coatD: '#1c1b28', shirt: '#44435a', pants: '#30344a', shoe: '#f4f4f8', trim: '#22c8ff' },
  { id: 'astro', name: 'Orbital Tux', coat: '#f2f4fa', coatD: '#c5cbe0', shirt: '#2c2b3a', pants: '#dfe3f0', shoe: '#2c2b3a', trim: '#ff4d6d', hat: 'none' },
  { id: 'rodeo', name: 'Rocket Rancher', coat: '#b5763c', coatD: '#8a5226', shirt: '#f3e2c0', pants: '#3d5a99', shoe: '#6b3b1e', trim: '#ffd23f', hat: 'cowboy' },
  { id: 'mars', name: 'Mars Tracksuit', coat: '#e8452c', coatD: '#b02c1c', shirt: '#ffcf9e', pants: '#e8452c', shoe: '#ffffff', trim: '#ffffff', hat: 'none' },
  { id: 'disco', name: 'Synth Founder', coat: '#a24bff', coatD: '#7028c9', shirt: '#ffe14d', pants: '#2a1f5c', shoe: '#ff5fd2', trim: '#5ff5e0', hat: 'shades' },
  { id: 'gilded', name: 'Solid Gold', coat: '#f5c02e', coatD: '#c98a12', shirt: '#2c2b3a', pants: '#2c2b3a', shoe: '#f5c02e', trim: '#fff3b0', hat: 'crown' },
];
// Co-op crew colours, each paired with a shape so colour is never alone.
export const CREW = ['#22c8ff', '#7dff6a', '#ff5fd2', '#ffe14d'];

const SKIN_E = '#f6c7a1', SKIN_ED = '#e0a07c', SKIN_D = '#f3c09a', SKIN_DD = '#d99a76';

function eyes(c, x, y, gap, mood, look, blink, big = 1) {
  for (const s of [-1, 1]) {
    const ex = x + s * gap, sc = (s < 0 ? 0.92 : 1) * big;
    if (mood === 'cheer' || mood === 'happy') {
      c.beginPath(); c.arc(ex, y + 3, 5.5 * sc, Math.PI * 1.1, Math.PI * 1.9); fs(c, null, 3.4); continue;
    }
    if (blink || mood === 'read') { line(c, ex - 5, y + 1, ex + 5, y + 1, INK, 3.2); continue; }
    const wide = mood === 'shock' ? 1.3 : 1;
    const rx = 6 * sc * wide, ry = (c.eyeH ?? 7.5) * sc * wide;
    ell(c, ex, y, rx, ry); fs(c, '#fff', 0);
    const pr = mood === 'shock' ? 2.5 : 3.8 * sc;
    c.save(); ell(c, ex, y, rx, ry); c.clip();
    const py_ = mood === 'smug' ? 2.2 : 0.8;
    circ(c, ex + 1.4 + look * 1.4, y + py_, mood === 'smug' ? pr * 0.85 : pr); fs(c, INK, 0);
    circ(c, ex + 2.6 + look * 1.4, y + py_ - 1.2, 1.2); fs(c, '#fff', 0);
    const lidded = mood === 'smug' || mood === 'focus' || mood === 'shout';
    const ly = y - ry + (mood === 'smug' ? ry * 0.62 : ry * 0.6), tilt = mood === 'smug' ? 0 : -s * 3;
    if (lidded) { poly(c, [ex - 10, y - 14, ex + 10, y - 14, ex + 10, ly + tilt, ex - 10, ly - tilt]); c.fillStyle = c.lid ?? SKIN_E; c.fill(); }
    c.restore();
    ell(c, ex, y, rx, ry); fs(c, null, 2.4);
    if (lidded) line(c, ex - rx - 0.5, ly - tilt * 0.7, ex + rx + 0.5, ly + tilt * 0.7, INK, 3.2);
  }
}

function mouth(c, x, y, mood, talk, w = 1) {
  c.lineJoin = 'round';
  if (talk > 0 && mood !== 'cheer' && mood !== 'shock') {
    const o = 2 + Math.abs(Math.sin(talk * 18)) * 6;
    ell(c, x, y + 1, 7 * w, o * 0.7); fs(c, '#7a1f35', 2.6); return;
  }
  switch (mood) {
    case 'cheer': case 'happy': case 'shout': {
      const d = mood === 'shout' ? 13 : 12;
      c.beginPath(); c.moveTo(x - 11 * w, y - 3); c.quadraticCurveTo(x, y - 1, x + 11 * w, y - 3);
      c.quadraticCurveTo(x + 9 * w, y + d, x, y + d); c.quadraticCurveTo(x - 9 * w, y + d, x - 11 * w, y - 3); c.closePath();
      fs(c, '#7a1f35', 0);
      c.save(); c.clip();
      c.fillStyle = '#fff'; c.fillRect(x - 12 * w, y - 5, 24 * w, 6);
      ell(c, x + 1, y + d, 7 * w, 5); fs(c, '#ff6f7d', 0);
      c.restore();
      c.beginPath(); c.moveTo(x - 11 * w, y - 3); c.quadraticCurveTo(x, y - 1, x + 11 * w, y - 3);
      c.quadraticCurveTo(x + 9 * w, y + d, x, y + d); c.quadraticCurveTo(x - 9 * w, y + d, x - 11 * w, y - 3); c.closePath();
      fs(c, null, 2.8); return;
    }
    case 'shock': ell(c, x, y + 3, 5.5 * w, 7.5); fs(c, '#7a1f35', 2.8); return;
    case 'sad': c.beginPath(); c.arc(x, y + 9, 8 * w, Math.PI * 1.2, Math.PI * 1.8); fs(c, null, 3); return;
    case 'worry':
      c.beginPath(); c.moveTo(x - 9 * w, y + 2);
      for (let i = 1; i <= 6; i++) c.lineTo(x - 9 * w + i * 3 * w, y + 2 + (i % 2 ? -2.5 : 2.5));
      fs(c, null, 2.8); return;
    case 'focus': case 'read':
      rr(c, x - 8 * w, y - 2, 16 * w, 6, 3); fs(c, '#fff', 2.6); line(c, x - 7 * w, y + 1, x + 7 * w, y + 1, INK, 1.4); return;
    case 'smug':
      c.beginPath(); c.moveTo(x - 9 * w, y + 1); c.quadraticCurveTo(x + 2, y + 6, x + 11 * w, y - 4); fs(c, null, 3.2);
      line(c, x + 10 * w, y - 6, x + 13 * w, y - 2, INK, 2.4); return;
    default: // grin
      c.beginPath(); c.moveTo(x - 10 * w, y - 2); c.quadraticCurveTo(x + 1, y + 1, x + 11 * w, y - 4);
      c.quadraticCurveTo(x + 6 * w, y + 9, x, y + 8); c.quadraticCurveTo(x - 7 * w, y + 7, x - 10 * w, y - 2); c.closePath();
      fs(c, '#fff', 2.8);
  }
}

function brows(c, x, y, gap, mood, col, th = 4.5) {
  for (const s of [-1, 1]) {
    let i = 0, o = 0; // inner, outer lift
    if (mood === 'focus' || mood === 'shout') { i = 4; o = -3; }
    else if (mood === 'sad' || mood === 'worry') { i = -5; o = 3; }
    else if (mood === 'shock' || mood === 'cheer') { i = -6; o = -5; }
    else if (mood === 'smug') { i = s > 0 ? -5 : 2; o = s > 0 ? -7 : 0; }
    else { i = -1; o = -2; }
    const bx = x + s * gap;
    c.beginPath(); c.moveTo(bx - s * 6, y + i); c.quadraticCurveTo(bx, y - 3 + (i + o) / 2, bx + s * 7, y + o);
    fs(c, null, th, col);
  }
}

// ---------------------------------------------------------------- Elon head
export function elonHead(c, o = {}) {
  const mood = o.mood ?? 'grin', t = o.turn ?? 0.5, L = LOOKS[o.look ?? 0] ?? LOOKS[0];
  const fx = 6 * t;
  // Broad skull, high forehead and a famously square jaw.
  const skull = () => {
    c.beginPath();
    c.moveTo(-31, -10);
    c.bezierCurveTo(-33, -46, 33, -46, 33, -12);
    c.bezierCurveTo(35, 4, 35, 18, 31, 27);
    c.bezierCurveTo(27, 36, 16, 39, 6, 39);
    c.bezierCurveTo(-8, 39, -20, 35, -26, 26);
    c.bezierCurveTo(-30, 18, -31, 6, -31, -10);
    c.closePath();
  };
  skull(); fs(c, SKIN_E, 0);
  c.save(); skull(); c.clip();
  c.beginPath(); c.moveTo(-40, -50); c.lineTo(-19, -50); c.bezierCurveTo(-27, -10, -25, 26, 10, 44); c.lineTo(-40, 46); c.fillStyle = SKIN_ED; c.fill();
  c.beginPath(); c.moveTo(-30, 22); c.quadraticCurveTo(6, 44, 40, 24); c.lineTo(40, 50); c.lineTo(-30, 50); c.fillStyle = 'rgba(190,110,80,.28)'; c.fill();
  c.restore();
  skull(); fs(c, null, 3.4);
  ell(c, -30, 5, 6.5, 9.5); fs(c, SKIN_E, 3);
  c.beginPath(); c.arc(-30, 5, 3.6, -1.2, 1.4); fs(c, null, 2, '#c98466');
  // Short dark hair swept up and back off a high hairline.
  const hair = '#3a2922', hairL = '#63493b';
  c.beginPath();
  c.moveTo(-32, 2);
  c.bezierCurveTo(-40, -20, -36, -42, -16, -50);
  c.bezierCurveTo(-2, -60, 22, -60, 34, -48);
  c.lineTo(31, -47);
  c.bezierCurveTo(40, -42, 42, -30, 37, -22);
  c.bezierCurveTo(36, -18, 35, -14, 33, -11);
  c.bezierCurveTo(33, -24, 31, -32, 24, -33);
  c.bezierCurveTo(18, -30, 12, -28, 7, -29);
  c.bezierCurveTo(2, -33, -8, -35, -13, -29);
  c.bezierCurveTo(-17, -24, -19, -16, -20, -5);
  c.lineTo(-24, -5);
  c.bezierCurveTo(-25, -9, -31, -8, -32, 2);
  c.closePath(); fs(c, hair, 3.4);
  c.beginPath(); c.moveTo(-8, -40); c.bezierCurveTo(4, -52, 20, -53, 30, -46); fs(c, null, 4, hairL);
  c.beginPath(); c.moveTo(8, -36); c.bezierCurveTo(16, -43, 26, -42, 33, -35); fs(c, null, 3, hairL);
  c.beginPath(); c.moveTo(-27, -22); c.bezierCurveTo(-26, -34, -20, -41, -12, -45); fs(c, null, 3, hairL);

  c.lid = SKIN_E; c.eyeH = 6.6;
  const ex = 6 + fx;
  if (L.hat !== 'shades') eyes(c, ex, -5, 12, mood, o.gaze ?? 0.3, o.blink, 1.02);
  brows(c, ex, -16, 12, mood, hair, 5.6);
  // nose
  c.beginPath(); c.moveTo(ex + 3, -4); c.quadraticCurveTo(ex + 11, 8, ex + 5, 10.5); c.quadraticCurveTo(ex + 1, 12, ex - 2, 9.5);
  c.fillStyle = 'rgba(200,120,90,.35)'; c.fill(); fs(c, null, 2.8, '#9c5a44');
  ell(c, ex - 17, 11, 6, 3.5); c.fillStyle = 'rgba(255,110,110,.2)'; c.fill();
  if (mood === 'grin' && !o.talk) {
    // lopsided grin
    const x = ex + 3, y = 20;
    c.beginPath(); c.moveTo(x - 12, y - 1); c.quadraticCurveTo(x, y + 1, x + 13, y - 6);
    c.quadraticCurveTo(x + 10, y + 9, x, y + 9); c.quadraticCurveTo(x - 9, y + 8, x - 12, y - 1); c.closePath();
    fs(c, '#fff', 2.8);
    c.beginPath(); c.moveTo(x - 9, y + 2.5); c.quadraticCurveTo(x + 1, y + 4, x + 10, y - 1); fs(c, null, 1.3, '#b9a9b9');
    line(c, x + 13, y - 9, x + 16, y - 4, '#9c5a44', 2.4);
  } else mouth(c, ex + 3, 20, mood, o.talk, 1.1);

  if (L.hat === 'cowboy') {
    c.save(); c.translate(0, -8);
    c.beginPath(); c.moveTo(-25, -32); c.bezierCurveTo(-27, -68, -8, -68, 2, -57); c.bezierCurveTo(12, -68, 31, -66, 29, -32); c.closePath(); fs(c, '#c98a4b', 3.4);
    c.beginPath(); c.moveTo(-25, -39); c.quadraticCurveTo(2, -33, 29, -39); fs(c, null, 6, '#6b3b1e');
    c.beginPath(); c.moveTo(-52, -42); c.quadraticCurveTo(0, -20, 54, -42); c.quadraticCurveTo(42, -24, 0, -25); c.quadraticCurveTo(-40, -24, -52, -42); fs(c, '#b5763c', 3.4);
    c.restore();
  } else if (L.hat === 'shades') {
    for (const s of [-1, 1]) { rr(c, ex + s * 12.5 - 10.5, -12, 21, 13, 4); fs(c, '#1b1530', 3); line(c, ex + s * 12.5 - 5, -8, ex + s * 12.5, -8, '#5ff5e0', 2.5); }
    line(c, ex - 3, -8, ex + 3, -8, INK, 3); line(c, ex - 23, -8, -28, -4, INK, 3);
  } else if (L.hat === 'crown') {
    c.save(); c.translate(2, -10); c.rotate(0.08);
    poly(c, [-20, -40, -24, -66, -10, -54, 2, -72, 14, -54, 28, -66, 24, -40]); fs(c, '#ffd23f', 3.4);
    circ(c, 2, -48, 4); fs(c, '#ff4d6d', 2); c.restore();
  }
}

// ---------------------------------------------------------------- Dario head
// Tousled curls: [x, y, r].
const BACK = [[-29, -8, 9], [-33, -20, 10], [-31, -32, 11], [-22, -42, 11], [-9, -47, 12], [5, -48, 12], [18, -44, 11], [28, -36, 11], [34, -25, 9], [34, -15, 7]];
const FRONT = [[-27, -14, 7.5], [-25, -25, 9.5], [-16, -32, 9.5], [-5, -34, 9], [6, -35, 9], [16, -33, 9], [25, -29, 8.5], [31, -21, 7],
  [-24, -37, 9], [-12, -43, 10], [2, -44, 10], [15, -41, 9.5]];
function cloud(c, pts, grow, wob, dx = 0) {
  c.beginPath();
  for (const [x, y, r] of pts) { const yy = y + wob * (y / -50); c.moveTo(x + dx + r + grow, yy); c.arc(x + dx, yy, r + grow, 0, TAU); }
}
export function darioHead(c, o = {}) {
  const mood = o.mood ?? 'calm', t = o.turn ?? 0.5, wob = o.wob ?? 0;
  const fx = 6 * t;
  const hair = '#4b3429', hairL = '#7a5843', hairD = '#35241c';
  cloud(c, BACK, 3.4, wob); c.fillStyle = INK; c.fill();
  cloud(c, BACK, 0, wob); c.fillStyle = hairD; c.fill();

  const skull = () => {
    c.beginPath();
    c.moveTo(-28, -10);
    c.bezierCurveTo(-29, -44, 31, -44, 31, -10);
    c.bezierCurveTo(32, 10, 29, 24, 20, 31);
    c.bezierCurveTo(12, 37, 0, 37, -9, 32);
    c.bezierCurveTo(-21, 26, -28, 14, -28, -10);
    c.closePath();
  };
  skull(); fs(c, SKIN_D, 0);
  c.save(); skull(); c.clip();
  c.beginPath(); c.moveTo(-40, -50); c.lineTo(-17, -50); c.bezierCurveTo(-25, -6, -21, 22, 8, 42); c.lineTo(-40, 44); c.fillStyle = SKIN_DD; c.fill();
  ell(c, 6, 33, 27, 13); c.fillStyle = 'rgba(100,75,70,.17)'; c.fill();
  c.restore();
  skull(); fs(c, null, 3.4);
  ell(c, -28, 6, 6, 8.5); fs(c, SKIN_D, 3);
  c.beginPath(); c.arc(-28, 6, 3.2, -1.2, 1.4); fs(c, null, 2, '#c98466');

  cloud(c, FRONT, 3.2, wob); c.fillStyle = INK; c.fill();
  cloud(c, BACK, 0.5, wob); c.fillStyle = hair; c.fill();
  cloud(c, FRONT, 0, wob); c.fill();
  c.lineCap = 'round';
  c.beginPath();
  for (const [x, y, r] of FRONT) { const yy = y + wob * (y / -50); c.moveTo(x + Math.cos(0.2) * r * 0.8, yy + Math.sin(0.2) * r * 0.8); c.arc(x, yy, r * 0.8, 0.2, 1.9); }
  fs(c, null, 2.4, hairD);
  c.beginPath();
  for (const [x, y, r] of FRONT) { const yy = y + wob * (y / -50); c.moveTo(x + Math.cos(3.5) * r * 0.5, yy + Math.sin(3.5) * r * 0.5); c.arc(x, yy, r * 0.5, 3.5, 5.2); }
  fs(c, null, 2.6, hairL);

  c.lid = SKIN_D; c.eyeH = 7.2;
  const ex = 6 + fx;
  brows(c, ex, -17, 12.5, mood, hairD, 4.4);
  eyes(c, ex, -2, 12.5, mood, o.gaze ?? 0.3, o.blink, 0.92);
  const gy = -2 + (mood === 'shock' ? -3 : 0), fr = '#2b2233';
  line(c, ex - 22, gy - 3, -25, 0, fr, 3);
  for (const s of [-1, 1]) {
    const w = s < 0 ? 19 : 21;
    rr(c, ex + s * 12.5 - w / 2, gy - 9, w, 18, 7.5);
    c.fillStyle = 'rgba(190,230,255,.16)'; c.fill(); fs(c, null, 3.3, fr);
    line(c, ex + s * 12.5 - w / 2 + 4, gy - 2, ex + s * 12.5 - w / 2 + 7, gy - 5.5, 'rgba(255,255,255,.9)', 2);
  }
  line(c, ex - 3, gy - 2, ex + 2, gy - 2, fr, 3);
  c.beginPath(); c.moveTo(ex + 3, 3); c.quadraticCurveTo(ex + 10, 12, ex + 4, 13); c.quadraticCurveTo(ex + 1, 13.5, ex - 1, 12);
  c.fillStyle = 'rgba(200,120,90,.3)'; c.fill(); fs(c, null, 2.7, '#9c5a44');
  ell(c, ex - 17, 14, 5.5, 3.2); c.fillStyle = 'rgba(255,110,110,.25)'; c.fill();
  if (mood === 'calm' && !o.talk) { c.beginPath(); c.arc(ex + 3, 15, 8.5, 0.4, Math.PI - 0.4); fs(c, null, 3); }
  else mouth(c, ex + 3, 21, mood, o.talk, 0.92);
}

// ---------------------------------------------------------------- bodies
function legs(c, o, pants, shoe) {
  const ph = o.phase ?? 0, run = o.run ?? 0, air = o.air ?? 0;
  for (const s of [-1, 1]) {
    const a = ph + (s > 0 ? Math.PI : 0);
    let fx = s * 8 + Math.cos(a) * 13 * run, fy = -Math.max(0, Math.sin(a)) * 10 * run - 4;
    if (air) { fx = s * 12 + (s > 0 ? 6 : -4); fy = -10 - (s > 0 ? 6 : 0); }
    const hx = s * 7, hy = -26;
    limb(c, [hx, hy, (hx + fx) / 2 + 3 * run, (hy + fy) / 2, fx, fy], 10, pants);
    ell(c, fx + 4, fy + 1, 9.5, 5.5); fs(c, shoe, 3);
  }
}

function arm(c, sx, sy, hx, hy, col, skin, bend = 6) {
  const mx = (sx + hx) / 2 + bend * 0.3, my = (sy + hy) / 2 + bend;
  limb(c, [sx, sy, mx, my, hx, hy], 9, col);
  circ(c, hx, hy, 6); fs(c, skin, 2.8);
}

// Hand targets for each pose: [backX, backY, frontX, frontY]
function hands(o) {
  const ph = o.phase ?? 0, run = o.run ?? 0, t = o.t ?? 0, sw = Math.cos(ph) * 14 * run;
  switch (o.pose) {
    case 'lift': return [-42, -84 + Math.sin(t * 10) * 5, 46, -90];
    case 'cheer': { const w = Math.sin(t * 14) * 5; return [-30, -92 + w, 32, -92 - w]; }
    case 'dash': return [-36, -50, 34, -56];
    case 'cast': return [-22, -40, 40, -66];
    case 'post': return [-18, -30, 30, -62];
    case 'phone': return [22, -44, 30, -46];
    case 'think': return [4, -38, 14, -54];
    case 'shrug': return [-36, -58, 38, -58];
    case 'clap': { const w = Math.abs(Math.sin(t * 12)) * 8; return [14 - w, -46, 18 + w, -46]; }
    case 'hips': return [-26, -30, 46, -58 + Math.sin(t * 6) * 2];
    case 'wave': return [-20, -28, 36 + Math.sin(t * 10) * 6, -84];
    default: return [-20 - sw, -28 - Math.abs(sw) * 0.4, 21 + sw, -28 - Math.abs(sw) * 0.4];
  }
}

function torsoE(c, L) {
  c.beginPath();
  c.moveTo(-19, -58); c.quadraticCurveTo(0, -64, 19, -58);
  c.quadraticCurveTo(24, -40, 18, -22); c.quadraticCurveTo(0, -18, -18, -22);
  c.quadraticCurveTo(-24, -40, -19, -58); c.closePath();
  fs(c, L.coat, 0);
  c.save(); c.clip();
  c.fillStyle = L.coatD; c.fillRect(-30, -70, 20, 60);
  poly(c, [-3, -64, 13, -64, 10, -18, 0, -18]); c.fillStyle = L.shirt; c.fill();
  c.restore();
  c.beginPath();
  c.moveTo(-19, -58); c.quadraticCurveTo(0, -64, 19, -58);
  c.quadraticCurveTo(24, -40, 18, -22); c.quadraticCurveTo(0, -18, -18, -22);
  c.quadraticCurveTo(-24, -40, -19, -58); c.closePath();
  fs(c, null, 3.2);
  line(c, -3, -58, 0, -22, INK, 2.2); line(c, 13, -58, 10, -21, INK, 2.2);
  // little rocket on the tee
  emblem(c, 0, 5, -40, 5.5, L.trim);
}
function torsoD(c) {
  const body = () => {
    c.beginPath();
    c.moveTo(-17, -58); c.quadraticCurveTo(0, -63, 17, -58);
    c.quadraticCurveTo(22, -40, 18, -22); c.quadraticCurveTo(0, -18, -18, -22);
    c.quadraticCurveTo(-22, -40, -17, -58); c.closePath();
  };
  body(); fs(c, '#3f5f8f', 0);
  c.save(); body(); c.clip();
  c.fillStyle = '#2f4a75'; c.fillRect(-30, -70, 20, 60);
  c.fillStyle = '#34507c'; c.fillRect(-30, -28, 60, 10);
  c.restore();
  body(); fs(c, null, 3.2);
  // collar
  poly(c, [-6, -60, 5, -52, 0, -49, -9, -56]); fs(c, '#fdf3e1', 2.2);
  poly(c, [15, -60, 5, -52, 10, -49, 17, -56]); fs(c, '#fdf3e1', 2.2);
  emblem(c, 1, 5, -38, 6.5, '#ff9a5c');
}

// Team marks: a rocket chevron for Elon, a many-rayed spark for Dario.
export function emblem(c, team, x, y, r, col) {
  if (team === 0) {
    poly(c, [x, y - r * 1.2, x + r, y + r, x, y + r * 0.45, x - r, y + r]);
    c.fillStyle = col; c.fill();
  } else {
    c.strokeStyle = col; c.lineWidth = Math.max(1.5, r * 0.36); c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2, k = i % 2 ? 0.75 : 1.05; c.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2); c.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k); }
    c.stroke();
  }
}

function phone(c, x, y, t) {
  rr(c, x - 7, y - 12, 14, 22, 3); fs(c, '#2a2a3a', 2.6);
  rr(c, x - 4.5, y - 9, 9, 15, 1.5); fs(c, '#9be8ff', 0);
  c.fillStyle = '#3a7bd5';
  for (let i = 0; i < 3; i++) c.fillRect(x - 3, y - 7 + ((i * 5 + t * 12) % 12), 6, 2);
}

// o: { who, x, y, s, dir, t, phase, run, pose, mood, talk, sq, lean, look, air, blink, gaze }
export function drawChar(c, o) {
  const s = o.s ?? 1, t = o.t ?? 0, run = o.run ?? 0, ph = o.phase ?? 0;
  const isE = o.who !== 'dario';
  const L = LOOKS[o.look ?? 0] ?? LOOKS[0];
  const bob = run ? -Math.abs(Math.sin(ph)) * 5 * run : Math.sin(t * 3) * 1.2;
  const sq = o.sq ?? 0;
  c.save();
  c.translate(o.x ?? 0, o.y ?? 0);
  c.scale(s * (1 + sq), s * (1 - sq));
  if (o.lean) c.rotate(o.lean);
  c.scale(o.dir ?? 1, 1);
  const coat = isE ? L.coat : '#3f5f8f', skin = isE ? SKIN_E : SKIN_D;
  const [bx, by, hx, hy] = hands(o);
  const up = o.pose === 'lift' || o.pose === 'cheer';

  if (isE && (o.pack ?? true)) {
    // pocket jetpack
    if (o.flame) {
      const f = 18 + Math.sin(t * 60) * 6 + o.flame * 16;
      c.beginPath(); c.moveTo(-30, -26); c.quadraticCurveTo(-24, -26 + f * 1.4, -23, -26 + f); c.quadraticCurveTo(-22, -26 + f, -16, -26); fs(c, '#ffb02e', 2.5);
      c.beginPath(); c.moveTo(-27, -26); c.lineTo(-23, -26 + f * 0.6); c.lineTo(-19, -26); fs(c, '#fff6c2', 0);
    }
    rr(c, -32, -58 + bob, 16, 32, 7); fs(c, '#d9deea', 3);
    rr(c, -32, -58 + bob, 16, 10, 5); fs(c, o.crew ?? L.trim, 3);
  }
  legs(c, o, isE ? L.pants : '#6b5a4a', isE ? L.shoe : '#4a3020');
  c.translate(0, bob);
  if (!up && o.pose !== 'phone' && o.pose !== 'clap' && o.pose !== 'think') arm(c, -14, -52, bx, by, isE ? L.coatD : '#2f4a75', skin);
  if (isE) torsoE(c, L); else torsoD(c);
  if (o.pose === 'lift') { limb(c, [-15, -52, -42, -60, bx - 14, by], 9, L.coatD); circ(c, bx - 14, by, 6); fs(c, skin, 2.8); }
  else if (up) { arm(c, -15, -52, bx - 14, by, isE ? L.coatD : '#2f4a75', skin, 2); }

  c.save();
  c.translate(2, -88 + (run ? Math.sin(ph * 2) * 1.2 : 0));
  c.rotate((o.tilt ?? 0) + (o.pose === 'phone' ? 0.12 : 0));
  c.scale(0.92, 0.92);
  const ho = { mood: o.mood, talk: o.talk, look: o.look, blink: o.blink ?? ((t + (o.seed ?? 0)) % 3.7 < 0.12), gaze: o.gaze, turn: o.turn ?? 0.6, wob: Math.sin(ph * 2) * 1.5 * run };
  if (isE) elonHead(c, ho); else darioHead(c, ho);
  c.restore();

  if (o.hold) o.hold(c, hx + 14, hy);
  if (o.pose === 'lift') { limb(c, [15, -52, 46, -60, hx + 14, hy], 9, coat); circ(c, hx + 14, hy, 6); fs(c, skin, 2.8); }
  else if (up) arm(c, 15, -52, hx + 14, hy, coat, skin, 2);
  else if (o.pose === 'phone') {
    arm(c, -12, -50, bx + 10, by, isE ? L.coatD : '#2f4a75', skin);
    c.save(); c.translate(40, -56); c.rotate(0.3); c.scale(1.25, 1.25); phone(c, 0, 0, t); c.restore();
    arm(c, 14, -50, hx + 8, hy + (Math.sin(t * 30) * 1.5), coat, skin);
  } else if (o.pose === 'clap' || o.pose === 'think') {
    arm(c, -12, -50, bx + 6, by, isE ? L.coatD : '#2f4a75', skin);
    arm(c, 14, -52, hx + 4, hy, coat, skin);
  } else {
    if (o.pose === 'post') phone(c, hx + 6, hy - 10, t);
    if (!isE && o.pose === 'cast') {
      // brandishes a very thick notebook
      c.save(); c.translate(hx + 8, hy - 10); c.rotate(0.25);
      rr(c, -11, -14, 22, 28, 3); fs(c, '#e8743b', 3); c.fillStyle = '#fdf3e1'; c.fillRect(6, -11, 4, 22);
      emblem(c, 1, -2, 0, 5, '#fdf3e1'); c.restore();
    }
    arm(c, 15, -52, hx, hy, coat, skin);
  }
  c.restore();
}

// Dario's eager little subagents.
export function drawHelper(c, o) {
  const s = o.s ?? 1, t = o.t ?? 0, run = o.run ?? 0, ph = o.phase ?? 0;
  const hop = Math.abs(Math.sin(run ? ph : t * 4)) * (run ? 7 : 2);
  const sq = o.sq ?? 0;
  c.save(); c.translate(o.x, o.y); c.scale(s * (o.dir ?? 1) * (1 + sq), s * (1 - sq));
  for (const k of [-1, 1]) { ell(c, k * 9 + Math.cos(ph + k) * 5 * run, -4, 7, 5); fs(c, '#6b4a3a', 2.8); }
  c.translate(0, -hop);
  line(c, 0, -52, 0, -64, INK, 3);
  c.save(); c.translate(0, -68); c.rotate(t * 3); emblem(c, 1, 0, 0, 8, INK); emblem(c, 1, 0, 0, 6, '#ffb36b'); c.restore();
  rr(c, -22, -54, 44, 46, 16); fs(c, '#f0e2c8', 3.2);
  c.save(); rr(c, -22, -54, 44, 46, 16); c.clip(); c.fillStyle = '#d9c3a0'; c.fillRect(-24, -20, 48, 14); c.fillRect(-24, -56, 10, 50); c.restore();
  rr(c, -22, -54, 44, 46, 16); fs(c, null, 3.2);
  rr(c, -13, -46, 32, 22, 9); fs(c, '#3a2a2a', 0);
  const col = '#ffb36b';
  if (o.mood === 'read') { line(c, -6, -35, 0, -35, col, 3); line(c, 7, -35, 13, -35, col, 3); }
  else if (o.mood === 'cheer') { for (const x of [-3, 10]) { c.beginPath(); c.arc(x, -33, 4, Math.PI, 0); fs(c, null, 3, col); } }
  else if (o.mood === 'sad') { line(c, -6, -36, 0, -33, col, 3); line(c, 13, -36, 7, -33, col, 3); }
  else { rr(c, -6, -40, 6, 10, 3); fs(c, col, 0); rr(c, 7, -40, 6, 10, 3); fs(c, col, 0); }
  circ(c, 25, -26 + Math.sin(ph) * 4 * run, 5.5); fs(c, '#e8743b', 2.6);
  c.restore();
}

export function crewMark(c, i, x, y, r) {
  const col = CREW[i % 4];
  if (i % 4 === 0) circ(c, x, y, r);
  else if (i % 4 === 1) poly(c, [x, y - r * 1.2, x + r * 1.1, y + r * 0.8, x - r * 1.1, y + r * 0.8]);
  else if (i % 4 === 2) poly(c, [x, y - r * 1.25, x + r * 1.1, y, x, y + r * 1.25, x - r * 1.1, y]);
  else star(c, x, y, r * 1.35, r * 0.65);
  fs(c, col, 2.5);
}
