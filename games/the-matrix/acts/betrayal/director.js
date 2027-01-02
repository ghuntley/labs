// Camera placement that keeps subjects in view in cramped rooms: candidates are scored
// against walls, furniture, bystanders and the dressing of shared sets.
import { clamp, dist, dist2, easeInOut, lerp, local, madd, mix3, norm, sub, wrap, yawTo } from '../../core/util.js';
import { CLUTTER } from './clutter.js';
import { viewFov } from '../../core/layout.js';

const LYING = /^(lie|dead|down)/;
export const isLying = a => LYING.test(a.base) || !!(a.act?.hold && /death|knockdown|collapse/.test(a.act.clip));

// Eye offsets [up, forward] from the core estimate, measured on a 1.8 m body.
const POSED = { fight_idle: [-0.16, 0.02], fight_idle_agent: [-0.05, 0.1], rifle_aim: [-0.07, 0.16], pistol_aim: [-0.04, 0.15], dual_aim: [-0.05, 0.14], choke: [-0.09, 0.38], lean_wall: [-0.07, -0.11], sit: [0.07, 0], sit_drive: [0.07, 0], sit_floor: [0.06, 0.06], meditate: [0.07, 0.04], hang: [0, -0.07] };
/** Where the head really is, allowing for poses the core estimate does not cover. */
export function eyeOf(a) {
  const k = a.height / 1.8, bend = a.data.bend;
  if (bend) return local(a.pos, a.yaw, 0, bend[0], bend[1]);
  const c = a.act?.hold && (a.act.ended || a.act.t > a.act.dur * 0.7) ? a.act.clip : '';
  if (c && !LYING.test(a.base)) {
    if (/death_front|death_knees|collapse/.test(c)) return local(a.pos, a.yaw, 0, 0.2, 0.65 * k);
    if (/death|knockdown/.test(c)) return local(a.pos, a.yaw, 0, 0.2, -0.65 * k);
    if (c === 'kneel_down') return local(a.pos, a.yaw, 0, 1.22 * k, 0.1);
  }
  if (a.base === 'dead_front') return local(a.pos, a.yaw, 0, 0.2, 0.65 * k);
  if (a.base === 'lie_chair') return local(a.pos, a.yaw, 0, (a.data.seat ?? 0.6) + 0.42 * k, -0.66 * k);
  if (a.base === 'ride') return local(a.pos, a.yaw, 0, (a.data.seat ?? 0.8) + 0.76 * k, 0.27 * k);
  if (a.base === 'kneel') return local(a.pos, a.yaw, 0, 1.25 * k, 0.12 * k);
  if (a.base === 'type' || a.base === 'operate') return local(a.pos, a.yaw, 0, a.height * 0.9, 0.15);
  const e = a.eye, o = POSED[a.base];
  return o && !a.crouch ? local(e, a.yaw, 0, o[0] * k, o[1] * k) : e;
}

const grids = {};
function grid(id) {
  if (grids[id] !== undefined) return grids[id];
  const G = CLUTTER[id]; if (!G) return (grids[id] = null);
  const m = new Uint16Array(G.n * G.n); let i = 0;
  for (const t of G.rle.split(',')) { const [n, v] = t.includes('*') ? t.split('*') : ['1', t]; const cnt = parseInt(n, 36); m.fill(parseInt(v, 36), i, i + cnt); i += cnt; }
  return (grids[id] = (x, y, z) => { const cx = Math.floor(x / G.cell) + G.n / 2, cz = Math.floor(z / G.cell) + G.n / 2, cy = Math.floor(y / G.cell); return cx < 0 || cz < 0 || cx >= G.n || cz >= G.n || cy > 15 || (cy >= 0 && (m[cz * G.n + cx] >> cy) & 1) === 1; });
}

// Visual clutter in shared sets that has no collider. Each returns true when a point is blocked.
const BLOCKS = {
  'neb-core': (p, g) => {
    const [x, y, z] = p, r = Math.hypot(x, z);
    if (r < 2.05 || y > 3.4 || Math.abs(x) > 7.1 || Math.abs(z) > 7.0 || Math.abs(x) + Math.abs(z) > 13.2) return true;
    if (Math.abs(x) < 2.1 && z < -6.1) return true;
    if (g.setDef.view && grid('neb-core')?.(x, y, z)) return true;
    if (y < 1.15) for (let i = 0; i < 7; i++) {
      const c = g.setDef.anchors['chair' + i]; if (!c) continue;
      const dx = x - c[0], dz = z - c[2], f = dx * Math.sin(c[3]) + dz * Math.cos(c[3]), l = dx * Math.cos(c[3]) - dz * Math.sin(c[3]);
      if (Math.abs(l) < 0.45 && f > -1.5 && f < 1.0 && y < (f < -0.3 ? 1.15 : 0.85)) return true;
    }
    return false;
  },
  lafayette: ([x, y, z], g) => Math.abs(x) > 4.5 || Math.abs(z) > 3.55 || y > 2.8 || (!g.btr?.bare && Math.abs(Math.abs(x) - 1.38) < 0.75 && Math.abs(z + 0.5) < 0.7 && y < 1.55) || (x < -4.2 && z > -1.8 && z < 0.8),
};
const blockOf = g => g.setDef?.camBlock || BLOCKS[g.setId];

/** Free distance from `from` along `dir`. */
export function reach(g, from, dir, max) {
  const hit = g.world.raycast(from, dir, max + 0.2, 'shot');
  let t = hit ? Math.max(0, hit.t - 0.2) : max;
  const B = blockOf(g);
  if (B) for (let s = 0.5; s < t + 0.1; s += 0.12) if (B(madd(from, dir, s), g)) { t = Math.max(0, s - 0.15); break; }
  return Math.min(t, max);
}

/** How badly bystanders block the line from camera to subject (0 = clear). */
function crowd(g, cam, at, skip) {
  let pen = 0; const d = sub(at, cam), L = Math.hypot(d[0], d[2]) || 1;
  for (const o of g.actors.values()) {
    if (!o.visible || skip.includes(o) || isLying(o)) continue;
    const e = eyeOf(o), rx = e[0] - cam[0], rz = e[2] - cam[2];
    const t = (rx * d[0] + rz * d[2]) / (L * L);
    if (t > 1.05 || t < -0.25 / L) continue;
    const off = Math.abs(rx * d[2] - rz * d[0]) / L, y = cam[1] + d[1] * clamp(t, 0, 1);
    if (y > e[1] + 0.25 || y < o.pos[1] - 0.1) continue;
    const w = 0.3 + 0.25 * (1 - clamp(t, 0, 1));
    if (off < w) pen += 2.5 * (1 - off / w) + (t < 0.3 ? 1 : 0);
  }
  return pen;
}

/** Best camera position around `at`. o: {yaw, angle, dist, up, skip, spread} */
export function place(g, at, o) {
  const { yaw = 0, angle = 0.4, dist: D = 1.5, up = 0, skip = [], spread = 1 } = o;
  let best = null, bs = Infinity;
  for (const da of [0, 0.25, -0.25, 0.5, -0.5, -2 * angle, -2 * angle - 0.3, 0.85, -0.85, 1.3, -1.3, 1.8, -1.8]) {
    const a = angle + da * spread, y = yaw + a;
    const want = [at[0] + Math.sin(y) * D, at[1] + up, at[2] + Math.cos(y) * D], v = sub(want, at), L = Math.hypot(...v), dir = norm(v);
    const t = reach(g, at, dir, L), pos = madd(at, dir, Math.max(0.35, t));
    if (g.world.floor !== null && pos[1] < g.world.floor + 0.15) pos[1] = g.world.floor + 0.15;
    const s = Math.abs(da) * 0.8 + (1 - t / L) * 5 + (t < 0.7 ? 3 : 0) + crowd(g, pos, at, skip);
    if (s < bs) { bs = s; best = { pos, k: Math.max(0.35, t) / L }; }
    if (s < 0.05) break;
  }
  return best;
}
const widen = (fov, k) => (k >= 0.98 ? fov : Math.min(68, 2 * Math.atan(Math.tan(fov * Math.PI / 360) / Math.pow(k, 0.8)) * 180 / Math.PI));

// [distance, fov, aim below the eyes, camera above the aim point]
const KINDS = { ecu: [0.9, 24, -0.02, 0], close: [1.35, 28, -0.09, 0], medium: [2.3, 34, -0.32, 0.05], full: [4.2, 40, -0.75, 0.2], wide: [7, 48, -0.6, 0.8], low: [2.0, 40, -0.2, -0.7], high: [2.6, 40, -0.4, 1.4] };

/** Width over height of the screen being played on. */
export const aspectOf = g => g.aspect || 16 / 9;
export const isTall = g => aspectOf(g) < 1.1;
const tanH = f => Math.tan(f * Math.PI / 360);
/** Tangent of half the horizontal angle actually drawn for a nominal vertical fov. */
export const halfWide = (g, fov) => { const a = aspectOf(g); return tanH(viewFov(fov, a)) * a; };
/** Nominal fov that shows at least `half` (tangent of the half angle) to each side, within reason. */
export function openTo(g, fov, half, max = 64) {
  let f = fov; const cap = Math.min(max, fov * 1.45);
  while (f < cap && halfWide(g, f) < half) f += 1;
  return Math.max(fov, f);
}
/**
 * Reframe a 16:9 composition for a narrow screen. `fit` is a width in metres to keep in view at the aim
 * point, or a list of actors and points to hold together. Wide screens get the shot unchanged.
 */
export function fitTall(g, pos, look, fov, fit) {
  if (!fit || !isTall(g)) return { look, fov };
  const D = dist(pos, look) || 1;
  if (typeof fit === 'number') return { look, fov: openTo(g, fov, fit / 2 / D) };
  const pts = fit.filter(Boolean).map(t => (Array.isArray(t) ? t.slice(0, 3) : eyeOf(t)));
  if (!pts.length) return { look, fov };
  const f = norm(sub(look, pos)), rl = Math.hypot(f[0], f[2]);
  if (rl < 0.3) return { look, fov };
  const r = [-f[2] / rl, 0, f[0] / rl];
  let lo = Infinity, hi = -Infinity;
  for (const e of pts) {
    const d = sub(e, pos), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
    if (z < 0.3) continue;
    const x = (d[0] * r[0] + d[2] * r[2]) / z, m = 0.2 / z;
    lo = Math.min(lo, x - m); hi = Math.max(hi, x + m);
  }
  if (lo > hi) return { look, fov };
  const k = (lo + hi) / 2 * D;
  return { look: [look[0] + r[0] * k, look[1], look[2] + r[2] * k], fov: openTo(g, fov, (hi - lo) / 2) };
}

/** Frame an actor. Same call shape as g.cam.frame. */
export function frame(g, subject, kind = 'medium', o = {}) {
  const a = g.actor(subject); if (!a) return g.wait(0);
  const other = o.from ? g.actor(o.from) : null, eye = eyeOf(a), side = o.side ?? 1, lying = isLying(a);
  let yaw = other && other !== a ? yawTo(eye, eyeOf(other)) : a.faceTarget != null ? (typeof a.faceTarget === 'number' ? a.faceTarget : yawTo(a.pos, a.faceTarget.pos)) : a.yaw;
  if (a.mode === 'fixed' && !lying) yaw = a.yaw + clamp(wrap(yaw - a.yaw), -0.8, 0.8);
  if (lying) yaw = a.yaw + 0.5 * side;
  const k = clamp(a.height / 1.8, 0.75, 1.05);
  let pos, look, fov;
  const pair = other && other !== a && !lying && !isLying(other);
  if (kind === 'ots' && pair) {
    const oe = eyeOf(other), y2 = yawTo(oe, eye), gap = dist2(oe, eye);
    look = [eye[0], eye[1] - 0.1, eye[2]];
    for (const s of o.strict ? [side] : [side, -side]) {
      const want = local(oe, y2, 0.55 * s, 0.04, -0.9 - Math.max(0, 1.1 - gap)), v = sub(want, look), L = Math.hypot(...v), dir = norm(v);
      const t = reach(g, look, dir, L), p = madd(look, dir, t);
      if (t > gap + 0.55 && crowd(g, p, look, [a, other]) < 0.5) { pos = p; fov = clamp(2 * Math.atan(0.4 / t) * 180 / Math.PI, 20, 44); break; }
    }
    if (!pos) kind = 'close';
  } else if (kind === 'two' && pair) {
    const oe = eyeOf(other), mid = mix3(eye, oe, 0.5), gap = dist2(eye, oe);
    look = [mid[0], mid[1] - 0.25, mid[2]];
    // A narrow screen stacks the pair in depth.
    const tall = isTall(g), D = clamp(gap * 1.3 + 0.8, 2.2, 5), r = place(g, look, { yaw: yawTo(eye, oe), angle: (tall ? 0.7 : 1.45) * side, dist: D, up: 0.1, skip: [a, other] });
    pos = r.pos; fov = widen(40, r.k);
    if (tall) ({ look, fov } = fitTall(g, pos, look, fov, [a, other]));
  } else if (kind === 'ots' || kind === 'two') kind = 'medium';
  if (!pos) {
    const [D, f, dy, u] = KINDS[kind] || KINDS.medium;
    look = [eye[0], eye[1] + (lying ? 0 : dy * k), eye[2]];
    const ang = o.angle ?? (kind === 'ecu' ? 0.25 : kind === 'close' ? 0.4 : 0.5) * side;
    const r = place(g, look, { yaw, angle: ang, dist: D * k * (o.zoom ?? 1), up: lying ? D * 0.7 : (o.up ?? u), skip: [a] });
    pos = r.pos; fov = widen(o.fov ?? f, r.k);
  }
  return g.cam.shot({ subject: a, light: o.light, pos, look, fov, roll: o.roll || 0, dur: o.dur || 6, blend: o.blend, linear: true, track: o.track, aperture: o.aperture ?? (kind === 'wide' || kind === 'full' ? 0.2 : kind === 'medium' ? 0.45 : 0.6), to: { pos: mix3(pos, look, o.push ?? 0.07) } });
}

/** Vertical fov in degrees of a lens of `mm` on a 36 mm wide gate. */
export const lens = mm => 2 * Math.atan(10.125 / mm) * 180 / Math.PI;
/** Share of the frame height left between the letterbox bars. */
export const GATE = 0.79;
// Height in metres of what the letterboxed frame holds, and where the eyes sit in it (-1 bottom, 1 top).
const SIZES = { ecu: [0.2, 0.12], cu: [0.32, 0.25], mcu: [0.48, 0.32], ms: [0.8, 0.42], mls: [1.25, 0.5], fs: [2.1, 0.62], ws: [3.6, 0.45] };

/**
 * Compose a shot the way a camera crew would: a lens, a shot size and a place in the frame.
 *   size   ecu cu mcu ms mls fs ws, or the height in metres held between the bars
 *   mm     focal length (default 65 for close work, 40 wider); the camera stands wherever that lens needs
 *   ang    swing around the subject from its facing, radians (+ puts the camera on the subject's left); `from` measures it
 *          from the line to another actor; `yaw` gives the world direction from subject to camera
 *   x, y   where the eyes sit in the frame, -1..1 (x right, y up). By default they leave room to look into.
 *   el     camera height above the eyes in metres
 *   over   an actor whose shoulder crosses the foreground; `ang` then only gives the side and `edge` how far in it sits
 *   push   share of the distance travelled in; `slide` metres travelled sideways; `rise` metres up
 *   max    furthest the camera may stand; `free` skips the search for a clear position
 * `cover` cuts to it; `compose` returns the numbers without cutting.
 */
export function compose(g, subject, o = {}) {
  const a = Array.isArray(subject) ? null : g.actor(subject);
  const eye = a ? eyeOf(a) : subject.slice(0, 3), at = o.at || eye;
  const lying = a && isLying(a), k = a ? clamp(a.height / 1.8, 0.72, 1.05) : 1;
  const [H0, y0] = typeof o.size === 'number' ? [o.size, a ? 0.3 : 0] : SIZES[o.size || 'mcu'] || SIZES.mcu;
  const H = H0 * (typeof o.size === 'number' ? 1 : k), mm = o.mm || (H < 0.6 ? 65 : H < 1.5 ? 50 : 35);
  let fov = lens(mm), D = H / GATE / 2 / tanH(fov);
  if (o.max && D > o.max) { fov = 2 * Math.atan(tanH(fov) * D / o.max) * 180 / Math.PI; D = o.max; }
  const other = o.from ? g.actor(o.from) : o.over ? g.actor(o.over) : null, over = o.over ? g.actor(o.over) : null;
  let face = a ? (a.faceTarget != null && a.mode !== 'fixed' ? (typeof a.faceTarget === 'number' ? a.faceTarget : yawTo(a.pos, a.faceTarget.pos)) : a.yaw) : 0;
  if (a && other && other !== a) { const t = yawTo(eye, eyeOf(other)); face = a.mode === 'fixed' && !lying ? a.yaw + clamp(wrap(t - a.yaw), -0.9, 0.9) : t; }
  let yaw = o.yaw ?? face + (o.ang ?? 0.35), el = o.el ?? (lying ? D * 0.6 : 0);
  let pos;
  if (over && over !== a && o.yaw === undefined && !isLying(over)) {
    // Stand behind the other actor so that their head and shoulder fill one edge of the frame.
    const oe = eyeOf(over), gap = dist2(oe, at), back = Math.max(gap + 0.7, Math.min(D, gap + 1.6)), s = Math.sign(o.ang ?? 1) || 1;
    fov = 2 * Math.atan(H / GATE / 2 / back) * 180 / Math.PI; D = back;
    const off = (o.edge ?? 0.85) * tanH(fov) * 16 / 9 * (back - gap) + 0.12;
    yaw = yawTo(at, oe) + s * Math.asin(clamp(off / gap, 0, 0.9)); el = o.el ?? (oe[1] - at[1]) * (back / gap) * 0.8;
  }
  if (o.free) pos = [at[0] + Math.sin(yaw) * D, at[1] + el, at[2] + Math.cos(yaw) * D];
  else {
    const r = place(g, at, { yaw, angle: 0, dist: D, up: el, skip: [a, over, ...(o.skip || [])].filter(Boolean), spread: o.spread ?? 0.6 });
    pos = r.pos; if (r.k < 0.98) fov = Math.min(70, 2 * Math.atan(tanH(fov) / r.k) * 180 / Math.PI);
  }
  const tall = isTall(g), d = dist(pos, at), f = norm(sub(at, pos)), rl = Math.hypot(f[0], f[2]) || 1, r = [-f[2] / rl, 0, f[0] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  // Room in front of the face: a subject looking screen right sits left of centre.
  const gaze = a && !lying ? Math.sin(face) * r[0] + Math.cos(face) * r[2] : 0;
  let x = o.x ?? -clamp(gaze, -1, 1) * 0.4, y = o.y ?? (lying ? 0 : y0);
  const th = tanH(fov) * d, tw = halfWide(g, fov) * d, gate = tall ? tanH(viewFov(fov, aspectOf(g))) * d : th * GATE;
  if (tall) { x *= 0.3; y *= 0.6; }
  const look = [0, 1, 2].map(i => at[i] - r[i] * x * tw - u[i] * y * gate);
  const move = [0, 1, 2].map(i => f[i] * d * (o.push ?? 0.05) + r[i] * (o.slide || 0) + (i === 1 ? o.rise || 0 : 0));
  const still = !o.slide && !o.rise;
  const to = { pos: pos.map((v, i) => v + move[i]), look: still ? look : look.map((v, i) => v + (o.hold ? 0 : r[i] * (o.slide || 0) + (i === 1 ? o.rise || 0 : 0))) };
  return { pos, look, fov, to, focus: d, subject: a || undefined, aperture: o.aperture ?? (H < 0.4 ? 0.7 : H < 1 ? 0.55 : H < 2 ? 0.35 : 0.2) };
}
export function cover(g, subject, o = {}) {
  const c = compose(g, subject, o);
  return g.cam.shot({ ...c, roll: o.roll || 0, dur: o.dur || 6, blend: o.blend, linear: !o.ease, ease: o.ease === true ? easeInOut : o.ease, track: o.track, light: o.light, ...(o.still ? { to: undefined } : {}) });
}

/** A hand-placed shot nudged clear of walls and bystanders. */
export function settle(g, pos, look, o = {}) {
  const L = Array.isArray(look) ? look.slice(0, 3) : g.cam.pt(look), v = sub(pos, L), D = Math.hypot(v[0], v[2]);
  const skip = o.skip || [...g.actors.values()].filter(a => dist(eyeOf(a), L) < 0.6 || dist(a.chest, L) < 0.5);
  const r = place(g, L, { yaw: Math.atan2(v[0], v[2]), angle: 0, dist: Math.max(0.2, D), up: v[1], skip, spread: o.spread ?? 0.8 });
  return { pos: r.pos, look: L, fov: widen(o.fov || 40, r.k) };
}

/** Slow arc around an actor's head, trimmed to the sweep that stays clear. Angles are relative to `yaw` (default: facing). */
export function arc(g, a, o = {}) {
  const e = eyeOf(a), look = [e[0], e[1] + (o.dy ?? -0.12), e[2]], yaw = o.yaw ?? a.yaw, R = o.radius ?? 1.5, h = o.up ?? 0, skip = [a, ...(o.skip || [])];
  const at = (an, r = R) => [look[0] + Math.sin(yaw + an) * r, look[1] + h, look[2] + Math.cos(yaw + an) * r];
  const free = an => { const v = sub(at(an), look), L = Math.hypot(...v); return reach(g, look, norm(v), L) / L; };
  let a0 = o.from ?? -0.5, a1 = o.to ?? 0.5, best = null;
  for (const m of [1, -1]) for (const sh of [0, 0.4, -0.4, 0.8, -0.8]) {
    const b0 = a0 * m + sh, b1 = a1 * m + sh; let k = 1, pen = 0;
    for (let i = 0; i <= 4; i++) { const an = lerp(b0, b1, i / 4); k = Math.min(k, free(an)); pen += crowd(g, at(an), look, skip) / 3; }
    const s = (1 - k) * 6 + pen + Math.abs(sh) * 0.5 + (m < 0 ? 0.2 : 0);
    if (!best || s < best.s) best = { s, b0, b1, k };
  }
  const r = Math.max(0.6, R * best.k), path = [0, 1, 2, 3, 4].map(i => at(lerp(best.b0, best.b1, i / 4), r));
  return g.cam.shot({ subject: a, light: o.light, pos: path[0], path, look, fov: widen(o.fov ?? 36, r / R), dur: o.dur || 6, ease: easeInOut, aperture: o.aperture ?? 0.5 });
}

/** Let a line that was started in the background finish. Callers resume one per step, in order. */
export async function heard(g) {
  for (let n = 0; n < 4 && g.line && !g.skipping; n++) await g.task((dt, rdt, t) => {
    if (g.skipping || t.t > 20) return true;
    if (g.line || g.btrHeard === g.realTime) return false;
    g.btrHeard = g.realTime; return true;
  }, { real: true, kind: 'until' });
}
/** Speak lines with coverage from this director. */
export async function talk(g, ids, o = {}) {
  if (typeof ids === 'string') ids = Object.keys(g.lines).filter(k => k.startsWith(ids + '.'));
  const who = id => { const l = g.lines[id]; return l && !l.vo ? g.speaker(l, {}) : null; };
  const cast = [...new Set(ids.filter(i => typeof i === 'string').map(who).filter(Boolean))];
  const kinds = o.kinds || ['ots', 'close', 'medium', 'ots', 'close'];
  let n = 0, prev = null;
  for (const id of ids) {
    if (typeof id === 'function') { await id(g); continue; }
    if (typeof id === 'number') { await g.wait(g.quick ? Math.min(id, 0.3) : id); continue; }
    const l = g.lineDef(id), a = who(id);
    let other = (l.to && g.actor(l.to)) || (o.with && g.actor(o.with)) || (prev && prev !== a ? prev : null) || cast.find(c => c !== a) || (a !== g.player ? g.player : null);
    if (other === a) other = cast.find(c => c !== a) || null;
    if (a && other) { a.look(other); other.look(a); }
    const side = (o.side ?? 1) * (cast.indexOf(a) % 2 ? -1 : 1), dur = g.lineDur(l) + 0.5, pick = o.cover?.[id] ?? o.cover?.[a?.id];
    // o.cover maps a line or speaker to options for `cover`, a list of them taken in turn, or a function.
    const c = Array.isArray(pick) ? pick[n % pick.length] : pick;
    if (a && g.cine) {
      if (typeof c === 'function') c(g, a, other, { side, dur, id });
      else if (c !== false && c) cover(g, a, { from: other, dur, ...c, ang: (c.ang ?? 0.35) * side });
      else if (c !== false) frame(g, a, l.cam || kinds[n % kinds.length], { from: other, side, dur });
    }
    n++;
    if (g.line) await heard(g);
    await g.say(id, { gap: g.quick ? 0 : 0.2 });
    if (a) prev = a;
  }
  for (const c of cast) c.look(null);
}
