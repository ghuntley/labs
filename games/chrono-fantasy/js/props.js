// Scenery painters. Each returns { p, ax, ay } where (ax, ay) is the ground anchor.
import { Pix, C, mix, alpha, ramp, rng, hash, noise, fbm, bayer } from './pix.js';

const out = (p, ax = p.w >> 1, ay = p.h - 2, extra) => ({ p, ax, ay, ...extra });
const R5 = a => a.map(C);
const clampI = (v, n = 5) => Math.max(0, Math.min(n - 1, v));

// Clustered-leaf canopy: many small lit blobs, back to front.
function foliage(p, cx, cy, rx, ry, r, seed, n = 26, blob = 6) {
  const rnd = rng(seed), pts = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd());
    pts.push([cx + Math.cos(a) * rx * d * 0.85, cy + Math.sin(a) * ry * d * 0.85, blob * (0.7 + rnd() * 0.6)]);
  }
  // base mass
  for (let y = Math.floor(cy - ry); y < cy + ry; y++) for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
    const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v < 0.72) p.px(x, y, r[v > 0.2 ? 0 : 1]);
  }
  pts.sort((a, b) => a[1] - b[1]);
  for (const [bx, by, br] of pts) {
    const gu = (bx - cx) / rx, gv = (by - cy) / ry, glob = 0.55 - gu * 0.22 - gv * 0.38;
    for (let y = Math.floor(by - br); y <= by + br; y++) for (let x = Math.floor(bx - br); x <= bx + br; x++) {
      const u = (x + 0.5 - bx) / br, v = (y + 0.5 - by) / br, q = u * u + v * v;
      const edge = 1 - hash(x >> 1, y >> 1, seed) * 0.35;
      if (q > edge) continue;
      const l = glob + (-u * 0.5 - v * 0.7) * 0.28 + (hash(x, y, seed + 1) - 0.5) * 0.16;
      p.px(x, y, r[clampI(Math.floor(l * 5))]);
    }
  }
}
const LEAF = {
  oak: ['#173a34', '#22573a', '#357a3c', '#5a9e40', '#94c454'],
  oak2: ['#1c3a2c', '#2c5a30', '#4a8034', '#78a83c', '#b4cc58'],
  autumn: ['#4a1e2a', '#7a3028', '#b0522a', '#dc8a34', '#f4c454'],
  pine: ['#10283a', '#1a4048', '#285c54', '#3e7a60', '#6a9a70'],
  blossom: ['#6a3a6a', '#a05a8a', '#d888b0', '#f4b4cc', '#ffe4ee'],
  sky: ['#3a4a8a', '#5a6ab0', '#7a90d0', '#a0b8e8', '#d0e4ff'],
  gold: ['#5a3a1a', '#8a5a20', '#c08a2a', '#e8b840', '#fff0a0'],
};

export function tree(kind = 'oak', seed = 1, s = 1) {
  const rnd = rng(seed);
  if (kind === 'pine' || kind === 'snowpine') {
    const W = Math.round(40 * s), H = Math.round(64 * s), p = new Pix(W, H), cx = W / 2, r = R5(LEAF.pine), snow = kind === 'snowpine';
    const sn = R5(['#8e9cc4', '#aab8da', '#c6d2ea', '#e4ecf8', '#ffffff']);
    p.box(Math.round(cx - 3 * s), Math.round(H - 14 * s), Math.round(6 * s), Math.round(12 * s), '#5a3a30');
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1), by = H - 10 * s - t * 10 * s, hw = (18 - k * 12) * s, th = 18 * s;
      for (let y = Math.floor(by - th); y <= by + 2; y++) for (let x = Math.floor(cx - hw - 1); x <= cx + hw + 1; x++) {
        const v = (y - (by - th)) / th, dx = x + 0.5 - cx;
        if (v <= 0) continue;
        const jag = (hash(Math.floor((x) / 2), t, seed) - 0.5) * 3 * s;
        const lim = hw * Math.min(1, v) ** 0.9 + (v > 0.7 ? jag : 0);
        if (Math.abs(dx) > lim || y > by + jag * 0.8 - Math.abs(dx) * 0.12) continue;
        const u = dx / (hw || 1);
        let l = 0.62 - u * 0.4 - v * 0.3 + (hash(x >> 1, y >> 1, seed + t) - 0.5) * 0.25;
        let c = r[clampI(Math.floor(l * 5))];
        if (snow) {
          const cap = 0.55 + Math.sin(x * 0.7 + t) * 0.12 + (noise(x / 4, t * 3, seed) - 0.5) * 0.4;
          if (v < cap + 0.12 || (v > 0.86 && hash(x >> 1, t, seed) < 0.5)) c = sn[clampI(Math.floor((0.95 - u * 0.45 - v * 0.5) * 5 + (bayer(x, y) - 0.5)))];
        }
        p.px(x, y, c);
      }
    }
    p.outline(null, { lit: 0.55, shade: 0.7 });
    return out(p, W >> 1, H - 3, { sh: [14 * s, 5 * s] });
  }
  if (kind === 'dead') {
    const W = Math.round(72 * s), H = Math.round(72 * s), p = new Pix(W, H), cx = W / 2, c = '#5a4a48';
    const br = (x, y, a, len, w, d) => {
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      p.limb(x, y, ex, ey, w, w * 0.65, c);
      if (d > 0) { br(ex, ey, a - 0.4 - rnd() * 0.4, len * 0.7, w * 0.65, d - 1); br(ex, ey, a + 0.3 + rnd() * 0.5, len * 0.68, w * 0.65, d - 1); }
    };
    br(cx, H - 4, -1.57 + (rnd() - 0.5) * 0.2, 19 * s, 3.6 * s, 3);
    p.limb(cx, H - 5, cx - 7 * s, H - 2, 2.5 * s, 1, c); p.limb(cx, H - 5, cx + 7 * s, H - 2, 2.5 * s, 1, c);
    p.outline();
    return out(p, W >> 1, H - 3, { sh: [9 * s, 3 * s] });
  }
  if (kind === 'crystal') {
    const p = new Pix(40, 60);
    const cols = ['#7ad0f0', '#c0a0ff', '#ffb0e0'], c = cols[seed % 3];
    shard(p, 12, 56, 6, 26, -5, c); shard(p, 28, 56, 6, 30, 6, c); shard(p, 20, 58, 9, 52, 1, c);
    p.outline(null, { lit: 0.4, shade: 0.6 });
    return out(p, 20, 57, { sh: [12, 4], light: [c, 46] });
  }
  const r = R5(LEAF[kind] ?? LEAF.oak);
  const W = Math.round(60 * s), H = Math.round(70 * s), p = new Pix(W, H), cx = W / 2;
  const bark = kind === 'sky' ? '#c8c0e0' : '#6a4634';
  p.limb(cx, H - 6 * s, cx, H - 34 * s, 5 * s, 3.5 * s, bark, { tex: (x, y) => (hash(x, y >> 2, seed) - 0.5) * 0.3 });
  p.limb(cx - 2, H - 8 * s, cx - 9 * s, H - 3, 3 * s, 1.2, bark); p.limb(cx + 2, H - 8 * s, cx + 9 * s, H - 3, 3 * s, 1.2, bark);
  p.limb(cx, H - 26 * s, cx - 10 * s, H - 36 * s, 2.5 * s, 1.5, bark); p.limb(cx, H - 28 * s, cx + 10 * s, H - 38 * s, 2.5 * s, 1.5, bark);
  const q = new Pix(W, H);
  foliage(q, cx - 11 * s, H - 36 * s, 15 * s, 12 * s, r, seed + 1, 16, 6 * s);
  foliage(q, cx + 12 * s, H - 37 * s, 15 * s, 12 * s, r, seed + 2, 16, 6 * s);
  foliage(q, cx, H - 48 * s, 20 * s, 16 * s, r, seed + 3, 26, 7 * s);
  // underside occlusion on trunk
  for (let y = Math.floor(H - 30 * s); y < H - 22 * s; y++) for (let x = 0; x < W; x++) if (p.get(x, y)) p.px(x, y, alpha('#100818', 0.45));
  p.blit(q, 0, 0);
  p.outline(null, { lit: 0.5, shade: 0.7 });
  return out(p, W >> 1, H - 4, { sh: [22 * s, 8 * s], sway: 1 });
}
function shard(p, x, y, w, h, lean, c) {
  const r = ramp(c), tx = x + lean, ty = y - h, sy = y - h * 0.72;
  p.poly([x - w, y, x - w + lean * 0.6, sy, tx, ty, x + lean * 0.3, y], r[3]);
  p.poly([x + lean * 0.3, y, tx, ty, x + w + lean * 0.6, sy, x + w, y], r[1]);
  p.poly([x - w * 0.5, y, x - w * 0.4 + lean * 0.6, sy, tx, ty, x - w * 0.1, y], r[4]);
  p.poly([x + w * 0.5, y, x + w * 0.6 + lean * 0.6, sy + 2, x + w + lean * 0.6, sy, x + w, y], r[2]);
}

export function bush(kind = 'oak', seed = 1) {
  const p = new Pix(28, 22), r = R5(LEAF[kind] ?? LEAF.oak);
  foliage(p, 14, 12, 12, 8, r, seed, 12, 4.5);
  if (seed % 2) { const rnd = rng(seed); for (let i = 0; i < 6; i++) { const x = 6 + rnd() * 16 | 0, y = 6 + rnd() * 9 | 0; if (p.get(x, y)) { p.px(x, y, '#ff6a7a'); p.px(x + 1, y, '#ffd0d0'); } } }
  if (kind === 'pine') for (let x = 0; x < 28; x++) { let n = 0; for (let y = 0; y < 22; y++) if (p.get(x, y) && n++ < 4) p.px(x, y, n < 3 ? '#f4f8ff' : '#c6d2ea'); }
  p.outline(null, { lit: 0.5, shade: 0.7 });
  return out(p, 14, 19, { sh: [11, 3] });
}
export function rock(c = '#7a7488', seed = 1, s = 1, snow = false) {
  const W = Math.round(30 * s), H = Math.round(24 * s), p = new Pix(W, H), rnd = rng(seed), r = ramp(c);
  const pts = [2, H - 3, 3 + rnd() * 3, H * 0.45, W * 0.3, 3 + rnd() * 3, W * 0.62, 2, W - 4, H * 0.4, W - 2, H - 3];
  p.facet(pts, r, { mid: 0.55, tex: (x, y) => (noise(x / 3, y / 3, seed) - 0.5) * 0.3 });
  p.poly([W * 0.3, 5, W * 0.6, 3, W * 0.5, H * 0.45, W * 0.2, H * 0.5], r[3]);
  p.poly([W * 0.5, H * 0.45, W - 5, H * 0.42, W - 3, H - 3, W * 0.45, H - 3], r[1]);
  p.line(W * 0.5, H * 0.45, W * 0.42, H - 4, r[0]);
  if (snow) for (let x = 0; x < W; x++) { let n = 0; for (let y = 0; y < H; y++) if (p.get(x, y)) { if (n++ < H * 0.28 + (x % 3)) p.px(x, y, x < W * 0.6 ? '#f0f5ff' : '#b8c6e4'); } }
  p.outline();
  return out(p, W >> 1, H - 3, { sh: [13 * s, 4 * s] });
}

// ------------------------------------------------------------ buildings
function roofTiles(p, pts, c, y0, y1, snow, seed = 1) {
  const r = ramp(c);
  p.poly(pts, (x, y) => {
    const row = Math.floor((y - y0) / 5), j = (y - y0) % 5, off = (row & 1) * 4, i = (x + off) % 8, v = hash(Math.floor((x + off) / 8), row, seed);
    const t = (y - y0) / Math.max(1, y1 - y0);
    let k = t < 0.3 ? 3 : t < 0.75 ? 2 : 1;
    if (v < 0.2) k--; else if (v > 0.85) k++;
    if (j === 4) k = 0; else if (i === 0) k -= 1; else if (j === 0) k += 1;
    if (j === 3 && (i === 1 || i === 7)) k--;
    if (snow) {
      const cover = fbm(x / 16, y / 10, seed, 2) + (0.5 - t) * 0.8;
      if (cover > 0.5) { const sn = ['#9aa8cc', '#b8c6e4', '#d4def0', '#eaf0fa', '#ffffff']; let s = 3 - (t > 0.5 ? 1 : 0) - (j === 4 ? 1 : 0) + (cover > 0.6 && j < 2 ? 1 : 0); if (cover < 0.55) s = 1; return C(sn[clampI(s)]); }
    }
    return r[clampI(k)];
  });
}
function windowAt(p, x, y, w, h, lit, frame = '#4a2e24', arch = false) {
  const f = ramp(frame);
  p.rect(x - 1, y - 1, w + 2, h + 2, f[1]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (arch && j < 3 && Math.abs(i - w / 2 + 0.5) > w / 2 - (3 - j)) { p.px(x + i, y + j, f[1]); continue; }
    const t = j / h;
    p.px(x + i, y + j, lit ? (t < 0.35 ? '#fff0b0' : t < 0.7 ? '#ffc860' : '#f09a40') : ((i + j) % 9 < 2 ? '#8aa0c8' : t < 0.5 ? '#4a5a80' : '#34405e'));
  }
  p.vl(x + (w >> 1), y, h, f[1]); p.hl(x, y + (h >> 1), w, f[1]);
  p.hl(x - 2, y + h + 1, w + 4, f[3]); p.hl(x - 2, y + h + 2, w + 4, f[0]);
}
function planks(p, x, y, w, h, c, seed, vert = false) {
  const r = ramp(c);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = vert ? i : j, b = vert ? j : i, k = a % 5, id = (a / 5) | 0;
    let t = 2 + (hash(id, 0, seed) < 0.3 ? -1 : 0);
    if (k === 4) t = 0; else if (k === 0) t++;
    if (noise(b / 6, id * 3.1, seed) > 0.75) t--;
    p.px(x + i, y + j, r[clampI(t)]);
  }
}
function bricks(p, x, y, w, h, c, seed, bw = 8, bh = 4) {
  const r = Array.isArray(c) ? c.map(C) : ramp(c);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const row = (j / bh) | 0, off = (row & 1) * (bw >> 1), bi = (i + off) % bw, bj = j % bh, v = hash(((i + off) / bw) | 0, row, seed);
    let t = v < 0.25 ? 1 : v < 0.8 ? 2 : 3;
    if (bj === bh - 1 || bi === bw - 1) t = 0; else if (bj === 0 && t < 4 && v > 0.5) t++;
    p.px(x + i, y + j, r[t === 0 ? 1 : t] ); if (t === 0) p.px(x + i, y + j, mix(r[0], r[1], 0.5));
  }
}

export function house(o = {}) {
  const w = o.w ?? 80, wallH = o.wallH ?? 34, roofH = o.roofH ?? 38, seed = o.seed ?? 1;
  const W = w + 12, H = wallH + roofH + 22, p = new Pix(W, H), x0 = 6, base = H - 2, wy = base - wallH;
  const wall = o.wall ?? '#d8c4a0', roof = o.roof ?? '#a04a3a', beam = ramp(o.beam ?? '#5e3c2c');
  const lights = [];
  // chimney
  if (o.chimney !== false) { const cx = x0 + w - 24; bricks(p, cx, 6, 11, 30, '#8a6a64', seed, 6, 4); p.rect(cx - 1, 4, 13, 3, '#5a4a50'); if (o.snow) p.rect(cx - 1, 2, 13, 3, '#f0f5ff'); }
  // wall
  if (o.stone) bricks(p, x0, wy, w, wallH, wall, seed, 10, 5);
  else {
    const r = ramp(wall, 0.6);
    for (let j = 0; j < wallH; j++) for (let i = 0; i < w; i++) p.px(x0 + i, wy + j, r[clampI(Math.floor(2.6 - j / wallH * 1.2 + (hash(i, j, seed) - 0.5) * 0.7 - (i > w - 6 ? 1 : 0)))]);
    for (const bx of [0, w - 3, Math.floor(w * 0.3), Math.floor(w * 0.68)]) p.rect(x0 + bx, wy, 3, wallH, beam[2]), p.vl(x0 + bx, wy, wallH, beam[3]);
    p.rect(x0, wy + wallH - 12, w, 2, beam[1]);
  }
  bricks(p, x0, base - 6, w, 6, '#77708a', seed + 3, 8, 3);
  // door
  const dx = x0 + Math.floor(w * (o.door ?? 0.5)) - 7;
  p.rect(dx - 2, base - 24, 18, 24, beam[1]);
  planks(p, dx, base - 21, 14, 21, o.doorC ?? '#7a4a2e', seed, true);
  p.rect(dx, base - 22, 14, 1, beam[0]); p.px(dx, base - 21, beam[1]); p.px(dx + 13, base - 21, beam[1]);
  p.rect(dx + 10, base - 11, 2, 2, '#f0c850');
  p.rect(dx - 3, base - 1, 20, 2, '#9a94a8');
  // windows
  const lit = o.lit ?? true;
  for (const fx of o.wins ?? [0.16, 0.84]) {
    const wx = x0 + Math.floor(w * fx) - 6;
    if (Math.abs(wx + 6 - (dx + 7)) < 14) continue;
    windowAt(p, wx, wy + 9, 12, 11, lit && !o.ruined);
    if (o.boxes) { p.rect(wx - 2, wy + 23, 16, 3, beam[2]); for (let i = 0; i < 16; i += 2) { p.px(wx - 2 + i, wy + 22, '#4a9a40'); p.px(wx - 1 + i, wy + 21 + (i % 4 ? 1 : 0), ['#ff6080', '#ffd040', '#ffffff'][(i / 2) % 3]); } }
    if (lit && !o.ruined) lights.push([wx + 6, wy + 15]);
  }
  if (o.sign) { // hanging shop sign
    const sx = dx + 18; p.rect(sx, wy + 6, 12, 1, '#2a2030'); p.rect(sx + 2, wy + 8, 10, 9, '#e8c890'); p.rect(sx + 2, wy + 8, 10, 1, beam[1]); p.rect(sx + 2, wy + 16, 10, 1, beam[1]);
    if (o.sign === 'item') { p.rect(sx + 6, wy + 10, 2, 1, '#ffffff'); p.rect(sx + 5, wy + 11, 4, 4, '#e04050'); p.px(sx + 5, wy + 12, '#ffa0a0'); }
    else { p.line(sx + 4, wy + 15, sx + 10, wy + 10, '#6070a0'); p.line(sx + 4, wy + 12, sx + 7, wy + 15, '#a07020'); }
  }
  // eave shadow
  for (let j = 0; j < 5; j++) p.rect(x0, wy + j, w, 1, alpha('#1a1030', 0.5 - j * 0.1));
  // roof
  const ry = wy - roofH + 2, inset = o.inset ?? 12;
  roofTiles(p, [x0 - 5, wy + 3, x0 + inset, ry, x0 + w - inset, ry, x0 + w + 5, wy + 3], roof, ry, wy + 3, o.snow, seed);
  const rr = ramp(roof);
  p.rect(x0 + inset, ry - 1, w - inset * 2, 3, o.snow ? '#ffffff' : rr[3]); p.hl(x0 + inset, ry + 2, w - inset * 2, o.snow ? '#b8c6e4' : rr[1]);
  p.rect(x0 - 5, wy + 3, w + 10, 2, beam[1]); p.hl(x0 - 5, wy + 3, w + 10, beam[2]);
  // side shading on the hips
  p.poly([x0 - 5, wy + 3, x0 + inset, ry, x0 + inset + 3, ry, x0 + 4, wy + 3], alpha('#fff0d0', 0.12));
  p.poly([x0 + w + 5, wy + 3, x0 + w - inset, ry, x0 + w - inset - 4, ry, x0 + w - 8, wy + 3], alpha('#1a1030', 0.3));
  // dormer / gable
  if (o.gable !== false && w >= 64) {
    const gx = dx + 7, gw = 15, gy = wy + 2;
    p.poly([gx - gw + 3, gy, gx, gy - 20, gx + gw - 3, gy], ramp(wall, 0.6)[2]);
    for (let k = 0; k < 4; k++) { p.line(gx - gw - 1 + k * 0, gy - k + 1, gx, gy - 23 - k + 1, o.snow && k > 1 ? '#f4f8ff' : rr[k === 0 ? 0 : 3 - (k > 2 ? 0 : 1)]); p.line(gx + gw + 1, gy - k + 1, gx, gy - 23 - k + 1, o.snow && k > 1 ? '#c6d2ea' : rr[k === 0 ? 0 : 1]); }
    p.ell(gx, gy - 8, 5, 5, beam[1]); p.ell(gx, gy - 8, 4, 4, lit && !o.ruined ? '#ffc860' : '#34405e'); p.vl(gx, gy - 12, 8, beam[1]); p.hl(gx - 4, gy - 8, 8, beam[1]);
    if (lit && !o.ruined) p.px(gx - 2, gy - 10, '#fff4c0');
  }
  if (o.snow) for (let x = x0 - 4; x < x0 + w + 4; x++) { const l = hash(x, 1, seed); if (l < 0.3) p.vl(x, wy + 5, 1 + ((l * 16) | 0), '#d8ecff'); }
  if (o.ruined) {
    const rnd = rng(seed + 9);
    for (let k = 0; k < 3; k++) { const hx = x0 + 10 + rnd() * (w - 20), hy = ry + 8 + rnd() * (roofH - 14), hr = 6 + rnd() * 8;
      for (let y = -hr; y < hr; y++) for (let x = -hr; x < hr; x++) if (x * x + y * y < hr * hr * (0.6 + hash(x >> 1, y >> 1, k) * 0.6) && p.get(hx + x | 0, hy + y | 0)) p.px(hx + x, hy + y, ((hx + x) | 0) % 6 < 2 ? '#3a2a28' : '#150e14'); }
    for (let i = 0; i < w * wallH * 0.5; i++) { const x = x0 + (rnd() * w | 0), y = wy + (rnd() * wallH | 0); if (fbm(x / 10, y / 10, seed, 2) > 0.55) p.px(x, y, alpha('#1a1018', 0.35)); }
  }
  p.outline(null, { lit: 0.6, shade: 0.75 });
  return out(p, W >> 1, base, { lights, smoke: o.chimney !== false && !o.ruined ? [x0 + w - 18, 4] : null, foot: [w, 30] });
}

export function tower(o = {}) {
  const w = o.w ?? 36, h = o.h ?? 80, c = o.c ?? '#9a94a4', roof = o.roof ?? '#3a5aa0', rh = o.rh ?? 40;
  const W = w + 12, H = h + rh + 16, p = new Pix(W, H), x0 = 6, base = H - 2, top = base - h, r = ramp(c);
  bricks(p, x0, top, w, h, c, o.seed ?? 3, 9, 5);
  for (let i = 0; i < w; i++) { const u = i / w; const a = u < 0.15 ? 0 : u > 0.6 ? (u - 0.6) * 1.3 : 0; if (a > 0) p.rect(x0 + i, top, 1, h, alpha('#140c28', Math.min(0.6, a))); if (u > 0.12 && u < 0.3) p.rect(x0 + i, top, 1, h, alpha('#fff4e0', 0.12)); }
  for (let y = top + 14; y < base - 20; y += 28) windowAt(p, x0 + (w >> 1) - 3, y, 6, 11, !o.ruined && (o.lit ?? true), '#3a3448', true);
  p.rect(x0 - 3, top - 2, w + 6, 6, r[2]); p.hl(x0 - 3, top - 2, w + 6, r[4]); p.hl(x0 - 3, top + 3, w + 6, r[0]);
  for (let i = 0; i < w; i += 6) p.rect(x0 + i, top + 4, 3, 3, r[1]);
  if (o.ruined) { for (let x = 0; x < W; x++) { const cut = top + 6 + noise(x / 6, 1, o.seed ?? 1) * 26; for (let y = 0; y < cut; y++) p.clear(x, y); } }
  else if (o.flat) { for (let i = -3; i < w + 3; i += 8) { p.rect(x0 + i, top - 8, 5, 6, r[2]); p.hl(x0 + i, top - 8, 5, r[4]); } }
  else {
    const rr = ramp(roof), cx = W / 2;
    for (let y = 0; y < rh; y++) { const hw = (w / 2 + 4) * (y / rh) ** 1.25; for (let x = Math.floor(cx - hw); x < cx + hw; x++) { const u = (x - cx) / (hw || 1); let k = 2.4 - u * 1.8 - ((y % 5 === 4) ? 1 : 0) + ((x + ((y / 5) | 0) * 2) % 6 === 0 ? -0.6 : 0); p.px(x, top - 2 - rh + y, o.snow && noise(x / 5, y / 5, 2) > 0.62 - y / rh * 0.3 ? C(u < 0.2 ? '#f0f5ff' : '#b0bedc') : rr[clampI(Math.floor(k))]); } }
    p.vl(Math.floor(cx), top - rh - 12, 12, '#d8b050');
    if (o.flag) { p.poly([cx + 1, top - rh - 12, cx + 12, top - rh - 9, cx + 1, top - rh - 6], o.flag); }
  }
  p.outline(null, { lit: 0.6, shade: 0.75 });
  return out(p, W >> 1, base, { foot: [w, 16] });
}

export function castle(o = {}) {
  const W = 208, H = 190, p = new Pix(W + 16, H + 24), c = o.c ?? '#a8a0a8', roof = o.roof ?? '#3c5ca8', r = ramp(c);
  const put = (s, x, y) => p.blit(s.p, x - s.ax + 8, y - s.ay + 24);
  put(tower({ w: 44, h: 96, rh: 54, c, roof, flag: '#e8c040', seed: 5, ruined: o.ruined }), 104, 150);
  put(tower({ w: 28, h: 70, rh: 36, c, roof, seed: 6, flag: '#c03a48', ruined: o.ruined }), 62, 160);
  put(tower({ w: 28, h: 70, rh: 36, c, roof, seed: 7, flag: '#c03a48', ruined: o.ruined }), 146, 160);
  const q = new Pix(W, H);
  bricks(q, 20, 128, 168, 60, c, 11, 12, 6);
  for (let x = 20; x < 188; x += 12) { bricks(q, x, 120, 8, 8, c, x, 8, 4); q.hl(x, 120, 8, r[4]); }
  q.rect(20, 128, 168, 2, r[3]); q.rect(20, 130, 168, 2, alpha('#140c28', 0.35));
  for (let j = 0; j < 20; j++) q.rect(20, 168 + j, 168, 1, alpha('#140c28', j / 50));
  // gate
  q.rect(86, 146, 36, 42, r[1]); q.ell(104, 148, 18, 14, r[1]);
  q.rect(90, 150, 28, 38, '#1a1420'); q.ell(104, 151, 14, 12, '#1a1420');
  for (let x = 92; x < 118; x += 5) q.vl(x, 142, 22, '#5a5464'); for (let y = 146; y < 164; y += 5) q.hl(91, y, 26, '#5a5464');
  for (let a = 0; a <= 12; a++) { const t = Math.PI + a / 12 * Math.PI; q.rect(104 + Math.cos(t) * 16 - 1, 150 + Math.sin(t) * 14 - 1, 3, 3, r[a % 2 ? 3 : 4]); }
  if (!o.ruined) for (const bx of [70, 130]) { q.rect(bx, 134, 10, 30, '#b02a3c'); q.poly([bx, 164, bx + 10, 164, bx + 5, 160], r[2]); q.rect(bx, 134, 10, 2, '#e8c040'); q.vl(bx, 134, 30, '#d8a838'); q.vl(bx + 9, 134, 30, '#d8a838'); q.ell(bx + 5, 146, 3, 3, '#f0c848'); q.rect(bx + 4, 150, 2, 6, '#f0c848'); }
  else for (let x = 20; x < 188; x++) { const cut = 118 + Math.max(0, noise(x / 20, 4, 3) - 0.4) * 70; for (let y = 110; y < cut; y++) q.clear(x, y); }
  q.outline();
  p.blit(q, 8, 24);
  put(tower({ w: 32, h: 64, rh: 34, c, roof, seed: 8, ruined: o.ruined }), 22, 189);
  put(tower({ w: 32, h: 64, rh: 34, c, roof, seed: 9, ruined: o.ruined }), 186, 189);
  return out(p, 112, 212, { foot: [200, 40] });
}

// ------------------------------------------------------------ small props
export function lamp(c = '#ffd27a', h = 40) {
  const p = new Pix(14, h + 4), m = '#3a3448';
  p.rect(6, 10, 2, h - 8, m); p.vl(6, 10, h - 8, '#5a5470'); p.rect(4, h - 2, 6, 4, m); p.rect(5, h - 5, 4, 3, m);
  p.rect(3, 3, 8, 9, m); p.rect(4, 4, 6, 7, c); p.rect(5, 5, 3, 4, '#fffbe8'); p.rect(2, 2, 10, 2, m); p.rect(5, 0, 4, 2, m); p.rect(4, 12, 6, 1, m);
  return out(p, 7, h + 1, { light: [c, 70, -h + 8] });
}
export function lanternPost(c = '#ff7a4a') {
  const p = new Pix(16, 40);
  p.rect(3, 4, 2, 35, '#5a3a2a'); p.rect(3, 4, 10, 2, '#5a3a2a'); p.vl(11, 6, 3, '#2a2020');
  p.ball(11, 13, 4, 5, c, { lx: 0, ly: 0, bias: 0.25 }); p.hl(9, 8, 5, '#3a2020'); p.hl(9, 18, 5, '#3a2020'); p.vl(11, 19, 3, '#f0c040');
  p.outline(null, { lit: 0.5 });
  return out(p, 4, 38, { light: [c, 56, -25, 7] });
}
export function barrel() {
  const p = new Pix(16, 20), r = ramp('#8a5a34');
  for (let y = 2; y < 19; y++) { const bulge = Math.round(Math.sin((y - 2) / 17 * 3.14) * 1.5); for (let x = 3 - bulge; x < 13 + bulge; x++) { const u = (x - 2) / 12; p.px(x, y, r[clampI(Math.floor(3.6 - u * 3.4 - (x % 3 === 0 ? 0.8 : 0)))]); } }
  for (const y of [5, 15]) p.hl(2, y, 12, '#4a4654'), p.hl(3, y, 3, '#8a8698');
  p.ell(8, 3, 5.5, 2, r[3]); p.ell(8, 3, 4, 1.2, r[1]);
  p.outline(); return out(p, 8, 18, { sh: [7, 2] });
}
export function crate(s = 14) {
  const p = new Pix(s + 2, s + 6), r = ramp('#a87444');
  p.rect(1, 1, s, 5, r[3]); p.hl(1, 1, s, r[4]); p.rect(1, 6, s, s - 1, r[2]);
  p.rect(1, 6, s, 1, r[1]); for (let i = 3; i < s; i += 4) p.vl(1 + i, 7, s - 2, r[1]);
  p.rect(1, 6, 2, s - 1, r[3]); p.rect(s - 1, 6, 2, s - 1, r[1]); p.rect(1, s + 3, s, 2, r[1]); p.line(3, 8, s - 2, s + 2, r[3]); p.line(3, 9, s - 2, s + 3, r[1]);
  p.outline(); return out(p, (s >> 1) + 1, s + 4, { sh: [s / 2, 2] });
}
export function fence(n = 3, snow = false) {
  const W = n * 16 + 2, p = new Pix(W, 18), r = ramp('#8a6040');
  p.rect(0, 6, W, 2, r[2]); p.hl(0, 6, W, r[3]); p.rect(0, 11, W, 2, r[2]); p.hl(0, 12, W, r[1]);
  for (let i = 0; i <= n; i++) { const x = Math.min(W - 4, i * 16); p.rect(x, 2, 4, 15, r[2]); p.vl(x, 2, 15, r[3]); p.vl(x + 3, 2, 15, r[1]); p.hl(x, 2, 4, snow ? '#ffffff' : r[4]); if (snow) p.hl(x, 3, 4, '#d0dcf0'); }
  if (snow) p.hl(0, 5, W, '#f0f5ff');
  p.outline(null, { lit: 0.5, shade: 0.6 }); return out(p, W >> 1, 16);
}
export function stall(c1 = '#c83a48', c2 = '#f4e8d0', seed = 1) {
  const p = new Pix(56, 54), rnd = rng(seed), wood = ramp('#8a5a34');
  p.rect(5, 14, 3, 38, wood[1]); p.rect(48, 14, 3, 38, wood[1]);
  p.rect(8, 18, 40, 18, '#3a2430');
  planks(p, 4, 36, 48, 16, '#9a6a40', seed); p.rect(2, 33, 52, 4, wood[3]); p.hl(2, 33, 52, wood[4]); p.hl(2, 37, 52, wood[0]);
  const goods = ['#e84a3a', '#f0b030', '#70b040', '#f08a30', '#b060c0'];
  for (let i = 0; i < 5; i++) { const g = goods[(i + seed) % 5]; for (let k = 0; k < 6; k++) p.ball(10 + i * 9 + (k % 3) * 3 - 2 + (k > 2 ? 1.5 : 0), 32 - (k > 2 ? 3 : 0) - (k > 4 ? 2 : 0), 2, 2, g); }
  for (let x = 0; x < 56; x++) { const st = ((x / 7) | 0) % 2 ? c2 : c1, r = ramp(st); for (let y = 4; y < 20; y++) { const inset = (20 - y) * 0.3; if (x < inset || x > 55 - inset) continue; p.px(x, y, r[y < 7 ? 3 : y < 15 ? 2 : 1]); } const sc = Math.round(Math.sin(((x % 7) / 7) * 3.14) * 3); for (let y = 20; y < 20 + sc; y++) p.px(x, y, r[1]); }
  p.outline(); return out(p, 28, 52, { foot: [48, 14], light: ['#ffc070', 40, -24] });
}
export function well() {
  const p = new Pix(36, 44);
  p.rect(6, 8, 3, 24, '#6a4630'); p.rect(27, 8, 3, 24, '#6a4630'); p.rect(6, 14, 24, 2, '#4a3020'); p.vl(18, 16, 10, '#d8c8a0'); p.rect(16, 24, 5, 4, '#7a5a40');
  bricks(p, 4, 30, 28, 12, '#8a8494', 4, 7, 4); p.ell(18, 30, 14, 5, '#a8a2b0'); p.ell(18, 30, 10, 3, '#1a2440');
  roofTiles(p, [0, 12, 10, 2, 26, 2, 36, 12], '#a04a3a', 2, 12, false, 3);
  p.outline(); return out(p, 18, 41, { sh: [15, 4] });
}
export function signpost() {
  const p = new Pix(20, 24); p.rect(9, 8, 3, 15, '#6a4630'); planks(p, 2, 3, 16, 10, '#b08050', 2); p.hl(5, 6, 10, '#4a2e20'); p.hl(5, 9, 7, '#4a2e20');
  p.outline(); return out(p, 10, 22);
}
export function chest(open = false, kind = 'wood') {
  const p = new Pix(20, 18), c = kind === 'gold' ? '#7a3a8a' : kind === 'iron' ? '#4a5a78' : '#9a5a30', t = ramp(kind === 'iron' ? '#a0b0d0' : '#e8b840'), r = ramp(c);
  p.box(2, 8, 16, 9, r); p.hl(2, 12, 16, r[1]);
  if (open) { p.rect(2, 2, 16, 6, r[1]); p.rect(3, 7, 14, 3, '#1a1018'); p.hl(2, 2, 16, t[2]); }
  else { p.box(2, 3, 16, 6, r, { bias: 1 }); p.rect(2, 8, 16, 1, r[0]); p.rect(1 + 1, 3, 1, 1, r[1]); p.rect(8, 7, 4, 5, t[2]); p.px(9, 8, t[4]); p.rect(9, 10, 2, 1, '#2a1a10'); }
  for (const x of [4, 14]) { p.rect(x, open ? 8 : 3, 2, open ? 9 : 14, t[2]); p.vl(x, open ? 8 : 3, open ? 9 : 14, t[3]); }
  p.outline(); return out(p, 10, 16, { sh: [9, 2] });
}
export function campfire() {
  const p = new Pix(24, 14);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; p.ball(12 + Math.cos(a) * 8, 8 + Math.sin(a) * 3.5, 2.4, 2, '#7a7480'); }
  p.line(6, 9, 17, 6, '#5a3420', 2); p.line(7, 6, 18, 9, '#7a4a2a', 2);
  return out(p, 12, 10, { light: ['#ff9a40', 90, -6], fire: 1 });
}
export function pillar(c = '#d8d0e8', h = 56, broken = false, seed = 1) {
  const p = new Pix(24, h + 8), r = ramp(c), base = h + 6;
  for (let y = 8; y < base - 5; y++) for (let x = 6; x < 18; x++) { const u = (x - 6) / 12; let k = 3.8 - u * 3.6; if ((x - 6) % 3 === 2) k -= 1; p.px(x, y, r[clampI(Math.floor(k))]); }
  p.box(3, base - 6, 18, 6, r); p.box(4, base - 8, 16, 2, r);
  if (broken) { for (let x = 0; x < 24; x++) { const cut = h * 0.35 + noise(x / 3, 0, seed) * 12; for (let y = 0; y < cut; y++) p.clear(x, y); } }
  else { p.box(3, 3, 18, 5, r); p.box(4, 8, 16, 2, r, { bias: -1 }); p.hl(3, 5, 18, '#e0b850'); }
  p.outline(); return out(p, 12, base, { sh: [11, 3] });
}
export function statue(c = '#a8a4b4') {
  const p = new Pix(28, 48), r = ramp(c);
  p.box(4, 34, 20, 12, r); p.box(2, 32, 24, 3, r); p.box(2, 44, 24, 3, r);
  p.part(q => { q.facet([9, 33, 11, 16, 17, 16, 19, 33], r); q.ball(14, 11, 4.5, 5, r); q.limb(17, 18, 22, 8, 2, 1.6, r); q.line(23, 1, 23, 14, r[4]); q.limb(11, 18, 8, 26, 2, 1.6, r); });
  p.outline(); return out(p, 14, 46, { sh: [12, 3] });
}
export function tent(c = '#b8483a') {
  const p = new Pix(64, 56), r = ramp(c), r2 = ramp('#f0e0c0');
  p.poly([2, 52, 8, 26, 32, 6, 56, 26, 62, 52], (x, y) => { const a = Math.atan2(x - 32, (y - 4)) * 7; const st = Math.floor(a + 20) % 2; const k = clampI(Math.floor(3.2 - (x / 64) * 2.4 - (y > 44 ? 0.6 : 0))); return (st ? r : r2)[k]; });
  p.poly([24, 52, 32, 28, 40, 52], '#2a1820'); p.poly([32, 28, 40, 52, 44, 52], r[1]);
  for (let x = 8; x < 56; x += 6) p.ell(x + 3, 27, 3, 2.5, '#e8b840');
  p.vl(32, 0, 8, '#5a3a2a'); p.poly([33, 0, 41, 2, 33, 5], '#f0c040');
  p.outline(); return out(p, 32, 52, { foot: [52, 18] });
}
export function snowman() {
  const p = new Pix(22, 30), s = ['#8e9cc4', '#b0bede', '#d4def2', '#f0f5ff', '#ffffff'];
  p.ball(11, 21, 8, 7.5, s); p.ball(11, 10, 5.5, 5.5, s); p.rect(6, 14, 10, 2, '#d03a48'); p.rect(13, 15, 2, 5, '#d03a48');
  p.px(9, 9, '#201828'); p.px(13, 9, '#201828'); p.rect(11, 11, 3, 1, '#f08a30'); p.rect(6, 4, 10, 2, '#2a2838'); p.rect(8, 0, 6, 4, '#2a2838');
  p.outline(null, { lit: 0.4, shade: 0.6 }); return out(p, 11, 28, { sh: [8, 2] });
}
export function machine(seed = 1, c = '#6a6470', glowC = '#60e0c0') {
  // generic industrial block: boiler, pipes, gauges
  const p = new Pix(48, 60), rnd = rng(seed), r = ramp(c);
  p.box(30, 4, 7, 30, '#5a5460'); p.box(29, 3, 9, 4, '#8a6a4a');
  p.box(6, 22, 34, 36, r, { grad: 1 }); p.ball(23, 23, 17, 8, r);
  for (const y of [30, 48]) { p.rect(6, y, 34, 3, '#a07a48'); p.hl(6, y, 34, '#d0a868'); for (let x = 8; x < 40; x += 6) p.px(x, y + 1, '#4a3420'); }
  p.rect(12, 36, 14, 9, '#1a1820'); for (let x = 13; x < 25; x += 3) p.rect(x, 37, 2, 7, glowC);
  p.ball(32, 40, 4, 4, '#c8a060'); p.ell(32, 40, 2.6, 2.6, '#f0e8d8'); p.line(32, 40, 33, 38, '#c02020');
  p.limb(40, 44, 45, 44, 2.5, 2.5, '#8a6a4a'); p.limb(45, 44, 45, 57, 2.5, 2.5, '#8a6a4a');
  for (let i = 0; i < 20; i++) p.over(6 + (rnd() * 34 | 0), 24 + (rnd() * 32 | 0), alpha('#7a3a20', 0.5));
  p.outline(); return out(p, 24, 57, { foot: [36, 14], light: [glowC, 40, -17, -5] });
}
export function dome(o = {}) {
  const w = o.w ?? 96, h = o.h ?? 70, p = new Pix(w + 8, h + 16), c = o.c ?? '#8a8a90', r = ramp(c), cx = (w + 8) / 2, base = h + 13;
  p.ball(cx, base - 14, w / 2, h - 10, r, { tex: (x, y) => (noise(x / 8, y / 8, 4) - 0.5) * 0.25 + ((Math.abs(((x - cx) / (1 - (base - 14 - y) / (h + 30))) % 16) < 1) ? -0.3 : 0) + ((y % 14) === 0 ? -0.25 : 0), dither: 0.6 });
  for (let y = base - 14; y < p.h; y++) for (let x = 0; x < p.w; x++) p.clear(x, y);
  p.box(4, base - 16, w, 16, r, { bias: -1 });
  for (let x = 10; x < w; x += 14) { p.rect(x, base - 11, 8, 4, '#1a1820'); if (!o.dead || x % 28 === 10) p.rect(x + 1, base - 10, 6, 2, o.glow ?? '#f0b050'); }
  p.rect(cx - 10, base - 26, 20, 26, r[1]); p.rect(cx - 7, base - 23, 14, 23, '#15121a'); p.rect(cx - 7, base - 23, 14, 2, o.glow ?? '#f0b050');
  p.vl(Math.round(cx), 2, 14, r[3]); p.rect(cx - 1, 1, 3, 3, '#ff5040');
  if (o.dead) for (let i = 0; i < 400; i++) { const x = (hash(i, 1, 3) * p.w) | 0, y = (hash(i, 2, 3) * p.h) | 0; if (fbm(x / 12, y / 12, 8, 2) > 0.58) for (let k = 0; k < 6; k++) p.over(x + k, y + (k & 1), alpha('#6a3020', 0.35)); }
  p.outline(); return out(p, cx | 0, base, { foot: [w - 8, 26], light: [o.glow ?? '#f0b050', 40, -12] });
}
export function scrap(seed = 1) {
  const p = new Pix(40, 26), rnd = rng(seed);
  for (let i = 0; i < 9; i++) { const x = 8 + rnd() * 24, y = 12 + rnd() * 10, c = ['#6a5a58', '#7a4a34', '#55586a', '#8a7a6a'][i % 4]; p.part(q => { if (i % 3 === 0) { q.ball(x, y, 6, 6, c); q.ell(x, y, 2.5, 2.5, '#2a2028'); } else q.facet([x - 7, y + 3, x - 3, y - 5, x + 7, y - 2, x + 5, y + 4], c); }); }
  return out(p, 20, 23, { sh: [16, 4] });
}
export function spireRock(c = '#3e3054', h = 70, seed = 1, glowC = '#ff4a6a') {
  const p = new Pix(40, h + 4), r = ramp(c), rnd = rng(seed);
  const pk = (x, w, hh, l) => { p.facet([x - w, h, x - w * 0.6 + l * 0.5, h - hh * 0.6, x + l, h - hh, x + w * 0.5 + l * 0.4, h - hh * 0.5, x + w, h], r, { gx: 1.1, gy: 0.3, mid: 0.5, tex: (a, b) => (noise(a / 3, b / 6, seed) - 0.5) * 0.35 }); };
  pk(12, 9, h * 0.6, -3); pk(28, 9, h * 0.5, 4); pk(20, 11, h - 2, (rnd() - 0.5) * 6);
  let x = 20, y = h * 0.4; for (let i = 0; i < 6; i++) { const nx = x + (rnd() - 0.5) * 6; p.line(x, y, nx, y + 5, glowC); x = nx; y += 5; }
  p.outline(); return out(p, 20, h, { sh: [16, 4], light: [glowC, 36, -h * 0.4] });
}
export function skyTower(o = {}) {
  const w = o.w ?? 40, h = o.h ?? 110, W = w + 30, H = h + 60, p = new Pix(W, H), cx = W / 2, base = H - 3;
  const r = R5(['#7a70a8', '#a49cc8', '#ccc6e4', '#e8e4f6', '#ffffff']), g = ramp(o.gold ?? '#e0b860'), d = ramp(o.dome ?? '#5a8ad8');
  for (let y = 0; y < h; y++) { const t = y / h, hw = (w / 2) * (0.55 + 0.45 * t ** 1.5) + (y % 36 < 4 ? 3 : 0); for (let x = Math.floor(cx - hw); x < cx + hw; x++) { const u = (x - cx) / hw; const k = clampI(Math.floor(3.3 - u * 2 - (u < -0.8 ? 1 : 0))); p.px(x, base - h + y, y % 36 < 4 ? g[clampI(k)] : r[k]); } }
  for (let y = base - h + 12; y < base - 24; y += 36) for (const s of [-1, 0, 1]) { if (w < 40 && s) continue; const x = Math.round(cx + s * 9) - 2; p.rect(x, y + 2, 4, 12, '#4a4a90'); p.rect(x + 1, y, 2, 2, '#4a4a90'); p.rect(x + 1, y + 3, 2, 9, o.glow ?? '#a0f0ff'); }
  const top = base - h, dw = w * 0.36;
  p.ball(cx, top, dw + 2, dw * 1.1, d, { bias: 0.05 });
  for (let y = top + 1; y < top + 20 && y < base; y++) { const hw = (w / 2) * 0.55 + 3; for (let x = Math.floor(cx - hw - 12); x < cx + hw + 12; x++) { if (Math.abs(x - cx) >= (w / 2) * 0.55 + ((y - top) % 36 < 4 ? 3 : 0)) p.clear(x, y); else { const u = (x - cx) / hw; p.px(x, y, ((y - top) < 4 ? g : r)[clampI(Math.floor(3.3 - u * 2))]); } } }
  p.line(cx, top - dw, cx, top - dw - 22, g[3]); p.ball(cx, top - dw - 8, 2.5, 2.5, g);
  for (let a = 0; a < 6.28; a += 0.03) p.px(cx + Math.cos(a) * (dw + 10), top + 6 + Math.sin(a) * 4, Math.sin(a) > 0 ? g[4] : g[1]);
  p.rect(cx - 6, base - 18, 12, 18, '#3a3470'); p.ell(cx, base - 18, 6, 6, '#3a3470'); p.rect(cx - 3, base - 16, 6, 16, alpha(o.glow ?? '#a0f0ff', 0.6));
  p.outline(null, { lit: 0.45, shade: 0.65 });
  return out(p, cx | 0, base, { foot: [w, 16], light: [o.glow ?? '#a0f0ff', 50, -h] });
}
export function frozenAeon() {
  const p = new Pix(64, 84), ice = R5(['#3a6aa8', '#5a94cc', '#86bce6', '#b4dcf6', '#e8f8ff']);
  p.facet([6, 80, 4, 40, 16, 12, 32, 2, 50, 14, 60, 44, 56, 80], ice, { mid: 0.6, gx: 0.7, gy: 0.4 });
  // silhouette of a winged figure within
  const q = new Pix(64, 84);
  for (const d of [-1, 1]) for (let i = 0; i < 5; i++) q.limb(32 + d * 3, 38, 32 + d * (22 - i * 2), 18 + i * 9, 3, 1, '#ff9a6a');
  q.limb(32, 34, 32, 66, 5, 7, '#ffb080'); q.ball(32, 28, 5, 5.5, '#ffd0a0');
  for (let i = 0; i < q.d.length; i++) if (q.d[i] && p.d[i]) p.d[i] = mix(p.d[i], q.d[i], 0.5);
  p.line(16, 12, 24, 50, ice[4]); p.line(24, 50, 18, 80, ice[3]); p.line(50, 14, 42, 46, ice[1]); p.line(42, 46, 48, 80, ice[1]); p.line(24, 50, 42, 46, alpha('#ffffff', 0.5));
  for (let i = 0; i < 12; i++) p.line(12 + i, 36 - i, 14 + i, 34 - i, alpha('#ffffff', 0.5));
  p.outline(null, { lit: 0.4, shade: 0.6 });
  return out(p, 32, 80, { foot: [48, 14], light: ['#80c8ff', 110, -40] });
}
export function farstep() {
  const p = new Pix(96, 70);
  for (const cx of [22, 74]) {
    p.ell(cx, 60, 20, 8, '#4a4458'); p.ell(cx, 58, 20, 8, '#8a84a0'); p.ell(cx, 57, 15, 5.5, '#3a3450'); p.ell(cx, 57, 11, 4, '#50d0e0'); p.ell(cx, 57, 6, 2, '#d0ffff');
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; p.px(cx + Math.cos(a) * 17, 58 + Math.sin(a) * 6.5, '#f0c040'); }
    p.part(q => { q.limb(cx - 16, 56, cx - 14, 22, 2, 1.5, '#b08040'); q.limb(cx + 16, 56, cx + 14, 22, 2, 1.5, '#b08040'); q.curve([cx - 14, 22, cx, 4, cx + 14, 22], 1.8, 1.8, '#c89048'); q.ball(cx, 12, 4, 4, ['#1a6a8a', '#30a0c0', '#60e0f0', '#c0ffff', '#ffffff']); });
  }
  p.part(q => { q.box(42, 44, 12, 16, '#7a5a8a'); q.rect(44, 47, 8, 5, '#80f0c0'); q.px(45, 55, '#ff5050'); q.px(48, 55, '#ffd050'); q.px(51, 55, '#50ff80'); });
  p.line(40, 60, 42, 58, '#2a2030'); p.line(54, 58, 56, 60, '#2a2030');
  return out(p, 48, 62, { light: ['#60e0f0', 80, -20] });
}
export function airship() {
  const W = 200, H = 120, p = new Pix(W, H);
  // envelope
  const env = R5(['#5a2a3a', '#8a3e40', '#b85a48', '#dc8a5a', '#f4c088']);
  p.part(q => {
    q.facet([30, 40, 4, 14, 10, 44, 4, 70, 34, 52], '#c8a050');
    q.ball(100, 40, 78, 30, env, { tex: (x, y) => { const a = Math.asin(Math.max(-1, Math.min(1, (y - 40) / 30))); return (Math.abs((a * 5) % 1) < 0.12 ? -0.25 : 0); }, dither: 0.5 });
    for (let x = 40; x < 170; x += 26) for (let y = 8; y < 72; y++) { const xx = Math.round(x + (x - 100) * 0.15 * Math.cos((y - 40) / 20)); q.over(xx, y, '#e8c060'); q.over(xx + 1, y, '#a07830'); }
    q.ball(176, 40, 8, 10, '#d8a848');
  });
  for (const x of [60, 85, 115, 140]) p.line(x, 66, x + (x < 100 ? 8 : -8), 84, '#3a2a2a');
  p.part(q => {
    q.facet([44, 82, 156, 82, 146, 100, 120, 108, 70, 108, 52, 98], '#7a4a30', { tex: (x, y) => (y % 5 === 0 ? -0.25 : 0), mid: 0.55 });
    q.rect(44, 80, 114, 3, '#e0b050'); q.hl(56, 92, 94, '#e0b050');
    for (let x = 66; x < 140; x += 12) { q.ell(x, 98, 3, 3, '#e0b050'); q.ell(x, 98, 2, 2, '#80e0ff'); }
    q.box(84, 70, 30, 11, '#9a6a44'); for (let x = 87; x < 112; x += 6) q.rect(x, 73, 4, 4, '#ffe090');
    q.facet([150, 82, 186, 74, 156, 90], '#c89048');
    // wing fins
    q.facet([70, 90, 30, 104, 40, 110, 96, 96], '#e8dcc0', { mid: 0.6 });
    q.line(70, 91, 34, 106, '#a08060');
  });
  p.part(q => { q.box(36, 84, 12, 8, '#6a6470'); q.rect(33, 76, 2, 24, '#d8d0c0'); });
  return out(p, 100, 112, { light: ['#ffd080', 60, -20] });
}
export function throne() {
  const p = new Pix(40, 56); p.box(6, 10, 28, 44, '#c8a040'); p.facet([6, 12, 20, 0, 34, 12], '#e0b850'); p.box(11, 14, 18, 26, '#a02a40'); p.box(4, 36, 32, 8, '#b83048'); p.box(4, 30, 6, 24, '#c8a040'); p.box(30, 30, 6, 24, '#c8a040');
  p.outline(); return out(p, 20, 53);
}
export function pew(n = 4) {
  const W = n * 16, p = new Pix(W + 2, 22);
  for (let i = 0; i < n; i++) { const x = 1 + i * 16; p.box(x, 2, 15, 12, '#8a1e34'); p.ell(x + 7.5, 3, 7.5, 2.5, '#a82a40'); p.box(x, 12, 15, 5, '#b83048'); p.rect(x, 17, 15, 3, '#3a1a20'); p.vl(x, 4, 16, '#d8a848'); }
  p.vl(W, 4, 16, '#a07830');
  p.outline(); return out(p, (W >> 1) + 1, 20, { foot: [W, 10] });
}
export function curtain(flip = false, h = 120) {
  const p = new Pix(48, h), r = R5(['#3a0a1c', '#5e1028', '#8a1a34', '#b42a40', '#d84a54']);
  for (let y = 0; y < h; y++) { const t = y / h, w = t < 0.62 ? 46 - (t / 0.62) ** 1.5 * 28 : 18 + (t - 0.62) * 40; for (let x = 0; x < w; x++) { const u = x / w, f = Math.sin(u * 3.14 * 5 + t * 2) ; const k = clampI(Math.floor(2.3 + f * 1.6 - u * 0.5)); p.px(flip ? 47 - x : x, y, r[k]); } }
  const ty = Math.floor(h * 0.62); for (let x = 0; x < 20; x++) { p.rect(flip ? 47 - x : x, ty - 2, 1, 4, x % 3 ? '#e8c050' : '#a07830'); }
  p.rect(flip ? 30 : 14, ty + 2, 4, 8, '#e8c050');
  return out(p, 24, h - 1);
}
export function candelabra() {
  const p = new Pix(20, 40), g = '#d8a840';
  p.rect(9, 12, 2, 26, g); p.rect(6, 37, 8, 2, g); p.rect(3, 14, 14, 2, g);
  for (const x of [3, 9, 15]) { p.rect(x, 8 - (x === 9 ? 3 : 0), 2, 6, '#f8f0e0'); p.rect(x, 5 - (x === 9 ? 3 : 0), 2, 3, '#ffc040'); p.px(x, 6 - (x === 9 ? 3 : 0), '#ffffff'); }
  return out(p, 10, 38, { light: ['#ffb860', 64, -32] });
}
export function flowers(c = '#ff6a8a') {
  const p = new Pix(16, 20); p.box(5, 12, 6, 7, '#c8c0d8'); for (let i = 0; i < 7; i++) { const x = 3 + hash(i, 1) * 10, y = 3 + hash(i, 2) * 8; p.line(8, 13, x, y, '#3a8a40'); } for (let i = 0; i < 7; i++) p.ball(3 + hash(i, 1) * 10, 3 + hash(i, 2) * 8, 2.2, 2.2, i % 2 ? c : '#fff0f0');
  p.outline(null, { lit: 0.4 }); return out(p, 8, 18);
}
export function grave() { const p = new Pix(16, 20); p.box(3, 5, 10, 14, '#8a8694'); p.ball(8, 6, 5, 4, '#8a8694'); p.vl(8, 6, 7, '#4a4654'); p.hl(6, 8, 5, '#4a4654'); p.outline(); return out(p, 8, 18); }
export function banner(c = '#b02a3c') {
  const p = new Pix(18, 52); p.rect(3, 2, 2, 50, '#5a4030'); p.ball(4, 2, 2, 2, '#e8c040'); p.rect(3, 6, 14, 2, '#5a4030');
  const r = ramp(c); p.poly([6, 8, 16, 8, 16, 34, 11, 30, 6, 34], (x, y) => r[clampI(2 + Math.round(Math.sin(x * 1.2 + y * 0.2)))]); p.ell(11, 17, 3, 3, '#f0c848'); p.vl(11, 20, 5, '#f0c848');
  p.outline(null, { lit: 0.5 }); return out(p, 4, 51);
}
export function bigClock(r = 40) {
  const S = r * 2 + 8, p = new Pix(S, S), c = S / 2;
  p.ell(c, c, r + 2, r + 2, '#6a4a20'); p.ell(c, c, r + 1, r + 1, '#d8a848'); p.ell(c, c, r - 2, r - 2, '#8a6428');
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const d = Math.hypot(x - c, y - c); if (d < r - 3) p.px(x, y, mix('#f4e8c8', '#c8b088', (d / r) * 0.8 + ((x + y) / S - 1) * 0.3)); }
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, L = i % 5 ? 2 : 6; p.line(c + Math.cos(a) * (r - 5), c + Math.sin(a) * (r - 5), c + Math.cos(a) * (r - 5 - L), c + Math.sin(a) * (r - 5 - L), '#3a2a30', i % 15 === 0 ? 2 : 1); }
  return out(p, c, c);
}
export function gear(r = 20, c = '#a07a40', teeth = 10) {
  const S = r * 2 + 4, p = new Pix(S, S), m = S / 2, R = ramp(c);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - m, dy = y + 0.5 - m, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const tooth = Math.cos(a * teeth) > 0.2 ? 1 : 0.84, spoke = Math.abs(Math.sin(a * 3)) < 0.25 * (r / Math.max(d, 1)) * 0.5 + 0.12;
    if (d > r * tooth || d < r * 0.14) continue;
    if (d > r * 0.32 && d < r * 0.62 && !spoke) continue;
    p.px(x, y, R[clampI(Math.floor(2.5 - (dx + dy) / r * 1.3 + (d > r * 0.8 ? 0.5 : 0)))]);
  }
  p.outline(); return out(p, m, m);
}
export function sapling(stage = 0) {
  if (stage === 2) return tree('gold', 77, 2.1);
  const p = new Pix(24, 28);
  p.ell(12, 24, 8, 3, '#6a4a30'); p.ell(12, 23, 6, 2, '#8a6a44');
  if (stage === 1) { p.vl(12, 12, 12, '#6a8a30'); p.vl(11, 16, 8, '#4a6a28'); p.ball(8, 12, 4, 2.5, '#7ac850'); p.ball(16, 10, 4, 2.5, '#9ad860'); p.ball(12, 7, 2.5, 3.5, '#b8e870'); }
  else { p.rect(15, 14, 1, 10, '#8a6a44'); p.rect(13, 13, 6, 4, '#e8d8b0'); }
  p.outline(null, { lit: 0.5 }); return out(p, 12, 25, stage === 1 ? { light: ['#c0ff80', 30, -12] } : {});
}
export function table() { const p = new Pix(32, 24); p.rect(4, 12, 3, 10, '#4a2e20'); p.rect(25, 12, 3, 10, '#4a2e20'); planks(p, 2, 4, 28, 10, '#a06a40', 5); p.rect(2, 14, 28, 2, '#5a3a24'); p.rect(8, 5, 5, 5, '#f0f0f0'); p.rect(18, 6, 6, 4, '#d8a050'); p.outline(); return out(p, 16, 21, { foot: [28, 8] }); }
export function anvil() { const p = new Pix(24, 20); p.box(8, 10, 8, 8, '#5a3a28'); p.facet([2, 4, 22, 4, 18, 9, 8, 10], '#5a5a6a'); p.hl(3, 4, 18, '#a0a0b8'); p.outline(); return out(p, 12, 18); }
export function rubble(c = '#7a7080', seed = 1) { const p = new Pix(36, 20), rnd = rng(seed); for (let i = 0; i < 8; i++) { const x = 6 + rnd() * 24, y = 8 + rnd() * 8, s = 3 + rnd() * 4; p.part(q => q.facet([x - s, y + s * 0.6, x - s * 0.6, y - s * 0.7, x + s * 0.5, y - s, x + s, y + s * 0.6], c)); } return out(p, 18, 17); }
export function bones() { const p = new Pix(60, 36); for (let i = 0; i < 6; i++) p.part(q => q.curve([8 + i * 8, 32, 2 + i * 8, 14, 12 + i * 8, 4 + Math.abs(i - 2.5) * 3], 2.2, 1, '#d8ccb0')); p.part(q => q.limb(4, 31, 54, 31, 2.5, 2.5, '#c8bca0')); return out(p, 30, 32); }
export function console_() { const p = new Pix(36, 40); p.box(4, 18, 28, 20, '#5a6070'); p.box(6, 2, 24, 18, '#3a4050'); p.rect(9, 5, 18, 12, '#0a2a2a'); for (let y = 6; y < 16; y += 2) p.hl(10, y, 6 + ((y * 7) % 10), '#50f0b0'); for (let i = 0; i < 5; i++) p.rect(8 + i * 5, 23, 3, 2, ['#ff5050', '#ffd050', '#50ff80'][i % 3]); p.outline(); return out(p, 18, 37, { light: ['#50f0b0', 44, -26], foot: [28, 10] }); }
export function obelisk(c = '#ff4a6a') { const p = new Pix(28, 64); shard(p, 14, 60, 9, 58, 0, '#4a3a60'); for (let y = 20; y < 54; y += 7) { p.rect(11, y, 2, 4, c); p.rect(15, y + 2, 2, 3, c); } p.outline(); return out(p, 14, 60, { light: [c, 50, -30] }); }
export function reeds(seed = 1) { const p = new Pix(16, 22), rnd = rng(seed); for (let i = 0; i < 6; i++) { const x = 3 + rnd() * 10, h = 10 + rnd() * 10; p.line(x, 21, x + (rnd() - 0.5) * 4, 21 - h, i % 2 ? '#4a7a3a' : '#6a9a44'); if (i % 2) p.rect(x, 21 - h, 2, 4, '#6a4028'); } return out(p, 8, 21); }
export function tuft(c = '#55a046', seed = 1) { const p = new Pix(14, 10), r = ramp(c), rnd = rng(seed); for (let i = 0; i < 7; i++) { const x = 2 + i * 1.6, h = 4 + rnd() * 5; p.line(x, 9, x + (i - 3) * 0.8, 9 - h, r[1 + (i % 4)]); } return out(p, 7, 9); }
export function gateArch(c = '#8a8098', glowC = '#a080ff') {
  const p = new Pix(64, 72), r = ramp(c);
  for (let y = 0; y < 70; y++) for (let x = 0; x < 64; x++) {
    const dx = x - 31.5, dy = y - 30, d = y < 30 ? Math.hypot(dx, dy) : Math.abs(dx);
    if (d < 30 && d > 20) { const seg = y < 30 ? Math.floor(Math.atan2(dy, dx) * 4) : (y / 8) | 0; const edge = y < 30 ? Math.abs((Math.atan2(dy, dx) * 4) % 1) < 0.1 : y % 8 === 0; p.px(x, y, edge ? r[0] : r[clampI(Math.floor(2.6 - dx / 20 - (d > 28 || d < 22 ? 1 : 0) + (hash(seg, 1, 2) - 0.5)))]); }
  }
  p.ball(32, 6, 4, 4, [mix(glowC, '#000', 0.5), C(glowC), C(glowC), mix(glowC, '#fff', 0.5), C('#fff')]);
  p.outline(); return out(p, 32, 69);
}
export function bell() {
  const p = new Pix(48, 64), w = ramp('#6a4630');
  p.box(4, 8, 5, 54, w); p.box(39, 8, 5, 54, w); p.box(0, 4, 48, 6, w); p.box(2, 58, 9, 4, '#6a6478'); p.box(37, 58, 9, 4, '#6a6478');
  p.part(q => { q.vl(24, 10, 6, '#333'); const g = ramp('#d8a040'); for (let y = 0; y < 26; y++) { const hw = y < 6 ? 5 + y * 0.8 : 10 + (y - 6) ** 1.6 * 0.12; for (let x = -hw; x <= hw; x++) q.px(24 + x, 15 + y, g[clampI(Math.floor(3.2 - (x / hw) * 1.8 - (y === 20 || y === 8 ? 1.5 : 0)))]); } q.ball(24, 43, 3, 3, '#6a4a20'); });
  p.outline(); return out(p, 24, 61, { light: ['#ffd070', 50, -32] });
}

// Painted stage flats for the opera.
export function flat(kind = 'tower') {
  if (kind === 'tower') {
    const p = new Pix(70, 110), r = R5(['#3a3458', '#544c78', '#706898', '#8e86b4', '#b0a8d0']);
    bricks(p, 14, 30, 40, 78, r, 4, 10, 6);
    for (let x = 10; x < 58; x += 10) p.box(x, 22, 7, 9, r);
    p.box(10, 30, 48, 5, r);
    p.rect(26, 44, 16, 24, '#1a1430'); p.ell(34, 45, 8, 7, '#1a1430'); p.rect(28, 46, 12, 22, '#f0b860'); p.ell(34, 46, 6, 5, '#ffd890'); p.vl(34, 40, 28, '#6a4a30');
    p.box(18, 68, 32, 4, r); for (let x = 19; x < 50; x += 5) p.rect(x, 60, 2, 8, r[3]); p.rect(18, 59, 32, 2, r[4]);
    for (let i = 0; i < 40; i++) { const y = 106 - i * 2, x = 16 + Math.sin(i * 0.4) * 5 + (i % 3) * 3; p.rect(x, y, 3, 2, i % 2 ? '#3a7a4a' : '#5a9a5a'); if (i % 7 === 0) p.rect(x, y, 2, 2, '#ff6a8a'); }
    p.rect(54, 100, 12, 8, '#6a4a30');
    p.outline(); return out(p, 35, 107, { foot: [44, 10] });
  }
  const p = new Pix(90, 40);
  for (let k = 0; k < 3; k++) for (let x = 0; x < 90; x++) { const top = 10 + k * 9 + Math.round(Math.sin(x / 7 + k * 2) * 4) - (x % 22 < 6 ? 3 : 0); const edge = Math.min(x, 89 - x); for (let y = Math.max(top, 38 - edge * 2); y < 39; y++) p.px(x, y, y < top + 2 ? '#e8f0ff' : ['#6a8ad0', '#4a64b0', '#34488a'][k]); }
  p.outline(null, { lit: 0.5 }); return out(p, 45, 38);
}
export function rosebush() { const b = bush('oak', 4); const p = b.p; for (let i = 0; i < 9; i++) { const x = 5 + (hash(i, 7) * 18 | 0), y = 6 + (hash(i, 8) * 10 | 0); if (p.get(x, y)) { p.rect(x, y, 2, 2, '#e8304a'); p.px(x, y, '#ff9aa8'); } } return b; }
