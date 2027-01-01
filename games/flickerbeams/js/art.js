// Wordless picture panels, drawn small and scaled up hard.
import { rng } from './util.js';

const K = '#0b0a0c', R = '#e3262c', Wt = '#efe6dc', D = '#3a3238', M = '#7a6e74', Gd = '#ffcf70', Cy = '#62e6e0';
export const AW = 160, AH = 90;

export function drawArt(cv, name, t = 0) {
  cv.width = AW; cv.height = AH;
  const g = cv.getContext('2d'), r = rng(name.length * 31 + name.charCodeAt(0));
  const f = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const circ = (c, x, y, rad) => { g.fillStyle = c; for (let j = -rad; j <= rad; j++) { const w = Math.round(Math.sqrt(rad * rad - j * j)); g.fillRect(Math.round(x - w), Math.round(y + j), w * 2 + 1, 1); } };
  const ringc = (c, x, y, rad, n = 90) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; f(c, x + Math.cos(a) * rad, y + Math.sin(a) * rad, 1, 1); } };
  const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
  const line = (c, x0, y0, x1, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let i = 0; i <= n; i++) f(c, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 1, 1); };
  const dith = (c, x, y, w, h, k = 0.5) => { g.fillStyle = c; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (((i * 7 + j * 13) % 16) / 16 < (typeof k === 'function' ? k(j / h) : k) ) g.fillRect(x + i, y + j, 1, 1); };
  const sea = (y, c = D, c2 = M) => { f(K, 0, y, AW, AH - y); for (let i = 0; i < 70; i++) { const yy = y + Math.floor(r() ** 1.5 * (AH - y)), w = 3 + r() * 14; f(r() < 0.7 ? c : c2, (r() * AW + t * (4 + (yy - y) * 0.3)) % AW, yy, w, 1); } f(c2, 0, y, AW, 1); };
  const crown = (x, y, s, c) => { f(c, x - 5 * s, y, 10 * s, 2 * s); for (const [dx, h] of [[-5, 5], [-2.5, 3], [0, 7], [2.5, 3], [5, 5]]) f(c, x + dx * s - s / 2, y - h * s, s, h * s); };
  const girl = (x, y, s = 1, c = Wt, cape = R, glow = Gd) => { // feet at y
    poly(cape, [[x - 2 * s, y - 15 * s], [x + 2 * s, y - 15 * s], [x + 7 * s, y], [x - 7 * s, y]]);
    poly(c, [[x - 2 * s, y - 15 * s], [x + 2 * s, y - 15 * s], [x + 4 * s, y - 5 * s], [x - 4 * s, y - 5 * s]]);
    f(c, x - 2 * s, y - 5 * s, 1.5 * s, 5 * s); f(c, x + 0.5 * s, y - 5 * s, 1.5 * s, 5 * s);
    f(c, x - 2.5 * s, y - 21 * s, 5 * s, 6 * s); f(c, x - 3 * s, y - 20 * s, 6 * s, 9 * s * 0.9);
    f(glow, x - 3 * s, y - 24 * s, 6 * s, s); for (const d of [-3, -0.5, 2]) f(glow, x + d * s, y - 26 * s - (d === -0.5 ? s : 0), s, 2 * s + (d === -0.5 ? s : 0));
  };
  const queen = (x, y, s = 1, c = K) => { ringc(R, x, y - 34 * s, 9 * s); ringc(R, x, y - 34 * s, 9 * s - 1); poly(c, [[x - 3 * s, y - 28 * s], [x + 3 * s, y - 28 * s], [x + 13 * s, y], [x - 13 * s, y]]); f(c, x - 3 * s, y - 36 * s, 6 * s, 8 * s); crown(x, y - 37 * s, 0.7 * s, c === K ? R : Gd); };
  const tower = (x, y, h, on, c = Wt) => { poly(c, [[x - 5, y], [x + 5, y], [x + 3, y - h], [x - 3, y - h]]); f(R, x - 4, y - h * 0.55, 8, 4); f(c, x - 5, y - h - 1, 10, 2); f(on ? Gd : D, x - 3, y - h - 7, 6, 6); poly(c, [[x - 5, y - h - 7], [x + 5, y - h - 7], [x, y - h - 12]]);
    if (on) { g.globalAlpha = 0.35; const sw = Math.sin(t) * 6; poly(Gd, [[x, y - h - 4], [x - 60, y - h - 14 + sw], [x - 60, y - h + 4 + sw]]); poly(Gd, [[x, y - h - 4], [x + 60, y - h - 14 - sw], [x + 60, y - h + 4 - sw]]); g.globalAlpha = 1; } };
  const gem = (x, y, s, c) => { poly(c, [[x, y - 8 * s], [x + 5 * s, y], [x, y + 8 * s], [x - 5 * s, y]]); poly(Wt, [[x, y - 8 * s], [x + 1.5 * s, y], [x, y + 3 * s], [x - 2 * s, y]]); };
  const glitch = n => { for (let i = 0; i < n; i++) f(r() < 0.6 ? R : Cy, r() * AW, r() * AH, 4 + r() * 20, 1); };

  f(K, 0, 0, AW, AH);
  switch (name) {
    case 'cradles':
      f('#15131a', 0, 0, AW, AH);
      for (let i = 0; i < 9; i++) { const x = 8 + i * 16.5, y = 30 + (i % 2) * 2, last = i === 8; f(last ? Wt : M, x, y, 12, 34); f(last ? '#2a3a44' : K, x + 2, y + 3, 8, 28); if (last) { f(Wt, x + 4, y + 7, 4, 5); f(R, x + 3, y + 13, 6, 14); f(Gd, x + 4, y + 5, 4, 1); } else { f(D, x + 12, y + 2, 3, 30); f(R, x + 5, y - 4, 2, 2); } }
      f(D, 0, 68, AW, 1); dith(D, 0, 70, AW, 20, u => 0.5 - u * 0.5);
      break;
    case 'tree':
      f('#1a1016', 0, 0, AW, AH); circ('#2a1820', 80, 40, 36);
      f(M, 77, 30, 6, 50); line(M, 80, 45, 60, 28); line(M, 80, 42, 102, 26); line(M, 81, 45, 61, 28);
      for (let i = 0; i < 160; i++) circ(r() < 0.8 ? Wt : '#e8a0a8', 80 + (r() - 0.5) * 80 * (0.5 + r() * 0.5), 26 + (r() - 0.5) * 30, 1 + ((r() * 3) | 0));
      f(K, 0, 76, AW, 14); queen(66, 78, 0.8, '#4a3a48'); girl(94, 78, 0.9);
      for (let i = 0; i < 12; i++) f(Wt, (r() * AW + t * 5) % AW, (r() * 60 + t * 8) % 80, 1, 1);
      break;
    case 'harbour':
      f(R, 0, 0, AW, AH); circ(K, 118, 30, 16);
      for (let i = 0; i < 3; i++) { const x = 20 + i * 34; poly(K, [[x, 62], [x + 28, 62], [x + 23, 70], [x + 4, 70]]); f(K, x + 12, 40, 2, 22); poly(K, [[x + 14, 42], [x + 24, 58], [x + 14, 58]]); }
      f(K, 0, 20, 70, 4); f(K, 8, 20, 4, 50); for (let i = 0; i < 6; i++) line(K, 12 + i * 9, 24, 20 + i * 9, 20);
      sea(68, '#40080c', R);
      for (let x = 0; x < AW; x += 6) f(Wt, x, 74 + Math.round(Math.sin(x * 0.4) * 1.5), 4, 2);
      break;
    case 'reels':
      f('#171410', 0, 0, AW, AH);
      for (const cx of [52, 108]) { circ(M, cx, 38, 24); circ('#3a2418', cx, 38, cx < 80 ? 19 : 12); for (let i = 0; i < 3; i++) { const a = t + i * 2.094; circ(K, cx + Math.cos(a) * 13, 38 + Math.sin(a) * 13, 5); } circ(Wt, cx, 38, 3); }
      line('#8a5a40', 40, 58, 70, 76); line('#8a5a40', 70, 76, 92, 76); line('#8a5a40', 92, 76, 116, 60);
      f(Wt, 72, 72, 16, 8); f(R, 78, 74, 4, 4);
      for (let i = 0; i < 5; i++) { const x = 14 + i * 9; if (i < 2) { line(Wt, x, 12, x + 3, 14); line(Wt, x + 3, 14, x + 6, 12); } else dith(D, x, 11, 6, 4); }
      break;
    case 'sisters':
      f('#10140f', 0, 0, AW, AH);
      for (let i = 0; i < 60; i++) { const x = r() * AW, h = 10 + r() * 30; line(r() < 0.5 ? '#2c3a24' : '#44552e', x, AH, x + (r() - 0.5) * 8, AH - h); }
      for (let i = 0; i < 8; i++) { const x = 16 + i * 15, y = 66 - i * 3; g.globalAlpha = 0.25 + i * 0.09; girl(x, y, 1.1, i < 6 ? M : Wt, i < 6 ? D : '#7a1820', i < 6 ? M : Cy); }
      g.globalAlpha = 1; girl(142, 44, 1.3);
      for (let i = 0; i < 9; i++) f(D, 8 + i * 15, 68 - i * 3, 16, 2);
      break;
    case 'crown':
      f(Wt, 0, 0, AW, AH); f(R, 0, 0, AW, 50); circ(K, 80, 50, 26); f(Wt, 0, 50, AW, 40);
      for (let i = 0; i < 9; i++) f(i % 2 ? R : K, 80 - 26 + i * 2.5, 53 + i * 4, 52 - i * 5, 2);
      crown(80, 44, 3, Wt);
      for (let i = 0; i < 3; i++) f(K, 10, 60 + i * 7, 20 + r() * 18, 4);
      break;
    case 'sea':
      dith('#3a0c12', 0, 0, AW, 50, u => u * 0.9); circ(R, 80, 44, 20);
      for (let i = 0; i < 6; i++) f(K, 50 + r() * 20, 30 + i * 3, 30 + r() * 30, 1);
      sea(50, '#5a1018', R); f(K, 20, 46, 40, 5); for (const x of [24, 40, 56]) f(K, x, 50, 2, 14); girl(40, 46, 1);
      glitch(14);
      break;
    case 'relays': case 'east': case 'west': {
      dith(D, 0, 0, AW, 60, u => u * 0.6); sea(62);
      const L = name === 'east', Rr = name === 'west';
      for (const x of [30, 80, 130]) f(M, x - 12, 60, 24, 4);
      tower(30, 60, 30, L); tower(130, 60, 30, Rr); tower(80, 60, 16, true, M);
      const arrow = (x, d) => { const o = (t * 8) % 4; for (let i = 0; i < 3; i++) { const ax = x + d * (i * 7 + o); line(Gd, ax, 70, ax + d * 4, 74); line(Gd, ax + d * 4, 74, ax, 78); } };
      if (!L) arrow(66, -1); if (!Rr) arrow(94, 1);
      break;
    }
    case 'keys':
      f('#12141a', 0, 0, AW, AH);
      f(M, 92, 14, 50, 64); f(D, 96, 18, 42, 60); f(K, 116, 18, 2, 60);
      for (let i = 0; i < 2; i++) { circ(K, 107 + i * 20, 34, 6); gem(107 + i * 20, 34, 0.6, Cy); }
      gem(22, 40 + Math.sin(t * 2) * 2, 1.3, Cy); gem(44, 40 + Math.sin(t * 2 + 1) * 2, 1.3, Cy);
      g.globalAlpha = 0.4; gem(66, 40, 1.3, M); g.globalAlpha = 1;
      f(Wt, 16, 62, 34, 2); f(Wt, 16, 58, 2, 6); f(Wt, 48, 58, 2, 6);
      for (let x = 0; x < 40; x += 8) poly(Gd, [[97 + x, 78], [101 + x, 78], [105 + x, 72], [101 + x, 72]]);
      break;
    case 'throne':
      f('#1c0508', 0, 0, AW, AH); dith(R, 0, 0, AW, AH, u => 0.55 - u * 0.6);
      for (let i = 0; i < 8; i++) f(i % 2 ? K : '#2a0a10', 80 - 14 - i * 7, 50 + i * 5, 28 + i * 14, 5);
      f(K, 62, 8, 36, 44); for (let i = 0; i < 5; i++) poly(K, [[62 + i * 8, 10], [68 + i * 8, 10], [65 + i * 8, i === 2 ? -6 : 0]]);
      queen(80, 50, 1, '#000'); ringc(Gd, 80, 16, 10);
      girl(80, 88, 0.9);
      break;
    case 'dawn':
      for (let i = 0; i < 6; i++) f(['#3a4a78', '#6a5a88', '#a86a80', '#e08a70', '#f4b070', '#ffd890'][i], 0, i * 10, AW, 10);
      circ('#fff4d8', 80, 58, 16); sea(58, '#c88a78', '#ffe0b0'); f('#2a3a58', 0, 80, AW, 10);
      for (let i = 0; i < 40; i++) f('#ffe0b0', 60 + r() * 40, 60 + r() * 28, 2 + r() * 8, 1);
      f(K, 0, 66, 50, 4); f(K, 10, 70, 3, 20); f(K, 40, 70, 3, 20); girl(36, 66, 1, K, R, '#fff');
      break;
  }
  // hard alpha and a whisper of scanline
  g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < AH; y += 2) g.fillRect(0, y, AW, 1);
}
