// Paints lumps of coal for the packing board. Sprites are drawn once per lump
// in cell space and reused at any rotation.
import { SHAPES, decode, rng, hash } from '../coal.js';

export const PX = 72; // sprite pixels per cell
const PAD = 10;
export const TINTS = [
  { base: [34, 35, 39], hi: [150, 160, 178], edge: '#8f98a8', gloss: 0.55 },
  { base: [30, 33, 40], hi: [140, 165, 205], edge: '#7f9cc4', gloss: 0.7 },
  { base: [52, 43, 37], hi: [150, 128, 108], edge: '#b08e6c', gloss: 0.25 },
  { base: [38, 35, 30], hi: [190, 165, 110], edge: '#d1a94a', gloss: 0.55 },
  { base: [36, 40, 50], hi: [200, 220, 255], edge: '#b9d0ff', gloss: 1.0 },
  { base: [16, 14, 20], hi: [210, 180, 255], edge: '#c9a0ff', gloss: 1.0 },
];
const cache = new Map();
const css = (c, k = 1, a = 1) => `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;

// Outline loops of a polyomino, clockwise in y-down space.
export function outlines(cells) {
  const has = new Set(cells.map(([x, y]) => x + ',' + y)), edges = new Map();
  const add = (x0, y0, x1, y1) => { const k = x0 + ',' + y0; (edges.get(k) || edges.set(k, []).get(k)).push([x1, y1]); };
  for (const [x, y] of cells) {
    if (!has.has(x + ',' + (y - 1))) add(x, y, x + 1, y);
    if (!has.has(x + 1 + ',' + y)) add(x + 1, y, x + 1, y + 1);
    if (!has.has(x + ',' + (y + 1))) add(x + 1, y + 1, x, y + 1);
    if (!has.has(x - 1 + ',' + y)) add(x, y + 1, x, y);
  }
  const loops = [];
  while (edges.size) {
    const start = edges.keys().next().value; let [x, y] = start.split(',').map(Number); const loop = [];
    for (let guard = 0; guard < 200; guard++) {
      const k = x + ',' + y, list = edges.get(k); if (!list) break;
      loop.push([x, y]); const n = list.pop(); if (!list.length) edges.delete(k);
      [x, y] = n;
    }
    loops.push(loop);
  }
  return loops;
}

// A chipped contour: inset, corners knocked off, edges roughened.
function contour(cells, r, inset, rough) {
  const pts = [];
  const loop = outlines(cells)[0], n = loop.length;
  for (let i = 0; i < n; i++) {
    const p = loop[i], a = loop[(i + n - 1) % n], b = loop[(i + 1) % n];
    const d1 = [p[0] - a[0], p[1] - a[1]], d2 = [b[0] - p[0], b[1] - p[1]];
    // inward normal of a clockwise edge is (-dy, dx)
    const n1 = [-d1[1], d1[0]], n2 = [-d2[1], d2[0]];
    const turn = d1[0] * d2[1] - d1[1] * d2[0];
    const ox = (n1[0] + n2[0]) * inset * (turn ? 1 : 0.5), oy = (n1[1] + n2[1]) * inset * (turn ? 1 : 0.5);
    if (turn > 0) { // convex corner: knock it off
      const c1 = 0.1 + r() * 0.16 * rough * 2, c2 = 0.1 + r() * 0.16 * rough * 2;
      pts.push([p[0] + ox - d1[0] * c1, p[1] + oy - d1[1] * c1], [p[0] + ox + d2[0] * c2, p[1] + oy + d2[1] * c2]);
    } else pts.push([p[0] + ox, p[1] + oy]);
    for (let s = 1; s < 4; s++) {
      const t = s / 4 + (r() - 0.5) * 0.1, j = (r() - 0.35) * 0.09 * rough;
      pts.push([p[0] + d2[0] * t + n2[0] * (inset + j), p[1] + d2[1] * t + n2[1] * (inset + j)]);
    }
  }
  return pts;
}
function path(x, pts, k = PX, o = PAD) {
  x.beginPath();
  pts.forEach(([a, b], i) => (i ? x.lineTo(o + a * k, o + b * k) : x.moveTo(o + a * k, o + b * k)));
  x.closePath();
}

export function sprite(code) {
  let c = cache.get(code);
  if (c) return c;
  const d = decode(code), sh = SHAPES[d.shape], T = TINTS[d.grade], r = rng(hash(d.shape, d.v, d.grade, 5));
  c = document.createElement('canvas'); c.width = sh.w * PX + PAD * 2; c.height = sh.h * PX + PAD * 2;
  const x = c.getContext('2d');
  const outer = contour(sh.cells, r, 0.035, 1);
  const X = (v) => PAD + v * PX;
  // body
  path(x, outer); x.fillStyle = css(T.base, 0.55); x.fill();
  x.save(); path(x, outer); x.clip();
  x.fillStyle = css(T.base); x.fillRect(0, 0, c.width, c.height);
  // bedding streaks
  const ang = (r() - 0.5) * 0.9;
  x.save(); x.translate(c.width / 2, c.height / 2); x.rotate(ang);
  const R = Math.max(c.width, c.height);
  for (let yy = -R; yy < R; yy += 3 + r() * 12) { const k = 0.6 + r() * 1.1; x.fillStyle = css(T.base, k, 0.75); x.fillRect(-R, yy, R * 2, 2 + r() * 9); }
  x.restore();
  for (let i = 0; i < sh.n * 7; i++) {
    const [cx, cy] = sh.cells[i % sh.n], px = cx + r(), py = cy + r(), s = 0.12 + r() * 0.3, a0 = r() * 6.28, m = 3 + ((r() * 3) | 0);
    x.beginPath();
    for (let k = 0; k < m; k++) { const a = a0 + (k / m) * 6.28 + r() * 0.5, q = s * (0.6 + r() * 0.6); x.lineTo(X(px + Math.cos(a) * q * 1.3), X(py + Math.sin(a) * q)); }
    x.closePath();
    const l = r();
    if (l > 1 - 0.28 * T.gloss - 0.05) {
      const g = x.createLinearGradient(X(px - s), X(py - s), X(px + s), X(py + s));
      g.addColorStop(0, css(T.hi, 1, 0.25 + 0.5 * T.gloss * r())); g.addColorStop(1, css(T.hi, 0.4, 0));
      x.fillStyle = g;
    } else x.fillStyle = l < 0.4 ? 'rgba(0,0,0,.35)' : css(T.base, 1.3 + r(), 0.5);
    x.fill();
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; x.stroke();
  }
  // grain
  for (let i = 0; i < sh.n * 60; i++) { const [cx, cy] = sh.cells[i % sh.n]; x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.25)'; x.fillRect(X(cx + r()), X(cy + r()), 1.5, 1.5); }
  if (d.grade === 3) for (let i = 0; i < sh.n * 3; i++) {
    // pyrite lies in seams along the bedding, with a few bright crystals
    const [cx, cy] = sh.cells[i % sh.n], px = X(cx + 0.2 + r() * 0.6), py = X(cy + 0.2 + r() * 0.6), len = 10 + r() * 22;
    x.save(); x.translate(px, py); x.rotate(ang + (r() - 0.5) * 0.5);
    x.beginPath(); x.moveTo(-len, 0); for (let k = -3; k <= 4; k++) x.lineTo((k / 4) * len, (r() - 0.5) * 5); 
    x.strokeStyle = 'rgba(150,112,40,.55)'; x.lineWidth = 4; x.lineCap = 'round'; x.stroke(); x.strokeStyle = 'rgba(226,186,92,.8)'; x.lineWidth = 1.4; x.stroke();
    for (let k = 0; k < 4; k++) { const s = 1.2 + r() * 2.4, qx = (r() - 0.5) * len * 1.8, qy = (r() - 0.5) * 7; x.fillStyle = k % 2 ? '#f3d98a' : '#b48a34'; x.beginPath(); x.moveTo(qx, qy - s); x.lineTo(qx + s, qy); x.lineTo(qx, qy + s); x.lineTo(qx - s, qy); x.fill(); }
    x.restore();
  }
  if (d.grade === 5 || d.grade === 4) { const g = x.createLinearGradient(0, 0, c.width, c.height); g.addColorStop(0.2, 'rgba(255,255,255,0)'); g.addColorStop(0.45, css(T.hi, 1, 0.22)); g.addColorStop(0.55, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
  // bevel: darken toward the rim
  path(x, outer); x.lineJoin = 'round';
  x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = PX * 0.34; x.stroke();
  x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = PX * 0.16; x.stroke();
  x.restore();
  // chipped rim facets
  const inner = outer.map(([a, b], i) => {
    // pull toward the nearest cell centre
    let best = sh.cells[0], bd = 9;
    for (const q of sh.cells) { const dd = Math.hypot(q[0] + 0.5 - a, q[1] + 0.5 - b); if (dd < bd) { bd = dd; best = q; } }
    const t = 0.3 + ((i * 7) % 5) * 0.03;
    return [a + (best[0] + 0.5 - a) * t, b + (best[1] + 0.5 - b) * t];
  });
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i], b = outer[(i + 1) % outer.length], ia = inner[i], ib = inner[(i + 1) % outer.length];
    const nx = b[1] - a[1], ny = -(b[0] - a[0]), l = Math.hypot(nx, ny) || 1;
    const lit = (nx / l) * -0.6 + (ny / l) * -0.8; // outward normal vs light from top-left
    x.beginPath(); x.moveTo(X(a[0]), X(a[1])); x.lineTo(X(b[0]), X(b[1])); x.lineTo(X(ib[0]), X(ib[1])); x.lineTo(X(ia[0]), X(ia[1])); x.closePath();
    const v = lit + (r() - 0.5) * 0.5;
    x.fillStyle = v > 0 ? css(T.hi, 0.9, 0.08 + v * 0.3 * (0.5 + T.gloss * 0.6)) : `rgba(0,0,0,${0.15 - v * 0.4})`;
    x.fill();
  }
  if (d.dirt) {
    for (let i = 0; i < sh.n * 3; i++) {
      const [cx, cy] = sh.cells[i % sh.n], px = X(cx + 0.25 + r() * 0.5), py = X(cy + 0.25 + r() * 0.5), s = PX * (0.14 + r() * 0.12);
      x.beginPath(); for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.28, q = s * (0.7 + r() * 0.4); x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q * 0.7); } x.closePath();
      x.fillStyle = ['#7b6f60', '#685e52', '#8a7d6b'][i % 3]; x.fill(); x.strokeStyle = '#2b251f'; x.lineWidth = 1.5; x.stroke();
    }
  }
  if (d.fossil) {
    const [cx, cy] = sh.cells[sh.n >> 1]; x.strokeStyle = '#d8c49a'; x.lineCap = 'round';
    x.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * 16, q = (0.02 + t * t * 0.3) * PX; x.lineTo(X(cx + 0.5) + Math.cos(a) * q, X(cy + 0.5) + Math.sin(a) * q); }
    x.lineWidth = 5; x.strokeStyle = 'rgba(216,196,154,.85)'; x.stroke(); x.lineWidth = 1.5; x.strokeStyle = '#5a4a30';
    for (let i = 20; i < 60; i += 3) { const t = i / 60, a = t * 16, q = (0.02 + t * t * 0.3) * PX; x.beginPath(); x.moveTo(X(cx + 0.5) + Math.cos(a) * (q - 4), X(cy + 0.5) + Math.sin(a) * (q - 4)); x.lineTo(X(cx + 0.5) + Math.cos(a) * (q + 4), X(cy + 0.5) + Math.sin(a) * (q + 4)); x.stroke(); }
  }
  path(x, outer); x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.9)'; x.lineWidth = 3; x.stroke();
  x.strokeStyle = T.edge; x.globalAlpha = 0.55; x.lineWidth = 1.5; x.stroke(); x.globalAlpha = 1;
  if (cache.size > 80) cache.delete(cache.keys().next().value);
  cache.set(code, c);
  return c;
}

// Draw a lump with orientation o so that its bounding box starts at (px, py).
export function drawLump(x, code, o, px, py, cell) {
  const sh = SHAPES[decode(code).shape], img = sprite(code), k = cell / PX;
  const turned = o & 1, w = (turned ? sh.h : sh.w) * cell, h = (turned ? sh.w : sh.h) * cell;
  x.save();
  x.translate(px + w / 2, py + h / 2);
  x.rotate(((o & 3) * Math.PI) / 2);
  if (o & 4) x.scale(-1, 1);
  x.drawImage(img, (-sh.w / 2) * cell - PAD * k, (-sh.h / 2) * cell - PAD * k, img.width * k, img.height * k);
  x.restore();
}
