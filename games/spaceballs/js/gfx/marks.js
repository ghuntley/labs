// Markings for a spaceship farce: stencils, hazard paint, labels, blast scars and grime.
// They are painted once into a shared atlas; lettering of your own goes into an atlas kept per set.
import * as THREE from './three.js';
import { patch, settings, loadLayers } from './materials.js';
import { font, loadFonts } from './fonts.js';
import { rng } from '../core/util.js';

// ------------------------------------------------------------------ noise for wearing paint
let NZ = null, RK = null; const NN = 256;
function noise() {
  if (NZ) return NZ;
  const r = rng(77); NZ = new Float32Array(NN * NN);
  for (const [cells, amp] of [[8, 0.4], [16, 0.28], [32, 0.2], [64, 0.12]]) {
    const g = Float32Array.from({ length: cells * cells }, r);
    for (let y = 0; y < NN; y++) for (let x = 0; x < NN; x++) {
      const fx = x / NN * cells, fy = y / NN * cells, i = fx | 0, j = fy | 0; let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const at = (a, b) => g[(b % cells) * cells + (a % cells)];
      NZ[y * NN + x] += amp * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
    }
  }
  for (let i = 0; i < NZ.length; i++) NZ[i] = NZ[i] * 0.85 + r() * 0.15;
  // rank-normalised copy, so that a threshold is the share of paint lost
  const order = Uint32Array.from(NZ.keys()).sort((a, b) => NZ[a] - NZ[b]); RK = new Float32Array(NN * NN); order.forEach((k, i) => { RK[k] = i / order.length; });
  return NZ;
}
const nz = (x, y) => NZ[((y | 0) & 255) * NN + ((x | 0) & 255)];

// Chip away at whatever was painted in a cell.
function wear(c, x, y, w, h, k = 0.5, seed = 0) {
  noise(); const im = c.getImageData(x, y, w, h), d = im.data, s = 256 / Math.max(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = (j * w + i) * 4 + 3; if (!d[o]) continue;
    const n = RK[(((j * s * 2 + seed * 91) | 0) & 255) * NN + (((i * s * 2 + seed * 37) | 0) & 255)], t = k * 0.22;
    d[o] *= Math.min(1, Math.max(0, (n - t) * 25)) * (0.86 + n * 0.14);
  }
  c.putImageData(im, x, y);
}
// Fill a cell from a function of (u, v) in -1..1 returning alpha, or [r,g,b,a].
function field(c, x, y, w, h, f, rgb = [0, 0, 0]) {
  noise(); const im = c.createImageData(w, h), d = im.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = (i + 0.5) / w * 2 - 1, v = (j + 0.5) / h * 2 - 1, o = (j * w + i) * 4, a = f(u, v, i * 256 / w, j * 256 / h);
    const edge = Math.min(1, (1 - Math.max(Math.abs(u), Math.abs(v))) * 12);
    if (typeof a === 'number') { d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = Math.max(0, Math.min(1, a)) * edge * 255; }
    else { d[o] = a[0]; d[o + 1] = a[1]; d[o + 2] = a[2]; d[o + 3] = Math.max(0, Math.min(1, a[3])) * edge * 255; }
  }
  c.putImageData(im, x, y);
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function fit(c, lines, cx, cy, w, h, face, fill) {
  lines = [].concat(lines); let s = h / lines.length * (lines.length > 1 ? 0.86 : 1.05); c.font = font(face, s);
  const wide = Math.max(...lines.map(l => c.measureText(l).width)); if (wide > w) { s *= w / wide; c.font = font(face, s); }
  c.fillStyle = fill; c.textAlign = 'center'; c.textBaseline = 'middle';
  lines.forEach((l, i) => c.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * s * 1.15));
}
const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const rrect = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };

function stripes(c, S, a, b, n = 6) {
  c.save(); c.beginPath(); c.rect(S * 0.02, S * 0.02, S * 0.96, S * 0.96); c.clip();
  c.fillStyle = b; c.fillRect(0, 0, S, S); c.fillStyle = a; const w = S / n;
  for (let i = -n; i < n * 2; i += 2) { poly(c, [[i * w, S], [(i + 1) * w, S], [(i + 1) * w + S, 0], [i * w + S, 0]]); c.fill(); }
  c.restore();
}
function triangle(c, S, glyph) {
  poly(c, [[S / 2, S * 0.1], [S * 0.93, S * 0.86], [S * 0.07, S * 0.86]]); c.lineJoin = 'round'; c.lineWidth = S * 0.07; c.strokeStyle = '#141414'; c.stroke(); c.fillStyle = '#e8b818'; c.fill();
  c.fillStyle = c.strokeStyle = '#141414'; glyph(c, S / 2, S * 0.6, S * 0.17);
}
function plate(c, S, head, hc, body) {
  rrect(c, S * 0.06, S * 0.2, S * 0.88, S * 0.6, S * 0.03); c.fillStyle = '#e6e2d6'; c.fill(); c.lineWidth = S * 0.015; c.strokeStyle = '#222'; c.stroke();
  c.fillStyle = hc; c.fillRect(S * 0.09, S * 0.23, S * 0.82, S * 0.18); fit(c, head, S / 2, S * 0.325, S * 0.74, S * 0.16, 'condensed', '#fff');
  fit(c, body, S / 2, S * 0.6, S * 0.76, S * 0.32, 'condensed', '#1a1a1a');
}

// name: { paint(c,S) | px(u,v,i,j) | text, dark: shade floor for marks that only darken, tint: default colour, rough, wear, ar: height/width, up: keep upright }
export const MARKS = {
  // scars and dirt
  blast: { dark: 0.12, px: (u, v, i, j) => { const r = Math.hypot(u, v), a = Math.atan2(v, u), ray = nz(a * 40 + 128, 20) * 0.7 + nz(a * 80 + 300, 90) * 0.5, n = nz(i, j); return sm(1, 0.15, r / (0.45 + ray * 0.75) + (n - 0.5) * 0.7) * 1.1 + sm(0.3, 0.1, r); } },
  bolt: { dark: 0.1, px: (u, v, i, j) => { const r = Math.hypot(u, v), a = Math.atan2(v, u), n = nz(i + 50, j); return sm(0.95, 0.2, r / (0.6 + nz(a * 60 + 200, 140) * 0.6) + (n - 0.5) * 0.5) + sm(0.25, 0.15, r); } },
  soot: { dark: 0.2, up: 1, px: (u, v, i, j) => { const w = 0.25 + (1 - v) * 0.35, n = nz(i * 1.5, j * 0.5); return sm(1, 0, Math.abs(u) / w + (n - 0.5)) * sm(-1, 0.3, v) * sm(1, 0.7, v); } },
  skid: { dark: 0.18, ar: 4, up: 1, px: (u, v, i, j) => { const lane = Math.min(Math.abs(u - 0.5), Math.abs(u + 0.5)), n = nz(i * 3, j * 0.15); return sm(0.24, 0.16, lane) * (0.5 + n) * sm(1, 0.5, Math.abs(v)) * (0.8 + 0.2 * Math.sin(u * 60)); } },
  smear: { dark: 0.35, px: (u, v, i, j) => { const n = nz(i * 0.4, j * 2.5); return sm(1, 0.2, Math.hypot(u, v * 1.6) + (n - 0.5) * 1.2) * 0.9; } },
  leak: { dark: 0.3, up: 1, rgb: [120, 70, 30], px: (u, v, i, j) => { const col = nz(i * 0.8, 33), len = sm(0.45, 0.7, col) * 1.8 - 0.9; return Math.max(sm(0.25, 0, Math.abs(v + 0.8)) * sm(0.9, 0.5, Math.abs(u)) * 0.8, sm(len, len - 0.5, v) * sm(-0.95, -0.8, v) * sm(0.5, 0.62, col) * sm(0.95, 0.6, Math.abs(u))); } },
  ruststain: { dark: 0.45, rgb: [160, 80, 30], px: (u, v, i, j) => sm(0.9, 0.2, Math.hypot(u, v) + (nz(i * 1.3 + 9, j * 1.3) - 0.5) * 1.6) },
  tread: { dark: 0.4, ar: 3, up: 1, px: (u, v, i, j) => { const lane = Math.abs(Math.abs(u) - 0.5), ch = ((v * 18 + lane * 8) % 1 + 1) % 1; return sm(0.3, 0.26, lane) * (ch < 0.55 ? 1 : 0.3) * (0.4 + nz(i, j)) * sm(1, 0.7, Math.abs(v)); } },
  footprints: { dark: 0.35, ar: 2.5, up: 1, paint: (c, S) => { c.fillStyle = '#000'; for (let k = 0; k < 6; k++) { const x = S * (k % 2 ? 0.62 : 0.38), y = S * (0.1 + k * 0.155); c.beginPath(); c.ellipse(x, y, S * 0.09, S * 0.045, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(x, y + S * 0.065, S * 0.07, S * 0.025, 0, 0, 7); c.fill(); } }, wear: 0.6 },
  coffee: { dark: 0.45, rgb: [120, 70, 30], px: (u, v, i, j) => { const r = Math.hypot(u, v) + (nz(i, j) - 0.5) * 0.08; return sm(0.06, 0, Math.abs(r - 0.7)) * sm(0.3, 0.5, nz(i + 100, j)) + sm(0.7, 0.6, r) * 0.15; } },
  jam: { rough: 0.15, wet: 0.6, rgb: [150, 12, 40], px: (u, v, i, j) => { const r = Math.hypot(u, v), a = Math.atan2(v, u), e = 0.42 + (nz(a * 12 + 100, 60) - 0.5) * 0.9 + Math.max(0, nz(a * 25 + 400, 10) - 0.55) * 2.2, n = nz(i * 2, j * 2), hl = sm(0.6, 0.7, nz(i * 1.5 + 40, j * 1.5)) * 0.5, k = 0.55 + n * 0.7; return [120 * k + hl * 120, 10 * k + hl * 80, 34 * k + hl * 90, sm(e, e - 0.03, r) + (n > 0.68 && r < 0.9 ? 1 : 0)]; } },
  sanddrift: { rough: 0.95, px: (u, v, i, j) => { const n = nz(i, j + 70), rip = 0.92 + 0.08 * Math.sin(v * 30 + n * 12); return [200 * rip, 165 * rip, 135 * rip, sm(1, 0.3, Math.hypot(u, v) + (n - 0.5) * 1.1)]; } },

  // paint on the deck and hull; white marks take a tint
  stripes: { paint: (c, S) => stripes(c, S, '#e0a818', '#161616'), wear: 0.5, rough: 0.6, up: 1 },
  stripesRed: { paint: (c, S) => stripes(c, S, '#c02020', '#e8e4dc'), wear: 0.5, rough: 0.6, up: 1 },
  line: { tint: 0xe0b020, ar: 0.12, up: 1, paint: (c, S) => { c.fillStyle = '#fff'; c.fillRect(0, S * 0.1, S, S * 0.8); }, wear: 0.5 },
  dashes: { tint: 0xe8e4dc, ar: 0.12, up: 1, paint: (c, S) => { c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) c.fillRect(S * (i * 0.25 + 0.03), S * 0.1, S * 0.17, S * 0.8); }, wear: 0.5 },
  arrow: { tint: 0xe8e4dc, up: 1, paint: (c, S) => { c.fillStyle = '#fff'; poly(c, [[0.5, 0.08], [0.88, 0.48], [0.64, 0.48], [0.64, 0.92], [0.36, 0.92], [0.36, 0.48], [0.12, 0.48]].map(([x, y]) => [x * S, y * S])); c.fill(); }, wear: 0.5 },
  chevrons: { tint: 0xe0b020, up: 1, paint: (c, S) => { c.strokeStyle = '#fff'; c.lineWidth = S * 0.11; for (let i = 0; i < 3; i++) { const y = S * (0.14 + i * 0.27); c.beginPath(); c.moveTo(S * 0.15, y + S * 0.2); c.lineTo(S / 2, y); c.lineTo(S * 0.85, y + S * 0.2); c.stroke(); } }, wear: 0.5 },
  pad: { tint: 0xe0b020, up: 1, paint: (c, S) => { c.strokeStyle = '#fff'; c.lineWidth = S * 0.05; c.beginPath(); c.arc(S / 2, S / 2, S * 0.44, 0, 7); c.stroke(); c.lineWidth = S * 0.02; c.beginPath(); c.arc(S / 2, S / 2, S * 0.36, 0, 7); c.stroke(); for (let i = 0; i < 4; i++) { c.save(); c.translate(S / 2, S / 2); c.rotate(i * Math.PI / 2); c.fillStyle = '#fff'; c.fillRect(-S * 0.02, S * 0.2, S * 0.04, S * 0.14); c.restore(); } fit(c, 'H', S / 2, S / 2, S * 0.3, S * 0.36, 'stencil', '#fff'); }, wear: 0.5 },
  box: { tint: 0xe0b020, up: 1, paint: (c, S) => { c.strokeStyle = '#fff'; c.lineWidth = S * 0.05; for (const [x, y, a, b] of [[0.06, 0.06, 1, 1], [0.94, 0.06, -1, 1], [0.06, 0.94, 1, -1], [0.94, 0.94, -1, -1]]) { c.beginPath(); c.moveTo((x + a * 0.25) * S, y * S); c.lineTo(x * S, y * S); c.lineTo(x * S, (y + b * 0.25) * S); c.stroke(); } }, wear: 0.4 },
  cross: { tint: 0xc02020, paint: (c, S) => { c.strokeStyle = '#fff'; c.lineWidth = S * 0.12; c.beginPath(); c.moveTo(S * 0.15, S * 0.15); c.lineTo(S * 0.85, S * 0.85); c.moveTo(S * 0.85, S * 0.15); c.lineTo(S * 0.15, S * 0.85); c.stroke(); }, wear: 0.5 },
  emblem: { tint: 0xd8d8d8, up: 1, paint: (c, S) => { // an invented imperial roundel: a ringed ball between swept wings
    c.fillStyle = c.strokeStyle = '#fff'; c.beginPath(); c.arc(S / 2, S / 2, S * 0.15, 0, 7); c.fill(); c.lineWidth = S * 0.035; c.beginPath(); c.ellipse(S / 2, S / 2, S * 0.27, S * 0.08, -0.35, 0, 7); c.stroke();
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const y = S * (0.36 + i * 0.11); poly(c, [[S / 2 + s * S * 0.3, y], [S / 2 + s * S * (0.48 - i * 0.05), y - S * 0.12], [S / 2 + s * S * (0.46 - i * 0.05), y - S * 0.05], [S / 2 + s * S * 0.3, y + S * 0.07]]); c.fill(); } }, wear: 0.4 },

  // stencils
  nostep: { tint: 0xc82828, up: 1, ar: 0.5, text: ['NO STEP'], wear: 0.5 },
  caution: { tint: 0xe0b020, up: 1, ar: 0.5, text: ['CAUTION'], wear: 0.5 },
  keepclear: { tint: 0xe0b020, up: 1, ar: 0.7, text: ['KEEP', 'CLEAR'], wear: 0.5 },
  thiswayup: { tint: 0x202020, up: 1, ar: 0.7, text: ['THIS WAY', 'UP (ISH)'], wear: 0.4 },
  fragile: { tint: 0xc82828, up: 1, ar: 0.5, text: ['FRAGILE'], wear: 0.4 },
  rescue: { tint: 0xe0b020, up: 1, ar: 0.7, text: ['RESCUE', '(EXTRA FEE)'], wear: 0.4 },
  exhaust: { tint: 0xc82828, up: 1, ar: 0.7, text: ['HOT', 'EXHAUST'], wear: 0.5 },
  number: { tint: 0xe8e4dc, up: 1, ar: 0.6, text: ['87'], wear: 0.5 },

  // warning signs and labels
  danger: { up: 1, paint: (c, S) => triangle(c, S, (c, x, y, r) => { c.fillRect(x - r * 0.16, y - r * 1.3, r * 0.32, r * 1.4); c.beginPath(); c.arc(x, y + r * 0.6, r * 0.2, 0, 7); c.fill(); }), wear: 0.2, rough: 0.5 },
  voltage: { up: 1, paint: (c, S) => triangle(c, S, (c, x, y, r) => { poly(c, [[0.3, -1.4], [-0.6, 0.1], [-0.05, 0.1], [-0.3, 1.1], [0.6, -0.3], [0.05, -0.3]].map(([a, b]) => [x + a * r, y + b * r])); c.fill(); }), wear: 0.2, rough: 0.5 },
  radiation: { up: 1, paint: (c, S) => triangle(c, S, (c, x, y, r) => { c.beginPath(); c.arc(x, y, r * 0.2, 0, 7); c.fill(); for (let i = 0; i < 3; i++) { const a = i * 2.094 - 0.52 + Math.PI / 2; c.beginPath(); c.arc(x, y, r, a, a + 1.05); c.arc(x, y, r * 0.35, a + 1.05, a, true); c.fill(); } }), wear: 0.2, rough: 0.5 },
  hot: { up: 1, paint: (c, S) => triangle(c, S, (c, x, y, r) => { c.lineWidth = r * 0.2; for (const o of [-0.5, 0, 0.5]) { c.beginPath(); for (let t = 0; t <= 1; t += 0.1) c.lineTo(x + (o + Math.sin(t * 9) * 0.12) * r, y + (0.4 - t * 1.4) * r); c.stroke(); } c.fillRect(x - r * 0.8, y + r * 0.6, r * 1.6, r * 0.2); }), wear: 0.2, rough: 0.5 },
  label: { up: 1, paint: (c, S) => plate(c, S, 'WARNING', '#c02020', ['CONTAINS', 'SPACE']), wear: 0.15, rough: 0.4 },
  notice: { up: 1, paint: (c, S) => plate(c, S, 'NOTICE', '#2050a0', ['EMPLOYEES MUST', 'GLOAT QUIETLY']), wear: 0.15, rough: 0.4 },
  warranty: { up: 1, paint: (c, S) => plate(c, S, 'WARRANTY VOID', '#303030', ['IF USED FOR', 'EVIL OR GOOD']), wear: 0.15, rough: 0.4 },
  airlock: { up: 1, paint: (c, S) => plate(c, S, 'AIRLOCK', '#c06010', ['HOLD BREATH', 'BEFORE OPENING']), wear: 0.15, rough: 0.4 },
  barcode: { up: 1, paint: (c, S, r) => { c.fillStyle = '#eee'; c.fillRect(S * 0.1, S * 0.3, S * 0.8, S * 0.4); c.fillStyle = '#111'; for (let x = S * 0.15; x < S * 0.84;) { const w = S * (0.006 + r() * 0.02); c.fillRect(x, S * 0.34, w, S * 0.24); x += w + S * (0.006 + r() * 0.015); } fit(c, '0 12345 67890', S / 2, S * 0.64, S * 0.6, S * 0.08, 'condensed', '#111'); }, wear: 0.1, rough: 0.5 },
  serial: { up: 1, paint: (c, S, r) => { rrect(c, S * 0.08, S * 0.28, S * 0.84, S * 0.44, S * 0.03); c.fillStyle = '#a8acb0'; c.fill(); c.fillStyle = '#555'; for (const [x, y] of [[0.13, 0.33], [0.87, 0.33], [0.13, 0.67], [0.87, 0.67]]) { c.beginPath(); c.arc(x * S, y * S, S * 0.018, 0, 7); c.fill(); } fit(c, 'PROPERTY OF THE FLEET', S / 2, S * 0.37, S * 0.64, S * 0.09, 'condensed', '#222'); c.fillStyle = '#333'; for (let i = 0; i < 5; i++) c.fillRect(S * 0.18, S * (0.45 + i * 0.045), S * (0.3 + r() * 0.34), S * 0.02); }, wear: 0.2, rough: 0.35 },
  tape: { paint: (c, S) => { c.translate(S / 2, S / 2); for (const a of [0.6, -0.5]) { c.save(); c.rotate(a); c.fillStyle = '#9a9c9e'; c.fillRect(-S * 0.42, -S * 0.08, S * 0.84, S * 0.16); c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 20; i++) c.fillRect(-S * 0.42 + i * S * 0.042, -S * 0.08, 1.5, S * 0.16); c.restore(); } }, rough: 0.6 },
  hatch: { up: 1, paint: (c, S) => { rrect(c, S * 0.08, S * 0.08, S * 0.84, S * 0.84, S * 0.08); c.lineWidth = S * 0.03; c.strokeStyle = '#111'; c.stroke(); c.fillStyle = 'rgba(120,124,130,.5)'; c.fill(); c.fillStyle = '#222'; for (const [x, y] of [[0.17, 0.17], [0.83, 0.17], [0.17, 0.83], [0.83, 0.83]]) { c.beginPath(); c.arc(x * S, y * S, S * 0.03, 0, 7); c.fill(); } c.fillRect(S * 0.38, S * 0.7, S * 0.24, S * 0.06); }, rough: 0.5 },
  grille: { up: 1, paint: (c, S) => { c.fillStyle = '#555a60'; c.fillRect(S * 0.08, S * 0.2, S * 0.84, S * 0.6); for (let i = 0; i < 7; i++) { const y = S * (0.25 + i * 0.075); c.fillStyle = '#0c0c0e'; c.fillRect(S * 0.13, y, S * 0.74, S * 0.045); c.fillStyle = '#8a8e94'; c.fillRect(S * 0.13, y + S * 0.045, S * 0.74, S * 0.012); } }, rough: 0.5 },
};
export const MARK_NAMES = Object.keys(MARKS);
const MARK_ALIAS = { hazard2: 'stripes', hazardStripes: 'stripes', hazardstripes: 'stripes', warning: 'danger', electric: 'voltage', burn: 'blast', blaster: 'bolt', laser: 'bolt', rust: 'ruststain', skidmarks: 'skid', tire: 'tread', tyre: 'tread', tracks: 'tread', landing: 'pad', helipad: 'pad', chevron: 'chevrons', logo: 'emblem', insignia: 'emblem', steps: 'footprints', vent: 'grille', sticker: 'label', splat: 'jam', sand: 'sanddrift' };
export const markName = k => (Object.hasOwn(MARKS, k) ? k : Object.hasOwn(MARK_ALIAS, k) ? MARK_ALIAS[k] : null);

// ------------------------------------------------------------------ atlas
const COLS = 8;
let atlas = null;
function sharedAtlas() {
  return (atlas ||= (async () => {
    await loadFonts(['stencil', 'condensed']);
    const S = settings.detail ? 256 : 128, rows = Math.ceil(MARK_NAMES.length / COLS), H = 2 ** Math.ceil(Math.log2(rows * S));
    const cv = document.createElement('canvas'); cv.width = COLS * S; cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true }), cells = {};
    MARK_NAMES.forEach((k, n) => {
      const M = MARKS[k], x = (n % COLS) * S, y = Math.floor(n / COLS) * S;
      if (M.px) field(c, x, y, S, S, M.px, M.rgb);
      else {
        // squashed marks are painted in their own proportions
        const ar = M.ar || 1, w = ar > 1 ? S / ar : S, h = ar < 1 ? S * ar : S;
        c.save(); c.beginPath(); c.rect(x, y, S, S); c.clip(); c.translate(x, y);
        if (M.text) {
          c.scale(S / w, S / h); fit(c, M.text, w / 2, h / 2, w * 0.92, h * 0.95, 'stencil', '#fff');
        } else M.paint(c, S, rng(n * 31 + 5));
        c.restore();
        if (M.wear) wear(c, x, y, S, S, M.wear, n);
      }
      cells[k] = [(x + 1) / cv.width, 1 - (y + S - 1) / H, (x + S - 1) / cv.width, 1 - (y + 1) / H];
    });
    return { tex: canvasTex(cv), cells };
  })());
}
function canvasTex(cv) { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// ------------------------------------------------------------------ geometry and shading
// A mark lies in the plane spanned by `ax` (right) and `ay` (up) around its centre.
function geometry(list, cells) {
  const P = [], N = [], T = [], C = [], K = [], I = [];
  for (const d of list) {
    const [u0, v0, u1, v1] = cells[d.k], base = P.length / 3, seg = d.ground ? 6 : 1;
    const { c, ax, ay, n } = d;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const a = i / seg, b = j / seg, lx = (a - 0.5) * d.w, ly = (b - 0.5) * d.h;
      const x = c[0] + ax[0] * lx + ay[0] * ly, z = c[2] + ax[2] * lx + ay[2] * ly;
      const y = d.ground ? d.ground(x, z) + 0.03 : c[1] + ax[1] * lx + ay[1] * ly;
      P.push(x + n[0] * 0.012, y + n[1] * 0.012, z + n[2] * 0.012); N.push(n[0], n[1], n[2]);
      T.push(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b); C.push(d.col.r, d.col.g, d.col.b, d.a); K.push(d.rough, d.wet, d.glow, d.far);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; I.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I);
  return g;
}
const OVER = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };

function meshes(list, tex, cells) {
  const out = [], dark = list.filter(d => d.dark), lit = list.filter(d => !d.dark);
  const add = (l, mat, order) => { const m = new THREE.Mesh(geometry(l, cells), mat); m.renderOrder = order; m.userData.own = m.userData.ownMat = true; out.push(m); return m; };
  if (dark.length) add(dark, new THREE.ShaderMaterial({
    ...OVER, vertexColors: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { map: { value: tex } },
    vertexShader: 'attribute vec4 aK; varying vec2 vUv; varying vec3 vK; varying float vD; varying float vF; void main(){ vUv=uv; vK=vec3(color.r,color.a,1.); vF=aK.w; vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vK; varying float vD; varying float vF;
      void main(){ vec4 t=texture2D(map,vUv); float a=clamp(t.a*1.3,0.,1.)*vK.y*(1.-smoothstep(vF*.65,vF,vD));
        float m=max(t.r,max(t.g,t.b)); vec3 hue=m>.01?t.rgb/m:vec3(1.);
        gl_FragColor=vec4(mix(vec3(1.),mix(vec3(1.),hue,.6)*vK.x,a),1.); }`,
  }), 1);
  if (lit.length) {
    const mat = patch(new THREE.MeshStandardMaterial({ ...OVER, map: tex, vertexColors: true, roughness: 1 }), 'mark', {
      bare: true, raw: true,
      vhead: '\nattribute vec4 aK; varying vec4 vK;', vbegin: 'vK = aK;', fhead: '\nvarying vec4 vK; uniform float uGlow;',
      map: `vec4 dc = texture2D(map, vMapUv);
        diffuseColor = vec4(dc.rgb * vColor.rgb * .9, saturate(dc.a * 1.1) * vAO);
        diffuseColor.a *= 1. - smoothstep(vK.w * .65, vK.w, length(vViewPosition));
        if (diffuseColor.a < .01) discard;`,
      rough: 'roughnessFactor = vK.x;',
      emit: 'totalEmissiveRadiance += dc.rgb * vColor.rgb * vK.z * uGlow;',
      light: 'if (vK.y < .1) reflectedLight.indirectSpecular *= .5; else reflectedLight.indirectSpecular *= 1.5;',
    });
    add(lit, mat, 2).receiveShadow = true;
  }
  return out;
}

const toC = t => (t?.isColor ? t.clone() : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t ?? 0xffffff));

// d: { k, c:[x,y,z], ax, ay, n, w, h, a, tint, glow, ground }
export async function markMeshes(list) {
  if (!list.length) return [];
  const [A] = await Promise.all([sharedAtlas(), settings.maps ? loadLayers() : null]);
  return meshes(list.map(d => {
    const M = MARKS[d.k];
    return { ...d, dark: !!M.dark, col: M.dark ? new THREE.Color(M.dark, 0, 0) : toC(d.tint ?? M.tint ?? 0xffffff), rough: M.rough ?? 0.65, wet: M.wet || 0, glow: d.glow || 0, far: d.far || Math.max(70, d.w * 30) };
  }), A.tex, A.cells);
}

// ------------------------------------------------------------------ lettering of your own
// Styles for B.stencil / B.label.
export const STYLES = {
  stencil: { face: 'stencil', fg: '#ffffff', tint: 0xe8e4dc, wear: 0.45 },
  paint: { face: 'condensed', fg: '#ffffff', tint: 0xe0b020, wear: 0.4 },
  hull: { face: 'tech', fg: '#ffffff', tint: 0x2a2c30, wear: 0.3 },
  label: { face: 'condensed', fg: '#161616', bg: '#e8e4d8', edge: '#222222', wear: 0.1, rough: 0.4 },
  warning: { face: 'condensed', fg: '#161616', bg: '#e8b818', edge: '#161616', wear: 0.15, rough: 0.45 },
  danger: { face: 'condensed', fg: '#ffffff', bg: '#b81c1c', edge: '#f0f0f0', wear: 0.15, rough: 0.45 },
  plate: { face: 'tech', fg: '#1c1c1c', bg: '#b4b8bc', edge: '#55585c', wear: 0.1, rough: 0.35 },
  brass: { face: 'royal', fg: '#2a1c08', bg: '#c8a050', edge: '#6a5020', rough: 0.3 },
  tape: { face: 'condensed', fg: '#f4f4f4', bg: '#1a1a1e', rough: 0.3 },
  readout: { face: 'terminal', fg: '#ffffff', tint: 0x60ff90, glow: 2.5 },
  lit: { face: 'tech', fg: '#ffffff', tint: 0xd0e8ff, glow: 2 },
};

// list of marks carrying `text` and `style`. Packed into one atlas, drawn in one call.
export async function labelMeshes(list) {
  if (!list.length) return [];
  const spec = list.map(d => ({ ...STYLES.stencil, ...(STYLES[d.style] || {}), ...(d.face ? { face: d.face } : {}), ...(d.bg ? { bg: d.bg } : {}), ...(d.fg ? { fg: d.fg } : {}) }));
  await loadFonts([...new Set(spec.map(s => s.face))]);
  const W = settings.detail ? 2048 : 1024, rowH = settings.detail ? 96 : 64;
  // shelf packing, identical labels shared
  const cells = {}, todo = []; let x = 0, y = 0;
  list.forEach((d, i) => {
    const s = spec[i], key = JSON.stringify([d.text, s, (d.w / d.h).toFixed(2)]); d.k = key;
    if (cells[key]) return;
    const w = Math.min(W, Math.max(32, Math.round(rowH * d.w / d.h)));
    if (x + w > W) { x = 0; y += rowH; }
    cells[key] = [x, y, w, rowH]; todo.push({ d, s, r: cells[key] }); x += w;
  });
  const H = 2 ** Math.ceil(Math.log2(Math.max(rowH, y + rowH)));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true });
  todo.forEach(({ d, s, r: [x, y, w, h] }, i) => {
    const p = 3;
    if (s.bg) { rrect(c, x + p, y + p, w - p * 2, h - p * 2, h * 0.08); c.fillStyle = s.bg; c.fill(); if (s.edge) { c.lineWidth = h * 0.04; c.strokeStyle = s.edge; rrect(c, x + h * 0.09, y + h * 0.09, w - h * 0.18, h * 0.82, h * 0.05); c.stroke(); } }
    fit(c, d.text, x + w / 2, y + h / 2, w * (s.bg ? 0.84 : 0.95), h * (s.bg ? 0.72 : 0.95), s.face, s.fg);
    if (s.wear) wear(c, x, y, w, h, d.wear ?? s.wear, i);
    cells[d.k] = [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H];
  });
  const tex = canvasTex(cv);
  const out = meshes(list.map((d, i) => { const s = spec[i]; return { ...d, col: toC(d.tint ?? (s.bg ? 0xffffff : s.tint ?? 0xffffff)), rough: s.rough ?? 0.6, wet: 0, glow: d.glow ?? s.glow ?? 0, far: d.far || Math.max(60, d.w * 40) }; }), tex, cells);
  if (out[0]) out[0].userData.tex = tex;
  return out;
}
