// Shelf-packed canvas atlas for signage, shopfronts, posters and murals.
import * as THREE from 'three';
import { rng } from '../util.js';

export const FONT = { head: 'Anton, Impact, "Arial Narrow", sans-serif', body: '"Archivo Narrow", "Arial Narrow", Arial, sans-serif', hand: '"Permanent Marker", "Comic Sans MS", cursive', mono: 'VT323, monospace' };

export class Atlas {
  constructor(size = 2048, scale = 1, height = size) {
    this.size = size; this.k = scale; this.H = height;
    this.c = document.createElement('canvas'); this.c.width = size * scale; this.c.height = height * scale;
    this.g = this.c.getContext('2d'); this.g.scale(scale, scale);
    this.x = 0; this.y = 0; this.rowH = 0; this.map = new Map(); this.full = false;
  }
  // Draw once per key; returns [u0,v0,u1,v1].
  get(key, w, h, draw) {
    let r = this.map.get(key);
    if (r) return r;
    const pad = 4;
    if (this.x + w + pad > this.size) { this.x = 0; this.y += this.rowH + pad; this.rowH = 0; }
    if (this.y + h > this.H) { this.full = true; console.warn('atlas full', key); return [0, 0, 0.01, 0.01]; }
    const g = this.g;
    g.save(); g.translate(this.x, this.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore();
    const e = 1.5 / this.k;
    r = [(this.x + e) / this.size, 1 - (this.y + h - e) / this.H, (this.x + w - e) / this.size, 1 - (this.y + e) / this.H];
    this.x += w + pad; this.rowH = Math.max(this.rowH, h);
    this.map.set(key, r);
    if (this.tex) this.tex.needsUpdate = true;
    return r;
  }
  texture() {
    if (!this.tex) { this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; }
    return this.tex;
  }
}
export const uvs = r => [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]];

export function fitText(g, text, x, y, maxW, px, font = FONT.head, weight = '') {
  g.font = `${weight} ${px}px ${font}`;
  const w = g.measureText(text).width;
  if (w > maxW) { px = Math.floor(px * maxW / w); g.font = `${weight} ${px}px ${font}`; }
  g.fillText(text, x, y);
  return px;
}

const SCHEMES = [['#b3202a', '#fff3d6', '#f2c230'], ['#1d3f8a', '#ffffff', '#f2c230'], ['#f2c230', '#1a1a1a', '#c8202c'], ['#1f6b4a', '#fff8e0', '#e8c060'], ['#f4efe4', '#b3202a', '#1d3f8a'], ['#17171c', '#ff5fa2', '#39d0d8'], ['#e86a1c', '#ffffff', '#2a1a10'], ['#5a2a82', '#ffe14a', '#ffffff'], ['#0f7f8a', '#ffffff', '#ffe14a'], ['#fff8e8', '#1f4a2f', '#b3202a']];

export function shopSign(A, name, i, special) {
  return A.get('sign:' + name, 512, 96, (g, w, h) => {
    let [bg, fg, ac] = SCHEMES[i % SCHEMES.length];
    if (special === 'skateshop') [bg, fg, ac] = ['#141414', '#f5f0e6', '#ff4a2a'];
    if (special === 'arcade') [bg, fg, ac] = ['#12082a', '#39e0ff', '#ff3df0'];
    if (/TAB/.test(name)) [bg, fg, ac] = ['#0c6b3a', '#ffffff', '#f2c230'];
    if (/CHEMIST/.test(name)) [bg, fg, ac] = ['#ffffff', '#0a8a4a', '#e02a2a'];
    if (/VIDEO/.test(name)) [bg, fg, ac] = ['#123a9a', '#ffd21a', '#ffffff'];
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = ac; g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, w, 5);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const hand = special === 'skateshop' || i % 5 === 3;
    const font = hand ? FONT.hand : i % 4 === 1 ? FONT.body : FONT.head, wt = font === FONT.body ? '700' : '';
    if (special === 'arcade') { g.shadowColor = fg; g.shadowBlur = 14; }
    g.fillStyle = 'rgba(0,0,0,0.35)'; fitText(g, name, w / 2 + 3, h / 2 + 1, w - 50, 62, font, wt);
    g.fillStyle = fg; fitText(g, name, w / 2, h / 2 - 2, w - 50, 62, font, wt);
    g.shadowBlur = 0;
    // weathering
    const r = rng(i + 3); for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.06})`; g.fillRect(r() * w, 0, 2 + r() * 10, h); }
  });
}

// Ground floor shopfront bays.
export function shopFront(A, v) {
  return A.get('front' + v, 256, 160, (g, w, h) => {
    const r = rng(100 + v);
    const frame = ['#2a2d33', '#6b1f1f', '#1f4a3a', '#c8c2b0', '#27406e', '#3a3a3a', '#111', '#d8d8d8'][v % 8];
    g.fillStyle = frame; g.fillRect(0, 0, w, h);
    if (v === 6) { // roller door with a tag
      for (let y = 0; y < h; y += 6) { g.fillStyle = y % 12 ? '#8d9096' : '#a4a7ac'; g.fillRect(6, y, w - 12, 6); }
      g.save(); g.translate(w / 2, h / 2); g.rotate(-0.08); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `54px ${FONT.hand}`; g.lineWidth = 8; g.strokeStyle = '#111'; g.strokeText('SK8 4 LIFE', 0, 0, w - 30); g.fillStyle = '#ffcf2a'; g.fillText('SK8 4 LIFE', 0, 0, w - 30); g.restore();
      return;
    }
    const warm = ['#c8a878', '#d8ccb0', '#a8b8c4', '#c8a0a0', '#b0bca0', '#c8a070', '#000', '#a898c0'][v % 8];
    const pane = (x, y, pw, ph) => {
      const gr = g.createLinearGradient(0, y, 0, y + ph); gr.addColorStop(0, warm); gr.addColorStop(1, '#3a302c');
      g.fillStyle = gr; g.fillRect(x, y, pw, ph);
      g.save(); g.beginPath(); g.rect(x, y, pw, ph); g.clip();
      // interior clutter
      g.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 3; i++) g.fillRect(x + 10 + i * pw / 3, y + 6, pw / 5, 4);
      for (let s = 0; s < 3; s++) {
        const sy = y + 50 + s * 28; g.fillStyle = 'rgba(60,40,30,0.7)'; g.fillRect(x, sy, pw, 3);
        for (let i = x + 3; i < x + pw - 6; i += 7 + r() * 8) { if (r() < 0.25) continue; g.fillStyle = `hsl(${r() * 360},${25 + r() * 30}%,${25 + r() * 25}%)`; const ih = 8 + r() * 14; g.fillRect(i, sy - ih, 6 + r() * 5, ih); }
      }
      if (v === 7 || v === 2) for (let i = 0; i < 4; i++) { g.fillStyle = `hsl(${r() * 360},38%,36%)`; g.beginPath(); g.roundRect ? g.roundRect(x + 16 + i * 38, y + 50, 14, 56, 7) : g.rect(x + 16 + i * 38, y + 50, 14, 56); g.fill(); }
      // posters stuck to the glass
      if (r() < 0.45) { const px = x + 8 + r() * (pw - 60), py = y + 16 + r() * 30; g.fillStyle = ['#c8322a', '#e8c84a', '#e8e4dc', '#d87a3a'][(r() * 4) | 0]; g.fillRect(px, py, 46, 34); g.fillStyle = g.fillStyle === '#c8322a' ? '#fff' : '#c81a1a'; g.font = `17px ${FONT.head}`; g.textAlign = 'center'; g.fillText(['SALE', '$2', 'OPEN', '50%', 'NEW!', 'HOT'][(r() * 6) | 0], px + 23, py + 23); }
      // reflection
      const rf = g.createLinearGradient(x, y, x + pw, y + ph); rf.addColorStop(0, 'rgba(200,220,255,0.35)'); rf.addColorStop(0.4, 'rgba(200,220,255,0.05)'); rf.addColorStop(0.5, 'rgba(200,220,255,0.22)'); rf.addColorStop(0.6, 'rgba(200,220,255,0)');
      g.fillStyle = rf; g.fillRect(x, y, pw, ph);
      g.fillStyle = 'rgba(20,20,40,0.25)'; g.fillRect(x, y, pw, ph);
      g.restore();
    };
    pane(8, 10, 160, 118); pane(180, 10, 66, 150);
    g.fillStyle = frame; g.fillRect(86, 10, 5, 118);
    g.fillStyle = '#d8c070'; g.fillRect(186, 80, 4, 22);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 134, 176, 26);
  });
}

export function label(A, key, w, h, bg, fg, lines, o = {}) {
  return A.get(key, w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = o.bw || 6; g.strokeRect(6, 6, w - 12, h - 12); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((ln, i) => {
      const [t, sz, col, font] = Array.isArray(ln) ? ln : [ln, (h / n) * 0.7];
      g.fillStyle = col || fg;
      const y = o.ys ? o.ys[i] : (h / n) * (i + 0.5) + sz * 0.04;
      fitText(g, t, w / 2, y, w - (o.pad ?? 24), sz, font || o.font || FONT.head, (font || o.font) === FONT.body ? '700' : '');
    });
    if (o.after) o.after(g, w, h);
  });
}

export function nineDots(g, x, y, s, col = '#fff') {
  g.fillStyle = col;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(x + i * s, y + j * s, s * 0.36, 0, 7); g.fill(); }
}

export function mural(A, i) {
  return A.get('mural' + i, 1024, 256, (g, w, h) => {
    const r = rng(40 + i);
    g.fillStyle = ['#2b2f4a', '#d8d0c0', '#30343a'][i % 3]; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 30; k++) { g.fillStyle = `hsla(${r() * 360},80%,55%,0.5)`; g.beginPath(); g.arc(r() * w, r() * h, 20 + r() * 70, 0, 7); g.fill(); }
    const words = ['PORT HUNTER', 'NO CURFEW', 'SKATE OR SWIM'][i % 3];
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.save(); g.translate(w / 2, h / 2 + 6); g.transform(1, 0, -0.18, 1, 0, 0);
    let px = 170; g.font = `${px}px ${FONT.head}`; const tw = g.measureText(words).width; if (tw > w - 80) { px *= (w - 80) / tw; g.font = `${px}px ${FONT.head}`; }
    g.lineWidth = 34; g.strokeStyle = '#fff'; g.strokeText(words, 0, 0);
    g.lineWidth = 20; g.strokeStyle = '#111'; g.strokeText(words, 6, 8); g.strokeText(words, 0, 0);
    const gr = g.createLinearGradient(0, -70, 0, 70); const cs = [['#ffe14a', '#ff7a1a', '#e8206a'], ['#7af0ff', '#2a7aff', '#7a2aff'], ['#c8ff4a', '#2ac86a', '#0a7a8a']][i % 3];
    gr.addColorStop(0, cs[0]); gr.addColorStop(0.5, cs[1]); gr.addColorStop(1, cs[2]); g.fillStyle = gr; g.fillText(words, 0, 0);
    g.restore();
    g.font = `30px ${FONT.hand}`; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 5;
    for (const [t, x, y] of [['EST. 97', 90, 232], ['KEL WAS HERE', w - 130, 28], ['CREW', w - 70, 232]]) { g.strokeText(t, x, y); g.fillText(t, x, y); }
  });
}

export function billboard(A, i) {
  const ads = [
    ['#c8202c', '#fff', 'FIZZ COLA', 'Crack one open. Ruin your dinner.'],
    ['#1d3f8a', '#ffd21a', 'ZK-FM 97.7', 'Davo & Shirl in the Morning'],
    ['#f2c230', '#1a1a1a', 'PAGERS $49', 'Beep beep. Call your mum.'],
    ['#0f7f8a', '#fff', 'DIAL-UP 28.8k', 'The information superhighway*'],
    ['#2433c9', '#fff', 'NEWS AT SIX', 'If it rolls, it leads.'],
    ['#17171c', '#ff5a3a', 'GRIP KING', 'Decks. Wheels. Bad ideas.'],
  ][i % 6];
  return A.get('bb' + i, 512, 192, (g, w, h) => {
    const [bg, fg, a, b] = ads;
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.12)'; for (let k = -4; k < 12; k++) { g.beginPath(); g.moveTo(k * 60, h); g.lineTo(k * 60 + 30, h); g.lineTo(k * 60 + 130, 0); g.lineTo(k * 60 + 100, 0); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(w - 70, 80, 110, 0, 7); g.fill();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = fg;
    fitText(g, a, 26, 108, w - 60, 92);
    g.fillStyle = '#fff'; if (bg === '#f2c230') g.fillStyle = '#1a1a1a';
    fitText(g, b, 28, 156, w - 60, 32, FONT.body, '700');
    g.strokeStyle = '#eee'; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
  });
}
