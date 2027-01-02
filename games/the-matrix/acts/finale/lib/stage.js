// Staging helpers shared by the finale chapters. Pure simulation code.
import { T } from './tuning.js';
import { viewFov } from '../../../core/layout.js';
import * as Lens from './lens.js';
import { clamp, lerp, damp, dist, dist2, mix3, add, sub, norm, madd, local, yawTo, fwd, smooth, easeOut, easeInOut, turnTo, wrap } from '../../../core/util.js';
export { T, clamp, lerp, damp, dist, dist2, mix3, add, sub, norm, madd, local, yawTo, fwd, smooth, easeOut, easeInOut, turnTo, wrap };

// View code shared by every finale chapter, including beats on other acts' sets. Loaded with the chapter in a browser.
const viewKit = {};
export const loadView = () => import('../view/operator.js').then(m => { viewKit.install = m.install; }, err => console.warn(err));

// ------------------------------------------------------------------ state and time
// Per-beat presentation state read by the set views.
export function begin(g, o = {}) {
  if (g.fin?.chat) close(g, g.fin.chat);
  g.fin = { gen: g.gen, rounds: [], rings: [], bursts: [], ...o };
  // light on the subjects of this beat's shots, for the renderer's rig
  g.shotLight = o.light === undefined ? null : o.light === false ? false : { wide: false, ...Lens.shotLight(o.light) };
  g.gradeTrim = o.grade ?? null;
  guardLines(g);
  if (g.keepEvents && !g.finView) { g.finView = true; g.view(V => { if (V.finOperator) return; if (viewKit.install) viewKit.install(V); else loadView().then(() => viewKit.install?.(V)); }); }
  for (const c of g.world.cols) if (c.src) c.off = !!c.src.off;
  g.carry.finale ||= {};
  return g.fin;
}
export const carry = g => (g.carry.finale ||= {});
export const q = (g, s) => (g.quick ? Math.max(T.quickWaitSec, s * T.quickScale) : s);
export const hold = (g, s) => g.wait(q(g, s));
export const diff = (g, a, b, c) => [a, b, c][g.difficulty] ?? b;
export const sfx = (g, name, o = {}) => g.sfx(name, { rate: 1 + (g.rand() - 0.5) * 2 * T.pitchJitter, ...o });
export const P = (g, t, x = 0, y = 0, z = 0) => { const p = g.where(t).pos; return [p[0] + x, p[1] + y, p[2] + z]; };
export const has = (g, a) => !!g.setDef?.anchors?.[a];
export const anc = (g, a, fb) => g.setDef?.anchors?.[a] || fb;
export const burst = (g, pos, o = {}) => { const F = g.fin; F.bursts = F.bursts.filter(b => g.time - b.t < (b.dur || 1.2)); F.bursts.push({ pos, t: g.time, ...o }); };

// ------------------------------------------------------------------ actors
// Spawn points name anchors, even when an actor shares the name.
const spot = (g, at) => (typeof at === 'string' && g.setDef?.anchors?.[at]) || at;
export function hero(g, cast, at, o = {}) {
  const a = g.hero(cast, spot(g, at), { kit: 'runner', ...o });
  if (o.base) a.pose(o.base);
  if (o.mode) a.mode = o.mode;
  return a;
}
export const runner = (g, at, o = {}) => hero(g, 'neo:black', at, { kit: ['vault', 'slide'], speed: T.chaseSpeedMul, glasses: false, cam: { dist: 3.2, fov: 60 }, ...o });
export const npc = (g, id, cast, at, o = {}) => g.spawn(id, cast, spot(g, at), { team: 'neutral', ...o });
export function seat(a, at, clip = 'sit', s) { a.place(spot(a.g, at)); a.mode = 'fixed'; a.pose(clip); if (s !== undefined) a.data.seat = s; return a; }
export function stand(a, at) { a.stopAnim(); a.pose(null); a.mode = 'ground'; delete a.data.seat; a.pitch = a.roll = 0; if (at) a.place(at); return a; }
export const face = (a, b) => { a.turn(b, true); b.turn(a, true); };
export const arm = (a, w = 'pistol') => { a.hold(w); return a; };
export const disarm = (g, a) => { if (a === g.player || a.f) g.arm(a, 'fists'); a.hold(null); a.hold(null, 'handL'); a.aim = null; return a; };
// Prefer an extended clip when the animation library has it.
export const alt = (g, clip, fb) => (g.env.clips?.[clip] ? clip : fb);
export const evAt = (g, clip, name, fb) => g.clip(clip).events?.find(e => e[1] === name)?.[0] ?? fb;
export const dur = (g, clip) => g.clip(clip).dur;
export const hitAt = (g, clip, i = 0) => { const m = g.clip(clip); return m.hits?.[i] ?? m.dur * 0.45; };

// Move an actor there, snapping if it takes too long.
export async function go(g, a, to, o = {}) {
  const pts = Array.isArray(to) && typeof to[0] !== 'number' ? to : [to];
  let L = 0, p = a.pos; for (const t of pts) { const w = g.where(t).pos; L += dist(p, w); p = w; }
  const speed = o.speed || (o.run ? 5.6 : 1.6);
  if (g.quick && !o.keep) { await g.wait(0.05); a.place(pts[pts.length - 1]); return; }
  await a.go(to, { ...o, speed, timeout: o.timeout || L / speed + 2.5 });
}
// Knock an actor down and leave them lying.
export async function floor(g, a, clip = 'knockdown', rest = 'down') { a.pose(rest); await a.anim(clip, { hold: false }); }
export async function rise(g, a, clip = 'get_up') { const p = a.anim(clip); a.pose(null); await p; }

// ------------------------------------------------------------------ camera
export const narrow = g => g.aspect < 1.2;
// o.keep: subjects that must stay in frame on narrow screens. o.tall: {pos, look, fov, to} replaces the shot there.
// Other shots on narrow screens pan and widen a little to hold whoever the 16:9 frame held; keep:false opts out.
export function shot(g, pos, look, o = {}) {
  const d = o.dur ? q(g, o.dur) : 0;
  let to = o.to, fov = o.fov ?? 40;
  if (narrow(g) && o.tall) ({ pos = pos, look = look, fov = fov, to } = o.tall);
  if (!to && o.push) to = { pos: mix3(pos, g.cam.pt(look), o.push) };
  if (narrow(g) && !o.tall && o.keep !== false && !o.track && !o.path && !o.attach) {
    const P0 = g.cam.pt(pos), L0 = g.cam.pt(look);
    const pts = o.keep ? o.keep.map(k => (k.eye ? k.eye : g.cam.pt(k))) : subjects(g, P0, L0, fov);
    if (pts.length) {
      const how = o.keep ? o : { ...o, fixed: true, margin: 0.25, lift: 0.25, maxFov: Math.min(T.tallMaxFovDeg, fov * 1.35) };
      const A = reframe(g, P0, L0, fov, pts, how);
      if (to) { const B = reframe(g, to.pos ? g.cam.pt(to.pos) : P0, to.look ? g.cam.pt(to.look) : L0, to.fov ?? fov, pts, { ...how, swing: A.swing }); to = { ...to, pos: B.pos, look: B.look, fov: B.fov }; }
      ({ pos, look, fov } = A);
    }
  }
  const rest = { ...o }, lit = o.lit; delete rest.lit; delete rest.grade;
  for (const k of TRIM) delete rest[k];
  const p = g.cam.shot({ ...rest, light: o.light ?? lightFor(g, lit, o.grade), fov, pos, look, to, dur: d || (to ? q(g, 4) : 0) });
  // o.lit tunes the light on the subject for this shot; false turns it off
  if (g.fin) g.fin.lit = lit === undefined ? null : { ...(lit ? own(lit) : { off: true }), s: g.cam.s };
  trim(g, o);
  return p;
}
// What only this shot gets, applied by ../view/operator.js:
//   grade   trim of the grade for this shot ({ev, contrast, sat, warm, ...}), where the renderer has it
//   ev      exposure trim in stops.  post  other post channels, e.g. {vignette: 0.3}
//   hand    handheld drift (1 is subtle); handRate speeds it up
//   hide    actors kept out of frame.  focusOn, focusPart  focus on someone else
//   nudge   [[actor, [dx, dy, dz]]] cheats where someone is drawn for this shot alone
//   lamps   [{pos | at, target, color, intensity, range, ...}] lights for this shot alone. `at` is [right, up, toward camera]
//           in metres from the subject; `to` likewise for the target. `lux` sets intensity from the exposed level wanted at the subject.
//   dim     scale of the set's own lights, or {tag: scale, '*': scale}. g.fin.lampK does the same for the beat
//   state   values the set view reads through S.cue (see ../view/set.js)
const TRIM = ['ev', 'post', 'hand', 'handRate', 'hide', 'nudge', 'focusOn', 'focusPart', 'lamps', 'dim', 'state', 'near'];
export function trim(g, o) {
  let t = null;
  for (const k of TRIM) if (o[k] !== undefined && o[k] !== null) (t ||= {})[k] = o[k];
  if (t && g.cam.s) g.cam.s.trim = Object.assign(g.cam.s.trim || {}, t);
  else if (t && g.fin) g.fin.trim = t;
  return t;
}
// What the renderer's shot lighting is told. `lit` takes its fields (gfx/README.md, "Shot lighting") or a preset name.
export function lightFor(g, lit, grade) {
  let L = lit === undefined || lit === null ? undefined : Lens.shotLight(lit);
  if (grade !== undefined) L = L === false ? { off: true, grade } : { ...(L === true ? {} : L), grade };
  return L;
}
// Change the light of the beat's shots from here on.
export function beatLight(g, lit) { if (g.fin) g.fin.light = lit; g.shotLight = lit === undefined || lit === null ? null : lit === false ? false : { wide: false, ...Lens.shotLight(lit) }; }
const own = lit => (lit && typeof lit === 'object' ? lit : {});

// A shot composed around someone's face.
//   size   'ecu' 'bcu' 'cu' 'mcu' 'ms' 'mws' 'ws', or metres of height inside the letterbox
//   a      degrees round from the way they face, toward their right (they then look to screen right)
//   yaw    world direction from subject to camera instead; `from` a point the camera looks from
//   up     degrees above eye level.  x, y  where the eyes sit in frame, -1..1
//   with   a second actor, `mix` of the way toward them.  part 'chest' 'body' 'handR' ...
//   push   share of the distance closed over `dur`; arc degrees swung; slide, crane metres travelled; end {x, y, fov}
//   track  follow a moving subject; hold keeps the frame where it started
//   face   [az, el] degrees in the head's own frame, for people lying down; level rolls their crown that many degrees off upright
//   toward measure `a` from the direction of another actor.  off  world offset of the framed point.  d  fixed distance
//   fov, span, roll, aperture, wide (metres kept across a tall frame), tall (overrides there), noclip, flip:false
//   settle seconds over which the frame snaps onto the pose. Also takes lit and everything trim() takes.
export function cover(g, a, size = 'cu', o = {}) {
  if (narrow(g) && o.tall) { o = { ...o, ...o.tall, tall: undefined }; size = o.size || size; }
  const L = { a, b: o.with || null, mix: o.mix ?? 0.5, part: o.part, partB: o.partB, off: o.off, face: o.face, level: o.level, hold: !!o.hold,
    k: o.k ?? (o.track ? T.lensTrackK : T.lensFollowK), limit: o.track ? 0 : o.stray ?? T.lensStrayM, settle: o.settle ?? T.lensSettleSec };
  let P0 = Lens.anchorOf(L, Lens.eyeOf);
  let yaw = o.yaw ?? (o.from ? yawTo(P0, g.where(o.from).pos) : Lens.around(o.toward ? yawTo(a.pos, g.where(o.toward).pos) : a.yaw, o.a ?? 0));
  let opt = o;
  if (L.b && narrow(g) && !o.face && o.fit !== false) {
    // two people side by side do not fit a tall frame: swing toward the line joining them, or favour the first
    const A0 = Lens.eyeOf(a, L.part), B0 = Lens.eyeOf(L.b, L.partB), ax = yawTo(A0, B0);
    const e = [ax, ax + Math.PI].map(v => wrap(v - yaw)).sort((p, r) => Math.abs(p) - Math.abs(r))[0];
    if (dist2(A0, B0) > 0.35) yaw += clamp(e, -0.9, 0.9) * 0.75;
    L.mix *= 0.6; P0 = Lens.anchorOf(L, Lens.eyeOf);
  }
  L.P0 = P0;
  if (o.face) {
    const { F, U } = Lens.facing(a), d = Lens.faceDir(F, U, o.face[0], o.face[1]); yaw = d.yaw;
    opt = { ...o, up: d.up * 180 / Math.PI, roll: o.level !== undefined ? Lens.rollFor(d, U, o.level) : o.roll };
  }
  const s = L.spec = Lens.spec(size, opt, g.aspect || 16 / 9, yaw);
  if (!o.noclip) {
    // too little room: come closer on a wider lens, or try the other side
    const room = sp => { let k = 1; for (const u of [0, 1]) { const c = Lens.compose({ ...sp, fit: 1, x: 0, y: 0, x1: 0, y1: 0 }, P0, u), v = sub(c.pos, P0), l = Math.hypot(...v), h = g.world.raycast(P0, norm(v), l + 0.15, 'cam'); if (h) k = Math.min(k, Math.max(0.35, h.t - 0.15) / l); } return Math.min(1, k); };
    let k = room(s);
    if (k < 0.7 && o.a && !o.yaw && !o.from && !o.face && o.flip !== false) {
      const m = Lens.spec(size, { ...opt, x: -(o.x ?? 0), arc: -(o.arc ?? 0), end: o.end && { ...o.end, x: o.end.x !== undefined ? -o.end.x : undefined } }, s.aspect, yaw + 2 * o.a * Math.PI / 180), k2 = room(m);
      if (k2 > k + 0.15) { Object.assign(s, m); k = k2; }
    }
    s.fit = k;
  }
  L.floor = o.floor ?? (o.noclip ? undefined : a.pos[1] + 0.06);
  const A = Lens.compose(s, P0, 0), B = Lens.compose(s, P0, 1), d = o.dur ? q(g, o.dur) : 0;
  const { lit } = o;
  const p = g.cam.shot({ pos: A.pos, look: A.look, fov: A.fov, roll: A.roll, to: d ? B : undefined, dur: d, ease: o.ease || (o.linear === false ? easeInOut : u => u), blend: o.blend,
    aperture: o.aperture ?? (s.span < 0.6 ? T.lensAperture : s.span < 1.4 ? 0.5 : 0.3), focus: o.focus, subject: o.subject || a, light: o.light ?? lightFor(g, lit, o.grade) });
  const S = g.cam.s; S.lens = L;
  if (g.fin) g.fin.lit = lit === undefined ? { who: a, s: S } : { on: a, ...(lit ? own(lit) : { off: true }), s: S };
  trim(g, o);
  L.owns = (c, s2) => Math.abs(c.fov - lerp(s2.from.fov, s2.to.fov, s2.dur ? s2.ease(clamp(s2.t / s2.dur, 0, 1)) : 1)) < 0.01 && dist(c.pos, mix3(s2.from.pos, s2.to.pos, s2.dur ? s2.ease(clamp(s2.t / s2.dur, 0, 1)) : 1)) < 0.01;
  if (o.track) {
    const off = g.every(() => {
      if (g.cam.s !== S) { off(); return; }
      const P = Lens.anchorOf(L, Lens.eyeOf), A2 = Lens.compose(s, P, 0), B2 = d ? Lens.compose(s, P, 1) : A2;
      Object.assign(S.from, { pos: A2.pos, look: A2.look }); Object.assign(S.to, { pos: B2.pos, look: B2.look });
    });
  }
  return p;
}
// Over `b`'s shoulder onto `a`. side 1 puts b on the right of frame.
export function ots(g, a, b, size = 'mcu', o = {}) {
  const side = o.side ?? 1, gap = dist2(a.pos, b.pos), deg = o.a ?? clamp(Math.atan2(0.42, gap + 0.8) * 180 / Math.PI, 10, 30);
  return cover(g, a, size, { toward: b, x: -0.25 * side, d: gap + 0.9, ...o, a: deg * side, fov: o.fov ?? fovFor(size, gap + 0.9, g.aspect) });
}
const fovFor = (size, d, aspect) => { const span = typeof size === 'number' ? size : (Lens.SIZES[size] || Lens.SIZES.cu)[0]; return clamp(2 * Math.atan(span / (2 * d * Lens.open(aspect || 1.78))) * 180 / Math.PI, 12, 60); };
// The people a 16:9 shot is about, when a narrow screen would crop them.
function subjects(g, pos, look, fov) {
  const rad = Math.PI / 180, f = norm(sub(look, pos)), r = norm([-f[2], 0, f[0]]);
  if (Math.abs(f[1]) > 0.8) return [];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const tv = Math.tan(fov * rad / 2), tw = tv * 16 / 9, tn = Math.tan(viewFov(fov, g.aspect) * rad / 2) * g.aspect, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let list = [];
  for (const a of g.actors.values()) {
    if (!a.visible || a.removed || a.data.ped || a.data.extra) continue;
    const e = a.eye, d = sub(e, pos), z = dot(d, f); if (z < 0.5 || z > 30) continue;
    const x = dot(d, r) / z, y = dot(d, u) / z;
    if (Math.abs(x) > tw * 0.85 || Math.abs(y) > tv * 0.95 || !g.world.clear(pos, e, 'cam')) continue;
    list.push({ e, x, z, lead: a === g.player });
  }
  if (!list.length) return [];
  // whoever stands nearest the centre leads; others count when they share that depth
  list.sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
  const main = list[0];
  list = list.filter(s => s === main || (s.z < main.z * 1.5 + 0.5 && s.z > main.z / 1.5 - 0.5));
  if (list.every(s => Math.abs(s.x) < tn * 0.7)) return [];
  // a centred close-up keeps its subject
  if (Math.abs(main.x) < tn * 0.3 && main.z < 2.2) return [];
  const span = l => Math.max(...l.map(s => s.x)) - Math.min(...l.map(s => s.x));
  const most = 2 * 0.8 * Math.tan(viewFov(Math.max(fov, Math.min(T.tallMaxFovDeg, fov * 1.35)), g.aspect) * rad / 2) * g.aspect;
  while (list.length > 1 && span(list) > most) list.pop();
  return list.every(s => Math.abs(s.x) < tn * 0.7) ? [] : list.map(s => s.e);
}
// Refit a 16:9 shot for a narrow screen: centre the subjects, swing toward the line between them
// when they stand too far apart, then widen the lens.
export function reframe(g, pos, look, fov, pts, o = {}) {
  const asp = g.aspect, k = viewFov(10, asp) / 10, rad = Math.PI / 180;
  const halfW = f => Math.tan(viewFov(f, asp) * rad / 2) * asp;
  const mid = pts.reduce((m, p) => add(m, p.map(v => v / pts.length)), [0, 0, 0]);
  const margin = o.margin ?? 0.3;
  const spread = (P, L) => {
    const f = norm(sub(L, P)), r = norm([-f[2], 0, f[0]]), m = margin / Math.max(1, dist(P, mid));
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { const d = sub(p, P), z = Math.max(0.3, d[0] * f[0] + d[1] * f[1] + d[2] * f[2]), x = (d[0] * r[0] + d[2] * r[2]) / z; lo = Math.min(lo, x - m); hi = Math.max(hi, x + m); }
    return { lo, hi, f, r };
  };
  const aim = P => {
    let L = [mid[0], lerp(look[1], mid[1] - 0.12, o.lift ?? 0.6), mid[2]]; const D = dist(P, L);
    for (let i = 0; i < 4; i++) { const s = spread(P, L); L = madd(P, norm(madd(s.f, s.r, (s.lo + s.hi) / 2)), D); }
    return L;
  };
  const need = P => { const s = spread(P, aim(P)); return (s.hi - s.lo) / 2 / 0.9; };
  const fovFor = w => 2 * Math.atan(w / asp) / rad / k;
  const cap = Math.max(fov, Math.min(o.maxFov ?? T.tallMaxFovDeg, 96 / k));
  let P = pos, swing = o.swing || 0;
  const base = [pos[0] - mid[0], 0, pos[2] - mid[2]], R0 = Math.hypot(base[0], base[2]) || 1, a0 = Math.atan2(base[0], base[2]);
  const around = (sw, R = R0) => safe(g, mid, [mid[0] + Math.sin(a0 + sw) * R, pos[1], mid[2] + Math.cos(a0 + sw) * R]);
  if (o.swing === undefined && !o.fixed && pts.length > 1 && need(P) > halfW(cap)) {
    // the axis joining the two subjects furthest apart
    let A = pts[0], B = pts[1], far = -1;
    for (const p of pts) for (const q2 of pts) { const l = dist2(p, q2); if (l > far) { far = l; A = p; B = q2; } }
    const ax = yawTo(A, B), ends = [wrap(ax - a0), wrap(ax + Math.PI - a0)].sort((x, y) => Math.abs(x) - Math.abs(y));
    if (o.behind) { const b = o.behind.eye || o.behind; ends.sort((x, y) => dist2(around(x), b) - dist2(around(y), b)); }
    let best = need(P);
    for (const e of ends) {
      for (let i = 1; i <= 8; i++) {
        const sw = e * (i / 8) * (o.swingMax ?? 0.8), C = around(sw);
        if (dist2(C, mid) < R0 * 0.6 || pts.some(p => dist2(C, p) < 0.7)) break;
        const w = need(C); if (w < best) { best = w; swing = sw; }
        if (w <= halfW(cap)) break;
      }
      if (best <= halfW(cap)) break;
    }
  }
  if (swing) P = around(swing);
  // still too tight: back away as far as the room allows
  for (let i = 1; i <= 4 && !o.fixed && pts.length > 1 && need(P) > halfW(cap); i++) { const C = around(swing, R0 * (1 + i * 0.2)); if (dist2(C, mid) <= dist2(P, mid) + 0.05) break; P = C; }
  const w = need(P);
  return { pos: P, look: aim(P), fov: clamp(fovFor(w), fov, cap), swing };
}
// Loosen a close-up that sits too tight or too square on the face. Returns {off, look, fov}.
export function loosen(off, look, fov, push = 0) {
  let [r, u, f] = off, d = Math.hypot(r, f); const rad = Math.PI / 180;
  if (f <= 0 || d < 0.1) return { off, look, fov };
  const tan = Math.tan(fov * rad / 2), span = 2 * tan * d * (1 - push);
  if (span > 1.6) return { off, look, fov };
  let an = Math.atan2(r, f);
  if (Math.abs(an) < T.closeMinAngleRad) an = (an < 0 ? -1 : 1) * lerp(Math.abs(an), T.closeMinAngleRad, 0.85);
  if (span < T.closeMinSpanM) {
    // keep the order of tight and tighter shots, giving most of the room back through distance
    const want = T.closeMinSpanM + (span - T.closeMinSpanM) * 0.35, k = want / span, kd = Math.sqrt(k);
    d *= kd; fov = 2 * Math.atan(tan * kd) / rad; look = [look[0], look[1] - (want - span) * 0.25, look[2]];
  }
  return { off: [Math.sin(an) * d, u, Math.cos(an) * d], look, fov };
}
// Camera placed in an actor's frame: [right, up from eye, forward]. o.exact keeps the framing as given.
export function on(g, a, off, o = {}) {
  const e = a.eye, yaw = o.yaw ?? a.yaw; let l = o.look || [0, -0.05, 0], fov = o.fov ?? 35;
  const { exact, ...rest } = o;
  if (!exact) ({ off, look: l, fov } = loosen(off, l, fov, o.push || 0));
  let pos = local(e, yaw, off[0], off[1], off[2]); const look = local(e, yaw, l[0], l[1], l[2]);
  if (!o.noclip) {
    const p = safe(g, look, pos);
    if (!exact && dist(p, look) < dist(pos, look) * 0.8) { const m = safe(g, look, local(e, yaw, -off[0], off[1], off[2])); pos = dist(m, look) > dist(p, look) + 0.1 ? m : p; } else pos = p;
  }
  return shot(g, pos, look, { aperture: 0.6, ...rest, fov, look, to: o.to || (o.push ? { pos: mix3(pos, look, o.push) } : undefined) });
}
export function safe(g, from, pos) {
  const d = sub(pos, from), l = Math.hypot(...d); if (l < 0.01) return pos;
  const n = norm(d), h = g.world.raycast(from, n, l, 'cam');
  return h ? madd(from, n, Math.max(0.3, h.t - 0.2)) : pos;
}
export const frame = (g, a, kind = 'close', o = {}) => { const p = g.cam.frame(a, kind, { ...o, light: o.light ?? lightFor(g, o.lit, o.grade), dur: o.dur ? q(g, o.dur) : o.dur }); trim(g, o); return p; };
export const orbit = (g, a, o = {}) => { if (g.fin) g.fin.trim = null; const p = g.cam.orbit(a, { ...o, light: o.light ?? lightFor(g, o.lit, o.grade), dur: q(g, o.dur ?? 3) }); trim(g, o); return p; };
// A camera driven every frame: fn(cam, dt, rdt).
export const drive = (g, fn, o = {}) => { if (g.fin) g.fin.trim = null; g.cam.drive(fn, { ...o, light: o.light ?? lightFor(g, o.lit, o.grade) }); trim(g, o); return g.cam; };
export const follow = (g, o = {}) => g.cam.follow({ ...(g.cam.followOpts || {}), blend: T.cutBlendSec, ...o });
export const lineDur = (g, id) => g.lineDur(g.lineDef(id));

// Cutscene wrapper. `keep` leaves the camera where the scene put it.
// Chatter already under way may run on over the opening; the scene's own lines wait for it.
export async function scene(g, fn, o = {}) {
  let skipped = false;
  await g.scene(async () => { await fn(); skipped = g.skipping; }, { keepCamera: !!o.keep, blend: o.blend ?? T.cutBlendSec });
  if (skipped) quiet(g);
  if (o.keep) g.grade({ letterbox: 1 });
}
// Speak lines with hand-picked coverage. cover: {actorId: (a, dur, i) => void} or per line id.
export async function talk(g, ids, cover = {}, o = {}) {
  if (typeof ids === 'string') ids = Object.keys(g.lines).filter(k => k.startsWith(ids + '.'));
  if (chatting(g)) await heard(g);
  let i = 0;
  for (const id of ids) {
    if (typeof id === 'function') { await id(); continue; }
    if (typeof id === 'number') { await hold(g, id); continue; }
    const l = g.lineDef(id), a = l.vo ? null : g.speaker(l, {}), c = cover[id] || cover[l.actor || l.who] || cover['*'];
    const d = lineDur(g, id) + 0.4;
    if (a && o.pair) { const b = o.pair.find(x => x !== a); if (b) { a.look(b); b.look(a); } }
    if (typeof c === 'function') c(a, d, i); else if (c && a) frame(g, a, c, { from: o.pair?.find(x => x !== a), dur: d, push: T.pushFrac, side: o.side });
    await g.say(id, { gap: g.quick ? 0 : o.gap ?? 0.25 }); i++;
  }
  if (o.pair && !o.keepLook) for (const a of o.pair) a.look(null);
}
// ------------------------------------------------------------------ chatter
// Lines spoken over gameplay without blocking. A channel belongs to one context: the stretch of play
// between `chatter` and the `heard` or `quiet` that closes it. Closing drops the queue and any delay.
const alive = (g, Q) => !Q.closed && g.fin === Q.F && g.gen === Q.gen;
function channel(g) {
  const F = g.fin;
  if (!F.chat || !alive(g, F.chat)) F.chat = { F, gen: g.gen, list: [], busy: false, done: Promise.resolve(), closed: false, hurry: false, line: null };
  return F.chat;
}
function close(g, Q) { Q.closed = true; Q.list.length = 0; Q.busy = false; if (Q.F.chat === Q) Q.F.chat = null; }
export const chatting = g => !!(g.fin?.chat?.busy && alive(g, g.fin.chat));
// Seconds of chatter still to come.
export function chatterLeft(g) {
  const Q = g.fin?.chat; if (!chatting(g)) return 0;
  let s = Q.line && g.line === Q.line ? Math.max(0, Q.line.dur - Q.line.t) : 0;
  for (const id of Q.list) s += typeof id === 'number' ? id : typeof id === 'string' ? lineDur(g, id) + T.chatterGapSec : 0;
  return s;
}
function pump(g, Q) {
  if (Q.busy) return Q.done;
  Q.busy = true;
  Q.done = (async () => {
    while (Q.list.length && alive(g, Q)) {
      const id = Q.list.shift();
      if (typeof id === 'number') { const d = q(g, id); await g.task((dt, rdt, t) => !alive(g, Q) || Q.hurry || g.skipping || t.t >= d, { kind: 'wait' }); }
      else if (typeof id === 'function') id();
      else {
        if (g.line) await g.until(() => !g.line || !alive(g, Q));
        if (!alive(g, Q)) break;
        const p = g.say(id, { gap: g.quick ? 0 : T.chatterGapSec, chat: true }); Q.line = g.line; await p; Q.line = null;
      }
    }
    Q.busy = false;
  })();
  return Q.done;
}
// Queue lines. Numbers are pauses in seconds.
export function chatter(g, ...ids) { const Q = channel(g); Q.list.push(...ids.flat()); return pump(g, Q); }
// Optional colour: queued only if it can finish within `room` seconds.
export function aside(g, id, room = Infinity) {
  if (!g.quick && chatterLeft(g) + lineDur(g, id) + T.chatterGapSec > room) return false;
  chatter(g, id); return true;
}
// Let everything queued finish, skipping pauses, then close the channel.
export async function heard(g) {
  const Q = g.fin?.chat; if (!Q || !alive(g, Q)) return;
  Q.hurry = true;
  while (Q.busy && alive(g, Q)) await Q.done;
  close(g, Q);
}
// Close the channel at once.
export function quiet(g) {
  const Q = g.fin?.chat; if (Q) close(g, Q);
  if (g.line) g.endLine();
}
// Every beat lets its chatter finish before it ends.
export const chapter = def => ({ ...def, beats: def.beats.map(b => ({ ...b, async run(g) { await b.run(g); if (chatting(g)) await heard(g); else quiet(g); } })) });
// A scripted line never talks over chatter: it waits its turn.
function guardLines(g) {
  if (g.finGuard) return; g.finGuard = true;
  const say = g.say;
  g.say = function (id, o) {
    if (o?.chat || !chatting(g) || g.skipping) return say.call(g, id, o);
    if (o?.wait === false) { chatter(g, id); return g.promise(r => r(true)); }
    return heard(g).then(() => say.call(g, id, o));
  };
}

// Offer spoken replies. Returns the chosen index.
export async function reply(g, ids, o = {}) {
  if (chatting(g)) await heard(g);
  const cine = g.cine; if (cine) g.cutscene(false);
  g.grade({ letterbox: 1 });
  const prev = g.ctrl; g.control('none');
  const v = await g.choose(ids.map((line, i) => ({ line, value: i })), { prompt: o.prompt || '', limit: o.limit, timeout: o.timeout ?? 0, key: o.key });
  g.control(prev); if (cine) g.cutscene(true); else g.grade({ letterbox: 0 });
  return v;
}
export const black = g => { g.post.fade = 1; g.post.fadeColor = [0, 0, 0]; };
export const reveal = (g, d = 0.6) => { g.fadeIn(q(g, d)); };

// ------------------------------------------------------------------ interaction
export function qte(g, o) { return g.qte({ ...o, window: g.quick ? 0.4 : o.window ?? 1.8, ...(g.quick ? { count: 2, holdSec: 0.1 } : {}) }); }

// Optional things to examine while heading for the goal. extras: {key: {at, label, text|fn}}
export async function explore(g, goal, extras = {}) {
  const left = { ...extras }; play(g);
  g.objective(goal.text, goal.at, { hint: goal.hint });
  const r = await g.task((dt, rdt, t) => {
    const p = g.player; if (!p) return false;
    g.ui.markers = Object.values(left).map(e => ({ target: e.at, label: e.label }));
    let best = null, bd = 2.2;
    for (const k in left) { const d = dist2(p.pos, g.where(left[k].at).pos); if (d < bd) { bd = d; best = k; } }
    const gd = dist2(p.pos, g.where(goal.at).pos), near = gd <= (goal.r ?? 2);
    if (near && !goal.label) return { value: true };
    if (near) { g.ui.prompt = { action: 'interact', label: goal.label }; if (g.input.consume('interact')) return { value: true }; }
    else if (best) { g.ui.prompt = { action: 'interact', label: left[best].label }; if (g.input.consume('interact')) { const e = left[best]; delete left[best]; g.sfx('ui_ok'); g.stats.secrets++; g.score(50, 'secret'); if (e.text) g.toast(e.text, 4); e.fn?.(); } }
    else g.ui.prompt = null;
    return false;
  }, { kind: 'reach', bot: (inp, t) => { if (dist2(g.player.pos, g.where(goal.at).pos) > (goal.r ?? 2) * 0.8) g.botWalk(goal.at, t); else inp.tap('interact'); },
    init: t => { t.end = () => { g.ui.prompt = null; g.ui.markers = []; g.objective(''); }; } });
  return r;
}

// ------------------------------------------------------------------ action
export function impact(g, pos, k = 0.4, o = {}) {
  g.shake(k); g.freeze(k > 0.35 ? T.hitStopHeavySec : T.hitStopLightSec);
  g.fx(k > 0.35 ? 'hit_heavy' : 'hit', { pos, dir: o.dir });
  sfx(g, o.sfx || (k > 0.35 ? 'punch_heavy' : 'punch'), { pos });
  if (o.slow) g.slowmo(T.slowScale, o.slow === true ? T.slowSec : o.slow);
}
export const muzzle = a => a.at(0.18, 1.45, 0.6);
// One scripted gunshot.
export function fire(g, a, to, o = {}) {
  const from = muzzle(a), tgt = Array.isArray(to) ? to : to.chest, dir = norm(sub(tgt, from)), w = o.w || a.held.handR || 'pistol';
  g.fx('muzzle', { pos: from, dir, weapon: w, actor: a }); if (o.tracer !== false) g.fx('tracer', { pos: from, to: tgt, weapon: w });
  sfx(g, w === 'deagle' ? 'deagle' : w.includes('smg') ? 'smg' : w.includes('rifle') ? 'rifle' : 'pistol', { pos: from, vol: o.vol });
  if (o.anim !== false) a.anim(o.clip || 'pistol_fire', { upper: true });
  if (o.shell) g.fx('shell', { pos: from, dir: a.at(1, 0, 0).map((v, i) => v - a.pos[i]), weapon: w });
  if (o.hit) g.fx('impact', { pos: tgt, normal: o.normal || dir.map(v => -v), surface: o.surface, dir });
  else if (!Array.isArray(to) && o.blood) g.fx('blood', { pos: tgt, dir });
}
export async function volley(g, a, to, n = 4, gap = 0.18, o = {}) {
  for (let i = 0; i < n; i++) { const t = Array.isArray(to) ? to : to.chest; fire(g, a, o.spread ? add(t, [g.rand.range(-1, 1) * o.spread, g.rand.range(-1, 1) * o.spread, g.rand.range(-1, 1) * o.spread]) : to, o); await g.wait(gap); }
}
// A scripted blow: attacker strikes, victim reacts at contact.
export async function blow(g, a, b, clip, react = 'hit_face', o = {}) {
  a.turn(b, true); if (o.face !== false) b.turn(a, true);
  const d = o.gap ?? 1.0; if (dist2(a.pos, b.pos) > d + 0.3 && o.close !== false) { const p = madd(b.pos, norm([a.pos[0] - b.pos[0], 0, a.pos[2] - b.pos[2]]), d); await g.leap(a, p, 0.15); }
  const m = g.clip(clip), sp = o.speed || 1; const done = a.anim(clip, { speed: sp });
  const hits = m.hits?.length ? m.hits : [m.dur * 0.45]; let t = 0;
  for (const [i, h] of hits.entries()) {
    await g.wait((h - t) / sp); t = h; const last = i === hits.length - 1;
    if (react) b.anim(last ? react : o.mid || 'hit_face', { hold: last && !!o.hold });
    impact(g, o.high ? b.eye : b.chest, last ? o.k ?? 0.3 : 0.15, { dir: fwd(a.yaw), sfx: o.sfx || (/kick|knee/.test(clip) ? (last && o.k > 0.35 ? 'kick_heavy' : 'kick') : undefined), slow: last && o.slow });
  }
  if (o.wait !== false) await g.race(done, g.wait(0.5));
}
// Send an actor flying to a point. Into a wall the body stays upright, ready for the impact.
export async function hurl(g, a, to, o = {}) {
  const p = g.where(to).pos; a.turn(a.pos.map((v, i) => v * 2 - p[i]), true);
  a.anim(o.clip || (o.wall ? 'hit_heavy' : 'launched'), { hold: true }); sfx(g, 'whoosh_heavy', { pos: a.pos });
  await g.leap(a, p, o.dur ?? 0.5, { arc: o.arc ?? 0.5, face: false, ease: easeOut });
  g.fx('dust', { pos: p, scale: 0.8 }); g.fx('land_dust', { pos: p }); sfx(g, 'body_fall', { pos: p }); g.shake(o.k ?? 0.45);
  if (o.wall) { g.fx('debris', { pos: add(p, [0, 1.3, 0]), normal: o.wall, surface: 'plaster' }); g.fx('ground_crack', { pos: add(p, [-o.wall[0] * 0.4, 1.4, -o.wall[2] * 0.4]), normal: o.wall, surface: 'plaster' }); sfx(g, 'wall_break', { pos: p }); }
}
// Leave through a hardline.
export async function jackOut(g, a) {
  a.anim('phone_answer'); await hold(g, 0.7); g.sfx('phone_pickup', { pos: a.pos });
  g.fx('jack_out', { actor: a, dur: T.jackSec }); g.sfx('jack_out', { pos: a.pos });
  await g.tween(q(g, T.jackSec), u => a.effect('dissolve', u)); a.show(false); a.remove();
}
// An Agent takes over a bystander.
export async function morph(g, civ, id, cast = 'smith', o = {}) {
  const d = q(g, o.dur ?? T.morphSec); civ.stop(); civ.leader = null;
  g.fx('agent_morph', { actor: civ, dur: d }); g.sfx('morph', { pos: civ.pos });
  civ.anim('spasm', { dur: d }); await g.tween(d * 0.5, u => civ.effect('morph', u));
  const a = npc(g, id, cast, [...civ.pos, civ.yaw], { team: 'foe', ...o.spawn }); civ.remove();
  g.fx('glitch', { actor: a, dur: 0.4 });
  g.tween(d * 0.5, u => a.effect('morph', 1 - u));
  return a;
}

// One phase of a boss duel. Ends when the foe has lost `take` of its health, the hero is worn down to
// `lose`, or time runs out. Works with both the placeholder and the full combat system.
export async function duel(g, foe, o = {}) {
  // `sec` is how long a capable player should need; health is derived from it.
  const p = g.player, take = 0.5, sec = o.sec ?? 20, max = o.max ?? Math.max(T.phaseMaxSec, sec * 2.5), min = g.quick ? 0 : o.min ?? sec * 0.6;
  const hp = (sec * T.duelDps) / take; let dealt = 0, res = 'time';
  stand(foe); stand(p); foe.solid = true;
  p.hpFloor = (o.floor ?? 0.05) * p.maxHp; if (o.heal !== false) p.hp = p.maxHp;
  const off = g.on('hit', e => { if (e.target === foe) dealt += e.dmg || 0; });
  const bar = { hp: 1, maxHp: 1, name: o.name || foe.name, get f() { return foe.f; } };
  const spec = { text: o.text, music: o.music, keep: true, weapon: o.weapon || 'fists', kit: o.kit, playerFloor: o.floor ?? 0.05, damageTaken: o.taken ?? 1, duel: true, drops: false, barks: o.barks ?? false,
    foes: [{ type: o.type || 'boss_smith', actor: foe, hp, floor: 0.05, boss: true, name: o.name || foe.name, weapon: o.foeWeapon || 'fists', phases: false, style: o.foeWeapon ? 'gun' : 'melee', dmgMul: o.dmg, drop: false, noFinish: true, ...(o.foe || {}) }],
    until: (g, enc) => {
      const lost = Math.max(dealt, foe.maxHp - foe.hp) / foe.maxHp;
      // the boss bar shows what is left of this phase
      if (g.ui.boss) { bar.hp = o.meter === false ? 1 - 0.15 * Math.min(1, lost / take) : 1 - clamp(Math.min(lost / take, min ? enc.t / min : 1), 0, 1); g.ui.boss.actor = bar; }
      else if (o.meter !== false) g.meter(o.meter || 'Pressure', clamp(Math.min(lost / take, min ? enc.t / min : 1), 0, 1));
      if (g.quick) return enc.t > 1.5;
      if (o.linger?.() && enc.t < max + 6) return false;
      if (o.lose && p.hp <= p.maxHp * o.lose && enc.t > min) { res = 'lost'; return true; }
      if (lost >= take && enc.t > min) { res = 'won'; return true; }
      return enc.t > max || !!o.until?.(enc);
    },
    update: (g, enc, dt) => {
      if (enc.t > (o.mercy ?? sec)) dealt += foe.maxHp * take / sec * 0.8 * dt;
      if (o.wear && !g.quick) p.hp = Math.max(p.hpFloor, p.hp - p.maxHp * o.wear * dt);
      if (o.bounds) for (const a of [p, foe]) { a.pos[0] = clamp(a.pos[0], o.bounds[0], o.bounds[2]); a.pos[2] = clamp(a.pos[2], o.bounds[1], o.bounds[3]); }
      o.update?.(enc, dt);
    } };
  if (!spec.kit) delete spec.kit;
  await g.fight(spec); off();
  if (g.combat.hud) g.combat.hud.boss = null;   // the cue layer reads it once more before combat rebuilds it
  g.meter(null); p.hpFloor = 0; g.slowmo(1); g.control('none');
  for (const a of [p, foe]) { a.effect('flash', 0); a.effect('ghost', 0); if (a.f) { a.f.flash = 0; a.f.ghostT = 0; } a.stopAnim(); a.stop(); a.ragdoll = null; a.timeScale = 1; a.alive = true; if (a.mode !== 'ground') a.mode = 'ground'; const gr = g.world.ground(a.pos[0], a.pos[1] + 1, a.pos[2]); if (gr) a.pos[1] = gr.y; }
  foe.ctrl = null; foe.hpFloor = 0;
  return res;
}

// ------------------------------------------------------------------ the ship
// Cut to another set inside a beat and start fresh presentation state there.
export async function cut(g, set, variant = '', o = {}) {
  if (o.fade) await g.fadeOut(q(g, o.fade));
  if (chatting(g)) await heard(g);
  quiet(g); g.ui.screen = null;
  await g.stage(set, { variant, fadeIn: o.fade ? q(g, o.fade) : false, ...(o.stage || {}) });
  if (!o.fade) g.post.fade = 0;
  return begin(g, o.state || {});
}
// Crew on the main deck. Each entry: 'chair' | 'head' (beside Neo's head) | 'watch' (at the console) | a target | false.
const WATCH = { tank: [0, 0, -5.75, Math.PI], trinity: [1.3, 0, -4.7, -2.3], morpheus: [-1.3, 0, -4.7, 2.3] };
export function deck(g, who = {}) {
  const C = {}, W = { neo: 'chair', trinity: 'head', morpheus: 'watch', tank: 'watch', ...who };
  const cast = { neo: 'neo:ship', trinity: 'trinity:ship', morpheus: 'morpheus:ship', tank: 'tank' };
  const chair = { neo: 'chair0', morpheus: 'chair1', trinity: 'chair2' };
  for (const k in W) {
    const w = W[k]; if (!w) continue;
    if (w === 'chair') { C[k] = seat(npc(g, k, cast[k], chair[k], { solid: false }), chair[k], 'lie_chair'); C[k].emote('sleep'); C[k].data.gestures = false; continue; }
    const at = w === 'head' ? headOf(g) : w === 'watch' ? WATCH[k] : w;
    C[k] = npc(g, k, cast[k], at, { base: k === 'tank' && w === 'watch' ? 'operate' : 'idle' });
  }
  return C;
}
// Standing spot beside the head of Neo's chair, facing him.
export function headOf(g) {
  if (has(g, 'head0')) return g.anchor('head0');
  const c = g.anchor('chair0'), p = local(c, c[3], -1.0, 0, -0.4), h = local(c, c[3], 0, 0, -0.5);
  return [p[0], 0, p[2], yawTo(p, h)];
}
// Point in a chair's frame (r = occupant's right, f = toward the feet).
export const chairCam = (g, r, u, f, chair = 'chair0') => { const c = g.anchor(chair); return local(c, c[3], r, u, f); };
// Coverage on the deck.
export const deckShot = {
  face: (g, a, d = 4, chair = 'chair0') => shot(g, chairCam(g, 0.65, 1.72, 0.2, chair), a.eye, { fov: 34, dur: d, push: 0.1 }),
  two: (g, a, b, d = 5) => shot(g, chairCam(g, 1.5, 1.5, 0.7), mix3(a.eye, b.eye, 0.55), { fov: 40, dur: d, push: 0.08, keep: [a, b], margin: 0.2 }),
  over: (g, a, b, d = 4) => shot(g, chairCam(g, 0.78, 1.18, 0.12), add(b.eye, [0, -0.08, 0]), { fov: 31, dur: d, push: 0.08 }),
  kiss: (g, a, b, d = 4) => shot(g, chairCam(g, 0.6, 1.35, 0.8), add(a.eye, [0, 0.2, 0]), { fov: 40, dur: d, push: 0.1, keep: [a, madd(a.eye, norm([b.pos[0] - a.eye[0], 0, b.pos[2] - a.eye[2]]), 0.45).map((v, i) => v + (i === 1 ? 0.3 : 0))], margin: 0.2 }),
  wide: (g, d = 6) => shot(g, [-2.6, 2.1, -3.6], [0.2, 1.3, -6.0], { fov: 55, dur: d, to: { pos: [-2.4, 2.0, -3.9] } }),
  deck: (g, d = 4) => shot(g, [4.6, 3.0, 5.4], chairCam(g, -0.3, 1, 0), { fov: 48, dur: d, push: 0.1 }),
  // the operator lifts his eyes to the upper screens, so the reverse shot sees his face
  tank: (g, a, d = 4) => { a.look([0.2, 2.1, -7.5]); return shot(g, [0.6, 1.72, -6.75], add(a.eye, [0, -0.05, 0]), { fov: 40, dur: d, push: 0.06 }); },
  one: (g, a, d = 4) => on(g, a, [a.pos[0] > 0 ? 0.3 : -0.3, 0, 1.15], { fov: 34, dur: d, push: 0.08 }),
};
// Lean over someone lying in a chair and kiss them.
export async function kissOver(g, a, b, d = 4) {
  const e = b.eye, dir = norm([a.pos[0] - e[0], 0, a.pos[2] - e[2]]), p = madd(e, dir, 0.6);
  stand(a, [p[0], a.pos[1], p[2]]); a.mode = 'fixed'; a.turn(e, true); a.look(null);
  deckShot.kiss(g, b, a, d); a.anim('kiss', { dur: d }); await hold(g, d * 0.85);
}
export const deckCover = g => ({ tank: (a, d) => (a.pos[2] < -5.4 && Math.abs(a.pos[0]) < 0.5 ? deckShot.tank(g, a, d) : deckShot.one(g, a, d)),
  '*': (a, d) => { if (!a) return; const t = a.lookAt?.pos ? a.lookAt : null; if (t && a.mode === 'ground') a.turn(t, true); deckShot.one(g, a, d); } });
export const shipSet = (g, o) => g.call('set', o);
// Extra lights for the rest of this beat (or until the next cut). [{pos, target, color, intensity, range}]
export function lamps(g, list) {
  const gen = g.gen;
  g.view(V => {
    const R = V.R; if (!R.stashSet || !R.onBeforeRender) return;
    const L = list.map(d => R.addLight({ type: d.target ? 'spot' : 'point', temp: true, noDim: true, bounce: 0, priority: 6, angle: 0.8, penumbra: 0.8, ...d }));
    // view hooks end with the beat, so the cleanup watches from the renderer
    const off = R.onBeforeRender(() => { if (V.g !== g || g.gen !== gen) { for (const l of L) l.remove(); off?.(); } });
  });
}
// Effects that only newer builds of fx have. Older builds skip them, or play `fb` instead.
export function fx2(g, name, o = {}, fb) {
  g.view(V => { const n = V.fx?.names; if (n?.fx?.includes(name) || n?.emitters?.includes(name)) V.fx.spawn(name, o.actor ? { ...o, figure: V.figure(o.actor) } : o); else if (fb) V.fx.spawn(fb, o); });
}
export function emit2(g, name, o = {}, fb) {
  const gen = g.gen, F = g.fin, h = { o: { ...o }, live: null, dead: false };
  h.set = p => { Object.assign(h.o, p); h.live?.set(h.o); };
  h.stop = () => { h.dead = true; h.live?.stop(); h.live = null; };
  g.view(V => {
    const n = V.fx?.names?.emitters, id = n?.includes(name) ? name : fb; if (!id || h.dead) return;
    h.live = V.fx.emit(id, h.o);
    const off = V.R.onBeforeRender?.(() => { if (h.dead || V.g !== g || g.gen !== gen || g.fin !== F) { h.stop(); off?.(); } });
  });
  return h;
}
// Quiet the alarm wash on the wrecked deck and light Neo's chair coolly from above.
// `siege` keeps the beacons pulsing and lights the machines coming through the breach.
export function hush(g, siege = false) {
  shipSet(g, siege ? { alarm: 0.35, power: 0.35 } : { alarm: 0.15, power: 0.25 });
  for (const e of [...g.emitters.values()]) if (e.name === 'fire' || e.name === 'smoke') {
    e.stop();
    // withdraw it before the view prewarms a column of smoke
    if (g.events?.some(v => v.type === 'emit' && v.id === e.id)) g.events = g.events.filter(v => !((v.type === 'emit' || v.type === 'emitStop') && v.id === e.id));
  }
  if (siege) {
    g.look('real-world', { key: 0.06, ev: [-2, 2.5], fxShare: 0.3, ambient: { sky: '#60a8b0', intensity: 0.8, fill: 0.6 }, grade: { strength: 0.7, sat: 0.85, balance: [0.75, 1.05, 1.0] }, fill: { key: 0.6, rim: 0.8, color: '#d0e8ec', rimColor: '#60c8e0' } });
    lamps(g, [{ pos: [-2.2, 1.6, 4.6], color: '#a0d8e8', intensity: 14, range: 9, specular: 0.6 }, { pos: [-6, 3.5, 3.5], color: '#60c0e0', intensity: 20, range: 9 }, { pos: [-2, 4, -1], color: '#70c8e0', intensity: 14, range: 9 }]);
  } else g.look('real-world', { grade: { strength: 0.6, sat: 0.75, balance: [0.9, 1.0, 1.1] }, fill: { key: 0.6, rim: 0.4, color: '#d8e4f4', rimColor: '#80b8ff' } });
  lamps(g, [{ pos: chairCam(g, 0.8, 3.4, 0.8), target: chairCam(g, -0.4, 1, -0.5), color: '#b8d4ff', intensity: 14, range: 9, specular: 0.3 },
    { pos: chairCam(g, -1.6, 2.6, -1.8), color: '#80b0ff', intensity: 4, range: 6, specular: 0.3 },
    { pos: chairCam(g, 0.6, 1.8, 0.4), color: '#c8d8f0', intensity: 2.5, range: 4, specular: 0.2 },
    { pos: [0, 3.2, -4.6], color: '#a8c8ff', intensity: 14, range: 9 }, { pos: [3, 3, -5.5], color: '#a8c8ff', intensity: 8, range: 7 }, { pos: [3.5, 3, 4], color: '#a8c8ff', intensity: 8, range: 7 }]);
}
// Proximity alarm on the intact deck: beacons pulse and the room dims, but stays in the film's teal.
export const ALARM = { ambience: 'ship_alarm' };
export function alertDeck(g, dur = 0) {
  shipSet(g, { alarm: 0.7, power: 0.6 }); g.emit('alarm_light', { pos: [0, 4.5, -4] });
  g.look('real-world', { grade: { strength: 0.7, sat: 0.9, balance: [0.8, 1.05, 1.0] }, fill: { key: 0.6, rim: 0.8, color: '#d0e8ec', rimColor: '#60c8e0' } }, dur);
}
export function sparks(g, n = 3) {
  const spots = [[-5, 4.5, -3], [5, 4.8, 2], [-2, 5, 6], [4, 4, -5], [-6, 3.5, 3]];
  for (let i = 0; i < n; i++) g.emit('sparks', { pos: spots[i % spots.length], dir: [0, -1, 0] });
}
export function zap(g, pos) { g.fx('sparks', { pos, count: 30 }); g.fx('electric', { pos, kind: 'crackle' }); sfx(g, 'zap', { pos }); }
// Hand control back to the player.
export function play(g, o) { g.control('walk'); g.grade({ letterbox: 0 }); if (o || g.cam.mode !== 'follow') follow(g, o); }
// reach() that gives up after `max` seconds.
export function reach(g, at, text, o = {}) {
  play(g); g.objective(text, at, { hint: o.hint });
  return g.task((dt, rdt, t) => { const p = g.where(at).pos, a = g.player; if (dist2(a.pos, p) <= (o.r ?? 2) && Math.abs(a.pos[1] - p[1]) < 2.5) return { value: true }; return o.max && t.t > q(g, o.max) ? { value: false } : false; },
    { kind: 'reach', bot: (inp, t) => g.botWalk(at, t), init: t => { t.end = () => g.objective(''); } });
}
export function use(g, at, label, o = {}) { play(g); return g.interact(at, label, o); }
// Companions who run a route alongside the player, waiting when they get too far ahead.
export function escort(g, a, pts, o = {}) {
  const P = pts.map(t => g.where(t).pos); let i = 0, on = true; const lead = o.lead ?? 5;
  const off = g.every(() => {
    if (!on || a.removed || !g.player) return;
    const p = g.player.pos;
    while (i < P.length - 1 && (dist2(a.pos, P[i]) < 1 || dist2(p, P[i]) < dist2(a.pos, P[i]) - 2 && dist2(p, P[i + 1]) < dist2(a.pos, P[i + 1]))) { i++; a.stop(); }
    const ahead = dist2(a.pos, P[P.length - 1]) < dist2(p, P[P.length - 1]) - lead;
    if (ahead && i < P.length) { if (a.goal) { a.stop(); a.turn(g.player); } return; }
    if (!a.goal && dist2(a.pos, P[i]) > 0.6) a.go(P[i], { speed: dist2(a.pos, p) > 8 && !ahead ? 8 : o.speed ?? 6.5, direct: o.direct ?? true });
    else if (!a.goal) a.turn(g.player);
  });
  return () => { on = false; off(); a.stop(); };
}
