// Helpers shared by activities.
import { clamp, damp, lerp, wrap, v3 } from '../core/util.js';
import { ON } from '../core/tuning.js';
import { clip } from '../core/clips.js';
import { FEEL, SWITCH } from './tuning.js';

export { FEEL, SWITCH };

// The original tuning table, kept for anything that reads it.
export const K = {
  flySteer: 1.5, flyLag: 6, aimSpeed: FEEL.aim.stickNdcPerS, aimAssist: FEEL.aim.assistNdc, fireGapS: 0.35, foeGapS: 1.8, foeWindS: 0.7, boltMps: 22, heroHp: 100,
  swingS: 0.42, parryS: 0.35, dodgeS: 0.45, reachM: 2.1, laneLeadS: 1.4,
};
export const hpBar = (label, v, color = '#5ad06a') => ({ label, v: clamp(v, 0, 1), color });
export const healthBar = (label, v) => hpBar(label, v, v < 0.3 ? '#ff5a4a' : v < 0.55 ? '#ffb040' : '#5ad06a');
export const grade = k => (k >= 0.85 ? 'perfect' : k >= 0.55 ? 'good' : 'ok');
export function finish(g, k) { return g.rate(grade(k), 3); }

// ------------------------------------------------------------ difficulty and comfort
export const win = g => g.diff.window * (g.assist ? FEEL.assistWindowK : 1);
export const retakes = g => (g.playFails?.scene === g.sceneI ? g.playFails.n : 0);
export const ease = g => (SWITCH.adaptive ? 1 - Math.min(FEEL.retryEaseMaxK, retakes(g) * FEEL.retryEaseK) : 1);
export const isTouch = I => I.device === 'touch';
export const isSoft = (g, s) => !!s.o.soft || (SWITCH.adaptive && s.o.soft !== false && retakes(g) >= 3);
// Comfort for camera motion, mirrored from the viewer's settings by the view.
export const motion = g => g.playComfort?.motion ?? 1;
export const shakeK = g => g.playComfort?.shake ?? 1;

// ------------------------------------------------------------ lifecycle
// Wraps an activity with shared bookkeeping: local timers, an outro beat and a blooper beat.
export function activity(def) {
  const A = { ...def };
  A.init = function (g, s, o) {
    s.q = []; s.fxq = []; s.fxn = 0; s.loops = []; s.ems = []; s.moves = []; s.mercy = 0; s.out = null; s.cutT = null; s.idle = 0; s.flubs = 0; s.gates = {}; s.base = o;
    s.kind = def.id; s.wounds = 0;
    if (o.preset && def.presets?.[o.preset]) { s.o = o = { ...def.presets[o.preset], ...o }; }
    def.init?.call(A, g, s, o);
    if (s.maxHp === undefined && s.hp !== undefined) s.maxHp = s.hp;
    if (o.buttons) Object.assign(g.activity.buttons, o.buttons);
  };
  A.update = function (g, s, dt, I) {
    s.I = I;
    if (I.x || I.y || I.hit.a || I.hit.b || I.hit.c || I.down.a || I.down.b || (I.pointer && (I.ax !== s.lax || I.ay !== s.lay))) s.idle = 0; else s.idle += dt;
    s.lax = I.ax; s.lay = I.ay;
    s.mercy -= dt;
    tick(g, s, dt);
    if (s.cutT !== null) {
      s.cutT -= dt; def.coast?.call(A, g, s, dt);
      if (s.cutT <= 0) { stopLoops(s); g.playFails = { scene: g.sceneI, n: retakes(g) + 1 }; g.fail(s.cutWhy); }
      return;
    }
    if (s.out) {
      s.out.t -= dt; def.coast?.call(A, g, s, dt);
      if (s.out.t <= 0 || (s.out.t < s.out.d - 0.4 && I.hit.n)) return finish(g, s.out.k);
      return;
    }
    const r = def.update.call(A, g, s, dt, I);
    if (s.cutT !== null) return;
    return r;
  };
  A.bot = function (g, s, I, dt) { if (s.out || s.cutT !== null || !s.q) return; def.bot?.call(A, g, s, I, dt || 1 / 60); };
  A.end = function (g, s, r) {
    s.over = true; s.q = [];
    for (const m of s.moves || []) settle(g, m);
    s.moves = [];
    stopLoops(s); for (const e of s.ems || []) e.stop();
    if (s.slowed) { g.slow = 1; g.slowN = (g.slowN || 0) + 1; }
    if (s.qte && g.qte === s.qte) g.qte = null;
    if (s.posted) g.post(s.posted, 0.3);
    if (s.clock?.own && g.timer === s.clock) g.timer = null;
    def.end?.call(A, g, s, r);
    if (r === 'perfect' || r === 'good' || r === 'ok') g.playFails = null;
  };
  return A;
}

function tick(g, s, dt) {
  if (s.q.length) {
    const due = []; s.q = s.q.filter(e => ((e.t -= dt) <= 0 ? (due.push(e), false) : true));
    for (const e of due) e.fn();
  }
  if (s.moves.length) s.moves = s.moves.filter(m => stepMove(g, m, dt));
  if (s.fxq.length && s.t - s.fxq[0].t > 1.5) s.fxq = s.fxq.filter(e => s.t - e.t < 1.5);
}
// Run fn later, only while this activity lasts.
export function later(s, t, fn) { const e = { t, fn }; s.q.push(e); return () => { e.fn = () => {}; }; }
// A note for the view: bursts, flashes, kicks. Never read back by the simulation.
export function cue(s, k, d = {}) { if (s.fxq) s.fxq.push({ n: ++s.fxn, t: s.t, k, ...d }); }
// True at most once every `gap` seconds for a key.
export function gate(s, k, gap) { if (!s.gates) return true; if ((s.gates[k] ?? -99) + gap > s.t) return false; s.gates[k] = s.t; return true; }

export function hold(g, s, name, vol = 0.5, rate = 1) {
  if (!g.loop || s.o.loops === false) return { set() {}, stop() {} };
  const h = g.loop(name, vol, rate); let lv = vol, lr = rate, lt = -1;
  const H = { h, set(v, r = lr) { if (s.t - lt < 0.1 || (Math.abs(v - lv) < 0.03 && Math.abs(r - lr) < 0.02)) return; lv = v; lr = r; lt = s.t; h.set(v, r); }, stop() { if (!H.dead) { H.dead = true; h.stop(); } } };
  s.loops.push(H); return H;
}
function stopLoops(s) { for (const h of s.loops || []) h.stop(); s.loops = []; }
export function emit(g, s, name, at, o) { const e = g.emitter(name, at, o); s.ems.push(e); return e; }
export function post(g, s, o, dur = 0.3) { s.posted ||= {}; for (const k in o) if (!(k in s.posted)) s.posted[k] = g.grade[k] || 0; g.post(o, dur); }

// Finish with a beat to enjoy it. Returns what update() should return.
// Routine chores and brief tasks pass quietly; a showpiece earns a hand.
const QUIET = new Set(['keypad', 'steps', 'scrub', 'search', 'sneak', 'scan', 'mash']);
const earnsOvation = (g, s) => !QUIET.has(s.kind) && s.t >= FEEL.ovationMinS && g.time - (g.ovated ?? -99) > FEEL.ovationGapS && !/^(sad|romance|tension|sneak)$/.test(g.music_ || '');
export function done(g, s, k, o = {}) {
  if (s.out) return;
  s.score01 = clamp(k, 0, 1);
  const d = o.t ?? FEEL.outroS;
  s.marks = []; s.reticle = null; g.prompt = null; if (s.qte && g.qte === s.qte) g.qte = null;
  if (s.clock?.own && g.timer === s.clock) g.timer = null;
  if (o.sfx !== null) g.sfx(o.sfx || (k >= 0.85 ? 'perfect' : k >= 0.55 ? 'good' : 'accept'), { vol: 0.6 });
  if (k >= 0.85 && o.crowd !== false && (s.o.crowd || earnsOvation(g, s))) { g.ovated = g.time; crowd(g, s, 'applause', 0.45, true); }
  o.fn?.();
  if (g.quick || !SWITCH.outro || s.o.outro === false || d <= 0) return finish(g, k);
  s.out = { k, t: d, d };
  if (g.control === 'walk') { s.wasWalk = true; g.control = 'none'; if (g.player) g.player.ctl = null; }
}
// The take is blown. Shows the mishap, then the director calls cut.
export function blow(g, s, why, fn) {
  if (s.cutT !== null && s.cutT !== undefined) return true;
  if (s.clock?.own && g.timer === s.clock) g.timer = null;
  s.cutWhy = s.o.fail || why;
  say(g, s, 'fail');
  if (g.quick || !SWITCH.blooper || !s.q) { stopLoops(s); g.playFails = { scene: g.sceneI, n: retakes(g) + 1 }; g.fail(s.cutWhy); return true; }
  s.cutT = FEEL.blooperS; s.marks = []; s.reticle = null; g.prompt = null;
  if (s.qte && g.qte === s.qte) g.qte = null;
  if (g.control === 'walk') { g.control = 'none'; if (g.player) g.player.ctl = null; }
  g.sfx('wahwah', { vol: 0.6 });
  if (fn) fn(); else if (g.player && !seated(g.player) && !g.player.fixed) { g.player.do('knock'); g.fx('stars', { at: g.player.head }); }
  return true;
}
// Out of time or out of chances. Soft activities carry on with a shrug.
export function lose(g, s, why, k = 0.3, fn) {
  if (isSoft(g, s)) { say(g, s, 'fail'); g.sfx('wahwah', { vol: 0.5 }); return done(g, s, Math.min(k, 0.5), { sfx: null, crowd: false }); }
  blow(g, s, why, fn);
}

// Damage the hero inside an activity. Returns true when out.
export function damage(g, s, n, o = {}) {
  const max = s.maxHp || s.o.hp || K.heroHp;
  if (SWITCH.mercy && s.mercy > 0 && !o.force) return false;
  let d = n * g.diff.hurt * (g.assist ? FEEL.assistHurtK : 1) * ease(g);
  if (SWITCH.lastSliver && s.hp < max * FEEL.lastSliverK) d *= FEEL.lastSliverHurtK;
  // one blow never ends a healthy run
  if (SWITCH.lastSliver && d >= s.hp && s.hp > max * 0.3) d = s.hp - 1;
  s.hp -= d; s.mercy = FEEL.mercyS; s.wounds = (s.wounds || 0) + 1; s.hurtAt = s.t;
  g.hurt(o.k ?? 0.5); g.sfx(o.sfx || 'thud', { vol: 0.6 });
  cue(s, 'hurt', { k: d / max });
  if (s.hp <= 0) {
    s.hp = 0;
    if (isSoft(g, s)) {
      s.hp = Math.max(1, max * FEEL.secondWindK); s.winds = (s.winds || 0) + 1; s.mercy = 2;
      toast(g, s, 'Second wind! The stunt double stepped in.', true); g.sfx('powerUp', { vol: 0.5 }); say(g, s, 'wind');
      return false;
    }
    return blow(g, s, o.why || 'Cut! Somebody call the stunt double.', o.fn);
  }
  return false;
}
export const health = s => clamp(s.hp / (s.maxHp || K.heroHp) - (s.winds || 0) * 0.5, 0, 1);

// ------------------------------------------------------------ feedback
export function stop(g, t = FEEL.stopLightS) { if (SWITCH.hitStop) g.hitStop(t); }
export function slowmo(g, s, k = FEEL.slowK, t = FEEL.slowS) { if (!SWITCH.slowmo || g.quick || s.o.slowmo === false) return; s.slowed = true; g.slowmo(k, t); }
export function refuse(g, s) { if (gate(s, 'refuse', FEEL.refuseGapS)) { g.sfx('click', { vol: 0.35, rate: 0.6 }); cue(s, 'refuse'); } }
export function toast(g, s, text, force) { if (!SWITCH.toasts || s.o.toasts === false) return; if (!force && g.line) return; if (force || gate(s, 'toast', FEEL.toastGapS)) g.toast(text); }
export function crowd(g, s, name = 'laugh', vol = 0.4, force) { if (!SWITCH.crowd || !ON.laugh || s.o.crowd === false) return; if (force || gate(s, 'crowd', FEEL.crowdGapS)) { s.gates.crowd = s.t; g.sfx(name, { vol }); } }
export function hint(g, s, text, dur = 4) { if (SWITCH.hints && s.o.hints !== false && !g.auto) g.hint(text, dur); }
// Count a flub and offer help once it keeps happening.
export function flub(g, s, text) { s.flubs = (s.flubs || 0) + 1; if (text && s.flubs % FEEL.hintAfterMisses === 0) hint(g, s, text); }
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
export const streakRate = n => 2 ** (SCALE[clamp(n, 0, Math.min(SCALE.length - 1, FEEL.streakMaxSteps))] / 12);
// A small reward that does not flood the rating tally.
export function bonus(g, s, n, why, r) { g.award(n, why); if (r) g.emit('rate', { r, streak: g.streak }); }
export function quip(g, s, list, force) { if (list?.length) toast(g, s, bag(g, s, list), force); }
// Draw without repeating until the bag is empty.
export function bag(g, s, list) {
  s.bags ||= new Map(); let b = s.bags.get(list);
  if (!b || !b.length) { b = list.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(g.rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } if (b.length > 1 && b[b.length - 1] === s.lastPick) b.unshift(b.pop()); s.bags.set(list, b); }
  return (s.lastPick = b.pop());
}
export function foeBark(g, s, group, chance = 0.5) {
  if (!SWITCH.foeBarks || s.o.foeBarks === false || !g.lines[group] || g.line || g.quick) return;
  if (g.rand() < chance && gate(s, 'foeBark', FEEL.barkGapS)) g.bark(group);
}

// ------------------------------------------------------------ input
// Move a screen cursor with stick or pointer.
export function cursor(s, I, dt, speed = K.aimSpeed) {
  if (I.pointer && !I.x && !I.y) { s.cx = damp(s.cx, I.ax, 25, dt); s.cy = damp(s.cy, I.ay, 25, dt); }
  else { s.cx = clamp(s.cx + I.x * speed * dt, -0.95, 0.95); s.cy = clamp(s.cy + I.y * speed * 1.3 * dt, -0.9, 0.9); }
}
export const fire = I => I.down.a || I.hit.a;
// A buffered press that is only consumed when it can be used.
export const want = (I, b, buf = FEEL.bufferS) => !!I.hit[b] || (buf > 0 && I.age[b] <= buf);
export const use = (I, b, ok = true, buf = FEEL.bufferS) => (ok && want(I, b, buf) ? I.take(b, buf) : false);
export function shapeStick(x, y, p = 1.4) { const m = Math.hypot(x, y); if (m < 1e-4) return [0, 0]; const k = Math.min(1, m) ** p / m; return [x * k, y * k]; }
// Effort from mashing, holding (accessibility) or the autopilot. Returns presses' worth this step.
export function effort(g, I, dt, b = 'a', holdPerS = 6) {
  let e = I.take(b) ? 1 : 0;
  if (I.down[b] && (g.o.holdToMash || g.assist || g.auto)) e = Math.max(e, holdPerS * dt * (g.assist ? 1.2 : 1));
  return e;
}
// Borrow the engine's timing ring at the bottom of the screen.
export function ring(g, s, o) {
  if (!o) { if (s.qte && g.qte === s.qte) g.qte = null; s.qte = null; return null; }
  if (!s.qte || s.qte.kind !== o.kind || s.qte.label !== o.label) { if (g.qte && g.qte !== s.qte) return null; if (g.aspect > 1.6 && g.ui.hint && !s.o.hint) g.ui.hint = null; s.qte = g.qte = { kind: 'tap', b: 'a', label: '', t: 0, v: 0, dur: 1, win: 0.2 }; }
  return Object.assign(s.qte, o);
}

// ------------------------------------------------------------ things
let n = 0; export const uid = p => `${p}_${++n}`;
export function temp(g, s, id, o) { const p = g.prop(uid(id), o); (s.temps ||= []).push(p); return p; }
// A prop the activity's own view draws.
export function dressed(g, s, kind, o) { const p = temp(g, s, kind, { shape: 'none', ...o, dress: kind }); (s.dressed ||= []).push(p); return p; }
export function actor(g, s, id, cast, at, o) { const a = g.spawn(uid(id), cast, at, o); (s.temps ||= []).push(a); return a; }
export function sweep(s, keep) { for (const t of s.temps || []) if (!t.gone && !(keep && t.isActor)) t.remove(); s.temps = []; s.dressed = []; }
export const say = (g, s, k) => { const b = s.o.barks?.[k]; if (b) g.bark(b); s.o.on?.[k]?.(g, s); };
export const has = (s, k) => !!(s.o.barks?.[k] || s.o.on?.[k]);

const SEATED = ['sit', 'drive', 'ride', 'type', 'eat', 'drums', 'organ', 'tied', 'lie', 'sleep', 'faint'];
export const seated = a => SEATED.includes(a.loop);
// Play a move so that it lands `at` seconds from now.
export function strike(a, name, at = 0.08, o = {}) {
  const c = clip(name), speed = o.speed || clamp(c.d / (o.len || 0.45), 1, 2.2);
  const p = a.do(name, { speed, ...o });
  if (a.act && a.act.name === name) a.act.t = clamp(c.hit - at * speed, 0, c.d * 0.8);
  return p;
}
// Hold the wind-up of a move, creeping toward the blow over `dur`.
export function windUp(a, name, dur) {
  const c = clip(name); a.do(name, { speed: Math.max(0.05, (c.hit * 0.8) / Math.max(0.05, dur)) });
  if (a.act) a.act.wind = true;
}
export function release(a, name, speed = 1.6) {
  if (a.act && a.act.name === name && a.act.wind) { a.act.wind = false; a.act.speed = speed; a.act.t = Math.max(a.act.t, a.act.hit - 0.04); }
  else strike(a, name, 0.04, { speed });
}
export function mood(a, m, t = 1.5, k = 2) { if (a?.isActor) { a.feel(m, k); a.moodT = t; } }

// ------------------------------------------------------------ ground movement
// The furthest clear point from `a` along a direction.
export function clearTo(g, a, dx, dz, dist, r = 0.35) {
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  let x = a.x, z = a.z; const steps = Math.max(1, Math.ceil(dist / 0.25));
  for (let i = 1; i <= steps; i++) {
    const q = { x: x + dx * dist / steps, y: a.y, z: z + dz * dist / steps };
    g.world.collide(q, r);
    if (Math.abs(g.world.ground(q.x, q.z, a.y + 0.5) - a.y) > 0.8 && !g.set.terrain) break;
    x = q.x; z = q.z;
  }
  return { x, y: a.y, z };
}
// Shove an actor across the floor without leaving it hanging if the activity ends.
export function shove(g, s, a, to, dur = FEEL.knockS, arc = 0) {
  if (!a || a.fixed || a.attach) return;
  s.moves = s.moves.filter(m => m.a !== a);
  if (a.path) a.stop();
  const m = { a, x: a.x, y: a.y, z: a.z, tx: to.x, tz: to.z, t: 0, dur: Math.max(0.01, dur), arc, was: a.driven };
  a.driven = true; a.vx = a.vz = 0; s.moves.push(m); return m;
}
export function knock(g, s, a, from, dist = FEEL.knockM, dur = FEEL.knockS, arc = 0) {
  return shove(g, s, a, clearTo(g, a, a.x - from.x, a.z - from.z, dist), dur, arc);
}
function stepMove(g, m, dt) {
  const a = m.a; if (a.gone) return false;
  m.t = Math.min(1, m.t + dt / m.dur); const u = m.arc ? m.t : 1 - (1 - m.t) ** 3;
  a.x = lerp(m.x, m.tx, u); a.z = lerp(m.z, m.tz, u);
  a.y = g.world.ground(a.x, a.z, m.y + 0.5) + Math.sin(m.t * Math.PI) * m.arc;
  if (m.t >= 1) { settle(g, m); return false; }
  return true;
}
function settle(g, m) { const a = m.a; if (a.gone) return; a.x = m.tx; a.z = m.tz; a.y = g.world.ground(a.x, a.z, m.y + 0.5); a.driven = !!m.was; a.speed = 0; }
export const moving = (s, a) => s.moves.some(m => m.a === a);
// World direction of the stick.
export function stickDir(g, I) {
  const l = Math.hypot(I.x, I.y); if (l < 0.2) return null;
  const yaw = g.camYaw(), fx = I.x / l, fy = I.y / l;
  return { x: Math.sin(yaw) * fy - Math.cos(yaw) * fx, z: Math.cos(yaw) * fy + Math.sin(yaw) * fx };
}
export const fwd = a => ({ x: Math.sin(a.yaw), z: Math.cos(a.yaw) });
export const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function open(g, t, r = 0.4) { const p = g.free(t, r); return { x: p[0], y: p[1], z: p[2], yaw: p[3] }; }
export function onScreen(g, p, m = 1) { const c = g.cam.project(p); return c.z > 0 && Math.abs(c.x) < m && Math.abs(c.y) < m; }
// Screen distance in units of half the screen height.
export const sdist = (g, ax, ay, bx, by) => Math.hypot((ax - bx) * g.aspect, ay - by);

// Autopilot walking that recovers quietly instead of reporting a snag.
export function nav(g, s, t, dt = 1 / 60, k = 1) {
  const p = g.player, q = g.pos(t), I = g.input;
  const N = s.nav ||= { t: 0, path: null, goal: null, chk: 0, x: p.x, z: p.z, last: -1, snags: 0 };
  if (s.t - N.last > 0.25) { N.chk = 0; N.x = p.x; N.z = p.z; N.path = null; }
  N.last = s.t; N.t -= dt;
  if (!N.path || N.t <= 0 || flat(N.goal, q) > 1.5) { N.t = 0.5; N.goal = { x: q.x, z: q.z }; N.path = g.world.path(p, q); }
  let w = N.path[0];
  while (N.path.length > 1 && flat(w, p) < 0.35) { N.path.shift(); w = N.path[0]; }
  const dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz) || 1, yaw = g.camYaw();
  I.y = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d * k; I.x = (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / d * k;
  N.chk += dt;
  if (N.chk > 1.5) {
    if (Math.hypot(N.x - p.x, N.z - p.z) < 0.4 && g.speedK > 0.1) {
      N.snags++;
      const f = d < 2 || N.snags > 2 ? 1 : 1.5 / d, to = N.snags > 2 ? q : { x: p.x + dx * f, z: p.z + dz * f };
      const o = open(g, [to.x, p.y, to.z], 0.3); p.x = o.x; p.z = o.z; p.y = g.world.ground(o.x, o.z, p.y + 1); N.path = null;
    } else N.snags = 0;
    N.chk = 0; N.x = p.x; N.z = p.z;
  }
}
// Point the stick straight along a world direction.
export function push(g, I, dx, dz, k = 1) { const d = Math.hypot(dx, dz) || 1, yaw = g.camYaw(); I.y = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d * k; I.x = (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / d * k; }

// Remember and restore what an actor was doing.
export function keep(a) { return a && { a, held: a.held.R, heldL: a.held.L, loop: a.loop, strafe: a.strafe, look: a.lookAt, solid: a.solid }; }
export function restore(k, o = {}) {
  if (!k || k.a.gone) return; const a = k.a;
  if (o.held !== false) { a.hold(k.held); a.hold(k.heldL, 'L'); }
  if (o.loop !== false) a.pose(k.loop);
  a.strafe = !!k.strafe; a.roll = 0; if (o.look !== false) a.lookAt = k.look;
}
export const up = (p, h) => v3(p.x, p.y + h, p.z);
export const angle = (a, b) => Math.abs(wrap(a - b));

// ------------------------------------------------------------ helpers for the walking games
// Pull the follow camera back for games played on foot.
export function walkCam(g, s, D) {
  const o = s.o; if (o.keepCam || o.cam === false) return;
  const base = { ...(g.heroCam || {}) }, tight = g.set.room && base.dist && base.dist < 3.5;
  const room = g.set.room, cap = room ? Math.max(3.5, (room[4] - room[1]) * 1.1) : 99;
  s.camO = { ...base, dist: tight ? base.dist + 0.5 : Math.max(base.dist || 0, Math.min(D.dist, cap)), pitch: tight ? base.pitch ?? 0.2 : D.pitch, fov: base.fov || D.fov || 55, ...(o.cam || {}), blend: 0.5 };
  if (!base.fixed && !base.yawRange && o.cam?.yaw === undefined) delete s.camO.yaw;
  g.cam.follow(s.camO);
}
export function walkCamEnd(g, s) { if (s.camO && g.cam.opt === s.camO && g.cam.mode === 'follow') { const c = { ...(g.heroCam || {}) }; if (!c.fixed && !c.yawRange) delete c.yaw; g.cam.follow({ ...c, blend: 0.6 }); } }
// A point resting on the floor.
export function onFloor(g, t) { const p = g.spot(t); return { x: p.x, y: g.set.floor === null ? p.y : g.world.ground(p.x, p.z, p.y + 0.5), z: p.z, yaw: p.yaw }; }
// Open floor scattered around a centre, spread apart and reachable from `from`.
export function scatter(g, c, n, r0, r1, o = {}) {
  const out = [], from = o.from || c, gap = o.gap || 2.5;
  for (let tries = 0; out.length < n && tries < n * 60; tries++) {
    const relax = tries > n * 30 ? 0.5 : 1, a = g.rand() * 6.283, d = g.rand.range(r0, r1) * (tries > n * 40 ? 0.6 : 1), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    const y = g.world.ground(x, z, c.y + 0.5);
    if (g.world.blocked(x, z, o.r || 0.6, y) || Math.abs(y - c.y) > 1.5 && !g.set.terrain) continue;
    if (out.some(q => Math.hypot(q.x - x, q.z - z) < gap * relax) || (o.avoid || []).some(q => flat(q, { x, z }) < gap)) continue;
    const P = g.world.path(from, { x, y, z }); if (P.length === 1 && g.world.cols.length && !g.world.clearWalk(from, { x, y, z })) continue;
    out.push({ x, y, z });
  }
  while (out.length < n) { const q = open(g, [c.x + (out.length % 3 - 1), c.y, c.z + 1 + out.length * 0.5]); out.push({ x: q.x, y: q.y, z: q.z }); }
  return out;
}
// Rough size of the playable floor.
export function roomSize(g) { const b = g.world.bounds; return Math.min(b[2] - b[0], b[3] - b[1]); }
export function prompt(g, label, at, b = 'a') { if (!label) { g.prompt = null; return; } if (g.prompt?.label !== label || g.prompt.at !== at || g.prompt.b !== b) g.prompt = { label, at, b }; }
// A countdown shown in the engine's timer. Returns seconds left.
export function clock(g, s, total, label = '') {
  if (!s.clock) { if (g.timer) s.clock = { left: total, total, label, own: false }; else { s.clock = g.timer = { left: total, total, label, own: true, stop() {}, end() { if (g.timer === this) g.timer = null; } }; } }
  s.clock.left = Math.max(0, total - s.t);
  if (s.clock.left < 5.5 && s.clock.left > 0 && gate(s, 'clockTick', 1)) g.sfx('tick', { vol: 0.5, rate: 1 + (5 - s.clock.left) * 0.06 });
  return s.clock.left;
}
// Dragging with a mouse or finger, turned into a stick.
export function dragStick(s, I, dt, k = 8) {
  s.dragX = I.lx ? clamp((s.dragX || 0) + I.lx * k, -1, 1) : damp(s.dragX || 0, 0, 6, dt);
  return Math.abs(s.dragX) > 0.05 ? s.dragX : 0;
}
export const lookOf = g => `${typeof g.look === 'string' ? g.look : g.look?.base || ''} ${g.setId} ${g.set.amb || ''}`;
