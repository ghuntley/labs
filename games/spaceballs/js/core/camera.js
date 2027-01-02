// The director's camera: follow, framed coverage, scripted moves.
import { T } from './tuning.js';
import { prep } from './world.js';
import { EASE } from './actor.js';
import { clamp, damp, lerp, turn, wrap } from './util.js';

const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
const mix = (a, b, u) => V(lerp(a.x, b.x, u), lerp(a.y, b.y, u), lerp(a.z, b.z, u));
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const len = a => Math.hypot(a.x, a.y, a.z);

const RAD = Math.PI / 180;
// For a 1.8 m figure: metres of height in frame, vertical fov, where the eyes sit (-1..1 up), lift of the lens, lead room.
export const FRAMES = {
  ecu: [0.42, 24, 0.14, 0, 0.16], close: [0.62, 26, 0.16, 0, 0.22], mcu: [0.84, 28, 0.24, -0.02, 0.25], medium: [1.15, 32, 0.34, -0.05, 0.25],
  cowboy: [1.6, 34, 0.46, -0.05, 0.22], full: [2.5, 38, 0.62, 0, 0.15], wide: [5.5, 46, 0.3, 0.3, 0.1],
  low: [1.3, 38, 0.4, -0.8, 0.2], high: [1.8, 38, 0.3, 1.6, 0.2],
};
const SEATED = new Set(['sit', 'drive', 'ride', 'type', 'eat', 'tied', 'organ', 'lounge', 'sitGround']);
const LYING = new Set(['lie', 'sleep', 'faint', 'carried']);
// Heads that need more room than the body suggests.
const BULK = { helmet: 1.5, yogurt: 1.5, dink: 1.3, barf: 1.22, roland: 1.2, minister: 1.3, alien: 1.5, pizza: 1.3, bear: 1.15, vespa: 1.1, trooper: 1.1 };
const bulk = a => (a.isActor ? clamp(a.h / 1.8, 0.45, 1.3) * (BULK[a.kind] || (a.def?.wide > 1.2 ? 1.12 : 1)) : 1);
// Tall hats: metres from the eyes to the top.
const HATS = { minister: 0.44, valium: 0.3, 'skroob:cap': 0.3, lady: 0.32, roland: 0.27, vinnie: 0.3 };
const hat = a => (a.isActor ? HATS[a.kind + ':' + a.costume] || HATS[a.kind] || 0 : 0);
// Corrections to the nominal eye height in some poses, in metres.
const RISE = { kneel: 0.12, crouch: 0.2, guard: -0.12, cover: -0.07, stagger: -0.09, cower: -0.06 };
// Parts of craft and large props that hide people from the lens: [x, z, width, depth, y0, y1] in model space.
const HULLS = {
  eagle5: [[0, 0, 2.8, 9.4, -1.6, 1.6], [0, -1.8, 7, 4.6, -0.4, 1.2]],
  mercedes: [[0, 0, 2.1, 5.4, -0.7, 0.8]], cruiser: [[0, 0, 2.8, 5.8, 0, 1.5]], pod: [[0, 0, 2.3, 3.8, -1.1, 1.1]],
  fighter: [[0, 0, 2.4, 8, -1.2, 1.2]], comb: [[0, 0, 6, 0.6, 0, 2.7]], cart: [[0, 0, 0.9, 1.2, 0, 1.6]],
};
// Where the eyes of the drawn body tend to be.
export const headOf = a => ({ e: a.isActor ? eyeAt(a) : a, k: bulk(a), top: hat(a) });
function eyeAt(a) {
  const e = a.eye, s = a.h / 1.8, f = a.loop === 'lie' ? 0.7 : LYING.has(a.loop) && a.loop !== 'carried' ? -0.65 : a.loop === 'ludicrous' ? -0.3 : 0.1;
  const y = a.yaw + (a.st?.backwards ? Math.PI : 0);
  return V(e.x + Math.sin(y) * f * s, e.y + (RISE[a.loop] || 0) * s, e.z + Math.cos(y) * f * s);
}

// Where to aim from `pos`, and how wide to open, to hold several heads with room around them.
// heads: [{ e, k }]; o: { side, above, below } in metres for a 1.8 m figure. Returns { at, t } with t the half-height tangent.
export function fitHeads(pos, heads, asp, o = {}) {
  const sx = o.side ?? 0.42, up = o.above ?? 0.36, dn = o.below ?? 0.7, n = heads.length;
  const c = V(heads.reduce((s, h) => s + h.e.x, 0) / n, heads.reduce((s, h) => s + h.e.y, 0) / n, heads.reduce((s, h) => s + h.e.z, 0) / n);
  let yaw = Math.atan2(c.x - pos.x, c.z - pos.z), pitch = Math.atan2(c.y - pos.y, Math.hypot(c.x - pos.x, c.z - pos.z)), t = 0.3;
  const d = Math.max(0.5, len(sub(c, pos)));
  for (let it = 0; it < 4; it++) {
    const cp = Math.cos(pitch), F = V(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp), R = V(-Math.cos(yaw), 0, Math.sin(yaw));
    const U = V(R.y * F.z - R.z * F.y, R.z * F.x - R.x * F.z, R.x * F.y - R.y * F.x);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const { e, k, top } of heads) {
      const q = sub(e, pos), z = Math.max(0.3, q.x * F.x + q.y * F.y + q.z * F.z), x = (q.x * R.x + q.z * R.z) / z, y = (q.x * U.x + q.y * U.y + q.z * U.z) / z;
      x0 = Math.min(x0, x - sx * k / z); x1 = Math.max(x1, x + sx * k / z); y0 = Math.min(y0, y - dn * k / z); y1 = Math.max(y1, y + Math.max(up * k, top ? top + 0.12 : 0) / z);
    }
    t = Math.max((x1 - x0) / 2 / asp, (y1 - y0) / 2, o.min ? o.min / 2 / d : 0);
    if (it === 3) break;
    yaw -= Math.atan((x0 + x1) / 2);
    // keep the headroom fixed and let most of the spare room fall below
    pitch = clamp(pitch + Math.atan(y1 - t + (2 * t - (y1 - y0)) * (o.spare ?? 0.2)), -1.2, 1.2);
  }
  const cp = Math.cos(pitch);
  return { at: V(pos.x + Math.sin(yaw) * cp * d, pos.y + Math.sin(pitch) * d, pos.z + Math.cos(yaw) * cp * d), t };
}

export class Camera {
  constructor(g) {
    this.g = g; this.pos = V(0, 2, -5); this.at = V(0, 1, 0); this.fov = T.camFov; this.roll = 0; this.dof = 0; this.focus = 5;
    this.mode = 'follow'; this.yaw = 0; this.pitch = 0.22; this.opt = {}; this.s = null; this.from = null; this.blendT = 1; this.blendD = 0; this.cuts = 0; this.shakeK = 0; this.hand = 0; this.side = 1;
    this.out = { pos: V(), at: V(), fov: 50, roll: 0 };
  }
  reset() { const E = this.g.set?.shots?.est; if (E) { this.pos = this.g.pos(E.pos); this.at = this.g.pos(E.at); } else { this.pos = V(0, 2.2, -6); this.at = V(0, 1.2, 0); }
    this.mode = 'follow'; this.opt = {}; this.s = null; this.from = null; this.roll = 0; this.dof = 0; this.hand = 0; this.fov = T.camFov; this.snapNext = true; this.side = 1; this.zoom = 1; }
  P(t) { if (t && t.isActor) return t.chest; if (typeof t === 'string' && this.g.actors.has(t)) return this.g.actors.get(t).chest; return this.g.pos(t); }
  begin(mode, blend = 0) {
    if (blend > 0 && !this.g.skipping) { this.from = { pos: { ...this.pos }, at: { ...this.at }, fov: this.fov, roll: this.roll }; this.blendT = 0; this.blendD = blend; }
    else { this.from = null; this.cuts++; }
    this.mode = mode; this.snapNext = true; this.light = undefined;
  }
  // o: { dist, height, shoulder, yaw, pitch, fov, blend, fixed (lock yaw), min, max, lag, target, ahead }
  follow(o = {}) {
    this.opt = o; this.s = null; this.dof = 0; this.roll = 0;
    const p = this.subject();
    if (o.yaw !== undefined) this.yaw = o.yaw; else if (p && (this.mode !== 'follow' || o.behind)) this.yaw = p.yaw;
    this.pitch = o.pitch ?? 0.22; this.userT = 9;
    this.begin('follow', o.blend ?? 0);
    return this;
  }
  subject() { return this.opt.target ? this.g.thing(this.opt.target) : this.g.player; }
  // o: { pos, at, fov, roll, to:{pos,at,fov,roll}, dur, ease, blend, dof, track, rel, hand, orbit }
  // With `rel`, pos and at are [right, up, forward] from that thing.
  shot(o, more) {
    let name; if (typeof o === 'string') { const S = this.g.set.shots?.[o]; if (!S) throw new Error(`unknown shot "${o}" in set ${this.g.setId}`); name = o; o = { ...S, ...more }; }
    const rel = o.rel ? this.g.thing(o.rel) : null;
    const R = (v, isAt) => (rel && Array.isArray(v) ? () => rel.rel(v[0], v[1], v[2]) : typeof v === 'function' ? v : (isAt || o.track) && (v?.isActor || v?.isProp || (typeof v === 'string' && this.g.thing(v, true))) ? () => this.P(v) : (p => () => p)(this.P(v)));
    const s = { o, name, t: 0, dur: o.dur || 0, p0: R(o.pos), a0: R(o.at, true), f0: o.fov ?? 40, r0: o.roll || 0, ease: EASE[o.ease || 'inOut'] };
    if (o.to) { s.p1 = o.to.pos ? R(o.to.pos) : s.p0; s.a1 = o.to.at ? R(o.to.at, true) : s.a0; s.f1 = o.to.fov ?? s.f0; s.r1 = o.to.roll ?? s.r0; }
    this.s = s; this.dof = o.dof ?? 0; this.hand = o.hand || 0;
    this.begin('shot', o.blend || 0); this.aim(o); this.solve(0);
    return s.dur ? this.g.wait(s.dur) : Promise.resolve();
  }
  // Circle a subject. Angles in radians, 0 puts the camera on +z of the subject.
  orbit(t, o = {}) {
    const s = { o, t: 0, dur: o.dur || 4, orbit: t, ease: EASE[o.ease || 'inOut'] };
    this.s = s; this.dof = o.dof ?? 0; this.hand = 0; this.begin('shot', o.blend || 0); this.aim(o); s.on ||= this.g.thing(t, true); this.solve(0);
    return this.g.wait(s.dur);
  }
  // Hand the camera to code: fn(cam, dt) sets cam.pos, cam.at, cam.fov.
  drive(fn, blend = 0, o = {}) { this.s = { fn, o }; this.dof = o.dof ?? 0; this.roll = 0; this.hand = 0; this.begin('drive', blend); this.aim(o); fn(this, 0); return this; }
  // Who a shot is about and how they are lit. `light` is free-form data for the renderer, or false for none.
  aim(o) { this.light = o.light; if (o.subject) this.s.on = this.g.thing(o.subject, true); }
  // The thing this shot is about, if anyone said.
  get focusOn() { return this.mode === 'follow' ? this.subject() : this.s?.on || null; }

  // The vertical field of view actually shown, widened on tall screens.
  shown(fov) { const a = this.g.aspect; return a < 1.3 ? Math.min(100, fov * lerp(1.45, 1, clamp((a - 0.45) / 0.85, 0, 1))) : fov; }

  // Frame an actor. kind: ecu close mcu medium cowboy full wide low high ots two.
  // o: { from (another actor), angle, side, push, dur, blend, fov, size (scale of the frame), lift, x, y (where the eyes sit, -1..1), yaw, light }
  frame(t, kind = 'medium', o = {}) {
    if (this.occ) return this.frameIn(t, kind, o);
    this.occ = this.hulls();
    try { return this.frameIn(t, kind, o); } finally { this.occ = null; }
  }
  frameIn(t, kind, o) {
    const g = this.g, a = g.thing(t); if (!a) return Promise.resolve();
    const other = o.from ? g.thing(o.from, true) : null;
    const fixed = g.set?.shots?.[kind];
    if (fixed) { const p = this.shot({ ...fixed, blend: o.blend, light: o.light ?? fixed.light }); Object.assign(this.s, { auto: !o.dur, kind, on: a, with: other }); return o.dur ? p : Promise.resolve(); }
    const eyeOf = q => (q.isActor ? eyeAt(q) : this.P(q));
    const eye = eyeOf(a), k = bulk(a), asp = g.aspect, portrait = asp < 1;
    let facing = (a.faceTo ?? a.yaw) + (a.st?.backwards ? Math.PI : 0);
    const wp = o.track && a.path?.pts?.[a.path.pts.length - 1];
    if (wp && a.path.end === undefined && Math.hypot(wp.x - a.x, wp.z - a.z) > 0.3) facing = Math.atan2(wp.x - a.x, wp.z - a.z);
    else if (wp && a.path.end !== undefined) { const E = a.path.end; if (typeof E === 'number') facing = E; else { const q = g.pos(E); if (Math.hypot(q.x - wp.x, q.z - wp.z) > 0.05) facing = Math.atan2(q.x - wp.x, q.z - wp.z); } }
    const seated = a.isActor && SEATED.has(a.loop), down = a.isActor && LYING.has(a.loop);
    let base = other ? Math.atan2(other.x - a.x, other.z - a.z) : facing;
    const sep = other ? Math.hypot(other.x - a.x, other.z - a.z) : 0;
    if (!other && (kind === 'two' || kind === 'ots')) kind = kind === 'two' ? 'cowboy' : 'mcu';
    // where the head will point once it has turned to the listener
    let gaze = facing, askew = false;
    // someone told to look elsewhere is filmed from where they look
    const gazeAt = a.isActor && a.lookAt && !a.autoLook && a.lookAt !== 'cam' && a.lookAt !== other && !a.lookAt.gone && kind !== 'two' && !down && !wp ? a.lookAt : null;
    if (gazeAt) {
      if (kind === 'ots') kind = 'mcu';
      const d = wrap(Math.atan2(gazeAt.x - a.x, gazeAt.z - a.z) - facing), lim = seated ? T.seatGazeRad : T.gazeMaxRad;
      if (Math.abs(d) <= 2.2) gaze = facing + clamp(d, -lim, lim);
      base = gaze; askew = true; o = { ...o, angle: o.angle ?? 0.45 };
    } else if (other && a.isActor && !a.st?.backwards && !down && !wp) {
      const d = wrap(base - facing);
      if (Math.abs(d) <= 2.2) { const lim = seated ? T.seatGazeRad : T.gazeMaxRad; gaze = facing + clamp(d, -lim, lim); }
      if (kind !== 'two' && Math.abs(d) > (seated ? 0.8 : 0.6)) {
        if (kind === 'ots') kind = 'mcu';
        askew = true;
        // stay on the open side of the gaze, between it and the body's front
        base = Math.abs(d) <= 2.2 ? gaze - Math.sign(d) * (o.angle ?? 0.45) : facing + Math.sign(d) * 0.4;
        o = { ...o, angle: 0 };
      }
    }
    if (kind === 'ots' && (sep < 1.25 || sep > 2.8 || portrait || !other.isActor || LYING.has(other.loop) || down || Math.abs(other.eye.y - a.eye.y) > 0.22 || other.path || other.kind === 'helmet' || hat(other) > 0.28 || hat(a) > 0.4 || other.st?.backwards || a.st?.backwards)) kind = 'mcu';
    if (down && (kind === 'ots' || kind === 'two')) kind = 'medium';
    if (kind === 'two' && other?.isActor && LYING.has(other.loop) && !o.keep) kind = 'medium';
    const side = o.side ?? this.side;
    let pos, at, fov, fit = null;
    // distance at which `span` metres fill the height of the frame
    const reach = (span, f) => span / (2 * Math.tan(this.shown(f) * RAD / 2));
    const lens = (span, d) => clamp(2 * Math.atan(span / (2 * Math.max(d, 0.25))) / RAD / (this.shown(40) / 40), 12, 75);
    // shift the aim so that the eyes land at (x, y) on screen
    const place = (e, p, span, x, y) => {
      const dx = e.x - p.x, dz = e.z - p.z, l = Math.hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l, s = -x * span * asp / 2;
      return V(e.x + rx * s, e.y - y * span / 2, e.z + rz * s);
    };
    // which way the subject looks across the screen, -1..1
    const across = (e, p, look) => { const dx = e.x - p.x, dz = e.z - p.z, l = Math.hypot(dx, dz) || 1; return (Math.sin(look) * -dz + Math.cos(look) * dx) / l; };
    const look = askew ? gaze : other ? Math.atan2(other.x - a.x, other.z - a.z) : facing;

    if (kind === 'two') {
      const e2 = eyeOf(other), k2 = bulk(other), kk = lerp(1, Math.max(k, k2), 0.7), mid = mix(eye, e2, 0.5), H = [{ e: eye, k: lerp(1, k, 0.6), top: hat(a) }, { e: e2, k: lerp(1, k2, 0.6), top: hat(other) }];
      fov = o.fov || 32;
      const y2 = other.faceTo ?? other.yaw ?? 0, fx = Math.sin(facing) + Math.sin(y2), fz = Math.cos(facing) + Math.cos(y2), abreast = a.isActor && other.isActor && Math.hypot(fx, fz) > 1.4;
      // face to face, favour the speaker a little: stand off the listener's shoulder so the pair has some depth
      // a tall and a short figure are stacked in depth, the short one nearer, so neither is lost
      const uneven = a.isActor && other.isActor && !abreast && Math.abs(eye.y - e2.y) > 0.5 && o.angle === undefined && o.yaw === undefined;
      if (uneven && o.soft && eye.y < e2.y) return this.frame(a, 'medium', { ...o, angle: undefined });
      // faces deep inside guard helmets vanish in profile
      if (o.soft && !abreast && a.costume === 'guard' && (a.kind === 'starr' || a.kind === 'barf') && !a.st.hatless) return this.frame(a, 'mcu', { ...o, angle: undefined });
      const lean = o.angle ?? (uneven ? (eye.y > e2.y ? 0.75 : -0.5) : sep > 1.8 ? 0.3 : sep > 1.1 ? 0.22 : 0.15);
      const ang = o.yaw ?? (abreast ? Math.atan2(fx, fz) + side * (o.angle ?? 0.3) : base + side * (Math.PI / 2 - lean));
      const opts = uneven ? { min: 1.2 * (o.size || 1), side: 0.34 * (o.size || 1), above: 0.28, below: 0.42 * (o.size || 1) } : { min: 1.05 * kk * (o.size || 1), side: (0.48 + clamp(sep - 1.1, 0, 1.2) * 0.2) * (o.size || 1), above: 0.4 + clamp(sep - 1.3, 0, 1) * 0.12, below: 0.66 * (o.size || 1) }, T0 = Math.tan(this.shown(fov) * RAD / 2);
      const lift = o.lift ?? (uneven ? -0.05 : 0.05), c = V(mid.x, mid.y - 0.1, mid.z);
      const solve = (q, max = 14) => {
        let d = Math.min(max, reach(1.4 * kk, fov)), r, p;
        for (let i = 0; i < 5; i++) { p = V(c.x + Math.sin(q) * d, c.y + lift, c.z + Math.cos(q) * d); r = fitHeads(p, H, asp, opts); d = clamp(d * lerp(1, r.t / T0, 0.8), 0.8, max); }
        return { d, p };
      };
      const want = solve(ang);
      if (a.isActor && other.isActor && o.yaw === undefined && !abreast && !uneven) {
        // try other leans on this side before crossing the axis or ending up behind someone
        let best = null;
        const cands = [[lean, side, 0], [lean * 0.5, side, 0.05], [0, side, 0.1], [Math.min(0.7, lean + 0.2), side, 0.25], [-0.2, side, 0.35], [lean, -side, 0.5], [0, -side, 0.55], [0.7, -side, 0.8], [0.95, side, 1.2]];
        for (const [l, s, cost] of cands) {
          const q = base + s * (Math.PI / 2 - l), w = l === lean && s === side ? want : solve(q);
          const f = this.clear(c, w.p), p = f < 1 ? mix(c, w.p, Math.max(0.15, f - 0.05)) : w.p;
          const crowd = Math.max(this.crowd(eye, p, [a, other]), this.crowd(e2, p, [a, other]));
          const near = Math.max(this.intrude(eye, p, [a, other], T0 * asp * 0.7), this.intrude(e2, p, [a, other], T0 * asp * 0.7));
          // one head hiding the other
          const sepA = Math.abs(wrap(Math.atan2(eye.x - p.x, eye.z - p.z) - Math.atan2(e2.x - p.x, e2.z - p.z))), dd = Math.hypot(p.x - c.x, p.z - c.z);
          const sc = cost + (f < 0.45 ? 3 : 0) + Math.max(0, 0.8 - f) * 1.5 + crowd * 1.5 + near * 0.8 + (sepA * dd < 0.55 ? 1 : 0);
          if (!best || sc < best.sc) best = { sc, p };
          if (sc < 0.05) break;
        }
        pos = best.p;
        if (this.g.world.base !== null) pos.y = Math.max(pos.y, this.g.world.ground(pos.x, pos.z, c.y) + 0.25);
      } else {
        pos = this.free(c, ang, want.d, lift, side, abreast ? Math.atan2(fx, fz) : undefined, [a, other], [eye, e2], T0 * asp);
        const got = Math.hypot(pos.x - c.x, pos.z - c.z), q = Math.atan2(pos.x - c.x, pos.z - c.z);
        if (Math.abs(wrap(q - ang)) > 0.01) { const w2 = solve(q); if (w2.d < got || got > want.d * 0.98) { pos = this.pull(c, w2.p); if (this.g.world.base !== null) pos.y = Math.max(pos.y, this.g.world.ground(pos.x, pos.z, c.y) + 0.25); } }
      }
      const r = fitHeads(pos, H, asp, opts);
      if (o.tried && (Math.abs(wrap(Math.atan2(pos.x - a.x, pos.z - a.z) - gaze)) > 1.9 || (other.isActor && Math.abs(wrap(Math.atan2(pos.x - other.x, pos.z - other.z) - y2)) > 2.1) || this.crowd(eye, pos, [a, other]))) return this.frame(a, 'medium', { ...o, angle: undefined, soft: true, solo: true });
      at = r.at; fov = clamp(2 * Math.atan(r.t) / RAD / (this.shown(40) / 40), o.fov ? o.fov * 0.7 : 20, 64);
      if (o.soft && (this.intrude(eye, pos, [a, other], r.t * asp * 0.7) > 0.6 || this.crowd(eye, pos, [a, other]) || this.crowd(e2, pos, [a, other]) || Math.abs(wrap(Math.atan2(pos.x - a.x, pos.z - a.z) - facing)) > (uneven ? 2.5 : 1.9) || (!uneven && !abreast && other.isActor && Math.abs(wrap(Math.atan2(pos.x - other.x, pos.z - other.z) - y2)) > 2.15) || ((sep > 1.6 || uneven) && 2 * r.t * Math.hypot(pos.x - eye.x, pos.z - eye.z) > (uneven ? 2.3 : 2.1 * kk) || (!uneven && !abreast && sep > T.twoMaxM)) || (uneven && (sep > 1.9 || this.intrude(eye, pos, [a, other], r.t * asp * 0.8) > 0.2)))) return this.frame(a, 'medium', { ...o, angle: undefined });
      // open both bodies a little toward the lens, as actors do on a set, so neither shows only a back
      if (o.soft && !uneven && !abreast && other.isActor) for (const [p, q] of [[a, other], [other, a]]) {
        if (p.fixed || p.path || p.attach || p.driven || p.loop !== 'idle' || p.st?.backwards) continue;
        const to = Math.atan2(q.x - p.x, q.z - p.z), cur = p.faceTo ?? p.yaw;
        if (Math.abs(wrap(cur - to)) < 0.8) p.face(to + Math.sign(wrap(Math.atan2(pos.x - p.x, pos.z - p.z) - to)) * T.openRad, true);
      }
      // cheat the short one open to the lens
      if (uneven && eye.y > e2.y && !other.fixed && !other.path && !other.attach && other.loop === 'idle') { const to = Math.atan2(a.x - other.x, a.z - other.z); other.face(to + wrap(Math.atan2(pos.x - other.x, pos.z - other.z) - to) * 0.5, true); }
      fit = { a, b: other, ea: eye, eb: e2, k: 0.6, d: a.isActor ? sub(eye, a.eye) : null, d2: other.isActor ? sub(e2, other.eye) : null };
    } else if (kind === 'ots') {
      const e2 = eyeOf(other), k2 = bulk(other), sl = Math.hypot(e2.x - eye.x, e2.z - eye.z) || 1, ux = (e2.x - eye.x) / sl, uz = (e2.z - eye.z) / sl;
      const span = 0.85 * k * (o.size || 1);
      // stand well behind the listener, aside just far enough that their head sits on one edge of the frame
      const back = clamp(1.9 - sep * 0.3, 1.2, 1.7) * Math.max(1, k2), d = sl + back, th = span * asp / 2 / d;
      const edge = 0.7, sx = -0.32;
      // angle between the two heads as seen from the lens, solved for the sideways step
      let off = 0.5;
      for (let i = 0; i < 6; i++) { const want = Math.atan((edge - sx) * th), have = Math.atan(off / back) - Math.atan(off / d); off = clamp(off * want / Math.max(have, 0.01), 0.3, 1.6); }
      if (Math.atan(off / back) - Math.atan(off / d) < Math.atan((edge - sx) * th) * 0.8) return this.frame(a, 'mcu', { ...o, side });
      off *= side;
      const want = V(e2.x + ux * back + uz * off, lerp(e2.y, eye.y, 0.3) + 0.04 + (o.lift || 0), e2.z + uz * back - ux * off);
      pos = this.pull(eye, want);
      if (Math.hypot(pos.x - want.x, pos.z - want.z) > 0.25 || this.crowd(eye, pos, [a, other]) || this.intrude(eye, pos, [a, other], th) > 0.3) return this.frame(a, 'mcu', { ...o, side });
      const got = Math.hypot(pos.x - eye.x, pos.z - eye.z);
      fov = o.fov || lens(span, got);
      at = place(eye, pos, span, o.x ?? sx * Math.sign(across(eye, pos, look) || 1), o.y ?? 0.24);
      fit = { a, ea: eye, k: 1, d: sub(eye, a.eye) };
    } else {
      let [h0, f0, up, rise, room] = FRAMES[kind] || FRAMES.medium;
      fov = o.fov || f0;
      let span = h0 * (k > 1 && h0 > 1 ? lerp(1, k, 0.6) : k) * (o.size || 1);
      // make room overhead for a tall hat, keeping the lower edge where it was
      const crown = down ? 0 : hat(a), over = (1 - up) * span / 2;
      if (crown && over < crown + 0.06) { span += crown + 0.06 - over; up = 1 - 2 * (crown + 0.06) / span; }
      if (down) span = Math.max(span, 0.9 * k);
      if (portrait) span *= 1.15;
      // close pairs need a wider angle to keep the listener out of the foreground
      const ang = o.yaw ?? base + (o.angle ?? (other ? clamp(Math.atan2(0.85, sep), 0.45, 0.7) : 0.4)) * side;
      // look up at the taller of a pair and down at the shorter, as each sees the other
      const drop = other?.isActor && !gazeAt && !down && h0 < 2 && sep < 5 ? clamp((other.eye.y - a.eye.y) * 0.3, -0.3, 0.22) : 0;
      const lift = o.lift ?? (down ? 0.7 : rise) * k + (Math.abs(drop) > 0.12 ? drop : 0);
      const d = o.dist || reach(span, fov);
      const c = V(eye.x, eye.y - up * span / 2, eye.z);
      const up2 = lift + up * span / 2 * (h0 < 2 ? 0.6 : 0.3), th = h0 < 2 ? Math.tan(this.shown(fov) * RAD / 2) * asp : 0;
      const snug = askew && !gazeAt && th && !o.fov && !o.dist && sep < 1.4 && o.x === undefined;
      if (th && a.isActor && !down && !o.fov && !o.dist && o.yaw === undefined && !o.track) {
        // two people close side by side: come round a little, so the neighbour's shoulder leaves the edge
        const want = snug ? gaze - Math.sign(wrap(gaze - facing)) * 0.25 : ang;
        const axis = other && !askew ? base : null;
        const r = this.single({ a, eye, gaze, look, want, axis, span, fov, up, lift, room: snug ? room * 0.5 : room, o, asp, reach, lens, place, across, free: o.soft || o.angle === undefined || askew, shrink: o.soft && h0 > 0.7 ? 0.78 : 1 });
        // no clean single to be had this close: hold them both
        if (r.fg > 0.12 && o.soft && other?.isActor && other.h > 0.6 && sep < 1.6 && !o.tried && !o.solo && Math.abs(other.eye.y - a.eye.y) < 0.4) return this.frame(a, 'two', { ...o, angle: 0.2, soft: false, tried: true });
        pos = r.pos; at = r.at; fov = r.fov;
      } else {
        pos = this.free(c, ang, d, up2, side, a.isActor && !down && o.yaw === undefined ? gaze : undefined, [a], undefined, th);
        // hemmed in, open the lens to keep the framing
        const got = Math.hypot(pos.x - c.x, pos.z - c.z);
        if (got < d * 0.95 && !o.fov) fov = Math.min(Math.max(fov * 1.8, 50), lens(span, got));
        const real = got * 2 * Math.tan(this.shown(fov) * RAD / 2);
        const lead = a.isActor && !down && !portrait ? clamp(across(eye, pos, look) * 1.6, -1, 1) * room : 0;
        at = place(eye, pos, real, o.x ?? -lead, o.y ?? (down ? 0.1 : up));
      }
      if (a.isActor) fit = { a, ea: eye, k: h0 < 2 ? 1 : 0.5, d: sub(eye, a.eye) };
    }
    const tight = kind === 'ecu' || kind === 'close' || kind === 'mcu' || kind === 'ots';
    const spec = { light: o.light, pos, at, fov, dof: o.dof ?? (kind === 'wide' || kind === 'full' ? 0.25 : tight ? T.dofK * 1.3 : T.dofK), blend: o.blend, hand: o.hand ?? (tight ? 0.2 : 0.3), dur: o.dur, roll: o.roll };
    const push = o.push ?? 0.05;
    if (push) { spec.to = { pos: mix(pos, at, push) }; spec.dur = o.dur || 6; spec.ease = 'out'; }
    if (o.track) { const off = sub(at, this.P(a)), po = sub(pos, at); spec.at = () => { const c = this.P(a); return V(c.x + off.x, c.y + off.y, c.z + off.z); }; spec.pos = () => { const c = spec.at(); return this.pull(c, V(c.x + po.x, c.y + po.y, c.z + po.z)); }; delete spec.to; }
    const p = this.shot(spec); Object.assign(this.s, { auto: !o.dur, kind, on: a, with: other, fit });
    return o.dur ? p : Promise.resolve();
  }
  // Blockers for the craft and props standing about, gathered once per shot.
  hulls() {
    const out = [];
    if (this.g.set?.floor === null) return out;
    for (const c of this.g.world.cols) if (c.cam === false && !c.soft && !c.off && c.y1 > 1.5) out.push({ ...c, cam: true });
    for (const p of this.g.props.values()) {
      if (!p.visible || !p.model || p.attach) continue;
      const s = p.scale, [w, h, d] = p.size;
      const H = HULLS[p.model] || (p.def?.ground && !p.col && h * s > 1.2 && w * s > 0.8 && w * s < 20 ? [[0, 0, w * 0.85, d * 0.85, 0, h]] : null);
      if (H) for (const [x, z, bw, bd, y0, y1] of H) { const c = p.rel(-x * s, 0, z * s); out.push(prep({ box: [c.x, c.z, bw * s, bd * s], yaw: p.yaw, y0: p.y + y0 * s, y1: p.y + y1 * s })); }
    }
    return out;
  }
  // How far a coverage lens can go from `a` toward `b`.
  clear(a, b) { const f = this.g.world.cast(a, b, 'cam', 0.15); return this.occ?.length ? Math.min(f, this.g.world.cast(a, b, 'cam', 0.2, this.occ)) : f; }
  pull(at, pos) {
    const f = this.clear(at, pos);
    return f >= 1 ? pos : mix(at, pos, Math.max(0.15, f - 0.05));
  }
  // How badly other bodies stand between a subject and a lens.
  crowd(at, want, skip = []) {
    let worst = 0; const dx = want.x - at.x, dz = want.z - at.z, l2 = dx * dx + dz * dz || 1;
    for (const b of this.g.actors.values()) {
      if (!b.visible || b.feed || b.h < 0.6 || skip.includes(b)) continue; const e = b.eye;
      if (!skip.length && Math.hypot(e.x - at.x, e.z - at.z) < 0.5) continue;
      const u = clamp(((e.x - at.x) * dx + (e.z - at.z) * dz) / l2, 0, 1), r = Math.max(0.3, (b.r || 0.3) * 0.9) + (b.kind === 'helmet' ? 0.15 : 0) + (skip.length === 1 ? 0.12 * u : 0);
      if (u < 0.08) continue;
      const y = at.y + (want.y - at.y) * u, gap = Math.hypot(at.x + dx * u - e.x, at.z + dz * u - e.z);
      if (gap < r && y < e.y + 0.35 && y > b.y) worst = Math.max(worst, b.o.extra ? 0.8 : 1);
    }
    return worst;
  }
  // How much other bodies crowd the foreground of a single. `th` is the tangent of half the frame's width.
  intrude(at, pos, skip, th) {
    const dx = at.x - pos.x, dz = at.z - pos.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d; let worst = 0;
    for (const b of this.g.actors.values()) {
      if (!b.visible || b.feed || b.h < 0.6 || skip.includes(b)) continue;
      const e = b.eye, qx = e.x - pos.x, qz = e.z - pos.z, z = qx * fx + qz * fz;
      if (z < -0.2 || z > d - 0.25) continue;
      const y = pos.y + (at.y - pos.y) * Math.max(0, z) / d; if (e.y + 0.2 < y - 0.5 * Math.max(z, 0.3) * th || b.y > y + 0.3) continue;
      const r = 0.26 * Math.max(1, bulk(b)) + 0.02, lat = Math.abs(qx * fz - qz * fx), edge = (lat - r) / Math.max(z, 0.2) / th;
      if (edge < 1.0) worst = Math.max(worst, clamp((1.0 - edge) / 0.8, 0, 1) * (z < d * 0.7 ? 1 : 0.5));
    }
    return worst;
  }
  // Find a clear vantage near the wanted angle. With `face`, the way the subject looks, stay in front of them.
  free(at, ang, d, lift, side, face, skip, eyes, th) {
    let best = null, score = -1e9;
    for (const da of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4, 2.2, 3.14]) {
      const q = ang + da * side, want = V(at.x + Math.sin(q) * d, at.y + lift, at.z + Math.cos(q) * d);
      const f = this.clear(at, want), end = f < 1 ? mix(at, want, f) : want, crowd = f < 0.3 ? 0 : eyes ? Math.max(...eyes.map(e => this.crowd(e, end, skip))) : this.crowd(at, end, skip);
      // a lens pulled in a little can be opened up; pulled in far it cannot
      const near = th && f >= 0.3 ? (eyes ? Math.max(...eyes.map(e => this.intrude(e, end, skip, th * 0.7))) : this.intrude(at, end, skip, th)) : 0;
      let sc = Math.min(1, f * 1.6) - crowd * 0.6 - near * 0.16 - Math.abs(da) * 0.15;
      if (face !== undefined) { const off = Math.abs(wrap(q - face)); if (off > 1.35) sc -= 0.6 + (off - 1.35) * 0.4; else if (off > 0.85 && th) sc -= (off - 0.85) * 0.5; }
      if (sc > score) { score = sc; best = want; }
      if (!crowd && !near && da === 0 && sc > 0.99) break;
    }
    const p = this.pull(at, best), gy = this.g.world.ground(p.x, p.z, at.y);
    if (this.g.world.base !== null && p.y < gy + 0.25) p.y = gy + 0.25;
    return p;
  }
  // Share of a composed frame taken by bodies in front of the subject, and how awkwardly others sit on its edges.
  clutter(pos, at, tv, depth, skip, near) {
    const asp = this.g.aspect, dx = at.x - pos.x, dz = at.z - pos.z, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, th = tv * asp, slope = (at.y - pos.y) / l;
    let fg = 0, edge = 0, stack = 0;
    for (const b of near) {
      if (skip.includes(b.a)) continue;
      const qx = b.e.x - pos.x, qz = b.e.z - pos.z, z = qx * fx + qz * fz;
      if (z < 0.05 || z > depth + 4) continue;
      const x = (qx * -fz + qz * fx) / (z * th), hw = b.r / (z * th), cy = pos.y + slope * z;
      const top = (b.e.y + 0.2 * b.k - cy) / (z * tv), bot = (b.a.y - cy) / (z * tv), y = (b.e.y - cy) / (z * tv);
      const w = Math.min(1, x + hw) - Math.max(-1, x - hw), h = Math.min(1, top) - Math.max(-1, bot);
      if (w <= 0 || h <= 0) continue;
      const m = b.a.o.extra ? 0.6 : 1;
      if (z < depth - 0.3) fg += w * h / 4 * m * (z < depth * 0.8 ? 1.3 : 1);
      else if (y >= 1 && z < depth + 2.5 && Math.abs(x) < 0.85) stack += 0.8 * m; // a pair of legs behind a short speaker
      else if (Math.abs(y) < 1) {
        if (Math.abs(x) > 1 - hw * 0.7 && Math.abs(x) < 1 + hw * 0.5) edge += m;
        if (Math.abs(x - (skip.sx || 0)) < hw + 0.15 / (depth * th) && z < depth + 3) stack += m;
      }
    }
    return { fg, edge, stack };
  }
  // Choose where to stand for a single: see the face, keep the foreground clean, stay on the right side of the axis.
  single(S) {
    const { a, eye, gaze, look, want, axis, up, lift, room, o, asp, reach, lens, place, across } = S, g = this.g, portrait = asp < 1;
    const near = [];
    for (const b of g.actors.values()) {
      if (b === a || !b.visible || b.feed || b.h < 0.6 || Math.hypot(b.x - a.x, b.z - a.z) > 9) continue;
      const k = bulk(b); near.push({ a: b, e: eyeAt(b), k, r: (b.kind === 'helmet' ? 0.36 : 0.27 * clamp(k, 0.7, 1.3)) });
    }
    const side = axis === null ? 0 : Math.sign(wrap(want - axis)) || 1;
    let best = null;
    const tryAt = (q, cost, shrink = 1, close = 1) => {
      const span = S.span * shrink, c = V(eye.x, eye.y - up * span / 2, eye.z), up2 = lift + up * span * 0.3, d = Math.max(Math.min(reach(span, S.fov), 1.0), reach(span, S.fov) * close);
      let pos = V(c.x + Math.sin(q) * d, c.y + up2, c.z + Math.cos(q) * d);
      const f = this.clear(c, pos);
      if (f < 1) pos = mix(c, pos, Math.max(0.15, f - 0.05));
      if (g.world.base !== null) { const gy = g.world.ground(pos.x, pos.z, c.y); if (pos.y < gy + 0.25) pos.y = gy + 0.25; }
      const got = Math.hypot(pos.x - c.x, pos.z - c.z), fov = got < reach(span, S.fov) * 0.97 ? Math.min(Math.max(S.fov * 1.8, 50), lens(span, got)) : S.fov;
      const tv = Math.tan(this.shown(fov) * RAD / 2), real = got * 2 * tv;
      let base = cost + (f < 0.3 ? 3 : 0) + Math.max(0, 0.6 - f) * 2.5 + Math.max(0, 1 - f) * 0.25 + (got < 0.7 ? 1 : 0);
      const off = Math.abs(wrap(q - gaze));
      if (off > 1.25) base += 1.8 + (off - 1.25); else if (off > 0.8) base += (off - 0.8) * 1.3;
      if (axis !== null && wrap(q - axis) * side < 0.05) base += 0.7;
      const lead = portrait ? 0 : clamp(across(eye, pos, look) * 1.6, -1, 1) * room;
      for (const lk of o.x !== undefined || !lead ? [1] : [1, 0.55, 0.2]) {
        const sx = o.x ?? -lead * lk, at = place(eye, pos, real, sx, o.y ?? up);
        const skip = [a]; skip.sx = sx;
        const m = this.clutter(pos, at, tv, got, skip, near);
        const sc = base + m.fg * 5 + (m.fg > 0.01 ? 0.12 : 0) + m.edge * 0.12 + m.stack * 0.12 + (1 - lk) * 0.12;
        if (!best || sc < best.sc) best = { sc, pos, at, fov, fg: m.fg };
        if (!m.fg && !m.edge) break;
      }
    };
    tryAt(want, 0);
    if (best.sc > 0.05) {
      const steps = S.free ? [0.12, 0.25, 0.4, 0.55, -0.15, -0.3, 0.75, -0.5] : [0.15, -0.15, 0.3, -0.3];
      const dir = axis === null ? 1 : side;
      for (const da of steps) tryAt(want + da * dir, Math.abs(da) * (S.free ? 0.3 : 0.8));
      if (best.sc > 0.15) {
        if (S.shrink < 1) for (const da of [0, 0.15, 0.3, -0.15]) tryAt(want + da * dir, 0.1 + Math.abs(da) * 0.3, S.shrink);
        if (best.sc > 0.3) for (const da of [0, 0.2, 0.4, -0.2]) tryAt(want + da * dir, 0.18 + Math.abs(da) * 0.3, S.shrink, 0.7);
      }
      if (best.sc > 0.6) for (const da of [1, -0.8, -1.1, 1.3, -1.4, 1.8, -1.8, 2.4, 3.14]) tryAt(want + da * dir, 0.2 + Math.abs(da) * 0.3);
    }
    return best;
  }
  // A quick crash zoom, the house style for double takes.
  zoomTo(fov, dur = 0.25) { const s = this.s; if (this.mode === 'shot' && s && !s.orbit) { const f0 = this.fov; return this.g.tween(dur, u => { s.f0 = s.f1 = lerp(f0, fov, u); }, 'out'); } const f0 = this.fov; return this.g.tween(dur, u => { this.fovOver = lerp(f0, fov, u); }); }

  // Where a world point falls on screen, in -1..1 with y up. z < 0 is behind.
  project(p) {
    const f = sub(this.at, this.pos), fl = len(f) || 1, F = V(f.x / fl, f.y / fl, f.z / fl);
    let R = V(-F.z, 0, F.x); const rl = len(R) || 1; R = V(R.x / rl, 0, R.z / rl);
    const U = V(R.y * F.z - R.z * F.y, R.z * F.x - R.x * F.z, R.x * F.y - R.y * F.x), d = sub(p, this.pos);
    const z = d.x * F.x + d.y * F.y + d.z * F.z, a = this.g.aspect, fov = a < 1.3 ? Math.min(100, this.fov * lerp(1.45, 1, clamp((a - 0.45) / 0.85, 0, 1))) : this.fov, t = Math.tan(fov * Math.PI / 360);
    return { x: (d.x * R.x + d.z * R.z) / (z * t * a), y: (d.x * U.x + d.y * U.y + d.z * U.z) / (z * t), z };
  }
  // The world direction through a screen point.
  ray(x, y) {
    const f = sub(this.at, this.pos), fl = len(f) || 1, F = V(f.x / fl, f.y / fl, f.z / fl);
    let R = V(-F.z, 0, F.x); const rl = len(R) || 1; R = V(R.x / rl, 0, R.z / rl);
    const U = V(R.y * F.z - R.z * F.y, R.z * F.x - R.x * F.z, R.x * F.y - R.y * F.x), a = this.g.aspect, fov = a < 1.3 ? Math.min(100, this.fov * lerp(1.45, 1, clamp((a - 0.45) / 0.85, 0, 1))) : this.fov, t = Math.tan(fov * Math.PI / 360);
    const d = V(F.x + (R.x * x * a + U.x * y) * t, F.y + U.y * y * t, F.z + (R.z * x * a + U.z * y) * t), l = len(d); return V(d.x / l, d.y / l, d.z / l);
  }

  solve(dt) {
    const g = this.g;
    if (this.mode === 'drive') { this.s.fn(this, dt); }
    else if (this.mode === 'shot') {
      const s = this.s; s.t += dt; const u = s.dur ? s.ease(clamp(s.t / s.dur, 0, 1)) : 1;
      if (s.orbit) {
        const o = s.o, c = this.P(s.orbit), a = lerp(o.from ?? 0, o.to ?? 1.5, u), r = lerp(o.r ?? 6, o.r1 ?? o.r ?? 6, u), h = lerp(o.h ?? 1.5, o.h1 ?? o.h ?? 1.5, u);
        this.at = V(c.x, c.y + (o.lift || 0), c.z); this.pos = V(c.x + Math.sin(a) * r, c.y + h, c.z + Math.cos(a) * r); this.fov = o.fov || 45; this.roll = 0;
      } else if (s.p1) { this.pos = mix(s.p0(), s.p1(), u); this.at = mix(s.a0(), s.a1(), u); this.fov = lerp(s.f0, s.f1, u); this.roll = lerp(s.r0, s.r1, u); }
      else { this.pos = { ...s.p0() }; this.at = { ...s.a0() }; this.fov = s.f0; this.roll = s.r0; }
    } else {
      const p = this.subject(), o = this.opt;
      if (p) {
        const inp = g.input, k = p.isActor ? clamp(p.h / 1.8, 0.6, 1.3) : 1;
        if (o.fixed) this.yaw = o.yaw ?? this.yaw;
        else if (g.control !== 'none' || o.free) {
          if (inp.lx || inp.ly) { this.yaw -= inp.lx; this.pitch = clamp(this.pitch + inp.ly, o.pmin ?? -0.25, o.pmax ?? 1.0); this.userT = 0; }
          else { this.userT = (this.userT || 0) + dt; if (this.userT > 1.5 && p.speed > 1 && Math.abs(inp.x) > 0.3 && inp.y > -0.3) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt); }
        }
        if (o.yawRange) { const c = o.yaw ?? 0; this.yaw = c + clamp(wrap(this.yaw - c), -o.yawRange, o.yawRange); }
        const tall = g.aspect < 1 ? 1.3 : 1, dist = (o.dist ?? T.camDistM * k) * tall, hgt = o.height ?? T.camHeightM * (p.isActor ? p.h / 1.8 : 1);
        const sh = (o.shoulder ?? (o.fixed ? 0 : T.camShoulderM)) * (g.aspect < 1 ? 0.3 : 1);
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const tgt = V(p.x - fz * sh + fx * (o.ahead || 0), p.y + hgt, p.z + fx * sh + fz * (o.ahead || 0));
        this.pivot = this.snapNext || !this.pivot ? tgt : V(damp(this.pivot.x, tgt.x, o.lag || 14, dt), damp(this.pivot.y, tgt.y, 8, dt), damp(this.pivot.z, tgt.z, o.lag || 14, dt));
        const cp = Math.cos(this.pitch), want = V(this.pivot.x - fx * cp * dist, this.pivot.y + Math.sin(this.pitch) * dist, this.pivot.z - fz * cp * dist);
        const head = V(p.x, p.y + hgt, p.z), f = o.noclip ? 1 : g.world.cast(head, want, 'cam', 0.2);
        this.reach = this.snapNext || f < (this.reach ?? 1) ? f : damp(this.reach, f, 4, dt);
        this.pos = mix(head, want, Math.max(0.12, this.reach)); this.at = { ...this.pivot };
        if (this.reach < 0.98) this.at = mix(head, this.pivot, this.reach);
        this.fov = this.fovOver || o.fov || T.camFov; this.roll = 0;
      }
    }
    this.snapNext = false;
    if (this.from && this.blendT === 0 && this.mode === 'follow') {
      // never sweep through the hero on the way round behind them
      const p = this.subject(), A = this.from.pos, B = this.pos;
      if (p) { const dx = B.x - A.x, dz = B.z - A.z, l2 = dx * dx + dz * dz; if (l2 > 0.25) { const u = clamp(((p.x - A.x) * dx + (p.z - A.z) * dz) / l2, 0, 1); if (Math.hypot(A.x + dx * u - p.x, A.z + dz * u - p.z) < 0.9) { this.from = null; this.cuts++; } } }
    }
    if (this.from) {
      this.blendT += dt / this.blendD; const u = EASE.inOut(clamp(this.blendT, 0, 1));
      this.raw = { pos: this.pos, at: this.at };
      this.pos = mix(this.from.pos, this.pos, u); this.at = mix(this.from.at, this.at, u); this.fov = lerp(this.from.fov, this.fov, u); this.roll = lerp(this.from.roll, this.roll, u);
      if (u >= 1) this.from = null;
    }
    this.focus = len(sub(this.at, this.pos));
  }
}
