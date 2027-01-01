// Obstacles, barricades, snacks, hecklers and hazards.
import { INK, TAU, canvas, circle, ellipse, rrect, fillStroke, poly, line, star, text } from './paint.js';
import { rng } from './course.js';

const PAD = 24, LEN = 760;

// ---------- pillars (cached) ----------
// Each sprite is drawn as a bottom pillar: lip at y=0, extending down LEN.
function pillarBody(c, w, biome, look, r) {
  const x0 = 0;
  if (biome === 0) {
    if (look === 1) { // stacked hay
      for (let y = 0; y < LEN; y += 64) {
        const o = (r() - 0.5) * 6;
        rrect(c, x0 + o, y, w, 66, 12); fillStroke(c, '#f2c14e', 4);
        c.fillStyle = '#d99a2b'; rrect(c, x0 + o + w - 24, y + 4, 20, 58, 8); c.fill();
        c.strokeStyle = '#c98522'; c.lineWidth = 2.5;
        for (let k = 0; k < 9; k++) { const sx = x0 + o + 10 + r() * (w - 24), sy = y + 10 + r() * 44; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 10, sy + (r() - 0.5) * 8); c.stroke(); }
        for (const f of w > 120 ? [0.15, 0.4, 0.6, 0.85] : [0.28, 0.72]) { c.fillStyle = '#c0392b'; c.fillRect(x0 + o + w * f - 3, y + 2, 6, 62); }
      }
      return 'flat';
    }
    // giant bean tins
    const cols = look === 2 ? [['#2a9d8f', '#1f7a70'], ['#f4a261', '#d97f3e']] : [['#e63946', '#b3202f'], ['#3a86ff', '#2563c9']];
    let n = 0;
    for (let y = 0; y < LEN; y += 108, n++) {
      const [a, b] = cols[n % 2];
      rrect(c, x0, y, w, 108, 8); fillStroke(c, '#d5dde6', 4);
      c.fillStyle = a; c.fillRect(x0 + 2, y + 16, w - 4, 76);
      c.fillStyle = b; c.fillRect(x0 + w * 0.72, y + 16, w * 0.28 - 2, 76);
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x0 + 10, y + 16, 9, 76);
      c.fillStyle = '#aab5c2'; c.fillRect(x0 + 2, y + 96, w - 4, 8);
      const reps = Math.max(1, Math.round(w / 100));
      for (let k = 0; k < reps; k++) {
        const cx = x0 + (w / reps) * (k + 0.5);
        ellipse(c, cx, y + 54, 32, 28); c.fillStyle = '#fff4dc'; c.fill();
        for (const [bx, by, an] of [[-10, 4, 0.4], [9, 6, -0.5], [0, -8, 0.1]]) bean(c, cx + bx, y + 56 + by, 0.62, an, false);
      }
    }
    return 'tin';
  }
  if (biome === 1) {
    if (look === 1) { // tiered cake
      let n = 0;
      for (let y = 0; y < LEN; y += 96, n++) {
        const inset = n === 0 ? 8 : 0;
        rrect(c, x0 + inset, y, w - inset * 2, 98, 10); fillStroke(c, n % 2 ? '#ffd1e3' : '#fff3f7', 4);
        c.fillStyle = 'rgba(220,120,160,0.25)'; c.fillRect(x0 + w - inset - 24, y + 6, 20, 88);
        c.fillStyle = n % 2 ? '#c9184a' : '#ff8fab'; c.fillRect(x0 + inset + 2, y + 52, w - inset * 2 - 4, 10);
        // drip icing
        c.beginPath(); c.moveTo(x0 + inset + 2, y + 8); c.lineTo(x0 + w - inset - 2, y + 8); c.lineTo(x0 + w - inset - 2, y + 26);
        for (let x = x0 + w - inset - 2; x > x0 + inset + 4; x -= 22) c.quadraticCurveTo(x - 11, y + 34 + r() * 22, Math.max(x0 + inset + 2, x - 22), y + 26);
        c.closePath(); c.fillStyle = n % 2 ? '#fff' : '#ff9ec4'; c.fill();
        for (let x = x0 + inset + 14; x < x0 + w - inset - 6; x += 18) { circle(c, x, y + 82, 5); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#e58fb0'; c.lineWidth = 1.5; c.stroke(); }
      }
      return 'cake';
    }
    if (look === 2) { // hedge pillar
      rrect(c, x0, 0, w, LEN + 20, 18); fillStroke(c, '#2f9e5b', 4);
      c.save(); rrect(c, x0, 0, w, LEN + 20, 18); c.clip();
      c.fillStyle = '#237a49'; c.fillRect(x0 + w * 0.7, 0, w, LEN);
      for (let k = 0; k < (LEN * w) / 500; k++) { circle(c, r() * w, r() * LEN, 8 + r() * 8); c.fillStyle = r() < 0.5 ? 'rgba(140,230,140,0.35)' : 'rgba(20,80,50,0.25)'; c.fill(); }
      for (let k = 0; k < (LEN * w) / 1600; k++) { const fx = 10 + r() * (w - 20), fy = 10 + r() * LEN; for (let p = 0; p < 5; p++) { circle(c, fx + Math.cos(p * 1.26) * 5, fy + Math.sin(p * 1.26) * 5, 4.5); c.fillStyle = '#ff7aa8'; c.fill(); } circle(c, fx, fy, 3); c.fillStyle = '#ffe066'; c.fill(); }
      c.restore();
      return 'flat';
    }
    // marble column
    c.fillStyle = '#f6efe6'; c.fillRect(x0 + 8, 0, w - 16, LEN);
    c.fillStyle = '#dccfd0'; c.fillRect(x0 + w * 0.68, 0, w * 0.32 - 8, LEN);
    const fl = Math.round((w - 16) / 19);
    for (let k = 1; k < fl; k++) { const fx = x0 + 8 + (k * (w - 16)) / fl; line(c, fx, 50, fx, LEN, 4, 'rgba(160,130,150,0.45)'); }
    c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(x0 + 8, 10, w - 16, LEN);
    // ivy
    c.strokeStyle = '#3f9a5a'; c.lineWidth = 5; c.beginPath();
    for (let y = 40; y < 400; y += 10) c.lineTo(x0 + w / 2 + Math.sin(y / 40) * (w / 2 - 14), y); c.stroke();
    for (let y = 60; y < 400; y += 34) { ellipse(c, x0 + w / 2 + Math.sin(y / 40) * (w / 2 - 14), y, 9, 5, y); fillStroke(c, '#58c070', 2); }
    return 'marble';
  }
  if (biome === 2) {
    if (look === 1) { // gilded theatre column with velvet
      c.fillStyle = '#a4161a'; c.fillRect(x0 + 4, 0, w - 8, LEN);
      for (let x = x0 + 4; x < x0 + w - 8; x += 21) { c.fillStyle = '#d62839'; c.fillRect(x, 0, 11, LEN); c.fillStyle = '#7a0f1c'; c.fillRect(x + 14, 0, 6, LEN); }
      c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(x0 + 4, 0, w - 8, LEN + 10);
      for (let y = 150; y < LEN; y += 220) { rrect(c, x0, y, w, 18, 6); fillStroke(c, '#f2b632', 3.5); }
      return 'gold';
    }
    // organ pipes
    const n = Math.max(3, Math.round(w / 30)), pw = w / n;
    const brass = look === 2;
    for (let k = 0; k < n; k++) {
      const px = x0 + k * pw, oy = k % 2 ? 14 : 0;
      const g = c.createLinearGradient(px, 0, px + pw, 0);
      if (brass) { g.addColorStop(0, '#c98a1b'); g.addColorStop(0.3, '#fff0a8'); g.addColorStop(0.6, '#f0b43a'); g.addColorStop(1, '#9a5f12'); }
      else { g.addColorStop(0, '#8d99ae'); g.addColorStop(0.3, '#ffffff'); g.addColorStop(0.6, '#c3ccda'); g.addColorStop(1, '#5f6b82'); }
      rrect(c, px, oy, pw, LEN, 5); fillStroke(c, g, 3.5);
      const my = 90 + Math.abs(k - (n - 1) / 2) * 26;
      poly(c, [px + 6, my, px + pw / 2, my - 22, px + pw - 6, my]); c.fillStyle = 'rgba(60,40,60,0.35)'; c.fill();
      rrect(c, px + 6, my, pw - 12, 11, 3); c.fillStyle = INK; c.fill();
    }
    for (let y = 300; y < LEN; y += 260) { rrect(c, x0 - 4, y, w + 8, 22, 5); fillStroke(c, '#7b3f2a', 3.5); }
    return 'pipes';
  }
  // space
  if (look === 1) { // rocket hull
    rrect(c, x0 + 4, 0, w - 8, LEN + 20, 20); fillStroke(c, '#eef1fa', 4);
    c.fillStyle = '#c5cbe0'; c.fillRect(x0 + w * 0.7, 10, w * 0.3 - 6, LEN);
    for (let y = 40; y < LEN; y += 200) {
      c.fillStyle = '#ef476f'; c.fillRect(x0 + 6, y + 110, w - 12, 26);
      const reps = Math.max(1, Math.round(w / 100));
      for (let k = 0; k < reps; k++) {
        const cx = (w / reps) * (k + 0.5);
        circle(c, cx, y + 50, 24); fillStroke(c, '#9aa3c0', 3.5);
        circle(c, cx, y + 50, 16); fillStroke(c, '#3ec5ff', 3);
        ellipse(c, cx - 5, y + 44, 6, 4, -0.6); c.fillStyle = '#e0f8ff'; c.fill();
      }
    }
    return 'hull';
  }
  // cheese monolith or moon rock
  const rock = look === 2;
  rrect(c, x0, 0, w, LEN + 30, 14); fillStroke(c, rock ? '#8e86c9' : '#ffc93c', 4);
  c.save(); rrect(c, x0, 0, w, LEN + 30, 14); c.clip();
  c.fillStyle = rock ? '#6c64a8' : '#f0a020'; c.fillRect(x0 + w * 0.72, 0, w, LEN);
  c.fillStyle = rock ? '#aaa3e0' : '#ffe27a'; c.fillRect(x0 + 8, 0, 10, LEN);
  for (let k = 0; k < (LEN * w) / 1500; k++) {
    const hx = 14 + r() * (w - 28), hy = 20 + r() * LEN, hr = 6 + r() * 13;
    circle(c, hx, hy, hr); c.fillStyle = rock ? '#57508f' : '#d9861a'; c.fill();
    circle(c, hx + hr * 0.2, hy + hr * 0.25, hr * 0.72); c.fillStyle = rock ? '#6c64a8' : '#f2a52a'; c.fill();
  }
  c.restore();
  return 'flat';
}

function pillarCap(c, w, kind, biome) {
  const o = 9;
  switch (kind) {
    case 'tin':
      rrect(c, -5, -2, w + 10, 20, 8); fillStroke(c, '#e8eef4', 4);
      c.fillStyle = '#b4bfcc'; c.fillRect(0, 10, w, 5);
      break;
    case 'cake':
      rrect(c, 2, -2, w - 4, 18, 9); fillStroke(c, '#ff9ec4', 4);
      for (let x = 22; x < w - 10; x += Math.max(46, (w - 44) / Math.max(1, Math.round(w / 90)))) { circle(c, x, 2, 8); fillStroke(c, '#e5173f', 3); circle(c, x - 3, -1, 2.5); c.fillStyle = '#fff'; c.fill(); }
      break;
    case 'marble':
      rrect(c, -o, -2, w + o * 2, 22, 5); fillStroke(c, '#fffaf2', 4);
      rrect(c, -2, 20, w + 4, 16, 6); fillStroke(c, '#eadfe0', 4);
      for (const sx of [0, w]) { circle(c, sx, 26, 11); fillStroke(c, '#fffaf2', 3.5); circle(c, sx, 26, 4); c.fillStyle = '#c9b8c0'; c.fill(); }
      c.fillStyle = '#f2b632'; c.fillRect(-o + 4, 6, w + o * 2 - 8, 5);
      break;
    case 'gold':
      rrect(c, -o, -2, w + o * 2, 26, 6); fillStroke(c, '#f2b632', 4);
      c.fillStyle = '#ffe08a'; c.fillRect(-o + 5, 3, w + o * 2 - 10, 5);
      for (let x = 4; x < w; x += 14) { poly(c, [x - 6, 24, x + 6, 24, x, 38]); fillStroke(c, '#f2b632', 2.5); }
      break;
    case 'pipes':
      rrect(c, -7, -2, w + 14, 22, 6); fillStroke(c, '#8a4b32', 4);
      c.fillStyle = '#f2b632'; c.fillRect(-3, 6, w + 6, 5);
      break;
    case 'hull':
      rrect(c, -6, -2, w + 12, 24, 10); fillStroke(c, '#ef476f', 4);
      for (let x = 10; x < w; x += 24) { circle(c, x, 10, 3.5); c.fillStyle = '#fff'; c.fill(); }
      break;
    default:
      if (biome === 0) { // straw fringe
        c.fillStyle = '#ffe08a';
        rrect(c, -6, -2, w + 12, 18, 8); fillStroke(c, '#ffd866', 4);
      }
  }
}

const pillarCache = new Map();
export function pillar(g, q = 1.25) {
  const v = g.seed % 2;
  const key = `${g.biome}:${g.look}:${g.w}:${v}`;
  let s = pillarCache.get(key);
  if (s) return s;
  const cv = canvas((g.w + PAD * 2) * q, (LEN + PAD) * q), c = cv.getContext('2d');
  c.scale(q, q);
  c.translate(PAD, PAD / 2);
  const kind = pillarBody(c, g.w, g.biome, g.look, rng(v + g.look * 10 + 1));
  pillarCap(c, g.w, kind, g.biome);
  s = { cv, w: g.w + PAD * 2, h: LEN + PAD };
  if (pillarCache.size > 16) pillarCache.delete(pillarCache.keys().next().value);
  pillarCache.set(key, s);
  return s;
}

export function drawPillar(c, g, x, y, upper) {
  const s = pillar(g);
  if (upper) {
    c.save(); c.translate(x - PAD, y + PAD / 2); c.scale(1, -1);
    c.drawImage(s.cv, 0, 0, s.w, s.h); c.restore();
  } else c.drawImage(s.cv, x - PAD, y - PAD / 2, s.w, s.h);
}

// ---------- brittle barricades ----------
export const SHARDS = [['#e8b06a', '#c98a45', '#fff0d0'], ['#ff9ec4', '#b8f0d0', '#d7c4ff'], ['#fff4dc', '#e9dcc0', '#7b3f2a'], ['#bff4ff', '#7fd8ff', '#ffffff']];

export function drawPlug(c, g, x, y0, y1, t, hot) {
  const w = g.w - 8, h = y1 - y0, X = x + 4;
  const rows = Math.max(1, Math.round(h / 52)), rh = h / rows;
  const wob = hot ? Math.sin(t * 40) * 1.5 : 0;
  c.save(); c.translate(X + wob, y0);
  // shared "breakable" glow so every venue's barricade reads the same
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  rrect(c, -6, -4, w + 12, h + 8, 14);
  c.fillStyle = `rgba(255,240,150,${0.18 + pulse * 0.2 + (hot ? 0.3 : 0)})`; c.fill();
  for (let i = 0; i < rows; i++) {
    const y = i * rh;
    const cols = 2;
    for (let k = 0; k < cols; k++) {
      const bw = w / cols, bx = k * bw + ((i % 2) ? 2 : -2);
      if (g.biome === 0) { // crackers crate / biscuit
        rrect(c, bx + 1, y + 1, bw - 2, rh - 2, 7); fillStroke(c, '#EDB872', 3);
        c.fillStyle = '#c98a45';
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { circle(c, bx + bw * (0.32 + a * 0.36), y + rh * (0.32 + b * 0.36), 2.6); c.fill(); }
      } else if (g.biome === 1) { // macarons
        const col = SHARDS[1][(i + k) % 3];
        rrect(c, bx + 1, y + 2, bw - 2, rh - 4, rh / 2.4); fillStroke(c, col, 3);
        c.fillStyle = '#fffaf0'; c.fillRect(bx + 4, y + rh / 2 - 4, bw - 8, 8);
        line(c, bx + 5, y + rh / 2 - 4, bx + bw - 5, y + rh / 2 - 4, 1.5, 'rgba(43,26,46,0.4)');
      } else if (g.biome === 2) { // bundles of sheet music
        rrect(c, bx + 1, y + 1, bw - 2, rh - 2, 4); fillStroke(c, '#fff4dc', 3);
        for (let l = 0; l < 4; l++) line(c, bx + 6, y + 12 + l * 6, bx + bw - 6, y + 12 + l * 6, 1.2, '#9a8a80');
        ellipse(c, bx + bw / 2, y + rh - 13, 5, 4); c.fillStyle = INK; c.fill(); line(c, bx + bw / 2 + 4, y + rh - 13, bx + bw / 2 + 4, y + rh - 28, 2, INK);
      } else { // ice / glass cubes
        rrect(c, bx + 1, y + 1, bw - 2, rh - 2, 8); fillStroke(c, 'rgba(170,235,255,0.92)', 3);
        line(c, bx + 9, y + rh - 14, bx + 20, y + 10, 4, 'rgba(255,255,255,0.9)');
      }
    }
  }
  // crack
  c.beginPath(); c.moveTo(w * 0.55, 2); c.lineTo(w * 0.42, h * 0.25); c.lineTo(w * 0.6, h * 0.42); c.lineTo(w * 0.4, h * 0.65); c.lineTo(w * 0.52, h - 2);
  c.moveTo(w * 0.6, h * 0.42); c.lineTo(w * 0.85, h * 0.5);
  c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
  // dashed rim
  c.setLineDash([10, 8]); c.lineDashOffset = -t * 30;
  rrect(c, -6, -4, w + 12, h + 8, 14); c.strokeStyle = hot ? '#d4ff5a' : '#fff3a0'; c.lineWidth = 3.5; c.stroke();
  c.setLineDash([]);
  c.restore();
}

export function drawCandle(c, x, y, t) {
  const glow = c.createRadialGradient(x, y - 26, 2, x, y - 26, 54);
  glow.addColorStop(0, 'rgba(255,190,80,0.75)'); glow.addColorStop(1, 'rgba(255,120,40,0)');
  c.fillStyle = glow; c.fillRect(x - 54, y - 80, 108, 108);
  rrect(c, x - 8, y - 16, 16, 30, 4); fillStroke(c, '#fff6e8', 3);
  c.fillStyle = '#ff5d73'; c.fillRect(x - 6.5, y - 6, 13, 5); c.fillRect(x - 6.5, y + 5, 13, 5);
  const f = Math.sin(t * 18) * 2;
  c.beginPath(); c.moveTo(x + f, y - 44); c.quadraticCurveTo(x + 14, y - 24, x, y - 18); c.quadraticCurveTo(x - 14, y - 24, x + f, y - 44);
  fillStroke(c, '#ff9f1c', 2.5);
  ellipse(c, x, y - 26, 4, 6); c.fillStyle = '#fff3a0'; c.fill();
}

// ---------- snacks ----------
export function bean(c, x, y, s = 1, rot = 0, outline = true, col = '#f08a3c') {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  c.beginPath();
  c.moveTo(-13, -2);
  c.bezierCurveTo(-14, -14, 12, -15, 14, -3);
  c.bezierCurveTo(16, 10, 4, 12, 0, 6);
  c.bezierCurveTo(-4, 12, -13, 10, -13, -2);
  fillStroke(c, col, outline ? 3 : 0);
  ellipse(c, -4, -6, 5, 2.4, -0.2); c.fillStyle = 'rgba(255,255,255,0.65)'; c.fill();
  c.restore();
}

function halo(c, x, y, r, col, t) {
  const g = c.createRadialGradient(x, y, 4, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  c.save(); c.translate(x, y); c.rotate(t * 1.5);
  star(c, 0, 0, r * 0.45, r * 0.8, 8); c.fillStyle = 'rgba(255,255,255,0.22)'; c.fill(); c.restore();
}

export function drawItem(c, kind, x, y, t, id = 0) {
  const bob = Math.sin(t * 4 + id) * 4;
  y += bob;
  switch (kind) {
    case 'bean': {
      const sq = 0.75 + 0.25 * Math.cos(t * 5 + id * 0.7);
      c.save(); c.translate(x, y); c.scale(sq, 1); bean(c, 0, 0, 1.15, -0.3); c.restore();
      break;
    }
    case 'feast': // cabbage
      halo(c, x, y, 46, 'rgba(200,255,120,0.7)', t);
      circle(c, x, y, 21); fillStroke(c, '#7ccf5a', 3.5);
      circle(c, x + 2, y - 2, 14); fillStroke(c, '#b5ec8a', 2.5);
      c.beginPath(); c.moveTo(x - 18, y + 8); c.quadraticCurveTo(x - 4, y + 4, x, y + 20); c.quadraticCurveTo(x + 6, y + 2, x + 19, y + 6);
      c.moveTo(x + 2, y + 10); c.lineTo(x + 2, y - 12); c.moveTo(x + 2, y - 2); c.lineTo(x + 9, y - 8); c.moveTo(x + 2, y + 3); c.lineTo(x - 6, y - 4);
      c.strokeStyle = '#3f8f3a'; c.lineWidth = 2.5; c.stroke();
      break;
    case 'chili':
      halo(c, x, y, 60, 'rgba(255,120,40,0.85)', t);
      c.save(); c.translate(x, y); c.rotate(-0.5 + Math.sin(t * 8) * 0.12);
      c.beginPath(); c.moveTo(-8, -18); c.bezierCurveTo(14, -22, 16, 6, -14, 26); c.bezierCurveTo(-2, 10, -16, -6, -8, -18);
      fillStroke(c, '#ff2e2e', 3.5);
      ellipse(c, 3, -6, 3, 8, 0.1); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fill();
      ellipse(c, 0, -18, 10, 5); fillStroke(c, '#4cb860', 3);
      line(c, 0, -20, 5, -30, 5, '#3f8f3a');
      c.restore();
      break;
    case 'fizz':
      halo(c, x, y, 52, 'rgba(120,220,255,0.8)', t);
      c.save(); c.translate(x, y); c.rotate(Math.sin(t * 3) * 0.15);
      rrect(c, -14, -20, 28, 40, 7); fillStroke(c, '#36b5ff', 3.5);
      c.fillStyle = '#e8f7ff'; c.fillRect(-12, -18, 24, 5); c.fillRect(-12, 13, 24, 5);
      c.beginPath(); c.moveTo(-12, 4); c.quadraticCurveTo(-4, -8, 2, 0); c.quadraticCurveTo(8, 8, 12, -4); c.strokeStyle = '#fff'; c.lineWidth = 4; c.stroke();
      c.restore();
      for (let k = 0; k < 3; k++) { const u = (t * 0.8 + k / 3) % 1; circle(c, x + 14 + Math.sin(u * 9 + k) * 5, y - 16 - u * 30, 3 + k); fillStroke(c, 'rgba(255,255,255,0.5)', 1.5, '#e0f6ff'); }
      break;
    case 'cake':
      halo(c, x, y, 50, 'rgba(255,150,220,0.8)', t);
      poly(c, [x - 16, y, x + 16, y, x + 11, y + 20, x - 11, y + 20]); fillStroke(c, '#c98a45', 3);
      for (const [a, b, r] of [[-9, -3, 10], [9, -3, 10], [0, -11, 12]]) { circle(c, x + a, y + b, r); fillStroke(c, '#ff9ecf', 3); }
      circle(c, x, y - 24, 6); fillStroke(c, '#e5173f', 2.5);
      break;
    case 'gold':
      halo(c, x, y, 70, 'rgba(255,220,60,0.95)', t);
      c.save(); c.translate(x, y); c.scale(0.8 + 0.2 * Math.cos(t * 4), 1); bean(c, 0, 0, 2, -0.3, true, '#ffd21f'); c.restore();
      star(c, x + 20, y - 20, 3, 10 + Math.sin(t * 8) * 3, 4); c.fillStyle = '#fff'; c.fill();
      break;
  }
}

// ---------- hazard: the FreshCo Spritzer ----------
export function drawPest(c, x, y, t) {
  c.save(); c.translate(x, y); c.rotate(Math.sin(t * 5) * 0.12 - 0.1);
  const fl = Math.sin(t * 40) * 0.6;
  for (const d of [1, -1]) {
    c.save(); c.translate(8, -6); c.rotate(-0.6 + fl * d - (d < 0 ? 0.6 : 0));
    ellipse(c, 14, 0, 15, 8); fillStroke(c, 'rgba(255,255,255,0.85)', 2.5); c.restore();
  }
  rrect(c, -14, -16, 28, 40, 8); fillStroke(c, '#b14dff', 3.5);
  c.fillStyle = '#8a2be2'; c.fillRect(5, -13, 7, 34);
  c.fillStyle = '#ff7ad9'; c.fillRect(-12, 6, 24, 9);
  c.beginPath(); c.moveTo(-12, -15); c.quadraticCurveTo(0, -30, 12, -15); c.closePath(); fillStroke(c, '#e6e9f2', 3);
  rrect(c, -6, -32, 12, 10, 3); fillStroke(c, '#ff4d6d', 3);
  // face
  for (const ex of [-6, 5]) { circle(c, ex, -4, 5); fillStroke(c, '#fff', 2); circle(c, ex - 1.5, -3.5, 2.4); c.fillStyle = INK; c.fill(); }
  line(c, -12, -12, -2, -8, 3, INK); line(c, 11, -12, 2, -8, 3, INK);
  // mist
  const u = (t * 1.6) % 1;
  c.fillStyle = `rgba(255,150,240,${0.7 * (1 - u)})`;
  for (let k = 0; k < 3; k++) { circle(c, -14 - u * 22 - k * 5, -28 + (k - 1) * 7 * (0.5 + u), 4 + u * 5); c.fill(); }
  c.restore();
}

// ---------- hecklers ----------
// (x, y) is the centre of the balcony window.
const SKIN = ['#ffd9b8', '#f1b98f', '#c68a62', '#ffe0c7'];
export function drawSnob(c, biome, look, x, y, t, hit, seed = 0) {
  // hit: seconds since gassed, or <0
  const gassed = hit >= 0;
  c.save(); c.translate(x, y);
  // balcony back
  const frame = ['#8a4b2a', '#f2b632', '#f2b632', '#9aa3c0'][biome];
  c.beginPath(); c.moveTo(-30, 30); c.lineTo(-30, -8); c.arc(0, -8, 30, Math.PI, 0); c.lineTo(30, 30); c.closePath();
  fillStroke(c, gassed ? '#5d6b2a' : '#3a2440', 4);

  c.save();
  let rot = 0, dy = Math.sin(t * 3 + seed) * 1.5, dx = 0;
  if (gassed) {
    const k = Math.min(1, hit / 0.5);
    dx = hit < 0.5 ? Math.sin(hit * 60) * 3 : 0;
    rot = hit < 0.45 ? Math.sin(hit * 30) * 0.15 : -Math.min(1.25, (hit - 0.45) * 5) ;
    dy = hit < 0.45 ? -Math.sin(k * Math.PI) * 10 : Math.min(16, (hit - 0.45) * 50);
  }
  c.beginPath(); c.rect(-60, -80, 120, 112); c.clip();
  c.translate(dx, 22 + dy); c.rotate(rot); c.translate(0, -22);

  const skin = biome === 3 && look === 1 ? '#8ee88a' : SKIN[(seed + look) % 4];
  const face = gassed ? '#b6d96a' : skin;
  const coat = [['#3f6fc0', '#6b4fa0', '#4a4a5a'], ['#c77dff', '#2b2d42', '#22223b'], ['#22223b', '#d62839', '#386641'], ['#f1f1f1', '#ff9f1c', '#f1f1f1']][biome][look];
  ellipse(c, 0, 26, 22, 18); fillStroke(c, coat, 3);
  if (biome === 0 && look === 0) { c.fillStyle = '#e63946'; c.fillRect(-20, 16, 40, 6); }
  if ((biome === 1 && look > 0) || biome === 2) { poly(c, [-8, 12, 8, 12, 0, 26]); c.fillStyle = '#fff'; c.fill(); poly(c, [-7, 13, 7, 21, 7, 13, -7, 21]); c.fillStyle = biome === 2 ? '#fff' : INK; c.fill(); }

  // head
  if (biome === 3 && look !== 1) { circle(c, 0, -4, 23); fillStroke(c, 'rgba(190,235,255,0.5)', 3); }
  if (biome === 1 && look === 0) { ellipse(c, 0, -24, 20, 22); fillStroke(c, '#f4f0ff', 3); }
  if (biome === 2 && look === 1) { circle(c, -15, -6, 10); fillStroke(c, '#ffd166', 3); circle(c, 15, -6, 10); fillStroke(c, '#ffd166', 3); }
  ellipse(c, 0, -3, 16, 17); fillStroke(c, face, 3);

  // eyes
  if (gassed) {
    if (hit < 0.45) { for (const ex of [-6, 6]) { circle(c, ex, -6, 5.5); fillStroke(c, '#fff', 2); circle(c, ex, -6, 1.8); c.fillStyle = INK; c.fill(); } }
    else for (const ex of [-6, 6]) { line(c, ex - 3, -9, ex + 3, -3, 2.4, INK); line(c, ex + 3, -9, ex - 3, -3, 2.4, INK); }
    ellipse(c, 0, 6, 5, 6); fillStroke(c, '#7a1c2a', 2);
  } else {
    const alien = biome === 3 && look === 1;
    for (const ex of [-6, 6]) {
      if (alien) { ellipse(c, ex * 1.1, -5, 5, 7, ex * 0.06); c.fillStyle = INK; c.fill(); }
      else { circle(c, ex - 1, -5, 2.6); c.fillStyle = INK; c.fill(); line(c, ex - 5, -10 + (ex < 0 ? 0 : 1), ex + 4, -11, 2, INK); }
    }
    c.beginPath(); c.arc(-1, 3, 5, 0.2, Math.PI - 0.2); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke();
    if (!alien) { ellipse(c, -3, 0, 4, 3.4); c.fillStyle = 'rgba(220,90,80,0.55)'; c.fill(); }
  }
  // accessories
  const hatY = -17;
  let pop = 0, spin = 0;
  if (gassed) { pop = -Math.sin(Math.min(1, hit / 0.6) * Math.PI) * 34; spin = Math.min(1, hit / 0.6) * TAU; }
  if ((biome === 1 && look === 1) || (biome === 2 && look === 2) || (biome === 0 && look === 1)) { circle(c, 6, -6, 6); fillStroke(c, 'rgba(200,240,255,0.4)', 2, biome === 1 ? '#c98a1b' : INK); }
  if ((biome === 1 && look === 1) || (biome === 0 && look === 2) || (biome === 2 && look === 0)) {
    c.beginPath(); c.moveTo(-11, 4); c.quadraticCurveTo(-5, -2, 0, 2); c.quadraticCurveTo(5, -2, 11, 4); c.quadraticCurveTo(5, 7, 0, 4); c.quadraticCurveTo(-5, 7, -11, 4);
    c.fillStyle = biome === 0 ? '#eee' : '#5a3a2a'; c.fill();
  }
  c.save(); c.translate(0, hatY + pop); c.rotate(spin);
  const key = biome * 3 + look;
  switch (key) {
    case 0: ellipse(c, 0, 2, 27, 6); fillStroke(c, '#f2c14e', 2.5); rrect(c, -12, -12, 24, 14, 6); fillStroke(c, '#f2c14e', 2.5); c.fillStyle = '#c0392b'; c.fillRect(-11, -3, 22, 4); break;
    case 1: case 5: case 8: ellipse(c, 0, 2, 18, 4); fillStroke(c, '#33303f', 2.5); c.beginPath(); c.arc(0, 1, 13, Math.PI, 0); if (key === 5) { c.beginPath(); c.ellipse(0, -2, 15, 8, 0, Math.PI, 0); } fillStroke(c, key === 5 ? '#cfcfd8' : '#33303f', 2.5); break;
    case 2: case 4: case 6: rrect(c, -11, -20, 22, 22, 2); fillStroke(c, '#33303f', 2.5); c.fillStyle = key === 2 ? '#3a86ff' : '#e63946'; c.fillRect(-10, -5, 20, 4); rrect(c, -18, 0, 36, 5, 2); fillStroke(c, '#33303f', 2.5); break;
    case 3: poly(c, [-9, -14, -10, -26, -4, -20, 0, -29, 4, -20, 10, -26, 9, -14]); fillStroke(c, '#ffd23f', 2.2); break;
    case 7: for (const d of [-1, 1]) { poly(c, [d * 10, -4, d * 24, -20, d * 14, 2]); fillStroke(c, '#fff3d6', 2.2); } c.beginPath(); c.arc(0, 3, 15, Math.PI, 0); c.closePath(); fillStroke(c, '#c0c8d8', 2.5); break;
    case 10: for (const d of [-1, 1]) { line(c, d * 5, 0, d * 11, -14, 2.5, INK); circle(c, d * 11, -15, 4); fillStroke(c, '#ff7ad9', 2); } break;
    default: line(c, 0, -8, 0, -20, 2.5, INK); circle(c, 0, -21, 4); fillStroke(c, '#ff4d6d', 2);
  }
  c.restore();
  c.restore();

  // rail
  rrect(c, -36, 22, 72, 14, 5); fillStroke(c, frame, 3.5);
  for (let k = -2; k <= 2; k++) line(c, k * 13, 36, k * 13, 44, 4, INK);
  rrect(c, -32, 42, 64, 7, 3); fillStroke(c, frame, 3);
  c.restore();
}

export function bubble(c, x, y, s, size = 17, alpha = 1, shout = false) {
  c.save(); c.globalAlpha *= alpha;
  c.font = `${size}px "Lilita One", sans-serif`;
  const w = c.measureText(s).width + 20, h = size + 12;
  if (shout) {
    c.save(); c.translate(x, y);
    c.beginPath();
    const n = 14;
    for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU, k = i % 2 ? 1 : 1.22; c.lineTo(Math.cos(a) * (w / 2 + 8) * k, Math.sin(a) * (h / 2 + 8) * k); }
    c.closePath(); fillStroke(c, '#f1ffb0', 3); c.restore();
  } else {
    poly(c, [x - 8, y + h / 2 - 2, x + 6, y + h / 2 - 2, x - 4, y + h / 2 + 11]); fillStroke(c, '#fff', 3);
    rrect(c, x - w / 2, y - h / 2, w, h, h / 2); fillStroke(c, '#fff', 3);
    c.fillStyle = '#fff'; c.fillRect(x - 7, y + h / 2 - 5, 12, 6);
  }
  text(c, s, x, y + 1, size, INK, { lw: 0 });
  c.restore();
}
