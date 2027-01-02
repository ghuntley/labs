// Cameras and small commands for restaging scenes.
import { clamp, lerp, smooth, damp, wrap, yawTo, dist2 } from '../../../core/util.js';
import { T } from './tuning.js';
import { shared, speaks } from './grade.js';
export * from '../../../core/dsl.js';

const L = c => (c == null ? [] : Array.isArray(c) ? c.flat(Infinity).filter(x => x != null) : [c]);
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const who = (g, id) => (id === 'me' ? g.me : g.actors.get(id));

const RAD = Math.PI / 180;
const ASPECT = 16 / 9;

// What a shot carries besides its camera: `ref` (the second of the film it answers), `cue` (how its faces are lit),
// `subject` (the person it favours), `focus` and `exp` (a trim on exposure).
const carried = (v, o, who) => {
  if (o.ref) v.ref = o.ref;
  v.keep = o.keep ?? true; // composed here; the shared camera leaves it alone
  if (o.cue !== undefined) { v.cue = o.cue; if (speaks()) v.light = o.shared ?? shared(o.cue); }
  if (o.subject !== undefined || who) v.subject = o.subject !== undefined ? o.subject : who;
  if (o.focus !== undefined) v.focus = o.focus;
  if (o.tag) v.tag = o.tag;
  if (o.exp !== undefined) v.exp = o.exp;
  if (o.light !== undefined && speaks()) v.light = o.light;
  return v;
};
export const carry = carried;

// A fixed or travelling shot. o.x, o.y move the subject off centre (-1..1 across and up the frame).
export const shot = (pos, at, o = {}) => {
  const s = { pos, at, fov: 40, ap: 0.25, keep: true, ...o };
  if (o.ref || o.cue !== undefined || o.subject !== undefined || o.focus !== undefined || o.tag || o.exp !== undefined || o.x || o.y || o.drift) {
    const plain = { ...s }; delete plain.light;
    s.fn = (g, t, rig) => {
      const v = rig.authored(g, plain, t);
      if (o.x || o.y) { v.focus = Math.hypot(v.at[0] - v.pos[0], v.at[1] - v.pos[1], v.at[2] - v.pos[2]); v.at = compose(v.pos, v.at, o.x || 0, o.y || 0, v.fov, g.aspect); }
      if (o.drift) drift(v, t, o.drift * (g.motionK ?? 1));
      return carried(v, o);
    };
  }
  return s;
};
// One that creeps toward its subject.
export const push = (pos, at, k = 0.12, o = {}) => shot(pos, at, { to: mix(pos, at, k), dur: T.pushSec, ...o });

// Where to aim from `pos` so that `p` falls at (sx, sy) in the frame.
export function compose(pos, p, sx, sy, vfov, aspect = ASPECT) {
  const dx = p[0] - pos[0], dy = p[1] - pos[1], dz = p[2] - pos[2], L = Math.hypot(dx, dy, dz) || 1e-3;
  const ty = Math.tan(vfov * RAD / 2), tx = ty * aspect;
  const yaw = Math.atan2(dx, dz), pitch = Math.asin(clamp(dy / L, -1, 1));
  const ox = sx * tx, oy = sy * ty, n = Math.hypot(ox, oy, 1), a = Math.atan(oy), k = Math.hypot(1, oy) / n;
  const pt = Math.asin(clamp(Math.sin(pitch) / k, -1, 1)) - a, y = yaw + Math.atan2(ox, Math.cos(pt) - oy * Math.sin(pt));
  return [pos[0] + Math.sin(y) * Math.cos(pt) * L, pos[1] + Math.sin(pt) * L, pos[2] + Math.cos(y) * Math.cos(pt) * L];
}
// The lens that shows `h` metres of height at distance d.
export const lens = (h, d) => 2 * Math.atan(h / 2 / Math.max(0.05, d)) / RAD;
// The faint wander of a camera on an operator's shoulder.
export function drift(v, t, k = 1) {
  const a = T.driftRad * k, d = Math.hypot(v.at[0] - v.pos[0], v.at[1] - v.pos[1], v.at[2] - v.pos[2]) * a;
  v.at = [v.at[0] + (Math.sin(t * 0.9) + Math.sin(t * 2.3 + 1) * 0.4) * d, v.at[1] + (Math.sin(t * 1.3 + 2) + Math.sin(t * 3.1) * 0.3) * d * 0.7, v.at[2] + Math.sin(t * 0.7 + 4) * d];
  return v;
}

// Corrections to where the director guesses the head is: [up, forward].
const POSED = { cower: [0.22, 0.3], kneel: [0, 0.15], crouch: [-0.12, 0.3], sitGround: [0, -0.05], sitSlump: [-0.18, 0.3], sleepSlump: [-0.2, 0.3], leanWall: [-0.05, -0.1], recline: [-0.15, -0.3], hover: [0.2, 0.1], tuneStrain: [-0.1, 0.2] };
// Where someone's eyes are: measured from the figure when one is drawn, guessed otherwise.
export function head(a, g) {
  const seen = g?.eyes?.(a); if (seen) return seen;
  const h = a.head(), p = a.pose || '', k = a.h / 1.8, [up, fw] = /^lie/.test(p) ? [-0.1, -0.6] : POSED[p] || [0, 0];
  h[0] += Math.sin(a.yaw) * fw * k; h[1] += up * k; h[2] += Math.cos(a.yaw) * fw * k; return h;
}
// The way a face points.
export const facing = (a, g) => {
  const f = g?.eyes?.(a)?.yaw; if (f !== undefined) return f;
  const y = a.faceTo ?? a.yaw;
  return a.look ? y + clamp(wrap(yawTo(a.p, a.look) - y), -1.1, 1.1) : y;
};

// [metres of height in frame, where the eyes sit up the frame, lens in degrees, aperture]
export const SIZES = {
  ecu: [0.36, 0.12, 20, 1.0], cu: [0.5, 0.2, 22, 0.9], mcu: [0.72, 0.3, 26, 0.75], ms: [1.08, 0.4, 30, 0.6],
  mls: [1.6, 0.46, 34, 0.4], fs: [2.6, 0.5, 38, 0.25], ws: [5, 0.3, 44, 0.1],
};
const memo = () => { let m = null; return (g, t, make) => { if (!m || m.g !== g || t < m.t) m = { g, t, ...make() }; m.dt = Math.max(0, t - m.t); m.t = t; return m; }; };
const ease = (t, o) => (o.linear ? clamp(t / (o.dur || T.pushSec), 0, 1) : smooth(t / (o.dur || T.pushSec)));
const rollOf = (o, u, g) => lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u) * (0.3 + 0.7 * (g?.motionK ?? 1));
// Holds a framing, giving way slowly when the subject shifts.
const hold = (m, key, now, o) => {
  if (o.track) return now;
  const h = m[key]; if (o.lock) return h;
  for (let i = 0; i < 3; i++) h[i] = damp(h[i], now[i], m.t < 0.25 ? 12 : T.frameFollowPerSec, m.dt);
  return h;
};
// Room before a face: the subject sits away from the side they look toward.
const lead = (face, yaw, k = T.leadRoom) => -clamp(Math.sin(wrap(face - yaw)) * 1.6, -1, 1) * k;

// A composed shot of one person.
// o: a (off their facing), to (face from the line to someone), abs, back (a point to keep behind them), d, h (metres in frame), up, x, y, fov, roll, push, swing, track.
export function on(id, size = 'ms', o = {}) {
  const [h0, y0, fov0, ap] = SIZES[size] || SIZES.ms, M = memo();
  return { ref: o.ref, fn(g, t, rig) {
    const a = who(g, id); if (!a) return { pos: [0, 2, 5], at: [0, 1, 0], fov: 50 };
    const m = M(g, t, () => {
      const h = head(a, g).slice(); let yaw = o.abs ?? (o.back ? yawTo(g.pos(o.back), h) + (o.a || 0) : (o.to ? yawTo(a.p, g.pos(o.to)) : a.faceTo ?? a.yaw) + (o.a ?? 0.4));
      // never so far round that the face is lost
      if (o.back && o.to) { const f = yawTo(a.p, g.pos(o.to)), lim = o.max ?? 0.9; yaw = f + clamp(wrap(yaw - f), -lim, lim); }
      const face = o.to ? yawTo(a.p, g.pos(o.to)) : o.face ?? facing(a, g);
      return { h, yaw, x: o.x ?? lead(face, yaw, h0 > 2 ? 0.1 : T.leadRoom) };
    });
    const h = hold(m, 'h', head(a, g), o), u = ease(t, o), yaw = m.yaw + (o.swing || 0) * u;
    const H = (o.h || h0) * (1 - (o.push ?? 0.06) * u), d = o.d || (o.h || h0) / 2 / Math.tan((o.fov || fov0) * RAD / 2);
    let pos = [h[0] + Math.sin(yaw) * d, h[1] - (o.drop || 0) + (o.up || 0) + (o.rise || 0) * u, h[2] + Math.cos(yaw) * d];
    if (o.fit !== false) pos = rig.fit(g, h, pos, 0.2);
    pos[1] = Math.max(pos[1], a.p[1] + 0.2);
    const D = Math.hypot(pos[0] - h[0], pos[1] - h[1], pos[2] - h[2]);
    const fov = clamp(o.fov && o.d ? lerp(o.fov, o.fov2 || o.fov, u) : lens(H, D), 10, 70);
    const v = { pos, at: compose(pos, h, m.x, o.y ?? y0, fov, g.aspect), fov, ap: o.ap ?? ap, roll: rollOf(o, u, g), focus: D };
    if (o.drift) drift(v, t, o.drift * (g.motionK ?? 1));
    return carried(v, o, a.id);
  } };
}
// Over the shoulder of `from` onto `id`. The near shoulder fills one edge of the frame: the left for s = 1.
// o.edge: how far out across the frame the near head sits (1 is the edge). o.up: height over the near head.
export function ots(id, from, o = {}) {
  const M = memo();
  return { ref: o.ref, fn(g, t, rig) {
    const A = who(g, id), B = who(g, from), m = M(g, t, () => ({ h: head(A, g).slice(), k: head(B, g).slice() }));
    const h = hold(m, 'h', head(A, g), o), k = hold(m, 'k', head(B, g), o), yaw = yawTo(h, k), gap = Math.max(0.5, dist2(h, k)), u = ease(t, o), s = o.s ?? 1;
    const back = (o.back ?? 1.0) * (1 - 0.15 * u), asp = g.aspect || ASPECT, x = o.x ?? s * 0.3;
    const y = k[1] + (o.up ?? 0.02) - clamp(k[1] - h[1] - 0.2, 0, 1) * 0.35;
    const H = o.h || (o.frame ? o.frame * 1.6 : 0.7);
    const fov0 = o.fov || clamp(lens(H, Math.hypot(gap + back, y - h[1])), 12, 46), tx = Math.tan(fov0 * RAD / 2) * asp;
    // stand off to the side until the near head falls at the chosen edge
    // looking down past someone standing, it is their body that has to clear the subject
    const th = Math.atan(tx * (o.edge ?? 0.95 + clamp(k[1] - h[1] - 0.2, 0, 1) * 0.5)) + Math.atan(tx * x * s);
    let off = o.side;
    if (off === undefined) { let lo = 0.15, hi = Math.min(2.0, gap * 1.5); for (let i = 0; i < 14; i++) { off = (lo + hi) / 2; if (Math.atan(off / back) - Math.atan(off / (gap + back)) < th) lo = off; else hi = off; } }
    const side = off * s;
    let pos = [k[0] + Math.sin(yaw) * back + Math.cos(yaw) * side, y, k[2] + Math.cos(yaw) * back - Math.sin(yaw) * side];
    if (o.fit !== false) pos = rig.fit(g, h, pos, 0.2);
    const D = Math.hypot(pos[0] - h[0], pos[1] - h[1], pos[2] - h[2]);
    const fov = o.fov || clamp(lens(H, D), 12, 46);
    return carried({ pos, at: compose(pos, h, x, o.y ?? 0.22, fov, asp), fov, ap: o.ap ?? 0.8, roll: rollOf(o, u, g), focus: D }, o, A.id);
  } };
}
// The point on the ground that falls `sx` across the frame of a camera at `pos` looking at `at`, `d` metres out.
export function inFrame(pos, at, sx, d, fov, aspect = ASPECT) {
  const yaw = Math.atan2(at[0] - pos[0], at[2] - pos[2]) - Math.atan(sx * Math.tan(fov * RAD / 2) * aspect);
  return [pos[0] + Math.sin(yaw) * d, pos[2] + Math.cos(yaw) * d];
}
// Two people together.
export function two(a, b, o = {}) {
  const M = memo();
  return { ref: o.ref, fn(g, t, rig) {
    const A = who(g, a), B = who(g, b), m = M(g, t, () => ({ h: head(A, g).slice(), k: head(B, g).slice() }));
    const h = hold(m, 'h', head(A, g), o), k = hold(m, 'k', head(B, g), o), gap = Math.max(1, dist2(h, k)), u = ease(t, o);
    const yaw = (o.abs ?? yawTo(h, k) + (o.a ?? 1.57)) + (o.swing || 0) * u, d = (o.d || gap * 1.2 + 2) * (1 - (o.push ?? 0.06) * u);
    const c = mix(h, k, o.bias ?? 0.5), at = [c[0], c[1] - (o.drop ?? 0.3), c[2]];
    const pos = rig.fit(g, at, [at[0] + Math.sin(yaw) * d, Math.max(0.3, at[1] + (o.up || 0)), at[2] + Math.cos(yaw) * d], 0.2);
    const fov = o.fov || 34;
    return carried({ pos, at: o.x || o.y ? compose(pos, at, o.x || 0, o.y || 0, fov, g.aspect) : at, fov, ap: o.ap ?? 0.45, roll: rollOf(o, u, g) }, o, (o.bias ?? 0.5) > 0.5 ? B.id : A.id);
  } };
}
// A camera standing (or travelling) at `pos` that keeps someone in view.
export const watchOn = (pos, id, o = {}) => {
  const M = memo();
  return { ref: o.ref, fn(g, t) {
    const u = ease(t, o), p = o.to ? mix(pos, o.to, u) : pos, a = who(g, id), off = o.off || [0, -0.3, 0];
    const now = a ? head(a, g) : g.aim(id), m = M(g, t, () => ({ h: now.slice() }));
    for (let i = 0; i < 3; i++) m.h[i] = damp(m.h[i], now[i], o.lag ?? 6, m.dt);
    const at = [m.h[0] + off[0], m.h[1] + off[1], m.h[2] + off[2]], fov = lerp(o.fov || 36, o.fov2 || o.fov || 36, u);
    return carried({ pos: p, at: compose(p, at, o.x || 0, o.y || 0, fov, g.aspect), fov, ap: o.ap ?? 0.3, roll: rollOf(o, u, g), focus: Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]) }, o, a?.id);
  } };
};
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
// Directs the eyes before the cut.
export const eyes = (id, to) => now(g => { const a = g.actor(id); a.lookAt = to || null; a.look = !to ? null : Array.isArray(to) ? to : g.actors.has(to) || to === 'me' ? g.actor(to).face() : g.aim(to); });
function fix(c) { return c && c.now ? c.now : c; }
export const upper = (id, p = null) => ({ upper: [id, p] });
export const mood = (id, m) => ({ mood: [id, m] });
export const prop = (id, o) => ({ prop: [id, o] });
// Lays a hand on a surface: `at` in the world, `n` the way the surface faces, `up` the way the fingers run.
// o.to slides the hand there over o.over seconds; o.tap knocks. `lay(id, 'R')` lets go.
export const lay = (id, hand, at = null, o = {}) => g => {
  const a = g.actor(id), T_ = (a.hands ||= {});
  if (!at) { if (T_[hand]) { T_[hand].off = true; T_[hand].out = o.out ?? T.touchOutSec; } return; }
  const was = T_[hand];
  T_[hand] = { at, n: o.n || [0, 0, 1], up: o.up || [0, 1, 0], to: o.to, over: o.over || 1.5, tap: o.tap || 0, curl: o.curl ?? 0.15, t0: g.time, in: o.in ?? T.touchInSec, w: was && !was.off ? was.w : 0 };
};
export const release = id => g => { const a = g.actor(id); for (const k in a.hands || {}) { a.hands[k].off = true; a.hands[k].out = T.touchOutSec; } a.bend = null; };
// Bends the upper body: [forward, twist to the left, lean to the right] in radians.
export const bend = (id, b = null) => g => { g.actor(id).bend = b; };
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
