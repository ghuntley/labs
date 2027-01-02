// Local reflection probes: prefiltered for roughness into one texture and projected onto the box of each room.
import * as THREE from './three.js';
import { Fn, If, float, vec2, vec3, vec4, int, texture, mix, max, min, abs, dot, select, atan, asin } from '../vendor/three.tsl.js';
import { pack, lumJS } from './common.js';

const LEVELS = 6;

function resize(src, w, h, W, H) {
  if (w === W && h === H) return src;
  const out = new Float32Array(W * H * 3), kx = w / W, ky = h / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.floor(x * kx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * kx)), y0 = Math.floor(y * ky), y1 = Math.max(y0 + 1, Math.floor((y + 1) * ky));
    let r = 0, g = 0, b = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const o = (j * w + i) * 3; r += src[o]; g += src[o + 1]; b += src[o + 2]; }
    const n = (x1 - x0) * (y1 - y0), o = (y * W + x) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }
  return out;
}

// Separable blur on an equirect image; sigma in radians. Rows widen toward the poles.
function blur(src, w, h, sigma) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), s = sigma / Math.PI * h;
  const kern = sg => { const R = Math.min(Math.ceil(sg * 2.5), 64), k = new Float32Array(2 * R + 1); let t = 0; for (let i = -R; i <= R; i++) t += k[i + R] = Math.exp(-i * i / (2 * sg * sg)); for (let i = 0; i < k.length; i++) k[i] /= t; return [k, R]; };
  for (let y = 0; y < h; y++) {
    const st = Math.max(Math.sin((y + 0.5) / h * Math.PI), 0.12), [k, R] = kern(Math.min(s / st, w / 4));
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let i = -R; i <= R; i++) { const o = (y * w + (((x + i) % w) + w) % w) * 3, q = k[i + R]; r += src[o] * q; g += src[o + 1] * q; b += src[o + 2] * q; }
      const o = (y * w + x) * 3; tmp[o] = r; tmp[o + 1] = g; tmp[o + 2] = b;
    }
  }
  const [k, R] = kern(s);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let i = -R; i <= R; i++) {
      let j = y + i, xx = x; if (j < 0) { j = -j - 1; xx = (x + w / 2) % w; } else if (j >= h) { j = 2 * h - j - 1; xx = (x + w / 2) % w; }
      const o = (Math.min(h - 1, Math.max(0, j)) * w + xx) * 3, q = k[i + R]; r += tmp[o] * q; g += tmp[o + 1] * q; b += tmp[o + 2] * q;
    }
    const o = (y * w + x) * 3; out[o] = r; out[o + 1] = g; out[o + 2] = b;
  }
  return out;
}

// L1 irradiance of the luminance of a panorama, in the same form as the probe volume.
export function panoSH({ data, w, h }) {
  const sh = [0, 0, 0, 0], c = [0, 0, 0];
  const step = Math.max(1, Math.floor(w / 64));
  for (let y = 0; y < h; y += step) {
    const th = (y + 0.5) / h * Math.PI, st = Math.sin(th), ct = Math.cos(th), sa = (2 * Math.PI * step / w) * (Math.PI * step / h) * st;
    for (let x = 0; x < w; x += step) {
      const ph = ((x + 0.5) / w - 0.5) * 2 * Math.PI, o = (y * w + x) * 3, l = lumJS(data[o], data[o + 1], data[o + 2]) * sa;
      sh[0] += l * 0.25; sh[1] += l * 0.5 * st * Math.cos(ph); sh[2] += l * 0.5 * ct; sh[3] += l * 0.5 * st * Math.sin(ph);
      c[0] += data[o] * sa; c[1] += data[o + 1] * sa; c[2] += data[o + 2] * sa;
    }
  }
  return { sh, mean: c.map(v => v / (4 * Math.PI)) };
}

// list: [{ img: {data,w,h}, pos, box? }]
export class Reflections {
  constructor(list, width = 256, o = {}) {
    this.list = list; this.n = list.length; this.gain = o.gain ?? 1;
    const W = width, H = W / 2, levels = Math.min(LEVELS, Math.log2(W) - 3); this.levels = levels;
    // Each probe sits in a cell with guard rows above and below, so that coarse mips stay apart.
    const G = H / 4, CH = H + 2 * G; this.cell = { G: G / CH, H: H / CH };
    const mips = [];
    for (let l = 0; l < levels; l++) mips.push({ data: new Uint16Array((W >> l) * ((CH * this.n) >> l) * 4), width: W >> l, height: (CH * this.n) >> l });
    const half = THREE.DataUtils.toHalfFloat, one = half(1), cap = o.cap ?? 24;
    list.forEach((p, pi) => {
      let img = resize(p.img.data, p.img.w, p.img.h, W, H).slice();
      for (let i = 0; i < img.length; i += 3) { const m = Math.max(img[i], img[i + 1], img[i + 2]); if (m > cap) { const k = (cap + (m - cap) / (1 + (m - cap) / cap)) / m; img[i] *= k; img[i + 1] *= k; img[i + 2] *= k; } }
      Object.assign(p, panoSH({ data: img, w: W, h: H }));
      let w = W, h = H, prev = 0;
      for (let l = 0; l < levels; l++) {
        if (l) {
          img = resize(img, w, h, w >> 1, h >> 1); w >>= 1; h >>= 1;
          const r = l / (levels - 1), sg = 0.75 * r * r + 0.02; // GGX lobe width for this roughness
          img = blur(img, w, h, Math.sqrt(Math.max(sg * sg - prev * prev, 1e-4))); prev = sg;
        }
        const g = G >> l, ch = CH >> l, d = mips[l].data;
        for (let y = 0; y < ch; y++) {
          const sy = Math.min(h - 1, Math.max(0, y - g));
          for (let x = 0; x < w; x++) { const i = (sy * w + x) * 3, q = ((pi * ch + y) * w + x) * 4; d[q] = half(img[i]); d[q + 1] = half(img[i + 1]); d[q + 2] = half(img[i + 2]); d[q + 3] = one; }
        }
      }
    });
    const t = this.tex = new THREE.DataTexture(mips[0].data, W, CH * this.n, THREE.RGBAFormat, THREE.HalfFloatType);
    t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true;
    this.node = texture(t);
    const n = Math.max(1, this.n);
    [this.P, this.lo, this.hi, this.S] = pack([n, n, n, n]);
    list.forEach((p, i) => {
      this.P.arr[i].set(p.pos[0], p.pos[1], p.pos[2], p.box ? 1 : p.proxy ? 0.85 : 0);
      const b = p.box || p.proxy || [p.pos[0] - 1e4, p.pos[1] - 1e4, p.pos[2] - 1e4, p.pos[0] + 1e4, p.pos[1] + 1e4, p.pos[2] + 1e4];
      this.lo.arr[i].set(b[0], b[1], b[2], p.box ? (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]) : 1e12); this.hi.arr[i].set(b[3], b[4], b[5], 0);
      this.S.arr[i].fromArray(p.sh);
    });
  }

  // Index of the probe that serves point p.
  pick(p) {
    let best = 0, bs = Infinity;
    this.list.forEach((q, i) => {
      let s = Math.hypot(q.pos[0] - p.x, q.pos[1] - p.y, q.pos[2] - p.z);
      if (q.box) { const b = q.box, d = Math.max(b[0] - p.x, p.x - b[3], b[1] - p.y, p.y - b[4], b[2] - p.z, p.z - b[5], 0); s = d > 0.3 ? 1000 + d * 10 + s : s * 0.1; } else s += 500;
      if (s < bs) { bs = s; best = i; }
    });
    return best;
  }
  pickNode(P) {
    if (this.n === 1) return int(0);
    return Fn(() => {
      const best = int(0).toVar(), bs = float(1e9).toVar();
      for (let i = 0; i < this.n; i++) {
        const c = this.P.at(i), d = c.xyz.sub(P).length();
        let s;
        if (this.list[i].box) { const o = max(max(this.lo.at(i).xyz.sub(P), P.sub(this.hi.at(i).xyz)), vec3(0)), e = max(max(o.x, o.y), o.z); s = select(e.greaterThan(0.3), e.mul(10).add(1000).add(d), d.mul(0.1)); }
        else s = d.add(500);
        const sv = s.toVar();
        If(sv.lessThan(bs), () => { bs.assign(sv); best.assign(i); });
      }
      return best;
    })();
  }

  // Radiance arriving from direction R (unprojected).
  at(i, R, rough) {
    const u = atan(R.z, R.x).mul(0.5 / Math.PI).add(0.5), v = float(0.5).sub(asin(R.y.clamp(-1, 1)).mul(1 / Math.PI));
    const cv = v.mul(this.cell.H).add(this.cell.G).add(float(i)).div(this.n);
    return this.node.sample(vec2(u, cv)).level(rough.saturate().mul(this.levels - 1)).rgb;
  }
  project(i, R, P) {
    if (!this.list.some(p => p.box || p.proxy)) return R;
    const c = this.P.at(i), lo = this.lo.at(i).xyz, hi = this.hi.at(i).xyz;
    const Q = P.clamp(lo.add(0.01), hi.sub(0.01));
    const inv = vec3(1).div(select(abs(R).lessThan(1e-4), vec3(1e-4), R));
    const t3 = max(hi.sub(Q).mul(inv), lo.sub(Q).mul(inv)), t = max(min(min(t3.x, t3.y), t3.z), 0);
    return mix(R, Q.add(R.mul(t)).sub(c.xyz).normalize(), c.w);
  }
  // -> { rad, irr } radiance along R and the luminance of the probe's own irradiance along N.
  sample(i, P, R, N, rough) {
    const Rb = this.project(i, R, P), D = mix(Rb, R, rough.mul(rough).mul(0.7)).normalize();
    const s = this.S.at(i);
    return { rad: this.at(i, D, rough), irr: max(s.x.add(dot(s.yzw, N)), 1e-3) };
  }
  dispose() { this.tex.dispose(); }
}
