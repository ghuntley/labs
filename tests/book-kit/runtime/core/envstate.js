// Turns a resolved environment descriptor into the numbers both backends light with:
// sun, ambient harmonics, fog and the panorama used for reflections.
import { resolveEnvironment, resolveLook, mix } from './descriptors.js';
import { skyFunction, renderPano, projectSH, shFromFunction, extractSun, rotateSH, rotateY, panoStats, downsample, readHdriPack, parseHDR, asPano, tameHighlights, withGround } from './hdri.js';
import { hemisphereSH, evalSH, luminance } from './lighting.js';
import { smooth, clamp } from './util.js';

export const SKY_TARGET_E = 1.4; // upward irradiance an HDRI is normalised to

// Loads `hdri.src`: a kit pack or a Radiance .hdr.
export async function loadHdri(assets, src) {
  if (/\.hdr($|\?)/i.test(src)) return { pano: parseHDR(await assets.bytes(src)), sun: null };
  return readHdriPack(await assets.pack(src));
}

const sunCache = new WeakMap(), tameCache = new WeakMap();
const cachedSun = p => { let r = sunCache.get(p); if (!r) sunCache.set(p, (r = extractSun(p))); return r; };
const cachedTame = p => { let r = tameCache.get(p); if (!r) tameCache.set(p, (r = tameHighlights(p))); return r; };

// Derives lighting from a descriptor. `hdri` is the loaded { pano, sun } for desc.hdri, `measured` a
// small panorama read back from desc.sky.texture or desc.hdri.texture.
export function deriveEnvironment(desc, { hdri = null, measured = null, width = 256 } = {}) {
  const sun = { ...desc.sun, dir: [...desc.sun.dir], color: [...desc.sun.color] };
  let ownSun = false, pano = null, gain = 1, rotation = desc.sky.rotation || 0, sh = null, source = 'sky', texture = null, background = null;
  const H = desc.hdri, S = desc.sky;
  let bgGain = 1;
  if (H && (hdri || H.data || measured)) {
    source = 'hdri';
    const orig = hdri?.pano || asPano(H.data) || measured; let p = orig, s = hdri?.sun || null;
    const own = !s && H.extractSun && !hdri?.meta;
    if (own) ({ pano: p, sun: s } = cachedSun(p));
    if (own) p = cachedTame(p);
    const raw = hdri?.sh && !H.data ? Float32Array.from(hdri.sh) : projectSH(p);
    const up = luminance(...evalSH(raw, 0, 1, 0));
    gain = (H.normalize && up > 1e-5 ? (desc.indoor && !H.background ? 0.5 : SKY_TARGET_E) / up : 1) * H.intensity;
    bgGain = gain * (H.backgroundIntensity ?? 1);
    const given = k => (desc.sunKeys ? desc.sunKeys.includes(k) : desc.sunGiven);
    if (H.rotation === 'auto') rotation = s && given('dir') ? Math.atan2(s.dir[2], s.dir[0]) - Math.atan2(sun.dir[2], sun.dir[0]) : 0;
    else rotation = +H.rotation || 0;
    if (s) {
      if (!given('dir')) sun.dir = rotateY(s.dir, rotation);
      if (!given('color')) sun.color = [...s.color];
      if (!given('intensity')) sun.intensity = Math.min(s.intensity * gain * (H.sun ?? 1), 12 * Math.max(1, H.intensity));
    } else if (!given('intensity') && !given('dir') && H.extractSun) sun.intensity = 0;
    // The visible sky keeps its glow around the sun; only the lighting copy loses it.
    background = own && s ? orig : p; ownSun = own && !!s && (!given('dir') || (H.rotation === 'auto' && Math.abs(s.dir[1] - sun.dir[1]) < 0.08));
    if (own && s && !ownSun) background = p;
    let lit = downsample(p, Math.max(width, 64));
    const dn = evalSH(raw, 0, -1, 0), skyOnly = luminance(...dn) > up * 0.3 && dn[2] >= dn[0] * 0.95;
    if (own && H.ground !== false && (H.ground || skyOnly)) {
      // Sky-only captures carry a bright mirrored lower half. Light the scene from plausible ground instead.
      const alb = H.ground ? [].concat(H.ground) : [0.2, 0.18, 0.15], upE = evalSH(raw, 0, 1, 0);
      const g = [0, 1, 2].map(c => ((upE[c] + (sun.color[c] * sun.intensity * Math.max(sun.dir[1], 0) * 0.8) / gain) * (alb[c] ?? alb[0])) / Math.PI);
      lit = withGround(lit, g);
      sh = rotateSH(projectSH(lit), rotation).map(v => v * gain);
    } else sh = rotateSH(raw, rotation).map(v => v * gain);
    pano = lit;
    if (!hdri && !H.data) { texture = H.texture; pano = null; sh = rotateSH(raw, rotation).map(v => v * gain); }
  } else if (S.data || S.texture || S.sh) {
    source = 'custom'; gain = S.intensity ?? 1;
    const p = asPano(S.data) || measured;
    if (S.sh) sh = Float32Array.from(S.sh, v => v * gain); else if (p) sh = rotateSH(projectSH(p), rotation).map(v => v * gain);
    if (S.data) { pano = downsample(p, Math.max(width, 64)); background = p; } else texture = S.texture || null;
    if (!p && !texture) pano = renderPano((x, y, z, o) => { for (let c = 0; c < 3; c++) o[c] = Math.max(0, S.sh[c] + 1.5 * (S.sh[3 + c] * x + S.sh[6 + c] * y + S.sh[9 + c] * z)) / Math.PI; return o; }, 64);
  } else {
    const f = skyFunction(S, sun);
    sh = shFromFunction((x, y, z, o) => f(x, y, z, o, 3), 512);
    if (width) pano = renderPano(f, Math.min(width, 256), 4);
    rotation = 0;
  }
  const small = pano ? downsample(pano, 64) : measured;
  let horizon = small ? panoStats(small).horizon.map(v => v * gain) : evalSH(sh, 1, 0, 0).map(v => v / Math.PI);

  // explicit ambient replaces the sky's, and tints reflections to match
  let tint = [1, 1, 1]; const A = desc.ambient;
  if (A.sky || A.ground) {
    const up = A.sky || evalSH(sh, 0, 1, 0), dn = A.ground || up.map(v => v * 0.3), own = hemisphereSH(up, dn);
    for (let c = 0; c < 3; c++) tint[c] = sh[c] > 1e-5 ? clamp(own[c] / sh[c], 0, 8) : 1;
    if (luminance(sh[0], sh[1], sh[2]) < 1e-5) { pano = renderPano((x, y, z, o) => { const t = smooth(-0.2, 0.2, y); for (let c = 0; c < 3; c++) o[c] = (dn[c] + (up[c] - dn[c]) * t) / Math.PI; return o; }, 64); gain = 1; tint = [1, 1, 1]; texture = null; }
    sh = own;
  }
  if (A.intensity !== 1) { sh = sh.map(v => v * A.intensity); tint = tint.map(v => v * A.intensity); }
  if (source !== 'hdri') bgGain = gain;
  return { sun, sh: Float32Array.from(sh), pano, gain, bgGain, ownSun, tint, rotation, source, texture, background, horizon, small };
}

// Light admitted to an interior through its openings. Voxelised reveals swallow part of it, and a strictly
// physical interior is 5-7 stops below the outdoors, which neither a camera nor a game shows. `sky` and
// `bounce` scale what the solver gathers; `outside` scales the visible sky and the light on geometry
// beyond the room, so windows keep some detail.
export const INDOOR = { sky: 2.2, bounce: 1.25, outside: 0.6 };
// How much an environment reads as daylight, 0..1, from sun intensity and upward sky irradiance.
export const daylightOf = (sun, sky) => clamp(Math.max((sun - 1) / 2, (sky - 0.3) / 0.5));
// `daylight` 0..1 fades the compensation out for lamp-lit rooms at night.
export function giGains(desc, o = {}, daylight = 1) {
  const k = desc.indoor ? clamp(daylight) : 0;
  return { sky: (o.sky ?? desc.gi.sky ?? 1) * (1 + (INDOOR.sky - 1) * k), bounce: (o.bounce ?? desc.gi.bounce ?? 1) * (1 + (INDOOR.bounce - 1) * k) };
}

// Authored haze passes unchanged up to a knee; beyond it only part of the excess counts, so that
// generous values thicken the air without veiling the picture.
export function fitHaze(d, indoor) {
  if (!(d > 0)) return 0;
  const k = indoor ? 0.03 : 0.006;
  return d <= k ? d : k + (d - k) * 0.35;
}

// Writes derived values into engine.env.
export function applyToEnv(env, desc, d) {
  env.sunDir.fromArray(d.sun.dir).normalize(); env.sunColor.setRGB(...d.sun.color); env.sunIntensity = d.sun.intensity;
  env.sky = evalSH(d.sh, 0, 1, 0); env.ground = evalSH(d.sh, 0, -1, 0); env.sh = Float32Array.from(d.sh);
  const fc = desc.fog.color || (desc.indoor ? evalSH(d.sh, 0, 0, 0).map(v => v / Math.PI) : d.horizon);
  env.fogColor.setRGB(fc[0], fc[1], fc[2]); env.fogDensity = desc.fog.density;
  env.wind.fromArray(desc.wind); env.wet = desc.wet; env.snow = desc.snow; env.rain = desc.rain; env.dust = desc.dust || 0; env.indoor = !!desc.indoor;
  env.groundY = desc.groundY; env.glow = desc.glow ?? 1; env.cloud = desc.cloud ?? desc.sky.clouds ?? 0;
}

// Holds current descriptors and crossfades between them.
export class EnvState {
  constructor() { this.env = resolveEnvironment('default'); this.look = resolveLook('neutral'); this.lookFrom = null; this.lookT = 1; this.lookDur = 0; this.lookNow = this.look; }
  setEnv(desc, partial = false) { this.env = resolveEnvironment(desc, partial ? this.env : null); return this.env; }
  setLook(desc, seconds = 0, partial = false) {
    const next = resolveLook(desc, partial ? this.look : null);
    this.lookFrom = seconds > 0 ? this.lookNow : null; this.look = next; this.lookT = seconds > 0 ? 0 : 1; this.lookDur = seconds;
    if (!this.lookFrom) this.lookNow = next;
    return next;
  }
  // Returns true while the look is changing.
  step(dt) {
    if (!this.lookFrom) return false;
    this.lookT = Math.min(1, this.lookT + dt / this.lookDur);
    this.lookNow = this.lookT >= 1 ? this.look : mix(this.lookFrom, this.look, smooth(0, 1, this.lookT));
    if (this.lookT >= 1) this.lookFrom = null;
    return true;
  }
}
