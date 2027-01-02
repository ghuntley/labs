// Tools for restaging scenes without disturbing what they do.
import { clamp, lerp, smooth, yawTo, dist2 } from '../../../core/util.js';
import { T } from './tuning.js';

const L = c => (c == null ? [] : Array.isArray(c) ? c : [c]);
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------- cameras
// A fixed or travelling shot.
export const shot = (pos, at, o = {}) => ({ pos, at, fov: 45, ap: 0.3, ...o });
// A shot that creeps toward its subject.
export const push = (pos, at, k = 0.15, o = {}) => ({ pos, at, to: mix(pos, at, k), dur: 8, fov: 45, ap: 0.3, ...o });

const SIZES = { // distance, drop of the aim below the eyes, lens, aperture
  ecu: [0.75, 0.02, 32, 0.9], cu: [1.15, 0.07, 34, 0.8], mcu: [1.6, 0.18, 36, 0.65], ms: [2.3, 0.38, 40, 0.5],
  mls: [3.3, 0.65, 42, 0.35], fs: [4.6, 0.8, 45, 0.2], ws: [7.5, 0.6, 50, 0.1],
};
// How clear the line from a camera to its subject is of other people.
function clearance(g, a, at, pos, skip) {
  let worst = 9; const dx = pos[0] - at[0], dz = pos[2] - at[2], L2 = dx * dx + dz * dz || 1;
  for (const o of g.actors.values()) {
    if (o === a || o === skip || !o.show) continue;
    const t = ((o.p[0] - at[0]) * dx + (o.p[2] - at[2]) * dz) / L2; if (t < 0.05 || t > 1.25) continue;
    const y = at[1] + (pos[1] - at[1]) * Math.min(1, t); if (y > o.p[1] + o.h + 0.1) continue;
    worst = Math.min(worst, Math.hypot(o.p[0] - at[0] - dx * t, o.p[2] - at[2] - dz * t));
  }
  return worst;
}
// A composed shot of one person. o: a (angle off their facing, or absolute with abs), up, d, fov, roll,
// push (share of the distance closed), orbit (rad/s), side (shifts them off centre), dur, lift, to (look toward), track.
export function on(who, size = 'ms', o = {}) {
  const [d0, drop, fov, ap] = SIZES[size] || SIZES.ms;
  let memo = null;
  return {
    fn(g, t, rig) {
      const a = who === 'me' ? g.me : g.actors.get(who);
      if (!a) return { pos: [0, 2, 5], at: [0, 1, 0], fov: 50 };
      if (!memo || memo.g !== g || t < memo.t || o.track) {
        const h = a.head(), other = o.to ? g.pos(o.to) : null;
        const keep = o.track && memo && memo.g === g && t >= memo.t;
        let yaw = o.abs !== undefined ? o.abs : (other ? yawTo(a.p, other) : a.faceTo ?? a.yaw) + (o.a ?? 0.4);
        if (keep && o.abs === undefined) yaw = memo.yaw;
        else if (!o.exact) { // step around anyone standing in the way
          const d = o.d || d0, at = [h[0], h[1] - (o.drop ?? drop), h[2]], base = yaw - (o.abs !== undefined ? 0 : o.a ?? 0.4);
          let best = -1e9, pick = yaw;
          for (const off of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8]) {
            for (const y of o.abs !== undefined || off ? [yaw + off] : [yaw, base - (o.a ?? 0.4)]) {
              let p = [at[0] + Math.sin(y) * d, at[1] + (o.up || 0), at[2] + Math.cos(y) * d];
              if (o.fit !== false) p = rig.fit(g, at, p, 0.2);
              const sc = Math.min(1, clearance(g, a, at, p) / 0.6) * 2 + dist2(p, at) / d - Math.abs(off) * 0.4 - (y !== yaw + off ? 0.15 : 0);
              if (sc > best) { best = sc; pick = y; }
            }
            if (best > 2.6) break;
          }
          yaw = pick;
        }
        memo = { g, h: keep ? mix(memo.h, h, 0.15) : h, yaw, t };
      }
      memo.t = t;
      const dur = o.dur || 8, u = smooth(t / dur), d = (o.d || d0) * (1 - (o.push ?? 0.08) * u);
      const yaw = memo.yaw + (o.orbit || 0) * Math.min(t, 20) + (o.swing || 0) * u;
      const at = [memo.h[0], memo.h[1] - (o.drop ?? drop), memo.h[2]];
      let pos = [at[0] + Math.sin(yaw) * d, at[1] + (o.up || 0) + (o.rise || 0) * u, at[2] + Math.cos(yaw) * d];
      if (o.fit !== false) pos = rig.fit(g, at, pos, 0.2);
      if (o.floor !== undefined) pos[1] = Math.max(pos[1], o.floor);
      const s = o.side || 0, aim = [at[0] + Math.cos(yaw) * s, at[1] + (o.lift || 0), at[2] - Math.sin(yaw) * s];
      return { pos, at: aim, fov: lerp(o.fov || fov, o.fov2 || o.fov || fov, u), ap: o.ap ?? ap, roll: lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u), focus: Math.hypot(pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]) };
    },
  };
}
// Over the shoulder of `from` onto `who`.
export function ots(who, from, o = {}) {
  let memo = null;
  return {
    fn(g, t, rig) {
      const A = g.actor(who), B = g.actor(from);
      if (!memo || memo.g !== g || t < memo.t) memo = { g, h: A.head(), k: B.head(), t };
      memo.t = t;
      const { h, k } = memo, yaw = yawTo(h, k), s = o.s ?? 1, gap = dist2(h, k), u = smooth(t / (o.dur || 8));
      const back = (o.back ?? 0.8) * (1 - 0.2 * u), side = (o.side ?? 0.45) * s;
      const at = [h[0], h[1] - (o.drop ?? 0.12), h[2]];
      const pos = rig.fit(g, at, [k[0] + Math.sin(yaw) * back + Math.cos(yaw) * side, k[1] + (o.up ?? 0.05), k[2] + Math.cos(yaw) * back - Math.sin(yaw) * side], 0.2);
      return { pos, at, fov: o.fov || clamp(2 * Math.atan(0.55 / (gap + back)) * 57.3, 14, 44), ap: o.ap ?? 0.7, roll: o.roll || 0 };
    },
  };
}
// Both in profile.
export function two(a, b, o = {}) {
  let memo = null;
  return {
    fn(g, t, rig) {
      const A = g.actor(a), B = g.actor(b);
      if (!memo || memo.g !== g || t < memo.t || o.track) memo = { g, h: A.head(), k: B.head(), t };
      memo.t = t;
      const { h, k } = memo, gap = Math.max(1, dist2(h, k)), u = smooth(t / (o.dur || 8));
      const yaw = yawTo(h, k) + (o.a ?? 1.57) + (o.swing || 0) * u, d = (o.d || gap * 1.2 + 2) * (1 - (o.push ?? 0.08) * u);
      const m = mix(h, k, o.bias ?? 0.5), at = [m[0], m[1] - (o.drop ?? 0.35), m[2]];
      const pos = rig.fit(g, at, [at[0] + Math.sin(yaw) * d, at[1] + (o.up || 0), at[2] + Math.cos(yaw) * d], 0.2);
      return { pos, at, fov: o.fov || 42, ap: o.ap ?? 0.4, roll: o.roll || 0 };
    },
  };
}
// A camera that circles a point.
export const orbit = (at, r, h, a0, a1, o = {}) => ({ fn(g, t) { const u = o.linear ? clamp(t / (o.dur || 10), 0, 1) : smooth(t / (o.dur || 10)), c = Array.isArray(at) ? at : g.aim(at), a = lerp(a0, a1, u), R = lerp(r, o.r2 ?? r, u), H = lerp(h, o.h2 ?? h, u); return { pos: [c[0] + Math.sin(a) * R, c[1] + H, c[2] + Math.cos(a) * R], at: c, fov: o.fov || 50, ap: o.ap ?? 0.2, roll: o.roll || 0 }; } });
// Several shots cut in turn every `every` seconds (or at given times).
export const cuts = (list, every = 4) => ({ fn(g, t, rig) { let i = 0, t0 = 0; const len = k => (Array.isArray(every) ? every[k] ?? 1e9 : every); while (i < list.length - 1 && t >= t0 + len(i)) t0 += len(i++); const s = typeof list[i] === 'string' ? g.kit.shots[list[i]] : list[i]; return rig.authored(g, s, t - t0); } });
export const cam = (c, o) => ({ cam: c, ...o });

// ---------------------------------------------------------------- editing
const isCam = c => c && typeof c === 'object' && (c.fn || c.pos || (c.on && typeof c.on === 'string'));
// Dialogue directed line by line. Each entry: a camera, a list of commands, or [camera, ...commands].
// Cameras hold until the next one. `base` is the offset when `group` is a range.
export function talk(group, lines, o = {}) {
  const on = {};
  for (const k in lines) {
    const e = lines[k]; if (e == null) continue;
    const c = L(e).flat().filter(x => x != null).map(x => (isCam(x) ? { cam: x } : typeof x === 'string' && x[0] === '#' ? { cam: x.slice(1) } : x));
    // blocking lands before the cut; anything that takes time runs alongside
    const now = c.filter(x => typeof x === 'function' || x.place || x.face || x.pose || x.show || x.hide), cutTo = c.filter(x => x.cam), rest = c.filter(x => !now.includes(x) && !cutTo.includes(x));
    on[k] = [...now, ...cutTo, ...rest.map(x => (x && typeof x === 'object' && (x.post || x.set || x.all || x.seq || x.dur || x.move) && !x.bg ? { side: [x] } : x))];
  }
  return { say: group, on, ...o };
}

// Returns a copy of a scene in which every line of dialogue passes through fn(cmd) -> replacement or undefined.
const LISTS = new Set(['cmds', 'then', 'pre', 'all', 'seq', 'side', 'else', 'ok', 'no', 'begin', 'first', 'intro', 'ask', 'steps', 'each', 'cues', 'lost', 'end']);
const HOLDERS = new Set(['items', 'points', 'opts', 'rounds', 'traps', 'targets', 'fronts', 'foes', 'stops', 'if']);
export function edit(scene, fn) {
  const one = x => { const r = fn(x); return r === undefined ? [x] : L(r); };
  const list = v => {
    if (typeof v === 'string') { const r = fn(v); return r === undefined ? v : r; }
    if (Array.isArray(v)) return v.flatMap(x => (typeof x === 'string' ? one(x) : x?.say ? one(x) : [Array.isArray(x) ? list(x) : node(x)]));
    if (v?.say) { const r = fn(v); return r === undefined ? v : r; }
    return node(v);
  };
  const node = v => {
    if (Array.isArray(v)) return v.map(node);
    if (!v || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
    const o = { ...v };
    for (const k in v) {
      const x = v[k];
      if (k === 'lost' && typeof x === 'string') continue;
      if (k === 'each' && x && !Array.isArray(x) && typeof x === 'object') o[k] = Object.fromEntries(Object.entries(x).map(([n, c]) => [n, list(c)]));
      else if (k === 'stops' && x) o[k] = Object.fromEntries(Object.entries(x).map(([n, c]) => [n, node(c)]));
      else if (LISTS.has(k)) o[k] = list(x);
      else if (HOLDERS.has(k) && typeof x === 'object') o[k] = node(x);
    }
    return o;
  };
  return { ...scene, beats: scene.beats.map(node) };
}

// Directs dialogue wherever it occurs in a scene: { group: { 1: cam, ... } | (cmd) => replacement }.
export function direct(scene, table) {
  return edit(scene, c => {
    const key = typeof c === 'string' ? c : c.say, e = table[key];
    if (!e) return undefined;
    if (typeof e === 'function') return e(typeof c === 'string' ? { say: c } : c);
    if (Array.isArray(e)) return e;
    if (isCam(e)) return { ...(typeof c === 'string' ? {} : c), say: key, cam: e };
    const { cam: fixed, gap, free, ...lines } = e, t = talk(key, lines);
    const prev = typeof c === 'string' ? {} : c, on = { ...(prev.on || {}) };
    for (const k in t.on) on[k] = [...L(on[k]), ...t.on[k]];
    const out = { ...prev, say: key, on };
    if (fixed !== undefined) out.cam = fixed; else if (Object.keys(lines).length) delete out.cam;
    if (gap !== undefined) out.gap = gap; if (free) out.free = true;
    return out;
  });
}
// Replaces or amends beats by index.
export const beats = (scene, map) => ({ ...scene, beats: scene.beats.map((b, i) => (map[i] ? (typeof map[i] === 'function' ? map[i](b) : { ...b, ...map[i] }) : b)) });
// Amends the items of a find or watch beat by index.
export const items = (b, map) => { const k = b.points ? 'points' : 'items'; return { ...b, [k]: b[k].map((it, i) => (map[i] ? (typeof map[i] === 'function' ? map[i](it) : { ...it, ...map[i] }) : it)) }; };
// Only when played, never when skipped.
export const live = fn => g => { if (!g.fast) fn(g); };
export const later = (s, ...c) => ({ side: [s, ...c.flat()] });
// Cuts away partway through a line, unless the line has already been hurried past.
export const after = (s, ...c) => g => {
  if (g.fast) { g.runNow(c.flat()); return; }
  let t = 0, mine;
  g.tweens.push(dt => { if (mine === undefined) mine = g.cam.talk; t += dt; if (g.cam.talk !== mine) { g.runNow(c.flat()); return true; } if (t < s) return false; g.runSide(c.flat()); return true; });
};
// Turns someone at once, for use on a cut.
export const turn = (who, to) => g => { const a = g.actor(who); a.yaw = typeof to === 'number' ? to : yawTo(a.p, g.pos(to)); a.faceTo = null; };
export const mood = (who, m) => ({ mood: [who, m] });
export const upper = (who, p = null) => ({ upper: [who, p] });
export const hush = T.hushSec;
