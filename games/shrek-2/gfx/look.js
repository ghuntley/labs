// Turns a lighting preset plus overrides into numbers the renderer can blend. Pure logic.
import { PRESETS, mergeLook } from './presets.js';
import { GRADE } from './gradedata.js';
import { HDRI } from './hdridata.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const luma = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const norm3 = c => { const l = Math.max(luma(c), 1e-4); return mul(c, 1 / l); };
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const NAMES = { white: '#ffffff', black: '#000000', red: '#ff0000', orange: '#ffa500', yellow: '#ffff00', green: '#008000', blue: '#0000ff', purple: '#800080', pink: '#ffc0cb', gold: '#ffd700', gray: '#808080', grey: '#808080', cyan: '#00ffff', magenta: '#ff00ff' };

// Any colour spelling -> sRGB 0..1, or null.
export function srgb(c) {
  if (c === undefined || c === null || c === false) return null;
  if (typeof c === 'number') return [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
  if (c.isColor) return [c.r, c.g, c.b].map(v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  if (typeof c === 'string') {
    let s = c.trim().toLowerCase(); s = NAMES[s] || s;
    if (s[0] === '#') { let h = s.slice(1); if (h.length <= 4) h = [...h.slice(0, 3)].map(x => x + x).join(''); return srgb(parseInt(h.slice(0, 6), 16) || 0); }
    if (s.startsWith('0x')) return srgb(parseInt(s, 16));
    const n = s.match(/[\d.]+/g); if (!n || n.length < 3) return null;
    const v = n.slice(0, 3).map(Number); return s.startsWith('rgb') ? mul(v, 1 / 255) : srgb(v);
  }
  if (c.length >= 3) { const v = [+c[0], +c[1], +c[2]]; return v.some(x => x > 1) ? mul(v, 1 / 255) : v; }
  return null;
}
export const linear = (c, d = [1, 1, 1]) => { const s = srgb(c); return s ? s.map(lin) : d; };

// The tone curve used by the post chain (ACES fitted, as three.js applies it).
export const TONE_GAIN = 1 / 0.6;
const fit = x => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
const unfit = y => { const a = 1 - 0.983729 * y, b = 0.0245786 - 0.432951 * y, c = -(0.000090537 + 0.238081 * y); return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a); };
const IN_M = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]], OUT_M = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const mv = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const inv = m => { const [a, b, c] = m, d = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  return [[b[1] * c[2] - b[2] * c[1], a[2] * c[1] - a[1] * c[2], a[1] * b[2] - a[2] * b[1]], [b[2] * c[0] - b[0] * c[2], a[0] * c[2] - a[2] * c[0], a[2] * b[0] - a[0] * b[2]], [b[0] * c[1] - b[1] * c[0], a[1] * c[0] - a[0] * c[1], a[0] * b[1] - a[1] * b[0]]].map(r => r.map(v => v / d)); };
const IN_I = inv(IN_M), OUT_I = inv(OUT_M);
export const tone = x => clamp(fit(x * TONE_GAIN));
export const toneRGB = c => mv(OUT_M, mv(IN_M, mul(c, TONE_GAIN)).map(fit)).map(v => clamp(v));
// Scene value that shows up as display-linear y.
export const untone = y => unfit(clamp(y, 0, 0.95)) / TONE_GAIN;
// A colour as it should look on screen -> scene light.
export function seen(c, k = 1, d = [0.5, 0.5, 0.5]) {
  const s = srgb(c); if (!s) return d;
  let l = mv(OUT_I, s.map(lin)).map(v => Math.max(v, 0));
  const top = Math.max(...l); if (top > 0.9) l = mul(l, 0.9 / top); // keep the hue of very bright colours
  const r = mv(IN_I, l.map(v => unfit(v) / TONE_GAIN)).map(v => Math.max(v, 0));
  const m = Math.max(...r);
  return mul(r, (m > 6 ? 6 / m : 1) * k);
}

const dirFrom = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };
const vec = v => (v && v.length >= 3 ? [+v[0], +v[1], +v[2]] : v && v.x !== undefined ? [v.x, v.y, v.z] : null);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v) && !v.isColor;
const num = (v, d) => (v === undefined || v === null ? d : v === true ? 1 : v === false ? 0 : Number.isFinite(+v) ? +v : d);

// Accepts the loose spellings people reach for.
function tidy(o) {
  if (!o) return {};
  const r = {};
  for (const k in o) if (o[k] !== undefined) r[k] = o[k];
  if (r.sky !== undefined && !isObj(r.sky)) r.sky = r.sky === false || r.sky === null ? { off: true } : PRESETS[r.sky] ? { preset: r.sky } : { color: r.sky };
  if (r.fog !== undefined && !isObj(r.fog)) r.fog = r.fog === false || r.fog === null ? { density: 0 } : typeof r.fog === 'number' && r.fog < 1 ? { density: r.fog } : { color: r.fog };
  for (const k of ['ambient', 'bounce', 'rim', 'fill', 'sun']) if (r[k] !== undefined && !isObj(r[k])) r[k] = r[k] === false ? { intensity: 0 } : typeof r[k] === 'number' && r[k] <= 20 ? { intensity: r[k] } : { color: r[k] };
  if (r.hdri !== undefined && isObj(r.hdri)) { const h = r.hdri; r.hdri = h.id || h.name; r.ambient = { ...(h.intensity !== undefined ? { intensity: h.intensity } : {}), ...(h.color ? { color: h.color } : {}), ...r.ambient }; }
  const g = { ...r.grade };
  for (const k of ['exposure', 'saturation', 'contrast', 'vignette', 'bloom', 'warmth', 'grain']) if (typeof r[k] === 'number') { g[k] = r[k]; delete r[k]; }
  if (g.sat !== undefined) g.saturation = g.sat;
  if (g.tint !== undefined && g.gain === undefined) g.gain = g.tint;
  r.grade = g;
  if (r.clouds !== undefined) { r.sky = { clouds: r.clouds, ...r.sky }; delete r.clouds; }
  if (r.volumetric !== undefined) r.vol = r.volumetric;
  if (r.wetness !== undefined) r.wet = r.wetness;
  if (r.sun) { r.sun = { ...r.sun }; if (r.sun.direction && !r.sun.dir) r.sun.dir = r.sun.direction; if (r.sun.dir) { delete r.sun.az; delete r.sun.el; } }
  if (r.fog) { r.fog = { ...r.fog }; if (r.fog.near !== undefined && r.fog.far !== undefined && r.fog.density === undefined) { r.fog.start = r.fog.near; r.fog.density = 2.5 / Math.max(1, r.fog.far - r.fog.near); } }
  return r;
}

function windOf(w, d) {
  if (w === undefined || w === null) return [0.8 * d, 0.6 * d];
  if (typeof w === 'number') return [0.8 * w, 0.6 * w];
  if (Array.isArray(w)) return w.length >= 3 ? [w[0], w[2]] : [w[0], w[1]];
  const dir = vec(w.dir) || [0.8, 0, 0.6], s = num(w.strength ?? w.speed, d), l = Math.hypot(dir[0], dir[2]) || 1;
  return [dir[0] / l * s, dir[2] / l * s];
}

// Grade derived from what was measured in the film.
export function measured(id) {
  const m = GRADE[id]; if (!m) return null;
  const soft = (c, k) => norm3(c.map(v => clamp(1 + (v - 1) * k, 0.9, 1.1)));
  const span = (m.p90 - m.p10) / Math.max(m.luma, 20);
  return {
    // the reference frames run dark; keep their order but lift the low end so play stays readable
    target: 40 + m.luma * 0.78,
    saturation: clamp(1.0 + (m.sat - 0.5) * 0.3, 0.9, 1.08),
    chroma: clamp(m.sat + 0.04, 0.3, 0.72),
    contrast: clamp(1.13 + (span - 1.3) * 0.08, 1.08, 1.2),
    shade: soft(m.shade, 0.1), high: soft(m.high, 0.12),
    lift: clamp((m.p10 - 30) / 255 * 0.08, 0, 0.006),
  };
}

// Scene-linear mean that displays at about `target` (0..255).
export const sceneLevel = target => { const t = target / 255; return untone(t <= 0.04045 ? t / 12.92 : ((t + 0.055) / 1.055) ** 2.4); };
function balance(P, target) {
  const energy = num(P.ambient.intensity, 0.5) * luma(mix3(norm3(linear(P.ambient.color)), [1, 1, 1], 0.3)) + num(P.sun.intensity, 3) * luma(mix3(linear(P.sun.color), [1, 1, 1], 0.15)) / Math.PI * 0.5;
  const typical = P.interior ? 0.3 : 0.2; // share of that energy a typical frame returns
  return clamp((sceneLevel(target) / (energy * typical)) ** 0.85, 0.3, 1.6);
}

// `home` is the stage's own lighting id. `env` was written for it; when a scene calls for a preset of the
// other sort (stepping out of the tavern into moonlight, or into a bakehouse from the street) the preset decides.
export function resolve(id, env = {}, over = {}, home = null) {
  const base = PRESETS[id] || PRESETS.day;
  const E = tidy(env), O = tidy(over), H = PRESETS[home];
  if (H && H !== base && !!H.interior !== !!base.interior) {
    delete E.interior; delete E.hdri; delete E.fog; delete E.ambient; delete E.rim; delete E.fill; delete E.bounce; delete E.vol; delete E.dapple; delete E.gaps; delete E.shape; delete E.lampReach; delete E.shotLight; E.grade = {};
    if (E.sun) { E.sun = { ...E.sun }; for (const k of ['color', 'intensity', 'shadow', 'soft']) delete E.sun[k]; }
    if (E.sky && !E.sky.preset) { const { moonDir, moonSize, sunDir } = E.sky; E.sky = { ...(moonDir ? { moonDir } : {}), ...(moonSize ? { moonSize } : {}), ...(sunDir ? { sunDir } : {}) }; }
  }
  // An outdoor preset asked for inside a room: the weather stays outside.
  let B0 = base;
  if ((O.interior ?? E.interior) && !base.interior) B0 = { ...base, wet: 0, snow: 0, dapple: 0, rays: 0, vol: Math.min(base.vol, 0.6), wind: 0.15, lightning: base.lightning * 0.5, fog: { ...base.fog, density: Math.min(base.fog.density, 0.008), max: 0.5 } };
  let P = mergeLook(B0, E); P = mergeLook(P, O);
  if ((O.sun?.az !== undefined || O.sun?.el !== undefined) && !O.sun.dir) P.sun = { ...P.sun, dir: null };
  const interior = !!P.interior;

  // sky: interiors borrow the sky of an outdoor preset
  let S = P.sky, skySun = P.sun, skyOf = base;
  const borrow = S.preset || (base.interior ? (O.outside || E.outside || (H && !H.interior && home !== 'neutral' ? home : base.outside)) : null);
  if (borrow && PRESETS[borrow]) {
    const B = skyOf = PRESETS[borrow];
    S = { ...B.sky, ...E.sky, ...O.sky };
    skySun = { ...B.sun };
  }
  const gain = num(S.gain, 1);
  let top, mid, hor;
  if (S.color !== undefined && srgb(S.color)) {
    const c = seen(S.color, gain);
    hor = S.horizon && (O.sky?.horizon || E.sky?.horizon) ? seen(S.horizon, gain) : c;
    top = (O.sky?.top || E.sky?.top || S.zenith) ? seen(S.zenith || S.top, gain) : mul(c, 0.6);
    mid = (O.sky?.mid || E.sky?.mid) ? seen(S.mid, gain) : mix3(hor, top, 0.5);
  } else {
    top = seen(S.zenith || S.top, gain); hor = seen(S.horizon, gain);
    const own = { ...E.sky, ...O.sky }, given = (own.top || own.zenith || own.horizon) && !own.mid;
    mid = S.mid && !given ? seen(S.mid, gain) : mix3(hor, top, 0.5);
  }

  let sunDir = unit(vec(P.sun.dir) || dirFrom(num(P.sun.az, 35), num(P.sun.el, 45)));
  // A stage fixes where the light comes from; a low-sun preset still brings it down toward the horizon.
  if (vec(E.sun?.dir) && !vec(O.sun?.dir) && !interior && base.sun.el <= 24 && E.sun.keep !== true) {
    const flat = Math.hypot(sunDir[0], sunDir[2]), el = Math.asin(clamp(sunDir[1], -1, 1)) * 180 / Math.PI;
    if (flat > 0.1 && el > base.sun.el + 6) sunDir = dirFrom(Math.atan2(sunDir[0], sunDir[2]) * 180 / Math.PI, base.sun.el + Math.min(8, 3 + (el - base.sun.el - 6) * 0.3));
  }
  const sunC = mix3(linear(P.sun.color), [1, 1, 1], interior ? 0.25 : 0.15);
  // Presets are balanced so that a typical scene lands near the brightness measured in the film.
  // The balance comes from the preset alone, so overrides keep their relative effect.
  const M0 = measured(base.grade.from || id), goal = base.grade.target ?? M0?.target, bal = base.balance ?? (goal ? balance(base, goal) : 1);
  // Shape: move light out of the surroundings and into the key, keeping the sum, so forms read clearly.
  const s0 = num(P.sun.intensity, 3) * bal, a0 = num(P.ambient.intensity, 0.5) * bal;
  const shape = clamp(num(P.shape, 0), 0, 0.9), sunE = s0 * luma(sunC) / Math.PI * 0.5;
  const moved = sunE > 1e-4 ? a0 * shape : 0;
  const sunI = s0 * (1 + Math.min(moved / Math.max(sunE, 1e-4), 1.5));
  // the disc in the sky follows the key light unless told otherwise
  let discDir = vec(S.sunDir) ? unit(vec(S.sunDir)) : borrow && !vec(P.sun.dir) ? dirFrom(skySun.az, skySun.el) : sunDir;
  const moon = num(S.moon, 0);
  const moonDir = vec(S.moonDir) ? unit(vec(S.moonDir)) : discDir;
  const keyDir = sunDir[1] < 0.12 ? unit([sunDir[0], Math.max(0.12, 0.2 * Math.hypot(sunDir[0], sunDir[2])), sunDir[2]]) : sunDir;

  const A = P.ambient, ambC = mix3(norm3(linear(A.color)), [1, 1, 1], 0.3), ambI = a0 - moved;
  const amb = mul(ambC, ambI), groundAlb = linear(A.ground || '#706050');
  const sunL = mul(sunC, sunI);
  const lit = [0, 1, 2].map(i => groundAlb[i] * (sunL[i] * Math.max(keyDir[1], 0.2) / Math.PI + amb[i]));
  const B = P.bounce || {}, bounce = B.color ? mul(norm3(linear(B.color)), num(B.intensity, 0.2) * Math.max(0.25, a0 + s0 * 0.12)) : mul(lit, num(B.intensity, 0.2) * 2.2);
  const scale = 0.35 + 0.65 * clamp((a0 + s0 / Math.PI * 0.6) / 1.1, 0.2, 1.3);
  const rim = mul(linear(P.rim.color), num(P.rim.intensity, 0.4) * scale);
  const fill = mul(linear(P.fill.color), num(P.fill.intensity, 0.25) * scale);

  const F = P.fog, fogC = F.color !== undefined && srgb(F.color) ? seen(F.color) : mul(hor, 0.95);
  const G = P.grade, M = measured(G.from || id) || { target: 90, saturation: 1, chroma: 0, contrast: 1, shade: [1, 1, 1], high: [1, 1, 1], lift: 0 };
  // the moon stands in for the sun unless the preset itself shows both
  const both = !!skyOf.sky.moonDir || (!!vec(S.sunDir) && !!vec(S.moonDir));
  const ownFog = O.fog?.color !== undefined || E.fog?.color !== undefined;
  const farC = interior && !ownFog ? (borrow && skyOf.fog.color ? seen(skyOf.fog.color) : mul(hor, 0.95)) : fogC;
  const w = num(G.warmth, 0);
  const g3 = (v, d) => (Array.isArray(v) ? v : v !== undefined ? norm3(linear(v)) : d);
  const gainC = g3(G.gain, [1, 1, 1]);
  let wind = windOf(P.wind, 1);
  // a stage's breeze sets the direction; a gale in the preset still blows hard
  if (E.wind !== undefined && O.wind === undefined && typeof base.wind === 'number' && base.wind > 1.5) { const l = Math.hypot(...wind) || 1; if (l < base.wind) wind = wind.map(v => v / l * base.wind); }
  const dens = num(F.density, 0.002);
  const clouds = num(S.clouds, 0.3);
  // a wooded stage keeps openings in its canopy under any sky
  const wood = Math.max(num(P.dapple, 0), (H?.dapple || 0) * 0.8);

  const shot = [base.shotLight, E.shotLight, O.shotLight].filter(v => v !== undefined);
  return {
    shotLight: shot.length ? shot : null,
    lampShadows: clamp(num(P.lampShadows, 1), 0, 1.5), penumbra: Math.max(0, num(P.sun.penumbra, 1)),
    bake: isObj(P.bake) ? P.bake : null, bakeK: clamp(num(isObj(P.bake) ? P.bake.strength : P.bake, 1), 0, 1),
    id: PRESETS[id] ? id : 'day', interior, hdri: HDRI[P.hdri] ? P.hdri : base.hdri, skyOff: !!S.off, shadowRange: num(P.shadowRange ?? P.sun.range, 0), shadowReach: num(P.sun.reach, 0),
    dir: keyDir, sun: sunL, shadow: clamp(num(interior && !base.interior && O.sun?.shadow === undefined && E.sun?.shadow === undefined ? 0.8 : P.sun.shadow, 1)), soft: num(P.sun.soft, 1.6),
    discDir, disc: moon > 0 && !both ? 0 : num(skySun.disc, 1) * (S.sun === false ? 0 : 1), discSize: num(S.sunSize ?? skySun.size, 1.6) * Math.PI / 180,
    discC: norm3(linear(skySun.color)), glowC: seen(S.glow, gain), glow: num(S.glowStrength ?? skySun.glow, 0.5), glowSize: num(S.glowSize, 1),
    top, mid, hor, ground: seen(S.ground, gain), stars: num(S.stars, 0), moon, moonDir, moonSize: num(S.moonSize, 5) * Math.PI / 180,
    clouds, cloudC: seen(S.cloudColor, gain), cloudS: seen(S.cloudShade, gain), cloudScale: num(S.cloudScale, 1), cirrus: num(S.cirrus, 0.2),
    amb, groundLit: lit, hdriMix: num(A.hdriMix, 0.5), bounce, rim, fill,
    fogC, farC, indoors: interior ? 1 : 0, fogD: dens, fogFall: num(F.falloff, 0.015), fogH: num(F.height, 0), fogMax: num(F.max, 0.92), fogStart: num(F.start, 5),
    fogSun: mul(norm3(sunC), num(F.sun, 0.5) * Math.min(1, sunI / 2.5) * Math.max(0.08, luma(fogC)) * 1.2),
    exposure: num(G.exposure, 1), sat: num(G.saturation, M.saturation), con: num(G.contrast, M.contrast), vig: num(G.vignette, 0.3),
    bloom: num(G.bloom, 0.06), thr: num(G.threshold, 1.2), grain: num(G.grain, 0.012),
    shade: g3(G.shade, M.shade), high: g3(G.high, M.high), gain: [gainC[0] * (1 + w * 0.12), gainC[1], gainC[2] * (1 - w * 0.12)],
    lift: num(G.lift, M.lift), chroma: num(G.chroma, O.grade.saturation !== undefined || E.grade.saturation !== undefined ? 0 : M.chroma), target: num(G.target, M.target) / 255, adapt: num(G.adapt, 0.6),
    vol: num(P.vol, 0.5), rays: num(P.rays, 0.3), haze: num(P.haze, 0.5), dapple: num(P.dapple, 0), gaps: interior ? 0 : num(P.gaps, wood > 0 ? 0.45 + 0.4 * wood : 0), wet: num(P.wet, 0), snow: num(P.snow, 0),
    age: num(P.age ?? P.weathering, 1), windX: wind[0], windZ: wind[1], lightning: num(P.lightning, 0), pulse: num(P.pulse, 0), cycle: num(P.cycle, 0),
    tv: num(P.tv, 0), glowK: num(P.glow, 1), lamps: num(P.lamps, 1) * (0.5 + 0.5 * Math.min(bal, 1.2)), lampReach: num(P.lampReach, 1), contact: num(P.contact, 1), gi: num(P.gi, 0.6),
  };
}

export function blend(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  const o = {};
  for (const k in b) {
    const x = a[k], y = b[k];
    if (typeof y === 'number') o[k] = lerp(x, y, t);
    else if (Array.isArray(y) && k !== 'shotLight') { o[k] = mix3(x, y, t); if (k === 'dir' || k === 'discDir' || k === 'moonDir') o[k] = unit(o[k]); }
    else o[k] = t < 0.5 ? x : y;
  }
  return o;
}
