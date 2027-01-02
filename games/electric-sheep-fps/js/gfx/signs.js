// Per-set canvas atlas for neon, posters, screens, rugs and paintings.
import { canvasTex, freeCanvas } from './assets.js';
import { signMat } from './materials.js';
import { rng } from '../../core/util.js';

const SANS = '"Helvetica Neue", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = '"Courier New", monospace';

export class Atlas {
  constructor(size = 2048, seed = 1) {
    this.S = size; this.y = 0; this.rows = []; this.r = rng(seed); this.cache = new Map();
    this.tex = canvasTex(size, size, (x) => { this.c = x; });
    this.tex.flipY = false; // top row first, like every other texture
    this.mat = signMat(this.tex); this.addMat = signMat(this.tex, { add: true }); this.cutMat = signMat(this.tex, { cut: true }); this.softMat = signMat(this.tex, { soft: true });
  }
  // returns uv [u0,v0,u1,v1]
  // Cells are packed on shelves, each taking the shortest shelf it fits.
  cell(key, w, h, draw, res = 1) {
    if (this.cache.has(key)) return this.cache.get(key);
    const pad = 4, k = this.S / 2048 * res, cw = Math.ceil(w * k), ch = Math.ceil(h * k), W = cw + pad, H = ch + pad;
    let row = null; const room = this.y + H <= this.S;
    for (const r of this.rows) if (r.h >= H && r.x + W <= this.S && (!room || r.h <= H * 1.5) && (!row || r.h < row.h)) row = r;
    if (!row) { if (!room) { console.warn('sign atlas full'); return [0, 0, 0.001, 0.001]; } row = { x: 0, y: this.y, h: H }; this.rows.push(row); this.y += H; }
    const x = row.x + 2, y = row.y + 2; row.x += W;
    const c = this.c; c.save(); c.beginPath(); c.rect(x, y, cw, ch); c.clip(); c.translate(x, y); c.scale(k, k); draw(c, w, h, this.r); c.restore();
    this.tex.needsUpdate = true;
    const uv = [(x + 1) / this.S, (y + 1) / this.S, (x + cw - 1) / this.S, (y + ch - 1) / this.S];
    this.cache.set(key, uv); return uv;
  }
  dispose() { freeCanvas(this.tex); this.mat.dispose(); this.addMat.dispose(); this.cutMat.dispose(); this.softMat.dispose(); }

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
      if (key === 'bare') { this.fit(c, lines[0], W - 16, H - 12, MONO); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(lines[0], W / 2, H / 2); } else lines.forEach((l, i) => c.fillText(l, 10, 10 + i * (H / 8)));
      c.globalAlpha = 0.5; if (key !== 'bare') for (let i = lines.length; i < 7; i++) c.fillRect(10, 14 + i * (H / 8), (0.2 + r() * 0.7) * (W - 20), 4);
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
  // One bay of a shop window: a dim room with depth, shelves, cages or tanks.
  goods(i, warm = true) {
    return this.cell(`w${i}${warm}`, 256, 320, (c, w, h, r) => {
      const kind = i % 6, wall = warm ? ['#6e5440', '#3a2a1e', '#17100b'] : ['#56606a', '#2c343c', '#10141a'];
      const grad = (y0, y1, a, b) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
      const poly = (pts, f) => { c.fillStyle = f; c.beginPath(); for (const [x, y] of pts) c.lineTo(x, y); c.fill(); };
      const bx = 34, by = 60, bw = w - 68, bh = 170, tone = (l, s = 18, hue = 30) => `hsl(${hue},${s}%,${l}%)`;
      c.fillStyle = wall[2]; c.fillRect(0, 0, w, h);
      poly([[0, 0], [w, 0], [bx + bw, by], [bx, by]], grad(0, by, wall[2], wall[1]));
      poly([[0, h], [w, h], [bx + bw, by + bh], [bx, by + bh]], grad(by + bh, h, wall[1], wall[2]));
      poly([[0, 0], [bx, by], [bx, by + bh], [0, h]], wall[1]); poly([[w, 0], [bx + bw, by], [bx + bw, by + bh], [w, h]], wall[1]);
      c.fillStyle = grad(by, by + bh, wall[0], wall[1]); c.fillRect(bx, by, bw, bh);
      const hue = [28, 200, 100, 12, 40, 180][kind];
      const thing = (x, y, s) => { // an item standing on y
        const L = 22 + r() * 22, H = hue + r.range(-25, 25), t = r();
        if (kind === 0 || kind === 3) { const q = (8 + r() * 14) * s, e = (14 + r() * 22) * s; c.fillStyle = tone(L, 22, H); c.fillRect(x, y - e, q, e); c.fillStyle = 'rgba(255,240,220,0.18)'; c.fillRect(x, y - e, q, 2); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x + q * 0.7, y - e, q * 0.3, e); c.fillStyle = 'rgba(230,220,200,0.35)'; c.fillRect(x + 2, y - e * 0.6, q * 0.6, e * 0.2); return q + 2; }
        if (kind === 1) { const e = (18 + r() * 16) * s, q = 9 * s; c.fillStyle = tone(L * 0.8, 30, H); c.fillRect(x, y - e * 0.65, q, e * 0.65); c.fillRect(x + q * 0.33, y - e, q * 0.34, e * 0.4); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x + 1.5, y - e * 0.6, 1.5, e * 0.5); return q + 3; }
        if (kind === 2 || kind === 5) { const q = (30 + r() * 22) * s, e = (22 + r() * 10) * s; // a cage or a tank
          if (kind === 5) { c.fillStyle = grad(y - e, y, 'rgba(90,150,150,0.75)', 'rgba(30,70,70,0.8)'); c.fillRect(x, y - e, q, e); c.fillStyle = 'rgba(230,160,80,0.8)'; for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(x + 6 + r() * (q - 12), y - 5 - r() * (e - 10), 3, 1.6, 0, 0, 7); c.fill(); } c.fillStyle = '#1a1a1a'; c.fillRect(x - 1, y - e - 3, q + 2, 4); }
          else { c.fillStyle = 'rgba(20,16,12,0.5)'; c.fillRect(x, y - e, q, e); if (t < 0.7) { c.fillStyle = tone(45 + r() * 25, 12, 30); c.beginPath(); c.ellipse(x + q / 2, y - 7 * s, 9 * s, 6 * s, 0, 0, 7); c.fill(); c.beginPath(); c.arc(x + q / 2 + 8 * s, y - 11 * s, 4.5 * s, 0, 7); c.fill(); }
            c.fillStyle = 'rgba(160,150,130,0.55)'; for (let k = 0; k <= q; k += 4) c.fillRect(x + k, y - e, 1, e); c.fillRect(x, y - e, q, 2); c.fillStyle = '#8a7440'; c.fillRect(x, y - 3, q, 3); }
          return q + 5; }
        const q = (22 + r() * 12) * s, e = (24 + r() * 14) * s; c.fillStyle = tone(L + 6, 20, 36); c.beginPath(); c.ellipse(x + q / 2, y - e / 2, q / 2, e / 2, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(90,40,20,0.5)'; c.fillRect(x + q * 0.25, y - e * 0.6, q * 0.5, e * 0.2); return q + 2;
      };
      for (let s = 0; s < 4; s++) { const y = by + 48 + s * 38; let x = bx + 8; while (x < bx + bw - 40) x += r() < 0.15 ? 20 : thing(x, y, 0.75); c.fillStyle = '#1c140e'; c.fillRect(bx + 4, y, bw - 8, 4); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(bx + 4, y + 4, bw - 8, 6); }
      // hanging lamp and its pool
      c.fillStyle = '#111'; c.fillRect(w / 2 - 1, 0, 2, 40); poly([[w / 2 - 8, 38], [w / 2 + 8, 38], [w / 2 + 20, 54], [w / 2 - 20, 54]], '#2a2420');
      const g = c.createRadialGradient(w / 2, 58, 2, w / 2, 70, 170); g.addColorStop(0, warm ? 'rgba(255,214,150,0.75)' : 'rgba(200,225,255,0.7)'); g.addColorStop(0.15, warm ? 'rgba(255,190,120,0.25)' : 'rgba(170,200,240,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      // display in the window
      c.fillStyle = grad(h - 62, h, '#3a2c20', '#120d09'); c.fillRect(0, h - 62, w, 62); c.fillStyle = 'rgba(255,230,190,0.12)'; c.fillRect(0, h - 62, w, 3);
      let x = 10 + r() * 30; while (x < w - 80) x += thing(x, h - 60, 1.5) + 8 + r() * 40;
      if (r() < 0.5) { c.fillStyle = 'rgba(220,210,190,0.8)'; c.fillRect(w - 70, 90, 44, 30); c.fillStyle = '#7a2a1a'; c.fillRect(w - 64, 98, 32, 5); c.fillRect(w - 64, 108, 22, 4); }
      const v = c.createRadialGradient(w / 2, h * 0.4, 40, w / 2, h / 2, h * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.65)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 500; k++) { c.fillStyle = `rgba(200,190,170,${r() * 0.06})`; c.fillRect(r() * w, h * 0.5 + r() * h * 0.5, 2 + r() * 5, 2 + r() * 5); }
      poly([[70, 0], [120, 0], [40, h], [-10, h]], 'rgba(255,255,255,0.05)'); poly([[140, 0], [152, 0], [72, h], [60, h]], 'rgba(255,255,255,0.04)');
    }, 0.9);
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

  age(c, w, h, r, k = 1) {
    for (let i = 0; i < 900 * k; i++) { c.fillStyle = r() < 0.6 ? `rgba(40,30,20,${r() * 0.18})` : `rgba(255,250,235,${r() * 0.12})`; c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4); }
    for (let i = 0; i < 5; i++) { const x = r() * w, y = r() * h, g = c.createRadialGradient(x, y, 0, x, y, w * 0.4); g.addColorStop(0, 'rgba(60,40,20,0.25)'); g.addColorStop(1, 'rgba(60,40,20,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    const v = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,14,8,0.5)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
  }
  // Government and commercial posters.
  poster(i) {
    const P = [['EMIGRATE', 'OR DEGENERATE', '#b8452a', '#f0dcb0'], ['A NEW LIFE', 'AWAITS ON MARS', '#2a5a7a', '#f4e8cc'], ['BUSTER FRIENDLY', 'AND HIS FRIENDLY FRIENDS', '#d89a20', '#2a1a10'],
      ['WEAR YOUR', 'LEAD SHIELD', '#4a5a3a', '#f0e0a0'], ['THE MAGIC FLUTE', 'MOZART', '#1c2448', '#e8c870'], ['SIDNEY\'S', 'ANIMAL & FOWL CATALOGUE', '#6a3a24', '#f0e0c0'], ['MUNCH', 'AN EXHIBITION', '#e8e0d0', '#8a2a1a'], ['ROSEN', 'MORE HUMAN EVERY YEAR', '#e8ecf0', '#20304a']];
    const [a, b, bg, fg] = P[i % P.length];
    return this.cell(`p${i}`, 192, 272, (c, w, h, r) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.strokeStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      const k = i % 8, cx = w / 2, cy = 118;
      if (k === 0 || k === 1) { c.globalAlpha = 0.25; for (let j = 0; j < 16; j++) { c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, 200, j * 0.4, j * 0.4 + 0.2); c.fill(); } c.globalAlpha = 1;
        c.fillStyle = k ? '#d0603a' : '#e8a040'; c.beginPath(); c.arc(cx, cy, 52, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(cx + 14, cy + 10, 44, 0, 7); c.fill();
        c.fillStyle = fg; c.beginPath(); c.moveTo(cx + 40, cy - 70); c.lineTo(cx + 52, cy - 30); c.lineTo(cx + 28, cy - 30); c.fill(); }
      else if (k === 2) { c.fillStyle = '#f8e8c0'; c.beginPath(); c.arc(cx, cy, 56, 0, 7); c.fill(); c.fillStyle = '#c85a20'; c.beginPath(); c.arc(cx, cy - 18, 58, Math.PI, 0); c.fill(); c.fillStyle = '#2a1a10'; c.fillRect(cx - 26, cy - 6, 20, 12); c.fillRect(cx + 6, cy - 6, 20, 12); c.lineWidth = 6; c.beginPath(); c.arc(cx, cy + 12, 26, 0.2, 2.9); c.stroke(); }
      else if (k === 3) { c.fillStyle = '#e8c020'; c.beginPath(); c.arc(cx, cy, 60, 0, 7); c.fill(); c.fillStyle = '#222'; for (let j = 0; j < 3; j++) { c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, 50, j * 2.094 - 0.5, j * 2.094 + 0.5); c.fill(); } c.fillStyle = '#e8c020'; c.beginPath(); c.arc(cx, cy, 14, 0, 7); c.fill(); c.fillStyle = '#222'; c.beginPath(); c.arc(cx, cy, 9, 0, 7); c.fill(); }
      else if (k === 4) { c.beginPath(); c.arc(cx, cy, 50, 0, 7); c.fill(); c.fillStyle = bg; c.beginPath(); c.arc(cx + 20, cy - 10, 44, 0, 7); c.fill(); c.fillStyle = fg; for (let j = 0; j < 40; j++) c.fillRect(r() * w, r() * 190, 2, 2); }
      else if (k === 5) { c.beginPath(); c.ellipse(cx, cy, 50, 32, 0, 0, 7); c.fill(); c.beginPath(); c.arc(cx + 50, cy - 18, 18, 0, 7); c.fill(); for (const x of [-34, -18, 16, 32]) c.fillRect(cx + x, cy + 20, 9, 36); }
      else if (k === 6) { c.lineWidth = 7; for (let j = 0; j < 9; j++) { c.strokeStyle = ['#c8502a', '#e0a030', '#2a4a6a'][j % 3]; c.beginPath(); for (let x = 0; x <= w; x += 8) c.lineTo(x, 50 + j * 15 + Math.sin(x * 0.05 + j) * 10); c.stroke(); } }
      else { c.lineWidth = 3; for (let j = 1; j < 6; j++) { c.beginPath(); c.ellipse(cx, cy, j * 12, 60, 0, 0, 7); c.stroke(); } }
      c.fillStyle = fg; this.fit(c, a, w - 20, 40, k === 4 || k === 6 ? SERIF : SANS); c.fillText(a, cx, 214); this.fit(c, b, w - 24, 18); c.fillText(b, cx, 246);
      c.lineWidth = 3; c.strokeStyle = fg; c.strokeRect(6, 6, w - 12, h - 12);
      this.age(c, w, h, r);
    });
  }
  // View through a window.
  view(kind = 'day') {
    const P = { day: ['#8a8478', '#b8ae98', '#5a5650', 0], morning: ['#8c8478', '#c8b498', '#5e5850', 0], dusk: ['#3a3440', '#b86a40', '#2a2428', 0.3], night: ['#0c0e14', '#2a2a30', '#121318', 0.5], seattle: ['#7a8898', '#c0c8d0', '#6a7480', 0] }[kind] || ['#8a8478', '#b8ae98', '#5a5650', 0];
    return this.cell(`v${kind}`, 512, 256, (c, w, h, r) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, P[0]); g.addColorStop(0.75, P[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let l = 0; l < 3; l++) {
        for (let x = -10; x < w;) { const bw = 20 + r() * 50 + l * 10, bh = 50 + r() * 110 - l * 20;
          c.globalAlpha = 0.35 + l * 0.3; c.fillStyle = P[2]; c.fillRect(x, h - bh, bw, bh);
          if (r() < 0.3) c.fillRect(x + bw / 2, h - bh - 20, 2, 20);
          const top = r(); if (top < 0.3) c.fillRect(x + bw * 0.2, h - bh - 10, bw * 0.6, 10); else if (top < 0.45) { c.fillRect(x + 6, h - bh - 14, 10, 9); c.fillRect(x + 7, h - bh - 6, 2, 6); c.fillRect(x + 13, h - bh - 6, 2, 6); } else if (top < 0.6) { c.beginPath(); c.moveTo(x, h - bh); c.lineTo(x + bw / 2, h - bh - 18); c.lineTo(x + bw, h - bh); c.fill(); }
          c.fillRect(x - 2, h - bh, bw + 4, 3); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + bw * 0.68, h - bh, bw * 0.32, bh);
          c.globalAlpha = 1;
          for (let y = h - bh + 6; y < h; y += 9) for (let q = x + 4; q < x + bw - 5; q += 8) { if (r() < P[3] * 0.4) { c.fillStyle = r() < 0.8 ? '#e8b070' : '#90b0d0'; c.globalAlpha = 0.4 + r() * 0.5; c.fillRect(q, y, 4, 5); } else if (!P[3]) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(q, y, 4, 5); } }
          c.globalAlpha = 1; x += bw + r() * 8; }
        c.fillStyle = P[1]; c.globalAlpha = 0.18; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
      }
      // dust on the glass
      for (let j = 0; j < 900; j++) { c.fillStyle = `rgba(150,140,120,${r() * 0.12})`; c.beginPath(); c.arc(r() * w, r() * h, 0.3 + r() * 1.2, 0, 7); c.fill(); }
      for (let j = 0; j < 30; j++) { c.fillStyle = 'rgba(120,110,95,0.05)'; c.fillRect(r() * w, 0, 2 + r() * 8, h); }
    }, 1.6);
  }
  // Buster Friendly's show.
  tv(i = 0) {
    return this.cell(`tv${i}`, 256, 192, (c, w, h, r) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, i ? '#7a3a20' : '#2a3a7a'); g.addColorStop(1, i ? '#e0a040' : '#8a3a8a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      if (i) { c.fillStyle = '#d0603a'; c.beginPath(); c.arc(180, 70, 44, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = `bold 26px ${SANS}`; c.fillText('MARS', 20, 60); c.font = `bold 16px ${SANS}`; c.fillText('IS WAITING', 20, 84); }
      else { c.fillStyle = 'rgba(255,255,255,0.15)'; for (let x = 0; x < w; x += 24) c.fillRect(x, 0, 10, h);
        c.fillStyle = '#6a2a6a'; c.beginPath(); c.ellipse(128, 190, 60, 70, 0, 0, 7); c.fill(); c.fillStyle = '#e8b890'; c.beginPath(); c.ellipse(128, 92, 28, 34, 0, 0, 7); c.fill();
        c.fillStyle = '#d85a20'; c.beginPath(); c.ellipse(128, 66, 32, 18, 0, 0, 7); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 4; c.strokeRect(106, 84, 18, 12); c.strokeRect(132, 84, 18, 12);
        c.fillStyle = '#fff'; c.fillRect(114, 106, 28, 8); c.fillStyle = '#7a4a2a'; c.fillRect(40, 150, 176, 42); c.fillStyle = '#ffd860'; c.font = `bold 18px ${SANS}`; c.textAlign = 'center'; c.fillText('BUSTER FRIENDLY', 128, 176); }
      c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
    });
  }
  // Painted opera scenery.
  scenery(i) {
    return this.cell(`sc${i}`, i === 9 ? 768 : 256, i === 9 ? 384 : 384, (c, w, h, r) => {
      const P = [['#0e1638', '#3a4a8a', '#e8c870'], ['#3a1a10', '#c8783a', '#f0d090'], ['#10281c', '#4a7a4a', '#d8e0a0'], ['#2a1030', '#8a3a6a', '#f0c0a0']][i === 9 ? 0 : i % 4];
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, P[0]); g.addColorStop(1, P[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = P[2];
      if (i === 9) {
        for (let j = 0; j < 200; j++) { c.globalAlpha = r(); c.beginPath(); c.arc(r() * w, r() * h * 0.7, r() * 2.5 + 0.5, 0, 7); c.fill(); } c.globalAlpha = 1;
        c.beginPath(); c.arc(w / 2, 130, 80, 0, 7); c.fill(); c.fillStyle = P[0]; c.beginPath(); c.arc(w / 2 + 30, 115, 70, 0, 7); c.fill();
        c.fillStyle = '#1a2040'; c.beginPath(); c.moveTo(w / 2 - 160, h); c.lineTo(w / 2, 200); c.lineTo(w / 2 + 160, h); c.fill();
        for (let j = 0; j < 8; j++) { const x = 40 + j * 98; if (Math.abs(x - w / 2) < 150) continue; c.fillStyle = '#8a7a5a'; c.fillRect(x, 150, 26, h); c.fillStyle = '#b8a070'; c.fillRect(x - 6, 140, 38, 14); }
      } else if (i % 2) { for (let j = 0; j < 3; j++) { c.fillStyle = j % 2 ? P[2] : '#6a4a2a'; c.fillRect(30 + j * 80, 60, 36, h); } c.fillStyle = P[2]; c.fillRect(10, 30, w - 20, 36); }
      else { for (let j = 0; j < 60; j++) { c.fillStyle = `hsla(${i % 4 ? 280 : 110},30%,${15 + r() * 25}%,0.8)`; c.beginPath(); c.arc(r() * w, r() * h * 0.8, 20 + r() * 40, 0, 7); c.fill(); } c.fillStyle = '#3a2a1a'; c.fillRect(w / 2 - 14, h * 0.5, 28, h); }
      for (let j = 0; j < 1500; j++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.05)`; c.fillRect(r() * w, r() * h, 8, 3); }
    });
  }
  // Cork board of case notes.
  board(i = 0) {
    return this.cell(`bd${i}`, 384, 256, (c, w, h, r) => {
      c.fillStyle = '#8a6a48'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#c8c0a8'; c.fillRect(20, 20, 150, 130); c.strokeStyle = '#7a8a90'; c.lineWidth = 2; for (let j = 0; j < 14; j++) { c.beginPath(); c.moveTo(20 + r() * 150, 20); c.lineTo(20 + r() * 150, 150); c.stroke(); }
      const pts = [];
      for (let j = 0; j < 12; j++) { const x = j < 8 ? 190 + (j % 4) * 46 : 24 + (j - 8) * 40, y = j < 8 ? 20 + (j >> 2) * 70 : 165; c.save(); c.translate(x + 18, y + 26); c.rotate(r.range(-0.1, 0.1));
        c.fillStyle = '#e8e4d8'; c.fillRect(-18, -26, 36, 50); c.fillStyle = '#555'; c.fillRect(-14, -20, 28, 32); c.fillStyle = '#999'; c.beginPath(); c.arc(0, -8, 8, 0, 7); c.fill(); c.fillRect(-11, 2, 22, 10); c.restore(); pts.push([x + 18, y + 4]); }
      c.strokeStyle = '#b02020'; c.lineWidth = 1.5; c.beginPath(); for (const p of pts) c.lineTo(p[0], p[1]); c.lineTo(90, 80); c.stroke();
      for (let j = 0; j < 6; j++) { c.fillStyle = '#e8e0c0'; c.fillRect(190 + j * 30, 170 + r() * 20, 26, 40); }
      this.age(c, w, h, r, 0.5);
    });
  }
  // Framed family snapshot or small print.
  photo(i) {
    return this.cell(`ph${i}`, 128, 96, (c, w, h, r) => {
      c.fillStyle = '#e8e0cc'; c.fillRect(0, 0, w, h);
      const g = c.createLinearGradient(0, 8, 0, h - 8); const hue = [30, 200, 90, 15][i % 4]; g.addColorStop(0, `hsl(${hue},25%,70%)`); g.addColorStop(0.6, `hsl(${hue},20%,50%)`); g.addColorStop(0.62, `hsl(${hue},25%,30%)`); g.addColorStop(1, `hsl(${hue},25%,20%)`);
      c.fillStyle = g; c.fillRect(8, 8, w - 16, h - 16);
      c.save(); c.beginPath(); c.rect(8, 8, w - 16, h - 16); c.clip();
      c.fillStyle = `hsla(${hue},20%,38%,0.8)`; c.beginPath(); c.moveTo(0, 70); for (let x = 0; x <= w; x += 8) c.lineTo(x, 52 + Math.sin(x * 0.05 + i * 2) * 8 + r() * 3); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      if (i % 2) { c.fillStyle = `hsla(${hue},30%,85%,0.7)`; c.beginPath(); c.arc(90, 30, 9, 0, 7); c.fill(); c.fillStyle = 'rgba(30,40,30,0.6)'; for (let j = 0; j < 6; j++) { const x = 14 + r() * 100; c.beginPath(); c.moveTo(x, 44 + r() * 6); c.lineTo(x + 6, 66); c.lineTo(x - 6, 66); c.fill(); } }
      else for (let j = 0; j < 2; j++) { const x = 50 + j * 26, y = 40 + j * 6; c.fillStyle = j ? '#5a4a5a' : '#3a4048'; c.beginPath(); c.moveTo(x - 14, h); c.quadraticCurveTo(x - 13, y + 12, x, y + 11); c.quadraticCurveTo(x + 13, y + 12, x + 14, h); c.fill(); c.fillStyle = '#b89878'; c.beginPath(); c.ellipse(x, y, 7, 9, 0, 0, 7); c.fill(); c.fillStyle = '#3a2a20'; c.beginPath(); c.ellipse(x, y - 5, 8, 6, 0, Math.PI, 0); c.fill(); }
      c.restore();
      this.age(c, w, h, r, 0.4);
    }, 1.5);
  }
  price(a, b) { return this.box(a, '#f4ecd8', '#2a2018', { sub: b, font: SERIF, w: 256, h: 112 }); }
  pad() {
    return this.cell('pad', 256, 256, (c, w, h) => { c.strokeStyle = c.fillStyle = '#d8c070'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke(); c.fillRect(84, 70, 20, 116); c.fillRect(152, 70, 20, 116); c.fillRect(84, 118, 88, 20); c.globalCompositeOperation = 'destination-out'; const r = this.r; for (let j = 0; j < 900; j++) { c.globalAlpha = r() * 0.7; c.fillRect(r() * w, r() * h, 2 + r() * 6, 1 + r() * 4); } });
  }
  hazard() { return this.cell('hz', 256, 32, (c, w, h) => { c.fillStyle = '#c8a020'; c.fillRect(0, 0, w, h); c.fillStyle = '#181818'; for (let x = -32; x < w; x += 32) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 16, h); c.lineTo(x + 40, 0); c.lineTo(x + 24, 0); c.fill(); } }); }
  // Grime and water stains on a transparent ground.
  stain(i = 0) {
    return this.cell(`st${i}`, 128, 192, (c, w, h, r) => {
      for (let j = 0; j < 26; j++) { const x = 34 + r() * 60, y = 34 + r() * 40, s = 12 + r() * 18, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(70,52,34,0.07)'); g.addColorStop(0.85, 'rgba(60,44,28,0.09)'); g.addColorStop(1, 'rgba(60,44,28,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
      for (let j = 0; j < 22; j++) { const x = 28 + r() * 72, l = 40 + r() * 110, g = c.createLinearGradient(0, 40, 0, 40 + l); g.addColorStop(0, 'rgba(60,44,28,0.2)'); g.addColorStop(1, 'rgba(60,44,28,0)'); c.fillStyle = g; c.fillRect(x, 40, 1 + r() * 4, l); }
    });
  }
  // Soft shade where something meets the floor.
  contact() {
    return this.cell('contact', 64, 64, (c) => { for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(0,0,0,0.06)'; const m = 2 + i * 1.1; c.beginPath(); c.roundRect ? c.roundRect(m, m, 64 - 2 * m, 64 - 2 * m, 14) : c.rect(m, m, 64 - 2 * m, 64 - 2 * m); c.fill(); } });
  }
  // Grime gathered along the foot of a wall.
  skirt() {
    return this.cell('skirt', 256, 64, (c, w, h, r) => {
      const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(30,24,18,0.45)'); g.addColorStop(0.4, 'rgba(30,24,18,0.16)'); g.addColorStop(1, 'rgba(30,24,18,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let j = 0; j < 60; j++) { c.fillStyle = `rgba(30,24,18,${r() * 0.1})`; c.beginPath(); c.ellipse(r() * w, h - r() * 30, 6 + r() * 20, 3 + r() * 8, 0, 0, 7); c.fill(); }
    });
  }
  crack(i = 0) {
    return this.cell(`cr${i}`, 192, 192, (c, w, h, r) => {
      const run = (x, y, a, n, lw) => { c.lineWidth = lw; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < n; j++) { a += r.range(-0.6, 0.6); x += Math.cos(a) * 7; y += Math.sin(a) * 7; c.lineTo(x, y); if (lw > 1.2 && r() < 0.18) { c.stroke(); run(x, y, a + r.range(-1.2, 1.2), n >> 1, lw * 0.6); c.lineWidth = lw; c.beginPath(); c.moveTo(x, y); } } c.stroke(); };
      c.strokeStyle = 'rgba(20,16,12,0.6)'; c.lineJoin = 'round'; run(96, 96, r() * 6, 11, 2.6); run(96, 96, r() * 6, 10, 2.2); run(96, 96, r() * 6, 8, 1.8);
    });
  }
  spill(i = 0) {
    return this.cell(`sp${i}`, 128, 128, (c, w, h, r) => { for (let j = 0; j < 18; j++) { const a = r() * 6, d = r() * 24, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 14 + r() * 22, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(18,14,10,0.1)'); g.addColorStop(1, 'rgba(18,14,10,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); } });
  }
  // Stencilled markings.
  stencil(t, col = '#d8c8a0') {
    return this.cell(`sc_${t}${col}`, 256, 64, (c, w, h, r) => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; this.fit(c, t, w - 16, h - 8, MONO); c.globalAlpha = 0.8; c.fillText(t, w / 2, h / 2); c.globalCompositeOperation = 'destination-out'; for (let j = 0; j < 500; j++) { c.globalAlpha = r() * 0.8; c.fillRect(r() * w, r() * h, 2 + r() * 5, 1 + r() * 3); } });
  }
  // Worn road paint.
  paint(col = '#c8b070') { return this.cell(`pt${col}`, 32, 128, (c, w, h, r) => { c.fillStyle = col; c.globalAlpha = 0.85; c.fillRect(4, 2, w - 8, h - 4); c.globalCompositeOperation = 'destination-out'; for (let j = 0; j < 260; j++) { c.globalAlpha = r() * 0.8; c.fillRect(r() * w, r() * h, 2 + r() * 6, 1 + r() * 5); } }); }
  manhole() { return this.cell('mh', 128, 128, (c) => { c.fillStyle = '#2a2826'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.strokeStyle = '#4a4642'; c.lineWidth = 4; for (const q of [54, 36, 16]) { c.beginPath(); c.arc(64, 64, q, 0, 7); c.stroke(); } for (let i = 0; i < 12; i++) { const a = i * 0.5236; c.beginPath(); c.moveTo(64 + Math.cos(a) * 16, 64 + Math.sin(a) * 16); c.lineTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54); c.stroke(); } }); }
  litter(i = 0) {
    return this.cell(`lt${i}`, 256, 256, (c, w, h, r) => { for (let j = 0; j < 26; j++) { c.save(); c.translate(20 + r() * 216, 20 + r() * 216); c.rotate(r() * 6); const s = 8 + r() * 16; c.fillStyle = ['#b8b0a0', '#9a9080', '#c8c0b0', '#8a7a64', '#a8a090'][j % 5]; c.fillRect(-s / 2, -s * 0.6, s, s * 1.2); c.fillStyle = 'rgba(0,0,0,0.3)'; for (let l = 0; l < 4; l++) c.fillRect(-s / 2 + 2, -s * 0.4 + l * s * 0.22, s - 5, 1); c.restore(); } });
  }
  clock() { return this.cell('clk', 128, 128, (c) => { c.fillStyle = '#e8e4d8'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 6; c.stroke(); c.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = i * 0.5236; c.beginPath(); c.moveTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48); c.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); c.stroke(); } c.lineWidth = 5; c.beginPath(); c.moveTo(64, 100); c.lineTo(64, 64); c.lineTo(36, 70); c.stroke(); }); }
  seal(t = 'POLICE') { return this.cell(`seal${t}`, 256, 256, (c) => { c.fillStyle = '#b08a40'; c.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 - 1.5708, q = i % 2 ? 70 : 124; c.lineTo(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); } c.fill(); c.fillStyle = '#2a3040'; c.beginPath(); c.arc(128, 128, 58, 0, 7); c.fill(); c.fillStyle = '#e0c070'; c.textAlign = 'center'; c.textBaseline = 'middle'; this.fit(c, t, 100, 30, SERIF); c.fillText(t, 128, 130); }); }
}
