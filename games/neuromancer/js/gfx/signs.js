// Per-set canvas atlas for neon, posters, screens, rugs and paintings.
import { canvasTex, freeCanvas } from './assets.js';
import { signMat } from './materials.js';
import { rng } from '../../core/util.js';

const SANS = '"Helvetica Neue", Arial, "Noto Sans CJK JP", "Noto Sans JP", "Hiragino Sans", sans-serif';
const SERIF = 'Georgia, "Times New Roman", "Noto Serif CJK JP", serif';
const MONO = '"Courier New", monospace';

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
  // neon tube lettering on black
  neon(text, color = '#ff3070', { vert = false, frame = true, bg = '#000', font = SANS } = {}) {
    const chars = [...text], n = chars.length;
    const w = vert ? 96 : Math.min(512, Math.max(160, n * 44)), h = vert ? Math.min(512, n * 84 + 30) : 96;
    return this.cell(`n${text}${color}${vert}${frame}`, w, h, (c) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle';
      const draw = (col, blur, lw) => {
        c.shadowColor = color; c.shadowBlur = blur; c.fillStyle = col; c.strokeStyle = col; c.lineWidth = lw;
        if (frame) { c.beginPath(); c.roundRect ? c.roundRect(8, 8, w - 16, h - 16, 10) : c.rect(8, 8, w - 16, h - 16); c.stroke(); }
        if (vert) { const s = Math.min(70, (h - 30) / n); c.font = `bold ${s * 0.9}px ${font}`; chars.forEach((ch, i) => c.fillText(ch, w / 2, 15 + (i + 0.5) * ((h - 30) / n))); }
        else { this.fit(c, text, w - 40, h - 30, font); c.fillText(text, w / 2, h / 2 + 2); }
      };
      draw(color, 18, 6); draw(color, 8, 4); draw('#ffffff', 2, 1.5);
    });
  }
  // backlit box sign
  box(text, fg = '#fff', bg = '#b01818', { vert = false, sub = '', font = SANS, w = 384, h = 96 } = {}) {
    if (vert) { w = 96; h = Math.min(448, [...text].length * 84 + 20); }
    return this.cell(`b${text}${fg}${bg}${vert}${sub}`, w, h, (c) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.strokeStyle = fg; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12);
      if (vert) { const ch = [...text], s = (h - 20) / ch.length; c.font = `bold ${Math.min(72, s * 0.9)}px ${font}`; ch.forEach((t, i) => c.fillText(t, w / 2, 10 + (i + 0.5) * s)); }
      else if (sub) { this.fit(c, text, w - 30, h * 0.6, font); c.fillText(text, w / 2, h * 0.4); this.fit(c, sub, w - 40, h * 0.28, font, 'normal'); c.fillText(sub, w / 2, h * 0.78); }
      else { this.fit(c, text, w - 30, h - 24, font); c.fillText(text, w / 2, h / 2 + 2); }
    });
  }
  // terminal text
  screen(lines, color = '#50e0ff', { w = 256, h = 160, bg = '#02080c', key = '' } = {}) {
    return this.cell(`s${lines.join()}${color}${key}`, w, h, (c, W, H, r) => {
      c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = color; c.font = `bold ${Math.floor(H / 9)}px ${MONO}`; c.textBaseline = 'top';
      lines.forEach((l, i) => c.fillText(l, 10, 10 + i * (H / 8)));
      c.globalAlpha = 0.5; for (let i = lines.length; i < 7; i++) c.fillRect(10, 14 + i * (H / 8), (0.2 + r() * 0.7) * (W - 20), 4);
      c.globalAlpha = 0.25; c.fillStyle = '#000'; for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
    });
  }
  // abstract data display
  data(i, color = '#40c0ff') {
    return this.cell(`d${i}${color}`, 192, 128, (c, w, h, r) => {
      c.fillStyle = '#030608'; c.fillRect(0, 0, w, h); c.fillStyle = c.strokeStyle = color; c.lineWidth = 2;
      const k = i % 4;
      if (k === 0) { c.beginPath(); for (let x = 0; x <= w; x += 6) c.lineTo(x, h / 2 + Math.sin(x * 0.08 + i) * 25 * r()); c.stroke(); for (let y = 0; y < h; y += 16) { c.globalAlpha = 0.2; c.fillRect(0, y, w, 1); } }
      else if (k === 1) for (let x = 8; x < w - 8; x += 12) { const v = r() * (h - 20); c.globalAlpha = 0.5 + r() * 0.5; c.fillRect(x, h - 8 - v, 8, v); }
      else if (k === 2) { for (let j = 1; j < 4; j++) { c.beginPath(); c.arc(w / 2, h / 2, j * 18, 0, 7); c.stroke(); } c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + 40, h / 2 - 30); c.stroke(); for (let j = 0; j < 8; j++) c.fillRect(w / 2 + r.range(-40, 40), h / 2 + r.range(-40, 40), 4, 4); }
      else for (let y = 8; y < h - 8; y += 10) for (let x = 8; x < w - 20; x += 24) if (r() < 0.7) { c.globalAlpha = 0.4 + r() * 0.6; c.fillRect(x, y, 6 + r() * 14, 5); }
    });
  }
  // arcade attract screen
  game(i) {
    return this.cell(`g${i}`, 128, 96, (c, w, h, r) => {
      c.fillStyle = ['#100820', '#081018', '#000', '#200808'][i % 4]; c.fillRect(0, 0, w, h);
      const hue = (i * 67) % 360;
      for (let j = 0; j < 40; j++) { c.fillStyle = `hsl(${(hue + r() * 120) % 360},90%,${40 + r() * 30}%)`; c.fillRect((r() * 16 | 0) * 8, (r() * 12 | 0) * 8, 8, 8); }
      c.fillStyle = '#fff'; c.font = `bold 12px ${MONO}`; c.fillText(['TANK WAR', 'CASTLE', 'INSERT', 'HI 99990'][i % 4], 8, 16);
    });
  }
  // advertising poster
  poster(i, title = '') {
    return this.cell(`p${i}${title}`, 160, 224, (c, w, h, r) => {
      const hue = (i * 83 + 20) % 360, g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, `hsl(${hue},70%,45%)`); g.addColorStop(1, `hsl(${(hue + 60) % 360},70%,12%)`); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = `hsla(${(hue + 180) % 360},90%,65%,0.8)`;
      const k = i % 3;
      if (k === 0) { c.beginPath(); c.arc(w / 2, h * 0.4, 50, 0, 7); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(w / 2, h * 0.38, 20, 0, 7); c.fill(); c.fillRect(w / 2 - 34, h * 0.5, 68, 60); }
      else if (k === 1) for (let j = 0; j < 7; j++) c.fillRect(0, 20 + j * 18, w * (0.3 + r() * 0.7), 8);
      else { c.beginPath(); c.moveTo(w / 2, 20); c.lineTo(w - 20, 150); c.lineTo(20, 150); c.fill(); }
      c.fillStyle = '#fff'; c.textAlign = 'center'; const t = title || ['SENSE/NET', 'ONO-SENDAI', 'HOSAKA', 'KIRIN', 'TALLY', 'BRAUN', 'SIMSTIM', 'JAL'][i % 8];
      this.fit(c, t, w - 16, 36); c.fillText(t, w / 2, h - 22);
    });
  }
  // shop window full of goods
  goods(i, warm = true) {
    return this.cell(`w${i}${warm}`, 256, 160, (c, w, h, r) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, warm ? '#e0b080' : '#a0b8d0'); g.addColorStop(0.5, warm ? '#6a4a30' : '#3a4a5a'); g.addColorStop(1, warm ? '#1a100a' : '#0c1018'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff8e8'; for (let x = 20; x < w; x += 70) c.fillRect(x, 6, 40, 4);
      const hue = r() * 360;
      for (let s = 0; s < 4; s++) {
        const y = 52 + s * 32; let x = 4;
        while (x < w - 8) { const bw = 4 + r() * 10, bh = 8 + r() * 16; c.fillStyle = `hsl(${(hue + r() * 90) % 360},${15 + r() * 30}%,${18 + r() * 30}%)`; c.fillRect(x, y - bh, bw, bh); x += bw + 1 + (r() < 0.1 ? 20 : r() * 2); }
        c.fillStyle = '#140e0a'; c.fillRect(0, y, w, 3);
      }
      c.fillStyle = 'rgba(10,8,6,0.75)'; c.fillRect(0, h - 14, w, 14); if (i % 2) { c.beginPath(); c.arc(w * 0.7, 80, 12, 0, 7); c.fill(); c.fillRect(w * 0.7 - 18, 94, 36, 70); }
      const v = c.createRadialGradient(w / 2, h / 3, 20, w / 2, h / 2, w * 0.6); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.7)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.08)'; c.beginPath(); c.moveTo(60, 0); c.lineTo(120, 0); c.lineTo(50, h); c.lineTo(-10, h); c.fill();
    });
  }
  rug(i) {
    const P = [['#5a1c18', '#232a3c', '#9a7a50', '#b8a888'], ['#232c40', '#6a2a20', '#9a7a50', '#b0a088'], ['#4e3620', '#2c3a2c', '#8a6a40', '#b8ac90'], ['#3a1a2c', '#6a4020', '#a08858', '#c0b098']][i % 4];
    return this.cell(`r${i}`, 256, 384, (c, w, h, r) => {
      c.fillStyle = P[0]; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) { c.strokeStyle = P[(k + 1) % 4]; c.lineWidth = k === 1 ? 14 : 4; c.strokeRect(10 + k * 10, 10 + k * 10, w - 20 - k * 20, h - 20 - k * 20); }
      c.fillStyle = P[3]; for (let x = 24; x < w - 20; x += 12) { c.fillRect(x, 18, 5, 5); c.fillRect(x, h - 23, 5, 5); } for (let y = 24; y < h - 20; y += 12) { c.fillRect(18, y, 5, 5); c.fillRect(w - 23, y, 5, 5); }
      c.globalAlpha = 0.6; for (let y = 56; y < h - 50; y += 10) for (let x = 56 + (y % 20 ? 5 : 0); x < w - 52; x += 10) { c.fillStyle = P[((x * 7 + y * 3) >> 3) % 3 + 1]; c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill(); } c.globalAlpha = 1;
      for (let k = 9; k > 0; k--) { c.fillStyle = P[k % 4 === 3 ? 0 : k % 4]; c.beginPath(); for (let j = 0; j <= 32; j++) { const a = j / 32 * 6.283, q = 1 + 0.12 * Math.cos(a * 8); c.lineTo(w / 2 + Math.cos(a) * k * 7 * q, h / 2 + Math.sin(a) * k * 11 * q); } c.fill(); }
      for (let k = 0; k < 4000; k++) { c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.2})` : `rgba(255,240,220,${r() * 0.06})`; c.fillRect(r() * w, r() * h, 3, 1.5); }
    });
  }
  // circuit-pattern carpet
  chip(bg = '#141a2c', fg = '#8a7040') {
    return this.cell(`chip${bg}`, 512, 512, (c, w, h, r) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = fg; c.lineWidth = 3;
      c.fillRect(w / 2 - 60, h / 2 - 60, 120, 120);
      for (let i = 0; i < 160; i++) {
        let x = w / 2 + r.range(-60, 60), y = h / 2 + r.range(-60, 60); c.beginPath(); c.moveTo(x, y);
        const a = Math.atan2(y - h / 2, x - w / 2);
        for (let k = 0; k < 4; k++) { const d = Math.round((a + r.range(-0.8, 0.8)) / (Math.PI / 4)) * (Math.PI / 4), l = 20 + r() * 50; x += Math.cos(d) * l; y += Math.sin(d) * l; c.lineTo(x, y); }
        c.stroke(); c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill();
      }
      c.fillStyle = bg; c.fillRect(w / 2 - 40, h / 2 - 40, 80, 80);
    });
  }
  art(i) {
    return this.cell(`a${i}`, 192, 160, (c, w, h, r) => {
      const k = i % 4;
      if (k === 0) { // old master landscape
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6a6040'); g.addColorStop(0.5, '#c8a868'); g.addColorStop(0.55, '#3a3020'); g.addColorStop(1, '#1a140c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (let j = 0; j < 60; j++) { c.fillStyle = `rgba(${30 + r() * 40},${25 + r() * 30},15,0.5)`; c.beginPath(); c.arc(r() * w, 70 + r() * 60, 5 + r() * 20, 0, 7); c.fill(); }
      } else if (k === 1) { // portrait
        c.fillStyle = '#1c1610'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a2a24'; c.beginPath(); c.ellipse(w / 2, h, 60, 60, 0, 0, 7); c.fill();
        const g = c.createRadialGradient(w / 2 - 6, 60, 2, w / 2, 66, 30); g.addColorStop(0, '#d8b088'); g.addColorStop(1, '#5a3a28'); c.fillStyle = g; c.beginPath(); c.ellipse(w / 2, 66, 20, 27, 0, 0, 7); c.fill();
        c.fillStyle = '#2a1a10'; c.fillRect(w / 2 - 11, 62, 6, 3); c.fillRect(w / 2 + 5, 62, 6, 3); c.fillStyle = '#d8d0c0'; c.fillRect(w / 2 - 24, 96, 48, 8);
      } else if (k === 2) { // kandinsky-ish
        c.fillStyle = '#d8ccb0'; c.fillRect(0, 0, w, h);
        for (let j = 0; j < 14; j++) { c.fillStyle = ['#b02020', '#204080', '#d0a020', '#111', '#3a7a50'][j % 5]; c.beginPath(); c.arc(r() * w, r() * h, 5 + r() * 25, 0, 7); c.fill(); }
        c.strokeStyle = '#111'; c.lineWidth = 2; for (let j = 0; j < 8; j++) { c.beginPath(); c.moveTo(r() * w, r() * h); c.lineTo(r() * w, r() * h); c.stroke(); }
      } else { // seascape
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#40506a'); g.addColorStop(0.5, '#a0a8a0'); g.addColorStop(0.52, '#2a4048'); g.addColorStop(1, '#10181c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = '#e0d8c0'; c.beginPath(); c.moveTo(90, 40); c.lineTo(110, 85); c.lineTo(85, 85); c.fill();
      }
      const v = c.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, 130); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
    });
  }
  // Duchamp-like diagram on glass
  largeGlass() {
    return this.cell('lg', 192, 320, (c, w, h) => {
      c.fillStyle = '#1a2024'; c.fillRect(0, 0, w, h); c.strokeStyle = '#b8a888'; c.fillStyle = '#8a6a48'; c.lineWidth = 2;
      c.fillRect(0, h / 2 - 3, w, 6);
      c.beginPath(); c.ellipse(110, 40, 70, 22, 0, 0, 7); c.fill(); c.fillRect(40, 50, 20, 80); c.beginPath(); c.arc(50, 60, 18, 0, 7); c.fill();
      for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(20 + i * 10, 250); c.lineTo(25 + i * 10, 200); c.lineTo(30 + i * 10, 250); c.stroke(); }
      for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(80 + i * 12, 200 + Math.sin(i / 2) * -15, 8, 0, 7); c.stroke(); }
      c.beginPath(); c.arc(50, 285, 18, 0, 7); c.stroke(); c.beginPath(); c.arc(110, 280, 14, 0, 7); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(140, 90); c.lineTo(140 + Math.cos(i) * 120, 90 + Math.sin(i * 1.7) * 160); c.stroke(); }
    });
  }
  // painted jungle for the Founders
  jungle() {
    return this.cell('jungle', 768, 768, (c, w, h, r) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#a8703a'); gr.addColorStop(0.3, '#d8a050'); gr.addColorStop(0.5, '#5a6a3a'); gr.addColorStop(1, '#0e1a10'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,220,140,0.5)'; c.beginPath(); c.arc(w * 0.5, h * 0.3, 70, 0, 7); c.fill();
      // layered naive foliage, far to near
      for (let l = 0; l < 5; l++) {
        const top = 200 + l * 110, s = 0.6 + l * 0.35;
        c.fillStyle = `hsl(${95 + l * 8},30%,${30 - l * 5}%)`; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 32) c.lineTo(x, top + 60 + Math.sin(x / w * 12.566 + l) * 30); c.lineTo(w, h); c.fill();
        for (let i = 0; i < 160; i++) {
          const x = r() * w, y = top + r() * 260; c.save(); c.translate(x, y); c.rotate((r() - 0.5) * 2.4); c.scale(s, s);
          c.fillStyle = `hsl(${85 + r() * 55},${28 + r() * 20}%,${34 - l * 5 + r() * 10}%)`;
          c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(14, -20, 0, -46); c.quadraticCurveTo(-14, -20, 0, 0); c.fill();
          c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -42); c.stroke(); c.restore();
        }
        if (l === 1) for (let i = 0; i < 5; i++) { const x = 60 + i * 160 + r() * 40; c.strokeStyle = '#4a3424'; c.lineWidth = 12; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + 30, 300, x + 10, 150); c.stroke();
          for (let f = 0; f < 9; f++) { c.save(); c.translate(x + 10, 150); c.rotate(-1.9 + f * 0.47); c.fillStyle = f % 2 ? '#2f5a2a' : '#3d6a30'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(30, -50, 10, -110); c.quadraticCurveTo(-6, -50, 0, 0); c.fill(); c.restore(); } }
      }
      for (let i = 0; i < 40; i++) { const x = r() * w, y = 330 + r() * 380; c.fillStyle = ['#c8402a', '#e0a830', '#c06090', '#e8e0c0'][i % 4]; for (let p = 0; p < 5; p++) { c.beginPath(); c.arc(x + Math.cos(p * 1.257) * 7, y + Math.sin(p * 1.257) * 7, 6, 0, 7); c.fill(); } c.fillStyle = '#f0d060'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
    });
  }
  // spray tags and welders' marks on transparent ground
  tags(i) {
    return this.cell(`t${i}`, 256, 128, (c, w, h, r) => {
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = ['#e03a2a', '#f0c020', '#30b050', '#f0f0f0', '#40a0e0'][(i + k * 2) % 5]; c.lineWidth = 4 + r() * 6; c.beginPath();
        let x = 20 + r() * 60, y = 30 + r() * 60; c.moveTo(x, y);
        for (let j = 0; j < 8; j++) { x += 10 + r() * 20; y = 20 + r() * 90; c.quadraticCurveTo(x - 10, y + r.range(-40, 40), x, y); }
        c.stroke();
      }
    });
  }
  // shoji paper
  shoji() {
    return this.cell('shoji', 128, 256, (c, w, h) => {
      c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a2a1c';
      for (let x = 0; x <= w; x += 32) c.fillRect(x - 2, 0, 4, h); for (let y = 0; y <= h; y += 42) c.fillRect(0, y - 2, w, 4);
    });
  }
  // shelves of books
  books(i = 0) {
    return this.cell(`bk${i}`, 256, 256, (c, w, h, r) => {
      c.fillStyle = '#120c08'; c.fillRect(0, 0, w, h);
      for (let s = 0; s < 5; s++) {
        let x = 2; const y = 48 + s * 51;
        while (x < w - 6) { const bw = 5 + r() * 9, bh = 30 + r() * 14; c.fillStyle = `hsl(${[0, 20, 30, 120, 220, 40][r.int(0, 5)]},${25 + r() * 30}%,${12 + r() * 22}%)`; c.fillRect(x, y - bh, bw - 1, bh); c.fillStyle = 'rgba(220,180,90,0.5)'; c.fillRect(x + 1, y - bh + 5, bw - 3, 2); c.fillRect(x + 1, y - 8, bw - 3, 2); x += bw; }
        c.fillStyle = '#3a2414'; c.fillRect(0, y, w, 4);
      }
    });
  }
  // back-bar bottles
  bottles() {
    return this.cell('bot', 512, 192, (c, w, h, r) => {
      c.fillStyle = '#1a120c'; c.fillRect(0, 0, w, h);
      for (let s = 0; s < 3; s++) {
        const y = 60 + s * 64; c.fillStyle = '#ffb060'; c.fillRect(0, y, w, 3);
        for (let x = 6; x < w - 14; x += 14 + r() * 6) { const bh = 28 + r() * 22; c.fillStyle = `hsl(${r() * 360},${40 + r() * 40}%,${25 + r() * 30}%)`; c.fillRect(x, y - bh * 0.65, 11, bh * 0.65); c.fillRect(x + 3.5, y - bh, 4, bh * 0.4); c.fillStyle = 'rgba(255,240,220,0.7)'; c.fillRect(x + 1, y - bh * 0.45, 9, 8); }
      }
    });
  }
  // noren curtain
  noren(text, bg = '#1c2a50') {
    return this.cell(`no${text}${bg}`, 256, 128, (c, w, h) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = '#eee'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const ch = [...text]; c.font = `bold 56px ${SERIF}`; ch.forEach((t, i) => c.fillText(t, (i + 0.5) * w / ch.length, h / 2));
      for (let i = 1; i < ch.length; i++) c.clearRect(i * w / ch.length - 2, 30, 4, h);
    });
  }
  // distant lit city band
  city(i = 0, tint = '#ffc080') {
    return this.cell(`city${i}${tint}`, 512, 256, (c, w, h, r) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      for (let y = 4; y < h; y += 8) { const on = r(); for (let x = 2; x < w; x += 6) if (r() < on * 0.6) { c.globalAlpha = 0.3 + r() * 0.7; c.fillStyle = r() < 0.8 ? tint : '#a0d0ff'; c.fillRect(x, y, 4, 4); } }
    });
  }
  // chain link
  fence() {
    return this.cell('fence', 256, 256, (c, w, h) => {
      c.strokeStyle = '#9aa0a4'; c.lineWidth = 2.2;
      for (let i = -w; i < w * 2; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.moveTo(i, 0); c.lineTo(i - h, h); c.stroke(); }
    });
  }
  // soft light pool / stain
  blob(col = '255,255,255') {
    return this.cell(`blob${col}`, 64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  }
  label(text, fg = '#e8e0c8', bg = '#201810', font = SERIF) { return this.box(text, fg, bg, { font }); }
}
