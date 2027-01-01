// Pickups, cluster towers and other stage props.
import { INK, TAU, rr, circ, poly, fs, line, star, sparkle, text, canvas, BODY } from './paint.js';
import { TEAM, emblem } from './chars.js';

// A graphics card seen from the front, centred on 0,0, about 56 x 34.
export function gpu(c, gold = false, spin = 0, lite = false) {
  const body = gold ? '#ffc928' : '#3b4566', edge = gold ? '#e08a00' : '#262c47', fan = gold ? '#fff1a8' : '#8fa0c8', acc = gold ? '#fff7d1' : '#5dffb0';
  // bracket and contacts
  c.fillStyle = gold ? '#fff1a8' : '#e8b84a';
  c.fillRect(-16, 14, 26, 6);
  if (!lite) { rr(c, -16, 13, 26, 7, 1.5); fs(c, gold ? '#fff1a8' : '#f0c050', 2); }
  rr(c, -28, -17, 56, 33, 7); fs(c, body, lite ? 2.6 : 3.2);
  c.fillStyle = edge; c.fillRect(-25, 8, 50, 5);
  c.fillStyle = acc; rr(c, -22, -14, 44, 4, 2); c.fill();
  for (const s of [-1, 1]) {
    const x = s * 12.5;
    circ(c, x, 1, 10.5); fs(c, gold ? '#b86a00' : '#171a2e', lite ? 0 : 2);
    c.fillStyle = fan;
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = spin + i * TAU / 3;
      c.moveTo(x, 1); c.arc(x, 1, 8.5, a, a + 1.1); c.closePath();
    }
    c.fill();
    circ(c, x, 1, 3); fs(c, gold ? '#ffc928' : '#dfe6ff', 0);
  }
}

export function chip(c, x, y, s = 1) {
  // Compact stacked chip for carried towers.
  c.save(); c.translate(x, y); c.scale(s, s);
  rr(c, -20, -7, 40, 14, 4); fs(c, '#3b4566', 2.6);
  c.fillStyle = '#5dffb0'; c.fillRect(-15, -3.5, 12, 3);
  circ(c, 6, 0, 4); fs(c, '#aab8dc', 0);
  c.fillStyle = '#aab8dc'; c.fillRect(-15, 1.5, 8, 2);
  circ(c, 14, 0, 3); fs(c, '#aab8dc', 0);
  c.restore();
}
export function stackPiece(c, k, x, y, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  if (k === 2) {
    rr(c, -24, -10, 48, 20, 5); fs(c, '#ffc928', 2.8);
    c.fillStyle = '#fff1a8'; c.fillRect(-19, -6, 38, 3);
    for (const s of [-11, 11]) { circ(c, s, 2, 5.5); fs(c, '#b86a00', 0); }
  } else if (k === 4) {
    rr(c, -22, -12, 44, 24, 4); fs(c, '#7b5cff', 2.8);
    c.fillStyle = '#2a1f5c'; c.fillRect(-17, -7, 34, 5); c.fillRect(-17, 2, 34, 5);
    c.fillStyle = '#7dffcf'; c.fillRect(-14, -6, 5, 3); c.fillRect(-14, 3, 5, 3);
  } else chip(c, 0, 0);
  c.restore();
}
export const pieceH = k => (k === 2 ? 19 : k === 4 ? 23 : 13);

export function token(c, t, label) {
  const w = 0.75 + Math.abs(Math.cos(t * 3)) * 0.25;
  c.save(); c.scale(w, 1);
  rr(c, -14, -12, 28, 24, 8); fs(c, '#b57bff', 3);
  rr(c, -10, -9, 20, 6, 3); fs(c, 'rgba(255,255,255,.35)', 0);
  c.restore();
  text(c, label, 0, 1.5, 13, { font: BODY, weight: 900, fill: '#fff', max: 21 });
}

export function cell(c) {
  rr(c, -8, -27, 16, 8, 2); fs(c, '#cfd6e6', 3);
  rr(c, -15, -21, 30, 44, 8); fs(c, '#2ee66b', 3.2);
  c.fillStyle = '#17a94a'; rr(c, -12, 8, 24, 12, 5); c.fill();
  c.fillStyle = 'rgba(255,255,255,.45)'; rr(c, -10, -16, 5, 22, 2.5); c.fill();
  poly(c, [4, -15, -8, 3, -1, 3, -4, 17, 9, -3, 2, -3]); fs(c, '#fff36b', 2.4);
}
export function rack(c, t) {
  rr(c, -22, -32, 44, 62, 6); fs(c, '#7b5cff', 3.2);
  c.fillStyle = '#5a3fd1'; c.fillRect(10, -29, 9, 56);
  for (let i = 0; i < 4; i++) {
    rr(c, -16, -26 + i * 13.5, 32, 10, 2.5); fs(c, '#251b52', 0);
    c.fillStyle = (Math.floor(t * 6) + i) % 3 ? '#7dffcf' : '#ff7ad9';
    c.fillRect(-12, -23 + i * 13.5, 5, 4);
    c.fillStyle = '#8f7dff'; c.fillRect(-3, -22 + i * 13.5, 15, 2.5);
  }
}

const TOK = ['{ }', '01', '</>', 'AI', '#', '?!', 'if', ';'];
// Cached sprites keep dozens of pickups cheap.
const cache = new Map();
export function itemSprite(k, frame, scale) {
  const q = Math.max(1, Math.ceil(scale * 2) / 2);
  const key = k * 1000 + frame + q * 100000;
  let s = cache.get(key);
  if (s) return s;
  const R = 48;
  const cv = canvas(R * 2 * q, R * 2 * q), c = cv.getContext('2d');
  c.scale(q, q); c.translate(R, R);
  const t = frame / 8;
  if (k === 0) gpu(c, false, t * TAU / 3);
  else if (k === 2) { c.scale(1.35, 1.35); gpu(c, true, t * TAU / 3); }
  else if (k === 1) token(c, 0.3, TOK[frame % 8]);
  else if (k === 3) cell(c);
  else rack(c, frame / 6);
  s = { cv, R };
  if (cache.size > 200) cache.clear();
  cache.set(key, s);
  return s;
}

// ---------------------------------------------------------------- towers
// Each cluster grows one storey at a time. (x, y) is the base centre.
export function tower(c, team, x, y, w, maxH, frac, t, o = {}) {
  const T = TEAM[team], floors = 10, fh = maxH / floors;
  const built = Math.max(0, Math.min(1, frac)) * floors;
  const full = Math.floor(built), part = built - full;
  c.save(); c.translate(x, y);
  // ghost scaffold showing the goal height
  c.setLineDash([8, 8]);
  rr(c, -w / 2, -maxH, w, maxH, 8); c.fillStyle = 'rgba(255,255,255,.07)'; c.fill(); fs(c, null, 2.5, 'rgba(255,255,255,.35)');
  c.setLineDash([]);
  // goal flag
  const fy = -maxH;
  line(c, 0, fy, 0, fy - 34, INK, 4);
  const wave = Math.sin(t * 6) * 3, d = team ? -1 : 1;
  poly(c, [0, fy - 34, d * 30, fy - 26 + wave, 0, fy - 16]); fs(c, T.main, 3);

  const n = Math.min(floors, full + (part > 0.02 ? 1 : 0));
  for (let i = 0; i < n; i++) {
    const k = i < full ? 1 : Math.max(0.25, part);
    const pop = i === n - 1 ? (o.pop ?? 0) : 0;
    const bw = w * (1 + pop * 0.12) * (team === 0 ? 1 - i * 0.018 : 1), bh = fh * k;
    const by = -i * fh - bh;
    if (team === 0) {
      rr(c, -bw / 2, by, bw, bh + 1, 5); fs(c, i % 2 ? '#39456e' : '#46548a', 3);
      if (bh > 10) {
        rr(c, -bw / 2 + 6, by + 5, bw - 12, bh - 10, 3); fs(c, '#141a36', 0);
        const cells = 6, cw = (bw - 18) / cells;
        for (let j = 0; j < cells; j++) {
          const on = Math.sin(t * 5 + i * 1.7 + j * 2.3) > -0.3;
          c.fillStyle = on ? (j % 3 === 0 ? '#7dffcf' : T.main) : '#24305e';
          c.fillRect(-bw / 2 + 9 + j * cw, by + 8, cw - 3, Math.max(1, bh - 16));
        }
      }
    } else {
      // Dario's cluster: warm stacked volumes, like a library of servers.
      const off = (i % 2 ? 4 : -4);
      rr(c, -bw / 2 + off, by, bw, bh + 1, 7); fs(c, ['#e8743b', '#f2dfc0', '#d65a32', '#f0b27a'][i % 4], 3);
      if (bh > 10) {
        const cells = 5, cw = (bw - 16) / cells;
        for (let j = 0; j < cells; j++) {
          const on = Math.sin(t * 3 + i * 2.1 + j * 1.3) > -0.4;
          rr(c, -bw / 2 + off + 9 + j * cw, by + 6, cw - 5, Math.max(1, bh - 12), 3);
          fs(c, on ? '#fff6d8' : 'rgba(90,40,20,.35)', 0);
        }
      }
    }
  }
  // crown on top of the built part
  const top = -(full + (part > 0.02 && full < floors ? Math.max(0.25, part) : 0)) * fh - (o.pop ?? 0) * 6;
  c.save(); c.translate(0, top);
  if (team === 0) {
    // rocket nose cone
    const rw = w * 0.36;
    poly(c, [-rw, -4, -rw - 16, 8, -rw + 2, -26]); fs(c, T.main, 3);
    poly(c, [rw, -4, rw + 16, 8, rw - 2, -26]); fs(c, T.main, 3);
    c.beginPath(); c.moveTo(-rw, 0); c.lineTo(-rw, -22); c.quadraticCurveTo(-rw, -52, 0, -70); c.quadraticCurveTo(rw, -52, rw, -22); c.lineTo(rw, 0); c.closePath();
    fs(c, '#eef2fb', 3.2);
    c.save(); c.clip(); c.fillStyle = '#c3cbe0'; c.fillRect(rw * 0.35, -80, rw, 90); c.fillStyle = T.main; c.fillRect(-rw, -12, rw * 2, 7); c.restore();
    circ(c, 0, -32, rw * 0.45); fs(c, '#1b2a5c', 3); circ(c, -3, -35, rw * 0.16); fs(c, T.light, 0);
  } else {
    const rw = w * 0.42;
    c.beginPath(); c.moveTo(-rw, 0); c.bezierCurveTo(-rw, -50, rw, -50, rw, 0); c.closePath(); fs(c, '#f7e8cc', 3.2);
    c.save(); c.clip(); c.fillStyle = '#e2c9a0'; c.fillRect(rw * 0.4, -50, rw, 60); c.restore();
    line(c, 0, -37, 0, -50, INK, 4);
    c.save(); c.translate(0, -62); c.rotate(t * 0.8);
    circ(c, 0, 0, 17); fs(c, '#fff6e6', 3); emblem(c, 1, 0, 0, 12, T.dark); c.restore();
  }
  c.restore();
  // plinth
  rr(c, -w / 2 - 12, -6, w + 24, 20, 6); fs(c, T.dark, 3.2);
  c.fillStyle = T.main; c.fillRect(-w / 2 - 6, -2, w + 12, 5);
  c.restore();
  return y + top;
}

export function trophy(c, x, y, s, t = 0) {
  c.save(); c.translate(x, y); c.scale(s, s);
  for (const d of [-1, 1]) { c.beginPath(); c.arc(d * 30, -62, 14, 0, TAU); fs(c, null, 12); fs(c, null, 6, '#ffc928'); }
  rr(c, -26, -14, 52, 16, 4); fs(c, '#6b4a8a', 3.5);
  poly(c, [-8, -36, 8, -36, 12, -14, -12, -14]); fs(c, '#e8a010', 3.5);
  c.beginPath(); c.moveTo(-34, -88); c.lineTo(34, -88); c.bezierCurveTo(34, -50, 18, -34, 0, -34); c.bezierCurveTo(-18, -34, -34, -50, -34, -88); c.closePath();
  fs(c, '#ffc928', 3.5);
  c.save(); c.clip(); c.fillStyle = '#eda514'; c.fillRect(12, -90, 30, 60); c.fillStyle = '#fff1a8'; c.fillRect(-24, -84, 8, 34); c.restore();
  star(c, 0, -64, 13, 6); fs(c, '#fff6c2', 2.5);
  const k = (Math.sin(t * 4) + 1) / 2;
  sparkle(c, 26, -86, 6 + k * 8);
  c.restore();
}

export function miniRocket(c, x, y, a, s, t) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
  const f = 16 + Math.sin(t * 50) * 6;
  poly(c, [-12, -6, -12 - f, 0, -12, 6]); fs(c, '#ffb02e', 2);
  poly(c, [-10, -7, -16, -14, -2, -7]); fs(c, '#22c8ff', 2.2);
  poly(c, [-10, 7, -16, 14, -2, 7]); fs(c, '#22c8ff', 2.2);
  c.beginPath(); c.moveTo(-13, -7); c.lineTo(6, -7); c.quadraticCurveTo(18, -4, 20, 0); c.quadraticCurveTo(18, 4, 6, 7); c.lineTo(-13, 7); c.closePath(); fs(c, '#f4f6fc', 2.6);
  circ(c, 5, 0, 3.2); fs(c, '#22c8ff', 1.6);
  c.restore();
}
