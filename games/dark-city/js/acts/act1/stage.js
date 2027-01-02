// Tools for restaging a scene without touching the original, and for composing shots.
import { cam, say, sfx } from '../../core/dsl.js';
import { clamp, lerp, smooth, damp } from '../../core/util.js';
import { T } from './tune.js';

const L = c => (c == null ? [] : Array.isArray(c) ? c.flat(Infinity) : [c]);

// Deep copy that keeps functions shared.
export function clone(o) {
  if (Array.isArray(o)) return o.map(clone);
  if (o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype) { const r = {}; for (const k in o) r[k] = clone(o[k]); return r; }
  return o;
}

// ---------------------------------------------------------------- editing command lists
const isSay = (c, g) => c === g || (c && typeof c === 'object' && c.say === g);
const test = m => (typeof m === 'function' ? m : typeof m === 'number' ? c => c === m : typeof m === 'string' ? c => isSay(c, m) : c => c && typeof c === 'object' && !Array.isArray(c) && !('cam' in m && 'say' in c) && Object.entries(m).every(([k, v]) => (v === true && k in c && typeof c[k] !== 'boolean') || JSON.stringify(c[k]) === JSON.stringify(v)));

export class Edit {
  constructor(scene) { this.s = clone(scene); this.where = scene.id; }
  // Replaces every command matching m with what fn returns (or with the given commands).
  swap(m, fn, need = true) {
    const t = test(m); let n = 0;
    const rep = x => { n++; return L(typeof fn === 'function' && !fn.cmd ? fn(x) : fn); };
    const list = o => { for (let i = 0; i < o.length; i++) { if (t(o[i])) { const r = rep(o[i]); o.splice(i, 1, ...r); i += r.length - 1; } else inner(o[i]); } };
    const slot = (o, k) => { const v = o[k]; if (v == null || typeof v === 'function') return; if (!Array.isArray(v)) { if (typeof v === 'number') return; o[k] = [v]; } list(o[k]); };
    const each = o => { if (o && typeof o === 'object') for (const k in o) slot(o, k); };
    const inner = c => {
      if (Array.isArray(c)) return list(c);
      if (!c || typeof c !== 'object') return;
      for (const k of ['all', 'seq', 'side', 'then', 'else']) if (k in c && !(k === 'then' && c.act)) slot(c, k);
      if (c.say && c.on) each(c.on);
    };
    const beat = b => {
      for (const k of ['cmds', 'pre', 'then', 'begin', 'intro', 'no', 'first']) slot(b, k);
      if (Array.isArray(b.steps)) each(b.steps);
      if (b.each && typeof b.each === 'object') each(b.each);
      for (const it of [...(b.items || []), ...(b.points || []), ...(b.opts || []), ...(b.traps || [])]) slot(it, 'cmds');
      for (const r of b.rounds || []) { for (const k of ['ask', 'ok', 'no']) slot(r, k); for (const o of r.opts || []) if (o && typeof o === 'object') slot(o, 'cmds'); }
      for (const q of b.cues || []) slot(q, 1);
    };
    this.s.beats.forEach(beat); slot(this.s, 'init');
    if (!n && need) console.warn(`act1: nothing like ${typeof m === 'function' ? m : JSON.stringify(m)} in ${this.where}`);
    return this;
  }
  before(m, ...c) { return this.swap(m, x => [...L(c), x]); }
  after(m, ...c) { return this.swap(m, x => [x, ...L(c)]); }
  drop(m) { return this.swap(m, []); }
  // Covers a dialogue group: shots maps line numbers to a shot (or [shot, ...cmds]).
  cover(g, shots, o = {}) {
    return this.swap(g, x => {
      const base = typeof x === 'string' ? { say: x } : { ...x }; delete base.cam;
      const on = { ...(base.on || {}) };
      for (const i in shots) { const v = shots[i], [sh, ...more] = Array.isArray(v) && !v.cmd ? v : [v]; on[i] = [...(sh ? [asCam(sh)] : []), ...L(on[i]), ...L(more)]; }
      return { ...base, ...o, on };
    });
  }
  // Adds commands when a line begins, leaving coverage alone.
  cue(g, cues) { return this.swap(g, x => { const base = typeof x === 'string' ? { say: x } : { ...x }, on = { ...(base.on || {}) }; for (const i in cues) on[i] = [...L(on[i]), ...L(cues[i])]; return { ...base, on }; }); }
  beat(q, n = 0) {
    const f = typeof q === 'number' ? [this.s.beats[q]] : this.s.beats.filter(b => b.k === q || b.goal?.includes(q) || b.q?.includes(q));
    if (!f[n]) throw new Error(`act1: no beat ${q} in ${this.where}`);
    return f[n];
  }
  set(q, o, n) { const b = this.beat(q, n); Object.assign(b, typeof o === 'function' ? o(b) : o); return this; }
  item(at, fn) {
    for (const b of this.s.beats) for (const it of b.items || b.points || []) if (it.at === at || it.id === at || it.label === at) { const r = fn(it.cmds, it); if (r) it.cmds = L(r); return this; }
    throw new Error(`act1: no item ${at} in ${this.where}`);
  }
  opt(i, fn, n = 0) { const o = this.beat('choose', n).opts[i]; const r = fn(o.cmds, o); if (r) o.cmds = L(r); return this; }
  init(...c) { this.s.init = [...L(this.s.init), ...L(c)]; return this; }
  cast(o) { this.s.cast = { ...(this.s.cast || {}), ...o }; return this; }
  with(o) { Object.assign(this.s, o); return this; }
}
export const edit = fn => scene => { const e = new Edit(scene); fn(e, e.s); return e.s; };
// Marks a plain function as a command, so that swap() inserts it instead of calling it.
export const cmd = fn => Object.assign(g => { fn(g); }, { cmd: true });
export const asCam = (sh, o) => (sh && sh.cam ? sh : cam(sh, o));

// ---------------------------------------------------------------- shots
const V = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// A fixed set-up that creeps toward its subject.
// shot(pos, at, fov, { push (m over dur), to, at2, dur, roll, roll2, ap, fov2, fill })
// `fill` asks the set for a little extra light on the subject (see Stage.fill).
export function shot(pos, at, fov = 40, o = {}) {
  const dur = o.dur || 8;
  let to = o.to;
  if (!to && o.push !== 0 && Array.isArray(at)) { const d = sub(at, pos), l = len(d); to = add(pos, d, Math.min(o.push ?? Math.min(l * T.pushMaxFrac, T.pushMps * dur * 1.5), l * 0.6) / l); }
  return { pos, at, fov, to, at2: o.at2, dur, roll: o.roll || 0, roll2: o.roll2, ap: Math.min(o.ap ?? 0.25, 0.6), fov2: o.fov2, ...(o.linear ? { linear: true } : {}), ...(o.fill ? { fill: o.fill } : {}) };
}

// Where a head really is, allowing for poses the director measures loosely.
const LOW = { sitBath: [0.47, -0.32], recline: [0.36, -0.35], sitGround: [0.47, -0.1], kneel: [0.66, 0.05], crouch: [0.58, 0.12], cower: [0.72, 0.15], playPiano: [0.68, 0.05], lie: [0.12, -0.7], lieSide: [0.14, -0.65], sleepCounter: [0.7, 0.3] };
export function headOf(a) {
  const q = LOW[a.pose]; if (!q) return a.head();
  const k = a.h / 1.8; return [a.p[0] + Math.sin(a.yaw) * q[1] * k, a.p[1] + a.h * q[0], a.p[2] + Math.cos(a.yaw) * q[1] * k];
}
const who = (g, id) => (id === 'me' ? g.me : g.actors.get(id));
const point = (g, r) => { if (Array.isArray(r)) return r; const a = who(g, r); return a ? headOf(a) : g.aim(r); };

// How badly other people stand between a camera and its subject.
function crowd(g, a, h, pos) {
  let pen = 0; const dx = pos[0] - h[0], dz = pos[2] - h[2], l2 = dx * dx + dz * dz || 1;
  for (const q of g.actors.values()) {
    if (q === a || !q.show || /^lie/.test(q.pose || '')) continue;
    const t = ((q.p[0] - h[0]) * dx + (q.p[2] - h[2]) * dz) / l2; if (t < 0.05 || t > 1.25) continue;
    const d = Math.hypot(q.p[0] - h[0] - dx * t, q.p[2] - h[2] - dz * t), y = h[1] + (pos[1] - h[1]) * t;
    if (d < 0.45 && y < headOf(q)[1] + 0.2) pen += 1 - d / 0.45 + 0.3;
  }
  return pen;
}
function clearest(g, rig, a, h, yaw, d, up) {
  let best = yaw, bs = 1e9;
  for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
    const y = yaw + off; let pos = [h[0] + Math.sin(y) * d, h[1] + up, h[2] + Math.cos(y) * d];
    if (rig?.fit) pos = rig.fit(g, h, pos, 0.15);
    const s = (1 - Math.min(1, len(sub(pos, h)) / d)) * 2 + crowd(g, a, h, pos) + Math.abs(off) * 0.25;
    if (s < bs) { bs = s; best = y; }
    if (s < 0.2) break;
  }
  return best;
}

// A shot on someone, from `ang` radians off the way they face (or off the line to `from`).
// o: d, up, drop, fov, ap, roll, push, side (shifts the subject across the frame), from, abs (world yaw), track, orbit
export function on(id, o = {}) {
  let st = null;
  const solve = (g, rig) => {
    const a = who(g, id), h = point(g, id);
    let yaw = o.abs ?? (a ? a.faceTo ?? a.yaw : g.things[id]?.yaw || 0);
    if (o.from) { const f = point(g, o.from); yaw = Math.atan2(f[0] - h[0], f[2] - h[2]); }
    yaw += o.ang || 0;
    if (!o.exact && !o.track) yaw = clearest(g, rig, a, h, yaw, o.d || T.midM, o.up || 0);
    return { h, yaw };
  };
  return { dur: o.dur || 8, fill: o.fill, fn(g, t, rig) {
    if (!st || t < st.t || st.g !== g) st = { ...solve(g, rig), g, t };
    st.t = t;
    if (o.track) { const n = solve(g); st.h = V(st.h, n.h, 0.15); if (o.swing) st.yaw = n.yaw; }
    const u = smooth(t / (o.dur || 8)), d0 = o.d || T.midM, d = d0 * (1 - (o.push ?? 0.1) * u), yaw = st.yaw + (o.orbit || 0) * u;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx, side = (o.side || 0) * d0 * 0.25;
    const at = [st.h[0] - rx * side, st.h[1] - (o.drop ?? d0 * 0.12), st.h[2] - rz * side];
    let pos = [at[0] + fx * d, st.h[1] + (o.up || 0), at[2] + fz * d];
    if (o.fit !== false && rig?.fit) pos = rig.fit(g, at, pos, 0.15);
    return { pos, at, fov: o.fov || 38, ap: o.ap ?? (d0 < 1.5 ? T.apClose : T.apMid), roll: lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u) };
  } };
}
export const close = (id, ang = 0.4, o) => on(id, { d: T.closeM, ang, drop: 0.1, fov: 34, ap: T.apClose, ...o });
export const mid = (id, ang = 0.5, o) => on(id, { d: T.midM, ang, drop: 0.3, fov: 38, ...o });
export const low = (id, ang = 0.4, o) => on(id, { d: 1.8, ang, up: -0.8, drop: 0.12, fov: 44, roll: T.tiltRad, ...o });

// Over the shoulder of `by`, looking at `id`.
export function ots(id, by, o = {}) {
  let st = null;
  return { dur: 8, fn(g, t, rig) {
    const place = (A, B, side, back) => { const f = norm([B[0] - A[0], 0, B[2] - A[2]]), D = len(sub(A, B)), sd = side * (o.off ?? T.overSideM + Math.max(0, 1.6 - D) * 0.3); return [B[0] + f[0] * back + f[2] * sd, B[1] + (o.up ?? 0.05), B[2] + f[2] * back - f[0] * sd]; };
    if (!st || t < st.t || st.g !== g) {
      st = { a: point(g, id), b: point(g, by), g, side: o.side ?? 1 };
      let bs = 1e9;
      for (const sd of [o.side ?? 1, -(o.side ?? 1)]) { const p = place(st.a, st.b, sd, o.back ?? T.overBackM), q = rig?.fit ? rig.fit(g, st.a, p, 0.15) : p, s = len(sub(p, q)) * 2 + (sd === (o.side ?? 1) ? 0 : 0.3); if (s < bs) { bs = s; st.side = sd; } }
    }
    st.t = t;
    const u = smooth(t / 8), at = [st.a[0], st.a[1] - (o.drop ?? 0.1), st.a[2]];
    let pos = place(st.a, st.b, st.side, (o.back ?? T.overBackM) - 0.12 * u);
    if (rig?.fit) pos = rig.fit(g, at, pos, 0.15);
    const D = len(sub(pos, at));
    return { pos, at, fov: o.fov || clamp(52 - D * 5, 26, 42), ap: o.ap ?? T.apMid, roll: o.roll || 0 };
  } };
}
// Both in profile.
export function two(a, b, o = {}) {
  let st = null;
  return { dur: 8, fn(g, t, rig) {
    if (!st || t < st.t || st.g !== g) {
      st = { a: point(g, a), b: point(g, b), g };
      const m = V(st.a, st.b, 0.5), D = Math.max(0.8, len(sub(st.a, st.b))), d = o.d || D * 1.2 + 1.8, base = Math.atan2(st.b[0] - st.a[0], st.b[2] - st.a[2]);
      let bs = 1e9;
      for (const sd of [o.side ?? 1, -(o.side ?? 1)]) for (const off of [0, 0.4, -0.4]) {
        const y = base + sd * Math.PI / 2 + (o.ang || 0) + off, p = [m[0] + Math.sin(y) * d, m[1] + (o.up || 0), m[2] + Math.cos(y) * d], q = rig?.fit ? rig.fit(g, m, p, 0.15) : p;
        const s = (1 - len(sub(q, m)) / d) * 3 + crowd(g, null, m, q) + Math.abs(off) * 0.3 + (sd === (o.side ?? 1) ? 0 : 0.4);
        if (s < bs) { bs = s; st.yaw = y; }
      }
    }
    st.t = t;
    const u = smooth(t / 8), m = V(st.a, st.b, o.k ?? 0.5), D = Math.max(0.8, len(sub(st.a, st.b)));
    const yaw = st.yaw, d = (o.d || D * 1.2 + 1.8) * (1 - 0.08 * u);
    const at = [m[0], m[1] - (o.drop ?? 0.3), m[2]];
    let pos = [at[0] + Math.sin(yaw) * d, m[1] + (o.up ?? 0), at[2] + Math.cos(yaw) * d];
    if (rig?.fit) pos = rig.fit(g, at, pos, 0.15);
    return { pos, at, fov: o.fov || 40, ap: o.ap ?? 0.35, roll: o.roll || 0 };
  } };
}
// A planted camera that pans after someone.
export function watch(pos, id, fov = 40, o = {}) {
  let st = null;
  return { dur: o.dur || 6, fn(g, t) {
    const h = add(point(g, id), [0, -(o.drop ?? 0.3), 0]);
    if (!st || t < st.t || st.g !== g) st = { h, g, t };
    st.h = V(st.h, h, 1 - Math.exp(-(o.k || 5) * Math.max(0, t - st.t))); st.t = t;
    const u = smooth(t / (o.dur || 6));
    return { pos: o.to ? V(pos, o.to, u) : pos, at: o.mix ? V(st.h, o.mix, o.w ?? 0.4) : st.h, fov: lerp(fov, o.fov2 || fov, u), ap: o.ap ?? 0.3, roll: o.roll || 0 };
  } };
}
// Several set-ups cut together inside one shot: [[seconds, shot], ...]
export function cuts(...list) {
  let acc = 0; const marks = list.slice(0, -1).map(([d]) => (acc += d));
  const part = t => { let i = 0; while (i < list.length - 1 && t > list[i][0]) t -= list[i++][0]; return [list[i][1], t]; };
  return { dur: acc + list[list.length - 1][0], cuts: marks, fill: t => part(t)[0]?.fill || 0, fn(g, t, rig) {
    const [s, u] = part(t);
    return rig.authored(g, typeof s === 'string' ? g.kit.shots[s] : s, u);
  } };
}
// The player's comfort settings, handed over by the set being drawn.
export const comfort = { settings: {} };
// How much extra light the shot in use asks for.
export function fillOf(g) {
  let s = g.cam.shot || g.cam.talk?.fixed; if (!s) return 0;
  if (typeof s === 'string') s = g.kit.shots[s];
  return (typeof s?.fill === 'function' ? s.fill(s.t || 0) : s?.fill) || 0;
}
// Handheld drift laid over a shot.
export function handheld(s, k = 1) {
  return { dur: s.dur, fill: s.fill, fn(g, t, rig) {
    const v = rig.authored(g, s, t), a = T.handM * k * 3 * (comfort.settings.shake ?? 1), w = t * T.handHz * 6.28;
    return { ...v, at: [v.at[0] + Math.sin(w) * a + Math.sin(w * 2.3) * a * 0.4, v.at[1] + Math.sin(w * 1.3 + 1) * a, v.at[2] + Math.cos(w * 0.9) * a] };
  } };
}
export const C = (pos, at, fov, o) => cam(shot(pos, at, fov, o));
export { say, damp };
// A close look at a held picture, shown by the game in front of the lens.
export const inspect = (pic, ...cmds) => [sfx('paper', null, 0.6), { vision: pic, inset: true }, ...(cmds.length ? cmds.flat() : [2.5]), { vision: null }];
// Hands the view back to the follow camera looking along `yaw`, or the nearest direction
// within `turn` radians that leaves more room behind the player.
export const resume = (base, turn = 0.9) => cmd(g => {
  const me = g.me; if (!me) return;
  const piv = [me.p[0], me.p[1] + 1.5, me.p[2]], want = T.resumeM, cp = Math.cos(g.cam.pitch), sp = Math.sin(g.cam.pitch);
  let best = base, bs = -1e9;
  for (const off of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) {
    if (Math.abs(off) > turn) break;
    const y = base + off, r = Math.min(want, g.world.ray(piv, [-Math.sin(y) * cp, sp, -Math.cos(y) * cp], want + 0.3, 'cam') - 0.25), sc = r - Math.abs(off) * 0.4;
    if (sc > bs) { bs = sc; best = y; }
    if (r >= want) break;
  }
  g.cam.yaw = best;
});
