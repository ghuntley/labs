// Coverage in the film's grammar: long lenses, faces off centre with room to look into, and
// foreground shoulders. Shots are described by how much of the subject the picture holds.
// Pure simulation code. The view nudges the drawn camera onto the real eyes (view/operator.js).
import { clamp, lerp, sub, add, norm, cross, dot, madd, dist, dist2, yawTo } from '../../core/util.js';
import { aspect, narrow, extent, mark } from './framing.js';
import { GRIP, OVER } from './pairs.js';
import { TUNE as T } from './tuning.js';
import { VISITS } from './looks.js';

// Share of the frame's height hidden by each letterbox bar in cutscenes.
export const BAR = 0.105;
const picture = (g, o) => ((o.bars ?? g.cine) ? 1 - 2 * BAR : 1);

// Where the eyes sit in each pose on a 1.8 m body: [right, up, forward].
const EYES = {
  idle: [0, 1.685, 0.06], arms_crossed: [0, 1.67, 0.05], sit: [0, 1.28, 0.02], sit_bound: [0, 1.25, 0.2], sit_talk: [0, 1.28, 0.02], sit_type: [0, 1.27, 0.22],
  sit_drive: [0, 1.29, 0.02], kneel: [0, 1.27, 0.14], kneel_both: [0, 1.19, 0.18], operate: [0, 1.64, 0.18], down: [0, 0.3, -0.67], dead_back: [0, 0.24, -0.71],
  dead_front: [0, 0.2, 0.75], hang: [0, 1.75, 0.02], phone_talk: [0, 1.66, 0.09], dual_aim: [0, 1.62, 0.16], pistol_aim: [0, 1.63, 0.16], aim_hold: [0, 1.67, 0.08],
  rifle_aim: [0.08, 1.59, 0.18], idle_tense: [0, 1.67, 0.14], sit_brace: [0, 0.83, -0.15], sit_floor: [0, 0.83, 0.05], crouch_idle: [0, 1.22, 0.36],
};
export function eyesOf(a) {
  const pr = a.data.pair;
  if (pr?.kind === 'grip') { const m = a.g?.actor?.(pr.with); if (m) return m.at(...GRIP.smith); }
  if (pr?.kind === 'over') { const m = a.g?.actor?.(pr.with); if (m) return m.at(...OVER.smith); }
  if (a.act?.hold && a.act.t > a.act.dur * 0.6 && /death|knockdown|collapse|launched/.test(a.act.clip)) return a.at(0, 0.25, a.act.clip === 'death_front' ? 0.7 : -0.7);
  const k = a.height / 1.8, b = a.base;
  if (b === 'lie_chair') return a.at(0, (a.data.seat ?? 0.6) + 0.46 * k, -0.67 * k);
  const e = EYES[b] || (a.crouch ? EYES.crouch_idle : b.startsWith('sit') ? EYES.sit : EYES.idle);
  const lift = b.startsWith('sit') && b !== 'sit_brace' && b !== 'sit_floor' && a.data.seat ? a.data.seat - 0.45 : 0;
  return a.at(e[0] * k, e[1] * k + lift, e[2] * k);
}

// [metres of picture height at the eyes, vertical lens angle, height of the eyes in the picture (-1..1)]
export const SIZES = {
  ecu: [0.2, 16, 0.12],     // brow to chin
  cu: [0.29, 18, 0.2],      // the whole face, crown cropped
  mcu: [0.42, 20, 0.26],    // head and shoulders
  ms: [0.72, 24, 0.4],      // waist up
  mw: [1.25, 28, 0.5],      // knees up
  full: [2.2, 32, 0.56],
};

// Light for one shot, in the vocabulary of the renderer's shot lighting (gfx/README.md): a preset name,
// `false`, or { preset, key, fill, rim, side, angle, from, color, grade, ... }. Left out, the set's own
// `env.shotLight` and `g.shotLight` apply. A shot that names its light is lit at any distance.
export const lightHint = (g, l) => (l === undefined || l === null ? undefined : l);
// Default light for the rest of this beat on this set, over whatever this act asks of a set it visits.
export function lightFor(g, l) {
  const home = VISITS[g.setId]?.light;
  if (!l) g.shotLight = home ? { ...home } : null;
  else g.shotLight = typeof l === 'object' ? { wide: false, ...home, ...l } : l;
}

function axes(pos, look) { const f = norm(sub(look, pos)), r = norm(cross(f, [0, 1, 0])); return { f, r, u: cross(r, f) }; }

// The point to aim at so that `p` lands at (x, y) in the picture, each -1..1.
export function aimFor(pos, p, fov, x, y, pic = 1, asp = 16 / 9) {
  const [hx, hy] = extent(fov, asp), d = dist(pos, p);
  let look = p;
  for (let i = 0; i < 3; i++) {
    const B = axes(pos, look), z = dot(sub(p, pos), B.f);
    const want = madd(madd(p, B.r, -x * hx * z), B.u, -y * hy * pic * z);
    look = madd(pos, norm(sub(want, pos)), d);
  }
  return look;
}
// Lens angle that holds `h` metres of picture at distance d.
export const fovAt = (h, d, pic = 1) => 2 * Math.atan(h / pic / 2 / d) * 180 / Math.PI;
export const distFor = (h, fov, pic = 1) => h / pic / 2 / Math.tan(fov * Math.PI / 360);

// Free distance from `p` toward `dir`.
function room(g, p, dir, d) { const hit = g.world.raycast(p, dir, d + 0.2, 'cam'); return hit ? Math.max(0, hit.t - 0.2) : d; }
// Somebody else standing in the line of sight.
function blocked(g, p, pos, skip) {
  const seg = sub(pos, p), l = Math.hypot(seg[0], seg[2]) || 1;
  for (const o of g.actors.values()) {
    if (skip.includes(o) || !o.visible || o.removed || !o.alive) continue;
    const v = sub(o.pos, p), t = (v[0] * seg[0] + v[2] * seg[2]) / (l * l);
    if (t < 0.05 || t > 1.15) continue;
    const off = Math.abs(v[0] * seg[2] - v[2] * seg[0]) / l, y = p[1] + seg[1] * t;
    if (off < 0.3 && y < eyesOf(o)[1] + 0.2) return true;
  }
  return false;
}

function shoot(g, a, eye, pos, look, o) {
  const k = o.k ?? T.coverPushK, dur = o.dur ?? 5;
  const to = o.to || (o.slide ? add(mix(pos, eye, k), o.slide) : mix(pos, eye, k));
  const pr = g.cam.shot({ pos, look, fov: o.fov, dur, linear: true, roll: o.roll, aperture: o.aperture ?? T.coverAperture,
    to: { pos: to, look: o.look2 || look, fov: o.fov2, roll: o.roll2 }, light: lightHint(g, o.light), subject: a || undefined });
  mark(g, { fixed: true, focus: a || eye, keep: o.keep, lens: o.lens, on: a && o.lock !== false ? { a, eye, k: o.lock ?? 1 } : undefined });
  g.cam.rescuePull?.();
  return pr;
}
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// A single on one person.
//   kind  ecu | cu | mcu | ms | mw | full, or metres of picture height
//   o.from   whom they address; the lens sits `ang` off that line (default: their facing)
//   o.ang    radians off the line, positive toward the subject's left; o.side flips it
//   o.x, o.y where the eyes land in the picture (-1..1); by default opposite the way they look
//   o.up     metres the lens sits above the eyes; o.fov lens angle; o.k push; o.slide lateral drift
//   o.over   a person whose head and shoulder fill the near edge of the frame
export function single(g, a, kind = 'cu', o = {}) {
  a = g.actor(a); if (!a) return;
  const S = typeof kind === 'number' ? [kind, o.fov ?? 22, clamp(0.1 + (kind - 0.2) * 0.5, 0.1, 0.55)] : SIZES[kind] || SIZES.cu;
  const n = narrow(g), asp = aspect(g), pic = picture(g, o);
  const eye = o.at || eyesOf(a);
  // Upright screens show more of the body so the head keeps a sensible width.
  const h = (o.h ?? S[0]) * (o.zoom ?? 1) * lerp(1, T.coverTallK, n);
  let fov = o.fov ?? S[1];
  const y = (o.y ?? S[2]) * (1 - n * 0.3) + (o.lift || 0);
  const over = o.over && n < 0.5 ? g.actor(o.over) : null;
  if (over && over !== a) { const r = dirty(g, a, over, eye, h, y, pic, asp, o); if (r) return r; }
  const from = o.from || o.over ? g.actor(o.from || o.over) : null;
  const base = o.yaw ?? (from && from !== a ? yawTo(a.pos, from.pos) : a.yaw);
  const ang = (o.ang ?? T.coverAngleRad) * (o.side ?? 1), up = o.up ?? 0;
  let d = distFor(h, fov, pic);
  const dirOf = t => norm([Math.sin(base + t) * d, up, Math.cos(base + t) * d]);
  let t = ang, free = d;
  if (!o.noclip) {
    const skip = [a];
    let best = -1;
    for (const c of [ang, -ang, ang * 0.5, -ang * 0.5, ang * 1.6, -ang * 1.6, ang + 0.6, ang - 0.6]) {
      const dir = dirOf(c), f = room(g, eye, dir, d), ok = !blocked(g, eye, madd(eye, dir, f), skip);
      const score = f / d - (ok ? 0 : 0.6);
      if (score > best + 0.08) { best = score; t = c; free = f; }
      if (score > 0.92) break;
    }
  }
  if (free < d) { d = Math.max(free, 0.45); fov = Math.min(60, fovAt(h, d, pic)); }
  const pos = madd(eye, dirOf(t), d);
  // Looking off to one side leaves room ahead of the face. A lens on their left sees them look screen left.
  const lead = clamp(Math.sin(t) * 1.3, -1, 1) * (o.lead ?? T.coverLead);
  const x = (o.x ?? lead) * (1 - n * 0.85);
  const look = aimFor(pos, eye, fov, x, y, pic, asp);
  return shoot(g, a, eye, pos, look, { ...o, fov, aperture: o.aperture ?? (h > 1 ? 0.5 : T.coverAperture) });
}

// Over someone's shoulder: their head crowds one edge, the subject sits across from it.
function dirty(g, a, over, eye, h, y, pic, asp, o) {
  const oe = eyesOf(over), gap = dist2(eye, oe);
  if (gap < 0.5 || gap > 6) return null;
  const ax = norm([oe[0] - eye[0], 0, oe[2] - eye[2]]), rt = [-ax[2], 0, ax[0]];
  const [hx] = extent(30, asp), ratio = hx / extent(30, asp)[1];
  for (const s of o.side ? [o.side, -o.side] : [1, -1]) {
    // s = 1 puts the foreground head on the left of the picture.
    const back = o.back ?? clamp(gap * 0.45, 0.7, 1.6), d = gap + back;
    const fov = fovAt(h, d, pic); if (fov < 9 || fov > 45) return null;
    const half = Math.atan(h / pic / 2 / d) ;
    const tanX = Math.tan(half) * ratio;
    const x = (o.x ?? 0.3 * s), edge = (o.edge ?? 0.92) * -s;
    // Solve the sideways offset of the lens that separates the two heads by that much of the frame.
    const sep = Math.atan(x * tanX) - Math.atan(edge * tanX);
    let lo = 0, hi = 2.5;
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2, ang = Math.atan2(m, back) - Math.atan2(m, d);
      if (ang < Math.abs(sep)) lo = m; else hi = m;
    }
    const off = (lo + hi) / 2;
    // Camera looks along -ax; screen right is (ax[2], 0, -ax[0]) = -rt.
    const pos = madd(madd([eye[0], 0, eye[2]], ax, d), rt, -s * off);
    pos[1] = lerp(eye[1], oe[1], 0.5) + (o.up ?? 0.02);
    const v = sub(pos, eye), l = Math.hypot(...v);
    if (!o.noclip && (room(g, eye, norm(v), l) < l - 0.01 || blocked(g, eye, pos, [a, over]))) continue;
    const f2 = fovAt(h, l, pic), look = aimFor(pos, eye, f2, x, y, pic, asp);
    return shoot(g, a, eye, pos, look, { ...o, fov: f2, k: o.k ?? T.coverPushK * 0.5 });
  }
  return null;
}

// Two people in one frame, from the side given by `yaw` (bearing from their midpoint to the lens).
export function two(g, a, b, o = {}) {
  a = g.actor(a); b = g.actor(b);
  const A = eyesOf(a), B = eyesOf(b), mid = mix(A, B, o.bias ?? 0.5), n = narrow(g), asp = aspect(g), pic = picture(g, o);
  if (n > 0.5) return single(g, o.lead || a, o.tall || 'mcu', { from: (o.lead || a) === a ? b : a, ...o.solo, dur: o.dur, light: o.light });
  const line = yawTo(A, B), yaw = o.yaw ?? line + (o.side ?? 1) * (Math.PI / 2) + (o.ang || 0);
  const fov = o.fov ?? 26, [hx, hy] = extent(fov, asp);
  const out = [Math.sin(yaw), 0, Math.cos(yaw)], r = [out[2], 0, -out[0]];
  const span = Math.abs(dot(sub(A, B), r)) + (o.pad ?? 0.7);
  const h = Math.max(o.h ?? 0.6, span / (hx / hy) * pic);
  let d = distFor(h, fov, pic), f = fov;
  const dir = norm([out[0] * d, o.up ?? 0, out[2] * d]);
  if (!o.noclip) { const fr = room(g, mid, dir, d); if (fr < d) { d = Math.max(0.8, fr); f = Math.min(65, fovAt(h, d, pic)); } }
  const pos = madd(mid, dir, d), look = aimFor(pos, mid, f, o.x ?? 0, o.y ?? 0.3, pic, asp);
  const lead = o.lead || a, light = o.light === false || (h > 1.3 && !o.light) ? o.light : { with: lead === a ? b : a, ...(typeof o.light === 'string' ? { preset: o.light } : o.light) };
  return shoot(g, lead, mid, pos, look, { ...o, light, fov: f, keep: [a, b], lock: false, aperture: o.aperture ?? 0.6 });
}

// An insert or composed shot on a point: `h` metres of picture from bearing `yaw`.
export function insert(g, p, h, yaw, o = {}) {
  const n = narrow(g), asp = aspect(g), pic = picture(g, o), fov = o.fov ?? 24, H = h * lerp(1, 1.5, n);
  const el = o.el ?? 0, d = distFor(H, fov, pic);
  const pos = [p[0] + Math.sin(yaw) * Math.cos(el) * d, p[1] + Math.sin(el) * d, p[2] + Math.cos(yaw) * Math.cos(el) * d];
  const look = aimFor(pos, p, fov, (o.x || 0) * (1 - n), o.y || 0, pic, asp);
  // An insert on hands or a prop is lit where it looks.
  const light = o.light === false || !o.subject ? o.light : { at: p, ...(typeof o.light === 'string' ? { preset: o.light } : o.light) };
  return shoot(g, o.subject ? g.actor(o.subject) : null, p, pos, look, { ...o, light, fov, lock: false });
}

// A frame from a fixed lens position that places `p` (a point or an actor's eyes) at (x, y).
export function place(g, pos, p, o = {}) {
  const a = Array.isArray(p) ? null : g.actor(p), e = a ? eyesOf(a) : p, n = narrow(g), asp = aspect(g), pic = picture(g, o);
  const fov = o.h ? fovAt(o.h * lerp(1, 1.4, n), dist(pos, e), pic) : o.fov ?? 30;
  const look = aimFor(pos, e, fov, (o.x || 0) * (1 - n * 0.85), o.y || 0, pic, asp);
  return shoot(g, a || (o.subject ? g.actor(o.subject) : null), e, pos, look, { ...o, fov, lock: a ? o.lock : false });
}

// Conversation coverage. Keeps to one side of the line between each pair.
// kinds: per line, a size, 'ots' (dirty single), 'two', or an options object {kind, ...}, or a function.
export async function converse(g, ids, o = {}) {
  const kinds = o.kinds || ['mcu', 'ots', 'cu', 'ots'];
  const cast = [...new Set(ids.filter(i => typeof i === 'string').map(i => g.speaker(g.lineDef(i), {})).filter(Boolean))];
  let n = o.n || 0, prev = o.prev ? g.actor(o.prev) : null;
  const axis = o.axis || [1, 0, 0.3];
  for (const id of ids) {
    if (typeof id === 'function') { await id(g); continue; }
    if (typeof id === 'number') { await g.wait(g.quick ? Math.min(id, 0.1) : id); continue; }
    const l = g.lineDef(id), a = l.vo ? null : g.speaker(l, {});
    let other = (l.to && g.actor(l.to)) || (prev && prev !== a ? prev : cast.find(c => c !== a)) || (a !== g.player ? g.player : null);
    if (other === a) other = null;
    if (a && other && o.look !== false) { a.look(other); other.look(a); if (o.turn) a.turn(other); }
    let K = kinds[n % kinds.length]; n++;
    const dur = g.lineDur(l) + 0.5;
    if (typeof K === 'function') await K(g, a, other);
    else if (a && K) {
      const spec = typeof K === 'object' ? { ...K } : { kind: K };
      // The lens stays on the same side of the line for both people.
      let side = o.side ?? 1;
      if (other) { const yaw = yawTo(a.pos, other.pos), left = [Math.cos(yaw), 0, -Math.sin(yaw)]; side = (dot(left, axis) >= 0 ? 1 : -1) * (o.side ?? 1); }
      const base = { from: other || undefined, side, dur, light: o.light, ...(o.each || {}), ...(o.per?.[a.id] || {}) };
      const kind = spec.kind; delete spec.kind;
      if (kind === 'ots' && other) single(g, a, spec.size || 'mcu', { ...base, over: other, ...spec });
      else if (kind === 'two' && other) two(g, a, other, { side, dur, light: o.light, ...spec });
      else single(g, a, SIZES[kind] || typeof kind === 'number' ? kind : 'mcu', { ...base, ...spec });
    }
    await g.say(id, { gap: g.quick ? 0 : o.gap ?? 0.25 });
    if (a) prev = a;
  }
  if (o.look !== false && o.keepLook !== true) for (const c of cast) c.look(null);
}

// A shot that travels with a moving subject. `off` places the lens from the subject in world axes
// (or in the frame of `o.yaw`); the lens holds `h` metres of picture around a point `o.up` above their feet,
// or around their eyes. o.drift moves the lens by that much over o.dur seconds; o.lag eases the follow.
export function track(g, a, off, h, o = {}) {
  a = g.actor(a);
  const n = narrow(g), asp = aspect(g), pic = picture(g, o), H = h * lerp(1, T.coverTallK, n);
  const yaw = o.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const turn = v => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s];
  const O = turn(off), D = turn(o.drift || [0, 0, 0]);
  let t = 0, at = null;
  const aim = () => (o.up === undefined ? eyesOf(a) : [a.pos[0], a.pos[1] + o.up, a.pos[2]]);
  g.cam.aperture = o.aperture ?? 0.6; g.cam.focusOverride = undefined;
  g.cam.drive((cam, dt, rdt) => {
    t += rdt || 0;
    const p = aim(), u = clamp(t / (o.dur || 4), 0, 1);
    at = !at || !o.lag || !rdt ? p : mix(at, p, 1 - Math.exp(-o.lag * rdt));
    const pos = add(add(at, O), D.map(v => v * u));
    if (o.floor !== undefined) pos[1] = Math.max(o.floor, pos[1]);
    const fov = o.fov ?? fovAt(H, dist(pos, at), pic);
    cam.pos = pos; cam.look = aimFor(pos, at, fov, (o.x || 0) * (1 - n * 0.85), o.y || 0, pic, asp); cam.fov = fov; cam.roll = o.roll || 0;
  }, { blend: 0, light: lightHint(g, o.light), subject: a });
  mark(g, { fixed: true, ride: true, focus: o.up === undefined ? a : undefined, keep: o.keep });
  return g.cam;
}
