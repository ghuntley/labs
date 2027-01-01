// Tileable surface textures, synthesised from noise. Pure, no DOM.
// Each layer packs: R albedo multiplier (0.5 = neutral), G/B tangent normal, A cavity/roughness.

export const TEX = { flat: 0, wood: 1, planks: 2, rock: 3, sand: 4, grass: 5, bark: 6, thatch: 7, scales: 8, metal: 9, cloth: 10, skin: 11, rope: 12, leaf: 13, tin: 14, foliage: 15, stone: 16, paint: 17 };
export const LAYERS = 18;

function h2(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
// periodic value noise; px, py = lattice period
function vn(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = h2(x0, y0, s), b = h2(x1, y0, s), c = h2(x0, y1, s), d = h2(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(u, v, fx, fy, oct, s) {
  let t = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { t += a * vn(u * fx, v * fy, fx, fy, s + i * 7); n += a; a *= 0.5; fx *= 2; fy *= 2; }
  return t / n;
}
// periodic worley: returns [f1, f2, id]
const W = [0, 0, 0];
function worley(u, v, n, s) {
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
    const dx = cx + h2(wx, wy, s) - x, dy = cy + h2(wx, wy, s + 1) - y, d = dx * dx + dy * dy;
    if (d < f1) { f2 = f1; f1 = d; id = h2(wx, wy, s + 2); } else if (d < f2) f2 = d;
  }
  W[0] = Math.sqrt(f1); W[1] = Math.sqrt(f2); W[2] = id; return W;
}
const fr = x => x - Math.floor(x);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// Each returns via O = [albedo(-1..1), height(0..1), cavity]
const O = [0, 0, 0];
const grain = (u, v, s) => {
  const w = fbm(u, v, 2, 4, 3, s);
  const g = Math.sin((v * 18 + w * 2.2) * TAU) * 0.5 + 0.5;
  const f = fbm(u, v, 3, 64, 2, s + 3);
  return g * 0.3 + f * 0.7;
};
const GEN = {
  flat: [0, (u, v) => { O[0] = 0; O[1] = 0.5; O[2] = 0.5; }],
  wood: [1.2, (u, v) => { const g = grain(u, v, 11), m = fbm(u, v, 3, 3, 3, 5); O[0] = (g - 0.5) * 0.7 + (m - 0.5) * 0.6; O[1] = g; O[2] = g; }],
  planks: [3, (u, v) => {
    const n = 6, row = Math.floor(v * n), rv = fr(v * n), off = h2(row, 1, 9);
    const seg = fr(u + off), g = grain(fr(u + off), fr(v + off), 20 + row);
    const edge = ss(0, 0.07, rv) * ss(1, 0.93, rv) * ss(0, 0.012, seg) * ss(1, 0.988, seg);
    const tone = (h2(row, 3, 4) - 0.5) * 0.6;
    const nail = Math.hypot((Math.min(seg, 1 - seg) - 0.04) * 1, (Math.abs(rv - 0.5) - 0.25) / n) < 0.008 ? 1 : 0;
    O[0] = ((g - 0.5) * 0.6 + tone) * edge - (1 - edge) * 1.1 - nail * 0.8; O[1] = edge * (0.7 + g * 0.3); O[2] = edge;
  }],
  rock: [5, (u, v) => {
    const a = fbm(u, v, 4, 4, 5, 31), b = fbm(u, v, 8, 8, 3, 37), w = worley(u + a * 0.3, v + b * 0.3, 5, 3), cr = 1 - (1 - ss(0, 0.1, w[1] - w[0])) * ss(0.35, 0.6, b);
    const strata = Math.sin((v * 5 + a * 1.5) * TAU) * 0.5 + 0.5;
    const hgt = a * 0.6 + cr * 0.25 + strata * 0.15;
    O[0] = (a - 0.5) * 1.3 + (w[2] - 0.5) * 0.3 - (1 - cr) * 0.5 + (strata - 0.5) * 0.25; O[1] = hgt; O[2] = cr * a;
  }],
  sand: [1.6, (u, v) => {
    const a = fbm(u, v, 4, 4, 3, 41), r = Math.sin((v * 9 + u * 2 + a * 2.2) * TAU) * 0.5 + 0.5;
    const sp = h2(Math.floor(u * 256), Math.floor(v * 256), 7), f = fbm(u, v, 64, 64, 1, 3);
    O[0] = (a - 0.5) * 0.5 + (r - 0.5) * 0.22 + (sp - 0.5) * 0.35 + (sp > 0.985 ? -0.6 : 0); O[1] = r * 0.7 + f * 0.3; O[2] = r;
  }],
  grass: [2.5, (u, v) => {
    const a = fbm(u, v, 4, 4, 4, 51), b = fbm(u, v, 32, 32, 2, 52), w = worley(u, v, 24, 8);
    const c = 1 - w[0];
    O[0] = (a - 0.5) * 1.0 + (b - 0.5) * 0.9 + (c - 0.5) * 0.5; O[1] = b * 0.5 + c * 0.5; O[2] = c;
  }],
  bark: [4, (u, v) => {
    const a = fbm(u, v, 6, 3, 3, 61), ring = fr(v * 8 + a * 0.8), r = ss(0, 0.25, ring) * (1 - ring * 0.6);
    const f = fbm(u, v, 24, 6, 2, 62);
    O[0] = (r - 0.6) * 0.9 + (f - 0.5) * 0.7; O[1] = r * 0.7 + f * 0.3; O[2] = r;
  }],
  thatch: [4, (u, v) => {
    const row = Math.floor(v * 4), a = fbm(u, v, 8, 2, 2, 71), rv = fr(v * 4 + a * 0.5);
    const s = vn(u * 96, v * 6 + row, 96, 6, 72), s2 = vn(u * 48, v * 12, 48, 12, 73);
    const hgt = (s * 0.6 + s2 * 0.4) * (0.35 + 0.65 * rv);
    O[0] = (hgt - 0.45) * 1.5; O[1] = hgt; O[2] = rv;
  }],
  scales: [1.3, (u, v) => {
    const n = 8, y = v * n * 1.5, rows = n * 1.5;
    let best = -1, sh = 0;
    for (let k = 1; k >= -1; k--) {
      const row = Math.floor(y) + k, off = (((row % rows) + rows) % rows) % 2 ? 0.5 : 0;
      const cx = Math.floor(u * n - off) + 0.5 + off, dx = u * n - cx, dy = (y - row) / 1.5;
      for (const o of [-1, 0, 1]) { const d = Math.hypot(dx - o, dy * 1.1); if (d < 0.72 && best < 0) { best = d; sh = h2(((Math.floor(cx + o) % n) + n) % n, ((row % rows) + rows) % rows, 5); } }
    }
    const e = best < 0 ? 1 : best / 0.72, rim = ss(0.75, 1, e);
    O[0] = (sh - 0.5) * 0.2 + (0.4 - e) * 0.25 - rim * 0.3; O[1] = 1 - e * e * 0.8; O[2] = 1 - rim;
  }],
  metal: [0.8, (u, v) => {
    const b = fbm(u, v, 2, 96, 2, 81), m = fbm(u, v, 4, 4, 4, 82), sc = vn(u * 8, v * 128, 8, 128, 83) > 0.93 ? 1 : 0;
    O[0] = (b - 0.5) * 0.35 + (m - 0.5) * 0.5 + sc * 0.4; O[1] = b * 0.5 + m * 0.5; O[2] = m;
  }],
  cloth: [1.5, (u, v) => {
    const n = 48, x = u * n, y = v * n, c = (Math.floor(x) + Math.floor(y)) % 2;
    const w = c ? Math.sin(fr(x) * Math.PI) : Math.sin(fr(y) * Math.PI), m = fbm(u, v, 4, 4, 3, 91);
    O[0] = (w - 0.6) * 0.35 + (m - 0.5) * 0.5; O[1] = w * 0.6 + m * 0.4; O[2] = w;
  }],
  skin: [1.2, (u, v) => { const a = fbm(u, v, 6, 6, 4, 101), w = worley(u, v, 16, 12); O[0] = (a - 0.5) * 0.6 + (w[0] - 0.5) * 0.2; O[1] = a * 0.6 + (1 - w[0]) * 0.4; O[2] = a; }],
  rope: [4, (u, v) => { const s = Math.sin(fr(u * 8 + v * 4) * Math.PI), f = vn(u * 64, v * 64, 64, 64, 5); O[0] = (s - 0.6) * 1.0 + (f - 0.5) * 0.3; O[1] = s; O[2] = s; }],
  leaf: [1.5, (u, v) => {
    // u across the leaf (0..1), v along it
    const x = Math.abs(u - 0.5) * 2, vein = ss(0.06, 0.0, x), side = ss(0.75, 1, Math.sin((v * 14 - x * 3) * TAU) * 0.5 + 0.5);
    const m = fbm(u, v, 4, 8, 3, 111);
    O[0] = vein * 0.5 + side * 0.18 + (m - 0.5) * 0.5 - x * 0.25; O[1] = 0.5 + vein * 0.4 - side * 0.2 + x * 0.2; O[2] = m;
  }],
  tin: [5, (u, v) => { const c = Math.sin(u * 12 * TAU) * 0.5 + 0.5, r = ss(0.55, 0.75, fbm(u, v, 4, 4, 4, 121)); O[0] = (c - 0.5) * 0.4 - r * 0.6; O[1] = c; O[2] = 1 - r; }],
  foliage: [2.5, (u, v) => {
    const w = worley(u, v, 9, 21), a = 1 - ss(0.1, 0.8, w[0]), id = w[2], w2 = worley(u, v, 17, 22), b = 1 - ss(0.1, 0.8, w2[0]);
    const hgt = a * 0.6 + b * 0.4; const mm = fbm(u, v, 4, 4, 3, 9); O[0] = (hgt - 0.5) * 0.9 + (id - 0.5) * 0.35 + (mm - 0.5) * 0.6; O[1] = hgt; O[2] = hgt;
  }],
  stone: [4, (u, v) => {
    const rows = 5, y = v * rows, row = Math.floor(y), x = u * 3 + (row % 2) * 0.5 + h2(row, 0, 3) * 0.3, col = Math.floor(x);
    const a = fbm(u, v, 8, 8, 4, 131), e = Math.min(fr(x), 1 - fr(x)) * 1.6, f = Math.min(fr(y), 1 - fr(y));
    const m = ss(0.02, 0.12, Math.min(e, f) + (a - 0.5) * 0.08);
    O[0] = ((h2(((col % 3) + 3) % 3, row, 8) - 0.5) * 0.6 + (a - 0.5) * 0.8) * m - (1 - m) * 0.8; O[1] = m * (0.6 + a * 0.4); O[2] = m;
  }],
  paint: [1.5, (u, v) => {
    // weathered painted boards
    const n = 5, col = Math.floor(u * n), ru = fr(u * n), edge = ss(0, 0.05, ru) * ss(1, 0.95, ru);
    const g = grain(v, fr(u + col * 0.37), 140 + col), chip = ss(0.62, 0.7, fbm(u, v, 10, 4, 4, 141)) * 0.7;
    O[0] = ((g - 0.5) * 0.3 + (h2(col, 2, 2) - 0.5) * 0.3 - chip * 0.45) * edge - (1 - edge) * 1.0; O[1] = edge * (0.8 + g * 0.2 - chip * 0.2); O[2] = 1 - chip;
  }],
};

export function genLayer(name, N, out = new Uint8Array(N * N * 4), off = 0) {
  const [bump, fn] = GEN[name];
  const H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    fn((x + 0.5) / N, (y + 0.5) / N);
    const i = y * N + x; H[i] = O[1];
    out[off + i * 4] = Math.max(0, Math.min(255, 128 + O[0] * 110));
    out[off + i * 4 + 3] = Math.max(0, Math.min(255, O[2] * 255));
  }
  const k = bump * N / 64;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const dx = H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)], dy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
    let nx = -dx * k, ny = -dy * k; const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
    out[off + i * 4 + 1] = 128 + nx * 127; out[off + i * 4 + 2] = 128 + ny * 127;
  }
  return out;
}
export function genAll(N = 256) {
  const out = new Uint8Array(N * N * 4 * LAYERS);
  for (const [name, i] of Object.entries(TEX)) genLayer(name, N, out, i * N * N * 4);
  return out;
}

// General purpose RGBA noise for water, clouds and effects.
// R fbm, G finer fbm, B worley caustic web, A soft white-ish noise.
export function genNoise(N = 256) {
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    const a = fbm(u, v, 4, 4, 5, 201), b = fbm(u, v, 8, 8, 4, 202);
    const w = worley(fr(u + (a - 0.5) * 0.15), fr(v + (b - 0.5) * 0.15), 6, 203);
    const web = 1 - ss(0, 0.35, w[1] - w[0]);
    const c = fbm(u, v, 16, 16, 2, 204);
    const st = q => Math.max(0, Math.min(255, ((q - 0.5) * 1.9 + 0.5) * 255));
    out[i] = st(a); out[i + 1] = st(b); out[i + 2] = web * 255; out[i + 3] = st(c);
  }
  return out;
}
