// Procedural canvas textures for the training sets: monitor atlases, signs, glows, and
// stand-in surfaces used only while the shared material library is unavailable.
import * as THREE from '../../../vendor/three.module.min.js';

const cache = new Map();
export const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
// Shared textures stay cached while any training set is built. When the last one goes their GPU
// copies are freed; three.js uploads them again if a later set draws them.
let users = 0;
export function retain() {
  users++; let on = true;
  const free = x => { if (x?.isTexture || x?.isMaterial || x?.isBufferGeometry) x.dispose(); else if (x?.map?.isTexture) for (const t of Object.values(x)) free(t); };
  return () => { if (!on) return; on = false; if (--users === 0) for (const x of cache.values()) free(x); };
}
export function rng(s = 1) { return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function canvas(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.flipY = !!o.flipY; t.anisotropy = 4; return t;
}

export const glowTex = () => once('glow', () => canvas(128, 128, (x, w) => {
  const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.45)'); g.addColorStop(0.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
}));
export const blobTex = () => once('blob', () => canvas(128, 128, (x, w) => {
  const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(0.55, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
}));
export const beamTex = () => once('beam', () => canvas(64, 256, (x, w, h) => {
  const d = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = i / (w - 1) * 2 - 1, v = j / (h - 1), a = Math.max(0, 1 - u * u) ** 2 * (1 - v) ** 1.3 * Math.min(1, v * 8);
    const k = (j * w + i) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = 255; d.data[k + 3] = a * 255;
  }
  x.putImageData(d, 0, 0);
}));

// ------------------------------------------------------------ glyphs
function glyph(x, px, py, s, r) {
  x.beginPath();
  const n = 3 + (r() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const a = (r() * 3 | 0) * s / 2, b = (r() * 4 | 0) * s / 3, c = (r() * 3 | 0) * s / 2, d = (r() * 4 | 0) * s / 3;
    x.moveTo(px + a, py + b); x.lineTo(px + c, py + d);
  }
  x.stroke();
}
export function codeField(x, w, h, r, hue = '90,255,140', s = 10) {
  x.fillStyle = '#020a05'; x.fillRect(0, 0, w, h); x.lineWidth = Math.max(1, s / 7);
  for (let i = 0; i < w; i += s * 1.2) {
    const head = r() * h * 1.3, len = h * (0.3 + r() * 0.8);
    for (let j = 0; j < h; j += s * 1.3) {
      const d = head - j; if (d < 0 || d > len) { if (r() < 0.08) { x.strokeStyle = `rgba(${hue},.15)`; glyph(x, i, j, s * .8, r); } continue; }
      x.strokeStyle = d < s * 1.3 ? '#e8fff0' : `rgba(${hue},${1 - d / len})`; glyph(x, i, j, s * .8, r);
    }
  }
}

// 4x4 atlas of ship monitor screens. Cells 0-3 code, 4-7 vitals/body, 8-15 instruments.
export const screenAtlas = (tint = '80,190,255') => once('atlas' + tint, () => canvas(1024, 1024, (x) => {
  const r = rng(7), S = 256;
  for (let c = 0; c < 16; c++) {
    x.save(); x.translate((c % 4) * S, (3 - (c >> 2)) * S); x.beginPath(); x.rect(0, 0, S, S); x.clip();
    const col = a => `rgba(${tint},${a})`;
    if (c < 4) codeField(x, S, S, r, '80,255,130', 9 + c);
    else {
      const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#0a2a48'); g.addColorStop(1, '#04101e'); x.fillStyle = g; x.fillRect(0, 0, S, S);
      x.strokeStyle = col(0.18); x.lineWidth = 1; for (let i = 0; i < S; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.moveTo(0, i); x.lineTo(S, i); x.stroke(); }
      x.strokeStyle = col(0.9); x.fillStyle = col(0.9); x.lineWidth = 2; x.strokeRect(8, 8, S - 16, S - 16);
      x.font = 'bold 15px monospace';
      const label = ['', '', '', '', 'VITALS', 'SUBJECT 01', 'NEURAL', 'KINETIC', 'SIGNAL', 'BROADCAST', 'DEPTH', 'POWER BUS', 'LOAD', 'SCOPE', 'HULL', 'LINK'][c];
      x.fillRect(8, 8, S - 16, 24); x.fillStyle = '#04101e'; x.fillText(label, 16, 26); x.fillStyle = col(0.8);
      const wave = (y, amp, f) => { x.beginPath(); for (let i = 0; i < 220; i += 2) { const v = Math.sin(i * f) * amp * (0.5 + 0.5 * Math.sin(i * 0.05)) + (i % 50 < 4 ? -amp * 1.5 : 0); x.lineTo(18 + i, y + v); } x.stroke(); };
      const text = (x0, y0, n, w) => { for (let i = 0; i < n; i++) x.fillRect(x0, y0 + i * 11, w * (0.3 + r() * 0.7), 5); };
      if (c === 4 || c === 7) { wave(80, 18, 0.3); wave(140, 12, 0.6); wave(200, 20, 0.15); }
      else if (c === 5) { x.beginPath(); x.arc(80, 70, 16, 0, 7); x.moveTo(80, 86); x.lineTo(80, 160); x.moveTo(45, 110); x.lineTo(115, 110); x.moveTo(80, 160); x.lineTo(60, 225); x.moveTo(80, 160); x.lineTo(100, 225); x.stroke(); text(140, 50, 16, 90); }
      else if (c === 6) { x.beginPath(); x.ellipse(128, 130, 80, 60, 0, 0, 7); x.stroke(); for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(70 + r() * 116, 90 + r() * 80, 8 + r() * 12, r() * 6, r() * 6 + 3); x.stroke(); } x.fillStyle = 'rgba(255,140,60,.8)'; x.beginPath(); x.arc(150, 120, 18, 0, 7); x.fill(); }
      else if (c === 8 || c === 13) { for (let i = 1; i < 5; i++) { x.beginPath(); x.arc(128, 140, i * 22, 0, 7); x.stroke(); } x.beginPath(); x.moveTo(128, 140); x.lineTo(200, 90); x.stroke(); for (let i = 0; i < 6; i++) x.fillRect(70 + r() * 110, 90 + r() * 100, 6, 6); }
      else if (c === 9 || c === 12) { text(20, 46, 12, 210); x.strokeRect(20, 195, 216, 30); x.fillRect(24, 199, 60 + r() * 140, 22); }
      else if (c === 10 || c === 11) { for (let i = 0; i < 12; i++) { const v = 30 + r() * 150; x.fillStyle = col(0.4 + r() * 0.5); x.fillRect(22 + i * 18, 230 - v, 12, v); } }
      else { for (let i = 0; i < 6; i++) { x.strokeRect(20 + (i % 3) * 74, 46 + (i / 3 | 0) * 70, 66, 60); x.fillRect(28 + (i % 3) * 74, 60 + (i / 3 | 0) * 70 + r() * 20, 50, 20); } text(20, 195, 4, 200); }
    }
    x.fillStyle = 'rgba(0,0,0,.25)'; for (let j = 0; j < S; j += 4) x.fillRect(0, j, S, 1.5);
    const v = x.createRadialGradient(S / 2, S / 2, S * .3, S / 2, S / 2, S * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.7)'); x.fillStyle = v; x.fillRect(0, 0, S, S);
    x.restore();
  }
}));

export const plaqueTex = () => once('plaque', () => canvas(512, 320, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#8d8672'); g.addColorStop(.5, '#b9b29c'); g.addColorStop(1, '#6f6a5a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#2a2720'; x.lineWidth = 6; x.strokeRect(14, 14, w - 28, h - 28); x.lineWidth = 2; x.strokeRect(26, 26, w - 52, h - 52);
  x.fillStyle = '#24211b'; x.textAlign = 'center';
  x.font = 'bold 44px serif'; x.fillText('NEBUCHADNEZZAR', w / 2, 100);
  x.font = 'bold 34px serif'; x.fillText('MARK III  No. 11', w / 2, 165);
  x.font = '26px serif'; x.fillText('MADE IN THE USA', w / 2, 220); x.fillText('YEAR 2069', w / 2, 262);
  for (const [a, b] of [[40, 40], [w - 40, 40], [40, h - 40], [w - 40, h - 40]]) { x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); }
}));

// ------------------------------------------------------------ noise
export function noiseField(N, seed, oct = 5, base = 4) {
  const r = rng(seed), out = new Float32Array(N * N); let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const P = base << o, L = new Float32Array(P * P).map(() => r());
    for (let j = 0; j < N; j++) { const fy = j / N * P, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % P;
      for (let i = 0; i < N; i++) { const fx = i / N * P, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % P;
        const a = L[y0 * P + x0], b = L[y0 * P + x1], c = L[y1 * P + x0], d = L[y1 * P + x1];
        out[j * N + i] += amp * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy); } }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
export const noise = (seed = 1, N = 256, oct = 5, base = 4) => once(`n${seed}${N}${oct}${base}`, () => noiseField(N, seed, oct, base));

export const cloudTex = () => once('cloud', () => { const N = 256, f = noise(3, N, 6, 4); return canvas(N, N, x => { const d = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(1, (f[i] - 0.3) * 2.4)) * 255; d.data.set([v, v, v, 255], i * 4); } x.putImageData(d, 0, 0); }, { srgb: false, repeat: true }); });
export const puffTex = () => once('puff', () => { const N = 128, f = noise(5, N, 5, 4); return canvas(N, N, x => { const d = x.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, rr = Math.hypot(i / N - .5, j / N - .5) * 2; const a = Math.max(0, 1 - rr) ** 1.5 * (0.3 + f[k] * 1.4); d.data.set([255, 255, 255, Math.min(255, a * 255)], k * 4); } x.putImageData(d, 0, 0); }); });

// Tileable four-channel noise: r broad fbm, g fine fbm, b ridged veins, a soft cells.
export const noise4 = () => once('noise4', () => {
  const N = 256, A = noise(21, N, 5, 4), Bf = noise(22, N, 4, 8), C = noise(23, N, 4, 5), D = noise(24, N, 3, 6), out = new Uint8Array(N * N * 4);
  const st = (v, lo, k) => Math.max(0, Math.min(1, (v - lo) * k)) * 255;
  for (let i = 0; i < N * N; i++) {
    const r1 = 1 - Math.abs(C[i] - 0.5) * 22, r2 = 1 - Math.abs(Bf[i] - 0.52) * 26;
    out[i * 4] = st(A[i], 0.28, 2.3); out[i * 4 + 1] = st(Bf[i], 0.3, 2.5);
    out[i * 4 + 2] = Math.max(0, Math.min(1, Math.max(r1, r2 * 0.6))) ** 2 * 255; out[i * 4 + 3] = st(D[i], 0.3, 2.5);
  }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
});

// Build albedo + normal maps from a height/colour function.
function surface(key, N, fn, strength = 2) {
  return once('s' + key, () => {
    const H = new Float32Array(N * N), A = new Uint8ClampedArray(N * N * 4), o = [0, 0, 0, 0];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; fn(i / N, j / N, k, o); H[k] = o[3]; A[k * 4] = o[0] * 255; A[k * 4 + 1] = o[1] * 255; A[k * 4 + 2] = o[2] * 255; A[k * 4 + 3] = 255; }
    const map = canvas(N, N, x => x.putImageData(new ImageData(A, N, N), 0, 0), { repeat: true });
    const nrm = canvas(N, N, x => { const d = x.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, dx = (H[j * N + (i + 1) % N] - H[j * N + (i + N - 1) % N]) * strength, dy = (H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i]) * strength, l = Math.hypot(dx, dy, 1); d.data.set([(-dx / l * .5 + .5) * 255, (dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], k * 4); } x.putImageData(d, 0, 0); }, { srgb: false, repeat: true });
    return { map, nrm };
  });
}
const fr = v => v - Math.floor(v);
const KINDS = {
  metal: (u, v, k, o, n, m) => { const e = Math.min(fr(u * 2), fr(v), 1 - fr(u * 2), 1 - fr(v)); const s = e < 0.006 ? 0.45 : 1; const c = (0.72 + (n - .5) * 0.5 + (m - .5) * .2) * s; o[0] = o[1] = o[2] = c; o[3] = n * .3 + (e < .006 ? 0 : .5); },
  brushed: (u, v, k, o, n, m) => { const c = 0.8 + (m - .5) * .3 + Math.sin(v * 900 + n * 20) * .03; o[0] = o[1] = o[2] = c; o[3] = m * .1; },
  rust: (u, v, k, o, n, m) => { const t = Math.min(1, Math.max(0, (n - .45) * 5)); o[0] = .7 + t * .25; o[1] = .7 - t * .15; o[2] = .7 - t * .35; const c = .8 + (m - .5) * .6; o[0] *= c; o[1] *= c; o[2] *= c; o[3] = t * .5 + m * .5; },
  grate: (u, v, k, o, n) => { const a = fr(u * 16) < .25 || fr(v * 8) < .12; o[0] = o[1] = o[2] = a ? .75 + (n - .5) * .4 : .12; o[3] = a ? 1 : 0; },
  diamond: (u, v, k, o, n) => { const a = fr(u * 16), b = fr(v * 16), f = ((u * 16 | 0) + (v * 16 | 0)) % 2; const p = f ? a - b : a + b - 1, q = f ? a + b - 1 : a - b; const d = Math.abs(p) < .12 && Math.abs(q) < .6 ? 1 : 0; o[0] = o[1] = o[2] = .62 + d * .12 + (n - .5) * .6; o[3] = d * .4; },
  wood: (u, v, k, o, n, m) => { const pl = Math.floor(u * 6), g = Math.sin((u * 60 + n * 14 + pl * 3.1)) * .5 + .5; const e = fr(u * 6) < .02 ? .5 : 1; const c = (.62 + g * .15 + (m - .5) * .3 + ((pl * 7) % 5) * .03) * e; o[0] = c; o[1] = c * .95; o[2] = c * .9; o[3] = g * .2 + e * .3; },
  tatami: (u, v, k, o, n, m) => { const w = Math.sin(v * 256 * 1.5) * .5 + .5, s = fr(u * 24) < .08 ? .85 : 1; const c = (.78 + w * .1 + (n - .5) * .25) * s; o[0] = c; o[1] = c; o[2] = c * .95; o[3] = w * .4; },
  concrete: (u, v, k, o, n, m) => { const c = .75 + (n - .5) * .3 + (m - .5) * .25; o[0] = o[1] = o[2] = c; o[3] = n * .5 + m * .5; },
  plaster: (u, v, k, o, n, m) => { const c = .85 + (n - .5) * .25 + (m - .5) * .1; o[0] = o[1] = o[2] = c; o[3] = m * .2; },
  rock: (u, v, k, o, n, m) => { const r = 1 - Math.abs(n * 2 - 1); const c = .45 + r * .4 + (m - .5) * .5; o[0] = o[1] = o[2] = c; o[3] = r + m * .6; },
  fabric: (u, v, k, o, n, m) => { const w = (Math.sin(u * 400) * Math.sin(v * 400)) * .05; const c = .8 + w + (n - .5) * .25; o[0] = o[1] = o[2] = c; o[3] = w * 4 + n * .3; },
  leather: (u, v, k, o, n, m) => { const c = .75 + (n - .5) * .5 + (m - .5) * .3; o[0] = o[1] = o[2] = c; o[3] = m * .6 + n * .4; },
  brick: (u, v, k, o, n, m) => { const row = Math.floor(v * 16), a = fr(u * 6 + row * .5), b = fr(v * 16), mo = a < .05 || b < .12; const id = fr(Math.sin(row * 12.9 + Math.floor(u * 6 + row * .5) * 78.2) * 437.5); const c = mo ? .9 : .55 + id * .3 + (m - .5) * .3; o[0] = c; o[1] = mo ? c : c * .85; o[2] = mo ? c : c * .8; o[3] = mo ? 0 : .8 + m * .2; },
  tile: (u, v, k, o, n) => { const e = fr(u * 4) < .02 || fr(v * 4) < .02; o[0] = o[1] = o[2] = e ? .5 : .85 + (n - .5) * .15; o[3] = e ? 0 : 1; },
  facade: (u, v, k, o, n, m) => { const a = fr(u * 4), b = fr(v * 4), w = a > .18 && a < .82 && b > .2 && b < .8; const id = fr(Math.sin(Math.floor(u * 4) * 12.9 + Math.floor(v * 4) * 78.2) * 437.5); if (w) { const c = .18 + id * .25 + b * .15; o[0] = c * .9; o[1] = c; o[2] = c; o[3] = 0; } else { o[0] = o[1] = o[2] = .8 + (n - .5) * .3; o[3] = 1; } },
  glassf: (u, v, k, o, n) => { const a = fr(u * 8), b = fr(v * 4), w = a > .06 && b > .15; const id = fr(Math.sin(Math.floor(u * 8) * 12.9 + Math.floor(v * 4) * 78.2) * 437.5); const c = w ? .35 + id * .2 + (n - .5) * .5 : .7; o[0] = c * .9; o[1] = c; o[2] = c * 1.05; o[3] = w ? 0 : 1; },
  organic: (u, v, k, o, n, m) => { const r = Math.abs(Math.sin(n * 30)); const c = .5 + r * .4; o[0] = c; o[1] = c * .9; o[2] = c * .9; o[3] = r * .6 + m * .3; },
  corr: (u, v, k, o, n) => { const w = Math.sin(u * Math.PI * 24); o[0] = o[1] = o[2] = .7 + w * .1 + (n - .5) * .4; o[3] = w; },
};
// id -> [kind, colour, rough, metal, metres per tile]
const LIB = [
  [/grate/, 'grate', '#6a7075', .5, .6, 1], [/diamond/, 'diamond', '#70767a', .45, .6, 1], [/rust/, 'rust', '#7a6a60', .75, .3, 2], [/corrugated/, 'corr', '#777', .5, .5, 2],
  [/chrome|mirror/, 'brushed', '#c8ccd0', .15, 1, 2], [/brass/, 'brushed', '#b09050', .35, .9, 1], [/copper/, 'brushed', '#b07048', .35, .9, 1],
  [/metal_brushed/, 'brushed', '#9a9ea2', .35, .8, 2], [/metal_dark/, 'metal', '#3c4044', .5, .5, 2], [/metal/, 'metal', '#6c7478', .55, .3, 2],
  [/wood_dark/, 'wood', '#4a3020', .55, 0, 1.5], [/wood_light/, 'wood', '#b08a5c', .6, 0, 1.5], [/wood/, 'wood', '#7a5434', .55, 0, 1.5], [/tatami/, 'tatami', '#b8ae78', .8, 0, 1],
  [/paper/, 'plaster', '#e8dcc0', .9, 0, 1], [/leather_red/, 'leather', '#6a1a14', .45, 0, 1], [/leather/, 'leather', '#2a2624', .5, 0, 1],
  [/fabric_dark/, 'fabric', '#3a3a3c', .95, 0, 1], [/fabric|curtain|carpet/, 'fabric', '#8a8478', .95, 0, 1],
  [/facade_glass/, 'glassf', '#8a9a98', .3, .3, 12], [/facade_brick/, 'facade', '#8a6a58', .8, 0, 12], [/facade/, 'facade', '#9a9c94', .7, 0, 12],
  [/brick/, 'brick', '#8a5a48', .85, 0, 1.5], [/asphalt|roof/, 'concrete', '#4a4c4c', .9, 0, 3], [/concrete_dark/, 'concrete', '#55585a', .85, 0, 3], [/concrete|pavement/, 'concrete', '#8c8c88', .85, 0, 3],
  [/scorched/, 'rock', '#4a403a', .9, 0, 6], [/rock|dirt/, 'rock', '#6a625a', .9, 0, 5], [/organic|flesh/, 'organic', '#7a4a50', .4, 0, 2],
  [/stone_tile/, 'tile', '#8a8480', .6, 0, 3], [/granite/, 'concrete', '#6a6460', .5, 0, 2], [/tile|marble|terrazzo/, 'tile', '#b0aca4', .3, 0, 2], [/rubber/, 'plaster', '#222', .7, 0, 1], [/plastic|linoleum/, 'plaster', '#999', .4, 0, 1], [/foliage/, 'rock', '#3a5a30', .8, 0, 1],
  [/./, 'plaster', '#a8a498', .85, 0, 2],
];
export function fallbackMaterial(id, u = {}) {
  return once('m' + id + JSON.stringify(u), () => {
    if (/glass$|glass_dirty/.test(id) && !/facade/.test(id)) return new THREE.MeshStandardMaterial({ color: u.tint || '#889999', roughness: .1, metalness: .5, transparent: true, opacity: .25, depthWrite: false });
    if (id === 'emissive' || id === 'screen') return new THREE.MeshBasicMaterial({ color: new THREE.Color(u.emit || u.tint || '#ffffff').multiplyScalar(u.emit_k || 1.5) });
    const [, kind, col, rough, metal, size] = LIB.find(l => l[0].test(id));
    const N = 256, n = noise(11, N, 5, 4), m = noise(12, N, 3, 32);
    const s = surface(kind, N, (a, b, k, o) => KINDS[kind](a, b, k, o, n[k], m[k]), 3);
    const rep = 1 / (size * (u.scale || 1));
    const map = s.map.clone(), nrm = s.nrm.clone(); map.repeat.set(rep, rep); nrm.repeat.set(rep, rep);
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(u.tint || col).multiplyScalar(1.35), map, normalMap: nrm, roughness: u.rough ?? rough, metalness: u.metal ?? metal });
    if (u.emit) { mat.emissive.set(u.emit); mat.emissiveIntensity = u.emit_k ?? 1; }
    if (u.double) mat.side = THREE.DoubleSide;
    mat.name = 'lib_' + id;
    return mat;
  });
}
