// Composed coverage: shot size by how much of the body shows, longer lenses, subjects off centre, foreground shoulders.
import { clamp, mix3, dist, flat, heading, offset, sub, unit, along, angle, toSegment } from '../../../engine/math.js';
import { viewFov } from '../../../engine/layout.js';
import { tallLift } from '../../../engine/camera.js';
import { facingOf, ground, settleTurns } from './stage.js';

// [frame height in head heights, share of the body height it never exceeds, where the eyes sit below the top, vertical fov]
export const SHOT_SIZES = {
  eyes: [1.15, 9, 0.45, 24], face: [1.7, 9, 0.42, 26], close: [2.2, 0.42, 0.38, 28], bust: [2.9, 0.54, 0.33, 30],
  medium: [3.9, 0.7, 0.28, 32], knees: [5.6, 0.95, 0.2, 34], full: [8, 1.3, 0.15, 36], wide: [14, 2.6, 0.36, 42],
};
// Names the renderer knows for lighting a shot.
const KIND = { eyes: 'extreme', face: 'close', close: 'close', bust: 'close', medium: 'medium', knees: 'medium', full: 'full', wide: 'wide' };

const tan = fov => Math.tan(fov / 114.6);
const fovFor = (span, d) => 2 * Math.atan(span / 2 / d) * 57.3;
const aspectOf = g => g.aspect || 1.78;
// Share of the frame height hidden by each letterbox bar.
const barOf = g => (g.cine ? (aspectOf(g) < 1 ? 0.06 : 0.09) : 0);
const sizeOf = s => SHOT_SIZES[s] || SHOT_SIZES.close;
// Sizes were tuned against the nominal head heights in engine/vocab.js, so they stay put when measurements are refined.
const headOf = a => Math.max(0.04, a.info?.head ? a.info.head * a.k * a.size : a.headSize);
// Where the eyes really are in seated, lying and crouching poses, for characters the engine has no measurements of.
// [up, forward] as shares of standing eye height, above the seat.
const POSED = {
  ogre: { idle: [1.01, 0.13], sit: [0.57, 0.15], sit_table: [0.585, 0.18], sit_ground: [0.665, 0.12], lie: [0.32, -0.47], sleep: [0.31, -0.46], cower: [0.63, 0.32], kneel: [0.79, 0.2], shiver: [0.94, 0.22] },
  any: { lie: [0.19, -0.36], sleep: [0.18, -0.35], stargaze: [0.2, -0.36], cower: [0.62, 0.2], shiver: [0.95, 0.13], sit_ground: [0.53, 0.06] },
};
// Donkey's eyes in metres at full size.
const DONKEY = { sit: [1.15, 0.2], lie: [0.76, 0.59], beg: [1.31, 0.1], lounge: [0.82, 0.51], cower: [0.86, 0.56], sleep: [0.64, 0.57] };
export function eyeOf(a) {
  if (!a.eyes && a.info.id === 'donkey' && !a.mount && DONKEY[a.stance]) { const [u, f] = DONKEY[a.stance], k = a.k * a.size; return offset(a.pos, a.yaw, 0, u * k, f * k); }
  if (a.eyes || a.info.rig !== 'biped' || a.mount) return a.eye;
  const s = a.stance || 'idle', P = (a.info.build === 'ogre' && a.info.id === 'shrek' && POSED.ogre[s]) || POSED.any[s];
  if (!P || a.sneaking) return a.eye;
  const u = a.info.eye[0] * a.k * a.size, seat = a.data.seat;
  const base = s === 'sit' || s === 'sit_table' ? seat ?? 0.45 * a.h * a.size / 1.8 : /^(lie|sleep|sit_ground)$/.test(s) ? seat ?? 0 : 0;
  return offset(a.pos, a.yaw, 0, base + P[0] * u, P[1] * u);
}
const lying = a => a.info.rig === 'biped' && eyeOf(a)[1] - a.pos[1] - (a.data.seat || 0) < a.h * a.size * 0.4 && /lie|sleep|stargaze|knock|launch|collapse|faint/.test((a.act?.hold ? a.act.clip : '') + a.stance);

// Visible frame height in metres for one subject.
function spanOf(a, size, zoom = 1) {
  const [k, cap] = sizeOf(size), hs = headOf(a) * (a.info.build === 'ogre' ? 0.85 : 1), body = a.h * a.size;
  if (a.info.rig !== 'biped') return k * hs * (a.info.build === 'quad' ? (k > 3 ? 1.1 : 1.3) : 1.15) * zoom;
  const s = size === 'full' || size === 'wide' ? Math.max(Math.min(k * hs, body * cap), body * (size === 'full' ? 1.2 : 2.2)) : Math.min(k * hs, Math.max(body * cap, hs * 1.5));
  return s * zoom;
}

// Keep the lens out of walls by moving in and widening.
function fitLens(g, look, from, fov, o) {
  if (o.noclip) return { pos: from, fov, cut: 0 };
  const W = g.world, d = dist(look, from), dir = unit(sub(from, look)), hit = W.ray(look, dir, d + 0.12, true);
  let p = from, f = fov;
  if (hit) { const nd = Math.max(Math.min(d, 0.4), hit.t - 0.18); p = along(look, dir, nd); f = clamp(fovFor(tan(fov) * d * 2, nd), fov, Math.max(fov, 62)); }
  const gy = W.base(p[0], p[2]); if (gy !== null && gy !== undefined && p[1] < gy + 0.12) p = [p[0], gy + 0.12, p[2]];
  return { pos: p, fov: f, cut: 1 - dist(look, p) / d };
}
function costOf(g, who, V, look, o) {
  if (o.noclip) return 0;
  let c = V.cut > 0.01 ? 0.2 + V.cut * 3 : 0;
  const skip = [].concat(o.ignore || []).map(a => g.actor(a));
  for (const a of who) { if (!g.world.clear(eyeOf(a), V.pos, true)) c += 1.5; c += (g.world.veiled?.(eyeOf(a), V.pos) || 0) * 0.8; }
  if (o.crowd !== false && g.cam.crowd) c += g.cam.crowd(V.pos, look, V.fov, x => who.includes(x) || skip.includes(x) || who.some(w => w.mount?.on === x)) * 0.9;
  return c;
}
function take(g, V, o, who, kind) {
  const push = o.push ?? (o.dur ? 0.05 : 0);
  return g.cam.shot({ from: V.pos, at: V.look, fov: V.fov, roll: o.roll, dur: o.dur, ease: o.ease || 'linear', blend: g._warped === g.clock ? 0 : o.blend,
    to: o.to || (push ? { from: mix3(V.pos, V.look, push) } : undefined), track: o.track ? who[0] : undefined, on: who, hold: o.hold ?? !/eyes|face|over|two/.test(kind),
    blur: o.blur ?? (/wide|full/.test(kind) ? 0.25 : 0.6), focus: o.focus, light: o.light, subject: o.subject || who, kind: KIND[kind] || kind });
}
// Distance from the eyes down to the middle of the frame, allowing for letterbox bars.
function dropOf(g, span, top) { return span * (0.5 - top); }
const whole = (g, span) => span / (1 - 2 * barOf(g));
const raise = (g, look, span) => { const u = tallLift(g); return u ? [look[0], look[1] - u * 0.5 * span, look[2]] : look; };

// One subject. frameOn(g, a, 'close', { ang, abs, toward, x, lift, fov, zoom, span, push, dur, light, subject })
// ang: radians off the way the subject faces, or off the line to `toward`. abs: world yaw from the subject to the lens.
// x: where the face sits across the frame, -1 left .. 1 right. lift: lens height above the eyes in head heights.
export function frameOn(g, a, size = 'close', o = {}) {
  a = g.actor(a); if (!a) return Promise.resolve(false);
  if (a.info.neck) return g.cam.frame(a, KIND[size] || 'medium', { zoom: o.zoom, dur: o.dur, push: o.push, light: o.light, subject: o.subject, angle: o.ang, with: o.toward });
  if (g.cine) settleTurns(g, [a]);
  const [k, , top0, f0] = sizeOf(size), hs = headOf(a), asp = aspectOf(g), tall = asp < 1, beast = a.info.rig !== 'biped';
  const span = o.span ?? spanOf(a, size, o.zoom), fov = o.fov ?? f0, e = eyeOf(a);
  // On tall screens the engine opens the lens; keep the face from filling the whole width.
  const d = tall ? Math.max(span / 2 / tan(fov), hs * 1.9 / 2 / (tan(viewFov(fov, asp)) * asp)) : whole(g, span) / 2 / tan(fov);
  const b = o.toward ? g.spot(o.toward) : null;
  let face = facingOf(a);
  if (b) { const off = angle(heading(a.pos, b.pos) - face); face += clamp(off, -0.9, 0.9); }
  const base = o.abs ?? face + (o.ang ?? 0.4), down = lying(a);
  let best = null;
  for (const t of o.fixed ? [0] : [0, 0.25, -0.25, 0.5, -0.5, 0.85, -0.85, 1.2, -1.2]) {
    const yaw = base + t;
    let look, from;
    if (down) {
      look = offset(e, a.yaw, 0, 0, Math.min(0.3, 0.5 - top0) * span);
      const el = o.el ?? 0.85; from = offset(look, yaw, 0, Math.sin(el) * d, Math.cos(el) * d);
    } else {
      let drop = o.drop ?? dropOf(g, span, o.top ?? top0);
      if (o.drop === undefined && o.top === undefined && !beast && (size === 'full' || size === 'knees')) drop = e[1] - a.pos[1] - a.h * a.size * (size === 'full' ? 0.52 : 0.62);
      if (beast && a.info.build === 'quad' && o.drop === undefined) drop -= hs * (k > 3 ? 0.3 : 0.1);
      // Lead room: the face sits on the side away from where it looks.
      const turnOff = angle(facingOf(a) - yaw), x = tall ? 0 : o.x ?? clamp(-turnOff * 0.45, -0.3, 0.3);
      look = offset([e[0], e[1] - drop, e[2]], yaw, x * span * 0.5 * Math.min(asp, 1.78), 0, 0);
      if (beast) look = offset(look, a.yaw, 0, 0, -(o.back ?? (a.info.build === 'quad' ? (k > 4 ? 0.8 : k > 2.5 ? 0.3 : 0.05) : 0.2)) * a.info.eye[1] * a.k * a.size);
      look = raise(g, look, span);
      from = offset(look, yaw, 0, e[1] - look[1] + (o.lift ?? 0.05) * hs, d);
    }
    const V = fitLens(g, look, from, fov, o), c = costOf(g, [a], V, look, o) + Math.abs(t) * 0.4;
    if (!best || c < best.c) best = { ...V, look, c };
    if (c < 0.3) break;
  }
  return take(g, best, o, [a], size);
}

// Two or more subjects held together. frameAll(g, [a, b], { yaw, ang, side, size, fov, lift, zoom, x, light })
// yaw: world direction from the group to the lens. ang: radians off the line from the first to the second.
export function frameAll(g, list, o = {}) {
  const A = list.map(a => g.actor(a)).filter(Boolean), size = o.size || 'medium';
  if (A.length < 2) return frameOn(g, A[0], size, { abs: o.yaw, ...o });
  if (A.some(a => a.info.neck)) return g.cam.frame(A[0], 'two', { with: A[1], zoom: o.zoom, dur: o.dur, push: o.push, light: o.light, subject: o.subject });
  if (g.cine) settleTurns(g, A);
  const [, , top0, f0] = sizeOf(size), hs = Math.max(...A.map(headOf)), fov = o.fov ?? Math.max(f0, 30);
  const axis = heading(A[0].pos, A[1].pos), asp = aspectOf(g), tall = asp < 1, t = tan(viewFov(fov, asp)), W = Math.min(asp, 1.78);
  let base = o.yaw;
  if (base === undefined) {
    // Stay on the side the camera is already on.
    const m = mix3(A[0].pos, A[1].pos, 0.5), side = o.side ?? (angle(heading(m, g.cam.pos) - axis) >= 0 ? 1 : -1);
    base = axis + side * (tall ? Math.min(o.ang ?? 0.75, 0.9) : o.ang ?? 1.35);
  }
  const big = A.find(a => headOf(a) === hs), least = spanOf(big, size), top = o.top ?? top0, down = A.some(lying);
  let best = null;
  for (const tr of o.fixed ? [0] : [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2]) {
    const yaw = base + tr, f = [Math.sin(yaw), Math.cos(yaw)], r = [f[1], -f[0]];
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, hi = -1e9, lo = 1e9, feet = 1e9;
    for (const a of A) {
      const e = eyeOf(a), s = headOf(a), w = Math.max(s * 0.95, Math.min(a.r * a.size, s * 1.5));
      for (const q of a.info.build === 'quad' ? [e, offset(a.pos, a.yaw, 0, 0, -0.5 * a.info.eye[1] * a.k * a.size * (least > hs * 3 ? 1 : 0.2))] : [e]) {
        const px = q[0] * r[0] + q[2] * r[1], pz = q[0] * f[0] + q[2] * f[1];
        x0 = Math.min(x0, px - w); x1 = Math.max(x1, px + w); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz);
      }
      hi = Math.max(hi, e[1]); lo = Math.min(lo, e[1]); feet = Math.min(feet, a.pos[1]);
    }
    const need = size === 'full' ? (hi - feet + hs) * 1.15 : (hi - lo) / Math.max(0.2, 0.72 - top);
    const span = o.span ?? Math.max(least, need, (x1 - x0) * 1.08 * (1 - 2 * barOf(g)) / W) * (o.zoom ?? 1);
    const cx = (x0 + x1) / 2 - (tall ? 0 : (o.x ?? 0)) * span * 0.5 * W, cz = (z0 + z1) / 2;
    const y = (size === 'full' && o.top === undefined ? (hi + hs * 0.8 + feet) / 2 : hi - dropOf(g, span, top)) + (o.up || 0);
    const all = whole(g, span), d = all / 2 / t + (z1 - z0) * 0.35;
    const look = raise(g, [r[0] * cx + f[0] * cz, y, r[1] * cx + f[1] * cz], span);
    const from = down ? offset(look, yaw, 0, d * 0.6, d * 0.8) : offset(look, yaw, 0, (hi - look[1]) * 0.7 + (o.lift ?? 0.2) * hs, d);
    const V = fitLens(g, look, from, fov, o), c = costOf(g, A, V, look, o) + Math.abs(tr) * 0.4;
    if (!best || c < best.c) best = { ...V, look, c };
    if (c < 0.3) break;
  }
  return take(g, best, o, A, 'two');
}

// Over `fore`'s shoulder onto `a`. frameOver(g, a, fore, { side, size, back, off, lift, zoom, light })
// side 1 puts the lens to the right of the line from `fore` to `a`, so the shoulder fills the left edge.
export function frameOver(g, a, fore, o = {}) {
  a = g.actor(a); fore = g.actor(fore); const size = o.size || 'close';
  if (!a || !fore || a === fore) return frameOn(g, a || fore, size, o);
  if (a.info.neck || fore.info.neck) return g.cam.frame(a, 'over', { with: fore, zoom: o.zoom, dur: o.dur, light: o.light, subject: o.subject });
  if (g.cine) settleTurns(g, [a, fore]);
  const top = o.top ?? sizeOf(size)[2], hs = headOf(a), fs = headOf(fore), e = eyeOf(a), fe = eyeOf(fore), yaw = heading(fe, e);
  const asp = aspectOf(g), tall = asp < 1, W = Math.min(asp, 1.78), span = o.span ?? spanOf(a, size, o.zoom), all = whole(g, span);
  const L = Math.max(0.4, flat(fe, e)), back = o.back ?? Math.max(fs * 3.4, 0.45);
  const side = o.side ?? (angle(heading(mix3(fe, e, 0.5), g.cam.pos) - (yaw + Math.PI)) >= 0 ? 1 : -1);
  const x = tall ? side * 0.15 : o.x ?? side * 0.3;
  let best = null;
  for (const s of o.fixed || o.side ? [side] : [side, -side]) {
    const xx = s === side ? x : -x, half = all / 2 / (L + back) * W;
    // Far enough aside that the foreground head covers about a quarter of the frame.
    const edge = tall ? 1.05 : 0.95, off = o.off ?? clamp((half * back * (edge + xx * s) + fs * 0.5) * (L + back) / L, fs * 0.8, fs * 6 + 0.5);
    const from = offset(fe, yaw, off * s, (o.lift ?? 0.25) * fs + (e[1] - fe[1]) * (o.level ?? 0.25), -back);
    const D = dist(from, e), fov = clamp(fovFor(all, D), 8, 55), vy = heading(e, from);
    const look = raise(g, offset([e[0], e[1] - dropOf(g, span, top), e[2]], vy, xx * all * 0.5 * W, 0, 0), span);
    const V = fitLens(g, look, from, fov, o), c = costOf(g, [a], V, look, { ...o, ignore: [fore, ...[].concat(o.ignore || [])] }) + (s === side ? 0 : 0.3);
    if (!best || c < best.c) best = { ...V, look, c };
    if (c < 0.3) break;
  }
  if (best.cut > 0.4 && !o.fixed) return frameOn(g, a, size, { ...o, toward: fore, ang: 0.7 * side });
  return take(g, best, { subject: [a, fore], ...o }, [a], 'over');
}

// Shorthands for `cams` in talk(): cams: { 'a.1': onFace(), 'a.2': overShoulder(b), 'a.3': twoShot({ who: [a, b] }) }
const dur = (g, l, o) => (o.push && !o.dur ? { dur: g.lengthOf(l) + 0.4 } : {});
export const onFace = (size = 'close', o = {}) => (g, a, b, l) => { frameOn(g, o.who || a, size, { toward: o.who ? undefined : b, ...dur(g, l, o), ...o }); };
export const overShoulder = (fore, o = {}) => (g, a, b, l) => { frameOver(g, o.who || a, fore || b, { ...dur(g, l, o), ...o }); };
export const twoShot = (o = {}) => (g, a, b, l) => { frameAll(g, o.who || [a, b].filter(Boolean), { ...dur(g, l, o), ...o }); };

// Whole-conversation coverage in these sizes, for `cams` as a function: talk(g, 'x', { cams: coverage({ sizes, side }) })
export function coverage(o = {}) {
  const sizes = o.sizes || ['two', 'close', 'over', 'bust', 'close', 'medium'];
  let axis = null, last = '';
  return (g, a, b, l, i) => {
    if (!a || !a.visible) return;
    if (b && (!b.visible || dist(a.pos, b.pos) > 8)) b = null;
    let k = sizes[i % sizes.length];
    if (!b && (k === 'two' || k === 'over')) k = 'bust';
    if (k + a.id === last) k = k === 'close' ? 'bust' : 'close';
    last = k + a.id;
    if (!axis && b) {
      const h = heading(a.pos, b.pos), m = mix3(a.pos, b.pos, 0.5), s = o.side ?? (angle(heading(m, g.cam.pos) - h) >= 0 ? 1 : -1);
      axis = h + s * Math.PI / 2;
    }
    const c = { dur: g.lengthOf(l) + 0.4, zoom: o.zoom, light: o.light, fov: o.fov, lift: o.lift };
    const s = b ? (angle(axis - heading(a.pos, b.pos)) >= 0 ? 1 : -1) : 1;
    if (k === 'two') frameAll(g, [a, b], { ...c, size: o.two || 'medium', yaw: o.yaw ?? axis - s * 0.25 });
    else if (k === 'over') frameOver(g, a, b, { ...c, fov: undefined, side: s });
    else frameOn(g, a, k, { ...c, toward: b, ang: (o.ang ?? 0.55) * s });
  };
}

// Step bystanders out of the line of sight of the shot just taken, on the same frame as the cut.
// makeWay(g, list, { keep: [actors], width, from, at, face })
export function makeWay(g, list, o = {}) {
  const c = o.from || g.cam.pos, at = o.at || g.cam.look, keep = [].concat(o.keep || [], g.cam.lit?.subject || []), w = o.width ?? 0.55;
  const yaw = heading(c, at), L = flat(c, at);
  for (const a of list) {
    if (!a || a.gone || keep.includes(a)) continue;
    const q = toSegment(a.pos[0], a.pos[2], c, at), need = w + a.r * a.size * 0.5;
    const dx = a.pos[0] - c[0], dz = a.pos[2] - c[2], z = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    if (z < -0.6 || z > L - 0.2 || q.d >= need) continue;
    const side = -dx * Math.cos(yaw) + dz * Math.sin(yaw), s = side >= 0 ? 1 : -1;
    const p = offset(c, yaw, s * (need + 0.1), 0, Math.max(0.3, z));
    a.place(ground(g, p[0], p[2], a.pos[1])); if (o.face) a.turn(o.face, true);
  }
}

// A light that belongs to the scene: lamp(g, { at, actor, off: [right, up, fwd], color, intensity, range, flicker }).
// Returns a handle whose fields may be changed; `to(intensity, sec)` eases it and `off()` removes it.
export function lamp(g, o = {}) {
  const { at, actor, off = [0, 0, 0], ...d } = { color: '#ffb060', intensity: 10, range: 10, flicker: 0, halo: 0.3, ...o };
  const L = { ...d, actor: actor ? g.actor(actor) : null, pos: at ? g.pos(at) : [0, 0, 0], off3: off, gone: false };
  let n = 0;
  L.where = () => (L.actor ? L.actor.at(...L.off3) : L.pos);
  L.to = (v, sec = 0.5) => { const a = L.intensity, k = ++n; return g.tween(sec, u => { if (k === n) L.intensity = a + (v - a) * u; }); };
  L.off = () => { n++; L.gone = true; };
  g.paint?.(V => {
    const l = V.R?.addLight?.({ type: 'point', priority: 2, dynamic: true, ...d, pos: L.where() }); if (!l) return null;
    let c = L.color;
    const f = () => { if (L.gone || L.actor?.gone) { l.intensity = 0; return; } l.position.fromArray(L.where()); l.intensity = L.intensity; l.distance = L.range; if (c !== L.color) l.color.set(c = L.color); };
    f.end = () => l.remove(); return f;
  });
  return L;
}
