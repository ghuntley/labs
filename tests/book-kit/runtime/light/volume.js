// Irradiance volumes: visibility-aware lookup, dominant lights and shaping for characters.
import { luminance, makeSample } from '../core/lighting.js';
import { clamp, smooth } from '../core/util.js';

const lum3 = (a, i = 0) => luminance(a[i], a[i + 1], a[i + 2]);

// How freely probe `i` sees an offset (in cells) from itself.
function reach(occ, i, dx, dy, dz) {
  const o = i * 6;
  const fx = occ[o + (dx >= 0 ? 0 : 1)] / 127, fy = occ[o + (dy >= 0 ? 2 : 3)] / 127, fz = occ[o + (dz >= 0 ? 4 : 5)] / 127;
  const over = Math.max(Math.abs(dx) - fx, Math.abs(dy) - fy, Math.abs(dz) - fz);
  return over <= 0.02 ? 1 : Math.max(0, 1 - (over - 0.02) / 0.2);
}

export class Volume {
  constructor(v) {
    Object.assign(this, v);
    this.max = [0, 1, 2].map(i => v.min[i] + v.step[i] * (v.dims[i] - 1));
    this.idx = new Int32Array(8); this.w = new Float32Array(8);
  }
  // Distance outside the volume's cells, 0 inside.
  outside(x, y, z) {
    let d = 0; const p = [x, y, z];
    for (let i = 0; i < 3; i++) d = Math.max(d, this.min[i] - this.step[i] / 2 - p[i], p[i] - this.max[i] - this.step[i] / 2);
    return d;
  }
  // Fills this.idx / this.w with the probes that light (x,y,z).
  locate(x, y, z) {
    const [nx, ny, nz] = this.dims, m = this.min, s = this.step;
    const gx = clamp((x - m[0]) / s[0], 0, nx - 1), gy = clamp((y - m[1]) / s[1], 0, ny - 1), gz = clamp((z - m[2]) / s[2], 0, nz - 1);
    const ix = Math.min(nx - 2, gx | 0), iy = Math.min(ny - 2, gy | 0), iz = Math.min(nz - 2, gz | 0);
    const fx = gx - ix, fy = gy - iy, fz = gz - iz;
    let sum = 0, plain = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, d = c >> 2, i = (ix + a) + nx * ((iy + b) + ny * (iz + d));
      const t = (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (d ? fz : 1 - fz);
      const w = this.occ ? (t + 1e-3) * reach(this.occ, i, fx - a, fy - b, fz - d) : t;
      this.idx[c] = i; this.w[c] = w; sum += w; plain += t;
    }
    if (sum < 1e-4) {
      for (let c = 0; c < 8; c++) { const a = c & 1, b = (c >> 1) & 1, d = c >> 2; this.w[c] = (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (d ? fz : 1 - fz); }
      sum = plain || 1;
    }
    for (let c = 0; c < 8; c++) this.w[c] /= sum;
    return this;
  }
  gather(arr, out, k = 12) {
    out.fill(0, 0, k);
    for (let c = 0; c < 8; c++) { const w = this.w[c]; if (w <= 0) continue; const o = this.idx[c] * k; for (let j = 0; j < k; j++) out[j] += arr[o + j] * w; }
    return out;
  }
  scalar(arr) { let v = 0; for (let c = 0; c < 8; c++) v += arr[this.idx[c]] * this.w[c]; return v; }
}

// Nearest point on a key light's extent.
function aim(L, x, y, z, o) {
  let px = L.pos[0], py = L.pos[1], pz = L.pos[2];
  for (const ax of [L.u, L.v]) {
    if (!ax) continue;
    const l2 = ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2 || 1, lim = L.v ? 0.6 : 1;
    const t = clamp(((x - L.pos[0]) * ax[0] + (y - L.pos[1]) * ax[1] + (z - L.pos[2]) * ax[2]) / l2, -lim, lim);
    px += ax[0] * t; py += ax[1] * t; pz += ax[2] * t;
  }
  o[0] = px; o[1] = py; o[2] = pz; return o;
}

const _i = new Float32Array(12), _d = new Float32Array(12), _p = [0, 0, 0];

// The light field of one baked variant.
export class Field {
  // o: { volumes, keys, avg, ref, gain, hasSun, outside: {sh, sun} }
  constructor(o) {
    this.volumes = o.volumes.map(v => v instanceof Volume ? v : new Volume(v));
    this.keys = o.keys || []; this.avg = o.avg || 0.5; this.ref = o.ref || 1; this.gain = 1;
    this.hasSun = !!o.hasSun; this.ambient = o.ambient || null; this.groups = {}; this.maxKeys = o.maxKeys || 3;
    this.acc = new Map();
  }
  volumeAt(x, y, z) {
    let best = null, bd = Infinity;
    for (const v of this.volumes) { const d = v.outside(x, y, z); if (d < bd) { bd = d; best = v; if (d <= 0) break; } }
    return best;
  }
  // Measured light at a point.
  sample(x, y, z, out = makeSample()) {
    const V = this.volumeAt(x, y, z), g = this.gain;
    out.keys = []; out.rim = null;
    if (!V) { out.sh.fill(0); out.sun = 1; out.sky = 1; out.spec = 1; out.level = 0; out.dir = [0, 1, 0]; return out; }
    V.locate(x, y, z);
    V.gather(V.ind, _i); V.gather(V.dir, _d);
    out.sun = this.hasSun ? V.scalar(V.sun) : 1; out.sky = V.sky ? V.scalar(V.sky) : 1;
    const sh = out.sh;
    for (let j = 0; j < 12; j++) sh[j] = _i[j];
    // dominant lights, blended across the neighbouring probes
    const used = [0, 0, 0];
    if (V.K && this.maxKeys > 0) {
      const acc = this.acc; acc.clear();
      for (let c = 0; c < 8; c++) {
        const w = V.w[c]; if (w <= 1e-3) continue;
        for (let s = 0; s < V.K; s++) { const q = V.idx[c] * V.K + s, id = V.kid[q]; if (id !== 65535) acc.set(id, (acc.get(id) || 0) + V.kval[q] * w); }
      }
      const list = [...acc].sort((a, b) => b[1] - a[1]);
      // fade the weakest kept key against the first dropped one, so keys never pop
      const floor = list[this.maxKeys]?.[1] || 0;
      for (let n = 0; n < Math.min(this.maxKeys, list.length); n++) {
        const [id, val] = list[n], L = this.keys[id]; if (!L) continue;
        const e = val - floor; if (e <= 1e-5) continue;
        aim(L, x, y, z, _p);
        let dx = _p[0] - x, dy = _p[1] - y, dz = _p[2] - z; const dist = Math.hypot(dx, dy, dz) || 1e-3; dx /= dist; dy /= dist; dz /= dist;
        if (L.beam) [dx, dy, dz] = L.beam;
        const k = L.group && this.groups[L.group] !== undefined ? this.groups[L.group] : 1;
        const col = [L.color[0] * e, L.color[1] * e, L.color[2] * e];
        for (let c = 0; c < 3; c++) used[c] += col[c] * 0.25;
        if (k > 0) out.keys.push({ id: L.id, dir: [dx, dy, dz], col: col.map(c => c * g * k), pos: [_p[0], _p[1], _p[2]], dist, soft: L.type === 'area' ? 1 : 0 });
      }
    }
    // whatever direct light the keys do not carry stays in the harmonics
    for (let c = 0; c < 3; c++) {
      const rest = _d[c] > 1e-7 ? clamp(1 - used[c] / _d[c]) : 0;
      for (let j = c; j < 12; j += 3) sh[j] = (sh[j] + _d[j] * rest) * g;
    }
    // beyond the volume, ease toward the open sky when there is one
    const far = this.ambient ? smooth(0.5, 4, V.outside(x, y, z)) : 0;
    if (far > 0) {
      for (let j = 0; j < 12; j++) sh[j] += (this.ambient[j] * g - sh[j]) * far;
      for (const k of out.keys) for (let c = 0; c < 3; c++) k.col[c] *= 1 - far;
      out.sun += (1 - out.sun) * far; out.sky += (1 - out.sky) * far;
    }
    measure(out);
    out.spec = clamp(out.level / Math.max(this.avg * g, 1e-4), 0.15, 2.5);
    return out;
  }
}

export function measure(s) {
  const sh = s.sh; let l = lum3(sh), x = lum3(sh, 3), y = lum3(sh, 6), z = lum3(sh, 9);
  for (const k of s.keys) { const e = lum3(k.col); l += e * 0.25; x += k.dir[0] * e * 0.5; y += k.dir[1] * e * 0.5; z += k.dir[2] * e * 0.5; }
  const n = Math.hypot(x, y, z);
  s.level = l; s.dir = n > 1e-6 ? [x / n, y / n, z / n] : [0, 1, 0];
  return s;
}

function ease(a, o, amount, maxSat) {
  const r = a[o], g = a[o + 1], b = a[o + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  if (hi <= 1e-6) return amount;
  const sat = 1 - Math.max(0, lo) / hi;
  return sat > maxSat ? Math.max(amount, 1 - maxSat / sat) : amount;
}

// Keeps characters readable: lifts the dark, rolls off hot light, tames casts and contrast.
// `ref` converts field units to display-referred units (1 = a normally exposed scene).
export function shape(s, T, ref = 1, sunLevel = 0) {
  const sh = s.sh;
  for (const k of s.keys) {
    const e = lum3(k.col) * ref, cap = e > T.keyMaxE ? (T.keyMaxE + (e - T.keyMaxE) * 0.2) / e : 1;
    const t = ease(k.col, 0, T.desaturate, T.maxSaturation), l = lum3(k.col);
    for (let c = 0; c < 3; c++) k.col[c] = (k.col[c] + (l - k.col[c]) * t) * cap;
  }
  const t = ease(sh, 0, T.desaturate, T.maxSaturation);
  for (let j = 0; j < 12; j += 3) { const l = lum3(sh, j); for (let c = 0; c < 3; c++) sh[j + c] += (l - sh[j + c]) * t; }
  const l0 = lum3(sh), dirLen = Math.hypot(lum3(sh, 3), lum3(sh, 6), lum3(sh, 9));
  if (l0 > 1e-7 && dirLen > T.maxContrast * l0) { const k = T.maxContrast * l0 / dirLen; for (let j = 3; j < 12; j++) sh[j] *= k; }
  measure(s);
  let lv = s.level * ref;
  if (lv > T.ceilE) {
    const k = (T.ceilE + (lv - T.ceilE) * T.ceilSlope) / lv;
    for (let j = 0; j < 12; j++) sh[j] *= k;
    for (const q of s.keys) for (let c = 0; c < 3; c++) q.col[c] *= k;
    lv *= k;
  }
  // soft floor: a smooth maximum, so dim places keep their gradation
  const fl = T.floorE * (1 - 0.75 * clamp(s.sun * (sunLevel > 0 ? 1 : 0)));
  const want = 0.5 * (lv + fl + Math.sqrt((lv - fl) ** 2 + fl * fl * 0.15)), add = (want - lv) / ref;
  if (add > 1e-6) {
    const m = lum3(sh);
    for (let c = 0; c < 3; c++) {
      const hue = m > 1e-5 ? 0.6 + 0.4 * Math.min(2, sh[c] / m) : [1, 0.98, 0.96][c];
      sh[c] += hue * add; sh[6 + c] += hue * add * 0.45;
    }
  }
  s.keys = s.keys.filter(k => lum3(k.col) * ref >= T.minKeyE);
  return measure(s);
}

// Moves `a` toward `b`, matching keys by id so that lights glide instead of jumping.
export function approach(a, b, t) {
  for (let i = 0; i < 12; i++) a.sh[i] += (b.sh[i] - a.sh[i]) * t;
  a.sun += (b.sun - a.sun) * t; a.spec += (b.spec - a.spec) * t; a.sky = (a.sky ?? 1) + ((b.sky ?? 1) - (a.sky ?? 1)) * t; a.rim = b.rim;
  const next = [];
  for (const k of b.keys) {
    const p = a.keys.find(q => q.id === k.id);
    if (!p) { next.push({ ...k, dir: [...k.dir], col: k.col.map(c => c * t) }); continue; }
    const d = p.dir.map((v, i) => v + (k.dir[i] - v) * t), n = Math.hypot(...d) || 1;
    next.push({ ...k, dir: d.map(v => v / n), col: p.col.map((c, i) => c + (k.col[i] - c) * t) });
  }
  for (const p of a.keys) if (!b.keys.some(k => k.id === p.id) && next.length < 4 && lum3(p.col) * (1 - t) > 1e-3) next.push({ ...p, col: p.col.map(c => c * (1 - t)) });
  a.keys = next;
  return measure(a);
}
