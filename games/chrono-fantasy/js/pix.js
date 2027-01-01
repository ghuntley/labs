// Software pixel raster. Everything in the world is painted here, pixel by
// pixel, with no antialiasing, so the art keeps a true 16-bit grid.

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x, y, s = 0, oct = 3) {
  let v = 0, amp = 0.5, tot = 0;
  for (let i = 0; i < oct; i++) { v += noise(x, y, s + i * 17) * amp; tot += amp; x *= 2.03; y *= 2.03; amp *= 0.5; }
  return v / tot;
}
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER[(x & 3) + ((y & 3) << 2)];

// Colours are packed little-endian ABGR for ImageData.
const cache = new Map();
export function C(c) {
  if (typeof c === 'number') return c;
  let v = cache.get(c);
  if (v !== undefined) return v;
  let h = c.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  const a = h.length === 8 ? parseInt(h.slice(6), 16) : 255;
  v = ((a << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  cache.set(c, v);
  return v;
}
export const rgb = (r, g, b, a = 255) =>
  ((a << 24) | (Math.max(0, Math.min(255, b | 0)) << 16) | (Math.max(0, Math.min(255, g | 0)) << 8) | Math.max(0, Math.min(255, r | 0))) >>> 0;
export const R = c => c & 255, G = c => (c >>> 8) & 255, B = c => (c >>> 16) & 255, A = c => c >>> 24;
export function mix(a, b, t) {
  a = C(a); b = C(b);
  return rgb(R(a) + (R(b) - R(a)) * t, G(a) + (G(b) - G(a)) * t, B(a) + (B(b) - B(a)) * t, A(a) + (A(b) - A(a)) * t);
}
export const alpha = (c, a) => ((C(c) & 0xffffff) | (Math.round(Math.max(0, Math.min(1, a)) * 255) << 24)) >>> 0;
export function css(c) { c = C(c); return `rgba(${R(c)},${G(c)},${B(c)},${(A(c) / 255).toFixed(3)})`; }

function toHsl(c) {
  const r = R(c) / 255, g = G(c) / 255, b = B(c) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
  return rgb(f(0), f(8), f(4));
}
const toward = (h, target, amt) => { let d = ((target - h + 540) % 360) - 180; return h + Math.max(-amt, Math.min(amt, d)); };
const ramps = new Map();
// Five-step hue-shifted ramp: 0 deep shadow … 2 base … 4 highlight.
export function ramp(base, spread = 1) {
  const key = base + ':' + spread;
  let r = ramps.get(key);
  if (r) return r;
  const [h, s, l] = toHsl(C(base));
  const sh = (k, dh, ds) => fromHsl(toward(h, 255, dh), s * ds + 0.04, l * (1 - k * spread));
  const li = (k, dh, ds) => fromHsl(toward(h, 50, dh), s * ds, l + (1 - l) * k * spread);
  r = [sh(0.6, 20, 1.0), sh(0.32, 10, 1.05), C(base), li(0.26, 8, 1.0), li(0.52, 14, 0.95)];
  ramps.set(key, r);
  return r;
}
export const ink = c => mix(ramp(c)[0], '#120c1c', 0.55);

export class Pix {
  constructor(w, h) {
    w = Math.ceil(w); h = Math.ceil(h);
    this.w = w; this.h = h;
    this.d = new Uint32Array(w * h);
  }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  px(x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || c === undefined || c === null) return;
    c = C(c);
    const a = c >>> 24;
    if (a === 255) { this.d[y * this.w + x] = c; return; }
    if (a === 0) return;
    const i = y * this.w + x, o = this.d[i], oa = o >>> 24;
    if (oa === 0) { this.d[i] = c; return; }
    const t = a / 255;
    const r = (o & 255) + ((c & 255) - (o & 255)) * t;
    const g = ((o >>> 8) & 255) + (((c >>> 8) & 255) - ((o >>> 8) & 255)) * t;
    const b = ((o >>> 16) & 255) + (((c >>> 16) & 255) - ((o >>> 16) & 255)) * t;
    this.d[i] = ((Math.max(oa, a) << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  clear(x, y) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = 0; }
  rect(x, y, w, h, c) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    c = C(c);
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h);
    if (x1 <= x0) return this;
    if (c >>> 24 === 255) for (let j = y0; j < y1; j++) this.d.fill(c, j * this.w + x0, j * this.w + x1);
    else for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.px(i, j, c);
    return this;
  }
  hl(x, y, w, c) { return this.rect(x, y, w, 1, c); }
  vl(x, y, h, c) { return this.rect(x, y, 1, h, c); }
  line(x0, y0, x1, y1, c, t = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    const o = t >> 1;
    for (let n = 0; n < 4000; n++) {
      if (t === 1) this.px(x0, y0, c); else this.rect(x0 - o, y0 - o, t, t, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
    return this;
  }
  ell(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
        if (u * u + v * v <= 1) this.px(x, y, c);
      }
    return this;
  }
  // Shaded ellipsoid lit from the upper left.
  ball(cx, cy, rx, ry, base, o = {}) {
    const r = Array.isArray(base) ? base.map(C) : ramp(base, o.spread ?? 1);
    const lx = o.lx ?? -0.55, ly = o.ly ?? -0.65, lz = 0.55, bias = o.bias ?? 0, dith = o.dither ?? 0.35;
    const n = r.length;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, q = u * u + v * v;
        if (q > 1) continue;
        const z = Math.sqrt(1 - q);
        let l = (u * lx + v * ly + z * lz) * 0.62 + 0.42 + bias;
        if (o.tex) l += o.tex(x, y);
        l = l * n + (bayer(x, y) - 0.5) * dith;
        this.px(x, y, r[Math.max(0, Math.min(n - 1, Math.floor(l)))]);
      }
    return this;
  }
  // Cylinder-shaded box.
  box(x, y, w, h, base, o = {}) {
    const r = Array.isArray(base) ? base.map(C) : ramp(base, o.spread ?? 1);
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = w > 1 ? i / (w - 1) : 0.3, v = h > 1 ? j / (h - 1) : 0.3;
      let k = o.flat ? 2 : u < 0.18 ? 3 : u < 0.62 ? 2 : 1;
      if (j === 0 && !o.noTop) k = Math.min(4, k + 1);
      if (j === h - 1 && h > 3 && !o.noBot) k = Math.max(0, k - 1);
      if (o.grad) k += Math.round((0.5 - v) * o.grad + (bayer(x + i, y + j) - 0.5) * 0.8);
      this.px(x + i, y + j, r[Math.max(0, Math.min(r.length - 1, k + (o.bias ?? 0)))]);
    }
    return this;
  }
  poly(pts, c) {
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 1; i < pts.length; i += 2) { y0 = Math.min(y0, pts[i]); y1 = Math.max(y1, pts[i]); }
    const fn = typeof c === 'function' ? c : null;
    const col = fn ? 0 : C(c);
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++) {
      const sy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i += 2) {
        const ax = pts[i], ay = pts[i + 1], bx = pts[(i + 2) % pts.length], by = pts[(i + 3) % pts.length];
        if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) xs.push(ax + (sy - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(this.w, Math.round(xs[k + 1])); x++)
          this.px(x, y, fn ? fn(x, y) : col);
    }
    return this;
  }
  // Polygon filled with a ramp following a directional gradient.
  facet(pts, base, o = {}) {
    const r = Array.isArray(base) ? base.map(C) : ramp(base, o.spread ?? 1);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
    }
    const gx = o.gx ?? 0.6, gy = o.gy ?? 0.6, mid = o.mid ?? 0.55, dith = o.dither ?? 0.5;
    return this.poly(pts, (x, y) => {
      const u = (x - x0) / Math.max(1, x1 - x0) - 0.5, v = (y - y0) / Math.max(1, y1 - y0) - 0.5;
      let l = mid - u * gx - v * gy + (o.tex ? o.tex(x, y) : 0);
      return r[Math.max(0, Math.min(r.length - 1, Math.floor(l * r.length + (bayer(x, y) - 0.5) * dith)))];
    });
  }
  // Tapered limb between two points, shaded across its width.
  limb(x0, y0, x1, y1, r0, r1, base, o = {}) {
    const r = Array.isArray(base) ? base.map(C) : ramp(base, o.spread ?? 1);
    const m = Math.max(r0, r1) + 1, dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(y0, y1) - m); y <= Math.ceil(Math.max(y0, y1) + m); y++)
      for (let x = Math.floor(Math.min(x0, x1) - m); x <= Math.ceil(Math.max(x0, x1) + m); x++) {
        const px = x + 0.5 - x0, py = y + 0.5 - y0;
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / L));
        const ex = px - dx * t, ey = py - dy * t, rad = r0 + (r1 - r0) * t, q = (ex * ex + ey * ey) / (rad * rad);
        if (q > 1) continue;
        let l = ((-ex * 0.6 - ey * 0.7) / rad) * 0.45 + 0.55 + (o.bias ?? 0);
        if (o.tex) l += o.tex(x, y, t);
        this.px(x, y, r[Math.max(0, Math.min(r.length - 1, Math.floor(l * r.length + (bayer(x, y) - 0.5) * (o.dither ?? 0.3))))]);
      }
    return this;
  }
  // Tapered stroke along a Bézier through any number of control points,
  // shaded as one continuous surface.
  curve(pts, r0, r1, base, o = {}) {
    const n = pts.length / 2, steps = o.steps ?? 14;
    const r = Array.isArray(base) ? base.map(C) : ramp(base, o.spread ?? 1);
    const P = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, p = pts.slice();
      for (let k = n - 1; k > 0; k--) for (let j = 0; j < k * 2; j++) p[j] = p[j] + (p[j + 2] - p[j]) * t;
      P.push([p[0], p[1], r0 + (r1 - r0) * t]);
    }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y, rad] of P) { x0 = Math.min(x0, x - rad); y0 = Math.min(y0, y - rad); x1 = Math.max(x1, x + rad); y1 = Math.max(y1, y + rad); }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(this.w - 1, Math.ceil(x1)); y1 = Math.min(this.h - 1, Math.ceil(y1));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw <= 0 || bh <= 0) return this;
    const best = new Float32Array(bw * bh).fill(9), lit = new Float32Array(bw * bh), tt = new Float32Array(bw * bh);
    for (let i = 0; i < steps; i++) {
      const [ax, ay, ar] = P[i], [bx, by, br] = P[i + 1], m = Math.max(ar, br) + 1, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
      for (let y = Math.max(y0, Math.floor(Math.min(ay, by) - m)); y <= Math.min(y1, Math.ceil(Math.max(ay, by) + m)); y++)
        for (let x = Math.max(x0, Math.floor(Math.min(ax, bx) - m)); x <= Math.min(x1, Math.ceil(Math.max(ax, bx) + m)); x++) {
          const px = x + 0.5 - ax, py = y + 0.5 - ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / L));
          const ex = px - dx * t, ey = py - dy * t, rad = Math.max(0.35, ar + (br - ar) * t), q = (ex * ex + ey * ey) / (rad * rad);
          const k = (y - y0) * bw + x - x0;
          if (q <= 1 && q < best[k]) { best[k] = q; lit[k] = (-ex * 0.6 - ey * 0.7) / rad; tt[k] = (i + t) / steps; }
        }
    }
    for (let k = 0; k < best.length; k++) {
      if (best[k] > 1) continue;
      const x = x0 + (k % bw), y = y0 + ((k / bw) | 0);
      let l = lit[k] * 0.45 + 0.55 + (o.bias ?? 0);
      if (o.tex) l += o.tex(x, y, tt[k]);
      this.px(x, y, r[Math.max(0, Math.min(r.length - 1, Math.floor(l * r.length + (bayer(x, y) - 0.5) * (o.dither ?? 0.3))))]);
    }
    return this;
  }
  // ASCII stamp. map: char -> colour.
  stamp(rows, x, y, map, flip = false) {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[flip ? row.length - 1 - i : i];
        if (ch === '.' || ch === ' ') continue;
        const c = map[ch];
        if (c !== undefined) this.px(x + i, y + j, c);
      }
    }
    return this;
  }
  blit(src, x, y, flip = false) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < src.h; j++) {
      const ty = y + j; if (ty < 0 || ty >= this.h) continue;
      for (let i = 0; i < src.w; i++) {
        const c = src.d[j * src.w + (flip ? src.w - 1 - i : i)];
        if (c) this.px(x + i, ty, c);
      }
    }
    return this;
  }
  // Outline around opaque pixels. Selective outlines take a darkened neighbour.
  outline(c = null, o = {}) {
    const { w, h, d } = this, out = [];
    const fixed = c === null ? 0 : C(c);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (d[y * w + x] >>> 24 > 100) continue;
      let n = 0, lit = false;
      if (x > 0 && d[y * w + x - 1] >>> 24 > 100) n = d[y * w + x - 1];
      else if (y > 0 && d[(y - 1) * w + x] >>> 24 > 100) n = d[(y - 1) * w + x];
      else if (x < w - 1 && d[y * w + x + 1] >>> 24 > 100) { n = d[y * w + x + 1]; lit = true; }
      else if (y < h - 1 && d[(y + 1) * w + x] >>> 24 > 100) { n = d[(y + 1) * w + x]; lit = true; }
      if (!n) continue;
      out.push(y * w + x, fixed || mix(n, o.dark ?? '#140c20', lit ? (o.lit ?? 0.62) : (o.shade ?? 0.8)));
    }
    for (let i = 0; i < out.length; i += 2) d[out[i]] = out[i + 1];
    return this;
  }
  // Draw a part on its own layer, outline it, and composite: gives internal contours.
  part(fn, c = null, o) {
    const p = new Pix(this.w, this.h);
    fn(p);
    if (c !== false) p.outline(c, o);
    return this.blit(p, 0, 0);
  }
  map(fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x;
      if (this.d[i]) this.d[i] = fn(this.d[i], x, y);
    }
    return this;
  }
  // Recolour only where already painted.
  over(x, y, c) { if (this.get(x | 0, y | 0)) this.px(x, y, c); }
  clone() { const p = new Pix(this.w, this.h); p.d.set(this.d); return p; }
  flip() { const p = new Pix(this.w, this.h); p.blit(this, 0, 0, true); return p; }
  crop(x, y, w, h) { const p = new Pix(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.d[j * w + i] = this.get(x + i, y + j); return p; }
  canvas() {
    const cv = typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined'
      ? new OffscreenCanvas(this.w, this.h) : document.createElement('canvas');
    cv.width = this.w; cv.height = this.h;
    const g = cv.getContext('2d');
    g.putImageData(new ImageData(new Uint8ClampedArray(this.d.buffer, this.d.byteOffset, this.d.byteLength), this.w, this.h), 0, 0);
    return cv;
  }
}
