// Physically based single and multiple scattering in a planetary atmosphere (after Hillaire 2020).
// Pure JS so that the runtime, the lighting estimate and offline bakes agree. Distances in km.
import { clamp, smooth } from './util.js';

export const EARTH = {
  radiusKm: 6360, heightKm: 100,
  rayleigh: [5.802e-3, 13.558e-3, 33.1e-3], rayleighScale: 1, rayleighHeightKm: 8,
  mie: 1, mieScatter: [3.996e-3, 3.996e-3, 3.996e-3], mieAbsorb: [0.444e-3, 0.444e-3, 0.444e-3], mieHeightKm: 1.2, mieG: 0.8,
  ozone: 1, ozoneAbsorb: [0.65e-3, 1.881e-3, 0.085e-3],
  groundAlbedo: [0.12, 0.12, 0.09], multiScatter: 1, altitudeM: 200, tint: [1, 1, 1],
};

const TW = 128, TH = 32, MS = 24;

export class Atmosphere {
  constructor(params = {}) {
    const p = this.p = { ...EARTH, ...params };
    this.R = p.radiusKm; this.top = p.radiusKm + p.heightKm;
    const arr = v => (typeof v === 'number' ? [v, v, v] : v);
    this.ray = arr(p.rayleigh).map(v => v * p.rayleighScale);
    this.mieS = arr(p.mieScatter).map(v => v * p.mie);
    this.mieA = arr(p.mieAbsorb).map(v => v * p.mie);
    this.ozo = arr(p.ozoneAbsorb).map(v => v * p.ozone);
    this.g = p.mieG;
    this.alt = clamp(p.altitudeM / 1000, 0.01, p.heightKm * 0.9);
    this.H = Math.sqrt(this.top * this.top - this.R * this.R);
    this.empty = this.ray.every(v => v <= 0) && this.mieS.every(v => v <= 0);
    this._medium = new Float64Array(9);
    this.buildTransmittance();
    this.buildMulti();
  }

  // fills [rayleigh rgb, mie scatter rgb, extinction rgb]
  medium(h) {
    const m = this._medium, p = this.p;
    h = Math.max(0, h);
    const dr = Math.exp(-h / p.rayleighHeightKm), dm = Math.exp(-h / p.mieHeightKm);
    const dz = Math.max(0, 1 - Math.abs(h - 25 * p.heightKm / 100) / (15 * p.heightKm / 100));
    for (let c = 0; c < 3; c++) {
      m[c] = this.ray[c] * dr; m[3 + c] = this.mieS[c] * dm;
      m[6 + c] = m[c] + m[3 + c] + this.mieA[c] * dm + this.ozo[c] * dz;
    }
    return m;
  }

  // distance from radius r along cos(zenith) mu to the top of the atmosphere or to the ground
  distTop(r, mu) { const d = Math.max(0, r * r * (mu * mu - 1) + this.top * this.top); return Math.max(0, -r * mu + Math.sqrt(d)); }
  hitsGround(r, mu) { return mu < 0 && r * r * (mu * mu - 1) + this.R * this.R >= 0; }
  distGround(r, mu) { const d = Math.max(0, r * r * (mu * mu - 1) + this.R * this.R); return Math.max(0, -r * mu - Math.sqrt(d)); }

  buildTransmittance() {
    const T = this.T = new Float32Array(TW * TH * 3);
    if (this.empty) { T.fill(1); return; }
    const N = 40;
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
      const rho = this.H * (j / (TH - 1)), r = Math.sqrt(rho * rho + this.R * this.R);
      const dmin = this.top - r, dmax = rho + this.H, d = dmin + (i / (TW - 1)) * (dmax - dmin);
      const mu = d === 0 ? 1 : clamp((this.H * this.H - rho * rho - d * d) / (2 * r * d), -1, 1);
      const dt = d / N; let a = 0, b = 0, c = 0;
      for (let s = 0; s < N; s++) {
        const t = (s + 0.5) * dt, rr = Math.sqrt(t * t + 2 * r * mu * t + r * r), m = this.medium(rr - this.R);
        a += m[6] * dt; b += m[7] * dt; c += m[8] * dt;
      }
      const k = (j * TW + i) * 3; T[k] = Math.exp(-a); T[k + 1] = Math.exp(-b); T[k + 2] = Math.exp(-c);
    }
  }

  // transmittance to space from radius r toward mu, ignoring the planet
  trans(r, mu, out) {
    const rho = Math.sqrt(Math.max(0, r * r - this.R * this.R)), d = this.distTop(r, mu);
    const dmin = this.top - r, dmax = rho + this.H;
    const x = clamp((d - dmin) / Math.max(1e-6, dmax - dmin)) * (TW - 1), y = clamp(rho / this.H) * (TH - 1);
    return bilerp(this.T, TW, TH, x, y, out);
  }

  // soft visibility of the sun disc past the planet limb
  sunVis(r, mu) {
    const sinH = this.R / r, cosH = -Math.sqrt(Math.max(0, 1 - sinH * sinH));
    return smooth(-sinH * 0.0047 * 1.5, sinH * 0.0047 * 1.5, mu - cosH);
  }

  buildMulti() {
    const M = this.M = new Float32Array(MS * MS * 3);
    if (this.empty) return;
    const D = 8, N = 16, tr = [0, 0, 0], dirs = [];
    for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) {
      const th = 2 * Math.PI * (i + 0.5) / D, ph = Math.acos(1 - 2 * (j + 0.5) / D);
      dirs.push([Math.cos(th) * Math.sin(ph), Math.cos(ph), Math.sin(th) * Math.sin(ph)]);
    }
    const iso = 1 / (4 * Math.PI), alb = this.p.groundAlbedo;
    for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) {
      const mus = (x / (MS - 1)) * 2 - 1, r = this.R + clamp(y / (MS - 1), 0.002, 0.998) * this.p.heightKm;
      const sx = Math.sqrt(Math.max(0, 1 - mus * mus));
      const L = [0, 0, 0], F = [0, 0, 0];
      for (const d of dirs) {
        const g = this.hitsGround(r, d[1]), len = g ? this.distGround(r, d[1]) : this.distTop(r, d[1]), dt = len / N;
        const T = [1, 1, 1];
        for (let s = 0; s < N; s++) {
          const t = (s + 0.3) * dt, px = d[0] * t, py = r + d[1] * t, pz = d[2] * t, rr = Math.hypot(px, py, pz);
          const m = this.medium(rr - this.R), mu = (px * sx + py * mus) / rr;
          this.trans(rr, mu, tr); const vis = this.hitsGround(rr, mu) ? 0 : 1;
          for (let c = 0; c < 3; c++) {
            const sc = m[c] + m[3 + c], ex = Math.max(1e-9, m[6 + c]), st = Math.exp(-ex * dt), w = T[c] * (1 - st) / ex;
            L[c] += sc * iso * tr[c] * vis * w; F[c] += sc * w; T[c] *= st;
          }
        }
        if (g) {
          const px = d[0] * len, py = r + d[1] * len, mu = (px * sx + py * mus) / this.R;
          this.trans(this.R, mu, tr);
          for (let c = 0; c < 3; c++) L[c] += T[c] * tr[c] * Math.max(0, mu) * alb[c] / Math.PI;
        }
      }
      for (let c = 0; c < 3; c++) { const l = L[c] / dirs.length, f = F[c] / dirs.length; M[(y * MS + x) * 3 + c] = l / (1 - Math.min(0.95, f)) * this.p.multiScatter; }
    }
  }

  multi(r, mus, out) { return bilerp(this.M, MS, MS, clamp(mus * 0.5 + 0.5) * (MS - 1), clamp((r - this.R) / this.p.heightKm) * (MS - 1), out); }

  // Sunlight reaching altitude altKm (default viewer altitude), per unit of top-of-atmosphere irradiance.
  sunlight(mu, altKm = this.alt, out = [0, 0, 0]) {
    const r = this.R + Math.max(0.001, altKm);
    this.trans(r, mu, out); const v = this.sunVis(r, mu);
    out[0] *= v; out[1] *= v; out[2] *= v; return out;
  }

  // In-scattered radiance along view dir for unit sun irradiance. Adds to out; fills T with view transmittance.
  // maxKm limits the march (aerial perspective).
  scatter(d, s, out, { steps = 24, maxKm = Infinity, altKm = this.alt, T = [1, 1, 1], scale = [1, 1, 1], ground = false } = {}) {
    T[0] = T[1] = T[2] = 1;
    if (this.empty) return out;
    const r = this.R + altKm, g = this.hitsGround(r, d[1]);
    let len = g ? this.distGround(r, d[1]) : this.distTop(r, d[1]);
    const full = len; len = Math.min(len, maxKm);
    const cth = d[0] * s[0] + d[1] * s[1] + d[2] * s[2];
    const pr = 3 / (16 * Math.PI) * (1 + cth * cth), pm = this.phaseM(cth);
    const tr = this._tr || (this._tr = [0, 0, 0]), ms = this._ms || (this._ms = [0, 0, 0]);
    let t0 = 0;
    for (let i = 0; i < steps; i++) {
      const t1 = len * ((i + 1) / steps) ** 2, dt = t1 - t0, t = t0 + dt * 0.3; t0 = t1;
      const px = d[0] * t, py = r + d[1] * t, pz = d[2] * t, rr = Math.sqrt(px * px + py * py + pz * pz);
      const mu = (px * s[0] + py * s[1] + pz * s[2]) / rr, m = this.medium(rr - this.R);
      this.trans(rr, mu, tr); this.multi(rr, mu, ms);
      const vis = this.sunVis(rr, mu);
      for (let c = 0; c < 3; c++) {
        const sc = m[c] + m[3 + c], ex = Math.max(1e-9, m[6 + c]), st = Math.exp(-ex * dt);
        const S = (m[c] * pr + m[3 + c] * pm) * tr[c] * vis + ms[c] * sc;
        out[c] += T[c] * S * (1 - st) / ex * scale[c]; T[c] *= st;
      }
    }
    if (ground && g && len === full) {
      const px = d[0] * len, py = r + d[1] * len, pz = d[2] * len, mu = (px * s[0] + py * s[1] + pz * s[2]) / this.R;
      this.trans(this.R, mu, tr);
      for (let c = 0; c < 3; c++) out[c] += T[c] * tr[c] * Math.max(0, mu) * this.p.groundAlbedo[c] / Math.PI * scale[c];
    }
    return out;
  }

  phaseM(c) {
    const g = this.g, k = 3 / (8 * Math.PI) * (1 - g * g) / (2 + g * g);
    let p = k * (1 + c * c) / (1 + g * g - 2 * g * c) ** 1.5;
    if (this.p.mieBack) p = p * (1 - this.p.mieBack) + this.p.mieBack * (1 - 0.09) / (4 * Math.PI * (1.09 + 0.6 * c) ** 1.5);
    return p;
  }

  // Sky-view table around one sun: x = azimuth from the sun 0..pi, y = elevation with detail at the horizon.
  viewTable(sunY, w = 64, h = 64, steps = 20) {
    const tab = new Float32Array(w * h * 3), s = [Math.sqrt(Math.max(0, 1 - sunY * sunY)), sunY, 0], o = [0, 0, 0], d = [0, 0, 0], T = [1, 1, 1];
    const opt = { steps, T };
    for (let j = 0; j < h; j++) {
      const el = viewEl(j / (h - 1)), ce = Math.cos(el), se = Math.sin(el);
      for (let i = 0; i < w; i++) {
        const u = i / (w - 1), az = u * u * Math.PI;
        d[0] = Math.cos(az) * ce; d[1] = se; d[2] = Math.sin(az) * ce;
        o[0] = o[1] = o[2] = 0; this.scatter(d, s, o, opt);
        tab.set(o, (j * w + i) * 3);
      }
    }
    return { w, h, data: tab, sun: s };
  }
}

// view table mapping: v in 0..1 -> elevation -pi/2..pi/2, quadratic around the horizon
export function viewEl(v) { const c = v * 2 - 1; return Math.sign(c) * c * c * Math.PI / 2; }
export function viewV(el) { const c = el / (Math.PI / 2); return (Math.sign(c) * Math.sqrt(Math.abs(c)) + 1) / 2; }

export function sampleView(tab, d, sun, out = [0, 0, 0]) {
  const el = Math.asin(clamp(d[1], -1, 1));
  const lh = Math.hypot(d[0], d[2]), ls = Math.hypot(sun[0], sun[2]);
  const ca = lh > 1e-5 && ls > 1e-5 ? clamp((d[0] * sun[0] + d[2] * sun[2]) / (lh * ls), -1, 1) : 1;
  const u = Math.sqrt(Math.acos(ca) / Math.PI);
  return bilerp(tab.data, tab.w, tab.h, u * (tab.w - 1), viewV(el) * (tab.h - 1), out);
}

export function bilerp(a, w, h, x, y, out) {
  const x0 = Math.min(w - 2, Math.max(0, Math.floor(x))), y0 = Math.min(h - 2, Math.max(0, Math.floor(y)));
  const fx = x - x0, fy = y - y0, i = (y0 * w + x0) * 3, j = i + w * 3;
  for (let c = 0; c < 3; c++) out[c] = (a[i + c] * (1 - fx) + a[i + 3 + c] * fx) * (1 - fy) + (a[j + c] * (1 - fx) + a[j + 3 + c] * fx) * fy;
  return out;
}

const cache = new Map();
export function atmosphere(params) {
  const k = JSON.stringify(params);
  if (!cache.has(k)) { if (cache.size > 6) cache.delete(cache.keys().next().value); cache.set(k, new Atmosphere(params)); }
  return cache.get(k);
}
