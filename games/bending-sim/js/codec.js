// Compact terrain tiles for keeping mirrored valleys in step with the hub.
import { W, H } from './sim.js';

export const TS = 8, TW = W / TS, TH = H / TS, NT = TW * TH, TC = TS * TS;
const PLANES = 6;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const UNB64 = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) UNB64[B64.charCodeAt(i)] = i;

export function b64(bytes, n = bytes.length) {
  let s = '';
  for (let i = 0; i < n; i += 3) {
    const v = (bytes[i] << 16) | ((i + 1 < n ? bytes[i + 1] : 0) << 8) | (i + 2 < n ? bytes[i + 2] : 0);
    s += B64[v >> 18] + B64[(v >> 12) & 63] + (i + 1 < n ? B64[(v >> 6) & 63] : '') + (i + 2 < n ? B64[v & 63] : '');
  }
  return s;
}
export function unb64(s) {
  const out = new Uint8Array(Math.floor(s.length * 3 / 4)); let o = 0, acc = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const v = UNB64[s.charCodeAt(i) & 127]; if (v < 0) return null;
    acc = ((acc << 6) | v) & 0xffff; bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
  }
  return out;
}

const q8 = v => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));
// depth: fine near zero, coarse when deep
const qDepth = d => (d < 0.02 ? 0 : Math.max(1, q8(Math.sqrt(d / 10) * 255)));
const uDepth = q => (q / 255) * (q / 255) * 10;
// 0..63 over -80..1300, finer around freezing and boiling
const qTemp = t => (t < 120 ? Math.max(0, Math.min(40, Math.round((t + 80) / 5))) : Math.min(63, 40 + Math.round((t - 120) / 52)));
const uTemp = q => (q <= 40 ? q * 5 - 80 : 120 + (q - 40) * 52);

// planes: 0 height, 1 water, 2 ice|lava, 3 mat+fire+veg, 4 temp, 5 moist+snow
export function packCell(s, i, out, o) {
  out[o] = q8(s.h[i] * 9.8);
  out[o + TC] = qDepth(s.w[i]);
  const L = s.lava[i], I = s.ice[i];
  out[o + 2 * TC] = L > 0.01 ? 128 | Math.max(1, Math.min(127, Math.round(L * 24))) : I > 0.02 ? Math.max(1, Math.min(127, Math.round(I * 24))) : 0;
  out[o + 3 * TC] = (s.mat[i] & 7) | (s.fire[i] > 0 ? 8 : 0) | (Math.min(15, Math.round(s.veg[i] * 15)) << 4);
  out[o + 4 * TC] = qTemp(s.t[i]);
  out[o + 5 * TC] = Math.min(7, Math.round(s.moist[i] * 7)) | (Math.min(7, Math.round(s.snow[i] * 5)) << 4);
}
export function packTile(s, t, out) {
  const x0 = (t % TW) * TS, y0 = ((t / TW) | 0) * TS;
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) packCell(s, (y0 + y) * W + x0 + x, out, y * TS + x);
}
export const TILE_BYTES = TC * PLANES;

// Delta + run-length coding of each plane. Token: 0nnnnnnn = n+1 zeros run; else literal follows 1nnnnnnn count.
export function encodeTile(t, raw, out, o) {
  out[o++] = t;
  for (let p = 0; p < PLANES; p++) {
    const base = p * TC; let prev = 0, k = 0;
    const d = scratch;
    for (let i = 0; i < TC; i++) { const v = raw[base + i]; const ref = i >= TS ? raw[base + i - TS] : prev; d[i] = (v - ref) & 255; prev = v; }
    while (k < TC) {
      if (d[k] === 0) { let n = 1; while (k + n < TC && d[k + n] === 0) n++; out[o++] = n - 1; k += n; }
      else { let n = 1; while (k + n < TC && (d[k + n] !== 0 || (k + n + 1 < TC && d[k + n + 1] !== 0))) n++; out[o++] = 128 | (n - 1); for (let i = 0; i < n; i++) out[o++] = d[k + i]; k += n; }
    }
  }
  return o;
}
const scratch = new Uint8Array(TC);

export function decodeTiles(bytes, fn) {
  const raw = new Uint8Array(TILE_BYTES); let o = 0;
  while (o < bytes.length) {
    const t = bytes[o++]; if (t >= NT) return;
    for (let p = 0; p < PLANES; p++) {
      const base = p * TC; let k = 0, prev = 0;
      const put = dv => { const ref = k >= TS ? raw[base + k - TS] : prev; prev = (ref + dv) & 255; raw[base + k++] = prev; };
      while (k < TC) {
        if (o >= bytes.length) return;
        const tok = bytes[o++], n = (tok & 127) + 1;
        if (k + n > TC) return;
        if (tok & 128) { if (o + n > bytes.length) return; for (let i = 0; i < n; i++) put(bytes[o++]); }
        else for (let i = 0; i < n; i++) put(0);
      }
    }
    fn(t, raw);
  }
}

// How different two packed tiles are.
export function tileDiff(a, b, off = 0) {
  let d = 0;
  for (let i = 0; i < TC; i++) {
    d += Math.abs(a[i] - b[off + i]) * 2 + Math.abs(a[TC + i] - b[off + TC + i]) * 0.5 + Math.abs(a[2 * TC + i] - b[off + 2 * TC + i]);
    if (a[3 * TC + i] !== b[off + 3 * TC + i]) d += 6;
    d += Math.abs(a[4 * TC + i] - b[off + 4 * TC + i]) * 0.4;
    if (a[5 * TC + i] !== b[off + 5 * TC + i]) d += 0.5;
  }
  return d;
}

// Pull a mirrored sim toward authoritative cells. hard=true snaps everything.
export function applyTile(s, t, raw, hard) {
  const x0 = (t % TW) * TS, y0 = ((t / TW) | 0) * TS;
  let worst = 0;
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const k = y * TS + x, i = (y0 + y) * W + x0 + x;
    const h = raw[k] / 9.8, w = uDepth(raw[TC + k]), il = raw[2 * TC + k], mv = raw[3 * TC + k], T = uTemp(raw[4 * TC + k]), ms = raw[5 * TC + k];
    const dh = h - s.h[i];
    if (Math.abs(dh) > worst) worst = Math.abs(dh);
    if (hard ? Math.abs(dh) > 0.06 : Math.abs(dh) > 0.16) s.h[i] = h;
    const dw = w - s.w[i], tol = 0.08 + w * 0.12;
    if (hard) { if (Math.abs(dw) > 0.03 + w * 0.03) s.w[i] = w; }
    else if (Math.abs(dw) > tol * 3) s.w[i] = w;
    else if (Math.abs(dw) > tol) s.w[i] += dw * 0.6;
    const L = il & 128 ? (il & 127) / 24 : 0, I = il & 128 ? 0 : il / 24;
    if ((L > 0) !== (s.lava[i] > 0.01) || Math.abs(L - s.lava[i]) > (hard ? 0.05 : 0.2)) { s.lava[i] = L; if (L > 0) s.t[i] = Math.max(T, 700); else if (s.t[i] > 600) s.t[i] = Math.min(T, 500); }
    if ((I > 0) !== (s.ice[i] > 0.02) || Math.abs(I - s.ice[i]) > (hard ? 0.05 : 0.25)) s.ice[i] = I;
    s.mat[i] = mv & 7;
    const burning = (mv & 8) !== 0, veg = (mv >> 4) / 15;
    if (burning !== s.fire[i] > 0) { s.fire[i] = burning ? 0.8 : 0; if (burning) s.t[i] = Math.max(s.t[i], 400); else if (s.t[i] > 200 && L <= 0) s.t[i] = Math.min(T, 200); }
    if (Math.abs(veg - s.veg[i]) > 0.08) s.veg[i] = veg;
    if (!burning && Math.abs(T - s.t[i]) > (hard ? (T > 120 ? 60 : 8) : (T > 120 ? 150 : 40))) s.t[i] = T;
    const mo = (ms & 15) / 7, sn = (ms >> 4) / 5;
    if (Math.abs(mo - s.moist[i]) > 0.16) s.moist[i] = mo;
    if (Math.abs(sn - s.snow[i]) > 0.22) s.snow[i] = sn;
  }
  return worst;
}

// Chooses which tiles to send next: most changed and longest unsent first.
export class TileStream {
  constructor(sim) {
    this.sim = sim; this.sent = new Uint8Array(NT * TILE_BYTES); this.age = new Float32Array(NT).fill(1e6);
    this.raw = new Uint8Array(TILE_BYTES); this.buf = new Uint8Array(16384); this.cursor = 0; this.score = new Float32Array(NT);
    this.urgent = new Uint8Array(NT);
    for (let t = 0; t < NT; t++) { packTile(sim, t, this.raw); this.sent.set(this.raw, t * TILE_BYTES); }
    this.pristine = this.sent.slice();
  }
  // A newcomer has the untouched valley; resend whatever has changed since.
  refreshAll() {
    for (let t = 0; t < NT; t++) { packTile(this.sim, t, this.raw); if (tileDiff(this.raw, this.pristine, t * TILE_BYTES) > 30) this.urgent[t] = 1; }
  }
  next(budget, dt) {
    for (let t = 0; t < NT; t++) this.age[t] += dt;
    // rescore about a third of the tiles each call
    for (let n = 0; n < 56; n++) {
      const t = this.cursor; this.cursor = (this.cursor + 1) % NT;
      packTile(this.sim, t, this.raw);
      this.score[t] = tileDiff(this.raw, this.sent, t * TILE_BYTES);
    }
    const order = [];
    for (let t = 0; t < NT; t++) {
      const sc = this.score[t], pr = (this.urgent[t] ? 5000 + sc : 0) + (sc > 4 ? sc * Math.min(4, 0.5 + this.age[t]) : 0) + (this.age[t] > 12 ? 20 + Math.min(this.age[t], 100) : 0);
      if (pr > 0) order.push([pr, t]);
    }
    order.sort((a, b) => b[0] - a[0]);
    let o = 0;
    for (const [, t] of order) {
      if (o >= budget) break;
      packTile(this.sim, t, this.raw);
      o = encodeTile(t, this.raw, this.buf, o);
      this.sent.set(this.raw, t * TILE_BYTES); this.age[t] = 0; this.score[t] = 0; this.urgent[t] = 0;
    }
    return o ? b64(this.buf, o) : '';
  }
  get pending() { let n = 0; for (let t = 0; t < NT; t++) n += this.urgent[t]; return n; }
}
