// Resolves a sky descriptor into light, fog, exposure and an environment image. Runs in Node and the browser.
import { atmosphere, sampleView, EARTH } from './atmosphere.js';
import { TUNING } from './tuning.js';
import { clamp, lerp, smooth, D2R, dirArr, anglesOf, rgb, kelvin, merge, lum, equirectDir, shFromEquirect } from './util.js';

const CLOUDS = { coverage: 0.4, type: 'cumulus', baseM: 1400, thicknessM: 1600, density: 1, cirrus: 0.12, speedMps: 8, shadows: true, tint: [1, 1, 1], seed: 1, scale: 1 };
export const CLOUD_TYPES = {
  cumulus: { baseM: 1400, thicknessM: 1300, density: 1, shape: 0.8 },
  stratocumulus: { baseM: 900, thicknessM: 900, density: 1, shape: 0.45 },
  stratus: { baseM: 500, thicknessM: 700, density: 1.2, shape: 0.1 },
  cumulonimbus: { baseM: 1000, thicknessM: 5000, density: 1.4, shape: 1 },
};

const BASE = {
  time: 14, latitudeDeg: 42, dayOfYear: 160, northDeg: 180, rate: 0,
  atmosphere: {}, suns: [{}], clouds: {}, fog: { amount: 1 }, bodies: [], stars: 1, milkyWay: 1,
  nebula: null, aurora: null, eclipse: 0, glare: 1, exposure: 'auto', exposureBias: 0, ambient: 1, sunScale: 1,
};

const noAir = { rayleighScale: 0, mie: 0, ozone: 0 };
export const SKIES = {
  earth: {},
  clear: { clouds: { coverage: 0.08, cirrus: 0.15 }, atmosphere: { mie: 0.7 } },
  partly_cloudy: { clouds: { coverage: 0.45 } },
  overcast: { clouds: { coverage: 0.97, type: 'stratus', density: 1.6, cirrus: 0 }, atmosphere: { mie: 4 }, fog: { amount: 3 } },
  storm: { clouds: { coverage: 0.95, type: 'cumulonimbus', density: 2.2, cirrus: 0, speedMps: 20, tint: [0.8, 0.85, 0.9] }, atmosphere: { mie: 6 }, fog: { amount: 6 }, exposureBias: -0.6 },
  hazy: { atmosphere: { mie: 9, mieHeightKm: 1.6, mieG: 0.72 }, clouds: { coverage: 0.15, cirrus: 0.3 }, fog: { amount: 2.5 } },
  golden: { time: 18.6, clouds: { coverage: 0.38, cirrus: 0.4 }, atmosphere: { mie: 2.2 } },
  dusk: { time: 19.55, exposureBias: 0.3, clouds: { coverage: 0.3, cirrus: 0.5 } },
  dawn: { time: 5.0, clouds: { coverage: 0.3, cirrus: 0.4 }, atmosphere: { mie: 2.5 }, fog: { amount: 2 } },
  night: { time: 0.5, clouds: { coverage: 0.15 }, bodies: [] },
  moonlit: { time: 23, clouds: { coverage: 0.2 }, bodies: [{ preset: 'moon', azimuthDeg: 40, elevationDeg: 35, sizeDeg: 1.6, light: 1 }] },
  arctic: { latitudeDeg: 68, atmosphere: { mie: 0.6, groundAlbedo: [0.75, 0.78, 0.82] }, clouds: { coverage: 0.3, type: 'stratocumulus' } },
  desert: { latitudeDeg: 28, atmosphere: { mie: 3.5, mieScatter: [4.2e-3, 3.9e-3, 3.5e-3], mieAbsorb: [0.3e-3, 0.6e-3, 1.1e-3], mieHeightKm: 2, groundAlbedo: [0.35, 0.22, 0.14] }, clouds: { coverage: 0.12, baseM: 3000, cirrus: 0.3 } },
  mars: {
    atmosphere: { radiusKm: 3390, heightKm: 80, rayleigh: [0.4e-3, 0.8e-3, 1.6e-3], rayleighHeightKm: 11, mie: 1, mieScatter: [0.026, 0.018, 0.012], mieAbsorb: [0.001, 0.010, 0.018], mieHeightKm: 11, mieG: 0.72, mieBack: 0.25, ozone: 0, groundAlbedo: [0.3, 0.16, 0.09], mieBlue: 1 },
    suns: [{ intensity: 0.85, sizeDeg: 0.35 }], clouds: { coverage: 0, cirrus: 0.12 }, fog: { amount: 1.5 },
  },
  mars_storm: {
    atmosphere: { radiusKm: 3390, heightKm: 80, rayleigh: [0.4e-3, 0.8e-3, 1.6e-3], rayleighHeightKm: 11, mie: 3.5, mieScatter: [0.026, 0.017, 0.010], mieAbsorb: [0.002, 0.012, 0.022], mieHeightKm: 11, mieG: 0.6, mieBack: 0.3, ozone: 0, groundAlbedo: [0.3, 0.16, 0.09] },
    suns: [{ intensity: 0.85, sizeDeg: 0.35 }], clouds: false, fog: { amount: 8 },
  },
  titan: { atmosphere: { radiusKm: 2575, heightKm: 300, rayleigh: [2e-3, 4e-3, 9e-3], rayleighHeightKm: 30, mieScatter: [0.02, 0.012, 0.004], mieAbsorb: [0.002, 0.008, 0.02], mieHeightKm: 40, mieG: 0.6, ozone: 0, groundAlbedo: [0.2, 0.12, 0.06] }, suns: [{ intensity: 1.0, sizeDeg: 0.2 }], clouds: false, fog: { amount: 4 } },
  venus: { atmosphere: { radiusKm: 6050, mie: 30, mieScatter: [4e-3, 3.4e-3, 2.2e-3], mieAbsorb: [0.2e-3, 0.6e-3, 1.6e-3], mieHeightKm: 8, mieG: 0.6, ozone: 0, groundAlbedo: [0.25, 0.18, 0.1] }, suns: [{ intensity: 1.5 }], clouds: { coverage: 1, type: 'stratus', tint: [1, 0.85, 0.6] }, fog: { amount: 10 } },
  twin_suns: { suns: [{ kelvin: 5600, sizeDeg: 0.8 }, { offsetDeg: [9, -5], kelvin: 3400, intensity: 0.45, sizeDeg: 1.1 }], atmosphere: { mie: 3, mieHeightKm: 1.8, groundAlbedo: [0.35, 0.27, 0.18] }, clouds: { coverage: 0.1, cirrus: 0.3 } },
  alien_teal: { atmosphere: { rayleigh: [6e-3, 22e-3, 20e-3], mie: 2, ozoneAbsorb: [1.5e-3, 0.4e-3, 0.6e-3], groundAlbedo: [0.15, 0.2, 0.18] }, clouds: { coverage: 0.35 }, bodies: [{ preset: 'saturn', azimuthDeg: 150, elevationDeg: 28, sizeDeg: 16, tiltDeg: 20 }] },
  alien_violet: { atmosphere: { rayleigh: [16e-3, 7e-3, 30e-3], mie: 2, ozoneAbsorb: [0.3e-3, 2.2e-3, 0.2e-3], groundAlbedo: [0.2, 0.14, 0.2] }, suns: [{ kelvin: 7500 }], clouds: { coverage: 0.3, tint: [1, 0.92, 1] } },
  red_giant: { suns: [{ kelvin: 3000, sizeDeg: 6, intensity: 1.1 }], atmosphere: { mie: 3 }, clouds: { coverage: 0.3 } },
  smog: { atmosphere: { mie: 14, mieScatter: [4e-3, 3.7e-3, 3.2e-3], mieAbsorb: [1e-3, 1.6e-3, 2.6e-3], mieHeightKm: 1.0, mieG: 0.7 }, clouds: { coverage: 0.5, type: 'stratus' }, fog: { amount: 5 } },
  ash: { atmosphere: { mie: 16, mieScatter: [3.5e-3, 3.2e-3, 3e-3], mieAbsorb: [2e-3, 2.6e-3, 3.4e-3], mieHeightKm: 2.5, mieG: 0.6 }, clouds: { coverage: 0.8, type: 'stratus', tint: [0.7, 0.65, 0.6] }, fog: { amount: 6 } },
  airless: { atmosphere: { ...noAir, groundAlbedo: [0.13, 0.13, 0.13] }, clouds: false, fog: { amount: 0 }, suns: [{ intensity: 1.1 }] },
  space: { atmosphere: { ...noAir, groundAlbedo: [0, 0, 0] }, clouds: false, fog: { amount: 0 }, space: true, sun: { azimuthDeg: 60, elevationDeg: 20 } },
  nebula: { atmosphere: { ...noAir, groundAlbedo: [0, 0, 0] }, clouds: false, fog: { amount: 0 }, space: true, sun: { azimuthDeg: 60, elevationDeg: 20 }, nebula: { colors: [[0.5, 0.12, 0.2], [0.1, 0.25, 0.6]], amount: 1, seed: 3 } },
};

// Sun direction for local solar time.
export function solarDir(hours, latitudeDeg = 42, dayOfYear = 160, northDeg = 180) {
  const lat = latitudeDeg * D2R, dec = -23.44 * D2R * Math.cos(2 * Math.PI * (dayOfYear + 10) / 365), H = (hours - 12) * 15 * D2R;
  const east = -Math.cos(dec) * Math.sin(H);
  const north = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(H) * Math.sin(lat);
  const up = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(H) * Math.cos(lat);
  // compass bearing b (clockwise from north) -> azimuth northDeg - b
  const n = northDeg * D2R, nx = Math.sin(n), nz = Math.cos(n);
  // facing north (nx, nz) with +y up, east (right hand) is (-nz, nx)
  return [north * nx - east * nz, up, north * nz + east * nx];
}

export function resolveSky(desc = {}) {
  if (typeof desc === 'string') desc = { preset: desc };
  const name = desc.preset || 'earth', pre = SKIES[name] || {};
  const d = merge(merge(BASE, pre), desc);
  if (desc.time !== undefined && !desc.sun && pre.sun) delete d.sun;
  d.preset = name;
  if (d.clouds === false || d.clouds === null || d.clouds === 0) d.clouds = { ...CLOUDS, coverage: 0, cirrus: 0 };
  else {
    if (typeof d.clouds === 'number') d.clouds = { coverage: d.clouds };
    const user = { ...(pre.clouds || {}), ...(typeof desc.clouds === 'object' ? desc.clouds : typeof desc.clouds === 'number' ? { coverage: desc.clouds } : {}) };
    d.clouds = { ...CLOUDS, shape: 0.8, ...CLOUD_TYPES[user.type || 'cumulus'], ...user };
    d.clouds.tint = rgb(d.clouds.tint);
  }
  if (d.fog === false) d.fog = { amount: 0 };
  else if (typeof d.fog === 'number') d.fog = { amount: 1, density: d.fog };
  if (typeof d.eclipse === 'number') d.eclipse = { amount: d.eclipse };
  d.atmosphere = { ...EARTH, ...d.atmosphere };
  if (d.atmosphere.groundAlbedo) d.atmosphere.groundAlbedo = rgb(d.atmosphere.groundAlbedo);
  d.atmosphere.tint = rgb(d.atmosphere.tint);
  return d;
}

const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const mul3 = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
function split(c) { const m = Math.max(c[0], c[1], c[2]); return m > 1e-8 ? { color: scale3(c, 1 / m), intensity: m } : { color: [1, 1, 1], intensity: 0 }; }

// Fraction of direct sun that a cloud deck of this coverage removes on average.
export const cloudBlock = c => (c.coverage <= 0 ? 0 : clamp(smooth(0.35, 1.0, c.coverage) * 0.92 * Math.min(1, 0.5 + c.density * 0.5)));

export class SkyModel {
  constructor(desc, q = {}) {
    this.q = { skyLut: [64, 64], skySteps: 18, envW: 128, ...q };
    this.set(desc);
  }

  set(desc) {
    const d = this.desc = resolveSky(desc);
    const A = this.atmo = atmosphere(d.atmosphere);
    const main = d.sun ? dirArr(d.sun) : solarDir(d.time, d.latitudeDeg, d.dayOfYear, d.northDeg);
    const ecl = clamp(d.eclipse?.amount || 0), eclK = (1 - ecl) * (1 - 0.5 * ecl) + 0.004 * ecl;
    const tint = d.atmosphere.tint;
    this.suns = (d.suns.length ? d.suns : [{}]).map((s, i) => {
      let dir = main;
      if (s.dir || s.azimuthDeg !== undefined || s.elevationDeg !== undefined) { if (!(i === 0 && d.sun)) dir = dirArr({ ...anglesOf(main), ...s }); }
      else if (s.offsetDeg) { const a = anglesOf(main); dir = dirArr({ azimuthDeg: a.azimuthDeg + s.offsetDeg[0], elevationDeg: a.elevationDeg + s.offsetDeg[1] }); }
      // 5800 K is treated as white
      let col = s.color ? rgb(s.color) : s.kelvin ? whiteBalance(s.kelvin) : [1, 1, 1];
      const E = scale3(col, TUNING.sunTopIrradiance * (s.intensity ?? 1) * d.sunScale * (i === 0 ? Math.max(0.004, eclK) : 1));
      return { dir, E, sizeDeg: s.sizeDeg ?? 0.53, light: mul3(mul3(E, A.sunlight(dir[1])), tint) };
    });
    const s0 = this.suns[0];
    this.night = d.space ? 0 : 1 - smooth(-0.2, 0.02, Math.max(...this.suns.map(s => s.dir[1])));

    // moon as a light source
    this.bodies = (d.bodies || []).map(b => ({ sizeDeg: 2, ...b, dir: dirArr(b.dir ? b : { azimuthDeg: b.azimuthDeg ?? 0, elevationDeg: b.elevationDeg ?? 30 }) }));
    let moon = this.bodies.find(b => b.light);
    this.moon = null;
    if (!d.space && (moon || (this.night > 0 && d.moonlight !== 0))) {
      const dir = moon ? moon.dir : dirArr([-s0.dir[0] * 0.8 + 0.2, Math.max(0.45, -s0.dir[1]), -s0.dir[2] * 0.8]);
      const k = (moon?.light ?? 0.6) * (d.moonlight ?? 1) * TUNING.moonIrradiance;
      this.moon = { dir, E: scale3(moon?.lightColor ? rgb(moon.lightColor) : [0.62, 0.75, 1.0], k) };
      this.moon.light = mul3(this.moon.E, A.empty ? [1, 1, 1] : A.sunlight(dir[1]).map(v => 0.4 + 0.6 * v));
    }

    const [w, h] = this.q.skyLut;
    this.lights = this.suns.filter(s => s.dir[1] > -0.35).map(s => ({ ...s, E: mul3(s.E, tint) }));
    if (this.moon && this.night > 0.01 && !A.empty) this.lights.push({ dir: this.moon.dir, E: scale3(this.moon.E, 0.5 * this.night), moon: true });
    for (const l of this.lights) l.tab = A.empty ? null : A.viewTable(l.dir[1], w, h, this.q.skySteps);
    this.compute();
    return this;
  }

  // clear-sky radiance
  clear(d, out = [0, 0, 0]) {
    out[0] = out[1] = out[2] = 0; const t = this._t || (this._t = [0, 0, 0]);
    for (const l of this.lights) {
      if (!l.tab) continue;
      sampleView(l.tab, d, l.dir, t);
      out[0] += t[0] * l.E[0]; out[1] += t[1] * l.E[1]; out[2] += t[2] * l.E[2];
    }
    if (this.desc.atmosphere.mieBlue) this.marsGlow(d, out);
    const n = this.nightGlow;
    if (n) { const k = 0.6 + 0.8 * Math.exp(-Math.max(0, d[1]) * 5); out[0] += n[0] * k; out[1] += n[1] * k; out[2] += n[2] * k; }
    return out;
  }

  // Martian dust scatters blue forward in a narrow lobe around the sun.
  marsGlow(d, out) {
    const s = this.suns[0], c = d[0] * s.dir[0] + d[1] * s.dir[1] + d[2] * s.dir[2];
    if (c <= 0) return out;
    const k = (c ** 24 * 0.25 + c ** 200 * 0.6) * smooth(-0.15, 0.05, s.dir[1]) * (1.4 - smooth(0.1, 0.8, s.dir[1])) * this.desc.atmosphere.mieBlue * lum(s.E) * 0.25;
    out[0] += k * 0.45; out[1] += k * 0.7; out[2] += k * 1.0; return out;
  }

  compute() {
    const d = this.desc, A = this.atmo, C = d.clouds;
    this.nightGlow = d.space || A.empty ? null : scale3(d.nightColor ? rgb(d.nightColor) : TUNING.nightSkyRadiance, this.night);

    // clear sky irradiance
    let Esky = [0, 0, 0], hor = [0, 0, 0], zen = this.clear([0, 1, 0]);
    const N = 8, M = 16, o = [0, 0, 0];
    for (let j = 0; j < N; j++) {
      const y = (j + 0.5) / N, r = Math.sqrt(1 - y * y);
      for (let i = 0; i < M; i++) { const a = (i + 0.5) / M * Math.PI * 2; this.clear([Math.cos(a) * r, y, Math.sin(a) * r], o); for (let c = 0; c < 3; c++) Esky[c] += o[c] * y; }
    }
    Esky = scale3(Esky, 2 * Math.PI / (N * M));
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; this.clear([Math.cos(a), 0.06, Math.sin(a)], o); hor = add3(hor, scale3(o, 1 / 16)); }
    this.clearSky = Esky; this.zenith = zen; this.horizonClear = hor;

    // key light
    let key = this.suns.reduce((a, b) => (lum(b.light) > lum(a.light) ? b : a));
    let keyE = key.light, keyDir = key.dir, isMoon = false;
    if (this.moon && lum(keyE) < lum(this.moon.light) * this.night + 1e-6 && this.night > 0.3) { keyE = scale3(this.moon.light, this.night); keyDir = this.moon.dir; isMoon = true; }
    const others = this.suns.filter(s => s !== key || isMoon).filter(s => lum(s.light) > 1e-4);

    // clouds
    const cover = clamp(C.coverage), block = cloudBlock(C);
    const cl = this.lights[0] && !this.lights[0].moon ? this.lights[0] : this.lights[this.lights.length - 1];
    let cloudSun = [0, 0, 0];
    if (cl) cloudSun = mul3(cl.E, A.sunlight(cl.dir[1], (C.baseM + C.thicknessM * 0.5) / 1000 + A.alt));
    this.cloudSun = cloudSun; this.cloudSunDir = cl ? cl.dir : keyDir;
    const up = Math.max(0.08, this.cloudSunDir[1]);
    // light leaving the cloud base: diffuse transmission of the deck plus sky
    const thick = 1 / (1 + 0.9 * C.density * (C.thicknessM / 1500) ** 0.5 * (0.4 + cover));
    const deck = add3(scale3(cloudSun, up * 0.85), Esky);
    this.cloudAmbientTop = scale3(Esky, 1 / Math.PI);
    this.cloudBase = mul3(scale3(deck, thick * 0.75 / Math.PI), C.tint);           // radiance under a closed deck
    this.cloudLit = mul3(add3(scale3(cloudSun, 0.4 / Math.PI * (0.4 + up)), scale3(Esky, 0.8 / Math.PI)), C.tint);
    const sideLit = lerp(0.4, 0.1, smooth(0.5, 1, cover));
    this.cloudAvg = add3(scale3(this.cloudBase, 1 - sideLit), scale3(this.cloudLit, sideLit));
    this.cloudAmbientBottom = this.cloudBase;

    const directK = 1 - block;
    let sunE = scale3(keyE, directK);
    let amb = [0, 1, 2].map(c => lerp(Esky[c], this.cloudAvg[c] * Math.PI, cover * cover * 0.5 + cover * 0.4));
    for (const s of others) amb = add3(amb, scale3(s.light, Math.max(0, s.dir[1]) * 0.5 * directK));
    const gain = TUNING.ambientGain * d.ambient;
    if (!A.empty) {
      // Open up the shade: a floor tied to the sunlight, a little bounce from the surroundings, softer colour.
      const alb0 = d.atmosphere.groundAlbedo, upK = 0.4 + 0.6 * Math.max(0, keyDir[1]);
      amb = scale3(amb, lerp(TUNING.ambientGain, Math.min(TUNING.ambientGain, 1.1), block));
      amb = add3(amb, scale3(mul3(sunE, alb0), TUNING.ambientBounce * upK));
      const floorE = lum(sunE) * (d.fill ?? TUNING.ambientFloor) * upK, have = lum(amb);
      if (have > 1e-6 && have < floorE) amb = scale3(amb, Math.min(4, floorE / have));
      const l0 = lum(amb), sat = d.ambientSaturation ?? TUNING.ambientSaturation;
      amb = scale3(amb.map(v => lerp(l0, v, sat)), d.ambient);
    } else amb = scale3(amb, d.ambient);
    if (d.space) amb = add3(amb, scale3(d.spaceAmbient ? rgb(d.spaceAmbient) : [0.05, 0.055, 0.07], d.ambient));
    else if (A.empty) amb = add3(amb, scale3([0.03, 0.03, 0.035], d.ambient));
    if (this.night > 0 && !A.empty) amb = add3(amb, scale3([0.05, 0.07, 0.12], this.night * d.ambient * (d.nightFill ?? 1)));

    const alb = d.atmosphere.groundAlbedo;
    const Ein = add3(scale3(sunE, Math.max(0, keyDir[1])), amb);
    const ground = d.space ? scale3(amb, 0.5) : mul3(Ein, alb).map((v, c) => Math.max(v * 0.9 + amb[c] * 0.04, A.empty ? 0 : amb[c] * 0.3));
    this.groundRad = scale3(ground, 1 / Math.PI);
    this.ambGain = A.empty ? 1 : gain;

    // fog
    const F = d.fog || {};
    const ext = A.empty ? 0 : (A.ray[1] + A.mieS[1] + A.mieA[1]) / 1000;   // per metre
    let density = F.density ?? (A.empty ? 0 : (ext * 2.2 + 0.00004) * (F.amount ?? 1) * TUNING.fogAerialGain);
    if (F.amount === 0 && F.density === undefined) density = 0;
    // haze over land is bluer and a little darker than the horizon itself
    const mid = this.clear([0.6, 0.35, 0.72].map(v => v / Math.hypot(0.6, 0.35, 0.72)));
    const midAvg = [0, 1, 2].map(c => (mid[c] + zen[c] * 1.5) / 2);
    const air = F.air ?? (A.empty ? 0 : 0.3 * smooth(0.05, 0.4, keyDir[1]));
    const hl = lum(hor), ml = Math.max(lum(midAvg), 1e-6);
    let fogCol = [0, 1, 2].map(c => lerp(lerp(hor[c], midAvg[c] * hl / ml * 0.75, air), this.cloudAvg[c] * 0.9 + hor[c] * 0.25, cover * 0.6));
    if (F.color) fogCol = rgb(F.color);
    const toSun = dirArr([keyDir[0], 0.08, keyDir[2]]);
    const fogSun = this.clear(toSun).map((v, c) => lerp(v, fogCol[c], cover * 0.7));

    // exposure: luminance of an 18% grey card facing up, partly toward the sun
    const cardE = lum(amb) + lum(sunE) * (0.35 + 0.65 * Math.max(0, keyDir[1])) * 0.8;
    const ref = TUNING.exposureRefIrradiance;
    let exposure = clamp((ref / Math.max(1e-3, cardE)) ** TUNING.exposureAdapt, TUNING.exposureMin, TUNING.exposureMax) * 2 ** (d.exposureBias || 0);
    if (typeof d.exposure === 'number') exposure = d.exposure;

    const k = split(sunE);
    // keep grazing light usable for shadow maps
    const minEl = (d.minSunDeg ?? 4) * D2R;
    let sdir = keyDir;
    if (sdir[1] < Math.sin(minEl) && !d.space) { const a = anglesOf(sdir); sdir = dirArr({ azimuthDeg: a.azimuthDeg, elevationDeg: minEl / D2R }); }

    this.state = {
      source: 'nature', preset: d.preset, time: d.time,
      sunDir: sdir, trueSunDir: keyDir, sunColor: k.color, sunIntensity: k.intensity, sunSizeDeg: isMoon ? 0.5 : key.sizeDeg, moon: isMoon,
      suns: [{ dir: sdir, ...k, sizeDeg: key.sizeDeg }, ...others.map(s => ({ dir: s.dir, ...split(scale3(s.light, directK)), sizeDeg: s.sizeDeg }))],
      sky: amb, ground, zenith: zen, horizon: hor,
      fog: { color: fogCol, sunColor: fogSun, density, heightM: F.heightM ?? 0, falloff: F.falloff ?? 1 / Math.max(300, Math.min(3000, A.p.mieHeightKm * 1000)), anisotropy: F.anisotropy ?? 0.6, sunScatter: F.sunScatter ?? 1 },
      exposure, ev: Math.log2(exposure), night: this.night, cloudCover: cover, sunThrough: 1 - block,
    };
    this.state.sh = shFromEquirect(this.environment({ width: 64 }));
    // make the SH agree with the reported ambient level
    const sh = this.state.sh;
    for (let c = 0; c < 3; c++) {
      const ku = Math.min(20, amb[c] / Math.max(1e-6, sh[c] + sh[6 + c]));
      sh[3 + c] *= ku; sh[9 + c] *= ku;
      sh[c] = (amb[c] + ground[c]) / 2; sh[6 + c] = (amb[c] - ground[c]) / 2;
    }
    return this.state;
  }

  // Approximate radiance including average cloud and the ground, for lighting.
  radiance(d, out = [0, 0, 0], clouds = true) {
    const cover = clouds ? clamp(this.desc.clouds.coverage) : 0;
    if (d[1] >= 0 || this.desc.space) {
      this.clear(d, out);
      if (this.desc.space) { const n = this.desc.nebula; const a = this.desc.spaceAmbient ? rgb(this.desc.spaceAmbient) : [0.05, 0.055, 0.07]; for (let c = 0; c < 3; c++) out[c] = a[c] / Math.PI + (n ? rgb(n.colors?.[0] || [0.3, 0.1, 0.3])[c] * 0.02 * (n.amount ?? 1) : 0); }
      if (cover > 0) {
        const s = this.cloudSunDir, cth = d[0] * s[0] + d[1] * s[1] + d[2] * s[2];
        const k = clamp(cover * 0.8 + 0.2 * cover * cover + 0.25 * cover * (1 - smooth(0, 0.35, d[1])));
        const fwd = 1 + 1.5 * Math.max(0, cth) ** 8 * (1 - cover * 0.7);
        const fade = lerp(1, 0.55, (1 - smooth(0, 0.25, d[1])) * (1 - cover * 0.6));
        for (let c = 0; c < 3; c++) out[c] = lerp(out[c], this.cloudAvg[c] * fwd, k * fade);
      }
      return out;
    }
    const h = this.clear([d[0], 0.01, d[2]], [0, 0, 0]);
    const t = smooth(0, 0.25, -d[1]);
    for (let c = 0; c < 3; c++) out[c] = lerp(lerp(h[c], this.cloudAvg[c], cover * 0.8), this.groundRad[c], t);
    return out;
  }

  // Equirect image, row 0 = zenith, in the same units as the visible sky.
  environment({ width = this.q.envW, sun = false } = {}) {
    const w = width, h = width >> 1, data = new Float32Array(w * h * 3), d = [0, 0, 0], o = [0, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      equirectDir((x + 0.5) / w, 1 - (y + 0.5) / h, d); this.radiance(d, o);
      data[(y * w + x) * 3] = o[0]; data[(y * w + x) * 3 + 1] = o[1]; data[(y * w + x) * 3 + 2] = o[2];
    }
    if (sun && this.state) {
      const s = this.state, solid = (2 * Math.PI / w) * (Math.PI / h);
      for (const L of s.suns) {
        const u = Math.atan2(L.dir[2], L.dir[0]) / (2 * Math.PI) + 0.5, v = Math.asin(clamp(L.dir[1], -1, 1)) / Math.PI + 0.5;
        const x = Math.min(w - 1, u * w | 0), y = Math.min(h - 1, (1 - v) * h | 0), sa = solid * Math.max(0.05, Math.sqrt(1 - L.dir[1] ** 2));
        for (let c = 0; c < 3; c++) data[(y * w + x) * 3 + c] += L.color[c] * L.intensity / sa;
      }
    }
    return { width: w, height: h, data };
  }
}

function whiteBalance(K) {
  const c = kelvin(K), w = kelvin(5800), o = c.map((v, i) => v / w[i]), m = Math.max(...o);
  return o.map(v => v / m);
}
