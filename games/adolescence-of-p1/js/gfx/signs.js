// Per-set canvas atlas for signs, printouts, posters, screens and maps.
import { canvasTex, freeCanvas } from './assets.js';
import { signMat } from './materials.js';
import { rng } from '../../core/util.js';
import { WORLD } from './maps.js';

const SANS = 'Barlow, "Helvetica Neue", Arial, sans-serif';
const SERIF = 'Fraunces, Georgia, serif';
const MONO = '"Courier Prime", "Courier New", monospace';

export class Atlas {
  constructor(size = 2048, seed = 1) {
    this.S = size; this.x = 0; this.y = 0; this.row = 0; this.r = rng(seed); this.cache = new Map();
    this.tex = canvasTex(size, size, (x) => { this.c = x; });
    this.tex.flipY = false; // top row first, like every other texture
    this.mat = signMat(this.tex); this.addMat = signMat(this.tex, { add: true }); this.cutMat = signMat(this.tex, { cut: true });
  }
  // returns uv [u0,v0,u1,v1]
  cell(key, w, h, draw) {
    if (this.cache.has(key)) return this.cache.get(key);
    const pad = 4, k = this.S / 2048, cw = Math.ceil(w * k), ch = Math.ceil(h * k);
    if (this.x + cw + pad > this.S) { this.x = 0; this.y += this.row; this.row = 0; }
    if (this.y + ch + pad > this.S) { console.warn('sign atlas full'); return [0, 0, 0.001, 0.001]; }
    const x = this.x + 2, y = this.y + 2; this.x += cw + pad; this.row = Math.max(this.row, ch + pad);
    const c = this.c; c.save(); c.beginPath(); c.rect(x, y, cw, ch); c.clip(); c.translate(x, y); c.scale(k, k); draw(c, w, h, this.r); c.restore();
    this.tex.needsUpdate = true;
    const uv = [(x + 1) / this.S, (y + 1) / this.S, (x + cw - 1) / this.S, (y + ch - 1) / this.S];
    this.cache.set(key, uv); return uv;
  }
  dispose() { freeCanvas(this.tex); this.mat.dispose(); this.addMat.dispose(); this.cutMat.dispose(); }

  fit(c, text, w, h, font = SANS, weight = 'bold') {
    let s = h * 0.8; c.font = `${weight} ${s}px ${font}`; const m = c.measureText(text).width;
    if (m > w) { s *= w / m; c.font = `${weight} ${s}px ${font}`; } return s;
  }
  plate(text, fg = '#f0e8d8', bg = '#3a2a20', { sub = '', font = SANS, w = 384, h = 96, edge = true } = {}) {
    return this.cell(`p${text}${fg}${bg}${sub}${w}`, w, h, c => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (edge) { c.strokeStyle = fg; c.lineWidth = 3; c.strokeRect(7, 7, w - 14, h - 14); }
      if (sub) { this.fit(c, text, w - 36, h * 0.55, font); c.fillText(text, w / 2, h * 0.4); this.fit(c, sub, w - 44, h * 0.26, font, '500'); c.fillText(sub, w / 2, h * 0.76); }
      else { this.fit(c, text, w - 36, h - 26, font); c.fillText(text, w / 2, h / 2 + 2); }
    });
  }
  neon(text, color = '#ff5040', font = SERIF) {
    const w = Math.min(640, Math.max(200, text.length * 46)), h = 112;
    return this.cell(`n${text}${color}`, w, h, c => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; this.fit(c, text, w - 40, h - 30, font, 'italic 600');
      for (const [col, blur, lw] of [[color, 18, 6], [color, 8, 4], ['#fff4e8', 2, 1.5]]) { c.shadowColor = color; c.shadowBlur = blur; c.strokeStyle = col; c.lineWidth = lw; c.strokeText(text, w / 2, h / 2); }
    });
  }
  crt(i = 0, color = '#60ff90') {
    return this.cell(`c${i}${color}`, 192, 144, (c, w, h, r) => {
      c.fillStyle = '#030a06'; c.fillRect(0, 0, w, h); c.fillStyle = color; c.shadowColor = color; c.shadowBlur = 4;
      for (let y = 12; y < h - 14; y += 12) { let x = 12; const n = r.int(1, 6); if (r() < 0.15) continue; for (let k = 0; k < n && x < w - 30; k++) { const l = r.range(8, 40); c.fillRect(x, y, l, 5); x += l + 7; } }
      c.shadowBlur = 0; c.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
    });
  }
  printout(i = 0) {
    return this.cell(`o${i}`, 192, 144, (c, w, h, r) => {
      c.fillStyle = '#ece8dc'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 24) { c.fillStyle = '#c8dcc4'; c.fillRect(12, y, w - 24, 12); }
      c.fillStyle = '#888'; for (let y = 6; y < h; y += 12) { c.fillRect(4, y, 3, 3); c.fillRect(w - 7, y, 3, 3); }
      c.fillStyle = '#3a3a44'; for (let y = 4; y < h - 4; y += 6) { let x = 18; while (x < w - 40 && r() < 0.9) { const l = r.range(6, 26); c.fillRect(x, y, l, 2); x += l + 5; } }
      if (i % 2) { c.strokeStyle = '#c02020'; c.lineWidth = 2; c.beginPath(); c.ellipse(80, 60, 50, 9, 0, 0, 7); c.stroke(); }
    });
  }
  notice(i = 0) {
    return this.cell(`k${i}`, 256, 192, (c, w, h, r) => {
      c.fillStyle = '#9a7448'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 400; k++) { c.fillStyle = r() < 0.5 ? '#86643c' : '#a88458'; c.fillRect(r() * w, r() * h, 2, 2); }
      for (let k = 0; k < 11; k++) {
        c.save(); c.translate(r.range(30, w - 30), r.range(30, h - 30)); c.rotate(r.range(-0.15, 0.15));
        c.fillStyle = r.pick(['#eee8d8', '#f0e0a0', '#c8dce8', '#f0c8c0', '#eee8d8']); c.fillRect(-22, -28, 44, 56);
        c.fillStyle = '#555'; for (let y = -20; y < 22; y += 6) c.fillRect(-16, y, r.range(14, 32), 2);
        c.fillStyle = '#c02020'; c.fillRect(-2, -27, 4, 4); c.restore();
      }
    });
  }
  chalk(i = 0) {
    return this.cell(`h${i}`, 384, 192, (c, w, h, r) => {
      c.fillStyle = '#26382e'; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.04)'; for (let k = 0; k < 20; k++) c.fillRect(r() * w, r() * h, 80, 30);
      c.fillStyle = 'rgba(240,240,230,.8)'; c.font = 'italic 20px Georgia, serif';
      const G = ['∂B/∂t = −∇×E', 'T → 10⁻⁶ K', 'ψ(x) = Σ aₙ φₙ', 'Mn·Co lattice', '∫ H·dl = I', 'k = 2π/λ', 'N ≈ 4×10⁹', 'η = 0.87'];
      for (let k = 0; k < 6; k++) c.fillText(G[(k + i * 3) % 8], 16 + (k % 2) * 120 + r() * 10, 34 + Math.floor(k / 2) * 56 + r() * 10);
      c.strokeStyle = 'rgba(240,240,230,.75)'; c.lineWidth = 2; c.strokeRect(270, 40, 90, 90); c.beginPath(); c.moveTo(270, 40); c.lineTo(300, 20); c.lineTo(375, 20); c.lineTo(360, 40); c.moveTo(375, 20); c.lineTo(375, 105); c.lineTo(360, 130); c.stroke();
    });
  }
  poster(i = 0) {
    return this.cell(`s${i}`, 192, 256, (c, w, h, r) => {
      const P = [['#e8d8b0', '#d8602a', '#e8a030', '#6a3a20'], ['#1c2440', '#e85a8a', '#f0c040', '#40a0c0'], ['#f0e4c8', '#5a7a3a', '#c8a040', '#8a4a2a'], ['#2a1a30', '#f08030', '#c040a0', '#f0e0a0']][i % 4];
      c.fillStyle = P[0]; c.fillRect(0, 0, w, h);
      if (i % 2 === 0) { for (let k = 0; k < 6; k++) { c.fillStyle = P[1 + k % 3]; c.beginPath(); c.arc(w / 2, 170, 120 - k * 20, Math.PI, 0); c.fill(); } c.fillStyle = P[0]; c.fillRect(0, 170, w, 90); }
      else { c.fillStyle = P[1]; c.beginPath(); c.arc(w / 2, 100, 60, 0, 7); c.fill(); for (let k = 0; k < 5; k++) { c.fillStyle = P[2 + k % 2]; c.fillRect(20, 100 + k * 14, w - 40, 6); } }
      c.fillStyle = P[3]; c.textAlign = 'center'; const t = ['SUNSHINE', 'MOONRISE', 'HARVEST', 'STARFALL'][i % 4]; this.fit(c, t, w - 30, 40, SERIF); c.fillText(t, w / 2, 220);
    });
  }
  painting(i = 0) {
    return this.cell(`a${i}`, 256, 192, (c, w, h, r) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, ['#6a88a8', '#c89060', '#8090a0'][i % 3]); g.addColorStop(0.6, '#e0d0b0'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) { c.fillStyle = ['#7a8a80', '#5a6a50', '#4a5a38', '#3a4028'][k]; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, 90 + k * 24 + Math.sin(x * 0.03 + k * 2 + i) * 12 + r() * 4); c.lineTo(w, h); c.fill(); }
    });
  }
  diploma() {
    return this.cell('dip', 160, 128, (c, w, h) => { c.fillStyle = '#eee6d0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6a5a40'; c.lineWidth = 2; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#444'; for (let y = 30; y < 80; y += 12) c.fillRect(35 + (y % 5) * 3, y, 90 - (y % 5) * 6, 3); c.fillStyle = '#b08a30'; c.beginPath(); c.arc(w / 2, 98, 11, 0, 7); c.fill(); });
  }
  menu() {
    return this.cell('menu', 384, 192, (c, w, h) => {
      c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, w, h); c.fillStyle = '#b8302a'; c.fillRect(0, 0, w, 44); c.fillStyle = '#fff'; c.textAlign = 'center'; this.fit(c, "KIM'S DAIRY FREEZE", w - 30, 40, SERIF); c.fillText("KIM'S DAIRY FREEZE", w / 2, 34);
      c.fillStyle = '#3a2a20'; c.font = `bold 20px ${MONO}`;
      [['Hamburger', '.65'], ['Cheeseburger', '.80'], ['French fries', '.35'], ['Milkshake', '.45'], ['Hot fudge sundae', '2.00']].forEach(([a, b], i) => { c.textAlign = 'left'; c.fillText(a, 24, 74 + i * 26); c.textAlign = 'right'; c.fillText(b, w - 24, 74 + i * 26); });
    });
  }
  clock() {
    return this.cell('clk', 128, 128, c => {
      c.fillStyle = '#222'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#f0ece0'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.fillStyle = '#222';
      for (let i = 0; i < 12; i++) { c.save(); c.translate(64, 64); c.rotate(i / 12 * 6.283); c.fillRect(-2, -54, 4, 10); c.restore(); }
      c.save(); c.translate(64, 64); c.fillRect(-2, -46, 4, 46); c.rotate(2.1); c.fillRect(-3, -30, 6, 30); c.restore();
    });
  }
  rug(i = 0) {
    return this.cell(`r${i}`, 256, 320, (c, w, h) => {
      const P = [['#7a2a20', '#c8a060', '#2a3048'], ['#8a5a2a', '#d8a040', '#5a3a20'], ['#2a3a58', '#b8a070', '#6a2a2a']][i % 3];
      for (let k = 0; k < 7; k++) { c.fillStyle = P[k % 3]; c.fillRect(k * 14, k * 14, w - k * 28, h - k * 28); }
      c.fillStyle = P[1]; c.beginPath(); c.ellipse(w / 2, h / 2, 30, 50, 0, 0, 7); c.fill();
    });
  }
  world() {
    return this.cell('world', 1024, 448, (c, w, h, r) => {
      c.fillStyle = '#0a1626'; c.fillRect(0, 0, w, h);
      const X = lon => (lon + 180) / 360 * w, Y = lat => (80 - lat) / 140 * h;
      c.strokeStyle = 'rgba(80,140,200,.18)'; c.lineWidth = 1;
      for (let l = -180; l <= 180; l += 20) { c.beginPath(); c.moveTo(X(l), 0); c.lineTo(X(l), h); c.stroke(); }
      for (let l = -60; l <= 80; l += 20) { c.beginPath(); c.moveTo(0, Y(l)); c.lineTo(w, Y(l)); c.stroke(); }
      for (const p of WORLD) { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(X(p[i]), Y(p[i + 1])); c.closePath(); c.fillStyle = '#1c3a52'; c.fill(); c.strokeStyle = '#6ab0e0'; c.lineWidth = 1.5; c.stroke(); }
      for (let i = 0; i < 40; i++) { const p = r.pick(WORLD), k = r.int(0, p.length / 2 - 1) * 2; c.fillStyle = i % 3 ? '#ffb040' : '#ff4030'; c.shadowColor = c.fillStyle; c.shadowBlur = 8; c.beginPath(); c.arc(X(p[k]), Y(p[k + 1]), 3.5, 0, 7); c.fill(); }
    });
  }
  blinds(sky = '#c8d4e0', low = '#8a98a8') {
    return this.cell(`bl${sky}${low}`, 256, 192, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, sky); g.addColorStop(1, low); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(40,34,28,.55)'; for (let y = 0; y < h; y += 10) c.fillRect(0, y, w, 4);
      c.fillStyle = 'rgba(40,34,28,.7)'; c.fillRect(60, 0, 2, h); c.fillRect(w - 62, 0, 2, h);
    });
  }
  books(i = 0) {
    return this.cell(`bk${i}`, 256, 96, (c, w, h, r) => { c.fillStyle = '#1a120c'; c.fillRect(0, 0, w, h); for (let x = 0; x < w;) { const t = r.range(8, 20), bh = r.range(60, 92); c.fillStyle = r.pick(['#6a2420', '#2a3440', '#8a6a40', '#34402c', '#a89a78', '#b06a2a', '#3a5a8a']); c.fillRect(x, h - bh, t - 1, bh); c.fillStyle = 'rgba(255,240,200,.5)'; c.fillRect(x + 2, h - bh + 10, t - 5, 3); x += t; } });
  }
  fence() {
    return this.cell('fence', 256, 256, (c, w, h) => { c.strokeStyle = '#9aa0a4'; c.lineWidth = 2.2; for (let i = -w; i < w * 2; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.moveTo(i, 0); c.lineTo(i - h, h); c.stroke(); } });
  }
  blob(col = '255,255,255') {
    return this.cell(`blob${col}`, 64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  }
}
