// Cameras and small commands for restaging scenes.
import { clamp, lerp, smooth, yawTo, dist2 } from '../../../core/util.js';
import { T } from './tuning.js';
export * from '../../../core/dsl.js';

const L = c => (c == null ? [] : Array.isArray(c) ? c.flat(Infinity).filter(x => x != null) : [c]);
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const who = (g, id) => (id === 'me' ? g.me : g.actors.get(id));

// A fixed or travelling shot.
export const shot = (pos, at, o = {}) => ({ pos, at, fov: 45, ap: 0.25, ...o });
// One that creeps toward its subject.
export const push = (pos, at, k = 0.12, o = {}) => shot(pos, at, { to: mix(pos, at, k), dur: T.pushSec, ...o });

// Corrections to where the director guesses the head is: [up, forward].
const POSED = { cower: [0.22, 0.3], kneel: [0, 0.15], crouch: [-0.12, 0.3], sitGround: [0, -0.05], sitSlump: [-0.18, 0.3], sleepSlump: [-0.2, 0.3], leanWall: [-0.05, -0.1], recline: [-0.15, -0.3], hover: [0.2, 0.1], tuneStrain: [-0.1, 0.2] };
export function head(a) {
  const h = a.head(), p = a.pose || '', k = a.h / 1.8, [up, fw] = /^lie/.test(p) ? [-0.1, -0.6] : POSED[p] || [0, 0];
  h[0] += Math.sin(a.yaw) * fw * k; h[1] += up * k; h[2] += Math.cos(a.yaw) * fw * k; return h;
}
const SIZES = { ecu: [0.8, 0.02, 32, 0.9], cu: [1.2, 0.05, 34, 0.8], mcu: [1.65, 0.15, 36, 0.65], ms: [2.4, 0.35, 40, 0.5], mls: [3.4, 0.65, 42, 0.35], fs: [4.8, 0.8, 45, 0.2], ws: [8, 0.6, 50, 0.1] };
const memo = () => { let m = null; return (g, t, make) => { if (!m || m.g !== g || t < m.t) m = { g, ...make() }; m.t = t; return m; }; };
const ease = (t, o) => (o.linear ? clamp(t / (o.dur || T.pushSec), 0, 1) : smooth(t / (o.dur || T.pushSec)));
const rollOf = (o, u) => lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u);

// A composed shot of one person. o: a (off their facing), to (face from the line to someone), abs, d, up, drop, fov, roll, push, swing, side, track.
export function on(id, size = 'ms', o = {}) {
  const [d0, drop, fov, ap] = SIZES[size] || SIZES.ms, M = memo();
  return { fn(g, t, rig) {
    const a = who(g, id); if (!a) return { pos: [0, 2, 5], at: [0, 1, 0], fov: 50 };
    const m = M(g, t, () => ({ h: head(a), yaw: o.abs ?? ((o.to ? yawTo(a.p, g.pos(o.to)) : a.faceTo ?? a.yaw) + (o.a ?? 0.4)) }));
    const h = o.track ? head(a) : m.h, u = ease(t, o), d = (o.d || d0) * (1 - (o.push ?? 0.08) * u), yaw = m.yaw + (o.swing || 0) * u;
    const c = [h[0], h[1] - (o.drop ?? drop), h[2]];
    let pos = [c[0] + Math.sin(yaw) * d, c[1] + (o.up || 0) + (o.rise || 0) * u, c[2] + Math.cos(yaw) * d];
    if (o.fit !== false) pos = rig.fit(g, c, pos, 0.2);
    pos[1] = Math.max(pos[1], a.p[1] + 0.25);
    const s = o.side || 0;
    return { pos, at: [c[0] + Math.cos(yaw) * s, c[1], c[2] - Math.sin(yaw) * s], fov: lerp(o.fov || fov, o.fov2 || o.fov || fov, u), ap: o.ap ?? ap, roll: rollOf(o, u) };
  } };
}
// Over the shoulder of `from` onto `id`.
export function ots(id, from, o = {}) {
  const M = memo();
  return { fn(g, t, rig) {
    const A = who(g, id), B = who(g, from), m = M(g, t, () => ({ h: head(A), k: head(B) }));
    const h = o.track ? head(A) : m.h, k = o.track ? head(B) : m.k, yaw = yawTo(h, k), gap = dist2(h, k), u = ease(t, o);
    const back = (o.back ?? 0.9) * (1 - 0.25 * u), side = (o.side ?? 0.5) * (o.s ?? 1), at = [h[0], h[1] - (o.drop ?? 0.1), h[2]];
    const pos = rig.fit(g, at, [k[0] + Math.sin(yaw) * back + Math.cos(yaw) * side, k[1] + (o.up ?? 0.06), k[2] + Math.cos(yaw) * back - Math.sin(yaw) * side], 0.2);
    return { pos, at, fov: o.fov || clamp(2 * Math.atan((o.frame || 0.6) / (gap + back)) * 57.3, 14, 46), ap: o.ap ?? 0.7, roll: rollOf(o, u) };
  } };
}
// Two people together.
export function two(a, b, o = {}) {
  const M = memo();
  return { fn(g, t, rig) {
    const A = who(g, a), B = who(g, b), m = M(g, t, () => ({ h: head(A), k: head(B) }));
    const h = o.track ? head(A) : m.h, k = o.track ? head(B) : m.k, gap = Math.max(1, dist2(h, k)), u = ease(t, o);
    const yaw = (o.abs ?? yawTo(h, k) + (o.a ?? 1.57)) + (o.swing || 0) * u, d = (o.d || gap * 1.2 + 2) * (1 - (o.push ?? 0.08) * u);
    const c = mix(h, k, o.bias ?? 0.5), at = [c[0], c[1] - (o.drop ?? 0.35), c[2]];
    const pos = rig.fit(g, at, [at[0] + Math.sin(yaw) * d, Math.max(0.3, at[1] + (o.up || 0)), at[2] + Math.cos(yaw) * d], 0.2);
    return { pos, at, fov: o.fov || 42, ap: o.ap ?? 0.4, roll: rollOf(o, u) };
  } };
}
// A camera standing (or travelling) at `pos` that keeps someone in view.
export const watchOn = (pos, id, o = {}) => ({ fn(g, t) {
  const u = ease(t, o), p = o.to ? mix(pos, o.to, u) : pos, a = who(g, id), h = a ? head(a) : g.aim(id), off = o.off || [0, -0.3, 0];
  return { pos: p, at: [h[0] + off[0], h[1] + off[1], h[2] + off[2]], fov: lerp(o.fov || 40, o.fov2 || o.fov || 40, u), ap: o.ap ?? 0.3, roll: rollOf(o, u) };
} });
// Several shots cut in turn.
export const cuts = (list, every = 4) => ({ fn(g, t, rig) {
  let i = 0, t0 = 0; const len = k => (Array.isArray(every) ? every[k] ?? 1e9 : every);
  while (i < list.length - 1 && t >= t0 + len(i)) t0 += len(i++);
  const s = typeof list[i] === 'string' ? g.kit.shots[list[i]] : list[i]; return rig.authored(g, s, t - t0);
} });

// ---------------------------------------------------------------- commands
const isCam = c => c && typeof c === 'object' && !Array.isArray(c) && (c.fn || (c.pos && c.at));
const camOf = c => {
  if (typeof c === 'string' && c[0] === '#') return { cam: c.slice(1) };
  if (isCam(c)) return { cam: c };
  if (c && typeof c === 'object') for (const k of ['all', 'seq', 'side']) if (Array.isArray(c[k])) return { ...c, [k]: L(c[k]).map(x => fix(camOf(x))) };
  return c;
};
export const cutTo = (c, o) => ({ cam: c, ...o });
// Dialogue directed line by line: { n: camera | [camera, ...commands] | '#namedShot' }.
export function talk(group, lines, o = {}) {
  const on = {};
  for (const k in lines) {
    const c = L(lines[k]).map(camOf);
    const now = c.filter(x => x.now || x.place || x.face || x.pose || x.show || x.hide), cut = c.filter(x => x.cam), rest = c.filter(x => !now.includes(x) && !cut.includes(x));
    on[k] = [...now.map(x => x.now || x), ...cut, ...rest.map(x => (typeof x === 'object' && !x.bg && !x.side && (x.post || x.set || x.all || x.seq || x.dur || x.move || x.city || x.glide || x.shift) ? { side: [x] } : x))];
  }
  return { say: group, on, ...o };
}
export const later = (s, ...c) => ({ side: [s, ...cmds(c)] });
// Cuts away partway through a line unless it has been hurried past.
export const after = (s, ...c) => g => {
  if (g.fast) return; const ln = g.line; let t = 0;
  g.tweens.push(dt => { if (g.line !== ln && ln) return true; if ((t += dt) < s) return false; g.runSide(cmds(c)); return true; });
};
// Turns someone at once.
export const turn = (id, to) => ({ now: g => { const a = g.actor(id); a.yaw = typeof to === 'number' ? to : yawTo(a.p, g.pos(to)); a.faceTo = null; } });
export const now = fn => ({ now: fn });
function fix(c) { return c && c.now ? c.now : c; }
export const upper = (id, p = null) => ({ upper: [id, p] });
export const mood = (id, m) => ({ mood: [id, m] });
export const prop = (id, o) => ({ prop: [id, o] });
export const bg = c => ({ ...c, bg: true });
export const live = fn => g => { if (!g.fast) fn(g); };
// Walks straight through points, ignoring collision.
export const path = (id, pts, o = {}) => g => {
  const a = g.actor(id), P = pts.map(p => g.pos(p));
  if (g.fast) { const e = P[P.length - 1], q = P[P.length - 2] || a.p; a.place(e, o.yaw ?? yawTo(q, e)); if (o.pose !== undefined) a.pose = o.pose; g.settle(a); return null; }
  a.pose = null; a.faceTo = null; a.walkGait = o.gait || a.gait || 'walk';
  const r = a.route = { pts: P, i: 0, speed: o.speed || 1.5, yaw: o.yaw ?? null, pose: o.pose, free: !!o.free };
  return o.wait ? () => r.done || a.route !== r : null;
};
// Fades a figure away (1) or in (0).
export const ghost = (id, to, dur = 0.6) => g => { const a = g.actor(id), f = a.fade || 0, t = g.tween(dur, u => { a.fade = lerp(f, to, u); }); if (t) g.tweens.push(t); };
// Keeps one figure in another's arms while they walk.
export const borne = (id, by) => g => {
  const a = g.actor(id), b = g.actor(by);
  const f = () => { a.p[0] = b.p[0]; a.p[1] = b.p[1]; a.p[2] = b.p[2]; a.yaw = b.yaw; a.speed = b.speed; a.driven = true; };
  f(); if (!g.fast) g.tweens.push(() => { if (a.pose !== 'carried') { a.driven = false; a.speed = 0; return true; } f(); return false; });
};
// Walks in a pose that survives movement.
export const tread = (id, pts, pose, o = {}) => g => { const r = path(id, pts, o)(g); if (!g.fast) g.actor(id).pose = pose; return r; };
// Finds the command of a kind in a list of the original scene.
export const keep = (cmds, key) => L(cmds).filter(c => c && typeof c === 'object' && key in c);
// A cut that accepts bare shots and `turn`s.
export function cmds(...c) { return L(c).map(x => fix(camOf(x))); }
export const film = (...c) => ({ k: 'cut', cmds: cmds(c) });
