// Physically based sky: Rayleigh + Mie single scattering with ozone and an
// isotropic multiple-scattering term. Baked on the CPU once per stage so the
// sun colour, ambient light and sky texture all come from the same model.

const RG = 6360e3, RT = 6460e3;
const RAY = [5.802e-6, 13.558e-6, 33.1e-6];
const OZO = [0.65e-6, 1.881e-6, 0.085e-6];

function exitDist(y, dy, r) {
  // distance from point (0,y) along direction with vertical component dy to sphere r
  const b = y * dy, c = y * y - r * r, d = b * b - c;
  return d < 0 ? -1 : -b + Math.sqrt(d);
}
function hitsGround(y, dy) {
  const b = y * dy, c = y * y - RG * RG, d = b * b - c;
  return d > 0 && -b - Math.sqrt(d) > 0;
}

export function makeAtmosphere({ haze = 1, ozone = 1, mieG = 0.78, rayleigh = 1, altitude = 300, sunI = 20, tint = [1, 1, 1] } = {}) {
  const mieS = 3.996e-6 * haze, mieE = 4.44e-6 * haze;
  const dens = (h, out) => {
    out[0] = Math.exp(-h / 8000) * rayleigh;
    out[1] = Math.exp(-h / 1200);
    out[2] = Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ozone;
    return out;
  };
  const tmp = [0, 0, 0];
  // Transmittance table indexed by altitude and cos zenith.
  const TW = 64, TH = 32, table = new Float32Array(TW * TH * 3);
  const muOf = i => { const u = i / (TW - 1) * 2 - 1; return Math.sign(u) * u * u; };
  const iOf = mu => (Math.sign(mu) * Math.sqrt(Math.abs(mu)) * 0.5 + 0.5) * (TW - 1);
  for (let j = 0; j < TH; j++) {
    const h = (j / (TH - 1)) ** 2 * 60000, y = RG + h + 1;
    for (let i = 0; i < TW; i++) {
      const mu = muOf(i), o = (j * TW + i) * 3;
      if (hitsGround(y, mu)) continue;
      const L = exitDist(y, mu, RT), dx = Math.sqrt(1 - mu * mu);
      let r = 0, m = 0, z = 0;
      const N = 40;
      for (let k = 0; k < N; k++) {
        const t0 = (k / N) ** 2 * L, t1 = ((k + 1) / N) ** 2 * L, t = (t0 + t1) / 2, ds = t1 - t0;
        dens(Math.hypot(dx * t, y + mu * t) - RG, tmp);
        r += tmp[0] * ds; m += tmp[1] * ds; z += tmp[2] * ds;
      }
      for (let c = 0; c < 3; c++) table[o + c] = Math.exp(-(RAY[c] * r + mieE * m + OZO[c] * z));
    }
  }
  function transmit(h, mu, out) {
    const fi = Math.min(TW - 1.001, Math.max(0, iOf(mu)));
    const fj = Math.min(TH - 1.001, Math.sqrt(Math.max(0, h) / 60000) * (TH - 1));
    const i = fi | 0, j = fj | 0, a = fi - i, b = fj - j;
    for (let c = 0; c < 3; c++) {
      const o = (j * TW + i) * 3 + c, o2 = o + TW * 3;
      out[c] = (table[o] * (1 - a) + table[o + 3] * a) * (1 - b) + (table[o2] * (1 - a) + table[o2 + 3] * a) * b;
    }
    return out;
  }
  const T = [0, 0, 0];
  function radiance(d, sun, out = [0, 0, 0], withMie = 1) {
    const y = RG + altitude;
    let dy = d[1];
    // Below the horizon reuse a grazing ray; the caller darkens it.
    const L = Math.min(exitDist(y, Math.max(dy, 0.0), RT), 400e3);
    const cth = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2];
    const pr = 3 / (16 * Math.PI) * (1 + cth * cth);
    const g = mieG, g2 = g * g;
    const pm = 3 / (8 * Math.PI) * ((1 - g2) * (1 + cth * cth)) / ((2 + g2) * Math.pow(1 + g2 - 2 * g * cth, 1.5));
    const N = 20;
    const od = [0, 0, 0];
    out[0] = out[1] = out[2] = 0;
    const vy = Math.max(dy, 0);
    for (let k = 0; k < N; k++) {
      const t0 = (k / N) ** 2 * L, t1 = ((k + 1) / N) ** 2 * L, t = (t0 + t1) / 2, ds = t1 - t0;
      const px = d[0] * t, py = y + vy * t, pz = d[2] * t;
      const rr = Math.hypot(px, py, pz), h = rr - RG;
      dens(h, tmp);
      const mu = (px * sun[0] + py * sun[1] + pz * sun[2]) / rr;
      transmit(h, mu, T);
      for (let c = 0; c < 3; c++) {
        const sr = RAY[c] * tmp[0], sm = mieS * tmp[1];
        const ext = sr + mieE * tmp[1] + OZO[c] * tmp[2];
        const view = Math.exp(-(od[c] + ext * ds * 0.5));
        // multiple scattering approximation keeps twilight skies alive
        const ms = 0.12 * (0.25 + 0.75 * Math.max(0, Math.min(1, mu * 4 + 0.6))) / (4 * Math.PI) * 2.2;
        out[c] += view * ds * ((sr * pr + sm * pm * withMie) * T[c] + (sr + sm * 0.5) * ms * Math.max(T[c], 0.02 + 0.1 * Math.max(0, mu + 0.2)) * (c === 2 ? 1.3 : 1));
        od[c] += ext * ds;
      }
    }
    for (let c = 0; c < 3; c++) out[c] *= sunI * tint[c];
    return out;
  }
  return { radiance, transmit: (mu, h = altitude) => transmit(h, mu, [0, 0, 0]).map((v, c) => v * sunI * tint[c]) };
}

export function skyDir(u, v) {
  const az = (u - 0.5) * Math.PI * 2;
  const e = v * 2 - 1, el = Math.sign(e) * e * e * Math.PI / 2;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}
