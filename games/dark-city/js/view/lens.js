// Framing the way a camera crew does: choose how much of a person fills the frame, the lens,
// and where in the frame the eyes sit. The distance and aim follow from that.
//   cam(single('emma', 'mcu', { ang: 0.5, x: -0.3 }))
//   cam(over('john', 'emma', 'cu'))
//   cam(pair('john', 'emma'))
// Numbers given as [from, to] travel over `dur` seconds.
import { F } from '../core/feel.js';
import { clamp, lerp, smooth, wrap, damp, dist3, yawTo } from '../core/util.js';

// size: [metres of frame height at the subject, lens in mm, height of the eyes in the frame (-1..1), aperture]
export const SIZES = {
  ecu: [0.2, 100, 0.1, 1],     // eyes and mouth
  cu: [0.34, 85, 0.22, 0.9],   // the face
  mcu: [0.5, 65, 0.3, 0.75],   // head and shoulders
  ms: [0.85, 50, 0.42, 0.55],  // waist up
  mls: [1.3, 40, 0.5, 0.4],    // knees up
  fs: [2.3, 32, 0.55, 0.25],   // the whole figure
  ws: [4.5, 28, 0.3, 0.1],     // the figure in its place
};

// Vertical field of view in degrees for a lens on a 24 mm tall gate.
export const fovOf = mm => 2 * Math.atan(12 / mm) * 180 / Math.PI;
const tanOf = fov => Math.tan(fov * Math.PI / 360);
const val = (v, u, d) => (v === undefined ? d : Array.isArray(v) ? lerp(v[0], v[1], u) : v);
const actorOf = (g, id) => (id === 'me' ? g.me : typeof id === 'string' ? g.actors.get(id) || null : id?.p ? id : null);
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// Where someone's eyes really are, when there is a view to ask.
export const eyesOf = (a, rig) => rig?.eyes?.(a) || a.face();
const pointOf = (g, r, rig) => { if (Array.isArray(r)) return r; const a = actorOf(g, r); return a ? eyesOf(a, rig) : g.aim(r); };
const sizeOf = s => (typeof s === 'number' ? [s, s < 0.4 ? 85 : s < 0.7 ? 65 : s < 1.2 ? 50 : 35, s < 0.4 ? 0.2 : s < 1 ? 0.36 : 0.5, s < 0.6 ? 0.8 : s < 1.2 ? 0.5 : 0.25] : SIZES[s] || SIZES.mcu);
// Share of the frame height left between the bars.
const open = rig => (rig && rig.aspect > 1 ? 1 - F.lensBars : 1);

// Aims a camera at `pos` so that `p` lands at (x, y) in the frame, both -1..1.
export function aimFor(pos, p, fov, x = 0, y = 0, aspect = 16 / 9, vis = 1) {
  const f = norm([p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]]), d = dist3(pos, p), t = tanOf(fov);
  let r = cross(f, [0, 1, 0]); if (Math.hypot(...r) < 1e-4) r = [1, 0, 0]; r = norm(r);
  const u = cross(r, f), sx = x * t * aspect, sy = y * t * vis;
  const n = norm([f[0] - r[0] * sx - u[0] * sy, f[1] - r[1] * sx - u[1] * sy, f[2] - r[2] * sx - u[2] * sy]);
  return [pos[0] + n[0] * d, pos[1] + n[1] * d, pos[2] + n[2] * d];
}

// How much other bodies stand in the way between a subject and a camera.
function blocked(g, skip, h, pos) {
  let pen = 0; const dx = pos[0] - h[0], dz = pos[2] - h[2], l2 = dx * dx + dz * dz || 1;
  for (const q of g.actors.values()) {
    if (!q.show || skip.includes(q) || /^lie/.test(q.pose || '')) continue;
    const t = ((q.p[0] - h[0]) * dx + (q.p[2] - h[2]) * dz) / l2; if (t < 0.05 || t > 1.2) continue;
    const d = Math.hypot(q.p[0] - h[0] - dx * t, q.p[2] - h[2] - dz * t), y = h[1] + (pos[1] - h[1]) * t;
    if (d < 0.4 && y < q.face()[1] + 0.2) pen += 1.3 - d / 0.4;
  }
  return pen;
}
const around = (h, yaw, d, el) => [h[0] + Math.sin(yaw) * d * Math.cos(el), h[1] + Math.sin(el) * d, h[2] + Math.cos(yaw) * d * Math.cos(el)];
const room = (g, h, pos, pad = 0.15) => { const d = dist3(h, pos), n = norm([pos[0] - h[0], pos[1] - h[1], pos[2] - h[2]]); return Math.min(d, Math.max(0.25, g.world.ray(h, n, d + pad, 'cam') - pad)); };

// The heading nearest the one wanted that has room and a clear view.
function clearest(g, skip, h, yaw, d, el, tries = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2]) {
  let best = yaw, bs = 1e9;
  for (const o of tries) {
    const p = around(h, yaw + o, d, el), s = (1 - room(g, h, p) / d) * 2.5 + blocked(g, skip, h, p) + Math.abs(o) * 0.35;
    if (s < bs) { bs = s; best = yaw + o; }
    if (s < 0.15) break;
  }
  return best;
}

// Keeps the framing when a wall pushes the camera in, by widening the lens.
function place(g, h, yaw, el, span, fov, fit, vis) {
  const want = span / vis / (2 * tanOf(fov));
  let pos = around(h, yaw, want, el);
  if (fit) { const r = room(g, h, pos); if (r < want - 1e-3) { pos = around(h, yaw, r, el); fov = Math.min(75, 2 * Math.atan(span / vis / (2 * r)) * 180 / Math.PI); } }
  return { pos, fov };
}

function breathe(pos, t, k, rig, d) {
  const m = (rig?.comfort?.motion ?? 1) * k * F.lensDriftM * Math.min(2, 0.5 + d * 0.5);
  if (m <= 0) return pos;
  return [pos[0] + (Math.sin(t * 0.71) + 0.4 * Math.sin(t * 1.93 + 1)) * m, pos[1] + (Math.sin(t * 0.93 + 2) + 0.4 * Math.sin(t * 2.3)) * m * 0.7, pos[2] + Math.sin(t * 0.57 + 4) * m];
}

function make(o, solve, frame) {
  let st = null;
  const dur = o.dur || 8;
  return {
    dur, light: o.light, subject: o.subject, lens: true, blend: o.blend,
    fn(g, t, rig) {
      if (!st || st.g !== g || st.n !== g.sceneN || t < st.t) st = { g, n: g.sceneN, t, ...solve(g, rig) };
      const dt = Math.max(0, t - st.t); st.t = t;
      const u = o.linear ? clamp(t / dur, 0, 1) : smooth(t / dur);
      const v = frame(g, st, u, t, dt, rig);
      const m = rig?.comfort?.motion ?? 1;
      return { ...v, roll: val(o.roll, u, 0) * (0.3 + 0.7 * m), focus: v.focus ?? dist3(v.pos, v.on || v.at) };
    },
  };
}
// Follows a head lazily, as an operator would, ignoring small movements.
function follow(st, key, now, dt, k) {
  const c = st[key];
  if (!c || dist3(c, now) > 1.5) return (st[key] = now.slice());
  for (let i = 0; i < 3; i++) c[i] = damp(c[i], now[i], k, dt);
  return c;
}
const heading = (g, a, o, rig) => {
  if (o.abs !== undefined) return o.abs;
  const to = o.from !== undefined ? pointOf(g, o.from, rig) : null;
  return to ? yawTo(a.p, to) : a.faceTo ?? a.yaw;
};

// One person. o: ang (radians off the way they face; + toward their left), abs, from (measure ang off the line to someone),
// mm, x, y (where the eyes sit, -1..1), el (radians above eye level), push (share of the span closed over dur), orbit,
// drift, ap, roll, dur, track (keep the angle as they turn), fit: false, exact (never look for a clearer angle), light.
export function single(who, size = 'mcu', o = {}) {
  const [span0, mm0, y0, ap0] = sizeOf(size);
  return make({ subject: typeof who === 'string' ? who : undefined, ...o }, (g, rig) => {
    const a = actorOf(g, who), h = pointOf(g, who, rig), k = a ? clamp(a.h / 1.78, 0.7, 1.1) : 1;
    const fov = fovOf(val(o.mm, 0, mm0)), d = span0 * k / open(rig) / (2 * tanOf(fov));
    let yaw = (a ? heading(g, a, o, rig) : o.abs ?? 0) + val(o.ang, 0, 0.45);
    const want = yaw;
    if (!o.exact && o.fit !== false) yaw = clearest(g, [a], h, yaw, d, val(o.el, 0, 0));
    return { a, k, yaw, off: yaw - want };
  }, (g, st, u, t, dt, rig) => {
    const a = st.a, vis = open(rig), asp = rig?.aspect || 16 / 9;
    const h = follow(st, 'h', pointOf(g, a || who, rig), dt, o.track ? 6 : F.lensFollow);
    let yaw = st.yaw + (Array.isArray(o.ang) ? val(o.ang, u, 0) - o.ang[0] : 0) + (o.orbit || 0) * u;
    if (o.track && a) yaw = st.yaw = damp(st.yaw, st.yaw + wrap(heading(g, a, o, rig) + val(o.ang, u, 0.45) + st.off - st.yaw), 2, dt);
    const span = span0 * st.k * (1 - (o.push ?? 0.06) * u);
    const { pos, fov } = place(g, h, yaw, val(o.el, 0, 0), span, fovOf(val(o.mm, u, mm0)), o.fit !== false, vis);
    // leave room on the side the face looks toward
    const rel = a ? wrap(yaw - (a.faceTo ?? a.yaw)) : 0;
    const x = val(o.x, u, clamp(Math.sin(rel) * 0.55, -0.36, 0.36)) * (asp < 1 ? 0.4 : 1);
    const p = breathe(pos, t, o.drift ?? 1, rig, dist3(pos, h));
    return { pos: p, at: aimFor(p, h, fov, x, val(o.y, u, y0), asp, vis), fov, ap: o.ap ?? ap0, on: h };
  });
}

// Over the shoulder of `by` onto `who`. o: side (1 or -1), edge (how far out the shoulder sits), plus those of single.
export function over(who, by, size = 'mcu', o = {}) {
  const [span0, mm0, y0, ap0] = sizeOf(size);
  const spot = (h, k, side, back, off) => { const yaw = yawTo(h, k); return [k[0] + Math.sin(yaw) * back + Math.cos(yaw) * side * off, k[1] + (o.up ?? 0.02), k[2] + Math.cos(yaw) * back - Math.sin(yaw) * side * off]; };
  const solveAt = (h, k, side, vis, asp, u = 0) => {
    const D = Math.max(0.6, dist3(h, k)), span = span0 * (1 - (o.push ?? 0.05) * u), back = o.back ?? 0.7;
    const fov = o.mm ? fovOf(val(o.mm, u, mm0)) : clamp(2 * Math.atan(span / vis / (2 * (D + back))) * 180 / Math.PI, 12, 50);
    // the near head sits at the edge of the frame
    const off = o.off ?? (0.16 + back * tanOf(fov) * asp * (o.edge ?? 0.75));
    return { pos: spot(h, k, side, back, off), fov };
  };
  return make({ subject: who, ...o }, (g, rig) => {
    const h = pointOf(g, who, rig), k = pointOf(g, by, rig), vis = open(rig), asp = rig?.aspect || 16 / 9;
    let side = o.side ?? rig?.side ?? 1, bs = 1e9;
    for (const s of o.side ? [o.side] : [side, -side]) { const { pos } = solveAt(h, k, s, vis, asp), pen = dist3(h, pos) - room(g, h, pos) + (s === side ? 0 : 0.2); if (pen < bs) { bs = pen; side = s; } }
    return { side };
  }, (g, st, u, t, dt, rig) => {
    const vis = open(rig), asp = rig?.aspect || 16 / 9;
    const h = follow(st, 'h', pointOf(g, who, rig), dt, F.lensFollow), k = follow(st, 'k', pointOf(g, by, rig), dt, F.lensFollow);
    let { pos, fov } = solveAt(h, k, st.side, vis, asp, u);
    if (o.fit !== false) { const d = dist3(h, pos), r = room(g, h, pos); if (r < d) { pos = mix(h, pos, r / d); fov = Math.min(70, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * d / r) * 180 / Math.PI); } }
    const p = breathe(pos, t, o.drift ?? 0.7, rig, dist3(pos, h));
    // with `side` 1 the near shoulder fills the left of the frame
    return { pos: p, at: aimFor(p, h, fov, val(o.x, u, st.side * 0.3) * (asp < 1 ? 0.4 : 1), val(o.y, u, y0), asp, vis), fov, ap: o.ap ?? Math.max(ap0, 0.7), on: h };
  });
}

// Two people together. o: side, ang (swing off square), favour (0..1 toward the second), margin.
export function pair(one, two, size = 'ms', o = {}) {
  const [span0, mm0, y0, ap0] = sizeOf(size);
  const spanFor = (h, k, asp, vis) => Math.max(span0, (dist3(h, k) + (o.margin ?? 1.1)) / asp * vis);
  return make({ subject: one, ...o }, (g, rig) => {
    const h = pointOf(g, one, rig), k = pointOf(g, two, rig), m = mix(h, k, 0.5), vis = open(rig), asp = rig?.aspect || 16 / 9;
    const d = spanFor(h, k, asp, vis) / vis / (2 * tanOf(fovOf(val(o.mm, 0, mm0))));
    const base = o.abs ?? yawTo(h, k) + (o.side ?? rig?.side ?? 1) * Math.PI / 2;
    const yaw = o.exact ? base + (o.ang || 0) : clearest(g, [actorOf(g, one), actorOf(g, two)], m, base + (o.ang || 0), d, val(o.el, 0, 0), o.side ? [0, 0.3, -0.3, 0.6, -0.6] : [0, 0.3, -0.3, Math.PI, Math.PI + 0.3, Math.PI - 0.3, 0.7, -0.7]);
    return { yaw };
  }, (g, st, u, t, dt, rig) => {
    const vis = open(rig), asp = rig?.aspect || 16 / 9;
    const h = follow(st, 'h', pointOf(g, one, rig), dt, F.lensFollow), k = follow(st, 'k', pointOf(g, two, rig), dt, F.lensFollow), m = mix(h, k, val(o.favour, u, 0.5));
    const { pos, fov } = place(g, m, st.yaw + (o.orbit || 0) * u, val(o.el, 0, 0), spanFor(h, k, asp, vis) * (1 - (o.push ?? 0.05) * u), fovOf(val(o.mm, u, mm0)), o.fit !== false, vis);
    const p = breathe(pos, t, o.drift ?? 1, rig, dist3(pos, m));
    return { pos: p, at: aimFor(p, m, fov, val(o.x, u, 0), val(o.y, u, y0), asp, vis), fov, ap: o.ap ?? ap0, on: m };
  });
}

// A planted camera that holds someone at a chosen place in the frame. o: to, mm, x, y, size (picks the lens to fit).
export function planted(pos, who, o = {}) {
  return make({ subject: typeof who === 'string' ? who : undefined, ...o }, () => ({}), (g, st, u, t, dt, rig) => {
    const vis = open(rig), asp = rig?.aspect || 16 / 9, h = follow(st, 'h', pointOf(g, who, rig), dt, o.follow ?? 4);
    const p0 = o.to ? mix(pos, o.to, u) : pos, d = dist3(p0, h);
    const fov = o.size ? clamp(2 * Math.atan(sizeOf(o.size)[0] / vis / (2 * d)) * 180 / Math.PI, 10, 70) : fovOf(val(o.mm, u, 40));
    const p = breathe(p0, t, o.drift ?? 0.6, rig, d);
    return { pos: p, at: aimFor(p, h, fov, val(o.x, u, 0), val(o.y, u, o.size ? sizeOf(o.size)[2] : 0.25), asp, vis), fov, ap: o.ap ?? 0.4, on: h };
  });
}

// ---------------------------------------------------------------- closer coverage
// Many staged conversations play in loose medium shots. This draws the lens in on a single face,
// leaving the camera where it was put, so that nothing new can come between.
const NEAR = /^(grief|tender|fear|menace|pleading|whisper|sad|guilty|wistful|pain|weary|cold|solemn|eerie|bitter|defiant)$/;
const BUSY = /^(lie|recline|float|hover|hang|swim|carry|carried|embrace|kiss|grapple|hostage|play|sing|row|climb|sitDrive|work|sweep|write|read|examine|holdUp|caged|sitBath|dance)/;
const BUSIER = /^(command|tune)/;
// Gestures that belong in the frame: these are drawn in only as far as the hands.
const GESTURE = /^(aim|handsUp)/;
const RIDES = /^(sit|sitWheelchair|sitTable|idle|listen|talk|nervous|armsCrossed)/;

const CARRIED = /^(phone|cane|suitcase|doctorBag|cigarette|umbrella|briefcase)$/;
const BULKY = /^(accordion|oar|broom|map|shotgun|teddy)$/;
// Things meant to be looked at, which must stay in the frame. Others may hang below it.
const SHOWN = /^(photo|postcard|card|key)$/;
const HATS = /^(bumstead|hand|wall|quick|stranger\d?|cop\d?|cabbie|newsvendor)$/;

function project(pos, at, fov, asp, p) {
  const f = norm([at[0] - pos[0], at[1] - pos[1], at[2] - pos[2]]);
  let r = cross(f, [0, 1, 0]); if (Math.hypot(...r) < 1e-4) return null; r = norm(r);
  const u = cross(r, f), d = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (z < 0.1) return null;
  const t = tanOf(fov);
  return { x: (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * asp), y: (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t), z };
}

// The way a head will face once it has turned toward what it looks at.
function gaze(a, h) {
  const y = a.faceTo ?? a.yaw; if (!a.look) return y;
  const d = wrap(yawTo(h, a.look) - y);
  return Math.abs(d) < 2 ? y + clamp(d, -1.1, 1.1) * 0.8 : y;
}
const posed = (a, re) => re.test(a.pose || '') || re.test(a.overlay || '');
const busy = a => a.tuning || posed(a, BUSY) || posed(a, BUSIER) || (a.ride && a.pose && !RIDES.test(a.pose));
const gesturing = a => posed(a, GESTURE);
const holds = a => !!a.held && !CARRIED.test(a.held);

export class Closer {
  constructor() { this.key = null; this.plan = null; this.n = 0; }

  decide(g, v, rig, asp) {
    const T = g.cam.talk, ln = g.line;
    if (!T || !ln || ln.over || g.vision || g.choice || v.keep || g.scene.keepFrames) return null;
    const vis = asp > 1 ? 1 - F.lensBars : 1;
    // the face nearest the middle of the frame, favouring whoever speaks
    let best = null; const seen = [];
    for (const a of g.actors.values()) {
      if (!a.show || a.ghost) continue;
      const h = eyesOf(a, rig), q = project(v.pos, v.at, v.fov, asp, h);
      if (!q || Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1.05) continue;
      const to = yawTo(h, v.pos), rel = wrap(to - gaze(a, h)), body = wrap(to - (a.faceTo ?? a.yaw)), back = Math.abs(rel) > 1.8;
      const e = { a, h, q, rel, body, back, s: Math.hypot(q.x, q.y * 0.7) - (a === ln.a ? 0.5 : 0) }; seen.push(e);
      if (!back && (!best || e.s < best.s)) best = e;
    }
    if (!best || Math.abs(best.q.x) > 0.7 || Math.abs(best.q.y) > 0.75) return null;
    const { a, h, q, rel } = best;
    if (a.speed > 0.3 || a.route || a.asleep || a.fly || busy(a)) return null;
    if (Math.abs(rel) > 1.6 || Math.abs(best.body) > 1.75 || /cage/.test(a.model) || BULKY.test(a.held || '') || (a.ride && rig?.cab?.(a))) return null;
    if (v.focus && Math.abs(v.focus - q.z) > Math.max(0.8, q.z * 0.4)) return null;
    const k = clamp(a.h / 1.78, 0.7, 1.1), span = 2 * q.z * tanOf(v.fov) * vis / k;
    if (span < F.closeFromM || span > F.closeToM) return null;
    // anyone else sharing the frame at a like distance makes this a two-shot; a face in front of the subject rules it out
    for (const e of seen) if (e !== best && Math.abs(e.q.x) < 0.95 && (e.q.z > q.z * 0.75 ? e.q.z < q.z * 1.6 : !e.back)) return null;
    const mood = ln.l.mood, near = NEAR.test(mood);
    const hat = (rig?.hat?.(a) ?? HATS.test(a.model)) ? 1.15 : 1;
    // what is held or gestured with belongs in the frame
    let hands = 0; const gest = gesturing(a);
    if (gest || holds(a)) {
      const hand = rig?.hand?.(a), below = hand ? (h[1] - hand[1]) / k : 0.4, fit = (below + 0.14) / 0.7;
      if (gest) hands = Math.max(F.closeGestureM, fit);
      else if (fit <= F.closeHeldM) hands = Math.max(0.55, fit);
      else if (SHOWN.test(a.held)) return null;
      else hands = 0.72;
    }
    const n = this.n++;
    if (!near && n % 4 === 3) { this.skip = true; return null; } // now and then keep the wider view
    const side = Math.abs(rel) > 1.2 ? 1.12 : 1;
    const want = Math.max(hands, (near ? F.closeNearM : F.closeMidM) * hat * side, span * (near ? F.closeNearK : F.closeMidK));
    if (want > span * 0.9) return null;
    const zoom = want / span;
    const lead = clamp(Math.sin(rel) * 0.45, -0.3, 0.3);
    const y = (want < 0.5 ? 0.24 : want < 0.7 ? 0.32 : 0.4) - (hat > 1 ? 0.12 : 0);
    return { a, zoom, x: clamp(lerp(q.x, lead, 0.6), -0.34, 0.34), y, h: h.slice(), p0: a.p.slice(), c0: v.pos.slice(), ride: a.ride, hands, w: 1 };
  }

  apply(g, v, key, rig, dt, asp) {
    if (!F.closeOn || asp < 1.3) return v;
    // a cut inside one scripted shot shows as a jump of the camera
    const L = this.last, jump = L && (dist3(L.pos, v.pos) > 0.6 || Math.abs(L.fov - v.fov) > 6 || dist3(L.at, v.at) > 1.2);
    this.last = { pos: v.pos, at: v.at, fov: v.fov };
    if (key !== this.key || jump) { this.key = key; this.age = 0; this.skip = false; this.plan = this.decide(g, v, rig, asp); this.open = !this.plan && !this.skip; this.cut = !!jump; }
    else {
      this.cut = false; this.age += dt;
      // speech often begins, or the subject settles, a moment after the cut
      if (this.open && g.line) { if (this.age < 0.25) { this.plan = this.decide(g, v, rig, asp); this.cut = !!this.plan; this.open = !this.plan && !this.skip; } else this.open = false; }
    }
    const P = this.plan; if (!P) return v;
    // when the subject walks off or the body takes over, ease back out to the staged frame
    const moved = P.ride ? dist3([0, 1, 2].map(i => P.a.p[i] - P.p0[i]), [0, 1, 2].map(i => v.pos[i] - P.c0[i])) : dist3(P.a.p, P.p0);
    if (moved > 0.5 || P.a.ride !== P.ride || busy(P.a) || (!P.hands && (gesturing(P.a) || holds(P.a))) || g.vision) P.out = true;
    if (P.out) { P.w = Math.max(0, P.w - dt / F.closeOutSec); if (!P.w) { this.plan = null; return v; } }
    // a rider travels with the camera; only the head's own movement is followed lazily
    if (P.ride) { for (let i = 0; i < 3; i++) { const d = P.a.p[i] - P.p0[i]; P.h[i] += d; P.p0[i] += d; P.c0[i] += d; } }
    const now = eyesOf(P.a, rig), w = smooth(P.w);
    for (let i = 0; i < 3; i++) P.h[i] = damp(P.h[i], now[i], F.lensFollow, dt);
    const vis = 1 - F.lensBars, fov = 2 * Math.atan(tanOf(v.fov) * lerp(1, P.zoom, w)) * 180 / Math.PI;
    const at = aimFor(v.pos, P.h, fov, P.x, P.y, asp, vis);
    return { ...v, at: w < 1 ? mix(v.at, at, w) : at, fov, focus: dist3(v.pos, P.h), ap: Math.max(v.ap || 0, 0.6 * w), who: P.a };
  }
}
