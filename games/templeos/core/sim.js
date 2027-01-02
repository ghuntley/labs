// Shared simulation frame for every program. Simulations are pure: they read an
// input record, advance by dt seconds and describe what to draw. No DOM, no WebGL.
import { T } from './tuning.js';
import { rng, clamp, damp, approach, wrap, turnTo, TAU } from './util.js';

/** Input record. x right+, y forward/up+. a/b/c held; pa/pb/pc pressed this step. */
export const blankInput = () => ({ x: 0, y: 0, a: false, b: false, c: false, pa: false, pb: false, pc: false, ra: false,
  lx: 0, ly: 0, px: 0, py: 0, down: false, rdown: false, click: false, rclick: false, up: false, moved: false, gx: 0, gy: 0, gz: 0, has: false, key: '', cmd: '', wheel: 0, touch: false, pick: -1 });

export const TEAM = ['#2fb8d8', '#d84ac0'];

export class Sim {
  constructor(o = {}) {
    this.o = o; this.seed = o.seed ?? 1; this.r = rng(this.seed); this.quick = !!o.quick; this.assist = o.assist ? 1 : 0;
    this.t = 0; this.state = 'play'; this.score = 0; this.endT = 0; this.why = ''; this.stars = 0;
    this.ents = []; this.events = []; this.lines = []; this.stat = []; this.props = []; this.blocks = [];
    this.world = { env: 'day' }; this.cam = { mode: 'fixed', pos: [0, 10, 10], at: [0, 0, 0], fov: T.fovDeg };
    this.me = null; this.ctl = { stick: true, a: '', b: '', c: '' }; this.hp = null; this.maxHp = 0; this.hurtT = 0; this.banner = ''; this.bannerT = 0;
    this.ui = null; this.uiRev = 0; this.labels = []; this.tags = []; this.wrev = 0; this.tone = 0; this.hint = ''; this.idleT = 0; this.progress = 0; this.streak = 0; this.streakT = -9; this.timers = [];
  }
  /** goal scaled down for quick test runs */
  n(v, q = 1) { return this.quick ? Math.min(v, q) : v; }
  add(e) { e.y ??= 0; e.x ??= 0; e.z ??= 0; e.ry ??= 0; this.ents.push(e); return e; }
  prop(m, x, z, o = {}) { const p = { m, x, z, y: this.h(x, z), ry: 0, ...o }; this.props.push(p); return p; }
  h(x, z) { return this.world.ground?.h ? this.world.ground.h(x, z) : 0; }
  fx(k, x, y, z, o) { if (this.events.length < 200) this.events.push({ k, x, y, z, ...o }); }
  sfx(n, v = 1) { if (this.events.length < 200) this.events.push({ k: 'sfx', n, v }); }
  say(text, sec = 2.5) { this.banner = text; this.bannerT = sec; }
  after(sec, f) { this.timers.push({ t: this.t + sec, f }); }
  line(a, b, c = '#ffffff', w = .05, solid = false) { this.lines.push({ a, b, c, w, solid }); }
  /** A block of scenery; y is the centre. */
  box(x, y, z, w, h, d, mat = 'castle', o = {}) { const b = { x, y, z, w, h, d, mat, ...o }; this.blocks.push(b); return b; }
  /** A floating marker for this frame. Words and numbers are listed at the edge of the screen and only `mark` stays in the world. */
  tag(text, x, y, z, k = '', mark) { this.tags.push({ text, x, y, z, k, mark }); }
  /** Ask the view to rebuild the world. */
  rebuild() { this.wrev++; this.props = []; this.blocks = []; this.ents = []; this.emitters = []; }
  stop(ms = T.hitStopMs) { this.fx('stop', 0, 0, 0, { v: ms / 1000 }); }
  circle(x, y, z, r, c = '#ffffff', w = .05, n = 32, axis = 'y') {
    const P = a => (axis === 'y' ? [x + Math.cos(a) * r, y, z + Math.sin(a) * r] : [x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
    for (let i = 0; i < n; i++) this.line(P(i / n * TAU), P((i + 1) / n * TAU), c, w);
  }
  shake(v) { this.fx('shake', 0, 0, 0, { v }); }
  setUI(ui) { this.ui = ui; this.uiRev++; }
  award(pts, e) {
    this.score = Math.max(0, Math.round(this.score + pts)); this.idleT = 0;
    this.streak = this.t - this.streakT < 3 ? this.streak + 1 : 0; this.streakT = this.t;
    if (e) this.fx('pts', e.x, (e.y || 0) + 1.5, e.z, { v: pts });
  }
  setHp(v) { this.hp = this.maxHp = v; }
  hurt(d = 1, why = '') {
    if (this.hurtT > 0 || this.state !== 'play') return false;
    if (this.assist) d *= .5;
    this.hp = Math.max(0, this.hp - d); this.hurtT = T.mercySec * (this.maxHp > 20 ? .2 : 1);
    this.fx('hurt', 0, 0, 0, { v: d / this.maxHp }); this.sfx('hurt'); this.shake(.4);
    if (this.hp <= 0) this.lose(why);
    return true;
  }
  win(why = '', stars = 1) {
    if (this.state !== 'play') return; this.state = 'won'; this.why = why; this.stars = clamp(stars, 1, 3); this.progress = 1;
    this.fx('win', 0, 0, 0); this.sfx('win');
  }
  lose(why = '') { if (this.state !== 'play') return; this.state = 'lost'; this.why = why; this.fx('lose', 0, 0, 0); this.sfx('lose'); }
  /** stars for beating par (lower is better) */
  par(v, par) { return v <= par * .7 ? 3 : v <= par ? 2 : 1; }
  tick(dt, inp) {
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.banner = '';
    if (this.state !== 'play') { this.endT += dt; this.idle?.(dt); return; }
    this.lines.length = 0; this.tags.length = 0;
    this.t += dt; this.idleT += dt; this.hurtT -= dt;
    if (this.timers.length) { const due = this.timers.filter(q => q.t <= this.t); if (due.length) { this.timers = this.timers.filter(q => q.t > this.t); for (const q of due) q.f(); } }
    this.step(dt, inp);
    if (this.state === 'won') this.progress = 1;
    for (const e of this.ents) if (e.flash) e.flash = Math.max(0, e.flash - dt / T.flashSec);
    if (this.ents.some(e => e.dead)) this.ents = this.ents.filter(e => !e.dead);
  }
  step() {}
  hud() { return []; }
  bot() { return blankInput(); }
  /** where other pilgrims see this player */
  pose() { const m = this.me; return m ? { x: m.x, y: m.y, z: m.z, ry: m.ry } : { x: 0, y: 0, z: 0, ry: 0 }; }
}

// ---------------------------------------------------------------- helpers
export const inp = o => Object.assign(blankInput(), o);

/** Camera-relative walking on the ground plane with quick start and quicker stop. */
export function walk(e, dt, I, { speed = T.walkMps, camYaw = 0, face = true, bounds } = {}) {
  let x = I.x, y = I.y; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  // camYaw: direction the camera looks (yaw convention)
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw), tx = (fx * y - fz * x) * speed, tz = (fz * y + fx * x) * speed;
  e.vx ??= 0; e.vz ??= 0;
  const moving = l > .05, rate = speed / (moving ? T.accelSec : T.stopSec) * ((tx * e.vx + tz * e.vz) < 0 ? T.turnBoost : 1);
  e.vx = approach(e.vx, tx, rate * dt); e.vz = approach(e.vz, tz, rate * dt);
  e.x += e.vx * dt; e.z += e.vz * dt; e.speed = Math.hypot(e.vx, e.vz);
  if (face && e.speed > .3) e.ry = turnTo(e.ry, Math.atan2(e.vx, e.vz), T.turnRatePerSec * dt);
  if (bounds) { e.x = clamp(e.x, bounds[0], bounds[1]); e.z = clamp(e.z, bounds[2], bounds[3]); }
  return e;
}
/** Tank-style or first-person movement. */
export function drive(e, dt, I, { speed = 5, turn = T.keyTurnRadPerSec, back = .6 } = {}) {
  e.ry = wrap(e.ry - I.x * turn * dt - I.lx);
  e.speed = damp(e.speed || 0, I.y * speed * (I.y < 0 ? back : 1), 10, dt);
  e.x += Math.sin(e.ry) * e.speed * dt; e.z += Math.cos(e.ry) * e.speed * dt; return e;
}
/** Jump from height and time to apex, with coyote time and buffering. */
export function jumper() { return { vy: 0, ground: true, coyote: 0, buf: 0, cut: false }; }
export function jumpStep(j, e, dt, press, held, floor = 0) {
  const g = 2 * T.jumpHeightM / T.jumpApexSec ** 2, v0 = 2 * T.jumpHeightM / T.jumpApexSec;
  j.coyote = j.ground ? T.coyoteMs / 1000 : j.coyote - dt; j.buf = press ? T.jumpBufferMs / 1000 : j.buf - dt;
  let jumped = false;
  if (j.buf > 0 && j.coyote > 0) { j.vy = v0; j.ground = false; j.coyote = 0; j.buf = 0; j.cut = false; jumped = true; }
  if (!j.ground) {
    if (!held && j.vy > 0 && !j.cut) { j.vy *= T.jumpCutMul; j.cut = true; }
    j.vy = Math.max(-40, j.vy - g * (j.vy < 0 ? T.fallGravityMul : 1) * dt); e.y += j.vy * dt;
    if (e.y <= floor && j.vy <= 0) { e.y = floor; j.vy = 0; j.ground = true; j.landed = true; } else j.landed = false;
  } else { j.landed = false; if (e.y > floor + .05) j.ground = false; else e.y = floor; }
  return jumped;
}
/** One queued action. */
export class Buffer {
  constructor(ms = T.actionBufferMs) { this.w = ms / 1000; this.t = -1; }
  press(now) { this.t = now; }
  take(now, ok) { if (ok && this.t >= 0 && now - this.t <= this.w + 1e-9) { this.t = -1; return true; } return false; }
  clear() { this.t = -1; }
}
export function nearest(list, p, f = () => true) { let b = null, bd = Infinity; for (const e of list) { if (e.dead || !f(e)) continue; const d = (e.x - p.x) ** 2 + (e.z - p.z) ** 2; if (d < bd) { bd = d; b = e; } } return b; }
/** Stick input that walks e toward p for a camera looking along camYaw. */
export function steer(e, p, camYaw = Math.PI, stop = .3) {
  const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz); if (d < stop) return { x: 0, y: 0 };
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw); return { x: (-fz * dx + fx * dz) / d, y: (fx * dx + fz * dz) / d };
}
export function steerDrive(e, p) { const a = wrap(Math.atan2(p.x - e.x, p.z - e.z) - e.ry); return { x: clamp(-a * 3, -1, 1), y: Math.abs(a) < 1.2 ? 1 : .2, err: a }; }
export function ring(r, n, R0, R1, f) { for (let i = 0; i < n; i++) { const a = r() * TAU, d = r.range(R0, R1); f(Math.sin(a) * d, Math.cos(a) * d, i); } }
/** Scatter scenery outside or inside an area. */
export function dress(s, kinds, n, R0, R1, { cx = 0, cz = 0, s0 = .8, s1 = 1.3, avoid } = {}) {
  const r = rng(s.seed * 7 + n);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r.range((R0 / R1) ** 2, 1)) * R1, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
    const m = r.pick(kinds), sc = r.range(s0, s1), ry = r() * TAU;
    if (avoid && avoid(x, z)) continue;
    s.prop(m, x, z, { s: sc, ry, lod: 1 });
  }
}
/** Top-down style camera framing a w x d area. */
export const topCam = (w, d, tilt = .95, at = [0, 0, 0]) => ({ mode: 'frame', w, d, tilt, at, fov: 45 });
/** Pointer on the ground, or a keyboard-driven cursor. */
export function cursor(s, I, dt, w, d, speed = 20) {
  const c = s.cur ||= { x: 0, z: 0 };
  if (I.x || I.y) { c.x += I.x * speed * dt; c.z -= I.y * speed * dt; c.kb = true; }
  else if (I.has && (!c.kb || I.moved || I.click)) { c.x = I.gx; c.z = I.gz; c.kb = false; }
  c.x = clamp(c.x, -w, w); c.z = clamp(c.z, -d, d); return c;
}

/** Pointer on a vertical plane, or a keyboard-driven cursor. */
export function cursorXY(s, I, dt, b, speed = 12) {
  const c = s.cur ||= { x: (b[0] + b[1]) / 2, y: (b[2] + b[3]) / 2 };
  if (I.x || I.y) { c.x += I.x * speed * dt; c.y += I.y * speed * dt; c.kb = true; }
  else if (I.has && (!c.kb || I.moved || I.click)) { c.x = I.gx; c.y = I.gy; c.kb = false; }
  c.x = clamp(c.x, b[0], b[1]); c.y = clamp(c.y, b[2], b[3]); return c;
}
/** Side-on camera framing a w x h rectangle on the z = 0 plane. */
export const sideCam = (w, h, at = [0, h / 2, 0], o = {}) => ({ mode: 'frame', w, d: 0, h: h / 2, tilt: .06, at, fov: 40, ...o });
export const clickAt = (x, z, o) => inp({ has: true, gx: x, gz: z, click: true, down: true, moved: true, ...o });
export const clickXY = (x, y, o) => inp({ has: true, gx: x, gy: y, click: true, down: true, moved: true, ...o });
/** Move e toward p at speed; returns remaining distance. */
export function goTo(e, p, speed, dt, stop = 0) {
  const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
  if (d <= stop + 1e-6) { e.speed = 0; return d; }
  const m = Math.min(d - stop, speed * dt); e.x += dx / d * m; e.z += dz / d * m; e.speed = speed;
  e.ry = turnTo(e.ry || 0, Math.atan2(dx, dz), 10 * dt); return d - m;
}
/** Play a one-shot clip on a person. */
export function act(e, clip, len = .8) { e.clip = clip; e.ct = 0; e.actLen = len; }
export function actStep(e, dt) { if (e.actLen) { e.ct += dt; if (e.ct >= e.actLen) { e.clip = undefined; e.ct = undefined; e.actLen = 0; } } }
/** Push e out of circular obstacles [{x,z,r}]. */
export function collide(e, obs, r = .4) {
  for (const o of obs) { const dx = e.x - o.x, dz = e.z - o.z, m = o.r + r, d2 = dx * dx + dz * dz; if (d2 < m * m && d2 > 1e-8) { const d = Math.sqrt(d2); e.x = o.x + dx / d * m; e.z = o.z + dz / d * m; } }
}
/** Third-person orbit: drag to turn. Returns the camera yaw for walk(). */
export function orbit(s, I, dt) {
  s.camYaw = wrap((s.camYaw ?? Math.PI) - I.lx); s.cam.yaw = s.camYaw;
  if (I.ly) s.cam.pitch = clamp((s.cam.pitch ?? .25) + I.ly, .02, 1.2);
  return s.camYaw;
}
/** A share drawn as pips, for markers in the world. */
export const pips = (v, n = 5) => { const k = Math.max(v > 0 ? 1 : 0, Math.min(n, Math.round(v * n))); return '▮'.repeat(k) + '▯'.repeat(n - k); };
export const bar = (l, v, c) => ({ l, bar: clamp(v, 0, 1), c });
