// Procedural gouache kit. Everything is seeded so a scene paints the same way twice.
export const W = 1600, H = 900;
export const TAU = Math.PI * 2;

export function rng(seed = 1) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.pick = list => list[Math.floor(r() * list.length)];
  r.jit = n => (r() * 2 - 1) * n;
  return r;
}

const cache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = cache.get(c);
  if (!v) {
    let h = c.slice(1);
    if (h.length === 3) h = [...h].map(x => x + x).join('');
    v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    cache.set(c, v);
  }
  return v;
}
export const css = (c, a = 1) => {
  const [r, g, b] = rgb(c);
  return a >= 1 ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${Math.max(0, a).toFixed(3)})`;
};
export function mix(a, b, t) {
  const x = rgb(a), y = rgb(b);
  return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
}
export const col = (c, a = 1) => (typeof c === 'string' && a >= 1 ? c : css(c, a));
// Warm light, cool shadow: the core of the palette.
export const lit = (c, t = 0.25, to = '#ffe2a8') => mix(c, to, t);
export const dim = (c, t = 0.3, to = '#1a1030') => mix(c, to, t);
export const vary = (r, c, amt = 0.08) => {
  const k = r.jit(amt);
  return k > 0 ? lit(c, k) : dim(c, -k);
};

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function lin(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => Array.isArray(s) && typeof s[0] === 'number' && s.length === 2
    ? gr.addColorStop(s[0], col(s[1])) : gr.addColorStop(i / (stops.length - 1), col(s)));
  return gr;
}
export function rad(g, x, y, r0, r1, stops) {
  const gr = g.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) => Array.isArray(s) && s.length === 2
    ? gr.addColorStop(s[0], col(s[1])) : gr.addColorStop(i / (stops.length - 1), col(s)));
  return gr;
}

export function poly(g, pts, fill, close = true) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
  if (fill) { g.fillStyle = typeof fill === 'object' && !Array.isArray(fill) ? fill : col(fill); g.fill(); }
}
// Catmull-rom through points.
export function blob(g, pts, fill, close = true, k = 1) {
  const n = pts.length;
  const at = i => (close ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  const end = close ? n : n - 1;
  for (let i = 0; i < end; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), s = k / 6;
    g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * s, p1[1] + (p2[1] - p0[1]) * s,
      p2[0] - (p3[0] - p1[0]) * s, p2[1] - (p3[1] - p1[1]) * s, p2[0], p2[1]);
  }
  if (close) g.closePath();
  if (fill) { g.fillStyle = typeof fill === 'object' && !Array.isArray(fill) ? fill : col(fill); g.fill(); }
}
export function ell(g, x, y, rx, ry, fill, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
  if (fill) { g.fillStyle = typeof fill === 'object' && !Array.isArray(fill) ? fill : col(fill); g.fill(); }
}
export function rect(g, x, y, w, h, fill) {
  g.fillStyle = typeof fill === 'object' && !Array.isArray(fill) ? fill : col(fill);
  g.fillRect(x, y, w, h);
}
export function line(g, pts, stroke, w = 2, smooth = false) {
  if (smooth && pts.length > 2) blob(g, pts, null, false); else poly(g, pts, null, false);
  g.strokeStyle = typeof stroke === 'object' && !Array.isArray(stroke) ? stroke : col(stroke);
  g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.stroke();
}
// A tapered brush stroke along a quadratic curve.
export function taper(g, x0, y0, cx, cy, x1, y1, w0, w1, fill, n = 10) {
  const L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    let dx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * u * (cy - y0) + 2 * t * (y1 - cy);
    const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const w = (w0 + (w1 - w0) * t) / 2;
    L.push([x - dy * w, y + dx * w]); R.push([x + dy * w, y - dx * w]);
  }
  poly(g, L.concat(R.reverse()), fill);
}
export function glow(g, x, y, r, c, a = 0.6, sy = 1) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y); g.scale(1, sy);
  g.fillStyle = rad(g, 0, 0, 0, r, [[0, css(c, a)], [0.25, css(c, a * 0.5)], [0.6, css(c, a * 0.14)], [1, css(c, 0)]]);
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}
export function haze(g, x, y, r, c, a = 0.5, sy = 1) {
  g.save();
  g.translate(x, y); g.scale(1, sy);
  g.fillStyle = rad(g, 0, 0, 0, r, [[0, css(c, a)], [0.5, css(c, a * 0.5)], [1, css(c, 0)]]);
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}
export function shade(g, x, y, rx, ry, a = 0.4, c = '#120a24') { haze(g, x, y, rx, c, a, ry / rx); }

// Scatter short dabs inside the current clip.
export function dabs(g, r, x, y, w, h, c, n = 60, { len = 18, wid = 5, ang = 0, spread = 0.3, amt = 0.12, a = 0.5 } = {}) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = x + r() * w, py = y + r() * h, t = ang + r.jit(spread), l = len * r.range(0.5, 1.3);
    g.strokeStyle = css(vary(r, c, amt), a * r.range(0.5, 1));
    g.lineWidth = wid * r.range(0.5, 1.4);
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(t) * l, py + Math.sin(t) * l); g.stroke();
  }
}
export function clipped(g, path, fn) {
  g.save(); path(); g.clip(); fn(); g.restore();
}

let grainTile;
export function grain(g, w = W, h = H, a = 0.1) {
  if (!grainTile) {
    grainTile = canvas(256, 256);
    const t = grainTile.getContext('2d'), img = t.createImageData(256, 256), r = rng(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + r.jit(90);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    t.putImageData(img, 0, 0);
    for (let i = 0; i < 160; i++) {
      const v = r() > 0.5 ? 255 : 0;
      t.fillStyle = `rgba(${v},${v},${v},0.12)`;
      t.beginPath(); t.ellipse(r() * 256, r() * 256, r.range(6, 30), r.range(2, 8), r.jit(0.5), 0, TAU); t.fill();
    }
  }
  g.save();
  g.globalCompositeOperation = 'overlay'; g.globalAlpha = a;
  g.fillStyle = g.createPattern(grainTile, 'repeat');
  g.fillRect(0, 0, w, h);
  g.restore();
}
export function vignette(g, a = 0.55, c = '#0d0820') {
  g.save();
  g.translate(W / 2, H / 2); g.scale(1, H / W * 1.15);
  g.fillStyle = rad(g, 0, 0, W * 0.3, W * 0.68, [[0, css(c, 0)], [1, css(c, a)]]);
  g.fillRect(-W, -H * 2, W * 2, H * 4);
  g.restore();
}

// ---------- scenery ----------
export function sky(g, stops, bottom = H) { rect(g, 0, 0, W, bottom, lin(g, 0, 0, 0, bottom, stops)); }

export function stars(g, r, n, bottom, c = '#fff6e0') {
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = Math.pow(r(), 1.4) * bottom, s = r() < 0.08 ? r.range(1.6, 2.6) : r.range(0.5, 1.4);
    ell(g, x, y, s, s, css(c, r.range(0.3, 0.95) * (1 - y / bottom * 0.7)));
    if (s > 1.8) {
      glow(g, x, y, 10, c, 0.35);
      line(g, [[x - 6, y], [x + 6, y]], css(c, 0.5), 1); line(g, [[x, y - 6], [x, y + 6]], css(c, 0.5), 1);
    }
  }
}

export function moon(g, r, x, y, R, c = '#fff3cf', halo = '#ffd9a0') {
  glow(g, x, y, R * 6, halo, 0.32);
  glow(g, x, y, R * 2.4, halo, 0.4);
  ell(g, x, y, R, R, rad(g, x - R * 0.3, y - R * 0.3, R * 0.1, R * 1.4, ['#fffdf0', c, mix(c, '#d9a070', 0.5)]));
  clipped(g, () => ell(g, x, y, R, R), () => {
    for (let i = 0; i < 14; i++) {
      const a = r() * TAU, d = r() * R * 0.85, s = R * r.range(0.06, 0.26);
      ell(g, x + Math.cos(a) * d, y + Math.sin(a) * d, s, s * 0.85, css('#c89a78', r.range(0.12, 0.26)));
    }
    ell(g, x + R * 0.45, y + R * 0.4, R, R, css('#b08090', 0.12));
  });
}

// Billowing cloud bank lit from one side.
export function cloud(g, r, x, y, w, h, { base, light, dark, lx = -0.5, a = 1, flat = 0.25 }) {
  const puffs = [];
  const n = Math.max(6, Math.round(w / (h * 0.32)));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), env = Math.sin(Math.PI * (0.08 + t * 0.84));
    const s = h * (0.28 + 0.5 * env) * r.range(0.7, 1.2);
    puffs.push([x + (t - 0.5) * w + r.jit(h * 0.1), y - s * r.range(0.3, 0.9) * (0.5 + env), s]);
  }
  for (let i = 0; i < n * 0.6; i++) {
    const p = r.pick(puffs), s = p[2] * r.range(0.4, 0.7);
    puffs.push([p[0] + r.jit(p[2] * 0.8), p[1] - p[2] * r.range(0.4, 0.8), s]);
  }
  const pad = h * 1.6, cw = w + pad * 2, ch = h * 4;
  const c = canvas(cw / 2, ch / 2), t = c.getContext('2d');
  t.scale(0.5, 0.5); t.translate(cw / 2 - x, ch * 0.8 - y);
  const shape = () => {
    t.beginPath();
    for (const [px, py, s] of puffs) { t.moveTo(px + s, py); t.arc(px, py, s, 0, TAU); }
    t.rect(x - w / 2, y - h * 0.3, w, h * 0.3 + h * flat);
  };
  t.save(); t.beginPath(); t.rect(x - cw, y - ch, cw * 2, ch + h * flat); t.clip();
  shape(); t.fillStyle = col(dark); t.fill();
  shape(); t.clip();
  for (const [px, py, s] of puffs) ell(t, px + lx * s * 0.25, py - s * 0.28, s * 0.95, s * 0.9, col(base));
  for (const [px, py, s] of puffs) {
    t.fillStyle = rad(t, px + lx * s * 0.6, py - s * 0.6, 0, s * 1.1, [[0, css(light, 0.95)], [0.6, css(light, 0.35)], [1, css(light, 0)]]);
    t.fillRect(px - s * 1.8, py - s * 1.8, s * 3.6, s * 3.6);
  }
  t.fillStyle = lin(t, 0, y - h * 0.7, 0, y + h * flat, [css(dark, 0), css(dark, 0.85)]);
  t.fillRect(x - cw, y - h, cw * 2, h * 2);
  t.restore();
  g.save(); g.globalAlpha = a;
  g.drawImage(c, x - cw / 2, y - ch * 0.8, cw, ch);
  g.restore();
}

export function streak(g, r, x, y, w, c, a = 0.4, th = 8) {
  for (let i = 0; i < 7; i++) {
    const ww = w * r.range(0.3, 0.7);
    haze(g, x + r.jit(w * 0.3), y + r.jit(th), ww, c, a, (th * r.range(0.6, 1.6)) / ww);
  }
}

export function ridge(g, r, pts, fill, rough = 10, bottom = H) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 22));
    for (let j = 0; j < n; j++) out.push([x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n + (j ? r.jit(rough) : 0)]);
  }
  out.push(pts[pts.length - 1]);
  const shape = [...out, [out[out.length - 1][0], bottom], [out[0][0], bottom]];
  poly(g, shape, fill);
  return shape;
}

export function sea(g, r, top, bottom, stops, { glint = '#ffe9b8', gx = W / 2, spread = 160, n = 260, dark = '#1a1440' } = {}) {
  rect(g, 0, top, W, bottom - top, lin(g, 0, top, 0, bottom, stops));
  for (let i = 0; i < n; i++) {
    const t = Math.pow(r(), 1.5), y = top + t * (bottom - top), x = r() * W, l = 8 + t * 70 * r.range(0.5, 1.4);
    line(g, [[x, y], [x + l, y]], css(r() < 0.5 ? dark : glint, r() < 0.5 ? 0.18 : 0.1), 1 + t * 3);
  }
  if (gx != null) {
    haze(g, gx, top + 10, spread * 2.2, glint, 0.25, 0.12);
    for (let i = 0; i < 170; i++) {
      const t = Math.pow(r(), 1.3), y = top + 2 + t * (bottom - top);
      const x = gx + (r() + r() + r() - 1.5) * spread * (0.35 + t * 1.1), l = (6 + t * 46) * r.range(0.4, 1.3);
      line(g, [[x - l / 2, y], [x + l / 2, y]], css(glint, r.range(0.25, 0.8) * (1 - t * 0.6)), 1.2 + t * 3.2);
    }
  }
}

// Foliage clump built from many leaf dabs, lit from (lx, ly).
export function foliage(g, r, x, y, rx, ry, { base, light, dark, n = 90, leaf = 16, lx = -0.6, ly = -0.8 }) {
  const lobes = [];
  for (let i = 0; i < 7; i++) {
    const a = r() * TAU, d = r() * 0.55;
    lobes.push([x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d, r.range(0.4, 0.6)]);
  }
  for (const [px, py, s] of lobes) ell(g, px, py, rx * s, ry * s, dark);
  const items = [];
  for (let i = 0; i < n; i++) {
    const [px, py, s] = r.pick(lobes), a = r() * TAU, d = Math.sqrt(r()) * 1.05;
    const qx = px + Math.cos(a) * rx * s * d, qy = py + Math.sin(a) * ry * s * d;
    const k = ((qx - x) / rx) * lx + ((qy - y) / ry) * ly + ((qx - px) / (rx * s)) * lx * 0.5 + ((qy - py) / (ry * s)) * ly * 0.5;
    items.push([qx, qy, k + r.jit(0.35)]);
  }
  items.sort((a, b) => a[2] - b[2]);
  for (const [qx, qy, k] of items) {
    const c = k < -0.3 ? mix(dark, base, 0.3) : k < 0.45 ? mix(dark, base, Math.min(1, 0.6 + (k + 0.3) * 0.6)) : mix(base, light, Math.min(1, (k - 0.45) * 1.6));
    const s = leaf * r.range(0.6, 1.3);
    ell(g, qx, qy, s, s * 0.55, c, r() * Math.PI);
  }
}

export function frond(g, r, x, y, ang, len, droop, { base, light, dark, width = 0.26, n = 16 }) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const cx = x + dx * len * 0.55, cy = y + dy * len * 0.55 - len * 0.18;
  const ex = x + dx * len, ey = y + dy * len + droop * len;
  const P = t => { const u = 1 - t; return [u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey]; };
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), [px, py] = P(t), [qx, qy] = P(t + 0.02);
      let tx = qx - px, ty = qy - py; const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
      const l = len * width * Math.sin(Math.PI * (0.12 + t * 0.85)) * r.range(0.85, 1.15) + 6;
      const nx = -ty * side, ny = tx * side;
      const ox = px + (nx * 0.8 + tx * 0.75) * l, oy = py + (ny * 0.8 + ty * 0.75) * l + l * 0.45;
      const up = ny < 0;
      taper(g, px, py, px + nx * l * 0.6 + tx * l * 0.2, py + ny * l * 0.6 - l * 0.05, ox, oy, len * 0.075, 1,
        up ? mix(base, light, r.range(0.2, 0.8)) : mix(dark, base, r.range(0.2, 0.9)), 5);
    }
  }
  taper(g, x, y, cx, cy, ex, ey, Math.max(3, len * 0.03), 1, dark, 12);
}

export function palm(g, r, x, y, h, lean, o) {
  const tx = x + lean, ty = y - h, cx = x + lean * 0.1, cy = y - h * 0.6;
  const trunk = o.trunk || '#6b4a3a';
  taper(g, x, y, cx, cy, tx, ty, h * 0.085, h * 0.045, dim(trunk, 0.35), 16);
  taper(g, x - h * 0.012, y, cx - h * 0.012, cy, tx - h * 0.006, ty, h * 0.05, h * 0.025, trunk, 16);
  for (let i = 1; i < 22; i++) {
    const t = i / 22, u = 1 - t, px = u * u * x + 2 * u * t * cx + t * t * tx, py = u * u * y + 2 * u * t * cy + t * t * ty;
    const w = h * (0.085 - 0.04 * t) / 2;
    line(g, [[px - w, py], [px, py + 4], [px + w, py]], css(dim(trunk, 0.6), 0.6), 2.5, true);
    line(g, [[px - w * 0.8, py - 3], [px - w * 0.1, py]], css(lit(trunk, 0.4), 0.45), 2);
  }
  const L = h * (o.reach || 0.5);
  const back = { base: o.dark, light: o.base, dark: dim(o.dark, 0.3) };
  for (const a of [-2.6, -2.0, -1.2, -0.5, 0.2, 2.9]) frond(g, r, tx, ty, a + r.jit(0.12), L * r.range(0.85, 1.05), 0.45, back);
  for (let i = 0; i < 3; i++) ell(g, tx + (i - 1) * h * 0.03, ty + h * 0.035, h * 0.024, h * 0.027, dim(trunk, 0.4));
  for (const a of [-2.9, -2.3, -1.6, -0.85, -0.2, 0.5, 2.6]) frond(g, r, tx, ty, a + r.jit(0.12), L * r.range(0.8, 1.1), a > -2.4 && a < -0.7 ? 0.5 : 0.38, o);
}

export function bigLeaf(g, x, y, ang, len, wid, base, light, dark, bend = 0.15) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const b = len * bend;
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.25, -wid * 1.2, len * 0.7, -wid + b * 0.3, len, b);
  g.bezierCurveTo(len * 0.7, wid + b * 0.3, len * 0.25, wid * 1.2, 0, 0);
  g.fillStyle = lin(g, 0, -wid, len * 0.3, wid, [light, base, dark]); g.fill();
  g.save(); g.clip();
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, 0, len, b); g.lineTo(len, wid * 2); g.lineTo(0, wid * 2);
  g.fillStyle = css(dark, 0.45); g.fill();
  for (let i = 1; i < 9; i++) {
    const t = i / 9, px = len * t, py = b * t * t;
    line(g, [[px, py], [px + len * 0.12, py - wid]], css(dark, 0.35), 2);
    line(g, [[px, py], [px + len * 0.12, py + wid]], css(dark, 0.5), 2);
  }
  g.restore();
  taper(g, 0, 0, len * 0.5, 0, len, b, Math.max(2, wid * 0.1), 0.5, css(light, 0.8));
  g.restore();
}

// Weathered plank quad.
export function planks(g, r, x, y, w, h, c, { vertical = false, size = 26, gap = '#1c1020', amt = 0.14 } = {}) {
  rect(g, x, y, w, h, gap);
  const span = vertical ? w : h;
  for (let o = 0; o < span; o += size) {
    const s = Math.min(size, span - o) - 2, k = vary(r, c, amt);
    const [px, py, pw, ph] = vertical ? [x + o, y, s, h] : [x, y + o, w, s];
    rect(g, px, py, pw, ph, vertical ? lin(g, px, 0, px + pw, 0, [lit(k, 0.12), k, dim(k, 0.18)]) : lin(g, 0, py, 0, py + ph, [lit(k, 0.14), k, dim(k, 0.2)]));
    const n = Math.round((vertical ? h : w) / 30);
    for (let i = 0; i < n; i++) {
      const a = r() * (vertical ? h : w), b = r() * s, l = r.range(20, 90);
      const cc = css(r() < 0.6 ? dim(k, 0.4) : lit(k, 0.3), 0.35);
      if (vertical) line(g, [[px + b, py + a], [px + b + r.jit(1.5), Math.min(py + ph, py + a + l)]], cc, 1.5);
      else line(g, [[px + a, py + b], [Math.min(px + pw, px + a + l), py + b + r.jit(1.5)]], cc, 1.5);
    }
    if (r() < 0.5) {
      const a = r() * (vertical ? h : w);
      if (vertical) ell(g, px + s / 2, py + a, 3, 6, css(dim(k, 0.5), 0.6)); else ell(g, px + a, py + s / 2, 6, 3, css(dim(k, 0.5), 0.6));
    }
  }
}

// Floor boards converging on a vanishing point.
export function floor(g, r, top, bottom, c, { vx = W / 2, vy = top - 500, n = 26, across = false, x0 = -1400, x1 = W + 1400 } = {}) {
  rect(g, 0, top, W, bottom - top, dim(c, 0.6));
  if (across) {
    let y = top, s = 12;
    while (y < bottom) {
      let x = -r() * 300;
      while (x < W) {
        const l = r.range(220, 480) * (0.6 + s / 30), k = vary(r, c, 0.13);
        rect(g, x, y, l - 3, s - 2, lin(g, 0, y, 0, y + s, [lit(k, 0.15), k, dim(k, 0.15)]));
        for (let i = 0; i < 5; i++) {
          const gx = x + r() * l, gy = y + r() * (s - 3);
          line(g, [[gx, gy], [Math.min(x + l - 4, gx + r.range(30, 120)), gy]], css(dim(k, 0.4), 0.35), 1.5);
        }
        x += l;
      }
      y += s; s *= 1.16;
    }
    return;
  }
  const step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * step, b = a + step - 5, k = vary(r, c, 0.13);
    const X = (x, y) => vx + (x - vx) * ((y - vy) / (bottom - vy));
    poly(g, [[X(a, top), top], [X(b, top), top], [b, bottom], [a, bottom]], lin(g, 0, top, 0, bottom, [dim(k, 0.2), k, lit(k, 0.06)]));
    for (let j = 0; j < 6; j++) {
      const u = a + r() * (step - 8), y = top + r() * (bottom - top), y2 = Math.min(bottom, y + r.range(30, 120));
      line(g, [[X(u, y), y], [X(u, y2), y2]], css(dim(k, 0.45), 0.35), 1.6);
    }
    const y = top + (bottom - top) * r.range(0.15, 0.95);
    line(g, [[X(a, y), y], [X(b, y), y]], css(dim(k, 0.6), 0.9), 2.5);
  }
}

export function stones(g, r, x, y, w, h, c, { size = 40, mortar = null, round = 0.25 } = {}) {
  rect(g, x, y, w, h, mortar || dim(c, 0.55));
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let row = 0, py = y; py < y + h; row++, py += size) {
    let px = x - r() * size;
    while (px < x + w) {
      const sw = size * r.range(1.1, 2.1), k = vary(r, c, 0.14), m = 2.5;
      const q = [[px + m + r() * 4, py + m + r() * 3], [px + sw / 2, py + m], [px + sw - m - r() * 4, py + m + r() * 3], [px + sw - m, py + size / 2],
        [px + sw - m - r() * 4, py + size - m], [px + sw / 2, py + size - m + 1], [px + m + r() * 4, py + size - m], [px + m, py + size / 2]];
      blob(g, q, lin(g, px, py, px + sw * 0.4, py + size, [lit(k, 0.2), k, dim(k, 0.3)]), true, 0.4 + round * 2);
      line(g, [[px + 8, py + 6], [px + sw - 10, py + 6]], css(lit(k, 0.45), 0.4), 2);
      if (r() < 0.3) ell(g, px + r() * sw, py + r() * size, r.range(3, 9), r.range(2, 5), css(dim(k, 0.4), 0.3));
      px += sw;
    }
  }
  g.restore();
}

export function rock(g, r, x, y, w, h, c, { light = lit(c, 0.3), dark = dim(c, 0.45), lx = -1 } = {}) {
  const pts = [[x - w / 2, y], [x - w * 0.46, y - h * r.range(0.4, 0.6)], [x - w * r.range(0.15, 0.3), y - h * r.range(0.85, 1)],
    [x + w * r.range(0.05, 0.25), y - h * r.range(0.8, 0.98)], [x + w * 0.45, y - h * r.range(0.35, 0.6)], [x + w / 2, y]];
  poly(g, pts, c);
  const mid = [x + w * 0.05 * -lx, y - h * 0.45], foot = [x + w * 0.1 * -lx, y];
  if (lx < 0) {
    poly(g, [pts[1], pts[2], pts[3], mid], light);
    poly(g, [pts[3], pts[4], pts[5], foot, mid], dark);
  } else {
    poly(g, [pts[2], pts[3], pts[4], mid], light);
    poly(g, [pts[2], pts[1], pts[0], foot, mid], dark);
  }
  clipped(g, () => poly(g, pts), () => dabs(g, r, x - w / 2, y - h, w, h, c, Math.round(w * h / 500), { len: w * 0.12, wid: 4, ang: 1.2 * -lx, a: 0.35 }));
  return pts;
}

export function barrel(g, x, y, s, c = '#8a5a36', hoop = '#3a3440') {
  const w = 46 * s, h = 120 * s;
  shade(g, x, y, w * 1.5, 14 * s, 0.5);
  const body = () => { g.beginPath(); g.moveTo(x - w * 0.8, y - h); g.quadraticCurveTo(x - w * 1.25, y - h / 2, x - w * 0.8, y); g.quadraticCurveTo(x, y + 12 * s, x + w * 0.8, y); g.quadraticCurveTo(x + w * 1.25, y - h / 2, x + w * 0.8, y - h); g.closePath(); };
  body(); g.fillStyle = lin(g, x - w, 0, x + w, 0, [dim(c, 0.2), lit(c, 0.25), c, dim(c, 0.55)]); g.fill();
  clipped(g, body, () => {
    for (let i = -2; i <= 2; i++) line(g, [[x + i * w * 0.3, y - h], [x + i * w * 0.42, y - h / 2], [x + i * w * 0.3, y + 8]], css(dim(c, 0.6), 0.5), 2 * s, true);
    for (const t of [0.18, 0.5, 0.82]) {
      const yy = y - h * t;
      g.beginPath(); g.moveTo(x - w * 1.2, yy - 6 * s); g.quadraticCurveTo(x, yy + 12 * s, x + w * 1.2, yy - 6 * s);
      g.strokeStyle = col(hoop); g.lineWidth = 9 * s; g.stroke();
      g.strokeStyle = css(lit(hoop, 0.5), 0.5); g.lineWidth = 2 * s; g.beginPath(); g.moveTo(x - w * 0.7, yy - 3 * s); g.quadraticCurveTo(x - w * 0.4, yy + 1 * s, x - w * 0.1, yy + 1 * s); g.stroke();
    }
  });
  ell(g, x, y - h, w * 0.8, 11 * s, lit(c, 0.2));
  ell(g, x, y - h + 1, w * 0.66, 8 * s, dim(c, 0.15));
}

export function crate(g, r, x, y, w, h, c = '#9a6a40', d = 0.3) {
  shade(g, x + w / 2, y, w * 0.75, 16, 0.5);
  const dx = w * d * 0.6, dy = -h * d * 0.5;
  poly(g, [[x + w, y], [x + w + dx, y + dy], [x + w + dx, y - h + dy], [x + w, y - h]], dim(c, 0.45));
  poly(g, [[x, y - h], [x + dx, y - h + dy], [x + w + dx, y - h + dy], [x + w, y - h]], lit(c, 0.22));
  planks(g, r, x, y - h, w, h, dim(c, 0.12), { size: h / 4 });
  const b = Math.max(8, w * 0.12);
  g.strokeStyle = col(lit(c, 0.08)); g.lineWidth = b; g.lineJoin = 'miter';
  g.strokeRect(x + b / 2, y - h + b / 2, w - b, h - b);
  line(g, [[x + b, y - b], [x + w - b, y - h + b]], lit(c, 0.02), b);
  g.strokeStyle = css(dim(c, 0.6), 0.7); g.lineWidth = 2; g.strokeRect(x, y - h, w, h); g.strokeRect(x + b, y - h + b, w - 2 * b, h - 2 * b);
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ell(g, x + b / 2 + i * (w - b), y - h + b / 2 + j * (h - b), 2.2, 2.2, '#2a2030');
}

export function rope(g, x0, y0, x1, y1, sag, c = '#c8a878', w = 5) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + sag * 2;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1);
  g.strokeStyle = col(dim(c, 0.5)); g.lineWidth = w + 2; g.stroke();
  g.strokeStyle = col(c); g.lineWidth = w; g.stroke();
  g.setLineDash([w * 0.8, w * 1.1]); g.strokeStyle = css(dim(c, 0.45), 0.7); g.lineWidth = w * 0.7; g.stroke(); g.setLineDash([]);
}
export function coil(g, x, y, s, c = '#c8a878') {
  shade(g, x, y + 4, 60 * s, 16 * s, 0.5);
  for (let i = 0; i < 4; i++) {
    const rx = (46 - i * 5) * s, yy = y - i * 7 * s;
    g.beginPath(); g.ellipse(x, yy, rx, rx * 0.36, 0, 0, TAU);
    g.strokeStyle = col(dim(c, 0.5)); g.lineWidth = 11 * s; g.stroke();
    g.strokeStyle = col(c); g.lineWidth = 8 * s; g.stroke();
    g.setLineDash([5 * s, 6 * s]); g.strokeStyle = css(dim(c, 0.4), 0.6); g.lineWidth = 6 * s; g.stroke(); g.setLineDash([]);
  }
}

export function lantern(g, x, y, s = 1, c = '#ffc860', on = true) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const iron = '#2a2030';
  g.strokeStyle = iron; g.lineWidth = 3; g.beginPath(); g.arc(0, -34, 7, 0, TAU); g.stroke();
  poly(g, [[-8, -28], [8, -28], [18, -16], [-18, -16]], iron);
  poly(g, [[-14, -16], [14, -16], [11, 18], [-11, 18]], on ? rad(g, 0, 2, 1, 22, ['#fffbe0', c, mix(c, '#c0501c', 0.6)]) : lin(g, -14, 0, 14, 0, ['#6a7890', '#39405a']));
  for (const k of [-14, 0, 14]) line(g, [[k, -16], [k * 0.8, 18]], iron, 3);
  poly(g, [[-15, 17], [15, 17], [9, 26], [-9, 26]], iron);
  g.restore();
}

export function windowLit(g, x, y, w, h, { c = '#ffbf5a', frame = '#3a2430', arch = false, shutters = null, cross = true } = {}) {
  const path = (p = 0) => {
    g.beginPath();
    if (arch) { g.moveTo(x - p, y + h + p); g.lineTo(x - p, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2 + p, Math.PI, 0); g.lineTo(x + w + p, y + h + p); g.closePath(); }
    else g.rect(x - p, y - p, w + 2 * p, h + 2 * p);
  };
  if (shutters) for (const sx of [x - w * 0.55 - 4, x + w + 4 + w * 0.05]) {
    rect(g, sx, y, w * 0.5, h, shutters);
    for (let i = 6; i < h - 4; i += 9) line(g, [[sx + 4, y + i], [sx + w * 0.5 - 4, y + i]], css(dim(shutters, 0.5), 0.7), 2.5);
  }
  path(6); g.fillStyle = col(frame); g.fill();
  path(0); g.fillStyle = rad(g, x + w / 2, y + h * 0.6, 2, Math.max(w, h) * 0.8, ['#fff4c0', c, mix(c, '#b84a20', 0.65)]); g.fill();
  if (cross) {
    clipped(g, () => path(0), () => {
      line(g, [[x + w / 2, y], [x + w / 2, y + h]], frame, 4);
      line(g, [[x, y + h * 0.55], [x + w, y + h * 0.55]], frame, 4);
    });
  }
  rect(g, x - 10, y + h + 4, w + 20, 8, lit(frame, 0.2));
  glow(g, x + w / 2, y + h / 2, Math.max(w, h) * 1.7, c, 0.3);
}

// A crooked storybook house front.
export function house(g, r, x, y, w, h, o = {}) {
  const { wall = '#d8b48a', roof = '#a8483a', beam = '#4a2e30', lean = r.jit(14), roofH = h * 0.45, side = 0, windows = 2, lit: on = 0.8, glowC = '#ffbf5a', over = 22 } = o;
  g.save();
  g.translate(x, y); g.transform(1, 0, -lean / h, 1, 0, 0);
  if (side) {
    poly(g, [[w, 0], [w + side, -Math.abs(side) * 0.25], [w + side, -h - Math.abs(side) * 0.1], [w, -h]], dim(wall, 0.45));
  }
  rect(g, 0, -h, w, h, lin(g, 0, -h, w, 0, [lit(wall, 0.12), wall, dim(wall, 0.25)]));
  clipped(g, () => { g.beginPath(); g.rect(0, -h, w, h); }, () => {
    dabs(g, r, 0, -h, w, h, wall, Math.round(w * h / 700), { len: 26, wid: 9, amt: 0.14, a: 0.4, spread: 1.5 });
    for (let i = 0; i < 5; i++) {
      const px = r() * w, py = -r() * h;
      for (let j = 0; j < 4; j++) rect(g, px + (j % 2) * 16 + (j > 1 ? 8 : 0), py + (j > 1 ? 11 : 0), 14, 9, css(dim(wall, 0.3), 0.5));
    }
    rect(g, 0, -h, w, 40, lin(g, 0, -h, 0, -h + 40, [css('#1a1030', 0.5), css('#1a1030', 0)]));
    rect(g, 0, -50, w, 50, lin(g, 0, -50, 0, 0, [css('#1a1030', 0), css('#1a1030', 0.4)]));
  });
  if (o.timber !== false) {
    for (const bx of [0, w - 10]) rect(g, bx, -h, 10, h, beam);
    rect(g, 0, -h, w, 10, beam);
    if (h > 220) rect(g, -4, -h * 0.52, w + 8, 11, beam);
  }
  const rows = h > 220 ? 2 : 1;
  if (windows) for (let j = 0; j < rows; j++) for (let i = 0; i < windows; i++) {
    if (j === 0 && o.skipLow) continue;
    const ww = Math.min(54, w / (windows * 2.1)), wh = ww * 1.35;
    const wx = (w / windows) * (i + 0.5) - ww / 2, wy = rows === 2 ? (j ? -h * 0.52 - (h * 0.48 - wh) / 2 - wh + 4 : -h * 0.4) : -h * 0.72;
    if (r() < on) windowLit(g, wx, wy, ww, wh, { c: glowC, frame: beam, shutters: o.shutters, arch: o.arch });
    else { rect(g, wx - 5, wy - 5, ww + 10, wh + 10, beam); rect(g, wx, wy, ww, wh, lin(g, wx, wy, wx + ww, wy + wh, ['#4a4a78', '#231c3c'])); line(g, [[wx + ww / 2, wy], [wx + ww / 2, wy + wh]], beam, 4); }
  }
  // roof
  const top = -h - roofH, inset = o.gable ? w / 2 : w * 0.18;
  const rp = o.gable ? [[-over, -h + 8], [w / 2, top], [w + over, -h + 8]] : [[-over, -h + 6], [inset, top], [w - inset, top + r.jit(6)], [w + over, -h + 6]];
  if (o.chimney) { rect(g, w * 0.68, top - 20, 30, roofH, dim(wall, 0.35)); rect(g, w * 0.68 - 5, top - 28, 40, 12, dim(wall, 0.5)); }
  poly(g, rp, lin(g, 0, top, 0, -h, [lit(roof, 0.18), roof, dim(roof, 0.3)]));
  clipped(g, () => poly(g, rp), () => {
    const rowsN = Math.max(3, Math.round(roofH / 16));
    for (let j = 0; j < rowsN; j++) {
      const yy = top + (j + 1) * (roofH + 8) / rowsN;
      for (let xx = -over - (j % 2) * 10; xx < w + over; xx += 20) {
        g.beginPath(); g.arc(xx + 10, yy - 8, 10, 0, Math.PI);
        g.fillStyle = css(vary(r, roof, 0.2), 0.8); g.fill();
        g.strokeStyle = css(dim(roof, 0.55), 0.6); g.lineWidth = 2; g.stroke();
      }
    }
    rect(g, -over, top, w + over * 2, roofH + 10, lin(g, 0, 0, w, 0, [css('#ffe0a0', 0.12), css('#1a1030', 0.35)]));
  });
  line(g, rp, dim(roof, 0.5), 6);
  g.restore();
}

export function bottle(g, x, y, s, c, kind = 0, a = 1) {
  g.save(); g.translate(x, y); g.scale(s, s); g.globalAlpha *= a;
  const fill = lin(g, -12, 0, 12, 0, [lit(c, 0.35), c, dim(c, 0.5)]);
  g.beginPath();
  if (kind === 0) { g.moveTo(-10, 0); g.lineTo(-10, -26); g.quadraticCurveTo(-10, -34, -4, -37); g.lineTo(-4, -48); g.lineTo(4, -48); g.lineTo(4, -37); g.quadraticCurveTo(10, -34, 10, -26); g.lineTo(10, 0); }
  else if (kind === 1) { g.moveTo(-8, 0); g.bezierCurveTo(-22, -8, -18, -28, -4, -30); g.lineTo(-4, -42); g.lineTo(4, -42); g.lineTo(4, -30); g.bezierCurveTo(18, -28, 22, -8, 8, 0); }
  else { g.moveTo(-12, 0); g.lineTo(-12, -22); g.lineTo(-8, -26); g.lineTo(-8, -31); g.lineTo(8, -31); g.lineTo(8, -26); g.lineTo(12, -22); g.lineTo(12, 0); }
  g.closePath(); g.fillStyle = fill; g.fill();
  const top = kind === 0 ? -48 : kind === 1 ? -42 : -31;
  rect(g, kind === 2 ? -9 : -4, top - 6, kind === 2 ? 18 : 8, 7, '#b88a58');
  line(g, [[-6, -6], [-6, -22]], 'rgba(255,255,255,0.55)', 2.5);
  if (kind !== 1) rect(g, -7, -20, 14, 10, 'rgba(245,230,200,0.8)');
  g.restore();
}

export function text(g, s, x, y, size, fill, { font = 'Eczar', align = 'center', stroke = null, sw = 4, rot = 0, weight = 800 } = {}) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.font = `${weight} ${size}px ${font}, Georgia, serif`; g.textAlign = align; g.textBaseline = 'middle';
  if (stroke) { g.strokeStyle = col(stroke); g.lineWidth = sw; g.lineJoin = 'round'; g.strokeText(s, 0, 0); }
  g.fillStyle = col(fill); g.fillText(s, 0, 0);
  g.restore();
}

// Soft-edged shaft of light from (x, y) spreading to (x2, y2).
export function shaft(g, x, y, w0, x2, y2, w1, c, a = 0.15) {
  g.save(); g.globalCompositeOperation = 'lighter';
  const n = 7;
  for (let i = 0; i < n; i++) {
    const k = 1 - i / n;
    poly(g, [[x - w0 * k / 2, y], [x + w0 * k / 2, y], [x2 + w1 * k / 2, y2], [x2 - w1 * k / 2, y2]], lin(g, x, y, x2, y2, [css(c, a / n * 1.6), css(c, a / n), css(c, 0)]));
  }
  g.restore();
}
