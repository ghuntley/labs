// Painted surfaces: signs, pictures, posters, labels and decals, packed into one atlas per place.
import * as THREE from '../../../../vendor/three.js';
import { random, hash } from '../../../core/math.js';

export const SERIF = 'Georgia, "Times New Roman", serif', SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif', HAND = '"Marker Felt", "Comic Sans MS", cursive', SCRIPT = 'italic "Brush Script MT", "Snell Roundhand", Georgia, serif';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function canvasTex(c, o = {}) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.repeat !== true) t.repeat.set(o.repeat[0], o.repeat[1]); }
  return t;
}
export function text(c, s, x, y, px, col, o = {}) {
  c.font = `${o.style || ''} ${o.w || 700} ${Math.round(px)}px ${o.f || SANS}`; c.fillStyle = col; c.textAlign = o.a || 'center'; c.textBaseline = 'middle';
  if (o.glow) { c.shadowColor = o.glow; c.shadowBlur = px * 0.35; }
  if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = o.lw || px * 0.12; c.lineJoin = 'round'; c.strokeText(s, x, y, o.max); }
  c.fillText(s, x, y, o.max); c.shadowBlur = 0;
}
export function heart(c, x, y, s) { c.beginPath(); c.moveTo(x, y + s * 0.9); c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.7, y - s * 1.2, x, y - s * 0.4); c.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.5, y - s * 0.1, x, y + s * 0.9); c.closePath(); }

export class Atlas {
  constructor(k) {
    this.k = k; this.S = k.lite ? 512 : k.lo ? 1024 : 2048; this.sc = this.S / 2048;
    this.cv = canvas(this.S, this.S); this.c = this.cv.getContext('2d'); this.x = 0; this.y = 0; this.row = 0; this.cells = new Map();
    this.tex = canvasTex(this.cv);
    const mat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.6, alphaTest: 0.4 });
    this.mat = { mat: this.treat(mat), uvs: 1, key: 'atlas', noShadow: true }; this.mats = [this.mat.mat]; this.lits = {};
  }
  treat(m) { return this.k.R.treat(m, { kind: 'paper', wear: 0, dirt: 0.2 }) || m; }
  lit(g) {
    const key = Math.round(g * 4) / 4; if (this.lits[key]) return this.lits[key];
    const mat = new THREE.MeshStandardMaterial({ map: this.tex, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: key, roughness: 0.4, alphaTest: 0.4, color: 0x888888 });
    this.mats.push(mat); return (this.lits[key] = { mat, uvs: 1, key: 'atlasL' + key, noShadow: true });
  }
  // Reserve a cell (size in 2048-space pixels) and paint it once.
  cell(key, w, h, paint) {
    if (this.cells.has(key)) return this.cells.get(key);
    const W = Math.max(8, Math.round(w * this.sc)), H = Math.max(8, Math.round(h * this.sc)), pad = 4;
    if (this.x + W + pad > this.S) { this.x = 0; this.y += this.row + pad; this.row = 0; }
    if (this.y + H > this.S) { this.cells.set(key, null); return null; }
    const x = this.x, y = this.y; this.x += W + pad; this.row = Math.max(this.row, H);
    const c = this.c; c.save(); c.beginPath(); c.rect(x, y, W, H); c.clip(); c.translate(x, y); c.scale(W / w, H / h);
    paint(c, w, h, random(hash(key))); c.restore();
    const e = 1.5, r = [(x + e) / this.S, 1 - (y + H - e) / this.S, (x + W - e) / this.S, 1 - (y + e) / this.S];
    this.cells.set(key, r); this.tex.needsUpdate = true; return r;
  }
  finish() { this.tex.needsUpdate = true; }
  dispose() { this.tex.dispose(); this.softTex?.dispose(); for (const m of this.mats) m.dispose(); }

  // ---- ready-made cells
  sign(str, o = {}) {
    const w = o.w || 512, h = o.h || 128, lines = String(str).split('\n');
    return this.cell('sign' + str + JSON.stringify(o), w, h, (c, w, h, r) => {
      if (o.bg !== null) { c.fillStyle = o.bg || '#1c2430'; c.fillRect(0, 0, w, h); }
      if (o.border) { c.strokeStyle = o.border; c.lineWidth = Math.max(3, h * 0.05); c.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14); }
      const px = (o.px || h * 0.62 / lines.length * (lines.length > 1 ? 1.25 : 1));
      lines.forEach((l, i) => text(c, l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * px * 1.15 + px * 0.04, i && o.sub ? px * 0.6 : px, i && o.sub ? o.sub : o.fg || '#f4ecd8', { f: o.f, w: o.weight, max: w * 0.9, glow: o.glow, stroke: o.stroke, style: o.style }));
      if (o.worn) for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(40,30,20,${r() * 0.12})`; c.fillRect(r() * w, r() * h, r() * 30, r() * 8); }
    });
  }
  // Vertical stacked letters.
  vsign(str, o = {}) {
    const n = str.length, w = 96, h = n * 80;
    return this.cell('v' + str + JSON.stringify(o), w, h, (c) => { c.fillStyle = o.bg || '#200810'; c.fillRect(0, 0, w, h); c.strokeStyle = o.fg || '#ff4a6a'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); [...str].forEach((ch, i) => text(c, ch, w / 2, 44 + i * 80, 64, o.fg || '#ff4a6a', { glow: o.fg || '#ff4a6a', f: o.f })); });
  }
  art(i = 0, kind = 'abstract') {
    const P = [['#c8501e', '#e8a030', '#7a1e10', '#f0d090'], ['#1e4a6a', '#6a9ab0', '#e0d8c0', '#c87a40'], ['#2a2a2e', '#8a8a90', '#d8d0c0', '#a03020'], ['#5a6a3a', '#c8b070', '#3a4a5a', '#e8e0c8'], ['#8a2a4a', '#e07a5a', '#f2cc8f', '#3d405b']][i % 5];
    return this.cell(`art${kind}${i}`, 256, 256, (c, w, h, r) => {
      if (kind === 'land') {
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6a8aa8'); g.addColorStop(0.55, '#e8d0a0'); g.addColorStop(0.56, '#6a7a48'); g.addColorStop(1, '#3a4a28'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (let l = 0; l < 3; l++) { c.fillStyle = ['#8a90a0', '#6a7a60', '#4a5a30'][l]; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, h * (0.45 + l * 0.12) + Math.sin(x * 0.03 + l * 2 + i) * 14 + r() * 8); c.lineTo(w, h); c.fill(); }
        for (let j = 0; j < 300; j++) { c.fillStyle = `rgba(${r() * 255 | 0},${r() * 200 | 0},80,0.06)`; c.fillRect(r() * w, r() * h, 8, 3); }
      } else if (kind === 'portrait') {
        c.fillStyle = '#3a2e24'; c.fillRect(0, 0, w, h); const g = c.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h / 2, w * 0.7); g.addColorStop(0, '#7a6448'); g.addColorStop(1, '#1e1812'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = ['#2a3040', '#5a2020', '#20382a'][i % 3]; c.beginPath(); c.ellipse(w / 2, h, w * 0.36, h * 0.36, 0, 0, 7); c.fill();
        c.fillStyle = '#e8e0d0'; c.beginPath(); c.moveTo(w * 0.44, h * 0.66); c.lineTo(w * 0.56, h * 0.66); c.lineTo(w / 2, h * 0.82); c.fill();
        c.fillStyle = '#c89878'; c.fillRect(w * 0.46, h * 0.52, w * 0.08, h * 0.16); c.beginPath(); c.ellipse(w / 2, h * 0.42, w * 0.12, h * 0.16, 0, 0, 7); c.fill();
        c.fillStyle = ['#3a2a1a', '#8a8a80', '#1a1410'][i % 3]; c.beginPath(); c.ellipse(w / 2, h * 0.34, w * 0.13, h * 0.1, 0, Math.PI, 0); c.fill();
        c.fillStyle = 'rgba(40,20,10,.6)'; c.fillRect(w * 0.44, h * 0.41, 8, 4); c.fillRect(w * 0.53, h * 0.41, 8, 4); c.fillRect(w * 0.47, h * 0.5, 16, 3);
      } else if (kind === 'photo') {
        c.fillStyle = '#f4f0e8'; c.fillRect(0, 0, w, h); c.fillStyle = P[1]; c.fillRect(24, 24, w - 48, h - 48);
        for (let j = 0; j < 3; j++) { const x = 70 + j * 58 + r() * 10; c.fillStyle = P[(j + 2) % 4]; c.fillRect(x - 22, 150, 44, 90); c.fillStyle = '#d0a080'; c.beginPath(); c.arc(x, 128, 20, 0, 7); c.fill(); }
      } else if (kind === 'mural') {
        // a procession in the manner of a Roman mosaic
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3e5a78'); g.addColorStop(0.7, '#8a9aa0'); g.addColorStop(0.71, '#8a7458'); g.addColorStop(1, '#5e4a36'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(230,220,200,.35)'; for (let j = 0; j < 6; j++) { c.fillRect(14 + j * 44, 40, 12, 140); c.fillRect(10 + j * 44, 34, 20, 8); } c.fillRect(0, 22, w, 12);
        const horse = (x, y, s, col) => { c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round';
          c.beginPath(); c.ellipse(0, 0, 34, 15, -0.18, 0, 7); c.fill(); c.beginPath(); c.moveTo(14, -8); c.quadraticCurveTo(26, -40, 36, -46); c.lineTo(56, -30); c.lineTo(52, -24); c.lineTo(40, -28); c.quadraticCurveTo(36, -8, 30, 6); c.fill();
          c.lineWidth = 6; for (const [a, b, d, e2, f, q] of [[22, 6, 44, 10, 46, 28], [16, 8, 26, 28, 30, 46], [-22, 8, -30, 28, -40, 44], [-14, 10, -12, 30, -18, 46]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e2); c.lineTo(f, q); c.stroke(); }
          c.lineWidth = 5; c.beginPath(); c.moveTo(-32, 2); c.quadraticCurveTo(-50, 6, -48, 34); c.stroke(); c.fillStyle = 'rgba(60,40,20,.35)'; c.beginPath(); c.moveTo(16, -12); c.quadraticCurveTo(24, -40, 34, -48); c.lineTo(30, -36); c.fill(); c.restore(); };
        horse(150, 150, 1.05, '#b8a890'); horse(168, 160, 1.15, '#e4dccb');
        c.strokeStyle = '#6a4a28'; c.lineWidth = 2; c.beginPath(); c.moveTo(84, 118); c.lineTo(215, 128); c.stroke();
        c.fillStyle = '#b8862e'; c.beginPath(); c.moveTo(48, 168); c.lineTo(104, 168); c.quadraticCurveTo(112, 130, 92, 128); c.lineTo(52, 146); c.fill(); c.strokeStyle = '#f0d080'; c.lineWidth = 3; c.stroke();
        c.strokeStyle = '#4a3018'; c.lineWidth = 5; c.beginPath(); c.arc(74, 180, 22, 0, 7); c.stroke(); c.lineWidth = 2.5; for (let j = 0; j < 8; j++) { c.beginPath(); c.moveTo(74, 180); c.lineTo(74 + Math.cos(j * 0.785) * 22, 180 + Math.sin(j * 0.785) * 22); c.stroke(); }
        c.fillStyle = '#e8e0d0'; c.beginPath(); c.moveTo(66, 100); c.quadraticCurveTo(30, 60, 34, 52); c.quadraticCurveTo(60, 70, 72, 104); c.fill();
        c.fillStyle = '#9a3426'; c.beginPath(); c.moveTo(62, 100); c.lineTo(80, 100); c.lineTo(86, 146); c.lineTo(58, 146); c.fill();
        c.fillStyle = '#d8a888'; c.beginPath(); c.arc(71, 90, 9, 0, 7); c.fill(); c.strokeStyle = '#d8a888'; c.lineWidth = 6; c.beginPath(); c.moveTo(78, 106); c.lineTo(96, 116); c.moveTo(66, 104); c.lineTo(84, 78); c.stroke();
        c.strokeStyle = '#e8c060'; c.lineWidth = 4; c.beginPath(); c.arc(88, 70, 9, 0, 7); c.stroke();
        for (let j = 0; j < 2600; j++) { c.fillStyle = r() < 0.5 ? `rgba(20,14,8,${r() * 0.22})` : `rgba(255,240,210,${r() * 0.14})`; c.fillRect((r() * 64 | 0) * 4, (r() * 64 | 0) * 4, 4, 4); }
        c.strokeStyle = '#c89a48'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#3a2a18'; for (let j = 0; j < w; j += 16) { c.fillRect(j, 3, 8, 4); c.fillRect(j, h - 7, 8, 4); c.fillRect(3, j, 4, 8); c.fillRect(w - 7, j, 4, 8); }
      } else {
        c.fillStyle = P[0]; c.fillRect(0, 0, w, h);
        for (let j = 0; j < 26; j++) { c.globalAlpha = 0.25 + r() * 0.5; c.fillStyle = P[1 + (j % 3)]; if (i % 2) { c.beginPath(); c.arc(r() * w, r() * h, 10 + r() * 70, 0, 7); c.fill(); } else c.fillRect(r() * w - 40, r() * h - 40, 30 + r() * 140, 20 + r() * 160); }
        c.globalAlpha = 0.12; for (let j = 0; j < 400; j++) { c.fillStyle = r() < 0.5 ? '#000' : '#fff'; c.fillRect(r() * w, r() * h, 2 + r() * 20, 2); } c.globalAlpha = 1;
      }
    });
  }
  poster(i = 0, title) {
    const T = [['#1a1040', '#ff4fa0', 'LIVE!', 'TONIGHT'], ['#f0c040', '#a01818', 'BUFFET', '$9.99'], ['#0a3a5a', '#60e0ff', 'ILLUSION', 'NIGHTLY'], ['#300808', '#ffb040', 'JACKPOT', 'WIN BIG'], ['#f4f0e4', '#204080', 'NOTICE', ''], ['#e8f0f0', '#1a7a8a', 'WASH', 'YOUR HANDS']][i % 6];
    return this.cell(`poster${i}${title || ''}`, 192, 256, (c, w, h, r) => {
      c.fillStyle = T[0]; c.fillRect(0, 0, w, h);
      for (let j = 0; j < 8; j++) { c.fillStyle = T[1]; c.globalAlpha = 0.15 + r() * 0.3; c.beginPath(); c.arc(w / 2, h * 0.55, 20 + j * 12, 0, 7); c.lineWidth = 4; c.strokeStyle = T[1]; c.stroke(); } c.globalAlpha = 1;
      text(c, title || T[2], w / 2, h * 0.2, 40, T[1], { max: w * 0.88, w: 900 }); text(c, T[3], w / 2, h * 0.85, 26, i % 6 > 3 ? '#333' : '#fff', { max: w * 0.85 });
      c.fillStyle = i % 6 > 3 ? '#999' : 'rgba(255,255,255,.5)'; for (let j = 0; j < 4; j++) c.fillRect(w * 0.2, h * 0.45 + j * 16, w * (0.3 + r() * 0.3), 6);
    });
  }
  // Rows of book spines or product labels, for cheap shelving.
  shelf(kind = 'books') {
    return this.cell('shelf' + kind, 512, 128, (c, w, h, r) => {
      c.fillStyle = '#1a1410'; c.fillRect(0, 0, w, h); let x = 0;
      const pal = { books: ['#6a1e1a', '#1e3a2a', '#2a2a4a', '#8a6a3a', '#4a2a1a', '#a89878', '#3a3a3a'], snacks: ['#e03a2a', '#f0b020', '#2a7ad0', '#40a040', '#f07a20', '#a03aa0', '#f0f0e0'], bottles: ['#3a6a2a', '#8a4a10', '#c8d8e0', '#5a1a10', '#d8a030', '#203040'], files: ['#2a4a8a', '#e8e8e8', '#8a2a2a', '#3a3a3a', '#d8c8a0'], drinks: ['#d02a2a', '#2a8ad8', '#f0a020', '#40b060', '#f0f0f0', '#6a2a10'] }[kind];
      while (x < w) {
        const bw = kind === 'books' ? 8 + r() * 14 : kind === 'files' ? 22 : 26 + r() * 18, bh = h * (0.6 + r() * 0.38), col = pal[r() * pal.length | 0];
        c.fillStyle = col;
        if (kind === 'bottles' || kind === 'drinks') { c.fillRect(x + 4, h - bh * 0.65, bw - 8, bh); c.fillRect(x + bw * 0.38, h - bh, bw * 0.24, bh * 0.4); c.fillStyle = 'rgba(255,250,230,.8)'; c.fillRect(x + 6, h - bh * 0.45, bw - 12, bh * 0.22); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x + 7, h - bh * 0.62, 3, bh * 0.6); }
        else { c.fillRect(x + 1, h - bh, bw - 2, bh); c.fillStyle = kind === 'books' ? 'rgba(230,200,120,.7)' : 'rgba(255,255,255,.7)'; c.fillRect(x + 3, h - bh * 0.8, bw - 6, kind === 'books' ? 3 : bh * 0.25); c.fillRect(x + 3, h - bh * 0.2, bw - 6, 3); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + bw - 5, h - bh, 4, bh); }
        x += bw;
      }
    });
  }
  screen(kind = 'tv') {
    return this.cell('screen' + kind, 256, 160, (c, w, h, r) => {
      if (kind === 'vitals') { c.fillStyle = '#050a0a'; c.fillRect(0, 0, w, h); ['#40ff80', '#40c0ff', '#ffd040'].forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); for (let x = 0; x < 170; x += 4) c.lineTo(x + 8, 30 + i * 50 + (x % 56 === 28 ? -22 : x % 56 === 32 ? 14 : Math.sin(x * 0.2) * 3)); c.stroke(); text(c, ['72', '98', '120'], 215, 30 + i * 50, 30, col); }); }
      else if (kind === 'slots') { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#400860'); g.addColorStop(1, '#c01860'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) { c.fillStyle = '#fff8e0'; c.fillRect(24 + i * 72, 30, 64, 100); text(c, ['7', '7', '$'][i], 56 + i * 72, 82, 70, ['#d01010', '#d01010', '#c08000'][i], { w: 900 }); } }
      else if (kind === 'pc') { c.fillStyle = '#d8e4f0'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a5a9a'; c.fillRect(0, 0, w, 18); c.fillStyle = '#8aa0b8'; for (let i = 0; i < 9; i++) c.fillRect(14, 30 + i * 13, 80 + r() * 140, 6); }
      else { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1a4a9a'); g.addColorStop(1, '#e06a3a'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.arc(170, 70, 50, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, 125, w, 22); }
    });
  }

  // ---- decals and contact shadows (alpha blended, separate small sheet)
  get soft() {
    if (this._soft) return this._soft;
    const S = 512, cv = canvas(S, S), c = cv.getContext('2d'), r = random(5), cell = (i, f) => { c.save(); c.translate((i % 4) * 128 + 64, (i >> 2) * 128 + 64); f(); c.restore(); };
    const rad = (R, stops) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, R); stops.forEach(([o, col]) => g.addColorStop(o, col)); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); };
    cell(0, () => rad(62, [[0, 'rgba(0,0,0,1)'], [0.5, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]));
    cell(1, () => { for (let i = 0; i < 24; i++) { c.fillStyle = 'rgba(0,0,0,.07)'; const m = 4 + i * 1.6; c.fillRect(-64 + m, -64 + m, 128 - 2 * m, 128 - 2 * m); } });
    cell(2, () => { for (let i = 0; i < 14; i++) { c.save(); c.translate((r() - 0.5) * 50, (r() - 0.5) * 50); rad(14 + r() * 22, [[0, 'rgba(60,40,20,.35)'], [1, 'rgba(60,40,20,0)']]); c.restore(); } });
    cell(3, () => { c.fillStyle = 'rgba(90,20,20,.55)'; c.beginPath(); for (let i = 0; i <= 20; i++) { const a = i / 20 * 6.283, R = 30 + r() * 18; c.lineTo(Math.cos(a) * R, Math.sin(a) * R); } c.fill(); });
    cell(4, () => { c.strokeStyle = 'rgba(20,18,16,.7)'; c.lineWidth = 2; const br = (x, y, a, l, d) => { c.beginPath(); c.moveTo(x, y); for (let i = 0; i < l; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 7; y += Math.sin(a) * 7; c.lineTo(x, y); if (d < 2 && r() < 0.2) { c.stroke(); br(x, y, a + 1, l / 2, d + 1); c.beginPath(); c.moveTo(x, y); } } c.stroke(); }; br(-50, 0, 0, 13, 0); });
    cell(5, () => { for (const x of [-30, 30]) { const g = c.createLinearGradient(0, -64, 0, 64); g.addColorStop(0, 'rgba(10,10,10,0)'); g.addColorStop(0.3, 'rgba(10,10,10,.6)'); g.addColorStop(1, 'rgba(10,10,10,0)'); c.fillStyle = g; c.fillRect(x - 9, -64, 18, 128); } });
    cell(6, () => { const g = c.createLinearGradient(0, -64, 0, 64); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); });
    cell(7, () => { for (let i = 0; i < 30; i++) { c.strokeStyle = `rgba(30,25,20,${0.1 + r() * 0.2})`; c.lineWidth = 1 + r() * 3; c.beginPath(); const x = (r() - 0.5) * 90, y = (r() - 0.5) * 90; c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 10); c.stroke(); } });
    cell(8, () => { for (let i = 0; i < 16; i++) { const x = (r() - 0.5) * 110, g = c.createLinearGradient(0, -64, 0, 60); g.addColorStop(0, 'rgba(50,40,30,.35)'); g.addColorStop(1, 'rgba(50,40,30,0)'); c.fillStyle = g; c.fillRect(x, -64, 3 + r() * 8, 60 + r() * 60); } });
    cell(9, () => rad(60, [[0, 'rgba(10,8,6,.85)'], [0.6, 'rgba(20,15,10,.5)'], [1, 'rgba(20,15,10,0)']]));
    cell(10, () => { c.fillStyle = 'rgba(240,240,230,.85)'; c.fillRect(-60, -60, 120, 120); c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 200; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.5})`; c.fillRect((r() - 0.5) * 120, (r() - 0.5) * 120, 4, 3); } });
    cell(11, () => { c.fillStyle = 'rgba(30,30,32,.9)'; c.beginPath(); c.arc(0, 0, 56, 0, 7); c.fill(); c.strokeStyle = 'rgba(120,120,120,.6)'; c.lineWidth = 4; for (let i = -40; i <= 40; i += 14) { c.beginPath(); c.moveTo(i, -36); c.lineTo(i, 36); c.stroke(); } });
    cell(12, () => rad(62, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.45)'], [0.6, 'rgba(255,255,255,.1)'], [1, 'rgba(255,255,255,0)']]));
    cell(13, () => { const g = c.createLinearGradient(0, -64, 0, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); });
    cell(14, () => { const g = c.createLinearGradient(-64, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); c.globalCompositeOperation = 'destination-in'; const f = c.createLinearGradient(0, -64, 0, 64); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.2, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.fillRect(-64, -64, 128, 128); });
    cell(15, () => { // grime rising from the foot of a wall
      const g = c.createLinearGradient(0, 64, 0, -64); g.addColorStop(0, 'rgba(20,16,12,.9)'); g.addColorStop(0.4, 'rgba(20,16,12,.35)'); g.addColorStop(1, 'rgba(20,16,12,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128);
      c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.3})`; c.fillRect((r() - 0.5) * 128, -64, 4 + r() * 14, 128); }
    });
    const t = canvasTex(cv);
    const mat = new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const gm = new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.mats.push(mat, gm); this.softTex = t;
    return (this._soft = { h: { mat, col: [1, 1, 1, 1], uvs: 1, key: 'soft', noShadow: true }, g: { mat: gm, col: [1, 1, 1, 1], uvs: 1, key: 'halo', noShadow: true }, uv: i => { const x = (i % 4) / 4, y = 1 - ((i >> 2) + 1) / 4; return [x + 0.004, y + 0.004, x + 0.246, y + 0.246]; } });
  }
  stamp(i, x, y, z, w, d, ry, a, rx = -Math.PI / 2) { const s = this.soft; this.k.put({ ...s.h, col: [1, 1, 1, a] }, UNIT, x, y, z, ry, [w, d, 1], rx, 0, s.uv(i)); }
  blob(k, x, y, z, w, d, a, ry) { this.stamp(1, x, y, z, w * 1.35 + 0.25, d * 1.35 + 0.25, ry, a); }
  // Additive pool of light. i: 12 round, 13 wash from the top edge, 14 streak.
  halo(x, y, z, w, d, color, k = 1, ry = 0, rx = -Math.PI / 2, i = 12) { if (this.k.lite) return; const c = new THREE.Color(color), s = this.soft; this.k.put({ ...s.g, col: [c.r * k, c.g * k, c.b * k, 1] }, UNIT, x, y, z, ry, [w, d, 1], rx, 0, s.uv(i)); }
}
const UNIT = { p: new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), n: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), i: new Uint32Array([0, 1, 2, 0, 2, 3]) };
