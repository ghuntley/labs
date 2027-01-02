// Tools for restaging scenes without touching the originals.
import * as D from '../../core/dsl.js';
import { clamp, lerp, smooth, yawTo, dist2 } from '../../core/util.js';

export * from '../../core/dsl.js';
export const look2 = (a, b) => [D.face(a, b), D.face(b, a)];
export const upper = (who, p = null) => ({ upper: [who, p] });
export const mood = (who, m) => ({ mood: [who, m] });
export const bg = c => ({ ...c, bg: true });
export const free = D.cam(null);

// ---------------------------------------------------------------- cameras
// A fixed or moving shot.
export const shot = (pos, at, o = {}) => ({ pos, at, fov: 45, ap: 0.3, ...o });
// A shot that creeps toward its subject.
export const push = (pos, at, k = 0.15, o = {}) => ({ pos, at, to: pos.map((v, i) => lerp(v, at[i], k)), dur: 6, fov: 42, ap: 0.4, ...o });

const who = (g, id) => (id === 'me' ? g.me : g.actors.get(id));
// Where the head really is in poses the director only approximates: [up, forward] in metres for a 1.8 m figure.
const POSED = { float: [0.45, 0.1], floatTune: [0.52, 0.25], hover: [0.22, 0.15], cower: [0.25, 0.3], leanRail: [-0.22, 0.55], kneel: [0, 0.2], row: [0, -0.18], crouch: [-0.15, 0.3], tuneStrain: [-0.12, 0.2], sitSlump: [-0.2, 0.35] };
export function headOf(a) {
  const h = a.head(), p = a.pose || '', k = a.h / 1.8;
  let up = 0, fw = 0;
  if (/^lie/.test(p)) { up = -0.1; fw = -0.62; } else if (POSED[p]) [up, fw] = POSED[p];
  h[0] += Math.sin(a.yaw) * fw * k; h[1] += up * k; h[2] += Math.cos(a.yaw) * fw * k;
  return h;
}
// Frames a person wherever they stand. o: ang (from their facing, or from the line to `from`), dist, up, drop, fov, roll,
// push (fraction closed over dur), orbit (rad over dur), side (shifts the subject across the frame), from (another actor), abs (world yaw).
export function frame(id, o = {}) {
  let base = null, last = -1;
  return { fn(g, t, rig) {
    const a = who(g, id);
    if (!a) return { pos: [0, 2, 5], at: [0, 1, 0], fov: 50 };
    const h = headOf(a);
    if (base === null || t < last || o.track) {
      const f = o.from && who(g, o.from);
      base = o.abs ?? ((f ? yawTo(a.p, f.p) : a.faceTo ?? a.yaw) + (o.ang ?? 0.4));
      if (o.seek && rig?.around) { const q = rig.around(g, h, base, o.dist ?? 1.8, o.up ?? 0, [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]); base = yawTo(h, q); }
    }
    last = t;
    const u = smooth(t / (o.dur || 6));
    const ang = base + (o.orbit || 0) * u, dist = (o.dist ?? 1.8) * (1 - (o.push ?? 0.08) * u);
    const side = o.side || 0, sx = Math.cos(ang), sz = -Math.sin(ang);
    const at = [h[0] + sx * side, h[1] - (o.drop ?? 0.25), h[2] + sz * side];
    let pos = [at[0] + Math.sin(ang) * dist, h[1] + (o.up ?? 0) + (o.rise || 0) * u, at[2] + Math.cos(ang) * dist];
    if (o.fit !== false && rig?.fit) pos = rig.fit(g, h, pos, 0.2);
    return { pos, at, fov: o.fov ?? 40, ap: o.ap ?? 0.5, roll: lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u) };
  } };
}
export const close = (id, o = {}) => frame(id, { dist: 1.15, drop: 0.1, fov: 36, ap: 0.7, ...o });
export const mid = (id, o = {}) => frame(id, { dist: 2.2, drop: 0.35, fov: 40, ap: 0.5, ...o });
export const low = (id, o = {}) => frame(id, { dist: 2.2, up: -0.9, drop: 0.25, fov: 48, ap: 0.3, ...o });
export const high = (id, o = {}) => frame(id, { dist: 2.6, up: 1.8, drop: 0.5, fov: 46, ap: 0.3, ...o });
// Over the shoulder of `b` onto `a`.
export function ots(a, b, o = {}) {
  return { fn(g, t, rig) {
    const A = who(g, a), B = who(g, b);
    if (!A || !B) return { pos: [0, 2, 5], at: [0, 1, 0], fov: 50 };
    const h = headOf(A), k = headOf(B), yaw = yawTo(h, k), s = o.side ?? 1, u = smooth(t / (o.dur || 6));
    const back = (o.back ?? 0.8) * (1 - (o.push ?? 0.1) * u), off = (o.off ?? 0.5) * s;
    const at = [h[0], h[1] - 0.12, h[2]];
    let pos = [k[0] + Math.sin(yaw) * back + Math.cos(yaw) * off, k[1] + (o.up ?? 0.06), k[2] + Math.cos(yaw) * back - Math.sin(yaw) * off];
    if (rig?.fit) { pos = rig.fit(g, at, pos, 0.2); if (dist2(pos, at) < dist2(h, k) + 0.25) pos = rig.around(g, at, yaw, 1.8, 0); }
    return { pos, at, fov: o.fov ?? clamp(30 + dist2(h, k) * 2, 32, 44), ap: 0.6, roll: o.roll || 0 };
  } };
}
// Both people from the side.
export function two(a, b, o = {}) {
  let base = null, last = -1;
  return { fn(g, t, rig) {
    const A = who(g, a), B = who(g, b);
    if (!A || !B) return { pos: [0, 2, 5], at: [0, 1, 0], fov: 50 };
    const h = headOf(A), k = headOf(B), u = smooth(t / (o.dur || 6)), d = Math.max(1, dist2(h, k));
    const at = [(h[0] + k[0]) / 2, (h[1] + k[1]) / 2 - (o.drop ?? 0.35), (h[2] + k[2]) / 2];
    let ang = o.abs ?? yawTo(h, k) + (o.ang ?? 1.57) * (o.side ?? 1); const D0 = o.dist ?? d * 1.1 + 2.2;
    if (o.seek && rig?.around) { if (base === null || t < last) { const s = o.side ?? 1; base = yawTo(at, rig.around(g, at, yawTo(h, k), D0, o.up ?? 0.2, [1.57, 1.2, 1.9, -1.57, -1.2, -1.9, 0.7, -0.7, 2.4, -2.4].map(v => v * s * rig.side))); } ang = base; }
    last = t; ang += (o.orbit || 0) * u; const dist = D0 * (1 - (o.push ?? 0.08) * u);
    let pos = [at[0] + Math.sin(ang) * dist, at[1] + (o.up ?? 0.2), at[2] + Math.cos(ang) * dist];
    if (o.fit !== false && rig?.fit) pos = rig.fit(g, at, pos, 0.2);
    return { pos, at, fov: o.fov ?? 45, ap: o.ap ?? 0.3, roll: o.roll || 0 };
  } };
}
// Circles a point.
export const orbit = (at, r, h, a0, a1, o = {}) => ({ fn(g, t) {
  const u = (o.linear ? clamp(t / (o.dur || 8), 0, 1) : smooth(t / (o.dur || 8))), c = typeof at === 'function' ? at(g) : Array.isArray(at) ? at : who(g, at) ? headOf(who(g, at)) : g.aim(at);
  const a = lerp(a0, a1, u), R = Array.isArray(r) ? lerp(r[0], r[1], u) : r, y = Array.isArray(h) ? lerp(h[0], h[1], u) : h;
  return { pos: [c[0] + Math.sin(a) * R, c[1] + y, c[2] + Math.cos(a) * R], at: c, fov: o.fov ?? 50, ap: o.ap ?? 0.15, roll: o.roll || 0 };
} });

// ---------------------------------------------------------------- rewriting
const isSay = c => typeof c === 'string' || (c && typeof c === 'object' && typeof c.say === 'string');
const keyOf = c => (typeof c === 'string' ? c : c.say);
const startOf = k => { const r = k.split(':')[1]; return r ? +r.split('-')[0] : 1; };

// Coverage for lines. `cover` maps absolute line numbers to a shot, or [shot, ...cmds], or { cam, cmds }.
// A shot of null hands back to automatic coverage.
function dressSay(c, cover) {
  const key = keyOf(c), [grp] = key.split(':'), C = cover[grp];
  if (!C || c.dressed) return c;
  const s0 = startOf(key), base = typeof c === 'string' ? { say: c } : { ...c }, on = { ...(base.on || {}) };
  delete base.cam;
  const range = key.split(':')[1], n = range ? (+(range.split('-')[1] || s0) - s0 + 1) : 99;
  let first = true;
  for (const num of Object.keys(C).map(Number).sort((a, b) => a - b)) {
    const i = num - s0 + 1; if (i < 1 || i > n) continue;
    const e = C[num], add = [];
    if (Array.isArray(e)) { if (e[0] !== undefined && e[0] !== '-') add.push(D.cam(e[0])); add.push(...e.slice(1)); }
    else if (e !== undefined && e !== '-') add.push(D.cam(e));
    on[i] = [...add, ...(on[i] ? [].concat(on[i]) : [])];
    if (i === 1) first = false;
  }
  if (first && !on[1] && C.keep !== true && base.cam === undefined && typeof c !== 'string' && c.cam) on[1] = [D.cam(c.cam)];
  return { ...base, on, dressed: true };
}

// Walks every command list in a scene, replacing nodes through fn(node) -> node | undefined.
export function rewrite(node, fn) {
  if (node == null) return node;
  const r = fn(node); if (r !== undefined) return r;
  if (Array.isArray(node)) return node.map(x => rewrite(x, fn));
  if (typeof node !== 'object') return node;
  const out = {};
  for (const k in node) out[k] = CMDKEYS.has(k) || (k === 'on' && node.say) || k === 'stops' ? walkKey(k, node[k], fn) : node[k];
  return out;
}
const CMDKEYS = new Set(['cmds', 'pre', 'then', 'else', 'begin', 'steps', 'each', 'all', 'seq', 'side', 'items', 'opts', 'points', 'rounds', 'ok', 'ask', 'no', 'init', 'beats', 'intro', 'targets', 'fronts', 'traps', 'first', 'lost']);
function walkKey(k, v, fn) {
  if ((k === 'on' || k === 'stops') && v && typeof v === 'object') { const o = {}; for (const i in v) o[i] = rewrite(v[i], fn); return o; }
  if (k === 'lost' && typeof v === 'string') return v;
  if (typeof v === 'function') return v;
  return rewrite(v, fn);
}

// Applies a table of edits to a scene.
//   say:   { group: { line: shot | [shot, ...cmds] } }   ('-' keeps the camera)
//   swap:  { 'group:1-2': replacement }
//   beats: { index | 'kind' | 'kind2': fields | (beat) => beat }
//   set:   fields of the scene
export function restage(scene, e) {
  let s = { ...scene, ...(e.set || {}) };
  s.init = [settleNamesakes, ...[].concat(s.init || [])];
  if (e.say || e.swap) s = rewrite(s, c => {
    if (!isSay(c)) return undefined;
    const key = keyOf(c);
    if (e.swap && key in e.swap) { const r = e.swap[key]; return e.say ? rewrite(r, x => (isSay(x) ? dressSay(x, e.say) : undefined)) : r; }
    return e.say ? dressSay(c, e.say) : undefined;
  });
  if (e.beats) {
    const seen = {};
    s.beats = s.beats.map((b, i) => {
      seen[b.k] = (seen[b.k] || 0) + 1;
      const ed = e.beats[i] ?? e.beats[b.k + seen[b.k]] ?? e.beats[b.k];
      if (!ed) return b;
      let nb = typeof ed === 'function' ? ed(b) : { ...b, ...ed };
      if (e.say && nb !== b) nb = rewrite(nb, c => (isSay(c) ? dressSay(c, e.say) : undefined));
      return nb;
    });
  }
  return s;
}
// Replaces the commands of a cut.
export const cmds = (...c) => b => ({ ...b, cmds: c.flat() });
// Adds before and after.
export const around = (pre = [], post = []) => b => ({ ...b, cmds: [...[].concat(pre), ...b.cmds, ...[].concat(post)] });

// Lines spoken with explicit per-line coverage, for rewritten lists.
export const lines = (key, cover) => dressSay(key, { [key.split(':')[0]]: cover });

// ---------------------------------------------------------------- effort shown in other ways
// For a tune beat that is really done by hand: hides the beam and plays `act` while the player works.
// `each` still receives the progress.
export function byHand(b, act, o = {}) {
  let last = -1, t0 = -9;
  return (g, v) => {
    b.each?.(g, v);
    if (g.fast || !g.me) return;
    const T = g.tuner; T.beam = null; T.strain = 0; g.me.tune = 0; g.me.overlay = o.overlay || null;
    if (v > last + 0.001 && g.time - t0 > (o.gap || 0.7) || g.time < t0) {
      if (act && v > 0) { g.emit('act', { a: g.me, name: act }); if (o.sfx) g.sfx(o.sfx, g.me.p, 0.7); for (const w of o.with || []) g.emit('act', { a: g.actor(w), name: act }); }
      t0 = g.time;
    }
    last = v;
  };
}
// Hides the beam of a tune beat, keeping the strain.
export const quiet = (each, k = 0.3) => (g, v) => { each?.(g, v); if (!g.fast) { g.tuner.beam = null; g.tuner.strain = Math.min(g.tuner.strain, k); } };
// Drives a thing's value from a tune beat, never slipping back.
export const drive = (id, k = 1) => (g, v) => { const t = g.things[id]; t.v = Math.max(t.v, v * k); };
export const actor = (who, props) => ({ actor: [who, props] });
export const unfollow = (...w) => w.map(id => ({ follow: [id, null] }));
export const followMe = (...w) => w.map(id => ({ follow: [id, 'me'] }));
export const later = (t, ...c) => D.side(t, ...c);

// A shot hung off an actor in their own frame: [right-ish x, up, forward]. Follows them.
export const track = (id, off, look = [0, 1.4, 0], o = {}) => ({ fn(g, t) {
  const a = who(g, id); if (!a) return { pos: [0, 2, 5], at: [0, 1, 0], fov: 50 };
  const u = smooth(t / (o.dur || 6)), yaw = o.yaw ?? a.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
  const P = p => [a.p[0] + p[0] * c + p[2] * s, a.p[1] + p[1], a.p[2] - p[0] * s + p[2] * c];
  const L3 = (p, q) => (q ? p.map((v, i) => lerp(v, q[i], u)) : p);
  return { pos: P(L3(off, o.to)), at: typeof look === 'string' ? (who(g, look) ? headOf(who(g, look)) : g.aim(look)) : P(L3(look, o.look2)), fov: o.fov ?? 50, ap: o.ap ?? 0.2, roll: o.roll || 0 };
} });
// Keeps two fighters in frame from the side, wherever they are.
export const duelCam = (a, b, o = {}) => ({ fn(g, t) {
  const A = who(g, a), B = who(g, b), h = A.head(), k = B.head(), d = Math.max(2, Math.hypot(h[0] - k[0], h[1] - k[1], h[2] - k[2]));
  const v = o.bias ? lerp(0.35, 0.65, g.task?.v ?? 0.5) : 0.5, at = h.map((x, i) => lerp(x, k[i], v) - (i === 1 ? 0.3 : 0));
  const ang = yawTo(h, k) + (o.ang ?? 1.3) + Math.sin(t * 0.2) * (o.sway ?? 0.25), dist = d * (o.k ?? 1.05) + 2;
  return { pos: [at[0] + Math.sin(ang) * dist, at[1] + (o.up ?? 1), at[2] + Math.cos(ang) * dist], at, fov: o.fov ?? 55, ap: 0.1, roll: o.roll || 0 };
} });
// Walks straight through a list of points, ignoring the nav grid.
export const route = (id, pts, o = {}) => g => {
  const a = g.actor(id), P = pts.map(p => g.pos(p));
  if (g.fast) { const e = P[P.length - 1], q = P[P.length - 2] || a.p; a.place(e, o.yaw ?? yawTo(q, e)); if (o.pose !== undefined) a.pose = o.pose; g.settle(a); return null; }
  a.pose = null; a.faceTo = null; a.walkGait = o.gait || a.gait || 'walk';
  const r = a.route = { pts: P, i: 0, speed: o.speed || 1.5, yaw: o.yaw ?? null, pose: o.pose, free: !!o.free };
  return o.wait ? () => r.done || a.route !== r : null;
};

// An actor spawned at the mark that bears its own name would find itself instead. Put such people where they belong.
export const settleNamesakes = g => {
  for (const [id, sp] of Object.entries(g.scene.cast || {})) {
    const at = Array.isArray(sp) && typeof sp[0] === 'string' ? sp[1] : sp && typeof sp === 'object' && !Array.isArray(sp) ? sp.at : sp;
    const m = at === id && g.kit.marks[id], a = g.actors.get(id);
    if (m && a && !m.b) { a.place(m.p, m.yaw); g.settle(a); }
  }
};
