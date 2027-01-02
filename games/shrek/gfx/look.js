// Resolves a mood plus env overrides into a flat record of numbers that can be blended.
import { MOODS } from './moods.js';

export function rgb(c) {
  if (Array.isArray(c)) return c.slice(0, 3);
  if (c && c.isColor) return [c.r, c.g, c.b];
  let h;
  if (typeof c === 'number') h = c;
  else if (typeof c === 'string') { let s = c.replace('#', ''); if (s.length === 3) s = s.replace(/./g, '$&$&'); h = parseInt(s, 16); if (Number.isNaN(h)) h = 0x808080; }
  else h = 0x808080;
  return [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map(lin);
}
export const lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
// Inverse of the ACES fit, so authored sky and fog colours land near their swatch.
const AI = [[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]], AO_ = [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]];
const inv3 = m => { const [a, b, c] = m, d = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  return [[b[1] * c[2] - b[2] * c[1], a[2] * c[1] - a[1] * c[2], a[1] * b[2] - a[2] * b[1]], [b[2] * c[0] - b[0] * c[2], a[0] * c[2] - a[2] * c[0], a[2] * b[0] - a[0] * b[2]], [b[0] * c[1] - b[1] * c[0], a[1] * c[0] - a[0] * c[1], a[0] * b[1] - a[1] * b[0]]].map(r => r.map(v => v / d)); };
const iI = inv3(AI), iO = inv3(AO_), mv = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
export const scene = c => mv(iI, mv(iO, c).map(y => { y = Math.min(.95, Math.max(0, y)); const A = 1 - .983729 * y, B = .0245786 - .432951 * y, C = -(.000090537 + .238081 * y); return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A); })).map(v => Math.max(0, v * .6));
const mul = (c, k) => c.map(v => v * k);
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const dirOf = (el, az) => { const e = el * Math.PI / 180, a = az * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };

export function resolveLook(id, over = {}, base = {}) {
  const M = MOODS[id] || MOODS.neutral;
  const L = {
    id: MOODS[id] ? id : 'neutral', hdri: M.hdri, hdriMix: M.hdriMix,
    dir: dirOf(M.sun[0], M.sun[1]), sunCol: rgb(M.sun[2]), sunI: M.sun[3],
    zenith: scene(rgb(M.sky[0])), horizon: scene(rgb(M.sky[1])), glowC: scene(rgb(M.sky[2])),
    ambSky: rgb(M.amb[0]), ambGnd: rgb(M.amb[1]), ambI: M.amb[2],
    fogC: scene(rgb(M.fog[0])), fogD: M.fog[1], fogK: M.fog[2], fogH: 0, fogStart: 0, fogMax: .97, fogSun: M.fogSun,
    mistC: M.mist ? scene(rgb(M.mist[0])) : [0, 0, 0], mistD: M.mist ? M.mist[1] : 0, mistH: M.mist ? M.mist[2] : 3,
    cover: M.clouds[0], cloudLit: scene(rgb(M.clouds[1])), cloudShade: scene(rgb(M.clouds[2])), cirrus: M.cirrus, cloudSea: M.cloudSea || 0,
    exposure: M.exposure, key: M.key, evLo: M.ev[0], evHi: M.ev[1], sat: M.sat, contrast: M.contrast, lift: [...M.lift], gain: [...M.gain], bloom: M.bloom, vignette: M.vignette,
    rim: mul(rgb(M.rim[0]), M.rim[1]), fill: mul(rgb(M.fill[0]), M.fill[1]),
    vol: M.vol, dapple: M.dapple, stars: M.stars, moon: M.moon, disc: M.disc, interior: M.interior, glow: M.glow, soft: M.soft, halo: M.halo, shadow: M.shadow, wet: M.wet, rays: M.rays,
    under: M.under ? mul(rgb(M.under[0]), M.under[1]) : [0, 0, 0], underH: M.under ? M.under[2] : 8, underY: null,
    moonSize: 1, skyI: 1, wind: [.8, .6], hdriRot: 0, backdrop: 0,
  };
  apply(L, base); apply(L, over);
  // authored display colours should survive the mood's exposure
  for (const k of ['zenith', 'horizon', 'glowC', 'fogC', 'mistC', 'cloudLit', 'cloudShade']) L[k] = mul(L[k], 1 / L.exposure);
  return L;
}

function apply(L, o) {
  if (!o) return;
  const s = o.sun;
  if (s) {
    if (s.dir) L.dir = norm(s.dir);
    else if (s.elevation !== undefined || s.azimuth !== undefined) L.dir = dirOf(s.elevation ?? Math.asin(L.dir[1]) * 180 / Math.PI, s.azimuth ?? Math.atan2(L.dir[0], L.dir[2]) * 180 / Math.PI);
    if (s.color !== undefined) L.sunCol = rgb(s.color);
    if (s.intensity !== undefined) L.sunI = s.intensity;
    if (s.shadow !== undefined) L.shadow = +s.shadow;
    if (s.soft !== undefined) L.soft = s.soft;
  }
  if (o.interior !== undefined) L.interior = o.interior ? 1 : 0;
  const f = o.fog;
  if (f === false || f === null) { L.fogD = 0; L.mistD = 0; }
  else if (typeof f === 'number') L.fogD = f;
  else if (f) {
    if (f.color !== undefined) L.fogC = scene(rgb(f.color));
    if (f.density !== undefined) L.fogD = f.density;
    if (f.falloff !== undefined) L.fogK = f.falloff;
    if (f.height !== undefined) L.fogH = f.height;
    if (f.start !== undefined) L.fogStart = f.start;
    if (f.max !== undefined) L.fogMax = f.max;
    if (f.sun !== undefined) L.fogSun = f.sun;
  }
  const m = o.mist;
  if (m === false || m === null) L.mistD = 0;
  else if (m) { if (m.color !== undefined) L.mistC = scene(rgb(m.color)); else if (!L.mistD) L.mistC = L.fogC; L.mistD = m.density ?? (typeof m === 'number' ? m : .03); if (m.height !== undefined) L.mistH = m.height; }
  const a = o.ambient ?? o.amb;
  if (typeof a === 'number') L.ambI = a;
  else if (a && typeof a === 'object') { if (a.sky !== undefined || a.color !== undefined) L.ambSky = rgb(a.sky ?? a.color); if (a.ground !== undefined) L.ambGnd = rgb(a.ground); if (a.intensity !== undefined) L.ambI = a.intensity; }
  const k = o.sky;
  if (k) {
    if (k.zenith !== undefined || k.top !== undefined) L.zenith = scene(rgb(k.zenith ?? k.top));
    if (k.horizon !== undefined) L.horizon = scene(rgb(k.horizon));
    if (k.glow !== undefined) L.glowC = scene(rgb(k.glow));
    if (k.clouds !== undefined) L.cover = k.clouds;
    if (k.cloudColor !== undefined) L.cloudLit = scene(rgb(k.cloudColor));
    if (k.cloudShade !== undefined) L.cloudShade = scene(rgb(k.cloudShade));
    for (const n of ['stars', 'moon', 'cirrus', 'moonSize', 'cloudSea']) if (k[n] !== undefined) L[n] = +k[n];
    if (k.intensity !== undefined) L.skyI = k.intensity;
    if (k.sun !== undefined) L.disc = +k.sun;
  }
  if (o.background !== undefined) { const c = scene(rgb(o.background)); L.zenith = c; L.horizon = c; L.glowC = c; L.cover = 0; L.cirrus = 0; L.disc = 0; L.stars = 0; L.moon = 0; if (!f?.color) L.fogC = c; }
  if (typeof o.hdri === 'string') { L.hdri = o.hdri; L.hdriMix = o.hdriMix ?? .8; }
  else if (o.hdriMix !== undefined) L.hdriMix = o.hdriMix;
  if (o.hdriRot !== undefined) L.hdriRot = o.hdriRot;
  const g = o.grade || {};
  for (const n of ['exposure', 'sat', 'contrast', 'bloom', 'vignette', 'key']) { const v = g[n] ?? o[n]; if (typeof v === 'number') L[n] = v; }
  if (g.saturation !== undefined) L.sat = g.saturation;
  if (g.lift) L.lift = [...g.lift]; if (g.gain) L.gain = Array.isArray(g.gain) ? [...g.gain] : rgb(g.gain);
  if (g.tint !== undefined) L.gain = rgb(g.tint);
  for (const n of ['vol', 'dapple', 'wet', 'glow', 'halo', 'rays']) if (typeof o[n] === 'number') L[n] = o[n];
  if (o.rim !== undefined) L.rim = typeof o.rim === 'number' ? mul(L.rim, o.rim) : mul(rgb(o.rim.color ?? '#ffffff'), o.rim.intensity ?? .6);
  if (o.fill !== undefined) L.fill = typeof o.fill === 'number' ? mul(L.fill, o.fill) : mul(rgb(o.fill.color ?? '#ffffff'), o.fill.intensity ?? .2);
  const u = o.under;
  if (u === false || u === null) L.under = [0, 0, 0];
  else if (u) { L.under = mul(rgb(u.color ?? '#ff5a18'), u.intensity ?? 1.2); L.underH = u.height ?? 10; if (u.y !== undefined) L.underY = u.y; }
  if (Array.isArray(o.wind)) L.wind = [o.wind[0], o.wind[o.wind.length - 1]];
  else if (typeof o.wind === 'number') L.wind = [.8 * o.wind, .6 * o.wind];
}

export function blendLook(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  const o = {};
  for (const k in b) {
    const x = a[k], y = b[k];
    if (typeof y === 'number' && typeof x === 'number') o[k] = x + (y - x) * t;
    else if (Array.isArray(y) && Array.isArray(x)) o[k] = y.map((v, i) => x[i] + (v - x[i]) * t);
    else o[k] = t < .5 ? x : y;
  }
  // the sun travels along an arc
  const el = v => Math.asin(Math.max(-1, Math.min(1, v[1]))), az = v => Math.atan2(v[0], v[2]);
  let da = az(b.dir) - az(a.dir); da -= Math.PI * 2 * Math.round(da / (Math.PI * 2));
  const e = el(a.dir) + (el(b.dir) - el(a.dir)) * t, z = az(a.dir) + da * t;
  o.dir = [Math.sin(z) * Math.cos(e), Math.sin(e), Math.cos(z) * Math.cos(e)];
  o.mixFrom = a.hdri; o.mixTo = b.hdri; o.mixT = t;
  if (!a.mistD && b.mistD) o.mistC = b.mistC; if (a.mistD && !b.mistD) o.mistC = a.mistC;
  return o;
}
