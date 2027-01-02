// Camera language and staging helpers for act 3.
import { T } from './tuning.js';
import { clamp, lerp, smooth, yawTo, dist3 } from '../../core/util.js';

// Comfort settings mirrored from the renderer.
export const live = { shake: 1, flash: 1, motion: 1, head: null, visit: null };

const V = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const val = (v, u, d) => (v === undefined ? d : Array.isArray(v) ? lerp(v[0], v[1], u) : v);
const tilt = r => (T.on.roll ? r * (0.3 + 0.7 * live.motion) : 0);
const drift = (p, t, k = 1) => {
  if (!T.on.handheld || !k) return p;
  const a = T.handheldM * k * live.motion, f = t * T.handheldHz * 6.283;
  return [p[0] + Math.sin(f) * a + Math.sin(f * 2.3) * a * 0.3, p[1] + Math.sin(f * 1.37 + 1) * a, p[2] + Math.cos(f * 0.83) * a];
};
const actorOf = (g, id) => (id === 'me' ? g.me : g.actors.get(id));

// Height and forward reach of the head in each pose, for a figure 1.68 m tall.
const GUESS = { cower: [1.24, 0.3], crouch: [0.85, 0.29], kneel: [1.13, 0.22], sitGround: [0.74, 0.04], sit: [1.15, 0.11], lie: [0.23, -0.59], lieStrapped: [0.23, -0.59], lieSide: [0.19, -0.55] };
// Where a subject's head is. Lying figures have it toward their -Z.
export function headOf(a) {
  const real = live.head?.(a); if (real) return real;
  const h = a.head();
  const m = live.guess && GUESS[a.pose];
  if (m) { const k = a.h / 1.68; h[0] += Math.sin(a.yaw) * m[1] * k; h[1] = a.p[1] + m[0] * k; h[2] += Math.cos(a.yaw) * m[1] * k; return h; }
  if (/^lie/.test(a.pose || '')) { const d = a.h * 0.38; h[0] -= Math.sin(a.yaw) * d; h[2] -= Math.cos(a.yaw) * d; }
  return h;
}
const point = (g, r) => { if (Array.isArray(r)) return r; const a = actorOf(g, r); return a ? headOf(a) : g.aim(r); };

// A fixed or travelling shot. shot(pos, at, { to, at2, dur, fov, roll, ap, off, off2, hand })
// `at` may name an actor; `off` shifts the aim. fov and roll may be [from, to].
export function shot(pos, at, o = {}) {
  return {
    dur: o.dur || T.pushSec,
    fn(g, t) {
      if (g.guest) live.visit(g);
      const dur = o.dur || T.pushSec, u = o.linear ? clamp(t / dur, 0, 1) : smooth(t / dur);
      let A = point(g, at); if (o.at2) A = V(A, point(g, o.at2), u);
      if (o.off) { const f = V(o.off, o.off2 || o.off, u); A = [A[0] + f[0], A[1] + f[1], A[2] + f[2]]; }
      let P = o.to ? V(pos, o.to, u) : pos;
      if (o.push) P = V(P, A, o.push * u);
      return { pos: drift(P, t, o.hand ?? 0.5), at: A, fov: val(o.fov, u, 45), ap: o.ap ?? T.apWide, roll: tilt(val(o.roll, u, 0)), focus: o.focus ? dist3(P, point(g, o.focus)) : undefined };
    },
  };
}

// A shot framed on a person. Numbers may be [from, to].
// a: angle round from the way they face (or from `with`, or absolute with `abs`); d: distance; h: height over the aim;
// drop: how far below the head to aim; x: shifts the subject across the frame; fit: false ignores walls.
export function frame(who, o = {}) {
  let memo = null;
  return {
    dur: o.dur || T.pushSec,
    fn(g, t, rig) {
      if (g.guest) live.visit(g);
      const dur = o.dur || T.pushSec, u = smooth(t / dur);
      const a = actorOf(g, who);
      const now = a ? headOf(a) : g.aim(who);
      if (!memo || memo.g !== g || t < memo.t || memo.n !== g.cam.n) {
        const w = o.with ? actorOf(g, o.with) : null;
        const base = o.abs ? 0 : w ? yawTo(now, w.p) : a ? a.yaw : g.where(who).yaw;
        memo = { g, n: g.cam.n, base, at: now, t, real: !g.guest || !a || !!live.head?.(a) };
      }
      if (!memo.real && live.head?.(a)) { memo.real = true; memo.at = now; }
      const dt = Math.max(0, t - memo.t); memo.t = t;
      // follow the body, not every nod of the head
      if (o.track !== false) memo.at = dist3(memo.at, now) > 1 || t < 0.15 ? now : V(memo.at, now, 1 - Math.exp(-dt * (a?.speed > 0.2 || a?.fixed ? 12 : 3)));
      const H = memo.at;
      const ang = memo.base + val(o.a, u, 0.45), d = val(o.d, u, T.midM) * (1 - (o.push ?? (o.d && Array.isArray(o.d) ? 0 : T.pushFrac * 0.6)) * u);
      const sx = Math.cos(ang), sz = -Math.sin(ang), x = val(o.x, u, 0);
      const at = [H[0] + sx * x, H[1] - val(o.drop, u, d < 1.5 ? 0.06 : d < 3 ? 0.25 : 0.6), H[2] + sz * x];
      let pos = [at[0] + Math.sin(ang) * d, at[1] + val(o.h, u, 0), at[2] + Math.cos(ang) * d];
      if (o.fit !== false && rig) pos = rig.fit(g, H, pos, T.camPadM);
      if (o.floor !== undefined) pos = [pos[0], Math.max(pos[1], o.floor), pos[2]];
      return { pos: drift(pos, t, o.hand ?? 0.6), at, fov: val(o.fov, u, d < 1.5 ? 36 : d < 3 ? 40 : 48), ap: o.ap ?? (d < 1.5 ? T.apClose : d < 3 ? T.apMid : T.apWide), roll: tilt(val(o.roll, u, 0)), focus: dist3(pos, H) };
    },
  };
}
export const close = (who, o) => frame(who, { d: T.closeM, ...o });
export const mid = (who, o) => frame(who, { d: T.midM, ...o });
export const wide = (who, o) => frame(who, { d: T.wideM, ...o });
export const low = (who, o) => frame(who, { d: 2.2, h: -0.9, drop: 0.2, fov: 50, ...o });
export const high = (who, o) => frame(who, { d: 3, h: 2.4, drop: 0.5, fov: 48, ...o });

// Over `from`'s shoulder onto `who`. sh: +1 or -1 picks the shoulder.
export function ots(who, from, o = {}) {
  return {
    dur: o.dur || T.pushSec,
    fn(g, t, rig) {
      if (g.guest) live.visit(g);
      const u = smooth(t / (o.dur || T.pushSec)), A = headOf(actorOf(g, who)), B = headOf(actorOf(g, from));
      const yaw = yawTo(A, B), s = (o.sh ?? 1) * (o.w ?? 0.5), back = (o.back ?? 0.9) * (1 - (o.push ?? 0.3) * u);
      const at = [A[0], A[1] - (o.drop ?? 0.1), A[2]];
      let pos = [B[0] + Math.sin(yaw) * back + Math.cos(yaw) * s, B[1] + (o.h ?? 0.05), B[2] + Math.cos(yaw) * back - Math.sin(yaw) * s];
      if (o.fit !== false && rig) pos = rig.fit(g, at, pos, T.camPadM);
      return { pos: drift(pos, t, 0.5), at, fov: val(o.fov, u, clamp(26 + dist3(A, B) * 3, 30, 44)), ap: o.ap ?? 0.6, roll: tilt(val(o.roll, u, 0)) };
    },
  };
}
// Both in frame, seen from the side. a turns away from square-on.
export function two(p, q, o = {}) {
  let memo = null;
  return {
    dur: o.dur || T.pushSec,
    fn(g, t, rig) {
      if (g.guest) live.visit(g);
      const u = smooth(t / (o.dur || T.pushSec)), A = point(g, p), B = point(g, q);
      if (!memo || memo.n !== g.cam.n || memo.g !== g) memo = { g, n: g.cam.n, yaw: o.abs ? 0 : yawTo(A, B) + Math.PI / 2 * (o.sh ?? o.side ?? 1) };
      const M = V(A, B, o.k ?? 0.5), sep = Math.max(1, dist3(A, B)), d = val(o.d, u, sep * 1.1 + 2.2) * (1 - (o.push ?? 0.08) * u), ang = memo.yaw + val(o.a, u, 0);
      const at = [M[0], M[1] - (o.drop ?? 0.3), M[2]];
      let pos = [at[0] + Math.sin(ang) * d, at[1] + val(o.h, u, 0), at[2] + Math.cos(ang) * d];
      if (o.fit !== false && rig) pos = rig.fit(g, at, pos, T.camPadM);
      return { pos: drift(pos, t, 0.5), at, fov: val(o.fov, u, 42), ap: o.ap ?? 0.3, roll: tilt(val(o.roll, u, 0)) };
    },
  };
}

// ---------------------------------------------------------------- staging
const L = c => (c == null ? [] : Array.isArray(c) ? c : [c]);
const isShot = c => c && typeof c === 'object' && (c.fn || (c.pos && c.at));
// Anything given as a shot becomes a camera command; '-' hands back to automatic coverage.
export const cue = c => (c === '-' ? { cam: null } : isShot(c) ? { cam: c } : Array.isArray(c) ? c.map(cue) : c);
export const cam = (c, o) => ({ cam: c, ...o });
export const bg = c => ({ ...c, bg: true });
// Drives a cosmetic value of the set.
export const vis = (o, dur = 0, x = {}) => ({ vista: o, dur, ...(dur ? { bg: true } : {}), ...x });

// A line group with a shot or commands for each line: talk('hand:2-4', [shotA, [shotB, act(...)], null])
export function talk(group, per = [], o = {}) {
  const on = {};
  const put = (i, c) => { if (c != null) on[i] = L(cue(c)); };
  if (Array.isArray(per)) per.forEach((c, i) => put(i + 1, c)); else for (const i in per) put(i, per[i]);
  return { say: group, ...o, on };
}

const said = c => (typeof c === 'string' ? c : c && typeof c === 'object' && typeof c.say === 'string' ? c.say : null);

// Rewrites the commands of a scene without touching the original.
// map: { 'group:1-3': replacement | [per-line cues] | (old) => replacement }
export function restage(scene, map, edit) {
  const used = new Set();
  const one = c => {
    if (Array.isArray(c)) return c.map(one);
    const k = said(c);
    if (k && k in map) {
      used.add(k);
      const r = map[k], old = typeof c === 'string' ? { say: c } : c;
      if (typeof r === 'function') return r(old);
      if (Array.isArray(r) || (r && !r.say && !r.seq && !r.all)) {
        const { say, cam: _, on, ...rest } = old;
        const t = talk(say, r, rest);
        for (const i in on || {}) t.on[i] = [...(t.on[i] || []), ...L(on[i])];
        return t;
      }
      return r;
    }
    if (!c || typeof c !== 'object') return c;
    if (c.all || c.seq || c.side) { const key = c.all ? 'all' : c.seq ? 'seq' : 'side'; return { ...c, [key]: one(c[key]) }; }
    if (c.if !== undefined) return { ...c, then: one(c.then), else: one(c.else) };
    if (c.say && c.on) return { ...c, on: Object.fromEntries(Object.entries(c.on).map(([i, v]) => [i, one(v)])) };
    return c;
  };
  const deep = b => {
    const out = { ...b };
    for (const k of ['cmds', 'pre', 'then', 'begin', 'first']) if (b[k] !== undefined) out[k] = one(b[k]);
    for (const k of ['steps', 'each']) if (b[k] && typeof b[k] === 'object') out[k] = Array.isArray(b[k]) ? b[k].map(one) : Object.fromEntries(Object.entries(b[k]).map(([i, v]) => [i, one(v)]));
    for (const k of ['items', 'points', 'opts']) if (Array.isArray(b[k])) out[k] = b[k].map(x => (x && x.cmds ? { ...x, cmds: one(x.cmds) } : x));
    return out;
  };
  const s = { ...scene, beats: scene.beats.map(b => deep(b)) };
  if (scene.init) s.init = one(scene.init);
  for (const k in map) if (!used.has(k)) console.warn(`act3: ${scene.id} has no lines "${k}"`);
  return edit ? edit(s) || s : s;
}
// Changes the nth beat of a kind, or the beat whose goal contains the text.
export function beat(s, which, n = 0, patch) {
  if (typeof n === 'object' || typeof n === 'function') { patch = n; n = 0; }
  let i = -1, c = 0;
  s.beats.forEach((b, j) => { if (i < 0 && (b.k === which || b.goal?.includes(which)) && c++ === n) i = j; });
  if (i < 0) { console.warn(`act3: ${s.id} has no beat ${which}`); return s; }
  s.beats[i] = { ...s.beats[i], ...(typeof patch === 'function' ? patch(s.beats[i]) : patch) };
  return s;
}
// The cut that speaks a group.
export function cutOf(s, group, fn) {
  const has = o => said(o) === group || (Array.isArray(o) ? o.some(has) : !!o && typeof o === 'object' && ['all', 'seq', 'side', 'then', 'else'].some(k => o[k] && has(o[k])));
  const i = s.beats.findIndex(b => b.cmds && has(b.cmds));
  if (i < 0) { console.warn(`act3: ${s.id} has no cut with "${group}"`); return s; }
  const r = fn(s.beats[i].cmds.flat(3));
  s.beats[i] = { ...s.beats[i], cmds: r.flat(3).map(cue) };
  return s;
}
// Replaces the commands of an interaction.
export function item(s, at, fn) {
  for (let i = 0; i < s.beats.length; i++) {
    const b = s.beats[i], key = b.items ? 'items' : b.points ? 'points' : null;
    const j = key ? b[key].findIndex(x => x.at === at) : -1;
    if (j >= 0) { const list = b[key].slice(); list[j] = { ...list[j], cmds: fn(list[j].cmds.flat(3)).flat(3).map(cue) }; s.beats[i] = { ...b, [key]: list }; return s; }
  }
  console.warn(`act3: ${s.id} has no item ${at}`); return s;
}
// Replaces the commands of the nth beat.
export function nth(s, i, fn) { s.beats[i] = { ...s.beats[i], cmds: fn(s.beats[i].cmds.flat(3)).flat(3).map(cue) }; return s; }
// Replaces the commands of one answer to a choice, or of one thing watched.
export function opt(s, n, i, fn, key = 'opts') {
  let c = 0; const j = s.beats.findIndex(b => b[key] && c++ === n);
  if (j < 0) { console.warn(`act3: ${s.id} has no ${key} ${n}`); return s; }
  const list = s.beats[j][key].slice(); list[i] = { ...list[i], cmds: fn(list[i].cmds.flat(3)).flat(3).map(cue) }; s.beats[j] = { ...s.beats[j], [key]: list }; return s;
}
export const watched = (s, i, fn, cam) => { opt(s, 0, i, fn, 'points'); if (cam) { const j = s.beats.findIndex(b => b.points), list = s.beats[j].points.slice(); list[i] = { ...list[i], cam }; s.beats[j] = { ...s.beats[j], points: list }; } return s; };
// Both turn to one another at once.
export const meet = (a, b) => g => { const A = g.actor(a), B = g.actor(b); A.yaw = yawTo(A.p, B.p); B.yaw = yawTo(B.p, A.p); A.faceTo = B.faceTo = null; A.warped++; B.warped++; };
export const isCam = c => c && typeof c === 'object' && 'cam' in c;

// ---------------------------------------------------------------- on borrowed sets
// These sets belong to other acts and may be rearranged, so places and cameras here hang off their marks.

// A point `fwd` ahead of a mark, `left` to its left and `up` above it.
export function rel(g, ref, fwd = 0, left = 0, up = 0, turn = 0) {
  const m = g.where(ref), c = Math.cos(m.yaw), s = Math.sin(m.yaw);
  return [m.p[0] + fwd * s + left * c, m.p[1] + up, m.p[2] + fwd * c - left * s, m.yaw + turn];
}
// A point `d` from one place toward another, shifted `left` of that line, facing along it.
export function toward(g, from, to, d, left = 0) {
  const a = g.pos(from), b = g.pos(to), y = yawTo(a, b), c = Math.cos(y), s = Math.sin(y);
  return [a[0] + d * s + left * c, a[1], a[2] + d * c - left * s, y];
}
// Stands someone at a place worked out when the moment comes: put('me', g => rel(g, 'bar', 1))
export const put = (who, where, o) => g => { g.exec({ place: [who, where(g)], ...o }); };
export const send = (who, where, o) => g => g.exec({ move: [who, where(g)], ...o });
export const sendOff = (who, where, o) => send(who, where, { ...o, bg: true });
export const turn = (who, to) => g => { const a = g.actor(who); a.yaw = typeof to === 'number' ? to : yawTo(a.p, g.pos(to)); a.faceTo = null; a.warped++; };
export const mood = (who, m) => ({ mood: [who, m] });
export const upper = (who, p = null) => ({ upper: [who, p] });
export const later = (t, ...c) => ({ side: [t, ...c.flat().map(cue)] });
// Moves a thing that only some versions of a set have.
export const maybe = (id, v, dur = 1) => g => { if (g.things[id]) g.exec({ set: [id, v], dur, bg: true }); };
// Several shots in turn: cuts([2, a], [3, b])
export const cuts = (...list) => ({ dur: list.reduce((s, l) => s + l[0], 0), fn(g, t, rig) {
  for (let i = 0; i < list.length; i++) { const [d, c] = list[i]; if (t < d || i === list.length - 1) return rig.authored(g, typeof c === 'string' ? g.kit.shots[c] : c, t); t -= d; }
} });
// A shot in the frame of a mark or thing. pos, at, to, at2 are [fwd, left, up]; `at` may also name someone.
export function near(ref, pos, at, o = {}) {
  let memo = null;
  return { dur: o.dur || T.pushSec, fn(g, t) {
    if (!memo || memo.g !== g || memo.n !== g.cam.n || t < memo.t) {
      const W = p => (typeof p === 'string' ? p : rel(g, ref, p[0], p[1] || 0, p[2] || 0).slice(0, 3));
      memo = { g, n: g.cam.n, s: shot(W(pos), W(at), { ...o, to: o.to && W(o.to), at2: o.at2 && W(o.at2) }) };
    }
    memo.t = t;
    return memo.s.fn(g, t);
  } };
}
// A camera that stands at `pos` (worked out from the game) and looks at someone.
export const from = (pos, at, o = {}) => ({ dur: o.dur || T.pushSec, fn(g, t, rig) {
  const P = pos(g), v = shot(P.slice(0, 3), at, o).fn(g, t);
  if (o.fit !== false && rig) v.pos = rig.fit(g, v.at, v.pos, T.camPadM);
  return v;
} });
