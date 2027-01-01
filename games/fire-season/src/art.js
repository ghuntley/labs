// Procedural paintings: terrain, trees, buildings and vehicles.
import { G, W, H, N, X0, X1, idx, inside } from './map.js';
import { rng, fbm, noise, hash, clamp } from './rng.js';

export const C = 24; // world pixels per cell
export const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
};
const TAU = Math.PI * 2;
export function ell(g, x, y, rx, ry, fill, rot = 0) {
  g.beginPath(); g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
}
export function circ(g, x, y, r, fill) { ell(g, x, y, r, r, fill); }
export function rr(g, x, y, w, h, r) {
  g.beginPath();
  r = Math.min(r, w / 2, h / 2);
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export function poly(g, pts, fill, stroke, lw = 1) {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
export function smooth(g, pts, k = C) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)));
}

// A soft mask of selected cells, one pixel per cell, for organic blending.
function maskOf(test, color = [255, 255, 255]) {
  const c = mk(W, H), g = c.getContext('2d'), im = g.createImageData(W, H);
  for (let i = 0; i < N; i++) {
    const v = test(i);
    im.data[i * 4] = color[0]; im.data[i * 4 + 1] = color[1]; im.data[i * 4 + 2] = color[2]; im.data[i * 4 + 3] = v * 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}

const GUMS = [
  ['#3f5a3a', '#58754a', '#7d9a5c', '#a9bd78'],
  ['#44573f', '#62784f', '#8a9c66', '#b7c08a'],
  ['#36523f', '#4d6e50', '#6f9163', '#9db884'],
  ['#55603a', '#737f45', '#9aa25c', '#c4c584'],
  ['#3d5c4c', '#557a62', '#7a9c7c', '#a8c2a0'],
];

function gum(g, x, y, r, pal, R, burnt) {
  if (burnt) {
    g.strokeStyle = '#2a211d'; g.lineCap = 'round';
    g.lineWidth = r * 0.22;
    g.beginPath(); g.moveTo(x, y + r * 0.5); g.lineTo(x, y - r * 0.3);
    g.moveTo(x, y); g.lineTo(x - r * 0.5, y - r * 0.55); g.moveTo(x, y - r * 0.1); g.lineTo(x + r * 0.45, y - r * 0.6);
    g.moveTo(x - r * 0.25, y - r * 0.3); g.lineTo(x - r * 0.15, y - r * 0.8); g.stroke();
    if (R() < 0.5) circ(g, x + r * 0.2, y - r * 0.4, r * 0.35, 'rgba(70,52,40,.55)');
    return;
  }
  // trunk
  g.strokeStyle = '#d9cdb8'; g.lineWidth = Math.max(1.5, r * 0.2); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y + r * 0.75); g.lineTo(x + r * 0.05, y); g.stroke();
  g.strokeStyle = '#9c8b78'; g.lineWidth = Math.max(1, r * 0.08);
  g.beginPath(); g.moveTo(x + r * 0.07, y + r * 0.75); g.lineTo(x + r * 0.1, y + r * 0.2); g.stroke();
  const blobs = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R() * 0.8;
    blobs.push([x + Math.cos(a) * r * 0.48, y - r * 0.15 + Math.sin(a) * r * 0.36, r * (0.46 + R() * 0.16)]);
  }
  blobs.push([x, y - r * 0.25, r * 0.6]);
  for (const [bx, by, br] of blobs) circ(g, bx + r * 0.06, by + r * 0.12, br, pal[0]);
  for (const [bx, by, br] of blobs) circ(g, bx - r * 0.03, by, br * 0.86, pal[1]);
  for (const [bx, by, br] of blobs) circ(g, bx - br * 0.22, by - br * 0.25, br * 0.55, pal[2]);
  for (let i = 0; i < 4; i++) {
    const [bx, by, br] = blobs[(R() * blobs.length) | 0];
    circ(g, bx - br * 0.35 + R() * br * 0.3, by - br * 0.4 + R() * br * 0.2, br * 0.2, pal[3]);
  }
}

function shrub(g, x, y, r, R, burnt) {
  if (burnt) { circ(g, x, y, r * 0.6, 'rgba(40,32,28,.7)'); return; }
  const pal = R() < 0.15 ? ['#8a6d1c', '#d9a520', '#f6d54a'] : R() < 0.5 ? ['#5d6238', '#7f8448', '#a3a565'] : ['#6b6440', '#8d8553', '#b0a672'];
  ell(g, x + r * 0.3, y + r * 0.4, r, r * 0.6, 'rgba(60,40,10,.25)');
  circ(g, x - r * 0.4, y, r * 0.65, pal[0]); circ(g, x + r * 0.4, y + r * 0.05, r * 0.6, pal[0]); circ(g, x, y - r * 0.3, r * 0.7, pal[0]);
  circ(g, x - r * 0.1, y - r * 0.4, r * 0.55, pal[1]); circ(g, x - r * 0.45, y - r * 0.1, r * 0.42, pal[1]); circ(g, x + r * 0.35, y - r * 0.05, r * 0.4, pal[1]);
  circ(g, x - r * 0.25, y - r * 0.55, r * 0.25, pal[2]);
}

// Paint the static landscape. Returns { lush, burnt, trees }.
export function paintTerrain(map, scale = 1) {
  const orig = map.orig || (map.orig = map.ground.slice());
  const at = (x, y) => orig[idx(clamp(x, 0, W - 1), clamp(y, 0, H - 1))];
  const PW = W * C, PH = H * C;
  const s = map.seed % 1000;

  // --- low frequency colour field ---
  const F = 4; // samples per cell
  const field = mk(W * F, H * F), fg = field.getContext('2d');
  const im = fg.createImageData(W * F, H * F);
  const paddocks = ['#dcb85e', '#d2a54c', '#e3c97c', '#c9ad5a', '#b5b060', '#d9a55a', '#c4b872', '#e0b868'].map(rgb);
  const scrubC = rgb('#a39a5c'), forestC = rgb('#5f6a40'), townC = rgb('#b3b46c'), dirt = rgb('#c08a55');
  // Voronoi paddocks
  const R0 = rng(map.seed + 11);
  const seeds = Array.from({ length: 60 }, () => [R0() * W, R0() * H, (R0() * paddocks.length) | 0, R0() < 0.5 ? 0.15 + R0() * 0.2 : 1.6 + R0() * 0.3, R0()]);
  const paddockAt = (x, y) => {
    let a = 1e9, b = 1e9, k = 0;
    const wx = x + y * 0.18;
    for (let i = 0; i < seeds.length; i++) {
      const dx = Math.abs(seeds[i][0] - wx + seeds[i][1] * 0.18), dy = Math.abs(seeds[i][1] - y) * 1.35;
      const d = Math.max(dx, dy) * 0.6 + Math.sqrt(dx * dx + dy * dy) * 0.4;
      if (d < a) { b = a; a = d; k = i; } else if (d < b) b = d;
    }
    return [k, b - a];
  };
  const wts = new Float32Array(4);
  const cls = g => (g === G.FOREST ? 2 : g === G.SCRUB ? 1 : g === G.TOWN ? 3 : g === G.GRASS || g === G.FIELD ? 0 : -1);
  // fill unknown classes from neighbours
  const klass = new Int8Array(N).map((_, i) => cls(orig[i]));
  for (let pass = 0; pass < 6; pass++) for (let i = 0; i < N; i++) if (klass[i] < 0) {
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x + dx, y + dy) && klass[idx(x + dx, y + dy)] >= 0) { klass[i] = klass[idx(x + dx, y + dy)]; break; }
  }
  const K = (x, y) => Math.max(0, klass[idx(clamp(x, 0, W - 1), clamp(y, 0, H - 1))]);
  const relief = (x, y) => fbm(x / 9, y / 9, s + 31);
  for (let py = 0; py < H * F; py++) for (let px = 0; px < W * F; px++) {
    const x = px / F, y = py / F;
    const jx = x + (noise(x * 0.9, y * 0.9, s + 1) - 0.5) * 1.1 - 0.5, jy = y + (noise(x * 0.9, y * 0.9, s + 2) - 0.5) * 1.1 - 0.5;
    const x0 = Math.floor(jx), y0 = Math.floor(jy), fx = jx - x0, fy = jy - y0;
    wts.fill(0);
    wts[K(x0, y0)] += (1 - fx) * (1 - fy); wts[K(x0 + 1, y0)] += fx * (1 - fy); wts[K(x0, y0 + 1)] += (1 - fx) * fy; wts[K(x0 + 1, y0 + 1)] += fx * fy;
    const [k, edge] = paddockAt(x, y);
    let pc = paddocks[seeds[k][2]];
    const ang = seeds[k][3];
    const stripe = seeds[k][4] < 0.6 ? Math.sin((x * Math.cos(ang) + y * Math.sin(ang)) * 4.2) * 0.035 : 0;
    let r = 0, gg = 0, b = 0;
    const cols = [pc, scrubC, forestC, townC];
    for (let q = 0; q < 4; q++) { r += cols[q][0] * wts[q]; gg += cols[q][1] * wts[q]; b += cols[q][2] * wts[q]; }
    const n = fbm(x / 3, y / 3, s + 5) - 0.5;
    const dn = fbm(x / 5, y / 5, s + 9);
    if (dn > 0.64 && wts[0] + wts[1] > 0.5) { const t = Math.min(0.4, (dn - 0.64) * 3); r += (dirt[0] - r) * t; gg += (dirt[1] - gg) * t; b += (dirt[2] - b) * t; }
    const shade = (relief(x + 0.7, y + 0.7) - relief(x - 0.7, y - 0.7)) * 1.6;
    let l = 1 + n * 0.2 + clamp(shade, -0.1, 0.1) + stripe * wts[0];
    if (edge < 0.16 && wts[0] > 0.8) l *= 0.86 + edge * 0.8;
    const o = (py * W * F + px) * 4;
    im.data[o] = r * l; im.data[o + 1] = gg * l; im.data[o + 2] = b * l; im.data[o + 3] = 255;
  }
  fg.putImageData(im, 0, 0);

  // --- scatter vegetation once ---
  const R = rng(map.seed + 3);
  const trees = [], shrubs = [];
  const nearHome = (x, y, d) => map.homes.some(h => Math.abs(h.x - x) < d && Math.abs(h.y - y) < d);
  const blocked = (x, y) => {
    const g = at(Math.floor(x), Math.floor(y));
    return g === G.ROAD || g === G.TRAIL || g === G.WATER || g === G.FIELD || g === G.ROCK;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const g = orig[idx(x, y)];
    const pal = GUMS[Math.floor(noise(x / 5, y / 5, s + 4) * 4.99)];
    if (g === G.FOREST) {
      for (let k = 0; k < 2; k++) {
        const tx = x + R(), ty = y + R();
        if (blocked(tx, ty + 0.5) || blocked(tx, ty)) { if (k) continue; }
        trees.push({ x: tx, y: ty, r: 0.55 + R() * 0.35, pal: R() < 0.8 ? pal : GUMS[(R() * 5) | 0], seed: (R() * 1e9) | 0 });
      }
    } else if (g === G.SCRUB) {
      for (let k = 0; k < 3; k++) shrubs.push({ x: x + R(), y: y + R(), r: 0.16 + R() * 0.16, seed: (R() * 1e9) | 0 });
      if (R() < 0.22) trees.push({ x: x + R(), y: y + R(), r: 0.45 + R() * 0.25, pal, seed: (R() * 1e9) | 0 });
    } else if (g === G.GRASS) {
      if (R() < 0.035 && !nearHome(x, y, 2)) trees.push({ x: x + 0.5, y: y + 0.5, r: 0.6 + R() * 0.3, pal, seed: (R() * 1e9) | 0 });
      if (R() < 0.08) shrubs.push({ x: x + R(), y: y + R(), r: 0.12 + R() * 0.1, seed: (R() * 1e9) | 0 });
    } else if (g === G.TOWN) {
      if (R() < 0.12 && !nearHome(x + 0.5, y + 0.5, 1.5) && Math.hypot(x - map.shed.x, y - map.shed.y) > 3) trees.push({ x: x + 0.5, y: y + 0.5, r: 0.42, pal: GUMS[2], seed: (R() * 1e9) | 0 });
    }
  }
  // Keep canopies off the tracks so trails stay readable.
  const clear = trees.filter(t => {
    for (const [dx, dy] of [[0, 0], [0.5, 0.3], [-0.5, 0.3], [0, 0.8], [0, -0.4]]) {
      const g = at(Math.floor(t.x + dx), Math.floor(t.y + dy));
      if (g === G.ROAD || g === G.TRAIL || g === G.WATER) return false;
    }
    return true;
  });
  clear.sort((a, b) => a.y - b.y);
  shrubs.sort((a, b) => a.y - b.y);

  // Organic outlines for the dam and billabong, matching the sim's water cells.
  const blob = (o, grow, seed) => {
    const pts = [];
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      // find the edge of the water along this ray
      let r = 0.3;
      for (let q = 0.3; q < 1.6; q += 0.04) { if (at(Math.floor(o.x + ca * o.rx * q), Math.floor(o.y + sa * o.ry * q)) === G.WATER) r = q; else if (q > r + 0.3) break; }
      pts.push(Math.min(r, 1.2));
    }
    const sm = pts.map((_, k) => { let t = 0; for (let d = -3; d <= 3; d++) t += pts[(k + d + 40) % 40]; return t / 7; });
    return sm.map((r, k) => { const a = (k / 40) * TAU; return [(o.x + Math.cos(a) * (o.rx * r + 0.25 + grow)) * C, (o.y + Math.sin(a) * (o.ry * r + 0.25 + grow)) * C]; });
  };
  const blobPath = (g, pts) => {
    g.beginPath();
    const n = pts.length, mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    g.moveTo(...mid(pts[n - 1], pts[0]));
    for (let k = 0; k < n; k++) g.quadraticCurveTo(pts[k][0], pts[k][1], ...mid(pts[k], pts[(k + 1) % n]));
    g.closePath();
  };
  const waterShape = (g, grow, fill) => {
    g.fillStyle = g.strokeStyle = fill; g.lineCap = g.lineJoin = 'round';
    for (const o of [map.dam, map.billabong]) { blobPath(g, blob(o, grow)); g.fill(); }
    // creek widens downstream
    const cr = map.creek;
    for (let i = 0; i < cr.length - 1; i += 6) {
      const seg = cr.slice(i, i + 7), wd = 0.75 + (seg[0][1] / H) * 0.55;
      smooth(g, seg); g.lineWidth = Math.max(1, (wd + grow * 2) * C); g.stroke();
    }
  };

  function layer(burnt) {
    const cv = mk(PW * scale, PH * scale), g = cv.getContext('2d');
    g.scale(scale, scale);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(field, 0, 0, PW, PH);
    const R = rng(map.seed + 21);
    // grass strokes
    g.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const x = R() * W, y = R() * H, t = at(x | 0, y | 0);
      if (t !== G.GRASS && t !== G.SCRUB && t !== G.TOWN) continue;
      g.strokeStyle = R() < 0.5 ? 'rgba(255,240,190,.22)' : 'rgba(120,85,30,.16)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x * C, y * C); g.lineTo(x * C + (R() - 0.3) * 4, y * C - 3 - R() * 3); g.stroke();
    }
    // fences and hay bales
    for (let i = 0; i < 26; i++) {
      const x = R() * W, y = R() * H;
      if (at(x | 0, y | 0) !== G.GRASS || at((x | 0) + 2, y | 0) !== G.GRASS) continue;
      if (R() < 0.5) for (let k = 0; k < 4; k++) {
        const bx = (x + k * 0.7 + R() * 0.3) * C, by = (y + (k % 2) * 0.5) * C;
        ell(g, bx + 2, by + 3, 5, 3, 'rgba(80,50,10,.3)'); circ(g, bx, by, 4.5, '#c99a3c'); circ(g, bx - 1, by - 1, 3.2, '#ecc865');
        g.strokeStyle = '#c99a3c'; g.lineWidth = 0.8; g.beginPath(); g.arc(bx - 1, by - 1, 1.8, 0, 5); g.stroke();
      } else {
        g.strokeStyle = 'rgba(110,80,50,.45)'; g.lineWidth = 1;
        const len = 3 + R() * 4, vert = R() < 0.4;
        g.beginPath(); g.moveTo(x * C, y * C); g.lineTo((x + (vert ? 0 : len)) * C, (y + (vert ? len : 0)) * C); g.stroke();
        for (let k = 0; k <= len; k += 0.75) circ(g, (x + (vert ? 0 : k)) * C, (y + (vert ? k : 0)) * C, 1.4, 'rgba(90,60,35,.7)');
      }
    }
    if (burnt) {
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(48,38,33,.86)'; g.fillRect(0, 0, PW, PH);
      for (let i = 0; i < 2500; i++) {
        const x = R() * PW, y = R() * PH;
        ell(g, x, y, 4 + R() * 14, 2 + R() * 6, R() < 0.5 ? 'rgba(20,16,14,.25)' : 'rgba(120,105,95,.16)', R() * 3);
      }
    }
    // oval
    const o = map.oval;
    ell(g, o.x * C, o.y * C, 2.5 * C, 1.8 * C, '#e9e2c8');
    ell(g, o.x * C, o.y * C, 2.4 * C, 1.7 * C, '#7fae55');
    g.save(); ell(g, o.x * C, o.y * C, 2.4 * C, 1.7 * C); g.clip();
    for (let k = -6; k < 6; k += 2) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(o.x * C + k * 12, o.y * C - 50, 12, 100); }
    g.restore();
    g.fillStyle = '#d9c79a'; g.fillRect(o.x * C - 3, o.y * C - 10, 6, 20);
    g.strokeStyle = '#fff'; g.lineWidth = 1.5;
    for (const sx of [-1, 1]) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(o.x * C + sx * 50, o.y * C + k * 5); g.lineTo(o.x * C + sx * 50, o.y * C + k * 5 - 10); g.stroke(); }

    // airstrip
    const a = map.airfield;
    rr(g, 12 * C, 30.2 * C, 10 * C, 2.6 * C, 10); g.fillStyle = '#c7b98a'; g.fill();
    rr(g, 12.3 * C, 31.1 * C, 9.4 * C, 1.1 * C, 3); g.fillStyle = '#77736c'; g.fill();
    g.strokeStyle = '#f1ead8'; g.lineWidth = 2; g.setLineDash([10, 9]);
    g.beginPath(); g.moveTo(13 * C, 31.65 * C); g.lineTo(21 * C, 31.65 * C); g.stroke(); g.setLineDash([]);
    for (const ex of [12.6, 21.2]) for (let k = 0; k < 4; k++) { g.fillStyle = '#f1ead8'; g.fillRect(ex * C, 31.25 * C + k * 5.5, 7, 3); }

    // water
    waterShape(g, 0.75, burnt ? 'rgba(60,50,40,.4)' : 'rgba(120,135,60,.35)');
    waterShape(g, 0.32, '#e0cba0');
    waterShape(g, 0.12, '#9b7c58');
    const wl = mk(PW * scale, PH * scale), w = wl.getContext('2d');
    w.scale(scale, scale);
    waterShape(w, 0, '#4a9bb0');
    w.globalCompositeOperation = 'source-atop';
    waterShape(w, -0.22, '#3b88a6');
    const dg = w.createRadialGradient(map.dam.x * C, map.dam.y * C, 5, map.dam.x * C, map.dam.y * C, map.dam.rx * C * 1.1);
    dg.addColorStop(0, 'rgba(28,78,120,.85)'); dg.addColorStop(1, 'rgba(28,78,120,0)');
    w.fillStyle = dg; w.fillRect(0, 0, PW, PH);
    w.strokeStyle = 'rgba(20,50,60,.25)'; w.lineWidth = 8; blobPath(w, blob(map.dam, 0).map(([x, y]) => [x + 3, y + 6])); w.stroke();
    w.strokeStyle = 'rgba(220,245,255,.3)'; w.lineWidth = 1.5;
    for (let i = 0; i < 900; i++) {
      const x = R() * W, y = R() * H;
      if (at(x | 0, y | 0) !== G.WATER) continue;
      w.beginPath(); w.moveTo(x * C, y * C); w.quadraticCurveTo(x * C + 5, y * C - 2, x * C + 10, y * C); w.stroke();
    }
    g.drawImage(wl, 0, 0, PW, PH);
    // reeds
    for (let i = 0; i < map.creek.length; i += 3) {
      const [x, y] = map.creek[i];
      if (R() < 0.5) continue;
      if (Math.hypot(x - map.dam.x, y - map.dam.y) < 6 || at(x | 0, y | 0) === G.ROAD) continue;
      const sx = (x + (R() < 0.5 ? -0.75 : 0.75)) * C, sy = y * C;
      g.strokeStyle = burnt ? '#3a302a' : '#6f7f3a'; g.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(sx + k * 2, sy); g.lineTo(sx + k * 3 - 1, sy - 7); g.stroke(); }
    }

    // roads
    g.lineCap = 'round'; g.lineJoin = 'round';
    const stroke = (path, wdt, col, dash) => { smooth(g, path); g.lineWidth = wdt; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
    for (const r of map.roads) stroke(r, C * 1.25, 'rgba(150,105,60,.45)');
    for (const r of map.roads) stroke(r, C * 1.0, '#d8c3a0');
    map.roads.forEach((r, i) => stroke(r, C * (i ? 0.68 : 0.82), '#6d6862'));
    map.roads.forEach((r, i) => stroke(r, C * (i ? 0.5 : 0.62), '#77726b'));
    stroke(map.roads[0], 1.8, 'rgba(255,245,220,.85)', [10, 10]);
    {
      // one tidy bridge where the highway crosses the creek
      const hw = map.roads[0];
      let best = 0, bd = 1e9;
      hw.forEach((p, i) => { for (const q of map.creek) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = i; } } });
      const p = hw[best], q = hw[best + 2] || hw[best - 2];
      g.save(); g.translate(p[0] * C, p[1] * C); g.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]));
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-34, -10, 68, 28);
      g.fillStyle = '#a59a8a'; g.fillRect(-34, -14, 68, 28);
      g.fillStyle = '#77726b'; g.fillRect(-34, -9, 68, 18);
      g.fillStyle = '#f1e8d4'; g.fillRect(-36, -15, 72, 5); g.fillRect(-36, 10, 72, 5);
      g.restore();
    }

    // tors
    for (const [tx, ty] of map.tors) {
      const rocks = [[-1, 0.3, 1], [0.9, 0.4, 0.9], [0, -0.4, 1.25], [0.2, 0.7, 0.7]];
      for (const [dx, dy, r] of rocks) {
        const x = (tx + dx) * C, y = (ty + dy) * C, q = r * C;
        ell(g, x + 6, y + 8, q, q * 0.7, 'rgba(40,30,20,.3)');
        ell(g, x, y, q, q * 0.78, '#9a8474'); ell(g, x - q * 0.12, y - q * 0.14, q * 0.82, q * 0.6, '#bba590');
        ell(g, x - q * 0.3, y - q * 0.3, q * 0.4, q * 0.25, '#d6c3ad');
      }
    }

    for (const sh of shrubs) shrub(g, sh.x * C, sh.y * C, sh.r * C, rng(sh.seed), burnt);
    if (!burnt) {
      g.fillStyle = 'rgba(35,35,15,.28)';
      g.beginPath();
      for (const t of clear) { const r = t.r * C; g.moveTo(t.x * C + r * 1.4, t.y * C + r * 0.55); g.ellipse(t.x * C + r * 0.45, t.y * C + r * 0.55, r, r * 0.62, 0, 0, TAU); }
      g.fill();
    }
    for (const t of clear) gum(g, t.x * C, t.y * C, t.r * C, t.pal, rng(t.seed), burnt);
    return cv;
  }
  return { lush: layer(false), burnt: layer(true), scale };
}

// ---------- sprites ----------
const spriteCache = new Map();
export function sprite(key, w, h, draw, res = 2) {
  let s = spriteCache.get(key);
  if (!s) {
    const c = mk(w * res, h * res), g = c.getContext('2d');
    g.scale(res, res); g.lineJoin = 'round'; g.lineCap = 'round';
    draw(g, w, h);
    s = { c, w, h };
    spriteCache.set(key, s);
  }
  return s;
}

const ROOFS = [['#b8452f', '#d9654a', '#8c3022'], ['#5f7f8c', '#86a5b0', '#46606b'], ['#6d8a5a', '#8fae78', '#526a43'], ['#c9c2b4', '#e6e0d2', '#a39b8c'], ['#c98a3a', '#e3a955', '#9c6828'], ['#7a5a6e', '#9c7a90', '#5c4253']];
const WALLS = ['#f3e6c8', '#efe0c0', '#e8d2b0', '#f6efe0', '#dfe6d8', '#f0d9c0'];

function shadow(g, x, y, w, h) { g.fillStyle = 'rgba(40,25,10,.3)'; rr(g, x, y, w, h, 5); g.fill(); }

function cottage(g, v, burnt) {
  const [roof, lite, dark] = burnt ? ['#3b3330', '#544a45', '#262120'] : ROOFS[v % 6];
  const wall = burnt ? '#6b5f57' : WALLS[v % 6];
  shadow(g, 12, 26, 40, 22);
  // water tank
  if (v % 2 === 0) { circ(g, 47, 36, 6, burnt ? '#444' : '#9aa3a0'); circ(g, 46, 35, 4.5, burnt ? '#555' : '#c3cbc6'); }
  g.fillStyle = wall; g.fillRect(10, 26, 34, 17);
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(10, 26, 34, 4);
  // verandah
  g.fillStyle = burnt ? '#2c2624' : '#8a5a3c'; g.fillRect(24, 33, 6, 10);
  g.fillStyle = burnt ? '#1d1a19' : '#5d7f95'; g.fillRect(14, 32, 7, 6); g.fillRect(33, 32, 7, 6);
  if (!burnt) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(14, 32, 3, 3); g.fillRect(33, 32, 3, 3); }
  // hip roof
  if (burnt) {
    poly(g, [[8, 29], [15, 14], [24, 20], [30, 12], [40, 15], [46, 29]], roof);
    g.strokeStyle = '#1c1817'; g.lineWidth = 2;
    g.beginPath(); for (let x = 14; x < 42; x += 7) { g.moveTo(x, 29); g.lineTo(x + 3, 15); } g.stroke();
    return;
  }
  poly(g, [[7, 29], [16, 12], [38, 12], [47, 29]], roof);
  poly(g, [[7, 29], [16, 12], [20, 19], [16, 29]], lite);
  poly(g, [[16, 12], [38, 12], [34, 19], [20, 19]], lite);
  poly(g, [[38, 12], [47, 29], [38, 29], [34, 19]], dark);
  g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 1;
  g.beginPath(); for (let x = 18; x < 38; x += 3) { g.moveTo(x, 19); g.lineTo(x + (x - 27) * 0.3, 29); } g.stroke();
  g.fillStyle = dark; g.fillRect(6, 28, 42, 3);
  g.fillStyle = '#a0523a'; g.fillRect(33, 9, 5, 9); g.fillStyle = '#7a3c2a'; g.fillRect(32, 8, 7, 2.5);
}

function building(g, kind, v, burnt) {
  const B = (c, d = '#3b3330') => (burnt ? d : c);
  if (kind === 'house') return cottage(g, v, burnt);
  if (kind === 'pub') {
    shadow(g, 10, 34, 66, 26);
    g.fillStyle = B('#e9c98f', '#6b5f57'); g.fillRect(8, 18, 62, 38);
    poly(g, [[5, 22], [12, 8], [66, 8], [73, 22]], B('#7d2f2a'));
    poly(g, [[12, 8], [66, 8], [62, 14], [16, 14]], B('#a8453a', '#544a45'));
    g.fillStyle = B('#f6ead0', '#7a6e66'); g.fillRect(24, 4, 30, 16);
    g.fillStyle = B('#7d2f2a', '#222'); g.font = '900 9px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText('HOTEL', 39, 15);
    for (let i = 0; i < 5; i++) { g.fillStyle = B('#4f6b7a', '#1d1a19'); g.fillRect(12 + i * 12, 25, 7, 9); g.fillRect(12 + i * 12, 43, 7, i === 2 ? 13 : 8); }
    g.fillStyle = B('#2f6b4f'); g.fillRect(5, 36, 68, 5);
    g.fillStyle = B('#fff8e8', '#555'); for (let i = 0; i < 7; i++) g.fillRect(7 + i * 10.5, 41, 2, 15);
    g.fillRect(6, 46, 66, 1.5);
    return;
  }
  if (kind === 'hall') {
    shadow(g, 12, 30, 52, 26);
    g.fillStyle = B('#c98f62', '#6b5f57'); g.fillRect(12, 26, 46, 26);
    poly(g, [[8, 30], [35, 8], [62, 30]], B('#5f7f8c'));
    poly(g, [[8, 30], [35, 8], [35, 30]], B('#86a5b0', '#544a45'));
    poly(g, [[22, 30], [35, 18], [48, 30]], B('#f3e6c8', '#6b5f57'));
    circ(g, 35, 26, 3.5, B('#fff', '#222'));
    g.fillStyle = B('#6b3f2a', '#1d1a19'); g.fillRect(30, 38, 10, 14);
    g.fillStyle = B('#4f6b7a', '#1d1a19'); g.fillRect(17, 35, 7, 10); g.fillRect(46, 35, 7, 10);
    return;
  }
  if (kind === 'shop') {
    shadow(g, 10, 28, 44, 22);
    g.fillStyle = B('#f7f1e1', '#6b5f57'); g.fillRect(9, 14, 40, 32);
    g.fillStyle = B('#2e7d6b'); g.fillRect(9, 12, 40, 12);
    g.fillStyle = B('#fff', '#666'); g.font = '900 8px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText(v % 2 ? 'MILK BAR' : 'STORE', 29, 21);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? B('#fff', '#555') : B('#e0533d', '#333'); g.fillRect(7 + i * 5.5, 25, 5.5, 7); }
    g.fillStyle = B('#5d7f95', '#1d1a19'); g.fillRect(13, 34, 20, 9); g.fillStyle = B('#8a5a3c', '#222'); g.fillRect(37, 34, 8, 12);
    return;
  }
  if (kind === 'silo') {
    shadow(g, 10, 44, 60, 16);
    const art = ['#e07a3f', '#3f8fa8', '#d9a520'];
    for (let i = 0; i < 3; i++) {
      const x = 8 + i * 19;
      const gr = g.createLinearGradient(x, 0, x + 18, 0);
      gr.addColorStop(0, B('#f1ece0', '#6b5f57')); gr.addColorStop(1, B('#a9a294', '#3b3330'));
      g.fillStyle = gr; g.fillRect(x, 16, 18, 40);
      if (!burnt) { g.fillStyle = art[i]; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x, 30 + i * 3); g.lineTo(x + 18, 24 + i * 4); g.lineTo(x + 18, 44); g.lineTo(x, 48 - i * 2); g.fill(); g.globalAlpha = 1; circ(g, x + 9, 36, 4, '#fff3c4'); }
      poly(g, [[x - 1, 17], [x + 9, 6], [x + 19, 17]], B('#8d969a'));
    }
    return;
  }
  if (kind === 'big') {
    // The Big Lamington
    shadow(g, 12, 46, 50, 14);
    g.fillStyle = B('#d8d0c0', '#555'); g.fillRect(14, 46, 40, 10);
    g.fillStyle = B('#b9b0a0', '#444'); g.fillRect(14, 53, 40, 3);
    poly(g, [[12, 22], [24, 10], [58, 10], [46, 22]], B('#7a4a32'));
    poly(g, [[46, 22], [58, 10], [58, 36], [46, 48]], B('#4a2a1c', '#262120'));
    g.fillStyle = B('#5e3624', '#3b3330'); g.fillRect(12, 22, 34, 26);
    if (!burnt) {
      g.fillStyle = '#fff6e6'; g.fillRect(12, 33, 34, 4); g.fillStyle = '#d8344a'; g.fillRect(12, 34.5, 34, 1.5);
      poly(g, [[46, 33], [58, 21], [58, 25], [46, 37]], '#e8dccb');
      const R = rng(4); g.fillStyle = '#fff';
      for (let i = 0; i < 70; i++) { const u = R(), w = R(); if (i < 30) g.fillRect(13 + u * 32 + w * 11, 21 - w * 10, 1.8, 1.4); else g.fillRect(13 + u * 32, 23 + w * 23, 1.6, 1.6); }
    }
    return;
  }
  if (kind === 'farm') {
    g.save(); g.translate(-4, 4); g.scale(0.9, 0.9); cottage(g, v, burnt); g.restore();
    // shed + windmill
    g.fillStyle = B('#b9c0bd', '#555'); g.fillRect(44, 30, 18, 14);
    poly(g, [[42, 31], [53, 23], [64, 31]], B('#8d3b2c'));
    g.strokeStyle = B('#6f6a66', '#333'); g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(56, 26); g.lineTo(60, 6); g.lineTo(64, 26); g.moveTo(57, 20); g.lineTo(63, 20); g.stroke();
    circ(g, 60, 7, 6, B('rgba(240,240,235,.9)', '#555'));
    g.strokeStyle = B('#777', '#333'); g.lineWidth = 1; g.beginPath();
    for (let k = 0; k < 6; k++) { g.moveTo(60, 7); g.lineTo(60 + Math.cos(k) * 6, 7 + Math.sin(k) * 6); } g.stroke();
    return;
  }
  if (kind === 'shed') {
    shadow(g, 10, 34, 76, 26);
    g.fillStyle = B('#f1e4c6'); g.fillRect(8, 24, 72, 32);
    poly(g, [[4, 27], [12, 10], [76, 10], [84, 27]], '#c8312a');
    poly(g, [[12, 10], [76, 10], [72, 17], [16, 17]], '#e5533f');
    g.fillStyle = '#8f1f1c'; g.fillRect(4, 26, 80, 3);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = '#c8312a'; g.fillRect(13 + i * 22, 36, 18, 20);
      g.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 6; k++) g.fillRect(13 + i * 22, 38 + k * 3, 18, 1);
    }
    g.fillStyle = '#fff'; g.fillRect(22, 28, 44, 7);
    g.fillStyle = '#b3221c'; g.font = '900 7px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText('FIRE BRIGADE', 44, 34);
    g.fillStyle = '#ddd'; g.fillRect(80, 0, 2, 30);
  }
}
const BSIZE = { house: [56, 52], pub: [80, 64], hall: [70, 60], shop: [58, 54], silo: [74, 64], big: [68, 64], farm: [70, 56], shed: [90, 64] };
export function homeSprite(kind, v, burnt) {
  const [w, h] = BSIZE[kind];
  return sprite(`b${kind}${kind === 'house' || kind === 'farm' || kind === 'shop' ? v : 0}${burnt ? 'x' : ''}`, w, h, g => building(g, kind, v, burnt));
}

// Vehicles are drawn top-down facing +x, centred.
export function truckSprite(color = '#d9302a') {
  return sprite('truck' + color, 40, 26, g => {
    g.translate(20, 13);
    g.fillStyle = 'rgba(0,0,0,.3)'; rr(g, -15, -7, 33, 18, 4); g.fill();
    g.fillStyle = '#222'; for (const x of [-11, 7]) { g.fillRect(x, -10, 7, 20); }
    g.fillStyle = color; rr(g, -17, -9, 33, 18, 3.5); g.fill();
    g.fillStyle = '#f4f1ea'; rr(g, -15, -6.5, 19, 13, 2); g.fill();
    g.fillStyle = '#c9ced1'; rr(g, -13, -4.5, 11, 9, 2); g.fill();
    g.fillStyle = '#e8b923'; g.fillRect(0, -6, 3, 12);
    g.fillStyle = '#2c3e50'; rr(g, 10, -7, 4, 14, 1.5); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-16, -8.5, 30, 2);
    g.fillStyle = '#ffe14d'; for (let i = 0; i < 4; i++) g.fillRect(-16 + i * 5, 7.5, 2.5, 1.5);
  });
}
export function dozerSprite() {
  return sprite('dozer', 40, 30, g => {
    g.translate(20, 15);
    g.fillStyle = 'rgba(0,0,0,.3)'; rr(g, -13, -9, 30, 24, 4); g.fill();
    g.fillStyle = '#333'; rr(g, -14, -12, 24, 7, 2); g.fill(); rr(g, -14, 5, 24, 7, 2); g.fill();
    g.fillStyle = '#f2b01e'; rr(g, -13, -8, 24, 16, 3); g.fill();
    g.fillStyle = '#3a4a55'; rr(g, -10, -5.5, 10, 11, 2); g.fill();
    g.fillStyle = '#ffd35c'; g.fillRect(2, -6, 8, 4);
    g.fillStyle = '#8c8c8c'; rr(g, 13, -14, 5, 28, 2); g.fill();
  });
}
export function craftSprite(kind, tint) {
  const col = tint || '#d9302a';
  if (kind === 'heli') return sprite('heli' + col, 64, 40, g => {
    g.translate(32, 20);
    g.fillStyle = col; rr(g, -28, -2.5, 26, 5, 2); g.fill(); g.fillRect(-29, -8, 5, 16);
    ell(g, 4, 0, 15, 10, '#f6f3ec'); ell(g, 2, 0, 13, 8, col);
    ell(g, 12, 0, 6, 7, '#2c3e50'); ell(g, 13, -2, 2.5, 3, 'rgba(255,255,255,.5)');
    g.fillStyle = '#ffd23f'; g.fillRect(-6, -8, 4, 16);
  });
  if (kind === 'herc') return sprite('herc' + col, 110, 120, g => {
    g.translate(55, 60);
    const body = '#f4f1ea', edge = 'rgba(60,40,35,.55)';
    const wing = [[13, -8], [5, -56], [-8, -56], [-11, -8], [-11, 8], [-8, 56], [5, 56], [13, 8]];
    const tail = [[-33, -5], [-40, -23], [-48, -23], [-47, 23], [-40, 23], [-33, 5]];
    poly(g, tail, '#e4e0d8', edge, 1.2);
    poly(g, [[-44, -22], [-47.5, -22], [-46.8, 22], [-44, 22]], 'rgba(0,0,0,.1)');
    poly(g, wing, '#ebe7df', edge, 1.2);
    // flaps and panel lines
    poly(g, [[-8, -55], [-4.5, -55], [-6, -8], [-10.5, -8]], 'rgba(0,0,0,.1)');
    poly(g, [[-8, 55], [-4.5, 55], [-6, 8], [-10.5, 8]], 'rgba(0,0,0,.1)');
    g.strokeStyle = 'rgba(0,0,0,.1)'; g.lineWidth = 0.7; g.beginPath();
    for (const y of [-28, 28, -44, 44]) { g.moveTo(-9, y); g.lineTo(8, y); } g.stroke();
    poly(g, [[6.3, -47], [5, -56], [-8, -56], [-8.6, -47]], col); poly(g, [[6.3, 47], [5, 56], [-8, 56], [-8.6, 47]], col);
    for (const y of [-36, -20, 20, 36]) {
      const eg = g.createLinearGradient(0, y - 4, 0, y + 4); eg.addColorStop(0, '#c4c8cb'); eg.addColorStop(1, '#6f7478');
      g.fillStyle = eg; rr(g, -6, y - 3.8, 25, 7.6, 3.5); g.fill(); g.strokeStyle = edge; g.lineWidth = 0.8; g.stroke();
      g.fillStyle = col; g.fillRect(13, y - 3.6, 2.5, 7.2);
      ell(g, 20.5, y, 2.6, 9, 'rgba(50,45,45,.28)');
      g.fillStyle = 'rgba(40,40,40,.55)'; g.fillRect(20, y - 8, 1.4, 16);
      circ(g, 20, y, 2.4, '#4a4d50');
    }
    // fuselage
    const hull = () => { g.beginPath(); g.moveTo(-52, 0); g.quadraticCurveTo(-50, -4, -30, -8.5); g.lineTo(36, -8.5); g.quadraticCurveTo(52, -8, 52, 0); g.quadraticCurveTo(52, 8, 36, 8.5); g.lineTo(-30, 8.5); g.quadraticCurveTo(-50, 4, -52, 0); g.closePath(); };
    hull(); g.fillStyle = body; g.fill();
    g.save(); hull(); g.clip();
    g.fillStyle = col; g.fillRect(-54, -10, 40, 20); g.fillRect(-20, -3, 52, 6); g.fillRect(45, -10, 10, 20);
    const fg = g.createLinearGradient(0, -9, 0, 9); fg.addColorStop(0, 'rgba(255,255,255,.5)'); fg.addColorStop(0.45, 'rgba(255,255,255,0)'); fg.addColorStop(1, 'rgba(40,20,20,.28)');
    g.fillStyle = fg; g.fillRect(-54, -10, 110, 20);
    g.restore();
    hull(); g.strokeStyle = edge; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = '#7d1c18'; rr(g, -52, -1.6, 26, 3.2, 1.5); g.fill();
    g.fillStyle = '#2c3e50'; rr(g, 36, -5.5, 6.5, 11, 3); g.fill();
    g.fillStyle = 'rgba(160,220,255,.6)'; g.fillRect(39, -4, 2, 4);
    poly(g, [[-11, 8], [13, 8], [5, 56], [-8, 56]], 'rgba(0,0,0,.07)');
  }, 3);
  return sprite('duster' + col, 64, 64, g => {
    g.translate(32, 32);
    g.fillStyle = '#f6c21c';
    if (tint) g.fillStyle = tint;
    rr(g, -2, -29, 13, 58, 5); g.fill();
    rr(g, -26, -12, 8, 24, 3); g.fill();
    g.fillStyle = col; g.fillRect(-2, -29, 13, 6); g.fillRect(-2, 23, 13, 6);
    g.fillStyle = '#fbf7ee'; rr(g, -27, -5, 52, 10, 5); g.fill();
    g.fillStyle = col; rr(g, 14, -5, 12, 10, 4); g.fill();
    g.fillStyle = '#2c3e50'; rr(g, -6, -3.5, 10, 7, 3); g.fill();
    g.fillStyle = 'rgba(40,40,40,.45)'; g.fillRect(27, -10, 2, 20);
  });
}

export function glowSprite(color, key = color) {
  return sprite('glow' + key, 64, 64, g => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color); gr.addColorStop(1, color.replace(/,[\d.]+\)$/, ',0)'));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }, 1);
}
export function puffSprite(tone) {
  return sprite('puff' + tone, 64, 64, g => {
    const R = rng(tone.length * 7 + 1);
    for (let i = 0; i < 7; i++) {
      const x = 32 + (R() - 0.5) * 22, y = 32 + (R() - 0.5) * 18, r = 12 + R() * 9;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, tone); gr.addColorStop(1, tone.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
  }, 1);
}
// Flame frames
export function flameSprite(k) {
  return sprite('flame' + k, 32, 44, g => {
    const R = rng(k * 31 + 5);
    g.translate(16, 0); g.scale(0.86, 1); g.translate(-16, 0);
    const tongue = (cx, w, h, lean, col) => {
      g.beginPath(); g.moveTo(cx - w, 40);
      g.bezierCurveTo(cx - w * 1.3, 40 - h * 0.45, cx + lean - w * 0.2, 40 - h * 0.6, cx + lean, 40 - h);
      g.bezierCurveTo(cx + lean + w * 0.3, 40 - h * 0.6, cx + w * 1.3, 40 - h * 0.45, cx + w, 40);
      g.quadraticCurveTo(cx, 45, cx - w, 40); g.fillStyle = col; g.fill();
    };
    const l = (R() - 0.5) * 10;
    const outer = g.createLinearGradient(0, 44, 0, 4); outer.addColorStop(0, '#ff7a1a'); outer.addColorStop(0.5, '#f04a1a'); outer.addColorStop(1, 'rgba(200,40,20,.75)');
    const inner = g.createLinearGradient(0, 44, 0, 12); inner.addColorStop(0, '#ffc23a'); inner.addColorStop(1, '#ff7d1a');
    tongue(10, 5.5, 16 + R() * 12, l * 0.6 - 4, outer);
    tongue(22, 5.5, 16 + R() * 12, l * 0.6 + 4, outer);
    tongue(16, 10.5, 32 + R() * 7, l, outer);
    tongue(12, 5, 14 + R() * 8, l * 0.5 - 2, inner);
    tongue(16, 8, 24 + R() * 5, l * 0.7, inner);
    tongue(16, 5, 14 + R() * 4, l * 0.4, '#fff0a0');
    // Melt the base into the glow underneath.
    g.globalCompositeOperation = 'destination-out';
    const fade = g.createLinearGradient(0, 33, 0, 43); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.85)');
    g.fillStyle = fade; g.fillRect(-10, 33, 52, 12);
  }, 3);
}
export { maskOf };
