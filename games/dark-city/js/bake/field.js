// One loaded bake on the GPU: the probe volume and the atlas of surface patches.
import { compose, lum } from './codec.js';

const SLABS = 6;
const to8 = v => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);

export async function pixels(bytes) {
  const blob = new Blob([bytes], { type: 'image/webp' });
  let img;
  if (typeof createImageBitmap === 'function') img = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  else { img = new Image(); const u = URL.createObjectURL(blob); img.src = u; try { await img.decode(); } finally { URL.revokeObjectURL(u); } }
  const w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  img.close?.();
  const d = x.getImageData(0, 0, w, h).data; c.width = c.height = 0;
  return { w, h, d };
}

export async function loadSurface(pk, i) {
  const p = i + '.', V = pk.v, names = ['se', 'sd', 'sa', 'sv', 'sw'];
  const got = await Promise.all(names.map(n => (V[p + n] ? pixels(V[p + n]) : null)));
  return { ...Object.fromEntries(names.map((n, k) => [n, got[k]])), si: V[p + 'si'], sz: V[p + 'sz'] };
}

export class Field {
  constructor(THREE, pk, states, surfs) {
    this.T = THREE; this.pk = pk; this.states = states; this.surfs = surfs || [];
    const [nx, ny, nz] = pk.grid.n; this.n = [nx, ny, nz]; this.N = nx * ny * nz;
    this.data = new Uint8Array(this.N * 4 * SLABS);
    const t = this.vol = new THREE.Data3DTexture(this.data, nx, ny, nz * SLABS);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.generateMipmaps = false;
    this.E = new Float32Array(this.N * 3); this.tmp = new Float32Array(this.N * 3); this.refE = new Float32Array(this.N * 3);
    this.cur = -1; this.atlas = null; this.corr = false; this.corrMax = 1;
    // headroom for lamps turned up in play
    let mx = 1e-3;
    for (const S of states) { mx = Math.max(mx, S.max); for (const g of S.groups) mx = Math.max(mx, g.max * Math.max(...g.tint)); }
    this.max = mx * (states.some(S => S.groups.length) ? 1.5 : 1.15);
    this.slabs = Math.max(0, ...states.map(S => Math.ceil((S.ch || 0) / 4)));
  }

  // Everything that does not follow lamp weights.
  bind(i, j = i, f = 0) {
    const A = this.states[i], B = this.states[j], D = this.data, N = this.N, mix = (a, b) => a + (b - a) * f;
    for (let k = 0; k < N; k++) {
      const o = k * 4, k3 = k * 3;
      D[o + 3] = to8(mix(A.O[k], B.O[k]));
      const s1 = N * 4 + o;
      for (let c = 0; c < 3; c++) D[s1 + c] = to8(mix(A.D[k3 + c], B.D[k3 + c]) / 3.2 + 0.5);
      D[s1 + 3] = A.sky ? to8(mix(A.sky[k], (B.sky || A.sky)[k])) : 255;
      for (let c = 0; c < 8; c++) {
        const a = c < A.ch ? A.vis[k * A.ch + c] : 255, b = c < B.ch ? B.vis[k * B.ch + c] : 255;
        D[N * 4 * (2 + (c >> 2)) + o + (c & 3)] = f ? mix(a, b) : a;
      }
      const s5 = N * 20 + o;
      for (let c = 0; c < 3; c++) D[s5 + c] = A.B ? to8(mix(A.B[k3 + c], (B.B || A.B)[k3 + c]) * 0.5 + 0.5) : 128;
      D[s5 + 3] = mix(A.pool ? A.pool[k] : 255, B.pool ? B.pool[k] : 255);
    }
    const near = f < 0.5 ? i : j;
    if (near !== this.cur) { this.cur = near; this.buildAtlas(near); const S = this.states[near]; compose(S, S.ref.map(r => [r, r, r]), this.refE); }
    this.vol.needsUpdate = true;
  }

  light(i, w, j = i, w2 = w, f = 0) {
    const E = compose(this.states[i], w, this.E), N = this.N, D = this.data;
    if (f > 0 && j !== i) { const E2 = compose(this.states[j], w2, this.tmp); for (let k = 0; k < N * 3; k++) E[k] += (E2[k] - E[k]) * f; }
    const inv = 1 / this.max;
    let avg = 0;
    for (let k = 0, o = 0; k < N * 3; k += 3, o += 4) {
      D[o] = to8(Math.sqrt(E[k] * inv)); D[o + 1] = to8(Math.sqrt(E[k + 1] * inv)); D[o + 2] = to8(Math.sqrt(E[k + 2] * inv));
      avg += E[k + 1];
    }
    this.avg = avg / N;
    // surfaces were baked at the reference weights; carry the difference over from the probes
    const R = this.refE; let diff = 0, add = 0;
    for (let k = 0; k < N * 3; k++) { const d = E[k] - R[k]; diff = Math.max(diff, Math.abs(d)); if (d > add) add = d; }
    this.corr = !!this.atlas && diff > this.max * 0.004;
    if (this.corr) {
      this.corrMax = Math.max(add, 1e-3);
      for (let k = 0, o = N * 16; k < N * 3; k += 3, o += 4) {
        const a = lum(E[k], E[k + 1], E[k + 2]), b = lum(R[k], R[k + 1], R[k + 2]);
        // scale where there is something to scale, add the rest
        const s = b > this.max * 0.01 ? Math.min(2, a / b) : 1;
        for (let c = 0; c < 3; c++) D[o + c] = to8(Math.sqrt(Math.max(0, E[k + c] - R[k + c] * s) / this.corrMax));
        D[o + 3] = to8(s / 2);
      }
    }
    this.vol.needsUpdate = true;
  }

  buildAtlas(i) {
    this.atlas?.dispose(); this.atlas = null;
    const S = this.states[i].surf, src = this.surfs[i]; if (!S || !src?.se) return;
    const W = src.se.w, H = src.se.h, [dx, dy, dz] = S.dims, cells = dx * dy * dz * 6;
    const top = Math.ceil(cells / W), bands = this.states[i].ch || this.states[i].pool ? 3 : 2, AH = top + H * bands;
    const out = new Uint8Array(W * AH * 4), n = S.n;
    for (let p = 0; p < n; p++) {
      const x = src.si[p], y = src.si[n + p], z = src.si[2 * n + p], k = src.si[3 * n + p], o = (((z * dy + y) * dx + x) * 6 + k) * 4, id = p + 1;
      out[o] = id & 255; out[o + 1] = id >> 8; out[o + 2] = src.sz[p]; out[o + 3] = src.sz[n + p];
    }
    const e = src.se.d, d = src.sd.d, a = src.sa.d, v = src.sv?.d, w = src.sw?.d, b0 = top * W * 4, b1 = b0 + W * H * 4, b2 = b1 + W * H * 4;
    for (let q = 0; q < W * H * 4; q += 4) {
      out[b0 + q] = e[q]; out[b0 + q + 1] = e[q + 1]; out[b0 + q + 2] = e[q + 2]; out[b0 + q + 3] = a[q];
      out[b1 + q] = d[q]; out[b1 + q + 1] = d[q + 1]; out[b1 + q + 2] = d[q + 2]; out[b1 + q + 3] = w && this.states[i].ch > 3 ? w[q] : 255;
      if (bands > 2) { out[b2 + q] = v ? v[q] : 255; out[b2 + q + 1] = v ? v[q + 1] : 255; out[b2 + q + 2] = v ? v[q + 2] : 255; out[b2 + q + 3] = w && this.states[i].pool ? w[q + 1] : 255; }
    }
    const TH = this.T, t = this.atlas = new TH.DataTexture(out, W, AH, TH.RGBAFormat, TH.UnsignedByteType);
    t.magFilter = t.minFilter = TH.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
    this.lay = { ...S, W, AH, top, H };
  }

  // CPU lookup with trilinear filtering.
  at(x, y, z) {
    const g = this.pk.grid, [nx, ny, nz] = this.n;
    const f = [(x - g.lo[0]) / g.cell - 0.5, (y - g.lo[1]) / g.cell - 0.5, (z - g.lo[2]) / g.cell - 0.5].map((v, a) => Math.min(this.n[a] - 1, Math.max(0, v)));
    const i0 = f.map(Math.floor), t = f.map((v, a) => v - i0[a]), i1 = i0.map((v, a) => Math.min(this.n[a] - 1, v + 1));
    const out = [];
    for (let c = 0; c < 8; c++) {
      const X = c & 1, Y = (c >> 1) & 1, Z = c >> 2;
      out.push([((Z ? i1[2] : i0[2]) * ny + (Y ? i1[1] : i0[1])) * nx + (X ? i1[0] : i0[0]), (X ? t[0] : 1 - t[0]) * (Y ? t[1] : 1 - t[1]) * (Z ? t[2] : 1 - t[2])]);
    }
    return out;
  }
  sample(x, y, z) {
    const S = this.states[Math.max(0, this.cur)], E = [0, 0, 0], d = [0, 0, 0]; let o = 0;
    for (const [k, w] of this.at(x, y, z)) { for (let c = 0; c < 3; c++) { E[c] += this.E[k * 3 + c] * w; d[c] += S.D[k * 3 + c] * w; } o += S.O[k] * w; }
    return { E, d, open: o };
  }
  vis(ch, x, y, z) {
    let v = 0; const base = this.N * 4 * (2 + (ch >> 2)) + (ch & 3);
    for (const [k, w] of this.at(x, y, z)) v += this.data[base + k * 4] * w;
    return v / 255;
  }
  pool(x, y, z) {
    let v = 0; const base = this.N * 20 + 3;
    for (const [k, w] of this.at(x, y, z)) v += this.data[base + k * 4] * w;
    return v / 255;
  }
  dispose() { this.vol.dispose(); this.atlas?.dispose(); this.atlas = null; }
}
