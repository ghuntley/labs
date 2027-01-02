// Resolves a mood plus env overrides into a flat record of numbers that can be blended.
import { MOODS } from './moods.js';
import { fitLook } from './grade.js';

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
export const mag = c => (c[0] * .2126 + c[1] * .7152 + c[2] * .0722 + Math.max(c[0], c[1], c[2])) / 2;
const hue = c => { const m = mag(c) || 1; return c.map(v => v / m); };
// Near-white swatches invert to huge, lopsided values; light added on top of the scene is held in range.
export const tame = (c, max) => { const m = Math.max(c[0], c[1], c[2]); if (m <= max) return c; const k = (max + (m - max) / (1 + (m - max) / max)) / m; return mul(c, k); };
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const dirOf = (el, az) => { const e = el * Math.PI / 180, a = az * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };

// Baked cloud panoramas and the cover each one stands for.
export const CLOUDS = { fair: .3, low: .4, broken: .5, storm: .75, overcast: 1 };
function cloudsFor(L, want) {
  const c = L.cover, low = L.dir[1] < .36;
  L.cloudKind = CLOUDS[want] ? want : c > .88 ? 'overcast' : c > .62 ? 'storm' : low ? 'low' : c > .4 ? 'broken' : 'fair';
  const k = c / CLOUDS[L.cloudKind];
  L.thin = k >= .8 || L.cloudKind === 'overcast' ? 0 : Math.min(.75, .25 + (.8 - k) * .6);
}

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
    canopy: M.canopy ? M.canopy[0] : 0, canopyOpen: M.canopy ? M.canopy[1] : .55, canopyScale: M.canopy?.[2] || .012,
    charK: M.char?.[0] ?? 1, charKnee: M.char?.[1] ?? 0, ember: M.ember ?? -1, emberDir: null,
    leaf: M.leaf ? M.leaf[0] : 0, leafOpen: M.leaf ? M.leaf[1] : .5,
    moonSize: 1, skyI: 1, wind: [.8, .6], hdriRot: 0, backdrop: 0,
    // character rig for dim moods
    rig: M.rig ? 1 : 0, rigTint: hue(rgb(M.rig?.tint || '#ffffff')), rigClean: M.rig?.clean ?? .6, rigLevel: M.rig?.level ?? .8, rigLamps: M.rig?.lamps ?? .5,
    rigCap: M.rig?.cap ?? 1.6, rigUnder: M.rig?.under ?? .15, rigFlat: M.rig?.flat ?? .6, rigKey: M.rig?.key ?? .6, rigFloor: M.rig?.floor ?? .2,
    // shaping of the set's own light
    lampK: M.lamps?.[0] ?? 1, lampReach: M.lamps?.[1] ?? 1, lampSat: M.lamps?.[2] ?? 1, down: M.down || 0, hotK: M.hot?.[0] ?? 1, hotReach: M.hot?.[1] ?? 1, beam: M.beam?.[0] ?? 0, beamSpill: M.beam?.[1] ?? .15, beamHard: M.beam?.[2] ?? 0, shaftK: M.shafts ?? 1,
    glint: M.glint ? (M.glint[0] ?? M.glint) : 0, sheen: M.glint?.[1] ?? .3, emit: M.emit ?? 1, poolAmb: M.poolAmb || 0, envK: M.envContrast ?? 1, pitGlow: M.pitGlow || 0, coverK: M.cover ?? .08,
    bounce: M.bounce ?? 1, ao: M.ao ?? 1, adapt: M.adapt?.[0] || 0, adaptK: M.adapt?.[1] ?? .75,
  };
  if (M.fogStart) L.fogStart = M.fogStart;
  if (M.fogMax) L.fogMax = M.fogMax;
  apply(L, base); apply(L, over);
  // a set that recolours its ambient recolours the character rig with it
  const amb = over?.ambient ?? base?.ambient;
  if (M.rig && amb && typeof amb === 'object' && (amb.sky ?? amb.color) !== undefined && !(over?.rig?.tint ?? base?.rig?.tint) && !M.balance?.sky) { const h = hue(L.ambSky); L.rigTint = hue(L.rigTint.map((v, i) => v + (h[i] - v) * .6)); }
  if (M.balance && (over?.balance ?? base?.balance) !== false) balance(L, M.balance);
  // The fit toward the film lies over authored levels. `fit` scales it; `balance: false` or a grade of one's own turns it off.
  const fit = over?.fit ?? base?.fit, own = over?.grade ?? base?.grade;
  const raw = (over?.balance ?? base?.balance) === false || (!!own && typeof own === 'object');
  const fk = fit === false || (fit === undefined && raw) ? 0 : typeof fit === 'number' ? fit : fit?.strength ?? 1;
  fitLook(L, L.id, Math.max(0, Math.min(1.5, fk)), fit && typeof fit === 'object' ? fit : undefined);
  if (L.ember < 0) { L.ember = 0; L.emberAuto = 1; } else L.emberAuto = 0;
  cloudsFor(L, over?.sky?.cloudType ?? base?.sky?.cloudType ?? (over?.sky?.clouds === undefined && base?.sky?.clouds === undefined ? M.clouds[3] : undefined));
  // authored display colours should survive the mood's exposure
  for (const k of ['zenith', 'horizon', 'glowC', 'fogC', 'mistC', 'cloudLit', 'cloudShade']) L[k] = mul(L[k], 1 / L.exposure);
  return L;
}

// Low-key moods answer authored levels in their own scale, so that the same numbers give deep shade and pooled light.
function balance(L, B) {
  if (B.amb !== undefined) L.ambI *= B.amb;
  if (B.sun !== undefined) L.sunI *= B.sun;
  if (B.under !== undefined) L.under = mul(L.under, B.under);
  if (B.underH !== undefined) L.underH *= B.underH;
  if (B.key !== undefined) L.key *= B.key;
  if (B.exposure !== undefined) L.exposure *= B.exposure;
  if (B.fog !== undefined) L.fogD *= B.fog;
  if (B.vol !== undefined) L.vol *= B.vol;
  if (B.contrast !== undefined) L.contrast *= B.contrast;
  const pull = (c, to, k) => { const l = v => v[0] * .2126 + v[1] * .7152 + v[2] * .0722, a = l(c), t = rgb(to), b = l(t) || 1; return c.map((v, i) => v + (t[i] * a / b - v) * k); };
  if (B.sky) L.ambSky = pull(L.ambSky, B.sky[0], B.sky[1]);
  if (B.ground) L.ambGnd = pull(L.ambGnd, B.ground[0], B.ground[1]);
  if (B.fogC) L.fogC = pull(L.fogC, B.fogC[0], B.fogC[1]);
  if (B.underC) L.under = pull(L.under, B.underC[0], B.underC[1]);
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
  for (const n of ['vol', 'dapple', 'wet', 'glow', 'halo', 'rays', 'ember', 'glint', 'sheen', 'shafts', 'pitGlow', 'emit']) if (typeof o[n] === 'number') L[n === 'shafts' ? 'shaftK' : n] = o[n];
  if (Array.isArray(g.ev || o.ev)) [L.evLo, L.evHi] = g.ev || o.ev;
  if (typeof o.lamps === 'number') L.lampK = o.lamps; else if (o.lamps) { L.lampK = o.lamps.intensity ?? L.lampK; L.lampReach = o.lamps.reach ?? L.lampReach; L.lampSat = o.lamps.sat ?? L.lampSat; }
  if (typeof o.beams === 'number') L.beam = o.beams; else if (o.beams) { L.beam = o.beams.intensity ?? L.beam; L.beamSpill = o.beams.spill ?? L.beamSpill; L.beamHard = o.beams.hard ?? L.beamHard; }
  if (o.rig === false) L.rig = 0;
  else if (o.rig) { const r = o.rig; L.rig = 1; if (r.tint !== undefined) L.rigTint = hue(rgb(r.tint)); for (const [k, n] of [['clean', 'rigClean'], ['level', 'rigLevel'], ['lamps', 'rigLamps'], ['under', 'rigUnder'], ['key', 'rigKey'], ['flat', 'rigFlat']]) if (typeof r[k] === 'number') L[n] = r[k]; }
  if (typeof o.canopy === 'number') L.canopy = o.canopy; else if (o.canopy === false) L.canopy = 0;
  else if (o.canopy) { L.canopy = o.canopy.shade ?? .8; if (o.canopy.open !== undefined) L.canopyOpen = .7 - o.canopy.open * .4; if (o.canopy.size) L.canopyScale = .25 / o.canopy.size; }
  if (o.ember && typeof o.ember === 'object') { L.ember = o.ember.intensity ?? 1; if (o.ember.dir) L.emberDir = norm(o.ember.dir); }
  if (o.ember === false) L.ember = 0;
  if (o.adapt === false || o.adapt === 0) L.adapt = 0; else if (typeof o.adapt === 'number') { L.adapt = o.adapt; }
  if (typeof o.gaps === 'number') { L.leaf = o.gaps > 0 ? 1 : 0; L.leafOpen = .7 - o.gaps * .4; }
  if (typeof o.charLight === 'number') L.charK = o.charLight;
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
  o.cloudFrom = a.cover > .01 ? a.cloudKind : b.cloudKind; o.cloudTo = b.cover > .01 ? b.cloudKind : a.cloudKind; o.thinFrom = a.cover > .01 ? a.thin : .8; o.thinTo = b.cover > .01 ? b.thin : .8;
  if (!(a.cover > .01)) { o.cloudLit = b.cloudLit; o.cloudShade = b.cloudShade; } else if (!(b.cover > .01)) { o.cloudLit = a.cloudLit; o.cloudShade = a.cloudShade; }
  if (!a.charKnee) o.charKnee = b.charKnee; else if (!b.charKnee) o.charKnee = a.charKnee;
  if (!a.adapt !== !b.adapt) { const r = a.adapt ? a : b; o.adapt = r.adapt; o.adaptK = r.adaptK * (a.adapt ? 1 - t : t); }
  if (!a.rig !== !b.rig) { const r = a.rig ? a : b; for (const k in r) if (k.startsWith('rig') && k !== 'rig') o[k] = r[k]; }
  if (!a.fitK !== !b.fitK) { const r = a.fitK ? a : b; for (const k of ['fitMid', 'fitLo', 'fitHi', 'fitFloor', 'fitC0', 'fitC1', 'fitSat']) o[k] = r[k]; }
  if (!a.mistD && b.mistD) o.mistC = b.mistC; if (a.mistD && !b.mistD) o.mistC = a.mistC;
  return o;
}
