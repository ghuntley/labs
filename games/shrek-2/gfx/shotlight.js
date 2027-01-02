// Shot lighting: reads what a shot asks for, finds who it is about and plans key, fill and rim. Pure logic.
import { luma, linear, sceneLevel } from './look.js';
import { GFX_TUNE as K } from './tiers.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const RAD = Math.PI / 180;
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const norm3 = c => { const l = luma(c); return l > 1e-5 ? mul(c, 1 / l) : [1, 1, 1]; };
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v) && !v.isColor;
const num = (v, d) => (v === undefined || v === null ? d : v === true ? 1 : v === false ? 0 : Number.isFinite(+v) ? +v : d);
const vec = v => (v && v.length >= 3 && typeof v !== 'string' ? [+v[0], +v[1], +v[2]] : v && v.x !== undefined && v.y !== undefined ? [v.x, v.y, v.z] : null);
const wrap = a => ((((a + 180) % 360) + 360) % 360) - 180;
// Keeps a light's hue without letting it drown the face.
const tame = (c, keep) => { const n = norm3(c), m = Math.max(...n); return mix3([1, 1, 1], n, Math.min(keep, m > 1 ? 1.6 / (m - 1 + 1e-3) : 1)); };

// Named looks. Angles in degrees: `angle` swings from the lens (0) round to the side (90) and behind (180).
export const SHOT_LIGHTS = {
  auto: {},
  soft: { angle: 45, height: 28, contrast: 2.6, soft: 1.6, fill: 1.2 },
  drama: { angle: 70, height: 32, contrast: 7, fill: 0.6, rim: 1.3, exposure: -0.15 },
  side: { angle: 88, height: 20, contrast: 6, fill: 0.7 },
  split: { angle: 90, height: 10, contrast: 8, fill: 0.4, rim: 0.6 },
  back: { angle: 140, height: 25, contrast: 5, key: 1.5, fill: 0.8, rim: 1.5 },
  silhouette: { angle: 160, height: 20, contrast: 8, key: 1.6, fill: 0, rim: 2, ambient: 0.3, exposure: -0.5 },
  front: { angle: 15, height: 30, contrast: 2.5, soft: 1.5 },
  flat: { angle: 20, height: 20, contrast: 1.6, soft: 2, fill: 1.5, rim: 0.5 },
  top: { angle: 40, height: 70, contrast: 6, fill: 0.7 },
  under: { angle: 25, height: -35, contrast: 7, fill: 0.5, rim: 0.6 },
  warm: { color: '#ffb070' },
  cool: { color: '#8fb0ff' },
  moon: { color: '#9db8ff', angle: 70, height: 35, contrast: 6, rim: 1.5 },
  fire: { color: '#ff8a40', angle: 65, height: -5, contrast: 6, flicker: 0.3 },
  natural: { strength: 0.5 },
  off: { strength: 0 },
};
const ALIAS = { default: 'auto', on: 'auto', none: 'off', dramatic: 'drama', moody: 'drama', lowkey: 'drama', 'low-key': 'drama', highkey: 'flat', 'high-key': 'flat', rim: 'back', backlit: 'back', backlight: 'back', noir: 'split', cold: 'cool', moonlight: 'moon', candle: 'fire', horror: 'under', gentle: 'soft', subtle: 'natural' };

function part(v) {
  if (v === undefined || v === null) return {};
  if (isObj(v)) return { ...v };
  if (v === false) return { intensity: 0 };
  if (v === true) return {};
  if (typeof v === 'number' && v <= 20) return { intensity: v };
  if (Array.isArray(v) && v.length === 3 && v.some(x => x < 0)) return { dir: v };
  if (v === 'left' || v === 'right' || v === 'short' || v === 'broad') return { side: v };
  return { color: v };
}

// Any spelling of `light` -> { off, key, fill, rim, ... } with only the fields given.
export function readLight(v) {
  if (v === undefined || v === null || v === true) return { key: {}, fill: {}, rim: {} };
  if (v === false || v === 0) return { off: true, key: {}, fill: {}, rim: {} };
  if (typeof v === 'number') return { strength: clamp(v, 0, 1.5), key: {}, fill: {}, rim: {} };
  if (typeof v === 'string') {
    const n = ALIAS[v] || v;
    if (SHOT_LIGHTS[n]) return readLight({ preset: n });
    if (n === 'left' || n === 'right') return { key: { side: n }, fill: {}, rim: {} };
    return { key: { color: v }, fill: {}, rim: {} };
  }
  if (!isObj(v)) return { key: {}, fill: {}, rim: {} };
  const name = v.preset || v.look || v.style || v.mood, base = SHOT_LIGHTS[ALIAS[name] || name] || {};
  const o = { ...base, ...v };
  const r = { key: part(o.key), fill: part(o.fill), rim: part(o.rim ?? o.back) };
  if (base.key !== undefined && isObj(v.key) && v.key.intensity === undefined) r.key.intensity = base.key;
  for (const k of ['fill', 'rim']) if (base[k] !== undefined && isObj(v[k]) && v[k].intensity === undefined) r[k].intensity = base[k];
  for (const k of ['angle', 'height', 'side', 'color', 'dir', 'from', 'intensity', 'flicker']) if (o[k] !== undefined && r.key[k] === undefined) r.key[k] = o[k];
  if (o.az !== undefined && r.key.angle === undefined) r.key.angle = o.az;
  if (o.el !== undefined && r.key.height === undefined) r.key.height = o.el;
  for (const k of ['strength', 'contrast', 'exposure', 'ambient', 'shadow', 'soft', 'radius', 'play', 'subject', 'sun', 'lamps', 'falloff']) if (o[k] !== undefined) r[k] = o[k];
  if (o.ratio !== undefined && r.contrast === undefined) r.contrast = o.ratio;
  if (o.off || o.strength === 0) r.off = true;
  return r;
}

// Later layers win.
export function mergeLight(...layers) {
  const r = { key: {}, fill: {}, rim: {} };
  for (const v of layers) {
    if (v === undefined || v === null) continue;
    const l = readLight(v);
    delete r.off;
    for (const k in l) if (k === 'key' || k === 'fill' || k === 'rim') {
      const p = { ...r[k], ...l[k] };
      // a new aim replaces the old one
      if (l[k].dir || l[k].from || l[k].angle !== undefined || l[k].side !== undefined) for (const a of ['dir', 'from']) if (l[k][a] === undefined) delete p[a];
      r[k] = p;
    } else r[k] = l[k];
  }
  return r;
}

// subs: [{ id, z, h, off, face }] in frame. Picks by the shot's own choice, then the speaker, then whoever fills the frame.
export function chooseSubject(subs, { asked, subject, speaker, held, focus } = {}) {
  const find = id => (id ? subs.find(s => s.id === id) : null);
  const a = find(asked) || find(subject); if (a) return a;
  const score = s => {
    let w = Math.min(s.h / s.z, 3) * (1.25 - Math.min(s.off, 1));
    if (s.face !== undefined) w *= 0.55 + 0.45 * clamp(s.face + 0.5); // backs of heads in the foreground matter less
    if (focus > 0) w *= 1 / (1 + Math.max(0, Math.abs(s.z - focus) - s.h) / Math.max(focus, 2));
    if (s.id === held) w *= 1.3;
    return w;
  };
  let best = null, bw = 0;
  for (const s of subs) { const w = score(s); if (w > bw) { bw = w; best = s; } }
  const sp = find(speaker);
  if (sp && (!best || score(sp) > bw * 0.3)) return sp;
  return best;
}

// Horizontal frame around the subject: `toCam` points at the lens, `right` to screen right.
export function frameOf(at, cam) {
  let x = cam[0] - at[0], z = cam[2] - at[2]; const l = Math.hypot(x, z);
  if (l < 1e-4) { x = 0; z = 1; } else { x /= l; z /= l; }
  return { c: [x, 0, z], r: [z, 0, -x] };
}
export const azOf = (F, d) => Math.atan2(dot(d, F.r), dot(d, F.c)) / RAD;
export const elOf = d => Math.asin(clamp(unit(d)[1], -1, 1)) / RAD;
export function dirOf(F, az, el) {
  const a = az * RAD, e = el * RAD, s = Math.sin(a) * Math.cos(e), c = Math.cos(a) * Math.cos(e);
  return [F.r[0] * s + F.c[0] * c, Math.sin(e), F.r[2] * s + F.c[2] * c];
}

// The bearing that best serves both the source that motivates the key and the face it lights.
// ma: bearing of the source. pull: how much it matters. fa: bearing the face looks along. was: last choice.
export function chooseBearing(ma, pull, fa, { was = null, side = 0, lo = K.rigAngleMin, hi = K.rigAngleMax } = {}) {
  const turned = Math.abs(fa) > 12 && Math.abs(fa) < 130, away = Math.abs(fa) >= 130;
  let best = 55, bs = -1e9;
  for (let a = -110; a <= 110; a += 5) {
    if (side && Math.sign(a) !== side) continue;
    const m = Math.abs(a);
    const l0 = turned && Math.abs(fa) > 40 && Math.sign(a) !== Math.sign(fa) ? Math.min(lo, 35) : lo;
    let s = -Math.max(0, l0 - m) / 12 - Math.max(0, m - hi) / 10 - Math.abs(m - (lo + hi) / 2) / 40;
    s -= pull * Math.min(Math.abs(wrap(a - ma)), 120) / 70;
    if (!away) {
      const d = Math.abs(wrap(a - fa));
      // the face must catch the light, and not head on
      const broad = Math.sign(a) !== Math.sign(fa), lim = broad ? 68 + clamp((Math.abs(fa) - 35) / 30) * 25 : 68;
      s -= Math.max(0, d - lim) / 6 + Math.max(0, 30 - d) / 12;
      if (m > 72 && Math.abs(fa) > 35) s -= (m - 72) / 10;
      // light the far cheek when the face is turned
      if (turned && Math.sign(a) === Math.sign(fa)) s += Math.abs(fa) > 45 ? 0 : 0.5;
    }
    if (was !== null) s += Math.sign(a) === Math.sign(was) ? 0.8 : 0;
    else if (a < 0) s += 0.02;
    if (s > bs) { bs = s; best = a; }
  }
  return best;
}

const sideOf = (v, fa) => (v === 'left' || v === 'l' ? -1 : v === 'right' || v === 'r' ? 1 : v === 'short' || v === 'far' ? (fa < 0 ? -1 : 1) : v === 'broad' || v === 'near' ? (fa < 0 ? 1 : -1) : typeof v === 'number' ? Math.sign(v) : 0);

// Light arriving from a lamp at a point, in the units ambient light uses.
export function lampAt(l, at) {
  const d = [l.pos[0] - at[0], l.pos[1] - at[1], l.pos[2] - at[2]], r = Math.hypot(...d);
  if (r >= l.range || r < 1e-3) return 0;
  const w = clamp(1 - (r / l.range) ** 2);
  let e = l.intensity * w * w * 1.15 / (r ** (l.decay ?? 2) + 0.8) / Math.PI * luma(l.color);
  if (l.aim) { const c = -dot(d, l.aim) / r, o = Math.cos(l.angle); e *= clamp((c - o) / Math.max(1 - o, 1e-3) * 2); }
  return e;
}

// Plans the light on one subject.
// in: { L (look), at, cam, face (unit dir), lamps: [{pos,color,intensity,range,kind,aim,angle}], spec, was, play, locate }
export function planLight({ L, at, cam, face, lamps = [], spec = readLight(), was = null, play = false, locate = null, amb = null }) {
  const F = frameOf(at, cam), fa = azOf(F, face);
  const ambC = amb || L.amb, A = Math.max(luma(ambC), 1e-3), S = luma(L.sun) / Math.PI, B = luma(L.bounce) * 0.35, Fo = luma(L.fill) * 0.75;
  const inside = L.indoors > 0.5, base = A + B;

  // what motivates the key
  let P = 0, top = null, topE = 0, lampC = [0, 0, 0], back = null, backE = 0;
  for (const l of lamps) {
    const e = lampAt(l, at); if (e <= 1e-4) continue;
    P += e; lampC = add(lampC, mul(norm3(l.color), e));
    const d = unit([l.pos[0] - at[0], l.pos[1] - at[1], l.pos[2] - at[2]]);
    const w = e * (l.kind === 'window' || l.kind === 'moon' ? 1.6 : 1) * (was?.lamp === l.id && l.id !== undefined ? 1.4 : 1) * (Math.hypot(d[0], d[2]) < 0.3 ? 0.5 : 1);
    if (w > topE) { topE = w; top = { d, e, l }; }
  }
  const sunAz = azOf(F, L.dir), sunEl = elOf(L.dir);
  const sunny = !inside && S > A * 1.1;
  const byLamp = top && (inside ? topE > S * 0.45 : topE > Math.max(S * 0.8, A * 0.5));
  const src = byLamp ? top.d : L.dir, srcC = byLamp ? top.l.color : L.sun;
  const ma = azOf(F, src), me = elOf(src);
  const pull = (byLamp ? 1 : clamp(S / (A + 0.05), 0.3, 1.2)) * (Math.abs(ma) < 10 || Math.abs(ma) > 170 ? 0.5 : 1);
  for (const l of lamps) {
    const e = lampAt(l, at); if (e <= 1e-4 || l === top?.l && byLamp) continue;
    const d = unit([l.pos[0] - at[0], l.pos[1] - at[1], l.pos[2] - at[2]]);
    if (Math.abs(azOf(F, d)) > 100 && e > backE) { backE = e; back = { d, e, l }; }
  }

  // where the key stands
  const k = spec.key || {};
  const aim = p => {
    if (vec(p.dir)) return unit(vec(p.dir));
    if (p.from !== undefined) { const q = vec(p.from) || locate?.(p.from); if (q) { const d = [q[0] - at[0], q[1] - at[1], q[2] - at[2]]; if (Math.hypot(...d) > 1e-3) return unit(d); } }
    return null;
  };
  const fixed = aim(k), side = sideOf(k.side, fa), authored = !!(fixed || k.angle !== undefined || k.height !== undefined || side);
  let az, el;
  if (fixed) { az = azOf(F, fixed); el = elOf(fixed); }
  else {
    const prev = was ? azOf(F, was.dir) : null;
    az = chooseBearing(ma, play ? pull * 1.6 : pull, fa, { was: prev, side, ...(play ? { lo: 30, hi: 110 } : {}) });
    if (k.angle !== undefined) { const a = num(k.angle, 55); az = a < 0 && !side ? a : (side || Math.sign(az) || 1) * Math.abs(a); }
    el = k.height !== undefined ? num(k.height, 30) : clamp(me, K.rigHeightMin, K.rigHeightMax);
  }
  const dir = fixed || dirOf(F, az, el), sg = az < 0 ? -1 : 1;

  // Does the sun itself make a good key?
  const sm = Math.abs(sunAz), toFace = Math.abs(wrap(sunAz - fa));
  let keep = 0;
  if (!authored && S > 0.02) {
    const good = clamp((sm - 12) / 18) * clamp((125 - sm) / 20) * clamp((100 - toFace) / 25) * clamp((72 - sunEl) / 15);
    keep = inside ? 0 : sunny ? good : good * 0.3;
    if (play && !inside) keep = Math.max(keep, 0.6);
  }
  if (spec.sun !== undefined) keep = 0;
  const behind = !inside && sm > 110 ? clamp((sm - 110) / 25) : 0;

  // how bright the lit side should be
  const ratio = clamp(num(spec.contrast, inside ? K.rigContrastIn : sunny ? K.rigContrastDay : K.rigContrastNight), 1.2, 20);
  const gain = 2 ** num(spec.exposure, 0), keyK = num(k.intensity, 1), fillK = num(spec.fill?.intensity, 1), rimK = num(spec.rim?.intensity, 1), ambK0 = num(spec.ambient, 1);
  const ref = sceneLevel(L.target * 255) / Math.max(L.exposure, 0.2) / 0.3; // light that shows a mid-toned face near the frame's own level
  const sunOnFace = clamp(dot(L.dir, unit([face[0] + F.c[0], 0.3, face[2] + F.c[2]])) * 0.8 + 0.2);
  const lampOn = Math.min(P, 3) * 0.45;

  const plan = (vis) => {
    const s = S * vis, old = base + Fo + s * (0.25 + 0.6 * sunOnFace) + lampOn;
    let T = old * K.rigLift;
    // ease toward a readable level without cutting the face loose from the scene
    T = lerp(T, clamp(T, ref * K.rigFloor, ref * K.rigCeil), 0.6) * gain;
    const kp = vis > 0 ? keep : 0;
    let sunK = lerp(inside ? 0.1 : lerp(0.25, 0.9, behind), 1, kp);
    if (authored) sunK = inside ? 0.1 : 0.25;
    if (spec.sun !== undefined) sunK = Math.max(0, num(spec.sun, 1));
    // lamps all round flatten a face: leave them a share of the shadow side
    let lampK = num(spec.lamps, clamp(T * 0.12 / Math.max(lampOn, 1e-3), 0.12, 0.8));
    const kept = s * sunK * lerp((0.2 + 0.7 * sunOnFace) * (1 - behind * 0.8), 0.85, kp) + lampOn * lampK;
    const lit = Math.max(T, (base * 0.7 + kept) * Math.min(gain, 1.5));
    const D = lit / ratio;
    const ambK = clamp((D * 0.8 - lampOn * lampK * 0.5) / base, 0.3, 1) * ambK0;
    const fill = clamp(D - base * ambK - lampOn * lampK * 0.5, lit * 0.04, lit * 0.6) * fillK;
    // the lit cheek sees most, not all, of the key
    let key = Math.max(0, lit - base * ambK - fill * 0.3 - kept) / 0.7;
    // a sun kept as the key needs no second one
    key = Math.min(key, Math.max(ref, old) * 2.4) * (1 - kp * 0.9) * keyK;
    // backlit, the key only opens up the face
    if (!authored && vis > 0) key *= 1 - behind * 0.3;
    if (gain !== 1 && kp > 0) sunK *= gain;
    return { key, fill, sunK, lampK: lampK * (gain < 1 ? gain : 1), ambK, lit };
  };
  // indoors the set's key is a cheat that reaches nearly everywhere
  const shade = plan(inside ? Math.max(1 - L.shadow, 0.7) : 1 - L.shadow), lit = plan(1);

  // colours
  const sky = norm3(ambC), ground = luma(L.bounce) > 1e-3 ? norm3(L.bounce) : sky;
  let keyC = k.color !== undefined ? norm3(linear(k.color)) : tame(srcC, inside || byLamp ? 0.65 : 0.7);
  // in open shade the light is the sky's, warmed a little by what bounces around
  const shadeC = k.color !== undefined || byLamp || inside ? keyC : tame(mix3(mix3(sky, ground, 0.35), norm3(L.sun), 0.45), 0.6);
  if (k.color === undefined && !byLamp && P > 0.02 && inside) keyC = tame(mix3(keyC, norm3(lampC), clamp(P / (S + P + 1e-3)) * 0.6), 0.7);
  const fillC = spec.fill?.color !== undefined ? norm3(linear(spec.fill.color)) : tame(mix3(sky, ground, 0.3), 0.65);

  // fill from across the lens, rim from behind
  const f = spec.fill || {}, r = spec.rim || {};
  const fillDir = aim(f) || dirOf(F, -sg * num(f.angle, 50), num(f.height, 8));
  let rimDir = aim(r), rimC = r.color !== undefined ? norm3(linear(r.color)) : null, rimBoost = 1;
  if (!rimDir) {
    const rs = sideOf(r.side, fa);
    if (!rs && r.angle === undefined && !inside && sm > 100 && S > A * 0.5) { rimDir = dirOf(F, Math.sign(sunAz || 1) * clamp(sm, 115, 150), clamp(sunEl, 15, 45)); rimC ||= tame(L.sun, 0.8); rimBoost = 1.2; }
    else if (!rs && r.angle === undefined && back && backE > A * 0.3) { const b = azOf(F, back.d); rimDir = dirOf(F, Math.sign(b || 1) * clamp(Math.abs(b), 115, 150), clamp(elOf(back.d), 10, 45)); rimC ||= tame(back.l.color, 0.85); rimBoost = 1.2; }
    else if (!rs && byLamp && Math.abs(ma) > 110) { rimDir = dirOf(F, Math.sign(ma) * clamp(Math.abs(ma), 115, 150), clamp(me, 10, 45)); rimC ||= keyC; }
    else rimDir = dirOf(F, (rs || -sg) * Math.abs(num(r.angle, 130)), num(r.height, 30));
  }
  rimC ||= tame(mix3(norm3(luma(L.rim) > 1e-3 ? L.rim : L.sun), keyC, 0.4), 0.75);
  const rimE = Math.min(Math.max(shade.lit, lit.lit * 0.7), ref * 2) * K.rigRim * rimK * rimBoost * clamp(0.5 + luma(L.rim) * 2, 0.5, 1.2);

  return {
    dir, az, el, fillDir, rimDir, keep, lamp: byLamp ? top.l.id : undefined, source: byLamp ? top.l.kind || 'lamp' : 'sun',
    flicker: num(k.flicker, byLamp && !authored ? (top.l.flicker || 0) * 0.5 : 0),
    shade: { rimK: 1, ...shade, keyC: mul(byLamp || inside || k.color !== undefined ? keyC : shadeC, shade.key), fillC: mul(fillC, shade.fill) },
    lit: { rimK: 1 - 0.5 * Math.max(keep, behind) * (inside ? 0 : 1), ...lit, keyC: mul(keyC, lit.key), fillC: mul(fillC, lit.fill) },
    rimC: mul(rimC, rimE),
    shadow: clamp(num(spec.shadow, 1)), soft: clamp(num(spec.soft, sunny ? 0.8 : 1.2), 0.2, 4), falloff: clamp(num(spec.falloff, inside || !sunny ? 0.45 : 0.2)),
  };
}
