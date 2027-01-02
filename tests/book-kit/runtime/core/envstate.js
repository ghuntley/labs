// Turns a resolved environment descriptor into the numbers both backends light with:
// sun, ambient harmonics, fog and the panorama used for reflections.
import { resolveEnvironment, resolveLook, mix } from './descriptors.js';
import { skyFunction, renderPano, projectSH, shFromFunction, extractSun, rotateSH, rotateY, panoStats, downsample, readHdriPack, parseHDR, asPano } from './hdri.js';
import { hemisphereSH, evalSH, luminance } from './lighting.js';
import { smooth, clamp } from './util.js';

export const SKY_TARGET_E = 1.4; // upward irradiance an HDRI is normalised to

// Loads `hdri.src`: a kit pack or a Radiance .hdr.
export async function loadHdri(assets, src) {
  if (/\.hdr($|\?)/i.test(src)) return { pano: parseHDR(await assets.bytes(src)), sun: null };
  return readHdriPack(await assets.pack(src));
}

// Derives lighting from a descriptor. `hdri` is the loaded { pano, sun } for desc.hdri, `measured` a
// small panorama read back from desc.sky.texture or desc.hdri.texture.
export function deriveEnvironment(desc, { hdri = null, measured = null, width = 256 } = {}) {
  const sun = { ...desc.sun, dir: [...desc.sun.dir], color: [...desc.sun.color] };
  let pano = null, gain = 1, rotation = desc.sky.rotation || 0, sh = null, source = 'sky', texture = null, background = null;
  const H = desc.hdri, S = desc.sky;
  if (H && (hdri || H.data || measured)) {
    source = 'hdri';
    let p = hdri?.pano || asPano(H.data) || measured, s = hdri?.sun || null;
    if (!s && H.extractSun && !hdri?.meta) ({ pano: p, sun: s } = extractSun(p));
    const raw = hdri?.sh && !H.data ? Float32Array.from(hdri.sh) : projectSH(p);
    const up = luminance(...evalSH(raw, 0, 1, 0));
    gain = (H.normalize && up > 1e-5 ? (desc.indoor && !H.background ? 0.5 : SKY_TARGET_E) / up : 1) * H.intensity;
    if (H.rotation === 'auto') rotation = s && desc.sunGiven ? Math.atan2(s.dir[2], s.dir[0]) - Math.atan2(sun.dir[2], sun.dir[0]) : 0;
    else rotation = +H.rotation || 0;
    if (s && !desc.sunGiven) { sun.dir = rotateY(s.dir, rotation); sun.color = [...s.color]; sun.intensity = Math.min(s.intensity * gain, 12); }
    else if (!s && !desc.sunGiven && H.extractSun) sun.intensity = 0;
    sh = rotateSH(raw, rotation).map(v => v * gain);
    pano = downsample(p, Math.max(width, 64)); background = p;
    if (!hdri && !H.data) { texture = H.texture; pano = null; }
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
  return { sun, sh: Float32Array.from(sh), pano, gain, tint, rotation, source, texture, background, horizon, small };
}

// Writes derived values into engine.env.
export function applyToEnv(env, desc, d) {
  env.sunDir.fromArray(d.sun.dir).normalize(); env.sunColor.setRGB(...d.sun.color); env.sunIntensity = d.sun.intensity;
  env.sky = evalSH(d.sh, 0, 1, 0); env.ground = evalSH(d.sh, 0, -1, 0); env.sh = Float32Array.from(d.sh);
  const fc = desc.fog.color || (desc.indoor ? evalSH(d.sh, 0, 0, 0).map(v => v / Math.PI) : d.horizon);
  env.fogColor.setRGB(fc[0], fc[1], fc[2]); env.fogDensity = desc.fog.density;
  env.wind.fromArray(desc.wind); env.wet = desc.wet; env.snow = desc.snow; env.rain = desc.rain; env.dust = desc.dust || 0; env.indoor = !!desc.indoor;
  env.groundY = desc.groundY; env.cloud = desc.cloud ?? desc.sky.clouds ?? 0;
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
