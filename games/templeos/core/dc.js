// A 16-colour software device context in the spirit of TempleOS's CDC.
import { FONT } from './data/font.js';

export const CGA = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa', '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'];
export const COLOR_NAMES = ['BLACK', 'BLUE', 'GREEN', 'CYAN', 'RED', 'PURPLE', 'BROWN', 'LTGRAY', 'DKGRAY', 'LTBLUE', 'LTGREEN', 'LTCYAN', 'LTRED', 'LTPURPLE', 'YELLOW', 'WHITE'];
export const font = Uint8Array.from(atob(FONT), c => c.charCodeAt(0));

export class DC {
  constructor(w = 320, h = 240, bg = 15) { this.w = w; this.h = h; this.px = new Uint8Array(w * h).fill(bg); this.color = 0; this.thick = 1; }
  fill(c = this.color) { this.px.fill(c & 15); return this; }
  peek(x, y) { x |= 0; y |= 0; return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.px[y * this.w + x]; }
  dot(x, y, c = this.color) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c & 15; }
  plot(x, y) {
    if (this.thick <= 1) return this.dot(x, y);
    const r = this.thick / 2;
    for (let j = -Math.floor(r); j <= r; j++) for (let i = -Math.floor(r); i <= r; i++) if (i * i + j * j <= r * r) this.dot(x + i, y + j);
  }
  line(x0, y0, x1, y1) {
    if (![x0, y0, x1, y1].every(Number.isFinite)) return;
    const n = Math.min(4000, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1);
    for (let i = 0; i <= n; i++) this.plot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
  }
  rect(x, y, w, h) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    if (x1 > x0) for (let j = y0; j < y1; j++) this.px.fill(this.color & 15, j * this.w + x0, j * this.w + x1);
  }
  border(x0, y0, x1, y1) { this.line(x0, y0, x1, y0); this.line(x1, y0, x1, y1); this.line(x1, y1, x0, y1); this.line(x0, y1, x0, y0); }
  ellipse(cx, cy, rx, ry, a = 0) {
    rx = Math.min(Math.abs(rx), 3000); ry = Math.min(Math.abs(ry), 3000);
    const n = Math.min(2000, Math.max(12, Math.ceil((rx + ry) * 2))), c = Math.cos(a), s = Math.sin(a);
    let px, py;
    for (let i = 0; i <= n; i++) {
      const t = i / n * Math.PI * 2, ex = Math.cos(t) * rx, ey = Math.sin(t) * ry, x = cx + ex * c - ey * s, y = cy + ex * s + ey * c;
      if (i) this.line(px, py, x, y); px = x; py = y;
    }
  }
  circle(cx, cy, r) { this.ellipse(cx, cy, r, r); }
  disc(cx, cy, r) {
    for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(this.h - 1, cy + r); j++) {
      const d = Math.sqrt(Math.max(0, r * r - (j - cy) ** 2)), a = Math.max(0, Math.round(cx - d)), b = Math.min(this.w, Math.round(cx + d) + 1);
      if (b > a) this.px.fill(this.color & 15, j * this.w + a, j * this.w + b);
    }
  }
  poly(pts) { // filled, even-odd
    let lo = Infinity, hi = -Infinity; for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    for (let y = Math.max(0, Math.ceil(lo)); y <= Math.min(this.h - 1, hi); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.max(0, Math.round(xs[i])), b = Math.min(this.w, Math.round(xs[i + 1]) + 1); if (b > a) this.px.fill(this.color & 15, y * this.w + a, y * this.w + b); }
    }
  }
  flood(x, y) {
    x = Math.round(x); y = Math.round(y); const from = this.peek(x, y), to = this.color & 15;
    if (from < 0 || from === to) return 0;
    const st = [y * this.w + x], W = this.w, P = this.px; let n = 0; P[st[0]] = to;
    while (st.length) {
      const i = st.pop(), cx = i % W; n++;
      if (cx > 0 && P[i - 1] === from) { P[i - 1] = to; st.push(i - 1); }
      if (cx < W - 1 && P[i + 1] === from) { P[i + 1] = to; st.push(i + 1); }
      if (i >= W && P[i - W] === from) { P[i - W] = to; st.push(i - W); }
      if (i + W < P.length && P[i + W] === from) { P[i + W] = to; st.push(i + W); }
    }
    return n;
  }
  print(x, y, s, k = 1) {
    let cx = x;
    for (const ch of String(s)) {
      if (ch === '\n') { cx = x; y += 8 * k; continue; }
      const g = (ch.charCodeAt(0) & 255) * 8;
      for (let r = 0; r < 8; r++) { const b = font[g + r]; for (let i = 0; i < 8; i++) if (b >> i & 1) k === 1 ? this.dot(cx + i, y + r) : this.rect(cx + i * k, y + r * k, k, k); }
      cx += 8 * k;
    }
  }
  /** GodDoodleSmooth: each pixel takes the most common colour around it. */
  smooth(n = 1) {
    const src = this.px.slice(), W = this.w, H = this.h, hist = new Int32Array(16);
    for (let y = 0; y < H; y++) {
      hist.fill(0);
      const col = (x, d) => { if (x < 0 || x >= W) return; for (let j = Math.max(0, y - n); j <= Math.min(H - 1, y + n); j++) hist[src[j * W + x]] += d; };
      for (let x = -n; x < n; x++) col(x, 1);
      for (let x = 0; x < W; x++) {
        col(x + n, 1); let b = 0; for (let i = 1; i < 16; i++) if (hist[i] > hist[b]) b = i;
        this.px[y * W + x] = b; col(x - n, -1);
      }
    }
  }
}

/** GodDoodleSprite as a generator: each yield is one drawing step. */
export function* doodle(o, dc) {
  const w = dc.w, h = dc.h, X = () => (w - 1) * o.bits(5) / 15.5, Y = () => (h - 1) * o.bits(5) / 15.5;
  dc.fill(15);
  for (let i = 0; i < 3; i++) {
    dc.color = 4;
    for (let j = 0; j < 29; j++) {
      const k = o.bits(3);
      if (k === 0) { const x = X() - w / 2, y = Y() - h / 2; dc.ellipse(x, y, X(), Y()); }
      else if (k === 1) { const x = X() - w / 2, y = Y() - h / 2; dc.circle(x, y, X()); }
      else if (k === 2) { const x = X() - w / 2, y = Y() - h / 2; dc.border(x, y, X(), Y()); }
      else dc.line((w - 1) * o.bits(4) / 15, (h - 1) * o.bits(4) / 15, (w - 1) * o.bits(4) / 15, (h - 1) * o.bits(4) / 15);
      yield 'line';
    }
    for (let j = 0; j < 6; j++) {
      const x = (w - 1) * o.bits(5) / 31 + w / 64, y = (h - 1) * o.bits(5) / 31 + h / 64;
      dc.color = [0, 8, 7, 15][o.bits(2)]; dc.flood(x, y); yield 'fill';
    }
    dc.smooth(w > 400 ? 3 : w > 200 ? 2 : 1); yield 'smooth';
  }
}
