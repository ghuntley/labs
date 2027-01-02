// Conversation coverage on long lenses for the friday and morning acts.
// Every `g.cam.frame` in these chapters is composed here: a frame height at the subject, a long lens set as far back
// as the room allows, the subject off centre with room to look into, and one side of the line kept through a scene.
// `g.talk` picks sizes from the delivery of each line. Hand-placed coverage lives in each act's cuts.js.
import { dist, flat, wrapAngle, clamp, headingTo, offset, mixV, mix, sub, unit, along, hash } from '../../core/math.js';
import { TUNE } from '../../core/tuning.js';
import { FEEL, LENS } from './tuning.js';
import { framing } from './framing.js';

const RAD = Math.PI / 180;
const tanH = fov => Math.tan(fov * RAD / 2);
const fovFor = (h, d) => 2 * Math.atan(h / 2 / Math.max(0.05, d)) / RAD;
const distFor = (h, d) => h / 2 / tanH(d);
// The view widens the lens on tall screens (ui/view.js).
const widen = g => { const a = g.aspect || 1.78; return a < 1.2 ? 1 + (1.2 - a) * 0.75 : 1; };
const shown = (g, fov) => (widen(g) > 1 ? Math.min(75, fov * widen(g)) : fov);
const narrow = g => (g.aspect || 1.78) < 1.1;

// What each place offers the lens.
//   back:   [heading from subject toward lens, weight] that puts something worth seeing behind people
//   reach:  furthest the lens may stand from its subject
//   block:  [x0, z0, x1, z1, top] scenery without collision that the lens stays out of
//   size:   loosens or tightens every frame
export const STAGES = {
  villa: { back: [[0, 0.5], [Math.PI / 2, 0.35]], reach: 7, block: [[-7, -5, 7, -4.55, 4], [6.6, -1.6, 7, 0.1, 3]] },
  roof: { back: [[0, 1.1], [0.8, 0.6], [-0.8, 0.6]], reach: 9 },
  lobby: { back: [[Math.PI, 0.3]], reach: 8 },
  forecourt: { back: [[0, 0.3]], reach: 9 },
  driveway: { back: [[0, 0.4]], reach: 8 },
  'fri-garden': { reach: 8 },
  'fri-study': { back: [[Math.PI / 2, 0.5], [0, 0.3]], reach: 6 },
  'fri-home': { reach: 5 },
  'fri-gas': { reach: 7 },
  'fri-school': { reach: 7 },
  'mor-pool': { back: [[0, 0.8], [0.9, 0.4], [-0.9, 0.4]], reach: 6 },
  'mor-hospital': { reach: 7 },
  'mor-chapel': { back: [[0, 0.7]], reach: 8 },
  'mor-lot': { back: [[0, 0.5]], reach: 9 },
  elevator: { reach: 3, size: 1.05 },
  corridor: { reach: 8 },
};
const stageOf = g => STAGES[g.placeId] || {};

const isBody = o => o.visible && !o.gone && !o.ride?.socket && o.creature !== 'baby' && o.creature !== 'chicken';
const lying = a => /^(lie|down)/.test(a.pose || '');

// ---------------------------------------------------------------- room for the lens
function boxHit(o, d, b, max) {
  let t0 = 0, t1 = max;
  for (const [i, lo, hi] of [[0, b[0], b[2]], [2, b[1], b[3]], [1, -5, b[4] ?? 50]]) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo || o[i] > hi) return max; continue; }
    let p = (lo - o[i]) / d[i], q = (hi - o[i]) / d[i]; if (p > q) [p, q] = [q, p];
    if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 > t1) return max;
  }
  return t0 > 1e-3 ? t0 : max;
}
// Free distance from `o` along unit vector `d`.
export function room(g, o, d, max) {
  const far = max + FEEL.wallGapM, hit = g.world.ray(o, d, far);
  let t = hit ? hit.t : far;
  for (const b of stageOf(g).block || []) t = Math.min(t, boxHit(o, d, b, t));
  for (const c of g.things.values()) {
    if (!c.vehicle || c.col || !c.visible || c.gone || c.speed) continue;
    const co = Math.cos(c.heading), si = Math.sin(c.heading), x = o[0] - c.pos[0], z = o[2] - c.pos[2];
    t = Math.min(t, boxHit([x * co - z * si, o[1], x * si + z * co], [d[0] * co - d[2] * si, d[1], d[0] * si + d[2] * co], [-c.size[0] / 2, -c.size[2] / 2, c.size[0] / 2, c.size[2] / 2, c.size[1]], t));
  }
  if (d[1] < -1e-3) t = Math.min(t, Math.max(0, o[1] - 0.2) / -d[1] + FEEL.wallGapM);
  return Math.max(0, Math.min(max, t - FEEL.wallGapM));
}

// How spoiled a view is by other people. 0 is clear. Those who spoil it badly are pushed onto `out`.
export function clutter(g, a, b, kind, pos, look, fov = 24, out) {
  let cost = 0;
  const dx = look[0] - pos[0], dz = look[2] - pos[2], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
  const half = tanH(shown(g, fov)) * (g.aspect || 1.78);
  for (const o of g.actors.values()) {
    if (o === a || !isBody(o)) continue;
    if (o === b && (kind === 'over' || kind === 'two')) continue;
    if (out?.skip?.includes(o)) continue;
    const top = o.eye[1] + 0.15, rx = o.pos[0] - pos[0], rz = o.pos[2] - pos[2];
    const t = rx * ux + rz * uz, off = Math.abs(rx * uz - rz * ux), gap = Math.hypot(rx, rz);
    if (top < mix(pos[1], look[1], clamp(t / L)) - 0.25) continue;
    let c = 0;
    if (gap < FEEL.lensClearM) c += 3 + 6 * (1 - gap / FEEL.lensClearM);
    if (t > 0 && t < L - 0.2) {
      const r = o.creature === 'tiger' ? 0.7 : 0.3, w = t * half;
      if (off < r + 0.08) c += 3 + 3 * (1 - off / (r + 0.08));
      else if (off < w + r * 0.8) c += (t < L * 0.65 ? 2.6 : 1.2) * clamp(1.3 - (off - r) / Math.max(0.2, w), 0.7, 1);
    }
    if (c > 0) { cost += c; if (out && c > 1.5) out.push(o); }
  }
  return cost;
}

// ---------------------------------------------------------------- composing
// The point to look at so that `p` lands at (sx, sy) in the frame, each from -1 to 1. `fov` is as shown.
export function aim(g, pos, p, fov, sx, sy) {
  const f = unit(sub(p, pos)), L = dist(pos, p), t = tanH(fov);
  let rx = -f[2], rz = f[0]; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  const u = [-rz * f[1], rz * f[0] - rx * f[2], rx * f[1]];
  const kx = -sx * t * (g.aspect || 1.78) * L, ky = -sy * t * L;
  return [p[0] + rx * kx + u[0] * ky, p[1] + u[1] * ky, p[2] + rz * kx + u[2] * ky];
}
// Fit a frame height into the room available. Works in shown angles.
function fit(g, H, fov, free, o = {}) {
  const A = g.aspect || 1.78;
  if (A < 1.2) H = Math.max(H, (o.minW ?? 0.6) / A); // keep shoulders in a tall frame
  let d = distFor(H, fov);
  if (d > free) {
    d = Math.max(0.5, free);
    const wide = fovFor(H, d), cap = Math.max(fov, o.cap ?? FEEL.lensMaxDeg) * (A < 1.2 ? 1.5 : 1);
    if (wide > cap) { H = Math.max(H * 0.65, 2 * d * tanH(cap)); fov = fovFor(H, d); } else fov = wide;
  }
  return { d, fov: Math.min(fov, 70), H };
}
const done = (g, s) => ({ ...s, fov: s.fov / widen(g) });
const sizeOf = a => clamp((a.height || 1.8) / 1.8, 0.75, 1.08);
function lens(g, kind, o) {
  const L = LENS[kind] || LENS.mcu;
  return { ...L, hM: (o.h ?? L.hM * FEEL.sizeScale * (stageOf(g).size || 1)) * (o.zoom ?? 1), fovDeg: o.fov ?? L.fovDeg * FEEL.lensScale, eye: o.eye ?? L.eye, liftM: o.lift ?? L.liftM };
}
// Where the face points: toward the listener when there is one, within what a neck allows.
function eyeline(a, b) {
  let h = a.heading;
  if (typeof a.facing === 'number') h = a.facing; else if (a.facing?.pos) h = headingTo(a.pos, a.facing.pos);
  if (!b) return h;
  const lim = a.fixed ? 0.9 : 0.8;
  return h + clamp(wrapAngle(headingTo(a.pos, b.pos) - h), -lim, lim);
}
const carrying = a => !!a.marks?.carrier;
// Eyes as drawn: leaning poses carry the head forward and down from the nominal point. [up, forward]
const LEAN = { sit_slump: [-0.11, 0.16], sit_table: [-0.05, 0.14], sit_eat: [-0.05, 0.18] };
const eyes = a => {
  const e = a.eye, l = LEAN[a.pose], f = l ? l[1] : a.fixed ? 0 : 0.06;
  return [e[0] + Math.sin(a.heading) * f, e[1] + (l ? l[0] : 0) + (a.data?.eyeUp || 0), e[2] + Math.cos(a.heading) * f];
};

// A single. `yaw` is the heading from the subject toward the lens.
function single(g, a, b, kind, yaw, o, maxD) {
  const L = lens(g, kind, o), k = sizeOf(a), eye = eyes(a);
  let H = L.hM * (o.h ? 1 : k), sy = L.eye;
  if (carrying(a) && o.h === undefined && H < 1.0 && kind !== 'tight') { H = 1.0; sy = 0.42; }
  if (lying(a)) sy = 0.1;
  const want = distFor(H, L.fovDeg), lift = (lying(a) && o.lift === undefined ? 0.5 : L.liftM) * k;
  const dir = unit([Math.sin(yaw), lift / want, Math.cos(yaw)]);
  const free = o.noclip ? want * 1.5 : room(g, eye, dir, Math.min(want * 1.6, maxD ?? stageOf(g).reach ?? 8));
  const F = fit(g, H, L.fovDeg, free);
  const pos = along(eye, dir, F.d);
  // lead room on the side the face turns to
  const turn = wrapAngle(eyeline(a, b) - yaw);
  let sx = o.x ?? -Math.sign(turn || 1) * FEEL.leadRoom * clamp(Math.abs(turn) / 0.45, 0.35, 1.15) * (kind === 'tight' ? 0.6 : 1);
  if (narrow(g)) sx *= 0.3;
  return done(g, { kind, pos, look: aim(g, pos, eye, F.fov, sx, sy), fov: F.fov, d: F.d, want, H: F.H, blur: L.blur, yaw, focus: F.d });
}

// Over the listener's shoulder. `side` +1 puts the lens to the right of the line from listener to subject.
function over(g, a, b, side, o, least = 1.3) {
  const L = lens(g, 'over', o), k = sizeOf(a), eye = eyes(a), be = eyes(b);
  let H = L.hM * k, sy = L.eye;
  if (carrying(a) && o.h === undefined) { H = Math.max(H, 1.0); sy = 0.42; }
  const D = flat(a.pos, b.pos), h = headingTo(b.pos, a.pos), A = g.aspect || 1.78;
  const back = o.back ?? (least < 1 ? least : clamp(distFor(H, L.fovDeg) - D, least, 2.2));
  const total = D + back, fov = clamp(fovFor(H, total), 14, 40);
  const tw = tanH(fov) * A, lead = 0.3, edge = o.edge ?? FEEL.shoulderEdge;
  // the angle between the two heads, seen from the lens, that lands each where it belongs
  const want = Math.atan(edge * tw) + Math.atan(lead * tw);
  const sep = s => Math.atan(s / back) - Math.atan(s / total);
  let lo = 0.2, hi = 2.5;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (sep(m) < want) lo = m; else hi = m; }
  const pos = offset(b.pos, h, lo * side, 0, -back);
  pos[1] = mix(eye[1], be[1], 0.6) + L.liftM + 0.03;
  const dir = unit(sub(pos, eye)), d = dist(pos, eye), free = o.noclip ? d : room(g, eye, dir, d + 0.1);
  return done(g, { kind: 'over', pos, look: aim(g, pos, eye, fov, lead * side, sy), fov, d, want: d, H, blur: L.blur, yaw: headingTo(a.pos, pos), focus: d, bad: free < d - 0.05 ? 6 : lo < 0.3 ? 2 : 0 });
}

// Several people in one frame. `yaw` runs from their midpoint toward the lens.
function two(g, a, b, yaw, o, list) {
  const all = list || [a, b], L = lens(g, list ? 'group' : 'two', o), A = g.aspect || 1.78;
  const m = [0, 1, 2].map(i => all.reduce((s, x) => s + eyes(x)[i], 0) / all.length);
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
  let lo = 1e9, hi = -1e9, near = -1e9, top = -1e9;
  for (const x of all) { const e = eyes(x), s = (e[0] - m[0]) * rx + (e[2] - m[2]) * rz, t = (e[0] - m[0]) * fx + (e[2] - m[2]) * fz; lo = Math.min(lo, s); hi = Math.max(hi, s); near = Math.max(near, t); top = Math.max(top, e[1]); }
  const c = [m[0] + rx * (lo + hi) / 2, mix(m[1], top, 0.4), m[2] + rz * (lo + hi) / 2];
  const W = hi - lo + (o.pad ?? 1.0);
  const H = o.h ? L.hM : Math.max(L.hM, W / A * (1 + near / Math.max(2.5, distFor(Math.max(L.hM, W / A), L.fovDeg)) * 0.7));
  const want = distFor(H, L.fovDeg), dir = unit([fx, L.liftM / want, fz]);
  const free = o.noclip ? want * 1.5 : room(g, c, dir, Math.min(want * 1.3, (stageOf(g).reach ?? 8) + 1));
  const F = fit(g, H, L.fovDeg, free, { cap: 44, minW: Math.min(W, 1.8) });
  const pos = along(c, dir, F.d);
  return done(g, { kind: list ? 'group' : 'two', pos, look: aim(g, pos, c, F.fov, o.x ?? 0, L.eye), fov: F.fov, d: F.d, want, H: F.H, blur: L.blur, yaw, focus: mix(F.d, dist(pos, a.eye), 0.6), all, bad: F.d < near + 0.8 ? 6 : 0 });
}

// ---------------------------------------------------------------- choosing
function taste(g, a, s, o) {
  let c = s.bad || 0;
  if (s.d < s.want - 0.05) c += 1.6 * (1 - s.d / s.want) + (s.d < FEEL.lensMinM ? 4 : 0) + (shown(g, s.fov) > FEEL.lensMaxDeg + 2 ? 1.2 : 0);
  const away = [-Math.sin(s.yaw), 0, -Math.cos(s.yaw)];
  const hit = g.world.ray(a.eye, away, FEEL.backdropM); // depth behind the subject
  if (hit) c += 0.7 * (1 - hit.t / FEEL.backdropM);
  for (const [h, w] of o.backs || stageOf(g).back || []) c -= w * Math.max(0, Math.cos(s.yaw - h)) ** 3;
  for (const p of g.actors.values()) { // a head stacked right behind the subject's
    if (p === a || !isBody(p) || s.all?.includes(p)) continue;
    const rx = p.pos[0] - a.pos[0], rz = p.pos[2] - a.pos[2], t = rx * away[0] + rz * away[2];
    if (t > 0 && t < 6 && Math.abs(rx * away[2] - rz * away[0]) < 0.35 + t * 0.08) c += 0.6;
  }
  return c;
}
// People meant to stay in the frame.
const keepers = (g, s, o) => (o.keep ? [...(s.all || []), ...o.keep.map(x => g.find(x, true)).filter(Boolean)] : s.all);
function score(g, a, b, s, o) {
  const out = []; out.skip = keepers(g, s, o);
  return clutter(g, a, b, s.kind, s.pos, a.eye, s.fov, out) + taste(g, a, s, o);
}

// Which side of the line between two people the lens has been keeping to.
function sideFor(g, a, b, o) {
  const S = g.cam.cover;
  if (!b) return o.side ?? 1;
  if (o.fixedSide) return o.side ?? 1;
  if (S?.axis && g.clock - S.axis.t < FEEL.axisHoldSec && flat(S.axis.at, a.pos) < 6 && S.axis.place === g.placeId) return Math.cos(headingTo(a.pos, b.pos) + Math.PI / 2 - S.axis.yaw) >= 0 ? 1 : -1;
  return null;
}
function remember(g, a, b, s) {
  const S = g.cam.cover; if (!b || !S || s.yaw === undefined) return;
  const h = headingTo(a.pos, b.pos), sd = wrapAngle(s.yaw - h) >= 0 ? 1 : -1;
  S.axis = { yaw: h + sd * Math.PI / 2, t: g.clock, at: [...a.pos], place: g.placeId };
}

export function compose(g, a, kind = 'medium', o = {}) {
  let b = o.with ? g.find(o.with, true) : null;
  if (b === a || (b && (!b.visible || b.gone))) b = null;
  if (!LENS[kind]) kind = 'mcu';
  const gap = b ? flat(a.pos, b.pos) : 0;
  if ((kind === 'over' || kind === 'two') && (!b || gap > 5 || gap < 0.5 || lying(a) || lying(b) || b.creature)) kind = 'mcu';
  if (narrow(g) && (kind === 'over' || kind === 'two' || kind === 'group')) { kind = 'mcu'; if (o.h) o = { ...o, h: undefined, fov: undefined }; }
  const face = eyeline(a, b);
  const group = () => (o.all || [a]).map(x => g.find(x, true)).filter(Boolean);

  if (o.yaw !== undefined || o.angle !== undefined || o.noclip || (o.force && kind === 'over')) { // an exact angle
    const yaw = o.yaw ?? (b ? headingTo(a.pos, b.pos) : a.heading) + (o.angle ?? LENS[kind].offRad * (o.side ?? 1));
    let s;
    if (kind === 'two') s = two(g, a, b, yaw, o);
    else if (kind === 'group') s = two(g, a, b, yaw, o, group());
    else if (kind === 'over') {
      const sd = o.fixedSide ? o.side : sideFor(g, a, b, o) ?? o.side ?? 1;
      s = over(g, a, b, sd, o);
      if (s.bad >= 6 && !o.fixedSide) { const t = over(g, a, b, -sd, o); if (!t.bad) s = t; }
    } else s = single(g, a, b, kind, yaw, o);
    // an authored angle that no longer fits gives way to a searched one
    if (o.noclip || !o.soft || !(s.bad >= 6 || s.d < FEEL.lensMinM)) return s;
    o = { ...o, yaw: undefined, angle: undefined, force: false, back: undefined };
    if (kind === 'over') kind = 'close';
  }
  if (kind === 'over' && !o.force && (Math.abs(wrapAngle(headingTo(a.pos, b.pos) - face)) > 0.6 || Math.abs(a.eye[1] - b.eye[1]) > 0.45 || gap > 3.0)) kind = g.cam.cover?.held?.s.kind === 'close' ? 'mcu' : 'close';

  const known = b ? sideFor(g, a, b, o) : null, first = known ?? o.side ?? 1, sides = [first, -first], flip = known ? 1.4 : 0.15;
  const tries = [], add = (s, bias) => tries.push([s, bias]);
  const singles = (k, bias) => sides.forEach((sd, i) => {
    for (const [m, pen] of [[1, 0], [1.6, 0.25], [0.55, 0.3], [2.3, 0.7], [3.1, 1.4]]) add(single(g, a, b, k, face + sd * LENS[k].offRad * m * (b ? 1 : 1.2), o), bias + pen + i * flip);
  });
  if (kind === 'over') {
    sides.forEach((sd, i) => { add(over(g, a, b, sd, o), i * flip); add(over(g, a, b, sd, o, 0.85), 0.4 + i * flip); });
    singles(g.cam.cover?.held?.s.kind === 'close' ? 'mcu' : 'close', 1.2);
  } else if (kind === 'two') {
    const h = headingTo(a.pos, b.pos), abreast = Math.abs(wrapAngle(a.heading - b.heading)) < 1.0 && Math.abs(wrapAngle(a.heading - h)) > 0.8;
    if (abreast) { const mid = a.heading + wrapAngle(b.heading - a.heading) / 2; for (const t of [0.25, -0.25, 0.6, -0.6, 0, 1.0, -1.0]) add(two(g, a, b, mid + t, o), Math.abs(t) * 0.5); }
    else sides.forEach((sd, i) => { for (const [t, pen] of [[LENS.two.offRad, 0], [1.15, 0.15], [0.62, 0.3], [1.5, 0.45], [2.0, 0.9]]) add(two(g, a, b, h + sd * t, o), pen + i * flip); });
    singles('mcu', 1.8);
  } else if (kind === 'group') {
    const all = group(), y0 = o.toward ?? a.heading + 0.4 * (o.side ?? 1);
    for (const t of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, 3]) add(two(g, a, b, y0 + t, o, all), Math.abs(t) * 0.6);
  } else {
    singles(kind, 0);
    if (LENS[kind].hM > 1 && o.h === undefined) singles('close', 1.5);
  }
  let best = null, low = Infinity;
  for (const [s, bias] of tries) {
    if (bias - 2 > low) continue;
    const c = bias + score(g, a, b, s, o);
    if (c < low) { low = c; best = s; }
  }
  // crowded: step inside the ring of people on a shorter lens
  if (low > 3 && kind !== 'group') {
    const k = kind === 'over' || kind === 'two' ? 'close' : LENS[kind].hM > 1 ? 'mcu' : kind;
    for (const d of [1.6, 1.15]) for (const t of [0.4, -0.4, 0.8, -0.8, 0.15, -0.15, 1.2, -1.2, 1.7, -1.7]) {
      const s = single(g, a, b, k, face + t, { ...o, h: undefined }, d), c = 1 + Math.abs(t) * 0.5 + score(g, a, b, s, o);
      if (c < low) { low = c; best = s; }
    }
  }
  best.cost = low;
  return best;
}

const lightWith = (light, id) => (light === false ? false : { ...(typeof light === 'string' ? { preset: light } : typeof light === 'number' ? { gain: light } : light || {}), with: id });

// Put a composed shot on screen.
export function take(g, a, b, s, o = {}) {
  const cam = g.cam, sec = o.sec || 0;
  const push = o.push !== undefined ? Math.min(o.push, 0.25) : sec ? FEEL.pushShare : 0, drift = o.drift ?? (sec > 2.5 ? FEEL.driftShare : 0);
  let to;
  if (push || drift) {
    const p = mixV(s.pos, s.look, push), sg = hash(a.id + Math.round(g.clock)) & 1 ? 1 : -1;
    const q = offset(p, s.yaw, drift * s.d * sg, 0, 0);
    to = { from: o.noclip || g.world.sees(s.pos, q) ? q : p };
  }
  const light = b && s.all ? lightWith(o.light, b.id) : o.light;
  const r = cam.shot({ subject: o.subject ?? a, light, from: s.pos, at: s.look, fov: s.fov, sec, blend: o.blend, ease: o.ease || 'linear', blur: o.blur ?? s.blur, focus: o.focus ?? s.focus, to, roll: o.roll });
  const now = cam.shotNow;
  if (now) {
    now.cov = s.kind;
    const out = []; out.skip = keepers(g, s, o);
    if (FEEL.hideBlockers && o.hide !== false) clutter(g, a, b, s.kind, s.pos, a.eye, s.fov, out);
    const hide = [...out.filter(p => !p.creature), ...(o.drop || []).map(x => g.find(x, true)).filter(Boolean)];
    if (hide.length) now.hide = hide;
    if (o.track || (a.trip && !a.fixed && !a.leader)) { now.track = a; now.trackUp = s.look[1] - a.pos[1]; }
  }
  if (cam.cover) { cam.cover.held = { a, b, s, now, t: g.clock }; remember(g, a, b, s); }
  return r;
}

// ---------------------------------------------------------------- directing a conversation
const HOT = /furious|panicked|shouting|desperate|surprised|pleading|scared|disgusted/;
const DRY = /deadpan|sarcastic|smug|cold|menacing|suspicious|tender|sad|whispering/;
const BIG = /^(check_pockets|toast|show|flash_cash|high_five|wave|look_wrist|check_watch|photo)$/;
const CYCLE = ['over', 'close', 'mcu', 'over', 'two', 'mcu', 'close', 'over', 'medium'];

export function pick(g, l, a, b, i, n, st) {
  const sec = g.length(l), hot = (l.power || 2) >= 3 || HOT.test(l.mood), dry = DRY.test(l.mood);
  const pair = !!b && b !== a && flat(a.pos, b.pos) < 4.5;
  let k;
  if (BIG.test(l.gesture || '') || /^(cheer|flex|hands_up|dance|panic|measure|read|count_cash)/.test(a.pose)) k = 'medium';
  else if (i === 0 && n >= 3 && pair && !hot && sec > 1.8) k = st.n++ % 2 ? 'over' : 'two';
  else if (hot) k = (l.power || 2) >= 3 && sec < 3.2 && st.kind !== 'tight' ? 'tight' : 'close';
  else if (sec < 1.5 || (dry && st.n++ % 3 === 0)) k = st.kind === 'close' ? (pair ? 'over' : 'mcu') : 'close';
  else { k = CYCLE[st.n++ % CYCLE.length]; if (k === st.kind) k = CYCLE[st.n++ % CYCLE.length]; }
  if (!pair && (k === 'over' || k === 'two')) k = hot || dry ? 'close' : 'mcu';
  st.kind = k;
  return k;
}

// Authored coverage for one line: 'close' | { k, on, with, yaw, angle, x, h, fov, lift, light, from, at, hold, keep, drop, force, pre } | fn(g, a, b)
// `keep` names bystanders who belong in the frame; `force` allows an over-the-shoulder shot beside someone seated.
export function authored(g, c, a, b, o = {}) {
  if (typeof c === 'string') c = { k: c };
  if (typeof c === 'function') { c(g, a, b); return; }
  if (c.pre) c.pre(g, a, b);
  if (c.hold) return;
  const on = (c.on && g.find(c.on, true)) || a, w = c.with !== undefined ? (c.with && g.find(c.with, true)) || null : on === a ? b : a;
  if (c.from) {
    if (narrow(g) && !c.tall) { g.cam.frame(on, 'mcu', { ...o, with: w, light: c.light }); return; }
    const at = c.at || [on.eye[0], on.eye[1] - 0.15, on.eye[2]], push = c.push ?? 0.03;
    const keep = (c.keep || []).map(x => g.find(x, true)).filter(Boolean);
    g.cam.shot({ from: c.from, at, fov: c.fov ?? 26, sec: c.sec ?? o.sec, ease: 'linear', blur: c.blur ?? 0.5, focus: c.focus ?? dist(c.from, on.eye), subject: on, light: keep.length ? lightWith(c.light, keep[0].id) : c.light, to: c.to || (push ? { from: mixV(c.from, at, push) } : undefined) });
    const now = g.cam.shotNow;
    if (now) {
      now.cov = 'set';
      const out = []; out.skip = keep;
      if (FEEL.hideBlockers) clutter(g, on, null, 'set', c.from, on.eye, c.fov ?? 26, out);
      const hide = [...out.filter(p => !p.creature), ...(c.drop || []).map(x => g.find(x, true)).filter(Boolean)];
      if (hide.length) now.hide = hide;
    }
    return;
  }
  g.cam.frame(on, c.k || 'mcu', { ...o, ...c, with: w, fixedSide: c.side !== undefined, soft: true });
}

function direct(g) {
  const talk = g.talk0 ||= g.talk.bind(g);
  g.talk = async (ids, o = {}) => {
    const S = g.cam.cover;
    if (!(o.cam ?? g.cine) || !FEEL.on.director || !S) return talk(ids, o);
    if (typeof ids === 'string') ids = g.group(ids);
    const spoken = ids.filter(i => typeof i === 'string');
    const cast = [...new Set(spoken.map(i => g.speaker(g.lineOf(i))).filter(Boolean))];
    let n = o.n || 0, prev = null, i = 0;
    for (const id of ids) {
      if (typeof id === 'function') { await id(g); continue; }
      if (typeof id === 'number') { await g.wait(id); continue; }
      const l = g.lineOf(id), a = g.speaker(l);
      const b = (l.to && g.actors.get(l.to)) || (prev && prev !== a ? prev : cast.find(c => c !== a)) || (a && a !== g.me ? g.me : null);
      if (a && b && b !== a && o.gaze !== false) { a.watch(b); b.watch(a); if (o.turn) { a.turn(b); b.turn(a); } }
      if (a && !g.skipping) {
        const w = b !== a ? b : null, base = { with: w, side: o.side ?? 1, fixedSide: o.side !== undefined, sec: g.length(l) + 0.4, light: o.light };
        const c = S.cuts[id] ?? S.cuts[id.split('.')[0] + '.*'], H = S.held;
        if (c && c.i === undefined && !c.mount) authored(g, c, a, w, base);
        else if (a.ride || a.creature) {
          const kinds = o.shots || ['over', 'close', 'medium', 'two', 'close', 'over'];
          let k = l.cam || kinds[n % kinds.length];
          if ((k === 'over' || k === 'two') && (!w || flat(a.pos, w.pos) > 4.5)) k = 'medium';
          g.cam.frame(a, k, base);
        } else if (!(prev === a && H?.a === a && g.cam.shotNow === H.now && !l.cam && !o.shots && (l.power || 2) < 3 && g.clock - H.t < 5)) {
          let k = l.cam;
          if (!k && o.shots) { k = o.shots[n % o.shots.length]; if (k === 'medium') k = (l.power || 2) >= 3 ? 'close' : 'mcu'; S.kind = k; }
          g.cam.frame(a, k || pick(g, l, a, w, i, spoken.length, S), base);
        }
      }
      n++; i++;
      await g.say(id, { gap: o.gap ?? TUNE.lineGapSec });
      if (a) prev = a;
    }
    if (o.gaze !== false) for (const c of [...cast, g.me]) c?.watch(null);
  };
}

export function cover(g, cuts = {}) {
  const cam = g.cam; if (!cam || !FEEL.on.clearShots) return;
  cam.cover = { axis: null, held: null, n: hash(g.scene?.id || '') % CYCLE.length, kind: '', cuts };
  const frame = cam.frame0 ||= cam.frame.bind(cam);
  cam.frame = (t, kind = 'medium', o = {}) => {
    const a = g.find(t, true);
    if (!a?.eye || a.creature || a.ride || a.vehicle || a.size || o.plain || (o.with && !g.find(o.with, true)?.eye)) return frame(t, LENS[kind] && /mcu|cowboy/.test(kind) ? 'medium' : kind, o);
    const b = o.with ? g.find(o.with, true) : null;
    return take(g, a, b === a ? null : b, compose(g, a, kind, o), o);
  };
  direct(g);
  // People left between the lens and the subject step out of view for that shot only.
  g.view(V => (dt, g) => {
    const hide = g.cam.mode === 'shot' && g.cam.shotNow?.hide; if (!hide) return;
    for (const [o, f] of V.figs) if (hide.includes(o) || (o.ride && hide.includes(o.ride.host))) f.fig.root.visible = false;
  });
}

// Loader wrapper: every scene of the chapter gets clear coverage and a composed gameplay camera.
// `cams` maps 'chapter/scene' to a gameplay framing (see framing.js); `cuts` maps chapter -> line id -> coverage.
export const directed = (load, cams = {}, cuts = {}) => async () => {
  const ch = (await load()).default;
  for (const s of ch.scenes) if (!s.covered) { const run = s.run; s.covered = true; s.run = g => { cover(g, cuts[ch.id] || {}); framing(g, s.cam || cams[`${ch.id}/${s.id}`]); return run.call(s, g); }; }
  return { default: ch };
};
