// Level one: Rainmarket. Limestone terraces over a wet embankment, and a far
// bank that folds up over the sky.
import { Chunks, Mesh, MAT, mixc, scalec, mat, norm, profile } from './kit.js';
import { rng } from '../util.js';

const STONE = ['#b3a48a', '#a69a86', '#bcae96', '#9c9282', '#ad9f8c', '#958c80'];
const ZINC = '#5d6873', IRON = '#1d2126';
const SHOP = ['#27423a', '#5a1f24', '#1f2f4a', '#3b2a20', '#6b5320', '#20363d'];

export function cityEnv() {
  return {
    skyTop: [0.02, 0.045, 0.12], skyMid: [0.10, 0.16, 0.30], skyHor: [1.0, 0.50, 0.22],
    sunDir: norm([-0.80, 0.38, 0.42]), sunCol: [3.0, 1.6, 0.75], sunGlow: [1.1, 0.5, 0.18], sunSize: 0.0006,
    ambSky: [0.10, 0.14, 0.24], ambGround: [0.06, 0.045, 0.04],
    fogCol: [0.16, 0.19, 0.28], fogSun: [0.7, 0.32, 0.1], fog: [0.0045, 0.004, 30, 0.85],
    cloud: 0.6, cloudCol: [0.13, 0.14, 0.21], below: [0.06, 0.07, 0.10],
    misc: [1, 0.55, 0, 1], envRefl: 1.0, shadowR: 26, fgDark: 0.6,
    post: { exposure: 1.35, bloom: 0.12, sat: 1.05, vig: 0.5, contrast: 0.35, lift: [0.0, 0.01, 0.025], gain: [1.04, 1.0, 0.96] },
  };
}

// A Haussmann block. Front face at z, extending back by d.
function block(m, r, x0, x1, y0, h, z, d, det, o = {}) {
  const col = o.col || mixc(r.pick(STONE), '#8a8478', r() * 0.3), w = x1 - x0;
  const top = y0 + h;
  m.set(col, MAT.stone); m.box(x0, y0 - (o.sink || 0), z - d, x1, top, z, 'bd', 0.72);
  const floors = Math.max(1, Math.floor((h - 4) / 3.2)), fh = (h - 4.2) / floors;
  const bays = Math.max(1, Math.round(w / 3)), bw = w / bays;
  // ground floor shops
  const shop = r.pick(SHOP);
  if (!o.noshop) {
    m.set(shop, MAT.wood); m.box(x0 + 0.3, y0, z, x1 - 0.3, y0 + 3.7, z + 0.12, 'bd');
    for (let i = 0; i < bays; i++) {
      const bx = x0 + i * bw, lit = r() < 0.6;
      m.set(lit ? mixc('#ffb866', '#ffd9a0', r()) : '#1a2028', MAT.glass, lit ? 0.9 + r() * 0.8 : 0, i);
      m.rect(bx + 0.45, y0 + 0.5, bx + bw - 0.45, y0 + 2.9, z + 0.14);
      if (det > 1) { m.set(shop, MAT.wood); m.box(bx + bw / 2 - 0.04, y0 + 0.5, z + 0.12, bx + bw / 2 + 0.04, y0 + 2.9, z + 0.18, 'bdt'); }
    }
    m.set('#c9a45c', MAT.metal); m.box(x0 + 0.3, y0 + 3.15, z + 0.1, x1 - 0.3, y0 + 3.25, z + 0.16, 'b');
    if (r() < 0.55 && det > 0) { // awning
      const ac = r.pick(['#5e1c1c', '#1c3a30', '#6a5226', '#222c48']);
      const ax0 = x0 + 0.6, ax1 = x0 + Math.min(w - 0.6, 0.6 + bw * r.int(1, bays));
      m.set(ac, MAT.cloth);
      m.quad([ax0, y0 + 2.5, z + 1.5], [ax1, y0 + 2.5, z + 1.5], [ax1, y0 + 3.1, z + 0.1], [ax0, y0 + 3.1, z + 0.1]);
      m.rect(ax0, y0 + 2.2, ax1, y0 + 2.5, z + 1.5);
      m.quad([ax1, y0 + 2.5, z + 1.5], [ax0, y0 + 2.5, z + 1.5], [ax0, y0 + 3.1, z + 0.1], [ax1, y0 + 3.1, z + 0.1], [0, -1, 0], [0.5, 0.5, 0.4, 0.4]);
    }
  }
  // a few windows down each flank
  if (det > 0 && !o.noflank) for (let f = 0; f < floors; f++) for (let zz = z - 2.5; zz > z - d + 1; zz -= 3.4) {
    const wy = y0 + 4.2 + f * fh + 0.35, lit = r() < 0.2;
    m.set(lit ? '#ffb870' : '#232b36', MAT.glass, lit ? 1.3 : 0, (f * 5) & 255);
    m.quad([x0 - 0.03, wy, zz - 1.1], [x0 - 0.03, wy, zz], [x0 - 0.03, wy + fh - 0.9, zz], [x0 - 0.03, wy + fh - 0.9, zz - 1.1], [-1, 0, 0]);
    m.quad([x1 + 0.03, wy, zz], [x1 + 0.03, wy, zz - 1.1], [x1 + 0.03, wy + fh - 0.9, zz - 1.1], [x1 + 0.03, wy + fh - 0.9, zz], [1, 0, 0]);
  }
  // upper floors
  for (let f = 0; f < floors; f++) {
    const fy = y0 + 4.2 + f * fh;
    for (let i = 0; i < bays; i++) {
      const cx = x0 + (i + 0.5) * bw, ww = Math.min(0.62, bw * 0.24), wy0 = fy + 0.35, wy1 = fy + fh - 0.55;
      const lit = r() < (o.lit ?? 0.3);
      m.set(scalec(col, 0.55), MAT.plain); m.rect(cx - ww - 0.12, wy0 - 0.05, cx + ww + 0.12, wy1 + 0.12, z + 0.02);
      if (lit) m.set(mixc('#ffae5c', '#ffe2b0', r()), MAT.glass, 1.0 + r() * 1.3, (i * 7 + f * 3) & 255); else m.set('#27303c', MAT.glass, 0, i);
      m.rect(cx - ww, wy0, cx + ww, wy1, z + 0.04);
      if (det > 1) {
        m.set('#d8d2c4', MAT.plain); m.rect(cx - 0.03, wy0, cx + 0.03, wy1, z + 0.06); m.rect(cx - ww, wy1 - 0.75, cx + ww, wy1 - 0.69, z + 0.06);
        m.set(scalec(col, 1.08), MAT.plain); m.box(cx - ww - 0.25, wy1 + 0.12, z, cx + ww + 0.25, wy1 + 0.3, z + 0.18, 'b');
        if (f !== 0 && f !== floors - 1) { m.set(IRON, MAT.plain); m.rect(cx - ww - 0.1, wy0 + 0.75, cx + ww + 0.1, wy0 + 0.82, z + 0.25); for (let k = -2; k <= 2; k++) m.rect(cx + k * 0.28 - 0.02, wy0, cx + k * 0.28 + 0.02, wy0 + 0.78, z + 0.25); }
      }
    }
    if ((f === 0 || f === floors - 1) && det > 0) { // continuous balcony
      m.set(scalec(col, 1.05), MAT.plain); m.box(x0, fy + 0.1, z, x1, fy + 0.32, z + 0.7, 'b');
      m.set(IRON, MAT.plain); m.box(x0, fy + 1.2, z + 0.64, x1, fy + 1.27, z + 0.7, '');
      if (det > 1) for (let bx = x0 + 0.1; bx < x1; bx += 0.32) m.rect(bx, fy + 0.32, bx + 0.035, fy + 1.2, z + 0.68);
      else { m.set('#2a2c30'); m.rect(x0, fy + 0.32, x1, fy + 1.2, z + 0.68); }
    }
  }
  // cornice and mansard
  m.set(scalec(col, 1.1), MAT.plain); m.box(x0 - 0.1, top - 0.1, z - d, x1 + 0.1, top + 0.35, z + 0.5, 'b');
  if (o.flat) return;
  const rh = 3.2, ins = 1.3;
  m.set(mixc(ZINC, '#3e4650', r() * 0.6), MAT.roof);
  m.quad([x0, top + 0.35, z + 0.2], [x1, top + 0.35, z + 0.2], [x1 - 0.3, top + rh, z - ins], [x0 + 0.3, top + rh, z - ins]);
  m.quad([x0, top + 0.35, z - d], [x0, top + 0.35, z + 0.2], [x0 + 0.3, top + rh, z - ins], [x0 + 0.3, top + rh, z - d]);
  m.quad([x1, top + 0.35, z + 0.2], [x1, top + 0.35, z - d], [x1 - 0.3, top + rh, z - d], [x1 - 0.3, top + rh, z - ins]);
  m.top(x0 + 0.3, z - d, x1 - 0.3, z - ins, top + rh);
  if (det > 0) for (let i = 0; i < bays; i++) {
    const cx = x0 + (i + 0.5) * bw;
    m.set(scalec(col, 0.95), MAT.plain); m.box(cx - 0.6, top + 0.5, z - 1.2, cx + 0.6, top + 2.3, z - 0.05, 'bd');
    m.prism([[cx - 0.75, top + 2.3], [cx + 0.75, top + 2.3], [cx, top + 2.9]], z - 1.2, z + 0.05, 'f');
    const lit = r() < 0.25; m.set(lit ? '#ffc27a' : '#222a33', MAT.glass, lit ? 1.4 : 0); m.rect(cx - 0.38, top + 0.8, cx + 0.38, top + 2.1, z - 0.03);
  }
  // chimney stacks
  for (let i = 0; i < 1 + (w > 12); i++) {
    const cx = x0 + 1 + r() * (w - 3);
    m.set('#9a6a55', MAT.stone); m.box(cx, top + 2, z - 4, cx + 1.8, top + rh + 1.6, z - 3.2, 'd');
    if (det > 0) { m.set('#b0603c'); for (let k = 0; k < 4; k++) m.cyl(cx + 0.3 + k * 0.4, top + rh + 1.6, z - 3.6, 0.13, 0.1, 0.5, 5); }
  }
}

// cheap four-sided block with a mansard, for the distance
function farBlock(M, r, a, b, f, dd, h, col, rich = true) {
  const k = f - dd, t = h + 3.2, i = 1.4;
  M.set(col, MAT.facade, 0, r.int(0, 255)); M.box(a, 0, k, b, h, f, 'dt', 0.55);
  if (rich) { M.set(scalec(col, 1.12), MAT.plain); M.box(a - 0.3, h - 0.5, k - 0.3, b + 0.3, h, f + 0.3, 't'); }
  M.set(mixc(ZINC, '#3a414b', r()), MAT.roof);
  M.quad([a, h, f], [b, h, f], [b - i, t, f - i], [a + i, t, f - i]); M.quad([b, h, k], [a, h, k], [a + i, t, k + i], [b - i, t, k + i]);
  M.quad([a, h, k], [a, h, f], [a + i, t, f - i], [a + i, t, k + i]); M.quad([b, h, f], [b, h, k], [b - i, t, k + i], [b - i, t, f - i]);
  M.top(a + i, k + i, b - i, f - i, t);
  if (rich) { M.set('#6e5448', MAT.plain); M.box(a + 2, t - 1, f - 5, a + 4.2, t + 1.8, f - 4, 'd'); }
}
function lamp(m, x, y, z, lights, glows) {
  m.set(IRON, MAT.metal, 0); m.set('#23282a', MAT.plain);
  m.cyl(x, y, z, 0.2, 0.13, 0.7, 8); m.cyl(x, y + 0.7, z, 0.08, 0.055, 3.6, 6, false);
  m.cyl(x, y + 4.3, z, 0.1, 0.2, 0.15, 6);
  m.set('#ffcf8a', MAT.glow, 4); m.cyl(x, y + 4.45, z, 0.17, 0.26, 0.6, 6, false);
  m.set('#23282a'); m.cyl(x, y + 5.05, z, 0.34, 0.03, 0.35, 6, 2);
  lights.push([x, y + 4.2, z + 1.2, 11, 2.4, 1.35, 0.55]);
  glows.push([x, y + 4.75, z + 0.3, 2.2, 1.0, 0.55, 0.2, 0.4]);
}
function tree(m, r, x, y, z, s = 1, det = 2) {
  m.set('#2e2824', MAT.wood); m.cyl(x, y, z, 0.24 * s, 0.13 * s, 4.2 * s, 6, false);
  const tips = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + r(), d = r.range(1.2, 2.2) * s, t = [x + Math.cos(a) * d, y + r.range(5, 6.8) * s, z + Math.sin(a) * d * 0.7];
    m.beam([x, y + (2.8 + i * 0.3) * s, z], t, 0.11 * s); tips.push(t);
  }
  tips.push([x, y + 7.4 * s, z]);
  const n = det > 1 ? 6 : 3, hue = r();
  for (const t of tips) for (let i = 0; i < n; i++) {
    const k = r.range(0.55, 1.05) * s, oy = (r() - 0.3) * 1.2 * s;
    m.set(mixc(mixc('#1f2a1c', '#3a3a22', hue), '#5a4424', r() * 0.4), MAT.foliage);
    m.ao = 0.55 + 0.45 * clamp01((t[1] - y) / (7 * s) + oy * 0.2);
    m.ball(t[0] + (r() - 0.5) * 2.2 * s, t[1] + oy, t[2] + (r() - 0.5) * 1.6 * s, k * 1.25, k * 0.75, k, 6, 4);
  }
  m.ao = 1;
}
const clamp01 = v => Math.max(0, Math.min(1, v));
export function car(m, x, y, z, col, flip = 1, kind = 0) {
  m.at(x, y, z, flip > 0 ? 0 : Math.PI);
  const L = kind ? 2.6 : 2.2;
  m.set(col, MAT.metal);
  if (kind) { // van
    m.prism([[-L, 0.35], [L, 0.35], [L, 1.25], [L - 0.5, 1.45], [L - 1.1, 2.35], [-L, 2.35]], -1, 1);
    m.set('#151a20', MAT.glass); m.prism([[L - 1.9, 1.5], [L - 0.62, 1.5], [L - 1.12, 2.2], [L - 1.9, 2.2]], -1.01, 1.01);
    m.quad([L - 0.5, 1.5, 0.85], [L - 0.5, 1.5, -0.85], [L - 1.05, 2.28, -0.85], [L - 1.05, 2.28, 0.85]);
    m.set(scalec(col, 0.7), MAT.plain); m.rect(-0.2, 0.5, -0.16, 2.2, 1.01); m.rect(L - 2.05, 0.5, L - 2.01, 2.2, 1.01);
  } else {
    m.prism([[-L, 0.3], [L, 0.3], [L, 0.85], [L - 1.1, 1.0], [-L + 0.6, 1.0], [-L, 0.9]], -0.9, 0.9);
    m.set('#151a20', MAT.glass); m.prism([[-L + 0.7, 1.0], [L - 1.15, 1.0], [L - 1.8, 1.5], [-L + 1.2, 1.5]], -0.78, 0.78);
    m.set(col, MAT.metal); m.box(-L + 1.2, 1.48, -0.8, L - 1.8, 1.56, 0.8);
  }
  m.set('#111'); for (const wx of [-L + 0.85, L - 0.85]) for (const wz of [-1, 1]) { m.at(wx, 0.36, wz * (kind ? 0.95 : 0.85), 0, 1, 0, Math.PI / 2); m.cyl(0, -0.12, 0, 0.36, 0.36, 0.24, 10, 2); m.pop(); }
  m.set('#fff1d0', MAT.glow, kind ? 3 : 0.6); m.box(L - 0.02, 0.75, -0.8, L + 0.03, 0.95, -0.45); m.box(L - 0.02, 0.75, 0.45, L + 0.03, 0.95, 0.8);
  m.set('#ff2010', MAT.glow, kind ? 2 : 0.4); m.box(-L - 0.03, 0.8, -0.85, -L + 0.02, 1.0, -0.55); m.box(-L - 0.03, 0.8, 0.55, -L + 0.02, 1.0, 0.85);
  m.pop();
}

export function buildCity(L, det, seed) {
  const r = rng(seed + 101), C = new Chunks(48), out = { chunks: C, lights: [], glows: [], dyn: [], env: cityEnv(), movers: [] };
  const ground = profile(L);
  const X0 = L.bounds.x0, X1 = L.bounds.x1;
  const zoneAt = x => L.zones.find(z => x >= z.x0 && x < z.x1);

  // ---- walkable ground
  for (const b of L.boxes) {
    if (b.grp !== undefined) continue;
    const m = C.at((b.x0 + b.x1) / 2);
    if (b.m === 'ground') {
      for (let x = b.x0; x < b.x1; x += 24) {
        const e = Math.min(b.x1, x + 24), mm = C.at(x + 1);
        mm.set('#55565a', MAT.cobble); mm.top(x, -3, e, 3.2, b.y1);
        mm.set('#6e6a64', MAT.wet); mm.box(x, b.y1, -9, e, b.y1 + 0.14, -3, 'dlr');
        mm.set('#34363b', MAT.wet); mm.top(x, 3.2, e, 14, b.y1 - 0.02);
      }
      m.set('#6d665c', MAT.stone); m.box(b.x0, b.y0, -9, b.x1, b.y1, 14, 'tfbd', 0.4);
    } else if (b.m === 'roof') {
      const col = r.pick(STONE);
      m.set(col, MAT.stone); m.box(b.x0, -30, -8, b.x1, b.y1 - 0.3, 3.5, 'tbd', 0.5);
      m.set('#4a4f57', MAT.wet); m.top(b.x0, -8, b.x1, 3.5, b.y1);
      m.set(scalec(col, 1.1), MAT.plain); m.box(b.x0 - 0.15, b.y1 - 0.45, -8, b.x1 + 0.15, b.y1, 3.7, 'bt');
      m.set('#4a4f57', MAT.roof); m.top(b.x0 - 0.15, 3.5, b.x1 + 0.15, 3.7, b.y1);
      // windows on the cut face below the walkway
      for (let y = b.y1 - 3.6; y > -2; y -= 3.4) for (let x = b.x0 + 1.5; x < b.x1 - 1; x += 3) {
        const lit = r() < 0.3; m.set(lit ? '#ffb870' : '#1e252e', MAT.glass, lit ? 1.2 : 0, (x | 0) & 255); m.rect(x - 0.55, y, x + 0.55, y + 2, 3.52);
        m.set(IRON); m.rect(x - 0.7, y + 0.7, x + 0.7, y + 0.78, 3.6);
      }
      for (let y = b.y1 - 3.6; y > -2; y -= 3.4) for (let z = -6; z < 3; z += 3) {
        m.set('#1e252e', MAT.glass); m.quad([b.x1 + 0.02, y, z + 1], [b.x1 + 0.02, y, z], [b.x1 + 0.02, y + 2, z], [b.x1 + 0.02, y + 2, z + 1]);
        m.quad([b.x0 - 0.02, y, z], [b.x0 - 0.02, y, z + 1], [b.x0 - 0.02, y + 2, z + 1], [b.x0 - 0.02, y + 2, z]);
      }
      // back parapet
      m.set(scalec(col, 0.9), MAT.stone); m.box(b.x0, b.y1, -8, b.x1, b.y1 + 0.8, -7.6, 'd');
    } else if (b.m === 'block') {
      const z = zoneAt(b.x0 + 1);
      if (z?.k === 'depot') warehouse(m, r, b, L, out, det);
      else { // arcade over the passage
        block(m, r, b.x0, b.x1, b.y0, 14, 3, 12, det, { noshop: true, col: '#b9a888' });
        m.set('#8d8270', MAT.stone); m.box(b.x0, b.y0 - 0.6, -9, b.x1, b.y0, 3.1, '');
        m.ao = 0.55; m.set('#7d7466', MAT.stone); m.rect(b.x0, z.y0, b.x1, b.y0, -4); m.ao = 1;
        for (let x = b.x0 + 3.5; x < b.x1; x += 5) { m.set('#ffcf8a', MAT.glow, 3); m.ball(x, b.y0 - 0.9, -1, 0.2); out.lights.push([x, b.y0 - 1.5, 0, 8, 2.2, 1.4, 0.7]); }
        m.set('#a89a80', MAT.stone); for (const x of [b.x0, b.x1 - 0.8]) m.box(x, z.y0, -4, x + 0.8, b.y0, -2.5);
      }
    } else if (b.m === 'crate') {
      // newspaper kiosk base / planter
      m.set('#2c4a3c', MAT.wood); m.box(b.x0, b.y0, -1.2, b.x1, b.y1 - 0.1, 1.0, 'd');
      m.set('#c9b48a', MAT.stone); m.box(b.x0 - 0.08, b.y1 - 0.12, -1.28, b.x1 + 0.08, b.y1, 1.08);
    } else if (b.m === 'balcony') {
      m.set('#b8ab94', MAT.stone); m.box(b.x0, b.y0 - 0.1, -6, b.x1, b.y1, 1.2);
      m.set(IRON); m.box(b.x0, b.y1 + 1, -6, b.x1, b.y1 + 1.06, -5.94);
      for (let x = b.x0 + 1; x < b.x1; x += 5) { m.set('#2a2e33', MAT.plain); m.cyl(x, b.y1 - 5.2, -1.5, 0.14, 0.12, 4.9, 8); m.beam([x, b.y1 - 1.6, -1.5], [x + 1, b.y1 - 0.4, -1.5], 0.1); m.beam([x, b.y1 - 1.6, -1.5], [x - 1, b.y1 - 0.4, -1.5], 0.1); }
      m.set(IRON); m.box(b.x0, b.y1 + 0.95, -1.6, b.x1, b.y1 + 1.0, -1.55); for (let x = b.x0; x < b.x1; x += 0.4) m.rect(x, b.y1, x + 0.03, b.y1 + 1, -1.57);
    } else if (b.m === 'edge' && b.x1 <= 0) {
      block(m, r, b.x0 - 20, b.x1, 0, 20, 4, 14, det);
    }
  }

  // ---- water in canals and the river
  for (const z of L.zones) {
    if (z.k !== 'canal' && z.k !== 'river' && z.k !== 'gap') continue;
    const m = C.at(z.x0);
    if (z.k === 'gap') { m.set('#3a3b40', MAT.wet); m.top(z.x0, -9, z.x1, 14, -0.5); continue; }
    const wy = z.k === 'river' ? -4 : z.y1 - 3.5;
    m.set('#1c2a30', MAT.water); m.top(z.x0, -60, z.x1, 16, wy);
    if (z.k === 'canal') { m.set('#5f594f', MAT.stone); m.box(z.x0 - 1, wy - 2, -60, z.x0, z.y1, -9, 'l'); m.box(z.x1, wy - 2, -60, z.x1 + 1, z.y1, -9, 'r'); }
  }

  // ---- backdrop bands. Alternate closed terraces with open embankment so the folding bank shows.
  let x = X0 - 30, i = 0;
  const open = [];
  while (x < X1 + 40) {
    const z = zoneAt(x + 4), g = ground(x + 4) ?? ground(x + 12) ?? 0;
    const w = r.range(11, 17);
    const kind = z?.k;
    const wantOpen = kind === 'quay' || kind === 'river' || kind === 'canal' || kind === 'roofs' || kind === 'gap' || (kind === 'street' && i % 3 !== 0);
    if (kind === 'canal' || kind === 'river') {
      const e = z.x1; if (kind === 'canal') { /* keep the vista down the canal */ }
      open.push([x, e]); x = Math.max(e, x + 1); i++; continue;
    }
    if (kind === 'depot' || kind === 'arcade') { x += 6; continue; }
    let e = x + w;
    for (const q of L.zones) if ((q.k === 'canal' || q.k === 'river' || q.k === 'depot' || q.k === 'arcade') && q.x0 > x && q.x0 < e) e = q.x0;
    if (e - x < 5) { x = e; if (e - x < 0.01 && L.zones.some(q => q.x0 === e)) x = e + 0.01; continue; }
    const m = C.at((x + e) / 2);
    if (wantOpen) {
      open.push([x, e]);
      if (g < 1 && kind !== 'gap') {
        // parapet and trees along the embankment
        m.set('#8f8676', MAT.stone); m.box(x, g, -9.4, e, g + 1.0, -8.8, 'd'); m.box(x, -8, -9.4, e, g, -9, 'tf');
        m.set('#a39a88', MAT.plain); m.box(x, g + 1.0, -9.5, e, g + 1.15, -8.7);
        for (let t = x + 4; t < e - 2; t += 11) if (r() < 0.5) tree(m, r, t, g, -7.6, r.range(0.85, 1.05), det);
        // bouquiniste boxes
        if (det && r() < 0.6) { m.set('#2f4a3a', MAT.wood); m.box(x + 5, g + 1.15, -9.5, x + 7.5, g + 1.7, -8.7); }
      }
    } else {
      const base = kind === 'plaza' ? g : g;
      const front = kind === 'plaza' ? -6 : -9 - r() * 1.5;
      if (front < -9) { m.set('#6e6a64', MAT.wet); m.top(x, front, e, -9, base + 0.14); }
      block(m, r, x, e, base, kind === 'plaza' ? 17 : r.range(13.5, 19), front, 12, det, { sink: 10 });
    }
    x = e; i++;
  }
  out.open = open;

  // ---- props
  for (const d of L.decor) {
    const m = C.at(d.x);
    if (d.k === 'lamp') lamp(m, d.x, d.y, -3.4, out.lights, out.glows);
    else if (d.k === 'bench') { m.set('#5a3b26', MAT.wood); m.box(d.x - 1, d.y + 0.45, -5, d.x + 1, d.y + 0.52, -4.5); m.box(d.x - 1, d.y + 0.6, -5.05, d.x + 1, d.y + 0.95, -5); m.set(IRON); m.box(d.x - 0.9, d.y, -5, d.x - 0.82, d.y + 0.5, -4.55); m.box(d.x + 0.82, d.y, -5, d.x + 0.9, d.y + 0.5, -4.55); }
    else if (d.k === 'chimney') {
      m.set('#8a5a48', MAT.stone); m.box(d.x - 1.2, d.y, -6.5, d.x + 1.2, d.y + 2.6, -5.5, 'd');
      m.set('#b0603c'); for (let k = 0; k < 4; k++) m.cyl(d.x - 0.8 + k * 0.55, d.y + 2.6, -6, 0.16, 0.13, 0.7, 6);
      m.set('#59616b', MAT.roof); m.prism([[d.x - 7, d.y], [d.x - 3, d.y], [d.x - 3.8, d.y + 2.2], [d.x - 6.2, d.y + 2.2]], -7.6, -5);
      m.set('#ffc27a', MAT.glass, 1.0); m.rect(d.x - 5.5, d.y + 0.6, d.x - 4.5, d.y + 1.6, -4.98);
    } else if (d.k === 'cafe') {
      for (let k = 0; k < 4; k++) {
        const cx = d.x - 6 + k * 3.2 + r(), cz = -6.2 - r();
        if (ground(cx) !== d.y) continue;
        m.set('#d8d0c0', MAT.plain); m.cyl(cx, d.y + 0.85, cz, 0.4, 0.4, 0.04, 10, 2); m.set(IRON); m.cyl(cx, d.y + 0.14, cz, 0.04, 0.04, 0.72, 5, false);
        m.set('#8a6a40', MAT.wood); for (const s of [-0.7, 0.7]) { m.box(cx + s - 0.2, d.y + 0.55, cz - 0.2, cx + s + 0.2, d.y + 0.6, cz + 0.2); m.box(cx + s * 1.28 - 0.03, d.y + 0.6, cz - 0.2, cx + s * 1.28 + 0.03, d.y + 1.05, cz + 0.2); m.box(cx + s - 0.02, d.y + 0.14, cz - 0.02, cx + s + 0.02, d.y + 0.55, cz + 0.02); }
      }
      if (ground(d.x + 9) === d.y && r() < 0.8) car(m, d.x + 10, d.y, -4.6 + 0, r.pick(['#4a1616', '#1c2636', '#8a867e', '#222326', '#3a4038']), r() < 0.5 ? 1 : -1);
    } else if (d.k === 'fountain') {
      m.set('#a59c8a', MAT.stone); m.cyl(d.x, d.y, -4.5, 2.2, 2.3, 0.7, 14); m.set('#27404a', MAT.water); m.cyl(d.x, d.y + 0.7, -4.5, 2.0, 2.0, 0.02, 14);
      m.set('#3d5a4c', MAT.metal); m.lathe(d.x, d.y + 0.7, -4.5, [[0.5, 0], [0.25, 0.6], [0.2, 1.6], [1.1, 2.0], [1.15, 2.15], [0.2, 2.2], [0.15, 3], [0.5, 3.3], [0.05, 3.9]], 10);
    }
  }
  // morris columns and bollards for rhythm
  for (let px = X0 + 20; px < X1 - 50; px += r.range(25, 45)) {
    const g = ground(px); if (g !== 0 || ground(px + 3) !== 0 || ground(px - 3) !== 0) continue;
    const k = zoneAt(px)?.k; if (k !== 'street') continue;
    const m = C.at(px);
    m.set('#23402f', MAT.plain); m.cyl(px, 0, -7.5, 0.75, 0.7, 0.6, 10); m.lathe(px, 3.4, -7.5, [[0.85, 0], [0.8, 0.2], [0.5, 0.6], [0.1, 0.9], [0.02, 1.3]], 10);
    m.set(r.pick(['#8a7458', '#7a4034', '#4a5a70']), MAT.paper, 0.05); m.cyl(px, 0.6, -7.5, 0.68, 0.68, 2.8, 10, false);
  }

  // ---- the river behind the embankment
  const far = new Mesh(4096);
  far.set('#141c22', MAT.water); far.top(X0 - 1500, -2500, X1 + 1500, -9.4, -4);
  out.backdrop = [far];

  // The far city is a ribbon of tiles. Ahead of the crew it bends up off the
  // ground and back overhead, the way a dream folds a capital in half.
  out.fold = { tiles: [], len: 30, depth: 260 };
  const kinds = det ? 5 : 3;
  for (let k = 0; k < kinds; k++) {
    const M = new Mesh(8192), len = out.fold.len, D = out.fold.depth;
    M.set('#34353a', MAT.plain); M.top(-6, -D, len + 6, 0, -0.02 * (k % 2));
    M.set('#2c2c30', MAT.facade, 0, k); M.box(-6, -6, -D, len + 6, -0.1, -0.1 * k, 'tb');
    let zz = -4, row = 0;
    while (zz > -D + 12) {
      const dd = r.range(14, 22) * (row > 5 ? 1.4 : 1);
      if (zz - dd < -D) break;
      let xx = r.range(0, 3);
      while (xx < len - 7) {
        let w = r.range(11, 18); if (len - (xx + w) < 9) w = len - xx - (r() < 0.5 ? 4 : 0.2);
        if (!(row % 3 === 2 && r() < 0.12)) farBlock(M, r, xx, xx + w, zz - r() * 1.5, dd, r.range(12, 22), mixc(r.pick(STONE), '#77736e', r() * 0.45), row < 4 && det > 0);
        xx += w + 0.2;
      }
      zz -= dd + r.range(7, 11); row++;
    }
    if (k === 1) { // a slender campanile
      M.set('#a89e8a', MAT.facade); M.box(11, 0, -66, 19, 40, -58, 'd'); M.set('#b8ae9a'); M.box(10, 40, -67, 20, 41.5, -57);
      M.set('#4c5a5c', MAT.roof); M.at(15, 41.5, -62, Math.PI / 4); M.cyl(0, 0, 0, 6, 0, 16, 4, false, true); M.pop();
    }
    out.fold.tiles.push(M);
  }
  // a fixed near shore across the water hides the ribbon's footing
  const shore = new Mesh(8192);
  for (let sx = X0 - 500; sx < X1 + 700;) {
    const w = r.range(14, 24);
    shore.push([1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 1, 0]);
    farBlock(shore, r, sx, sx + w, -95 - r() * 6, 16, r.range(9, 17), mixc(r.pick(STONE), '#6a6866', 0.3 + r() * 0.3), det > 0);
    shore.pop();
    sx += w + (r() < 0.2 ? r.range(8, 20) : 0.3);
  }
  shore.set('#5a554e', MAT.stone); shore.box(X0 - 500, -6, -130, X1 + 700, -1, -90, 'db');
  out.backdrop.push(shore);
  // an iron tower, the landmark
  {
    const T = new Mesh(2048);
    T.set('#4a4038', MAT.plain);
    const lv = [[16, 0], [10, 22], [6, 45], [3, 75], [1, 105], [0.3, 118]];
    for (let k = 0; k < lv.length - 1; k++) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const [a, ya] = lv[k], [b, yb] = lv[k + 1];
      T.beam([sx * a, ya, sz * a], [sx * b, yb, sz * b], 2.2 - k * 0.4);
      T.beam([sx * a, ya, sz * a], [-sx * b, yb, sz * b], 0.5); T.beam([sx * a, ya, sz * a], [sx * b, yb, -sz * b], 0.5);
    }
    for (const [a, y] of lv.slice(1, 4)) T.box(-a - 1.5, y - 1.5, -a - 1.5, a + 1.5, y + 1.5, a + 1.5);
    T.set('#ffd9a0', MAT.glow, 5); T.ball(0, 119, 0, 1.5);
    out.tower = { mesh: T };
  }

  // ---- folding pieces
  for (const g of L.groups) {
    const bs = L.boxes.filter(b => b.grp === g.id);
    if (g.kind === 'fold') out.dyn.push(foldPiece(g, bs, r, det));
    else out.dyn.push(plainGroup(g, bs));
  }
  return out;
}

function warehouse(m, r, b, L, out, det) {
  const z = L.zones.find(q => q.k === 'depot'), y = z.y0;
  m.set('#6a4a3e', MAT.stone); m.box(b.x0, b.y0, -10, b.x1 + 20, b.y0 + 12, 3, 'b');
  m.set('#3a3a3c', MAT.concrete); m.box(b.x0 - 0.3, b.y0 - 0.2, -10, b.x1 + 20, b.y0 + 0.8, 3.3);
  for (let x = b.x0 + 2; x < b.x1 + 10; x += 4) { m.set(r() < 0.3 ? '#ffb870' : '#1b2026', MAT.glass, 0.8); m.rect(x, b.y0 + 3, x + 2.4, b.y0 + 7, 3.02); }
  m.ao = 0.6; m.set('#5a4038', MAT.stone); m.grid(b.x0, y, b.x1, b.y0, -7, 3); m.ao = 1;
  m.set('#4a3a34', MAT.stone); m.box(z.x1, y, -7, z.x1 + 6, b.y0, 3);
  m.box(b.x0, y, -7, b.x0 + 1, b.y0, -3);
  for (let x = b.x0 + 6; x < z.x1; x += 8) {
    m.set('#2a2c2e', MAT.metal); m.box(x - 0.2, y, -7, x + 0.2, b.y0, -6.6); m.box(x - 0.15, b.y0 - 0.7, -7, x + 0.15, b.y0 - 0.2, 3);
    m.set('#ffe0b0', MAT.glow, 4); m.box(x + 3, b.y0 - 1.6, -1.2, x + 5, b.y0 - 1.5, -0.8);
    out.lights.push([x + 4, b.y0 - 2.5, 0.5, 12, 1.8, 1.5, 1.1]);
    out.glows.push([x + 4, b.y0 - 1.6, -1, 2.2, 1, 0.85, 0.6, 0.35]);
  }
  m.set('#6b5236', MAT.wood); for (let i = 0; i < 6; i++) { const cx = b.x0 + 2 + r() * 8; m.box(cx, y, -6.8, cx + 1.4, y + 1.4 * (1 + (i % 2)), -5.4); }
  const d = L.objs[L.drop];
  car(m, d.x + 1, y, -3.6, '#6c7078', 1, 1);
  out.lights.push([d.x + 6, y + 1, -3, 9, 1.6, 1.5, 1.2]);
}

// Hinged architecture. Each returns {g, parts:[{mesh, pose(t) -> mat4}]}
export function foldPiece(g, bs, r, det, pal = {}) {
  const stone = pal.stone || '#b7a888', trim = pal.trim || '#d9c9a4', glow = pal.glow || '#ffc56a';
  const parts = [];
  if (g.style === 'bridge' || g.style === 'grand') {
    const n = g.style === 'grand' ? 6 : 3, seg = g.len / n;
    // the grand bridge unfolds as one hinged chain, each span swinging out from the last
    const chain = []; let chainT = -1;
    const unfold = t => {
      if (t === chainT) return chain;
      chainT = t; let x = g.hx, y = g.hy, a = 0;
      for (let i = 0; i < n; i++) {
        const k = Math.min(1, Math.max(0, t * 3 - i * 0.4));
        const e = 1 - (1 - k) ** 3;
        a += (1 - e) * (i === 0 ? 0.75 : 0.62);
        chain[i] = [x, y, a]; x += Math.cos(a) * seg; y += Math.sin(a) * seg;
      }
      return chain;
    };
    for (let i = 0; i < n; i++) {
      const m = new Mesh(512);
      // built in its folded (flat) pose, origin at the segment's left hinge
      m.set(stone, pal.mat ?? MAT.stone); m.box(0.03, -0.9, -2.6, seg - 0.03, -0.08, 2.2);
      m.set(pal.deck || '#6a645c', MAT.cobble); m.top(0.03, -2.6, seg - 0.03, 2.2, 0); m.set(trim); m.box(0.03, -0.1, -2.7, seg - 0.03, 0, 2.3, 't');
      m.set(glow, MAT.glow, 2.2); m.box(0.1, -0.5, 2.2, seg - 0.1, -0.42, 2.24);
      // balustrade on the far side; on the grand bridge, whole facades ride along underneath
      m.set(trim, MAT.stone); m.box(0, 0.9, -2.6, seg, 1.05, -2.35);
      for (let x = 0.2; x < seg; x += det ? 0.45 : 1.2) m.box(x, 0, -2.55, x + 0.14, 0.9, -2.4, 'td');
      if (g.style === 'grand') {
        const d = 3.6 + (i % 3) * 1.0;
        m.set(r.pick(STONE), MAT.facade, 0, i * 9); m.box(0.5, -d, -2.4, seg - 0.5, -0.9, 1.8, 't');
        m.set(ZINC, MAT.roof); m.prism([[0.6, -d], [seg / 2, -d - 2.2], [seg - 0.6, -d]], -2.2, 1.6);
        if (i % 2 === 0) { m.set(IRON); m.cyl(seg / 2, 0, -2.45, 0.07, 0.05, 3.6, 6); m.set('#ffcf8a', MAT.glow, 4); m.ball(seg / 2, 3.8, -2.45, 0.25); }
      } else {
        m.set(scalec(stone, 0.8), MAT.stone); m.prism([[0.3, -0.9], [seg / 2, -1.8], [seg - 0.3, -0.9]], -2.2, 1.8);
      }
      const M = new Float32Array(16);
      parts.push({ mesh: m, pose: t => {
        // segments unfold one after another like a carpenter's rule, swinging down from upright
        if (g.style === 'grand') {
          if (t <= 0) return null;
          const [x, y, a] = unfold(t)[i], rise = Math.min(1, t * 8), s = 0.3 + 0.7 * (1 - (1 - rise) ** 3);
          return mat(g.hx + (x - g.hx) * s, g.hy + (y - g.hy) * s - (1 - s) * 6, 0, a, 0, 0, s, s, s, M);
        }
        const k = Math.min(1, Math.max(0, t * (1 + n * 0.35) - i * 0.35));
        if (k <= 0) return null;
        const e = 1 - (1 - k) ** 3;
        
        return mat(g.hx + i * seg * (0.15 + 0.85 * e), g.hy, 0, (1 - e) * (Math.PI / 2) * (i % 2 ? 0.8 : 1), 0, 0, 0.3 + 0.7 * e, 1, 1, M);
      } });
    }
    return { g: g.id, parts, dur: g.style === 'grand' ? 2.0 : 1.0 };
  }
  // stairs: each tread swings up out of the ground or wall
  bs.forEach((b, i) => {
    const m = new Mesh(256), w = b.x1 - b.x0, h = b.one !== undefined ? 0.35 : b.y1 - b.y0;
    if (b.one !== undefined) {
      m.set(pal.iron || '#2b3036', MAT.metal); m.box(0, -h, -1.6, w, 0, 1.2);
      m.set(glow, MAT.glow, 2); m.box(0.05, -0.2, 1.2, w - 0.05, -0.14, 1.23);
      m.set('#2b3036'); for (let x = 0; x <= w; x += w / 6) m.box(x, 0, -1.6, x + 0.04, 1, -1.56); m.box(0, 1, -1.62, w, 1.05, -1.54);
    } else {
      // a solid landing at the collision height, with a shallow flight cut into its leading edge
      const steps = 3, rise = 0.22, run = 0.35;
      m.set(stone, pal.mat ?? MAT.stone);
      m.box(0, -h, -2.4, w, -rise * steps, 1.8, 'd', 0.6);
      for (let s = 1; s <= steps; s++) m.box(run * s, -rise * (steps + 1 - s), -2.4, w, -rise * (steps - s), 1.8, 'd');
      m.set(trim, pal.mat ?? MAT.stone); m.box(run * steps, -0.16, 1.8, w, 0, 1.9);
      m.set(scalec(stone, 0.7), pal.mat ?? MAT.stone); if (h > 2.5) m.rect(0.5, -h + 0.4, w - 0.5, -1.3, 1.81);
      m.set(glow, MAT.glow, 1.8); m.box(0.1, -0.95, 1.8, w - 0.1, -0.88, 1.83);
    }
    const M = new Float32Array(16);
    parts.push({ mesh: m, pose: t => {
      const k = Math.min(1, Math.max(0, t * 1.6 - (i / bs.length) * 0.6)); if (k <= 0) return null;
      const e = 1 - (1 - k) ** 3;
      return b.one !== undefined ? mat(b.x0, b.y1, 0, 0, 0, -(1 - e) * 1.57, 1, 1, 1, M) : mat(b.x0, b.y1 - (1 - e) * (h + 0.5), 0, 0, 0, 0, 1, 1, 1, M);
    } });
  });
  return { g: g.id, parts, dur: 0.9 };
}

export function plainGroup(g, bs, pal = {}) {
  const m = new Mesh(256);
  for (const b of bs) {
    if (b.m === 'veil') { m.set(pal.veil || '#a89878', MAT.stone); m.box(b.x0, b.y0, -4, b.x1, b.y1, 3); m.set('#e8c070', MAT.dream, 0.5); for (let y = b.y0 + 0.4; y < b.y1 - 0.3; y += 0.9) m.box(b.x0 - 0.03, y, 2.9, b.x0 + 0.25, y + 0.45, 3.03); m.box(b.x0 - 0.02, b.y0, -1, b.x0, b.y1, -0.9); }
    else if (b.m === 'lucid') { m.set('#8fd8ff', MAT.dream, 1.2); m.box(b.x0, b.y0, -1.2, b.x1, b.y1, 1.2); }
    else { m.set(pal.col || '#777777', pal.mat ?? MAT.concrete); m.box(b.x0, b.y0, pal.z0 ?? -3, b.x1, b.y1, pal.z1 ?? 2); }
  }
  return { g: g.id, parts: [{ mesh: m, pose: t => (t > 0.5 ? I4 : null) }], dur: 0.01, toggle: true };
}
const I4 = mat(0, 0, 0);
