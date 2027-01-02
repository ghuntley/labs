// Per-set canvas atlas for signs, screens, photographs and boards.
import { canvasTex, freeCanvas } from './assets.js';
import { signMat } from './materials.js';
import { rng } from '../../core/util.js';

const SANS = '"Helvetica Neue", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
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
  // a snapshot: sky, ground and a few soft figures
  photo(i, { n = 2, gray = false, land = false } = {}) {
    return this.cell(`ph${i}${n}${gray}${land}`, 160, 120, (c, w, h, r) => {
      const sky = [['#6a90c0', '#e8d8c0'], ['#c87a50', '#f0c890'], ['#8098a8', '#d0d8d8'], ['#4a6a90', '#a8c0d0']][i % 4];
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, sky[0]); g.addColorStop(0.6, sky[1]); g.addColorStop(0.62, ['#4a6a3a', '#3a5a6a', '#8a7a60', '#5a6a50'][i % 4]); g.addColorStop(1, '#2a2a20'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(60,70,80,0.6)'; c.beginPath(); c.moveTo(0, 75); for (let x = 0; x <= w; x += 20) c.lineTo(x, 50 + r() * 25); c.lineTo(w, 76); c.fill();
      if (!land) for (let k = 0; k < n; k++) {
        const x = w / 2 + (k - (n - 1) / 2) * 36 + r.range(-4, 4), s = k === 2 ? 0.7 : 1, y = h - 70 * s;
        c.fillStyle = ['#8a3a30', '#2a4a7a', '#c8a040', '#3a6a5a'][(i + k) % 4]; c.beginPath(); c.ellipse(x, h, 18 * s, 44 * s, 0, 0, 7); c.fill();
        c.fillStyle = '#d8a888'; c.beginPath(); c.ellipse(x, y + 12, 11 * s, 14 * s, 0, 0, 7); c.fill();
        c.fillStyle = ['#3a2418', '#8a4020', '#a0a0a0'][(i + k) % 3]; c.beginPath(); c.ellipse(x, y + 4, 12 * s, 8 * s, 0, 3.1, 6.3); c.fill();
      }
      if (gray) { c.globalCompositeOperation = 'saturation'; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over'; }
      c.fillStyle = 'rgba(255,230,190,0.12)'; c.fillRect(0, 0, w, h); c.strokeStyle = '#eee'; c.lineWidth = 10; c.strokeRect(0, 0, w, h);
    });
  }
  // MRI slices
  scan(i = 0) {
    return this.cell(`sc${i}`, 256, 192, (c, w, h, r) => {
      c.fillStyle = '#050608'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 6; k++) {
        const x = 43 + (k % 3) * 85, y = 48 + Math.floor(k / 3) * 96, s = 0.7 + (k % 3) * 0.15;
        c.fillStyle = '#c8c8c8'; c.beginPath(); c.ellipse(x, y, 30 * s, 38 * s, 0, 0, 7); c.fill(); c.fillStyle = '#6a6a6a'; c.beginPath(); c.ellipse(x, y, 26 * s, 34 * s, 0, 0, 7); c.fill();
        c.strokeStyle = '#2a2a2a'; c.lineWidth = 2; for (let j = 0; j < 26; j++) { const a = r() * 6.28, d = r() * 22 * s; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 1.3, 3 + r() * 4, 0, 3); c.stroke(); }
        c.fillStyle = '#111'; c.beginPath(); c.ellipse(x - 5, y, 3 + i, 10, 0.2, 0, 7); c.ellipse(x + 5, y, 3 + i, 10, -0.2, 0, 7); c.fill();
        if (i) { c.fillStyle = 'rgba(255,140,40,0.8)'; c.beginPath(); c.arc(x + 10, y + 6, 6, 0, 7); c.fill(); }
      }
    });
  }
  // firing neurons
  neurons(col = '#ffc860') {
    return this.cell(`neu${col}`, 512, 288, (c, w, h, r) => {
      c.fillStyle = '#02040a'; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 8;
      const P = []; for (let k = 0; k < 260; k++) { const a = r() * 6.28, d = Math.sqrt(r()); P.push([w / 2 + Math.cos(a) * d * 170, h / 2 + Math.sin(a) * d * 115]); }
      c.lineWidth = 1; for (const p of P) for (const q of P) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > 0 && d < 26) { c.globalAlpha = 0.25; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); } }
      for (const p of P) { c.globalAlpha = 0.4 + r() * 0.6; c.beginPath(); c.arc(p[0], p[1], 1 + r() * 2.5, 0, 7); c.fill(); }
    });
  }
  // chalkboard of forking timelines
  chalk(text = '') {
    return this.cell(`ch${text}`, 512, 288, (c, w, h, r) => {
      c.fillStyle = '#1e2a26'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 30; k++) { c.fillStyle = 'rgba(255,255,255,0.03)'; c.beginPath(); c.ellipse(r() * w, r() * h, 60, 20, r(), 0, 7); c.fill(); }
      c.strokeStyle = c.fillStyle = 'rgba(235,235,225,0.85)'; c.lineWidth = 2.5;
      const fork = (x, y, a, l, d) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); if (d) { fork(X, Y, a - 0.35, l * 0.8, d - 1); fork(X, Y, a + 0.3, l * 0.8, d - 1); } };
      fork(30, 170, 0, 80, 4);
      for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(400, 170, 70 - k * 12, 22 - k * 3, 0, 0, 7); c.stroke(); }
      c.font = `italic 22px ${SERIF}`; c.fillText(text || 'r = √(Δt · ψ)', 30, 40);
      c.font = `italic 18px ${SERIF}`; ['∂ψ/∂t = −iĤψ', 'Σ(m) → t₀', '∫ e^(iS) dt', 't_a − t_b = ?'].forEach((t, k) => c.fillText(t, 30 + k * 120, 270));
    });
  }
  // investigation board
  board(i = 0, title = '') {
    return this.cell(`bd${i}${title}`, 512, 320, (c, w, h, r) => {
      c.fillStyle = i % 2 ? '#e8e8e4' : '#8a6a48'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 1500; k++) { c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(r() * w, r() * h, 2, 2); }
      const P = [];
      for (let k = 0; k < 14; k++) {
        const x = 50 + (k % 5) * 100 + r.range(-15, 15), y = 80 + Math.floor(k / 5) * 90 + r.range(-10, 10); P.push([x, y]);
        c.save(); c.translate(x, y); c.rotate(r.range(-0.1, 0.1)); c.fillStyle = k % 4 === 3 ? '#f0e080' : '#f4f2ea'; c.fillRect(-32, -30, 64, 60);
        if (k % 3 === 0) { c.fillStyle = '#556'; c.fillRect(-26, -24, 52, 36); c.fillStyle = '#c8a890'; c.beginPath(); c.arc(0, -8, 9, 0, 7); c.fill(); }
        else { c.fillStyle = '#667'; for (let j = 0; j < 7; j++) c.fillRect(-26, -22 + j * 7, 20 + r() * 32, 2); }
        c.restore();
      }
      c.strokeStyle = '#c01818'; c.lineWidth = 2; c.beginPath(); for (const p of P) { c.moveTo(...P[7]); if (r() < 0.6) c.lineTo(...p); } c.stroke();
      if (title) { c.fillStyle = i % 2 ? '#203080' : '#fff'; c.font = `bold 26px ${SANS}`; c.fillText(title, 20, 34); }
    });
  }
  // news broadcast
  news(text = 'BREAKING NEWS') {
    return this.cell(`nw${text}`, 384, 216, (c, w, h, r) => {
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#10244a'); g.addColorStop(1, '#3a5a8a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(120,170,255,0.25)'; for (let k = 0; k < 40; k++) c.fillRect(r() * w, r() * 150, 14, 10);
      c.fillStyle = '#1a1c24'; c.beginPath(); c.ellipse(120, 190, 60, 70, 0, 0, 7); c.fill(); c.fillStyle = '#c89878'; c.beginPath(); c.ellipse(120, 90, 24, 30, 0, 0, 7); c.fill(); c.fillStyle = '#2a2018'; c.beginPath(); c.ellipse(120, 72, 26, 16, 0, 3.1, 6.3); c.fill();
      c.fillStyle = '#c01010'; c.fillRect(0, 160, w, 30); c.fillStyle = '#fff'; c.font = `bold 20px ${SANS}`; c.fillText(text, 12, 182); c.fillStyle = '#eee'; c.fillRect(0, 190, w, 18);
    });
  }
  ballgame() {
    return this.cell('ball', 256, 192, (c, w, h) => {
      c.fillStyle = '#2a6a2a'; c.fillRect(0, 0, w, h); c.fillStyle = '#334'; c.fillRect(0, 0, w, 50); c.fillStyle = '#a87848'; c.beginPath(); c.moveTo(128, 60); c.lineTo(220, 120); c.lineTo(128, 180); c.lineTo(36, 120); c.fill();
      c.fillStyle = '#3a7a3a'; c.beginPath(); c.moveTo(128, 80); c.lineTo(190, 120); c.lineTo(128, 160); c.lineTo(66, 120); c.fill(); c.fillStyle = '#fff'; c.fillRect(10, 10, 80, 18); c.fillRect(124, 116, 8, 14);
    });
  }
  chart(i = 0) {
    return this.cell(`ct${i}`, 192, 128, (c, w, h, r) => {
      c.fillStyle = '#f0f0ea'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ccc'; for (let y = 20; y < h; y += 20) { c.beginPath(); c.moveTo(10, y); c.lineTo(w - 10, y); c.stroke(); }
      if (i % 2) { c.fillStyle = '#333'; c.font = `12px ${MONO}`; for (let y = 20; y < h - 6; y += 14) c.fillText(Array.from({ length: 6 }, () => String(r.int(1, 59)).padStart(2, '0')).join(' '), 20, y); c.strokeStyle = '#d00'; c.lineWidth = 2; c.beginPath(); c.ellipse(80, 58, 66, 9, 0, 0, 7); c.stroke(); }
      else { c.strokeStyle = '#1a5a2a'; c.lineWidth = 2; c.beginPath(); let y = 100; for (let x = 10; x < w - 10; x += 8) { y -= r.range(-6, 12); c.lineTo(x, y); } c.stroke(); }
    });
  }
  clock(hh = 10, mm = 15) {
    return this.cell(`ck${hh}${mm}`, 128, 128, (c) => {
      c.fillStyle = '#f2eee4'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 5; c.stroke();
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; c.beginPath(); c.moveTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48); c.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); c.lineWidth = 3; c.stroke(); }
      const hand = (a, l, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.sin(a) * l, 64 - Math.cos(a) * l); c.stroke(); };
      hand((hh % 12 + mm / 60) / 12 * 6.283, 30, 6); hand(mm / 60 * 6.283, 44, 4);
    });
  }
  digital(t, col = '#ff3020') { return this.cell(`dg${t}${col}`, 192, 80, (c, w, h) => { c.fillStyle = '#080404'; c.fillRect(0, 0, w, h); c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; this.fit(c, t, w - 20, h - 10, MONO); c.fillText(t, w / 2, h / 2 + 3); }); }
  // handwriting on nothing, for glass
  scrawl(text) { return this.cell(`sw${text}`, 512, 128, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; this.fit(c, text, w - 30, 60, SERIF, 'italic'); c.fillText(text, w / 2, h / 2); }); }
  // a view through a window
  view(kind) {
    const V = { dawn: ['#3a4a7a', '#e8a080', '#2a2a34'], day: ['#6a9ad0', '#d8e4ec', '#5a6a50'], night: ['#060a14', '#1a2238', '#05060a'], dusk: ['#2a3050', '#e08850', '#1a1820'], peaks: ['#4a6aa0', '#c8d4e0', '#4a5a48'], snow: ['#8a98a8', '#d8dce0', '#c8ccd0'], sea: ['#7a90a8', '#c8d0d4', '#3a5060'], city: ['#0a0e1a', '#3a3040', '#0a0a10'], red: ['#3a1a14', '#e06030', '#1a0c08'] }[kind];
    return this.cell(`v${kind}`, 256, 192, (c, w, h, r) => {
      const g = c.createLinearGradient(0, 0, 0, h * 0.7); g.addColorStop(0, V[0]); g.addColorStop(1, V[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = V[2]; c.fillRect(0, h * 0.68, w, h);
      if (kind === 'peaks' || kind === 'snow') for (let l = 0; l < 3; l++) { c.fillStyle = ['#8a9ab0', '#5a6a80', '#3a4a48'][l]; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 32) c.lineTo(x, 60 + l * 30 + r() * 40); c.lineTo(w, h); c.fill(); }
      else if (kind === 'city' || kind === 'red' || kind === 'night') { for (let x = 0; x < w; x += 16) { const t = 40 + r() * 90; c.fillStyle = V[2]; c.fillRect(x, t, 15, h); c.fillStyle = '#ffc880'; for (let y = t + 4; y < h; y += 7) for (let k = 2; k < 13; k += 5) if (r() < 0.3) c.fillRect(x + k, y, 3, 3); } }
      else if (kind !== 'sea') { c.fillStyle = V[2]; for (let k = 0; k < 14; k++) { c.beginPath(); c.arc(r() * w, h * 0.68, 10 + r() * 25, 0, 7); c.fill(); } }
    });
  }
  checker() { return this.cell('chk', 128, 128, (c) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? '#1a1a1a' : '#d8d4c8'; c.fillRect(i * 16, j * 16, 16, 16); } }); }
  world() {
    return this.cell('world', 512, 256, (c, w, h, r) => {
      c.fillStyle = '#040c14'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a4a6a';
      for (const [x, y, a, b] of [[110, 80, 60, 40], [160, 170, 25, 45], [270, 70, 30, 22], [280, 140, 35, 50], [370, 80, 80, 40], [420, 190, 25, 18]]) for (let k = 0; k < 500; k++) { const t = r() * 6.28, d = Math.sqrt(r()); c.fillRect(x + Math.cos(t) * a * d, y + Math.sin(t) * b * d, 4, 4); }
      c.fillStyle = '#ff4030'; c.shadowColor = '#f00'; c.shadowBlur = 10; for (const [x, y] of [[150, 85], [262, 62], [272, 70], [410, 110], [425, 90], [170, 180]]) { c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); }
    });
  }
  paper(i = 0) { return this.cell(`pp${i}`, 96, 128, (c, w, h, r) => { c.fillStyle = i % 2 ? '#e8d880' : '#eeece4'; c.fillRect(0, 0, w, h); c.fillStyle = '#445'; for (let y = 14; y < h - 10; y += 8) c.fillRect(10, y, 30 + r() * 46, 2); }); }
  label(text, fg = '#e8e0c8', bg = '#201810', font = SERIF) { return this.box(text, fg, bg, { font }); }
}
