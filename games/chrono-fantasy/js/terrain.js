// Paints a whole map's ground layer pixel by pixel from its tile grid.
import { Pix, C, mix, alpha, hash, noise, fbm, bayer, ramp, rng } from './pix.js';
import { THEMES } from './themes.js';

export const TS = 16;
// grid chars
// . ground   , alt ground   : path   = paving   ~ water   # cliff   (space) void
// H bridge-h  V bridge-v   ^ stairs   _ floorboards   + carpet   % metal   * ice   " tall grass   x chasm-floor? 
export const SOLID = new Set(['~', '#', ' ', 'W', 'w']);
const NATURAL = new Set(['.', ',', ':', '"', '~', ' ', '*', 'm', '#']);

export function theme(id) { const t = THEMES[id]; return t.base ? { ...THEMES[t.base], ...t } : t; }

export function paintTerrain(map) {
  const th = { ...theme(map.theme), ...(map.over ?? {}) };
  const { w, h, g } = map;
  const W = w * TS, H = h * TS, p = new Pix(W, H);
  const R = k => th[k].map(C);
  const gr = R('ground'), g2 = R('g2'), pa = R('path'), pv = R('pave'), cl = R('cliff'), wa = R('water');
  const seed = map.seed ?? 7;
  const at = (tx, ty) => g[Math.max(0, Math.min(h - 1, ty)) * w + Math.max(0, Math.min(w - 1, tx))];

  // Per-pixel material with softened borders between natural terrains.
  const mat = new Uint8Array(W * H);
  const code = c => c.charCodeAt(0);
  const under = (tx, ty) => { const c = at(tx, ty); return c === 'H' || c === 'V' ? (map.bridgeOver ?? '~') : c; };
  const nat = map.floating ? c => NATURAL.has(c) || c === '=' || c === '+' : c => NATURAL.has(c);
  const uni = new Uint8Array(w * h);
  let anyCliff = false, anyWater = false;
  for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
    const c = under(tx, ty); let u = 1;
    if (c === '#' || c === 'W') anyCliff = true; if (c === '~') anyWater = true;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (under(tx + i, ty + j) !== c) u = 0;
    uni[ty * w + tx] = u;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const tx = x >> 4, ty = y >> 4;
    let c = under(tx, ty);
    if (nat(c)) {
      if (uni[ty * w + tx]) { mat[y * W + x] = code(c); continue; }
      // sample a jittered neighbour lookup for organic edges
      const jx = (noise(x / 21, y / 21, seed) - 0.5) * 9 + (noise(x / 4, y / 4, seed + 2) - 0.5) * 2.2, jy = (noise(x / 21 + 40, y / 21, seed + 1) - 0.5) * 9 + (noise(x / 4, y / 4, seed + 6) - 0.5) * 2.2;
      // rounded corners: bilinear vote among 4 nearest centres
      const fx = (x + jx - 8) / 16, fy = (y + jy - 8) / 16, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
      const a = under(ix, iy), b = under(ix + 1, iy), d = under(ix, iy + 1), e = under(ix + 1, iy + 1);
      if (a === b && a === d && a === e) c = nat(a) ? a : c;
      else if (nat(a) && nat(b) && nat(d) && nat(e)) {
        const wts = [[a, (1 - u) * (1 - v)], [b, u * (1 - v)], [d, (1 - u) * v], [e, u * v]];
        let best = c, bw = -1;
        for (const [k] of wts) { let s = 0; for (const [k2, q] of wts) if (k2 === k) s += q; if (s > bw) { bw = s; best = k; } }
        c = best;
      }
    }
    mat[y * W + x] = code(c);
  }
  const M = (x, y) => mat[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  const cG = 46, cG2 = 44, cP = 58, cV = 61, cW = 126, cC = 35, cVoid = 32, cS = 94, cF = 95, cK = 43, cM = 37, cI = 42, cT = 34, cWall = 87, cMud = 109, cLow = 119;
  // Banded ramp lookup: flat bands with a narrow, noise-broken seam instead of wide dithering.
  const pick = (r, l, x, y, d = 0.7) => { const v = l * r.length, i = Math.floor(v), fr = v - i; const seam = d * 0.28; let k = i; if (fr < seam && bayer(x, y) < 0.5 - fr / seam * 0.5) k = i - 1; else if (fr > 1 - seam && bayer(x, y) < 0.5 - (1 - fr) / seam * 0.5) k = i + 1; return r[k < 0 ? 0 : k >= r.length ? r.length - 1 : k]; };

  // distance-to-shore helper (cheap, bounded)
  const near = (x, y, test, r) => { for (let k = 1; k <= r; k++) if (test(M(x + k, y)) || test(M(x - k, y)) || test(M(x, y + k)) || test(M(x, y - k))) return k; return 0; };

  const water = [];
  const GW = (W >> 2) + 2, GH = (H >> 2) + 2, lowN = new Float32Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) lowN[j * GW + i] = fbm(i * 4 / 38, j * 4 / 38, seed, 3);
  const low = (x, y) => { const i = (x >> 2) + (y >> 2) * GW, u = (x & 3) / 4, v = (y & 3) / 4; return (lowN[i] * (1 - u) + lowN[i + 1] * u) * (1 - v) + (lowN[i + GW] * (1 - u) + lowN[i + GW + 1] * u) * v; };
  // chamfer distance (in px, capped) from each water pixel to land, and land→other ground
  const dist = inside => {
    const D = new Uint8Array(W * H).fill(0), CAP = 40;
    for (let i = 0; i < W * H; i++) D[i] = inside(mat[i]) ? CAP : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!D[i]) continue; let d = D[i]; if (x > 0) d = Math.min(d, D[i - 1] + 2); if (y > 0) { d = Math.min(d, D[i - W] + 2); if (x > 0) d = Math.min(d, D[i - W - 1] + 3); if (x < W - 1) d = Math.min(d, D[i - W + 1] + 3); } D[i] = d; }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!D[i]) continue; let d = D[i]; if (x < W - 1) d = Math.min(d, D[i + 1] + 2); if (y < H - 1) { d = Math.min(d, D[i + W] + 2); if (x < W - 1) d = Math.min(d, D[i + W + 1] + 3); if (x > 0) d = Math.min(d, D[i + W - 1] + 3); } D[i] = d; }
    return D;
  };
  const wd = anyWater ? dist(m => m === cW) : null, pd = dist(m => m === cP || m === cV || m === cS);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const m = mat[y * W + x];
    let c = 0;
    if (m === cVoid || m === cC || m === cWall || m === cLow) { p.d[y * W + x] = m === cVoid ? 0 : cl[0]; continue; }
    const n = low(x, y), f = noise(x / 5, y / 5, seed + 3);
    switch (m) {
      case cG: case cG2: case cT: {
        const r = m === cG ? gr : g2;
        if (th.kind === 'snow') {
          const drift = n * 0.6 + noise(x / 40, y / 14, seed + 9) * 0.4;
          c = pick(r, 0.25 + drift * 0.75 + (f - 0.5) * 0.08, x, y, 0.9);
        } else if (th.kind === 'grass') {
          const clump = noise(x / 11, y / 8, seed + 5);
          c = pick(r, 0.18 + n * 0.55 + (clump - 0.5) * 0.35, x, y, 0.8);
        } else if (th.kind === 'ash') {
          c = pick(r, 0.15 + n * 0.7 + (f - 0.5) * 0.2, x, y, 0.9);
          const cr = Math.abs(noise(x / 23, y / 23, seed + 11) - 0.5);
          if (cr < 0.008 && n > 0.56 && f > 0.35) c = mix(r[0], r[1], 0.4);
        } else if (th.kind === 'wood') c = boards(x, y, r, seed);
        else c = flags(x, y, r, seed, 16);
        // damp fringe / trodden lip beside paths and water
        if (th.kind === 'grass' || th.kind === 'snow' || th.kind === 'ash') {
          if (M(x, y + 1) === cP || M(x, y + 2) === cP) c = r[M(x, y + 1) === cP ? 0 : 1];
          else if (M(x, y + 1) === cW || M(x + 1, y) === cW || M(x - 1, y) === cW || M(x, y - 1) === cW) c = r[0];
          else if (M(x, y - 2) === cW || M(x + 2, y) === cW || M(x - 2, y) === cW) c = r[1];
        }
        break;
      }
      case cP: {
        if (th.indoor) { c = carpet(x, y, pa, M, cP); break; }
        const e = pd[y * W + x] / 2;
        c = pick(pa, 0.22 + Math.min(1, e / 9) * 0.3 + (n - 0.5) * 0.5 + (f - 0.5) * 0.22, x, y, 0.8);
        if (M(x, y - 1) !== cP && M(x, y - 1) !== cV || M(x, y - 2) === cG || M(x, y - 2) === cG2) c = pa[0];
        else if (e < 4 && hash(x >> 1, y >> 1, seed) < 0.3 - e * 0.07) c = (M(x - 3, y) === cG2 || M(x, y - 4) === cG2 ? g2 : gr)[1 + (x & 1)];
        break;
      }
      case cMud: c = pick(pa, 0.1 + n * 0.4, x, y); break;
      case cV: {
        c = map.theme === 'sky' || map.marble ? marble(x, y, pv, seed) : flags(x, y, pv, seed, th.kind === 'snow' || map.theme === 'vale' ? 8 : 16);
        if (near(x, y, k => k !== cV && k !== cS && k !== cC, 1)) c = pv[0];
        else if (M(x, y - 2) !== cV && M(x, y - 2) !== cC) c = pv[1];
        const edge = 1 - Math.min(1, pd[y * W + x] / 2 / 16);
        if (th.kind === 'snow') { const s = fbm(x / 20, y / 12, seed + 21, 2) * 0.7 + edge * 0.55; if (s > 0.72 || (s > 0.66 && bayer(x, y) < 0.5)) c = pick(gr, 0.45 + f * 0.4, x, y); else if (c === pv[0] && s > 0.5) c = gr[1]; }
        if (map.theme === 'vale') { const s = fbm(x / 14, y / 14, seed + 21, 2) * 0.7 + edge * 0.5; if (s > 0.78) c = pick(gr, 0.3 + f * 0.4, x, y); else if (c === pv[0] && s > 0.55) c = gr[1]; }
        break;
      }
      case cF: c = boards(x, y, gr, seed); break;
      case cK: c = carpet(x, y, pa, M, cK); break;
      case cM: c = metal(x, y, pv, seed); break;
      case cI: {
        const r = ['#6a9ac8', '#86b4dc', '#a4ccea', '#c4e2f6', '#eaf6ff'].map(C);
        c = pick(r, 0.3 + n * 0.5, x, y);
        if (((x + y * 2) % 37) < 1 && f > 0.5) c = r[4];
        break;
      }
      case cS: {
        const k = y & 3; c = pv[[4, 3, 2, 0][k]];
        if (M(x - 1, y) !== cS || M(x + 1, y) !== cS || M(x - 2, y) !== cS || M(x + 2, y) !== cS) c = pv[1];
        break;
      }
      case cW: {
        const d = wd[y * W + x] / 2;
        c = pick(wa, 0.72 - Math.min(1, d / 20) * 0.55 + (n - 0.5) * 0.35, x, y, 1);
        let up = 0; for (let k = 1; k <= 6; k++) if (M(x, y - k) !== cW) { up = k; break; }
        const bank = 3 + ((noise(x / 7, 0, seed) * 2.5) | 0);
        if (th.lava) { if (d < 2) c = wa[0]; else if (d < 4) c = wa[1]; }
        else if (up && up <= bank) c = up === bank ? cl[0] : (hash(x >> 2, up, 3) < 0.2 ? cl[1] : cl[up === 1 ? 1 : 2]);
        else if (up === bank + 1) c = mix(wa[3], wa[4], 0.5);
        else if (up && up <= bank + 3) c = mix(c, wa[0], 0.5);
        else if (d <= 1) c = mix(wa[3], wa[4], hash(x >> 1, y >> 1, 5) < 0.5 ? 0.8 : 0.2);
        else if (d > 3 && d < 4.5 && noise(x / 6, y / 6, 8) > 0.55) c = wa[3];
        if (hash(x, y, 99) < 0.004 && !up) water.push(x, y);
        break;
      }
      case cC: case cWall: case cLow: c = cl[0]; break;
      case cVoid: c = 0; break;
    }
    p.d[y * W + x] = c;
  }

  // ---- ground decoration
  const rnd = rng(seed * 31 + 1);
  const isG = (x, y) => { const m = M(x, y); return m === cG || m === cG2 || m === cT; };
  const count = (W * H) / 90;
  for (let i = 0; i < count; i++) {
    const x = (rnd() * W) | 0, y = (rnd() * H) | 0, m = M(x, y), r = m === cG ? gr : g2, q = rnd();
    if (m === cP && !th.indoor && q < 0.25) { p.px(x, y, pa[4]); p.px(x + 1, y, pa[3]); p.px(x, y + 1, pa[1]); p.px(x + 1, y + 1, pa[0]); continue; }
    if (!isG(x, y) || !isG(x + 3, y + 3) || !isG(x - 3, y - 4)) continue;
    if (th.kind === 'grass') {
      if (q < 0.55) { // tuft
        p.px(x, y, r[0]); p.px(x + 1, y, r[1]); p.px(x - 1, y - 1, r[1]); p.px(x + 2, y - 1, r[1]); p.px(x, y - 1, r[3]); p.px(x, y - 2, r[4]); p.px(x + 2, y - 2, r[3]); p.px(x - 1, y - 2, r[3]); p.px(x + 1, y + 1, r[1]);
      } else if (q < 0.62 || (m === cG2 && q < 0.8)) {
        if (fbm(x / 60, y / 60, seed + 50, 2) > 0.52 || m === cG2) {
          const col = C(th.flowers[(hash(x >> 6, y >> 6, seed) * th.flowers.length) | 0]);
          for (let k = 0; k < 3; k++) { const fx = x + ((rnd() * 8) | 0) - 4, fy = y + ((rnd() * 6) | 0) - 3; if (!isG(fx, fy)) continue; p.px(fx, fy + 1, r[0]); p.px(fx - 1, fy, col); p.px(fx + 1, fy, col); p.px(fx, fy - 1, col); p.px(fx, fy + 1, mix(col, r[0], 0.4)); p.px(fx, fy, '#f0a020'); }
        }
      }
    } else if (th.kind === 'snow') {
      if (q < 0.12) { const L = 4 + ((rnd() * 8) | 0); for (let k = 0; k < L; k++) { const yy = y + Math.round(Math.sin(k / L * 3.14) * -1.5); p.px(x + k, yy, r[4]); p.px(x + k, yy + 1, r[1]); } }
      else if (q < 0.16) { p.px(x, y, '#ffffff'); p.px(x + 1, y, r[4]); }
      else if (q < 0.175) { p.px(x, y, '#6a6a80'); p.px(x - 1, y - 1, '#7a8a80'); p.px(x + 1, y - 2, '#7a8a80'); p.px(x, y - 1, '#8a9a88'); }
    } else if (th.kind === 'ash') {
      if (q < 0.2) { p.rect(x, y, 2, 1, r[3]); p.rect(x, y + 1, 2, 1, r[0]); if (q < 0.05) { p.rect(x, y - 1, 3, 2, r[3]); p.px(x, y - 1, r[4]); p.rect(x, y + 1, 4, 1, r[0]); } }
      else if (q < 0.3) { const dc = C(m === cG2 ? '#8a7a48' : '#6e6448'); p.px(x, y, dc); p.px(x - 1, y - 1, dc); p.px(x + 1, y - 2, dc); p.px(x + 1, y - 1, dc); p.px(x, y + 1, r[0]); }
    }
  }

  // ---- natural cliffs, per pixel from the smoothed mask
  const faceH = map.faceH ?? 2, cap = (map.capRamp ?? gr).map(C), cap2 = (map.capRamp ?? g2).map(C);
  const FH = faceH * TS;
  const isCl = (x, y) => x < 0 || x >= W || y < 0 || y >= H ? true : (mat[y * W + x] === cC || mat[y * W + x] === cWall);
  const run = new Uint16Array(W).fill(0);
  // distance below to open ground, computed bottom-up per column
  const below = new Uint8Array(W * H);
  for (let x = 0; x < W; x++) run[x] = 255;
  for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (mat[i] === cC) { run[x] = Math.min(255, run[x] + 1); below[i] = run[x]; } else run[x] = mat[i] === cWall ? 255 : 0;
  }
  const rocky = th.kind === 'stone' || th.indoor;
  if (anyCliff) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (mat[i] !== cC) continue;
    const d = below[i];
    let c;
    // side exposure: open ground within a few px left/right
    let sl = 0, sr = 0;
    for (let k = 1; k <= 7; k++) { if (!sl && !isCl(x - k, y)) sl = k; if (!sr && !isCl(x + k, y)) sr = k; }
    const fh = FH + Math.round((noise(x / 11, 5, seed) - 0.5) * 6);
    if (d <= fh) {
      const fy = fh - d;
      const col = noise(x / 5, y / 20, seed + 4), strata = noise(x / 30, y / 5, seed + 8);
      let l = 0.66 - (fy / fh) * 0.42 + (col - 0.5) * 0.75 + (strata - 0.5) * 0.25;
      const crack = Math.abs(noise(x / 9, y / 16, seed + 12) - 0.5);
      if (crack < 0.03) l -= 0.35; else if (crack < 0.07) l += 0.14;
      if (sl && sl < 5) l += 0.15; if (sr && sr < 5) l -= 0.2;
      c = pick(cl, l, x, y, 0.6);
      const L = 3 + Math.floor(noise(x / 4, (y + d) >> 4, seed) * 5) + (th.kind === 'snow' ? 2 : 0) + (hash(x >> 1, 3, seed) < 0.15 ? 3 : 0);
      if (fy < L) c = rocky ? cl[fy < 1 ? 4 : 3] : cap[fy >= L - 1 ? 1 : fy < 1 ? 3 : 2 + ((x >> 2) & 1) * f2(x)];
      else if (fy < L + 3) c = mix(cl[0], c, (fy - L) / 4);
      if (d <= 1) c = cl[0]; else if (d <= 3) c = mix(c, cl[0], 0.5);
    } else {
      const n = 1 - low(x, y);
      if (rocky) c = pick(cl, 0.12 + n * 0.3, x, y);
      else { const q = noise(x / 7, y / 6, seed + 5); c = pick(cap2, 0.12 + n * 0.55 + (q - 0.5) * 0.3, x, y, 0.8); c = mix(c, cl[1], th.kind === 'snow' ? 0.1 : 0.2); if (hash(x >> 1, y >> 1, 9) < 0.015) c = cap2[3]; }
      let su = 0; for (let k = 1; k <= 5; k++) if (!isCl(x, y - k)) { su = k; break; }
      const side = Math.min(sl || 9, sr || 9), rough = (noise(x / 3, y / 5, seed) * 3) | 0;
      if (side <= 5 + rough - 1 && side < 8) { const lit = (sl || 9) < (sr || 9); c = side === 1 ? cl[0] : pick(cl, (lit ? 0.45 : 0.2) + side * 0.06 + (noise(x / 3, y / 8, 4) - 0.5) * 0.4, x, y); }
      else if (su) c = su === 1 ? cl[0] : su <= 3 ? cl[su === 2 ? 3 : 2] : mix(c, cl[2], 0.4);
    }
    p.d[i] = c;
  }
  // soft cast shadows from cliffs
  if (anyCliff) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, m = mat[i];
    if (m === cC || m === cWall || m === cVoid || uni[(y >> 4) * w + (x >> 4)]) continue;
    let a = 0;
    for (let k = 1; k <= 8; k++) if (y - k >= 0 && (mat[i - k * W] === cC || mat[i - k * W] === cWall)) { a = 0.42 * (1 - (k - 1) / 8); break; }
    for (let k = 1; k <= 6; k++) if (x - k >= 0 && y - 3 >= 0 && (mat[i - 3 * W - k] === cC || mat[i - 3 * W - k] === cWall)) { a = Math.max(a, 0.3 * (1 - (k - 1) / 6)); break; }
    if (a) shade(p, x, y, a);
  }

  // ---- built walls
  const isC = (tx, ty) => { if (tx < 0 || ty < 0 || tx >= w || ty >= h) return true; const c = g[ty * w + tx]; return c === '#' || c === 'W'; };
  for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
    const ch = g[ty * w + tx];
    if (ch === 'w') { lowWall(p, tx * TS, ty * TS, cl, (dx, dy) => at(tx + dx, ty + dy) === 'w', th, tx, ty); continue; }
    if (ch !== 'W') continue;
    let bl = 0; while (bl <= faceH && isC(tx, ty + bl + 1)) bl++;
    for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) {
      const x = tx * TS + i, y = ty * TS + j;
      let c;
      if (bl < faceH) {
        c = wallFace(x, (faceH - 1 - bl) * TS + j, FH, cl, th, map, seed);
        if (!isC(tx - 1, ty) && i < 2) c = mix(c, cl[4], 0.35);
        if (!isC(tx + 1, ty) && i > 13) c = mix(c, cl[0], 0.5);
      } else {
        c = mix(cl[0], '#000000', 0.45);
        if ((!isC(tx - 1, ty) && i < 3) || (!isC(tx, ty - 1) && j < 3)) c = cl[2];
        if (!isC(tx + 1, ty) && i > 12) c = cl[1];
      }
      p.d[y * W + x] = c;
    }
  }

  // ---- floating island undersides
  if (map.floating) {
    // thickness follows how deep the island is above this column
    const depth = map.floating, land = dist(m => m !== cVoid);
    for (let x = 0; x < W; x++) {
      let run = -1, D = 0, top = 0;
      for (let y = 0; y < H; y++) {
        const i = y * W + x, m = mat[i];
        if (m !== cVoid) { run = 0; top = m; continue; }
        if (run < 0) continue;
        if (run === 0) { let s = 0; for (let k = -12; k <= 12; k += 4) { const xx = Math.max(0, Math.min(W - 1, x + k)); let yy = y - 1, best = 0; for (let q = 0; q < 40 && yy - q >= 0; q += 3) best = Math.max(best, land[(yy - q) * W + xx]); s = Math.max(s, best - Math.abs(k)); } D = depth * (0.35 + Math.min(1, s / 40) * 0.9) * (0.6 + 0.6 * noise(x / 16, y >> 5, seed)) + noise(x / 3, 1, seed) * 6; }
        run++;
        if (run > D) { run = -1; continue; }
        const t = run / D;
        let c;
        const grassy = top === cG || top === cG2;
        if (run < 4 + (grassy ? (hash(x >> 1, 2, 1) * 4 | 0) * (hash(x >> 2, 5, 1) < 0.4 ? 1 : 0) : 0)) c = grassy ? (top === cG ? gr : g2)[run < 2 ? 1 : 0] : pv[run < 1 ? 1 : run < 3 ? 1 : 0];
        else if (run < 6) c = cl[0];
        else c = pick(cl, 0.8 - t * 0.8 + (noise(x / 5, y / 14, seed) - 0.5) * 0.55, x, y);
        p.d[i] = c;
      }
    }
      // rim light on top edges
    for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) if (mat[y * W + x] !== cVoid && mat[(y - 1) * W + x] === cVoid) { p.d[y * W + x] = mix(p.d[y * W + x], '#ffffff', 0.35); }
  }

  // ---- bridges
  const wood = ramp(map.bridgeColor ?? '#9a6a40', map.bridgeOver ? 0.6 : 1);
  for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
    const ch = g[ty * w + tx], x0 = tx * TS, y0 = ty * TS;
    if (ch === 'H') {
      for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) { const k = (x0 + i) % 5, id = ((x0 + i) / 5) | 0; p.px(x0 + i, y0 + j, k === 4 ? wood[0] : k === 0 ? wood[3] : (hash(id, ty >> 1, 3) < 0.3 ? mix(wood[1], wood[2], 0.5) : wood[2])); }
      if (at(tx, ty - 1) !== 'H') { p.rect(x0, y0, TS, 2, wood[1]); p.hl(x0, y0, TS, wood[3]); }
      if (at(tx, ty + 1) !== 'H') { p.rect(x0, y0 + 13, TS, 3, wood[1]); p.hl(x0, y0 + 13, TS, wood[3]); p.hl(x0, y0 + 15, TS, wood[0]); for (let i = 0; i < TS; i++) for (let j = 0; j < 5; j++) shade(p, x0 + i, y0 + 16 + j, 0.35 - j * 0.06); }
    } else if (ch === 'V') {
      for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) { const k = (y0 + j) % 5, id = ((y0 + j) / 5) | 0; p.px(x0 + i, y0 + j, k === 4 ? wood[0] : k === 0 ? wood[3] : (hash(id, tx >> 1, 3) < 0.3 ? mix(wood[1], wood[2], 0.5) : wood[2])); }
      if (at(tx - 1, ty) !== 'V') { p.rect(x0, y0, 2, TS, wood[1]); p.vl(x0, y0, TS, wood[3]); }
      if (at(tx + 1, ty) !== 'V') { p.rect(x0 + 14, y0, 2, TS, wood[1]); p.vl(x0 + 15, y0, TS, wood[0]); }
    }
  }
  for (const d of map.decals ?? []) d(p, th);
  return { pix: p, water, mat, th };
}
const f2 = x => (hash(x >> 1, 7, 1) < 0.5 ? 1 : 0);

export function shade(p, x, y, a) {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
  const i = y * p.w + x, c = p.d[i];
  if (!c) return;
  const k = 1 - a;
  p.d[i] = (0xff000000 | ((((c >>> 16) & 255) * (k + a * 0.25)) << 16) | ((((c >>> 8) & 255) * k) << 8) | ((c & 255) * (k + a * 0.05))) >>> 0;
}
export function shadowEll(p, cx, cy, rx, ry, a = 0.3) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const u = (x - cx) / rx, v = (y - cy) / ry, q = u * u + v * v;
    if (q < 1) shade(p, x, y, q < 0.6 ? a : a * 0.6);
  }
}

function boards(x, y, r, seed) {
  const row = y >> 3, off = (hash(row, 0, seed) * 40) | 0, seg = ((x + off) / 40) | 0, k = (x + off) % 40, j = y & 7;
  const v = hash(seg, row, seed), base = mix(r[1], r[3], 0.25 + v * 0.5);
  if (j === 7 || k === 0) return mix(r[0], r[1], 0.5);
  if (j === 0) return mix(base, r[4], 0.3);
  return noise(x / 12, y * 0.7, seed) > 0.7 ? mix(base, r[0], 0.25) : base;
}
function flags(x, y, r, seed, s) {
  const bw = s === 8 ? 12 : s, bh = s === 8 ? 8 : s;
  const row = Math.floor(y / bh), off = (row & 1) * (bw >> 1), col = Math.floor((x + off) / bw);
  const i = (x + off) % bw, j = y % bh, v = hash(col, row, seed);
  if (i === bw - 1 || j === bh - 1) return r[0];
  if (s === 8 && ((i === 0 || i === bw - 2) && (j === 0 || j === bh - 2))) return r[1];
  let k = v < 0.25 ? 1 : v < 0.8 ? 2 : 3;
  if (j === 0 || i === 0) k++; else if (j === bh - 2 || i === bw - 2) k--;
  else if (hash(x, y, seed) < 0.04) k--;
  return r[Math.max(0, Math.min(4, k))];
}
function marble(x, y, r, seed) {
  const i = x & 15, j = y & 15, chk = ((x >> 4) + (y >> 4)) & 1;
  if (i === 15 || j === 15) return r[1];
  const vein = Math.abs(noise(x / 14 + (x >> 4), y / 10, seed) - 0.5) < 0.02;
  if ((i === 0 || j === 0)) return r[4];
  if (vein) return r[chk ? 1 : 2];
  if ((x >> 4) % 4 === 0 && (y >> 4) % 4 === 0 && Math.abs(i - 7.5) + Math.abs(j - 7.5) < 5) return C(Math.abs(i - 7.5) + Math.abs(j - 7.5) < 2.5 ? '#fff0b0' : '#d8b060');
  return r[chk ? 2 : 3];
}
function metal(x, y, r, seed) {
  const i = x & 15, j = y & 15;
  if (i === 0 || j === 0) return r[3];
  if (i === 15 || j === 15) return r[0];
  if ((i === 2 || i === 13) && (j === 2 || j === 13)) return r[4];
  if (hash(x >> 4, y >> 4, seed) < 0.3 && i > 3 && i < 12 && j > 3 && j < 12) return (j & 1) ? r[0] : r[1];
  return r[hash(x >> 4, y >> 4, seed + 1) < 0.5 ? 2 : 1 + ((i + j) % 9 === 0 ? 0 : 1)];
}
function carpet(x, y, r, M, code) {
  let e = 9;
  for (let k = 1; k <= 5; k++) if (M(x - k, y) !== code || M(x + k, y) !== code || M(x, y - k) !== code || M(x, y + k) !== code) { e = k; break; }
  if (e === 1) return r[0];
  if (e === 3) return C('#e0b050');
  if (e === 4) return C('#a07830');
  const i = (x & 15) - 7.5, j = (y & 15) - 7.5, d = Math.abs(i) + Math.abs(j);
  if (e > 5 && d > 5 && d < 6.5) return r[3];
  if (e > 5 && d < 2) return C('#d8a848');
  return (x ^ y) & 1 || d < 7 ? r[2] : mix(r[2], r[1], 0.5);
}
function wallFace(x, fy, FH, cl, th, map, seed) {
  const st = map.wall ?? 'brick';
  if (st === 'opera') {
    const i = x % 48;
    if (fy < 3) return C(fy === 1 ? '#f0d080' : '#a07830');
    if (fy > FH - 10) { if (fy === FH - 9) return C('#e0b050'); return C(x % 12 === 0 ? '#2a1418' : fy > FH - 3 ? '#1e0e14' : '#4a2428'); }
    if (i < 6) return C(['#f0d890', '#d8b060', '#c09848', '#a07830', '#80602a', '#5a4020'][i]);
    const d = (Math.abs((x % 12) - 6) + Math.abs((fy % 12) - 6));
    return C(d === 4 || d === 0 ? '#a03a50' : (x + fy) % 2 ? '#7a2238' : '#84283e');
  }
  if (st === 'tech') {
    const i = x & 31;
    if (fy < 2) return cl[4];
    if (i === 0 || fy === FH - 1) return cl[0];
    if (fy > FH * 0.4 && fy < FH * 0.4 + 3) return C(map.glow ?? '#60e0ff');
    if ((i === 3 || i === 28) && (fy === 5 || fy === FH - 5)) return cl[4];
    return cl[fy < FH / 2 ? (i < 3 ? 3 : 2) : (i > 28 ? 1 : 2) - (fy > FH - 6 ? 1 : 0)];
  }
  // brick
  const bh = 6, row = Math.floor(fy / bh), off = (row & 1) * 6, i = (x + off) % 12, j = fy % bh;
  if (fy < 2) return cl[4];
  if (fy < 4) return cl[1];
  if (j === bh - 1 || i === 11) return cl[0];
  const v = hash(Math.floor((x + off) / 12), row, seed);
  let k = v < 0.3 ? 1 : v < 0.85 ? 2 : 3;
  if (j === 0) k++;
  if (fy > FH - 8) k--;
  return cl[Math.max(0, Math.min(4, k))];
}
function lowWall(p, x0, y0, cl, has, th, tx, ty) {
  // free-standing low wall / hedge / fence handled as a raised block
  const top = th.hedge ? th.hedge.map(C) : cl;
  for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) {
    const x = x0 + i, y = y0 + j;
    let c;
    const front = !has(0, 1) && j >= 9;
    if (th.hedge) { const n = noise(x / 3, y / 3, 5); c = top[Math.max(0, Math.min(4, Math.floor((front ? 0.25 : 0.6) * 5 + (n - 0.5) * 3)))]; }
    else if (front) c = (j === 9) ? cl[1] : ((x + (j > 12 ? 4 : 0)) % 8 === 0 || j === 15) ? cl[0] : cl[j < 12 ? 2 : 1];
    else { c = cl[(x % 8 === 0) ? 2 : 3]; if (!has(0, -1) && j === 0) c = cl[4]; }
    if ((!has(-1, 0) && i === 0) || (!has(1, 0) && i === 15)) c = top[0];
    p.px(x, y, c);
  }
  if (!has(0, 1)) for (let i = 0; i < TS; i++) for (let j = 0; j < 4; j++) shade(p, x0 + i, y0 + 16 + j, 0.3 - j * 0.07);
}
