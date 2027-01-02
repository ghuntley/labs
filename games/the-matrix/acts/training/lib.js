// Pure helpers shared by the training chapters and their views.
import { TUNE } from './tuning.js';
import OCC from './sets/occluders.js';
import { watch, narrowness } from './framing.js';
import { clamp, lerp, damp, dist2, local, mix3, yawTo, wrap, sub, norm, madd } from '../../core/util.js';
export { TUNE, clamp, lerp, damp, dist2, local, mix3, yawTo, wrap };

const EMPTY = Object.freeze({});
// Beat-scoped channel of view parameters. Views read it every frame; it resets with each beat and set change.
export function ch(g, o) {
  if (!g.tv || g.tv.gen !== g.gen || g.tv.world !== g.world) g.tv = { gen: g.gen, world: g.world, v: {} };
  if (o) Object.assign(g.tv.v, o);
  return g.tv.v;
}
export const peek = g => (g?.tv && g.tv.gen === g.gen && g.tv.world === g.world ? g.tv.v : EMPTY);
export const ramp = (g, key, a, b, dur, ease) => g.tween(dur, u => { ch(g)[key] = lerp(a, b, u); }, ease);

export const A = (g, n) => g.anchor(n);
export const off = (p, x, y, z, yaw) => [p[0] + x, p[1] + y, p[2] + z, yaw ?? p[3] ?? 0];
export const rel = (p, r, u, f, dyaw = 0) => [...local(p, p[3] || 0, r, u, f), (p[3] || 0) + dyaw];
export const W = (g, s) => g.wait(g.quick ? Math.min(s, 0.1) : s);
export const D = (g, s) => (g.quick ? s * TUNE.quickScale : s);
export const diff = g => (g.difficulty === 0 ? TUNE.easyMul : g.difficulty === 2 ? TUNE.hardMul : 1);
export const shake = (g, v) => { if (TUNE.on.shake) g.shake(v); };
// Out-of-focus amount 0..1. The renderer's blur channel saturates early, so map onto its useful range.
export const blur = v => clamp(v, 0, 1) * TUNE.blurMax;

// ---------------------------------------------------------------- actors
export function npc(g, c, at, o = {}) { reframeFor(g); const id = o.id || c.split(':')[0]; return g.spawn(id, c, typeof at === 'string' ? A(g, at) : at, o); }
export function hero(g, c, at, o = {}) { reframeFor(g); return g.hero(c, typeof at === 'string' ? A(g, at) : at, o); }
export function posed(g, c, at, pose, o = {}) { const a = hero(g, c, at, { ...o, control: 'none' }); seat(a, typeof at === 'string' ? A(g, at) : at, pose, o.seat); return a; }
export function seat(a, at, pose = 'sit', h) { a.stopAnim(); a.place(at); a.mode = 'fixed'; a.solid = false; a.pose(pose); if (h !== undefined) a.data.seat = h; return a; }
export const sit = (g, c, at, pose = 'sit', o = {}) => seat(npc(g, c, at, o), typeof at === 'string' ? A(g, at) : at, pose, o.seat);
export const jacked = (g, c, n, o = {}) => sit(g, c, 'chair' + n, 'lie_chair', o);
export function stand(a, at) { a.stopAnim(); a.mode = 'ground'; a.solid = true; a.pose(null); delete a.data.seat; if (at) a.place(typeof at === 'string' ? A(a.g, at) : at); return a; }
export function face(a, b) { a.turn(b, true); b.turn(a, true); }
export function crew(g, list) { const o = {}; for (const [c, at, pose] of list) { const a = npc(g, c.includes(':') ? c : c + ':ship', at, pose ? { base: pose } : {}); o[a.id] = a; } return o; }

// ---------------------------------------------------------------- camera
export const shot = (g, pos, look, dur = 0, to, fov = 40, o = {}) => { const { tall, ...rest } = o; const p = g.cam.shot({ pos, look, dur, fov, to: to && (Array.isArray(to) ? { pos: to } : to), ...rest }); if (tall !== undefined) hold(g, tall); return p; };
// Say what the current shot must keep in frame on a portrait screen (see framing.js).
export function hold(g, tall) { const t = Array.isArray(tall) ? { keep: tall } : tall; if (g.cam.mode === 'custom' && g.cam.custom) g.cam.custom.tall = t; else if (g.cam.s) g.cam.s.tall = t; }
export const orbit = (g, at, o) => { const { tall, ...rest } = o; const p = g.cam.orbit(at, rest); if (tall !== undefined) hold(g, tall); return p; };
// Shot in an actor's frame: [right, up, fwd].
export const rshot = (g, a, p, l, dur = 0, to, fov = 40, o = {}) => shot(g, a.at(...p), Array.isArray(l) ? a.at(...l) : l, dur, to && a.at(...to), fov, o);
export const cut = (g, fn, o) => g.scene(fn, o);

// Where the eyes really are in each pose: [up, forward, default seat] on a 1.8 m body, measured from the animation library.
const EYES = { kneel: [1.26, 0.15], kneel_both: [1.15, 0.15], cower: [1.19, 0.2], crouch_idle: [1.23, 0.3], sit: [1.27, 0.02, 0.45], sit_talk: [1.27, 0, 0.45], sit_slump: [0.86, 0.48, 0.45],
  sit_type: [1.26, 0.22, 0.45], sit_eat: [1.26, 0.2, 0.45], sit_table: [1.22, 0.22, 0.45], sit_offer: [1.29, 0.14, 0.45], sit_drive: [1.29, 0.04, 0.45], sit_floor: [0.83, 0.06, 0],
  lie: [0.76, -0.76, 0.5], lie_front: [0.69, -0.8, 0.5], lie_chair: [1.07, -0.67, 0.6], down: [0.27, -0.67], dead_back: [0.23, -0.71], dead_front: [0.2, 0.72],
  tread: [1.63, 0.08], swim: [1.44, 0.7], hang: [1.75, 0], choked: [1.69, -0.15], choke: [1.6, 0.3], struggle: [1.58, 0.28], operate: [1.64, 0.18], fight_idle: [1.54, 0.1], fight_idle_b: [1.5, 0],
  stance_wide: [1.49, 0.1], guard_one: [1.5, 0.02], pistol_aim: [1.63, 0.16], lean_wall: [1.6, -0.11], idle_tense: [1.66, 0.12] };
export function eyeOf(a) {
  if (a.data?.eye) return a.data.eye;
  const e = EYES[a.base]; if (!e) return a.eye;
  const k = a.height / 1.8, s0 = e[2], s = s0 === undefined ? 0 : (a.data.seat ?? s0);
  return s0 === undefined ? local(a.pos, a.yaw, 0, e[0] * k, e[1] * k) : local(a.pos, a.yaw, 0, s + (e[0] - s0) * k, e[1] * k);
}
// Use an extra clip from the animation library when it is installed.
export const clipOr = (g, clip, alt) => (g.env.clips?.[clip] ? clip : alt);

const isLying = a => /^(lie|dead|down)/.test(a.base);
// How much of the view from `pos` to `look` is blocked by bystanders (0 = clear).
export function blocked(g, pos, look, skip = []) {
  const dx = look[0] - pos[0], dz = look[2] - pos[2], L2 = dx * dx + dz * dz || 1;
  let cost = 0;
  for (const b of g.actors.values()) {
    if (!b.visible || skip.includes(b)) continue;
    const e = eyeOf(b), u = ((e[0] - pos[0]) * dx + (e[2] - pos[2]) * dz) / L2;
    if (u > 0.95) continue;
    const t = Math.max(0, u), d = Math.hypot(e[0] - pos[0] - dx * t, e[2] - pos[2] - dz * t), y = lerp(pos[1], look[1], t);
    if (u < 0 && d > 0.4) continue;
    if (y > e[1] + 0.2 || y < (isLying(b) ? e[1] - 0.5 : b.pos[1])) continue;
    const r = 0.3 + (1 - t) * 0.25;
    if (d < r) cost += 1 + (r - d) * 4;
  }
  return cost;
}
// ---------------------------------------------------------------- dressing occupancy
const grids = {};
function grid(g) {
  const key = OCC[g.setId + '/' + g.variant] ? g.setId + '/' + g.variant : g.setId, d = OCC[key];
  if (!d) return null;
  if (!grids[key]) { const a = new Uint8Array(d.n[0] * d.n[1] * d.n[2]); let i = 0, on = 0; for (const r of d.r.split('.')) { const n = parseInt(r, 36); if (on) a.fill(1, i, i + n); i += n; on ^= 1; } grids[key] = { ...d, a }; }
  return grids[key];
}
const solid = (G, x, y, z) => { const i = Math.floor((x - G.o[0]) / G.c), j = Math.floor((y - G.o[1]) / G.c), k = Math.floor((z - G.o[2]) / G.c); return i >= 0 && j >= 0 && k >= 0 && i < G.n[0] && j < G.n[1] && k < G.n[2] && G.a[(j * G.n[2] + k) * G.n[0] + i] === 1; };
// Distance from `from` toward `to` that stays clear of set dressing. `skip` ignores furniture around the subject.
export function clearRun(g, from, to, skip = 0.45) {
  const G = grid(g), d = sub(to, from), l = Math.hypot(...d); if (!G || l < 1e-3) return l;
  for (let t = skip; t <= l + G.c * 0.5; t += G.c * 0.4) { const u = Math.min(t, l) / l; if (solid(G, from[0] + d[0] * u, from[1] + d[1] * u, from[2] + d[2] * u)) return t; }
  return l;
}
const RAD = Math.PI / 360;
// Vertical field of view that shows `h` metres of height at distance `d`, inside the letterbox.
export const fovFor = (h, d, bars = true) => Math.atan(h / 2 / (bars ? TUNE.scopeFill : 1) / Math.max(0.1, d)) / RAD;
// Pull a camera in front of walls and widen the lens to keep the framing.
function fit(g, pos, look, fov, skip) {
  const dir = sub(pos, look), l = Math.hypot(...dir), n = norm(dir), hit = g.world.raycast(look, n, l + 0.1, 'cam');
  let t = hit ? hit.t - 0.15 : l;
  const run = clearRun(g, look, pos, skip); if (run < l) t = Math.min(t, run - 0.2);
  if (t >= l) return { pos, look, fov, cost: 0 };
  t = Math.max(0.4, t);
  const wide = Math.atan(Math.tan(fov * RAD) * l / t) / RAD;
  return { pos: madd(look, n, t), look, fov: Math.min(60, wide), cost: (1 - t / l) * 2.5 + (t < 0.7 ? 2 : 0) + Math.max(0, wide - 40) * 0.05 };
}
// Shot sizes: [metres of height in frame, preferred distance in metres, where the eyes sit above centre as a share of that height].
// Long lenses from further off compress the background as the film's coverage does.
const KINDS = { ecu: [0.28, 1.3, 0.07], close: [0.4, 1.8, 0.1], mcu: [0.56, 2.1, 0.14], medium: [0.95, 2.8, 0.24], low: [0.7, 2.2, 0.2], high: [0.75, 2.4, 0.2], full: [2.2, 4.5, 0.32] };

// Shift the aim so the subject sits off centre, with room on the side they look toward.
function lead(g, pos, look, fov, toward, k) {
  if (!k || narrowness(g.aspect || 16 / 9) > 0) return look;
  const fx = look[0] - pos[0], fz = look[2] - pos[2], l = Math.hypot(fx, fz) || 1, rx = -fz / l, rz = fx / l;
  const s = (toward[0] - look[0]) * rx + (toward[2] - look[2]) * rz, w = Math.tan(fov * RAD) * Math.hypot(l, look[1] - pos[1]) * 16 / 9;
  const o = clamp(s / Math.max(0.2, Math.hypot(toward[0] - look[0], toward[2] - look[2])) * 2.5, -1, 1) * k * w;
  return [look[0] + rx * o, look[1], look[2] + rz * o];
}

// What a set would rather not have filling the frame behind a face: a cost for looking from `pos` through `look`.
const BACKDROP = {
  // In the dojo, timber and the gallery read better than a wall of glowing paper.
  dojo: (pos, look) => { const dx = look[0] - pos[0], dz = look[2] - pos[2], l = Math.hypot(dx, dz) || 1; return 0.9 * Math.max(0, Math.abs(dz / l) - 0.45) * 1.8 + (dx < 0 ? 0.1 : 0); },
};

// Choose a camera for a conversation shot, avoiding walls, dressing and bystanders.
export function frameFor(g, a, other, kind = 'close', o = {}) {
  const eye = eyeOf(a), oe = other && eyeOf(other), lying = isLying(a), side = o.side ?? 1, skip = lying ? 0.6 : a.base.startsWith('sit') ? 0.5 : 0.4, bars = g.cine !== false;
  let yaw = other ? yawTo(eye, oe) : a.yaw;
  if (lying || (a.mode === 'fixed' && Math.abs(wrap(yaw - a.yaw)) > 1.3)) yaw = lying ? a.yaw + 1.0 * side : a.yaw + clamp(wrap(yaw - a.yaw), -0.9, 0.9);
  let best = null;
  const offer = (pos, look, fov, bias, skipA = [a], two = false) => {
    if (best && bias >= best.cost) return;
    const f = fit(g, pos, look, fov, skip); f.cost += bias + blocked(g, f.pos, look, skipA); f.two = two; f.over = !two && skipA[1];
    if (!best || f.cost < best.cost) best = f;
  };
  if (kind === 'ots' && other && !lying && !isLying(other) && dist2(a.pos, other.pos) < 4) {
    // Over the listener's shoulder, which fills one edge of the frame out of focus.
    const y2 = yawTo(oe, eye), gap = dist2(eye, oe), look = [eye[0], eye[1] - 0.07, eye[2]];
    for (const s of [side, -side]) for (const [r, b] of [[0.42, 1.1], [0.5, 0.7], [0.55, 0.4]]) {
      const pos = local(oe, y2, -r * s, 0.06, -b); offer(pos, look, clamp(fovFor(0.55, gap + b, bars), 14, 40), (s === side ? 0 : 0.6) + (1.1 - b) * 0.5, [a, other]);
    }
  } else if (kind === 'two' && other) {
    const mid = mix3(eye, oe, 0.5), gap = dist2(eye, oe), d = clamp(gap * 2, 2.8, 5.5), look = [mid[0], mid[1] - 0.22, mid[2]];
    const fov = clamp(fovFor(Math.max(0.9, (gap + 1.1) / 2.25), d, bars), 18, 45);
    for (const s of [side, -side]) for (const k of [0, 0.4, -0.4]) offer(local(mid, yawTo(eye, oe) + Math.PI / 2 * s + k, 0, 0.05, d), look, fov, Math.abs(k) + (s === side ? 0 : 0.6), [a, other], true);
  }
  if (!best || best.cost > 1.2) {
    const [h, d0, up0] = KINDS[kind] || KINDS.close, look = [eye[0], eye[1] - h * up0, eye[2]], d = d0 * (o.far ?? 1);
    const up = lying ? 0.28 : kind === 'low' ? -0.45 : kind === 'high' ? 0.6 : 0.02, a0 = o.angle ?? 0.42 * side, extra = best ? 0.5 : 0;
    const gap = oe && !lying ? dist2(eye, oe) : 9;
    for (const k of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) for (const m of [1, 0.7, 0.5]) {
      const ang = a0 + k * side; if (Math.abs(ang) > 1.5) continue;
      // Stay on the near side of the listener unless swung well clear of them.
      const dd = Math.max(0.6, Math.min(d * m, Math.abs(ang) < 0.6 ? Math.max(0.9, gap * 0.95) : 9));
      const at = local(look, yaw + ang, 0, up * dd / 1.5, dd), back = BACKDROP[g.setId]?.(at, look) || 0;
      offer(at, look, Math.min(55, fovFor(h, dd, bars)), extra + back + Math.abs(k) * 0.5 + (1 - m) * 1.2 + (ang * side < -0.1 && o.angle === undefined ? 0.3 : 0));
    }
    if (best && !best.two) {
      const toward = oe && !lying ? oe : local(eye, a.yaw, 0, 0, 1);
      best = { ...best, look: lead(g, best.pos, best.look, best.fov, toward, o.lead ?? TUNE.leadRoom) };
    }
  }
  return best;
}
// What the portrait reframer needs to know about bodies and rooms.
// Only chapters that spawn through these helpers are reframed.
const reframeFor = g => { g.reframed = g.chapter; watch(g, framingEnv(g), g => g.reframed === g.chapter); };
const framingEnv = g => ({ eyeOf, blocked: (pos, look, skip) => blocked(g, pos, look, skip),
  room(from, to, skip = 0.1) { const d = sub(to, from), l = Math.hypot(...d); if (l < 1e-3) return l; const hit = g.world.raycast(from, norm(d), l + 0.1, 'cam'); return Math.min(hit ? hit.t - 0.15 : l, clearRun(g, from, to, skip)); } });
// A two-shot for upright screens: from behind the listener's shoulder, so both stack in depth.
function deepTwo(g, a, other) {
  if (isLying(a) || isLying(other) || narrowness(g.aspect || 16 / 9) <= 0) return { keep: [a, other] };
  const eye = eyeOf(a), oe = eyeOf(other), y2 = yawTo(oe, eye), side = -Math.sign(wrap(yawTo(oe, g.cam.pos) - y2 - Math.PI)) || 1;
  const look = mix3(eye, oe, 0.3); look[1] -= 0.25;
  let best = null;
  for (const s of [side, -side]) for (const [r, b] of [[0.75, 1.5], [0.6, 1.1], [0.9, 1.9]]) {
    const f = fit(g, local(oe, y2, r * s, 0.25, -b), look, 44, 0.3); f.cost += blocked(g, f.pos, eye, [a, other]) + (s === side ? 0 : 0.5);
    if (!best || f.cost < best.cost) best = f;
  }
  return best.cost > 1.5 ? { keep: [a], pull: 0 } : { pos: best.pos, look, fov: best.fov };
}
export function cover(g, a, other, kind = 'close', o = {}) {
  const { pos, look, fov, two, cost, over } = frameFor(g, a, other, kind, o), side = o.side ?? 1;
  const roll = o.roll ?? (o.cant ? o.cant * side : 0);
  const p = g.cam.shot({ pos, look, fov, roll, dur: o.dur || 4, linear: true, aperture: o.aperture ?? (kind === 'full' || two ? 0.5 : 0.7), to: { pos: mix3(pos, look, o.push ?? 0.06) }, subject: a, light: o.light });
  if (g.cam.s) { g.cam.s.cost = cost; g.cam.s.over = over; }
  if (!two) aimAt(g, a); else hold(g, deepTwo(g, a, other));
  return p;
}
// Tell the view which head this shot frames, so it can follow the posed body (see view/kit.js).
export function aimAt(g, a, k = 1) { if (g.cam.s && a) { g.cam.s.subject = { a, eye: eyeOf(a), k }; g.cam.subject ||= a; } }
// A hand-placed single on `a`, framed like `cover` but from a chosen bearing.
//   at: [right, up, forward] of the camera in the actor's frame, or a world point with `world: true`
//   h: metres of height in frame   eyes: share of h the eyes sit above centre   x: shift across the frame (-1..1, + moves the subject right)
export function single(g, a, at, h = 0.42, o = {}) {
  const e = eyeOf(a), pos = o.world ? at : a.at(...at), d = Math.hypot(pos[0] - e[0], pos[1] - e[1], pos[2] - e[2]);
  const fov = o.fov ?? fovFor(h, d, o.bars ?? true), vis = 2 * d * Math.tan(fov * RAD) * ((o.bars ?? true) ? TUNE.scopeFill : 1);
  const fx = e[0] - pos[0], fz = e[2] - pos[2], l = Math.hypot(fx, fz) || 1, sx = narrowness(g.aspect || 16 / 9) > 0 ? 0 : -(o.x || 0) * vis * 1.12;
  const look = [e[0] - fz / l * sx, e[1] - vis * (o.eyes ?? 0.11), e[2] + fx / l * sx];
  const to = o.to ? (o.world ? o.to : a.at(...o.to)) : mix3(pos, e, o.push ?? 0.06);
  const { world, eyes, x, to: _t, push, fov: _f, bars, ...rest } = o;
  const p = shot(g, pos, look, o.dur ?? 4, to, fov, { linear: true, aperture: 0.7, subject: a, ...rest }); aimAt(g, a); return p;
}
// Keep every shot of a conversation on one side of the line between its speakers, across separate calls.
function sideFor(g, a, other, pref) {
  if (!other) return pref;
  const y = yawTo(a.pos, other.pos);
  if (!g.axis || g.axis.gen !== g.gen || g.axis.world !== g.world) g.axis = { gen: g.gen, world: g.world, dir: y + Math.PI / 2 * pref };
  return Math.cos(wrap(y + Math.PI / 2 - g.axis.dir)) >= 0 ? 1 : -1;
}
export const ids = (g, x) => (typeof x === 'string' ? (g.lines[x] ? [x] : Object.keys(g.lines).filter(k => k.startsWith(x + '.'))) : x);
// Speak lines with coverage. Items: ids, group names, functions or pauses. `o.frame` replaces `cover` for a particular room.
export async function talk(g, list, o = {}) {
  const L = (Array.isArray(list) ? list : [list]).flatMap(x => (typeof x === 'string' ? ids(g, x) : [x]));
  const who = id => { const l = g.lines[id]; return l && !l.vo ? g.speaker(l, {}) : null; };
  const all = [...new Set(L.filter(x => typeof x === 'string').map(who).filter(Boolean))];
  const kinds = o.kinds || ['mcu', 'close', 'ots', 'close', 'medium', 'close', 'ots', 'two'];
  let n = o.n || 0, prev = null;
  const camOn = o.cam ?? g.cine;
  for (const id of L) {
    if (typeof id === 'function') { await id(g); continue; }
    if (typeof id === 'number') { await W(g, id); continue; }
    const a = who(id), l = g.lines[id] || {};
    let other = (l.to && g.actor(l.to)) || (o.with && g.actor(o.with)) || (prev && prev !== a ? prev : null) || (a !== g.player ? g.player : all.find(c => c !== a)) || null;
    if (other === a) other = all.find(c => c !== a) || null;
    if (a && other && o.look !== false) { a.look(other); other.look(a); if (o.turn && a.mode === 'ground') a.turn(other); }
    if (camOn && a) {
      const k = (typeof o.kind === 'function' ? o.kind(a, id) : o.kind) || l.cam || kinds[n % kinds.length];
      (o.frame || cover)(g, a, other, k, { side: sideFor(g, a, other, o.side ?? 1), dur: g.lineDur(l) + 0.5, cant: o.cant, light: o.light, id, ...o.cover });
    }
    n++;
    if (o.polite && (g.line || g.asides?.busy)) await asidesDone(g);
    await g.say(id, { gap: g.quick ? 0 : o.gap ?? 0.2 });
    if (a) prev = a;
  }
  if (o.look !== false) { for (const c of all) c.look(null); g.player?.look(null); }
}
// Lines spoken while the player keeps control. They wait for whatever is already being said.
export function chatter(g, list, o = {}) { const st = { done: false }; g.bg(async () => { await talk(g, list, { cam: false, polite: true, ...o }); st.done = true; }); return st; }
export const finish = (g, st) => g.until(() => st.done);
// Let the line in progress finish, however long its recording runs.
export const heard = g => (g.line ? g.until(() => !g.line, g.line.dur - g.line.t + 1) : Promise.resolve(true));
// Speak over play without cutting anyone off. Lines asked for together are heard in turn.
export function aside(g, id, o = {}) {
  const Q = g.asides?.gen === g.gen ? g.asides : (g.asides = { gen: g.gen, list: [], busy: false });
  if (!Q.busy && !g.line) { g.say(id, { ...o, wait: false }); return; }
  Q.list.push([id, o]); if (Q.busy) return;
  Q.busy = true;
  g.bg(async () => { while (Q.list.length) { await heard(g); const [l, p] = Q.list.shift(); g.say(l, { ...p, wait: false }); } Q.busy = false; });
}
export const asidesDone = g => g.until(() => !g.line && !(g.asides?.gen === g.gen && g.asides.busy), 20);

// Interactive conversation: the player picks topics until `need` have been heard.
// topics: [{line, then:[ids], text, value, fn}]
export async function topics(g, list, o = {}) {
  const left = [...list], got = []; let n = 0;
  while (left.length && n < (o.need ?? list.length)) {
    const opts = left.map((t, i) => ({ text: t.text || g.lines[t.line].text, value: i }));
    if (o.leave && n >= (o.min ?? 1)) opts.push({ text: o.leave, value: -1 });
    const i = await g.choose(opts, { prompt: o.prompt, quickPick: opts.length === 1, auto: o.autoLeave && n >= (o.min ?? 1) && o.leave ? opts.length - 1 : 0 });
    if (i < 0) break;
    const t = left.splice(i, 1)[0]; n++; got.push(t.value ?? t.line);
    const seq = [...(t.line ? [t.line] : []), ...(t.then || [])];
    if (o.cine === false) await talk(g, seq, { cam: false }); else await g.scene(() => talk(g, seq, o), { keepCamera: o.keepCamera });
    if (t.fn) await t.fn(g);
  }
  return got;
}
// One choice among spoken replies. opts: [[line, [reply ids], value]]
export async function reply(g, opts, o = {}) {
  const i = await g.choose(opts.map((c, i) => ({ text: c[3] || g.lines[c[0]].text, value: i })), { prompt: o.prompt, limit: o.limit, quickPick: opts.length === 1 });
  const [line, then = [], value = i] = opts[i];
  if (o.key) g.vars[o.key] = value;
  await g.scene(() => talk(g, [...(line ? [line] : []), ...then], o), { keepCamera: o.keepCamera });
  return value;
}

// ---------------------------------------------------------------- exploration
// spots: {key: {at, label, fn, need}}. Optional spots stay available until `done` is chosen or all needed are used.
export async function explore(g, spots, o = {}) {
  const left = { ...spots }; let seen = 0;
  const needLeft = () => Object.values(left).filter(s => s.need).length;
  while (Object.keys(left).length) {
    const open = {};
    for (const [k, s] of Object.entries(left)) if (!s.exit || (!needLeft() && seen >= (o.min ?? 0))) open[k] = { at: typeof s.at === 'string' ? A(g, s.at) : s.at, label: s.label, r: s.r };
    const keys = Object.keys(open); if (!keys.length) break;
    const auto = keys.find(k => left[k].need) || (seen < (o.bot ?? o.min ?? 1) ? keys.find(k => !left[k].exit) : null) || keys.find(k => left[k].exit) || keys[0];
    const text = typeof o.text === 'function' ? o.text(seen) : o.text;
    const k = await g.interactAny(open, { text: text || 'Look around', auto, r: o.r });
    const s = left[k]; delete left[k];
    if (!s.exit) { seen++; g.score(25, 'explore'); }
    if (s.fn) await s.fn(g);
    if (s.exit) break;
    if (!Object.values(spots).some(x => x.exit) && !needLeft() && o.min !== undefined && seen >= o.min) break;
  }
  return seen;
}
export const go = (g, at, text, r = 1.5, o = {}) => g.reach(typeof at === 'string' ? A(g, at) : at, { text, r, ...o });
export const use = (g, at, label, text, o = {}) => g.interact(typeof at === 'string' ? A(g, at) : at, label, { text, ...o });

// ---------------------------------------------------------------- transitions
export async function to(g, set, o = {}) {
  const { fade, out, color, setup, in: fin, ...st } = o;
  if (fade !== 0) await g.fadeOut(out ?? 0.35, color || [0, 0, 0]); else black(g, color);
  await g.stage(set, { ...st, fadeIn: false });
  g.cam.handheld = 0;
  if (setup) setup(g);
  g.fadeIn(fin ?? 0.4);
}
export function black(g, c = [0, 0, 0]) { g.post.fade = 1; g.post.fadeColor = c; }
export const WHITE = [1, 1, 1];
// Stand `a` beside the head of whoever lies in the jack chair `body` occupies, within reach of the jack.
export function atJack(a, body, side = -1) {
  const jack = body.at(0, 0.95, -0.8), p = body.at(side * TUNE.jackReachM, 0, -0.72);
  stand(a, [...p, yawTo(p, jack)]); a.solid = false; a.ik = { handR: jack };
  return jack;
}
// Pull that jack: the hand holds it until the clip draws back.
export async function pullJack(g, a) {
  a.anim('pull_plug');
  await W(g, TUNE.jackPullSec); a.ik = {}; g.sfx('jack_out');
}
export async function jackIn(g, a) { g.sfx('jack_in'); g.fx('jack_in', { pos: a.eye, actor: a }); a.anim('spasm'); shake(g, 0.3); await W(g, 0.8); g.grade({ whiteout: 1 }); await g.fadeOut(0.4, WHITE); g.grade({ whiteout: 0 }, true); }

// Intercut to the crew watching on the main deck, then return.
const WATCH = [['tank', [0, 0, -5.75, Math.PI], 'operate'], ['mouse', [-1.0, 0, -5.2, 2.8]], ['apoc', [1.1, 0, -5.1, -2.8]], ['switch', [-0.5, 0, -4.4, 3.0]], ['trinity', [0.6, 0, -4.5, -3.0]], ['cypher', [2.0, 0, -4.6, -2.4]]];
export function watchers(g, who = ['tank', 'mouse', 'apoc', 'switch', 'trinity'], bodies = [['neo:ship', 0], ['morpheus:ship', 1]]) {
  const o = {};
  for (const [c, at, pose] of WATCH) if (who.includes(c)) o[c] = npc(g, c + ':ship', at, pose ? { base: pose } : {});
  for (const [c, n] of bodies) o[c.split(':')[0]] = jacked(g, c, n).emote('sleep');
  return o;
}
export const deckCam = (g, dur = 5, alt = 0) => (alt ? shot(g, [2.9, 1.7, -6.0], [-0.3, 1.5, -4.9], dur, [2.7, 1.68, -5.95], 36, { aperture: 0.6 }) : shot(g, [-2.4, 1.72, -6.0], [0.3, 1.52, -5.0], dur, [-2.2, 1.7, -5.98], 38, { aperture: 0.6 }));
export async function intercut(g, lines, o = {}) {
  const back = g.setId, variant = g.variant, music = g.musicId;
  await g.scene(async () => {
    await to(g, 'neb-core', { fade: 0, in: 0.15, setup: () => {
      const C = watchers(g, o.who); deckCam(g, 6, o.alt);
      if (o.cheer) { C.mouse?.anim(clipOr(g, 'cheer', 'gasp')); C.apoc?.anim('gasp'); C.switch?.emote('surprise'); }
    } });
    await talk(g, lines, { kinds: ['close', 'mcu', 'close'], side: o.alt ? -1 : 1, with: o.with });
    if (o.after) await o.after(g);
    await to(g, back, { variant, fade: 0, in: 0.15, setup: o.back });
    if (music) g.music(music);
  }, o.scene);
}

// ---------------------------------------------------------------- choreography
// Travel of a clip at time t, in the actor's frame [left, up, forward].
function travelAt(m, t) {
  if (!m.path) return [0, 0, (m.move || 0) * clamp(t / m.dur, 0, 1)];
  const P = m.path, n = P.length / 3, f = clamp(t / m.dur, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  return [0, 1, 2].map(d => lerp(i ? P[(i - 1) * 3 + d] : 0, P[i * 3 + d], u));
}
// Play a clip and carry the actor along its authored travel. `dist` rescales it; `fallback` is used when the clip has none.
export function move(a, clip, o = {}) {
  const g = a.g, m = g.clip(clip), p = a.anim(clip, o), act = a.act, yaw = a.yaw;
  const has = !!m.move, k = has && o.dist !== undefined ? o.dist / m.move : 1, fb = has ? 0 : o.fallback || 0;
  if (!has && !fb) return p;
  const at = t => (has ? travelAt(m, t).map(v => v * k) : [0, 0, fb * (1 - (1 - clamp(t / m.dur, 0, 1)) ** 2)]);
  let last = at(act.t);
  const stop = g.every(() => {
    if (a.removed || (a.act !== act && !act.ended)) return stop();
    const c = at(act.t), l = c[0] - last[0], f = c[2] - last[2]; last = c;
    a.pos[0] += l * Math.cos(yaw) + f * Math.sin(yaw); a.pos[2] += -l * Math.sin(yaw) + f * Math.cos(yaw);
    if (a.mode === 'ground') g.world.collide(a.pos, a.radius, a.height);
    if (act.ended) stop();
  });
  return p;
}
// Two-person move. Falls back to a plain reaction when the library has no paired half.
export function paired(a, b, clip, o = {}) {
  const g = a.g, m = g.clip(clip), pr = m.pair, d = pr?.dist ?? o.dist ?? 1;
  b.stop(); b.pos = a.at(0, 0, d); b.yaw = a.yaw + (pr?.yaw ?? Math.PI);
  if (pr && g.env.clips?.[pr.clip]) { const vm = g.clip(pr.clip); if (vm.loop) { a.pose(clip); b.pose(pr.clip); return g.wait(0); } move(b, pr.clip, { speed: o.speed, hold: true }); return a.anim(clip, o); }
  g.after((m.hits?.[0] ?? 0.4) / (o.speed || 1), () => move(b, o.react || 'knockdown', { hold: true, fallback: -1.2 }));
  return a.anim(clip, o);
}
// One scripted blow: swing, wait for contact, react. Resolves at contact.
export async function blow(a, b, clip, react = 'hit_face', o = {}) {
  const g = a.g, m = g.clip(clip), sp = o.speed || 1.2, t = (m.hits?.[0] ?? 0.2) / sp;
  a.anim(clip, { speed: sp, hold: o.hold });
  await g.wait(t);
  const heavy = o.heavy || /kick_(spin|side|round|high)|hammer|charge/.test(clip), p = mix3(a.chest, b.chest, 0.7);
  if (m.at) p[1] = a.pos[1] + m.at[1];
  const blocked_ = /^(block|parry|dodge|duck|sway)/.test(react || '');
  if (react) b.anim(react, { speed: o.rspeed || 1.2, hold: o.rhold });
  if (/^(dodge|duck|sway)/.test(react || '')) { g.sfx('whoosh', { vol: 0.6 }); return; }
  g.sfx(blocked_ ? 'block' : heavy ? 'kick_heavy' : 'punch', { vol: 0.8, rate: g.rand.range(0.94, 1.06) });
  g.fx(heavy && !blocked_ ? 'hit_heavy' : 'hit', { pos: p, dir: [Math.sin(a.yaw), 0, Math.cos(a.yaw)], scale: blocked_ ? 0.5 : 1 });
  shake(g, blocked_ ? 0.1 : heavy ? 0.35 : 0.15);
}
// Put two actors face to face around a centre, `gap` apart, along yaw.
export function square(a, b, c = [0, 0, 0], gap = 1.2, yaw = 0) {
  for (const x of [a, b]) { x.stopAnim(); x.mode = 'ground'; x.solid = true; x.look(null); }
  a.place([...local(c, yaw, 0, 0, -gap / 2), yaw]); b.place([...local(c, yaw, 0, 0, gap / 2), wrap(yaw + Math.PI)]);
}
