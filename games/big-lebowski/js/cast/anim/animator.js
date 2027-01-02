// Drives one body: chooses and blends moves, walks, layers gestures and turns the head.
import { MOVES as CORE, ONCE } from '../../core/moves.js';
import { B, Pose, CH, SPINE, UCHEST, NECK, HEAD } from './skeleton.js';
import { clamp, lerp, damp, wrap, qeuler, qnlerp, qinvmul, qid, qrot, qmul, qaxis } from './math.js';
import { Inertia, MASKS, layer } from './blend.js';
import { clipFor, findClip, sample } from './clips.js';
import { Poser } from './poser.js';
import { setHand, cascade, stir } from './hands.js';
import { MOVES } from './lib.js';
import { MANNER, bearing } from './manner.js';
import { legacy, isLegacy } from './legacy.js';
import { phoneHold, propNow, put, sub, dot, norm, cross } from './holding.js';
import { handles, tidy, replace } from './custom.js';
import { Acting, hash, fresh, ready } from './acting.js';
import { roomFor, handled, NONE, WALK, GESTURE } from './rooms.js';
import { FootLock, keepHands, putHands } from './contact.js';
import { Seat, sits } from './seats.js';
import { Stance, stands } from './stance.js';
import './seated.js';
import './standing.js';
import './gestures.js';
import './dance.js';
import './scenes.js';
import './beats.js';
import { reach } from './sip.js';
import { styleOf } from './styles.js';

export { MOVES };
// Moves defined here; any others were added by scenes.
const OWN = new Set(Object.values(MOVES));
// Versions of scenes' moves written here win over whatever the scene registers.
const KEPT = Object.fromEntries(Object.entries(MOVES).filter(([, m]) => m.scene));
const guarded = new WeakMap();
/** A move added by a scene. If it throws, its fallback plays from then on. */
function guard(mv, name) {
  if (!mv || OWN.has(mv) || !mv.fn || mv.legacy) return mv;
  let g = guarded.get(mv);
  if (!g) {
    const once = mv.loop === false || ONCE.has(name);
    // laid over another move it takes the whole upper body, so that hands land where it sent them
    const mask = !mv.mask || mv.mask === 'upper' ? (mv.full || mv.seat || mv.air ? 'upper' : 'upperFull') : mv.mask;
    g = { ...mv, name: mv.name || name, src: mv, custom: true, mask, loop: !once, dur: once && mv.loop !== false ? 1.4 : mv.dur || (once ? 1.4 : 4) };
    const fail = e => { g.broken = true; console.warn(`cast: move ${g.name} failed`, e); };
    g.fn = (P, t, p, A) => {
      if (g.broken) return;
      try { mv.fn(P, once ? Math.min(t, g.dur) : t, p || {}, A); } catch (e) { fail(e); return; }
      const q = P.pose.q, o = P.pose.p; let s = o[0] + o[1] + o[2];
      for (let i = 0; i < q.length; i++) s += q[i];
      if (!Number.isFinite(s)) { fail('the pose is not finite'); P.clear(); P.hang(0); P.hang(1); }
    };
    guarded.set(mv, g);
  }
  return g.broken ? null : g;
}
// A gesture declared in js/vocab whose fallback is a held pose plays that pose for a moment.
const brief = new Map();
function asOnce(name, mv) {
  let g = brief.get(name);
  if (!g || g.of !== mv) brief.set(name, g = { ...mv, of: mv, loop: false, dur: 1.4 });
  return g;
}
export const TUNE = {
  overInPerSec: 7, overOutPerSec: 5, lookInPerSec: 5, lookTurnPerSec: 6, lookMaxYawRad: 1.15, lookMaxPitchRad: 0.5, lookDropRad: 2.1,
  neckMaxRad: 0.8,   // furthest the head turns off the chest in conversation (about 45°)
  seatLookRad: 1.0,  // furthest a seated head is aimed from the way the seat faces; it comes to rest near 50°
  stirCurl: 0.035,   // how far idle fingers stir
  lookShare: 0.85, moveInPerSec: 10, moveMinMps: 0.08, runBlend: 0.7, armClearPerM: 1.2, talkPerSec: 6,
};

const _q = new Float64Array(4), _q2 = new Float64Array(4), _h = new Float64Array(4), _v = new Float64Array(3), _q3 = new Float64Array(4);
/** Eases `v` into a limit of `max`. */
const rein = (v, max, k = 0.25) => { const a = Math.abs(v); return a < max - k ? v : Math.sign(v) * (max - k + k * Math.tanh((a - max + k) / k)); };

/** The move that plays for a name, following fallbacks. */
export function moveFor(name) {
  const mv = find(name);
  return mv && mv.loop && mv.name !== name && ONCE.has(name) ? asOnce(name, mv) : mv;
}
function find(name) {
  for (let i = 0; i < 6 && name; i++) {
    if (KEPT[name]) return KEPT[name];
    const own = MOVES[name];
    // a move written for this poser outranks a stand-in in the older format
    if (isLegacy(name) && !(own?.fn && !OWN.has(own))) { const mv = legacy(name); if (!mv.broken || !CORE[name] || CORE[name] === name) return mv; }
    else { const mv = guard(own, name); if (mv) return mv; }
    const next = CORE[name]; if (!next || next === name) break; name = next;
  }
  if (!name || !findClip('m', name) || MOVES[name]) return null;
  const c = findClip('m', name), mv = MOVES[name] = { name, clip: name, loop: !!c.loop, dur: 0, mask: 'upper' };
  OWN.add(mv); return mv;
}
export const known = name => !!(MOVES[name] || isLegacy(name));
/** Whether the acting layer performs for this move, so that it need not be swapped for a talking one. */
export function acts(an, name) {
  if (!ready(an.sex)) return false;
  const mv = moveFor(name);
  return !!mv && mv.loop && !mv.custom && !mv.legacy && handled(mv.name);
}

// Gestures that move to the free hand when the right one is full, and those that leave it where it is.
const OTHER_HAND = new Set(['wave', 'point', 'facepalm', 'beckon', 'salute', 'tip', 'highfive', 'fist', 'gasp', 'cough', 'wipe', 'laughOnce']);
const KEEP_HOLD = new Set(['shrug', 'doubletake', 'clap', 'cheerOnce', 'peek', 'stretch', 'brush', 'flinch', 'recoil', 'duck', 'hit', 'kick', 'jump', 'stumble', 'spin', 'shove', 'shake']);
const TWO_HANDED = new Set(['ball', 'box', 'sheet']);
const owns = (mv, H) => !!mv.owns && (mv.owns === true || mv.owns.includes(H.kind));

const IDLE_LIKE = /^(idle|idle2|listen|look|talk|talk2|talkAngry|talkSad|talkNervous|proud|nervous|sad|angry|think|laugh|arms|slouch)$/;

export class Animator {
  constructor(m, { sex = 'm', role = '', seed = 1, host = null } = {}) {
    this.P = new Poser(m); this.m = m;
    this.sex = sex; this.role = role; this.seed = seed; this.host = host;
    this.M = MANNER[role] || null;
    this.pose = new Pose(); this.shown = new Pose(); this.tmp = new Pose(); this.base = new Pose(); this.kept = new Pose();
    this.inertia = new Inertia();
    this.A = { sex, seed, talk: 0, eyesShut: false, held: null, role };
    this.params = {}; this.speed = 0; this.gait = 'walk'; this.rate = 1; this.t = 0; this.time = seed * 1.7; this.phase = (seed * 0.37) % 1;
    this.loco = false; this.moveW = 0; this.cur = null; this.fadeNext = -1; this.started = false;
    this.over = null; this.overW = 0; this.overOn = false; this.overT = 0;
    this.gripOver = null; this.gripW = 0;
    this.free = [0, 0]; this.aimAt = null; this.aimTo = [0, 0]; this.lookYaw = 0; this.lookPitch = 0; this.lookW = 0; this.gaze = [0, 0]; this.target = null;
    this.lean = 0; this.nod = 0; this.bearW = 1;
    this.face = null; this.ball = null; this.prop = null;
    this.act = new Acting(this); this.feet = new FootLock(); this.busy = [false, false]; this.under = null; this.stood = false; this.seat = new Seat(this); this.stance = new Stance(this);
  }

  /** Fixes the choices this body makes, so that a scene plays the same each time. */
  reseed(key) { this.act.seed(hash(key)); this.time = (hash(key) % 1000) / 10; this.seeded = key; }

  clip(name) {
    const sub = this.M?.clips?.[name];
    return (sub && findClip(this.sex, sub)) || clipFor(this.sex, name);
  }

  play(name, fade = 0.35, { restart = false, rate = 1, then = null } = {}) {
    if (this.cur && this.cur.name === name && !restart && !this.loco) { this.rate = rate; return; }
    const mv = moveFor(name) || MOVES.idle;
    const c = mv.clip ? this.clip(mv.clip) : null;
    const loop = mv.loop && !(c && !c.loop && !mv.fn);
    // a gesture made standing rises out of the stance held before it
    if (this.cur?.loop) this.underName = this.cur.mv.name;
    this.under = !loop && !mv.full && !mv.seat && !mv.air && mv.fn && mv.clip === 'idle' && !mv.legacy && this.stood ? this.act.room : null;
    if (loop || !this.under) this.stood = false;
    const dur = mv.dur || (c ? c.dur : 1);
    this.cur = { name, mv, c, loop, dur };
    this.loco = false; this.rate = rate; this.then = then;
    this.t = loop && !mv.sync && !mv.def?.full ? ((this.seed * 0.618 + this.time * 0.37) % 1) * (c ? c.dur : 6) : 0;
    this.fadeNext = this.started ? fade : 0;
    if (this.started && fade <= 0) this.inertia.on = false;
  }
  move(fade = 0.25) {
    if (this.loco) return;
    this.loco = true; this.cur = { name: 'move', mv: MOVES.idle, c: this.clip('idle'), loop: true, dur: 4 };
    this.then = null; this.t = this.time; this.fadeNext = this.started ? fade : 0; this.moveW = this.speed > TUNE.moveMinMps ? 1 : 0;
  }
  get done() { return !this.loco && !!this.cur && !this.cur.loop && this.t >= (this.cur.mv.late && this.A.g?.sec && this.cued === this.cur ? this.A.g.sec : this.cur.dur); }

  setOverlay(name) {
    this.lateGrip = false; this.asked = name || null;
    if (name) {
      const mv = moveFor(name);
      if (mv) {
        if (this.over?.mv !== mv || !this.overOn) { this.overT = 0; if (this.over && this.over.mv !== mv && this.overW > 0.05) this.fadeNext = Math.max(this.fadeNext, 0.25); if (this.over && this.over.mv !== mv) this.overW = Math.max(this.overW, 0.3); }
        this.over = { name, mv, c: mv.clip ? this.clip(mv.clip) : null, dur: mv.dur || (mv.clip ? this.clip(mv.clip).dur : 1) };
      }
      this.overOn = !!mv;
    } else this.overOn = false;
  }

  /** Height correction that sets the lowest foot of a clip on the floor for this body. */
  ground(c) {
    const G = (this.grounds ||= new Map());
    let g = G.get(c); if (g !== undefined) return g;
    const P = this.P, S = P.S; let lo = 1e9; const n = Math.min(c.n, 16);
    for (let i = 0; i < n; i++) { sample(c, (i / n) * c.dur, this.base, P.hip0, 1, false); S.fk(this.base); lo = Math.min(lo, S.wp[B.footL * 3 + 1], S.wp[B.footR * 3 + 1]); }
    g = clamp(P.ankle - lo, -0.04, 0.04); if (c.name === 'u_jump' || c.name === 'u_fall') g = 0;
    G.set(c, g); P.dirty = true; return g;
  }
  sample(c, t, out, w = 1) {
    const g = this.ground(c);
    sample(c, t, out, this.P.hip0, w); out.p[1] += g * w;
  }

  /** Evaluates a move into `out` from scratch. */
  evaluate(cur, t, out, under = null, how = null) {
    const P = this.P, mv = cur.mv;
    out.reset(); P.begin(out); P.over = false;
    this.stood = false;
    if (cur === this.cur && this.acting && ((this.act.room.full) || this.under) && this.act.stand(out, !!this.under)) {
      this.stood = true; P.dirty = true;
      if (this.stance.on) {
        this.stance.pose(P, this.dt);
        if (this.M) bearing(P, this.M, this.time, 1, { name: mv.name, free: 0, hover: true });
        this.stance.hands(P);
      }
    } else if (cur.c) this.sample(cur.c, t, out);
    else P.clear();
    if (under) { this.overlay({ mv: under, c: null }, this.time, out, 1); P.over = false; }
    this.handled = false; this.aims = null;
    if (mv.legacy) { mv.run(this, P, t, 1, false); this.fit(mv); }
    else if (mv.fn && how) {
      const keep = this.kept.copy(out), pin = P.pin, prop = P.prop, ball = P.ball;
      if (how === 'swap' || how === 'left') { out.mirror(); P.dirty = true; this.flipG(); mv.fn(P, t, this.params, this.A); this.flipG(); out.mirror(); P.dirty = true; }
      else mv.fn(P, t, this.params, this.A);
      if (how !== 'left') layer(out, keep, 1, how === 'both' ? MASKS.arms : MASKS.armR, 0);
      P.pin = pin; P.prop = prop; P.ball = ball; P.dirty = true;
    } else if (mv.fn && !(this.stood && this.stance.on && !this.under)) { mv.fn(P, t, this.params, this.A); if (mv.custom) this.fit(mv); }
    else if (mv.fn && mv.face) P.emote(mv.face[0], mv.face[1]);
    return P;
  }

  /** Mirrors what a gesture knows of its surroundings. */
  flipG() { const g = this.A.g; if (!g) return; g.yaw = -g.yaw; g.busy.reverse(); g.head[1] = -g.head[1]; g.head[2] = -g.head[2]; }

  /** What a gesture called for by a scene knows: where the eyes are, the mood, which hands are free. */
  cue(H) {
    const mv = !this.loco && !this.cur.loop ? this.cur : this.overOn && this.over && !this.over.mv.loop ? this.over : null;
    if (!this.acting || !mv?.mv.beat) { this.A.g = null; this.cued = null; return; }
    const g = this.G ||= { head: [0, 0, 0], busy: [false, false], v: 0, n: 0 };
    if (this.cued !== mv) {
      this.cued = mv; g.n++; g.v = (hash(`${this.act.id}/${g.n}`) % 1000) / 1000;
      g.style = null; g.age = 0; g.fresh = true;
      // point with the hand on the side of whoever is pointed at
      g.left = (!H || H.kind === 'worn') && !this.leftFull && (mv.mv.name === 'point' || mv.mv.name === 'fist') && this.lookW > 0.3 && this.lookYaw > 0.45;
    }
    if (g.age < 0.2) {
      // the line a gesture goes with may begin a moment after it
      const pf = this.perf, C = this.scene, sp = C?.g && (C.g.dlg || C.g.bg), mine = sp?.line && sp.who && sp.who === C.who ? sp.line.mood : null;
      const mood = pf?.line?.mood || mine || (C ? C.who?.mood : null) || (pf?.state === 'speak' ? pf.mood : null);
      if (mood) g.style = styleOf(mood);
      else if (!g.style) {
        const base = this.loco ? '' : this.cur.loop ? this.cur.mv.name : this.underName || '';
        if (/angry|rant|menace/i.test(base) || /angry/.test(this.act.H?.st || '')) g.style = 'angry';
        else if (sp?.line && /angry|irked|cold/.test(styleOf(sp.line.mood))) g.style = 'irked';
      }
      g.age += this.dt || 0;
    }
    g.me = this.act.me; g.head[0] = g.head[1] = g.head[2] = 0;
    g.look = this.lookW > 0.3; g.yaw = this.lookYaw * this.lookW; g.pitch = this.lookPitch * this.lookW;
    g.busy[0] = !!this.leftFull || (!!H && TWO_HANDED.has(H.kind)); g.busy[1] = !!H && H.kind !== 'worn';
    g.table = this.seat.on && !!this.seat.table;
    const G = this.scene?.gesture; g.sec = G && G.anim === mv.name && !G.auto ? clamp(G.sec, mv.mv.picks ? 0.8 : 1, 4) : 0;
    if (g.age <= 0.25) g.says = this.perf?.state === 'speak' || this.perf?.state === 'ready';
    g.late = null;
    // the arm may be solved late when the body beneath is one of ours
    g.free = mv === this.cur ? !!this.under : this.seat.on || (this.stance.on && this.stood) || (!mv.mv.picks && !this.cur.mv.custom && !this.cur.mv.legacy && !this.cur.mv.lie && !this.cur.mv.full);
    if (g.fresh) { g.fresh = false; g.ground = mv.mv.name === 'slam' && mv === this.cur && this.around ? this.surface() : null; }
    this.A.g = g;
  }

  /** A surface within reach before a standing body, for a fist to come down on. */
  surface() {
    const W = this.around(); if (!W) return null;
    for (const [x, z] of [[-0.18, 0.36], [-0.18, 0.44], [0, 0.4], [-0.28, 0.4], [-0.15, 0.52]]) {
      const d = W.probe(x, 1.3, z, 0, -1, 0, 0.6);
      if (d < 0.7 && d > 0.1) return [x, 1.3 - d, z];
    }
    return null;
  }

  /** Settles whether a scene's move holds the prop itself. */
  fit(mv) {
    const H = this.A.held, P = this.P;
    this.handled = !!H && handles(P, mv, H);
    this.aims = [P.held[0] > 0.99 && P.aim[0], P.held[1] > 0.99 && P.aim[1]];
    if (this.handled && mv.custom && mv.owns === undefined) tidy(P, this.A, H);
  }

  /** How a gesture makes way for what the right hand holds. */
  makeWay(mv) {
    const H = this.A.held; if (!H || !H.c || mv.loop || !mv.fn || mv.full || H.kind === 'worn') return null;
    if (TWO_HANDED.has(H.kind)) return OTHER_HAND.has(mv.name) || KEEP_HOLD.has(mv.name) ? 'both' : null;
    // these choose their own hand
    if (mv.picks && this.A.g?.free && this.cued?.mv === mv && (mv.name !== 'slam' || H.kind === 'cup')) return 'keep';
    if (OTHER_HAND.has(mv.name)) return H.kind === 'wand' && mv.name === 'point' ? null : 'swap';
    if (H.kind === 'phone' && /^(drink|eat|sniff|toast|offerUp)$/.test(mv.name)) return 'keep';
    return KEEP_HOLD.has(mv.name) ? 'keep' : null;
  }

  /** Lays a move over the upper body of `out`. */
  overlay(cur, t, out, w, how = null) {
    if (w <= 0.01) return;
    const P = this.P, mv = cur.mv, tmp = this.tmp;
    const lie = this.cur?.mv.lie;
    let mask = MASKS[lie ? 'loose' : mv.mask] || MASKS.upper;
    if (mv.legacy) { P.begin(out); mv.run(this, P, t, w, true); return; }
    const keep = [P.face, P.ball, P.prop, P.pin];
    const H = mv.custom && this.A.held;
    tmp.copy(out); P.begin(tmp); P.over = true;
    if (mv.full || mv.seat || mv.air || (!mv.fn && cur.c)) {
      if (cur.c) sample(cur.c, t, tmp, P.hip0); else P.clear();
      if (mv.fn) mv.fn(P, t, this.params, this.A);
      if (H && mv.owns === undefined && handles(P, mv, H)) tidy(P, this.A, H);
      layer(out, tmp, w, mask, lie ? 0 : 0.3);
    } else {
      if (cur.c && mv.clip !== 'idle') { sample(cur.c, t, this.base, P.hip0); this.base.c[CH.look] = 1; layer(tmp, this.base, 1, mask, 0.3); }
      if (how === 'swap') { tmp.mirror(); P.dirty = true; this.flipG(); mv.fn(P, t, this.params, this.A); this.flipG(); tmp.mirror(); mask = MASKS[mv.mask === 'sideR' ? 'sideL' : 'keepR']; }
      else {
        mv.fn(P, t, this.params, this.A); if (how) mask = MASKS[how === 'both' ? 'keepBoth' : 'keepR'];
        if (H && mv.owns === undefined && mask[B.handR] > 0.5 && handles(P, mv, H)) tidy(P, this.A, H);
      }
      if (how) { P.pin = P.prop = P.ball = null; }
      layer(out, tmp, w, mask, 0);
    }
    P.pin = how || mask[B.handR] < 0.5 || w < 0.5 ? keep[3] : P.pin;
    P.face = P.face ? { ...keep[0], ...P.face } : keep[0];
    P.ball = (w > 0.5 && P.ball) || keep[1]; P.prop = (w > 0.5 && P.prop) || keep[2];
    P.pose = out; P.dirty = true; P.over = false;
  }

  walk(dt, out) {
    const P = this.P, M = this.M, sp = this.speed, s = this.sex;
    let g = this.gait || 'walk';
    const own = g === 'walk' && M?.walk;
    if (own) g = M.walk;
    const stride = own ? M.stride || 1 : 1;
    const walk = clipFor(s, g), fixed = g === 'sneak' || g === 'carry' || g === 'limp';
    const fast = g === 'walk' || own ? clipFor(s, 'walkFast') : walk;
    const run = fixed ? walk : clipFor(s, g === 'jog' ? 'jog' : 'run');
    const V = c => (c.speed || 1.2) * P.hip0;
    const ws = V(walk) * stride, fs = Math.max(ws, V(fast) * (own ? 1.25 : 1)), rs = Math.max(fs + 0.1, V(run));
    let a = walk, b = fast, k;
    if (sp > fs && run !== fast) { a = fast; b = run; k = clamp((sp - fs) / ((rs - fs) * TUNE.runBlend), 0, 1); }
    else k = fast === walk ? 0 : clamp((sp - ws) / Math.max(0.01, fs - ws), 0, 1) * (own ? 0.6 : 1);
    const cs = lerp(V(a), V(b), k), dur = lerp(a.dur, b.dur, k);
    this.phase = (this.phase + dt * Math.max(sp, 0.3) / cs / dur) % 1;
    this.t += dt;
    this.moveW = damp(this.moveW, sp > TUNE.moveMinMps ? 1 : 0, TUNE.moveInPerSec, dt);
    out.reset(); this.stood = false;
    if (this.acting && this.act.room.full && this.act.stand(out)) {
      this.stood = true;
      if (this.stance.on) { P.begin(out); P.over = false; this.stance.pose(P, dt, 1 - this.moveW); if (M) bearing(P, M, this.time, 1 - this.moveW, { name: 'idle', free: 0, hover: true }); this.stance.hands(P, 1 - this.moveW); }
    } else this.sample(this.cur.c, this.t, out);
    if (this.moveW > 0.01) {
      this.sample(a, this.phase * a.dur, out, this.moveW);
      if (k > 0.01 && b !== a) this.sample(b, this.phase * b.dur, out, k * this.moveW);
    }
    P.begin(out); P.over = false;
  }

  update(dt) {
    if (!this.cur) this.play('idle', 0);
    // a scene may define or replace a move after it was asked for
    const stale = c => c.name !== c.mv.name || c.mv.legacy || c.mv.custom;
    if (!this.loco && stale(this.cur)) {
      const mv = moveFor(this.cur.name);
      if (mv && mv !== this.cur.mv) this.play(this.cur.name, 0.3, { restart: true, rate: this.rate, then: this.then });
    }
    if (this.asked && (!this.overOn || stale(this.over))) {
      const mv = moveFor(this.asked); if (mv && (!this.overOn || mv !== this.over.mv)) this.setOverlay(this.asked);
    }
    this.time += dt; this.dt = dt;
    const P = this.P, out = this.pose, A = this.A, p = this.params || (this.params = {});
    A.talk = damp(A.talk, this.talking ? 1 : 0, TUNE.talkPerSec, dt);
    A.eyesShut = !!this.eyesShut;
    const H = A.held, gripMv = H?.over ? moveFor(H.over) : null;
    A.seated = !this.loco && !!this.cur.mv.seat; A.base = this.loco ? 'move' : this.cur.mv.name;
    // the same gesture asked for again starts over
    const G = this.scene?.gesture;
    if (G && G.n !== this.gestureN) {
      if (this.gestureN !== undefined && this.overOn && this.over && !this.over.mv.loop && this.overT > 0.1 && this.over.name === G.anim) { this.overT = 0; this.cued = null; this.fadeNext = Math.max(this.fadeNext, 0.15); }
      this.gestureN = G.n;
    }
    this.perform(dt, H, gripMv); this.cue(H);
    if (this.acting && H && (this.stance.on || this.loco)) {
      const c = A.carry ||= { low: ((this.act.id >>> 3) % 100) / 100, talk: 0, beat: 0 };
      c.talk = this.act.w * clamp(this.act.amp, 0, 1.2); c.beat = this.act.pulse[0] * 8;
    } else A.carry = null;
    if (this.loco) this.walk(dt, out);
    else {
      this.t += dt * this.rate;
      if (this.cur.mv.name === 'bowl' && typeof p.bowlT === 'number' && p.bowlT >= 0) this.t = p.bowlT;
      if (this.done && this.then) this.play(this.then);
      const under = gripMv && !this.cur.loop && !this.cur.mv.full && !this.cur.mv.legacy ? gripMv : null;
      if (!under && A.g?.left && this.cued === this.cur) this.evaluate(this.cur, this.t, out, null, 'left');
      else this.evaluate(this.cur, this.t, out, under, under ? this.makeWay(this.cur.mv) : null);
    }
    const mv = this.cur.mv, name = this.loco ? 'idle' : mv.name;
    this.along = !!P.along;
    const standing = this.loco ? this.moveW < 0.5 : !mv.seat && !mv.air && !mv.full && mv.loop;
    const walking = this.loco && this.moveW >= 0.5;

    // broad bodies carry their arms a little out
    const clear = P.broad * TUNE.armClearPerM + (this.M?.arms || 0), st = this.stance.on && this.stood ? this.stance : null;
    if (clear > 0.005 && (this.loco || (!mv.fn && !mv.seat) || IDLE_LIKE.test(name) || st) && !mv.legacy) {
      const a = st && st.kind[0] !== 'hang' ? 1 - st.hand[0] : 1, b = st && st.kind[1] !== 'hang' ? 1 - st.hand[1] : 1;
      if (a > 0.01) P.turn(B.upperArmL, 0, 0, clear * a); if (b > 0.01) P.turn(B.upperArmR, 0, 0, -clear * b);
    }
    const bear = this.loco || IDLE_LIKE.test(name) || st || (this.under && this.stood) ? 1 : mv.seat && !mv.lie && !/kneel|crouch|bath|recline|lounge|slump|Cry/.test(name) ? 0.6 : 0;
    this.bearW = this.started ? damp(this.bearW, bear, 6, dt) : bear;
    // hands a scene's seated move has placed stay put while the back curls
    const aims = this.M && mv.custom && mv.seat && !mv.lie && !P.ball && !P.prop && this.bearW > 0.01 ? this.aims : null;
    if (this.M && !this.seat.on) {
      const free = !A.held && !this.overOn;
      if (st) { if (this.moveW > 0.01 && this.loco) bearing(P, this.M, this.time, this.moveW, { standing: false, walking, name, phase: this.phase, free: 0 }); }
      else if (this.acting && this.stood) bearing(P, this.M, this.time, this.bearW, { standing: standing && bear === 1, walking, name: this.under ? 'idle' : name, phase: this.phase, free: free ? 1 - this.act.w : 0 });
      else bearing(P, this.M, this.time, this.bearW, { standing: standing && bear === 1, walking, name, phase: this.phase, free });
    }
    if (aims) { P.pin = null; replace(P, aims); if (this.handled && mv.owns === undefined) tidy(P, A, H); }

    if (this.acting) {
      const room = this.act.room, K = room.keep ? keepHands(P, this.seat.on ? this.seat.pin : undefined) : null;
      this.act.apply(P, dt);
      if (K) { for (let i = 0; i < 2; i++) if (K[i]) K[i][7] = 1 - Math.max(this.act.arm[i], this.act.arm2[i]); putHands(P, K); }
    }

    this.fingers(dt, mv, H);
    // what the hands carry
    const gesture = !this.loco && !this.cur.loop;
    // a move that handles the prop itself outranks the carrying pose
    const placed = !this.loco && this.handled;
    const owned = !!H && !this.loco && !gesture && (mv === gripMv || owns(mv, H) || !!P.ball || !!P.prop || !!mv.lie || placed || (this.seat.on && this.seat.held));
    // the stage drops the carrying pose during gestures; keep it beneath them
    const wantGrip = gripMv && !mv.full && !owned && (this.overOn ? this.over.mv !== gripMv && !this.over.mv.loop : this.lateGrip && !gesture);
    this.gripW = this.started ? damp(this.gripW, wantGrip ? 1 : 0, 8, dt) : wantGrip ? 1 : 0;
    if (gripMv && this.gripW > 0.01) this.overlay({ mv: gripMv, c: null }, this.time, out, this.gripW);

    this.overW = !this.started || this.fadeNext === 0 ? (this.overOn ? 1 : 0) : damp(this.overW, this.overOn ? 1 : 0, this.overOn ? TUNE.overInPerSec : TUNE.overOutPerSec, dt);
    if (this.over) {
      this.overT += dt * (this.rate || 1);
      const om = this.over.mv;
      if (this.overW > 0.01) { // the same held move laid over itself would only double it
        if (!(owned && om === gripMv) && !(!this.loco && om === mv && om.loop)) {
          const beat = A.g && this.cued === this.over && this.seat.on && om.mask !== 'head' && !(om.name === 'slam' && A.g.free), was = beat ? [P.grip(0), P.grip(1)] : null;
          this.overlay(this.over, om.loop ? this.overT : Math.min(this.overT, (A.g?.sec && om.late && A.g.sec) || this.over.dur), out, this.overW, A.g?.left && this.cued === this.over ? 'swap' : owned && !placed && !(this.seat.on && this.seat.held) ? null : this.makeWay(om));
          if (beat) for (let i = 0; i < 2; i++) { const q = P.grip(i), o = was[i], m = Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]); if (m > 0.02 && !A.g.busy[i]) this.seat.clear(P, i, Math.min(1, (m - 0.02) * 8)); }
        } }
      else if (!this.overOn) this.over = null;
    }
    if (H?.g && !mv.full) setHand(out.c, 1, H.g, 1);
    if (H?.kind === 'club' && H.c && !mv.legacy) this.trueClub(H);
    this.face = P.face; this.ball = P.ball; this.prop = P.prop;
    const pin = P.pin;

    const cutNow = this.fadeNext === 0 && this.cutStance; this.cutStance = false;
    if (this.fadeNext > 0) this.inertia.start(this.shown, out, this.fadeNext, gesture && /hit|flinch|punch|recoil/.test(name));
    this.fadeNext = -1; this.started = true;
    this.inertia.apply(out, dt);
    this.shown.copy(out);

    P.pose = out; P.dirty = true;
    if (cutNow && this.acting) this.feet.reset();
    if (this.acting) this.feet.apply(P, dt, this.stood && !(this.loco && this.moveW > 0.05), null, this.root);
    if (this.lean) P.rot(SPINE, Math.abs(this.lean) * 0.2, 0, -this.lean);
    this.track(dt, mv);
    if (A.g) { const h = A.g.head, k = this.overOn && this.cued === this.over ? this.overW : 1; if (h[0] || h[1] || h[2]) P.head(h[0] * k, h[1] * k, h[2] * k); }
    if (this.acting) this.act.head(P, this.lookW * TUNE.lookShare);
    else if (A.talk > 0.01 || this.nod > 0.01) {
      const t = this.time, N = this.nodAmp ?? 0.06;
      P.rot(HEAD, (this.nod - 0.25 * A.talk) * N + Math.sin(t * 1.9) * 0.015 * A.talk, Math.sin(t * 1.3) * 0.05 * A.talk + Math.sin(t * 3.1) * N * 0.5 * this.nod, Math.sin(t * 0.9 + 1) * 0.035 * A.talk);
    }
    if (this.aimAt) {
      // the eyes make up what the head left undone
      qrot(_v, 0, P.fk().wq, HEAD * 4, 0, 0, 1);
      this.gaze[0] = wrap(this.aimAt[0] - Math.atan2(_v[0], _v[2])); this.gaze[1] = this.aimAt[1] + Math.asin(clamp(_v[1], -1, 1));
    }
    // what goes to the mouth follows the head; cut short, it is let down again
    if (A.g?.late) { this.late = A.g.late; this.lateW = this.cued === this.over ? this.overW : 1; this.lateOf = H; A.g.late = null; reach(P, A, this.late, this.lateW); }
    else if (this.late) {
      this.lateW = this.lateOf === H && this.acting ? this.lateW - dt * 4 : 0;
      if (this.lateW > 0) reach(P, A, this.late, this.lateW); else this.late = null;
    }
    // a receiver stays at the ear as the head turns
    if (pin === 'phone') { const I = this.inertia, u = I.on ? clamp(I.t / I.dur, 0, 1) : 1; phoneHold(P, A, u * u * (3 - 2 * u)); }
    return out;
  }

  /** Empty hands in conversation fall into an easy cascade and never quite hold still. */
  fingers(dt, mv, H) {
    const c = this.pose.c, act = this.act;
    const own = this.acting && !mv.custom && !mv.legacy && (this.seat.on || (this.stance.on && this.stood) || this.loco || (!this.cur.loop && mv.beat));
    const om = this.overOn && this.over ? this.over.mv : null, odd = om && !om.beat && om.name !== H?.over;
    const full = !!H && H.kind !== 'worn', two = full && (TWO_HANDED.has(H.kind) || H.kind === 'club') || !!this.P.ball;
    for (let i = 0; i < 2; i++) {
      let free = own && !odd && !two && !(i ? full : this.leftFull) ? 1 : 0;
      if (free && this.seat.on) { const S = this.seat, a = S.way.arms[S.flip ? 1 - i : i]; if (/^(w1|stick|steeple)/.test(a) || /Read|Phone|Polish|Ball/.test(S.name)) free = 0; }
      this.free[i] = !this.started || this.fadeNext === 0 ? free : damp(this.free[i], free, 8, dt);
      if (this.free[i] < 0.01) continue;
      const k = this.free[i], up = act.arm[i], x = act.arm2[i];
      if (this.stood && this.stance.on && this.stance.kind[i] === 'hang') cascade(c, i, k * (1 - up) * (1 - x), 0.3, 0.6, 0.25);
      else if (this.loco && this.moveW > 0.05) cascade(c, i, k * this.moveW, 0.25, 0.6, 0.25);
      if (x > 0.01) cascade(c, i, k * x, 0.22, 0.7, 0.4);
      const shut = clamp((Math.min(c[i * 7 + 2], c[i * 7 + 3]) - 0.6) / 0.2, 0, 1);
      stir(c, i, this.time, TUNE.stirCurl * k * (1 - shut) * (1 + up), act.id % 89);
    }
  }

  /** Advances the performance of whatever this person is saying or hearing. */
  perform(dt, H, gripMv) {
    const C = this.scene, act = this.act;
    this.acting = this.A.acts = ready(this.sex) && !this.params?.still;
    this.A.seat = null; this.seat.on = false; this.stance.on = false;
    if (!this.acting) return;
    if (C && this.seeded === undefined) {
      const g = C.g; fresh(g); this.reseed(`${g?.ch?.id}/${g?.si}/${C.id}`);
    }
    const mv = this.cur.mv;
    let room = this.loco ? (this.speed > TUNE.moveMinMps ? WALK : roomFor(MOVES.idle)) : this.eyesShut ? NONE : roomFor(mv);
    if (!this.cur.loop && !this.under && room === GESTURE) room = NONE;
    if (!this.loco && !mv.custom && !mv.legacy && sits(mv.name)) {
      this.seat.update(dt, mv.name, this.params || {}, this.fadeNext === 0);
      this.A.seat = this.seat; if (!room.none) room = this.seat.room;
    }
    if (room.full && (this.loco || (!mv.custom && !mv.legacy && stands(mv.name)))) {
      const cut = !this.stood || (this.fadeNext === 0 && !this.started) || this.stance.asked !== (this.params || {}).stance;
      if (cut) this.cutStance = true;
      this.stance.update(dt, this.loco ? 'idle' : mv.name, this.params || {}, room, cut);
      room = this.stance.room;
    } else if (this.under && this.stance.room && this.stance.cur) this.stance.on = true;
    const b = this.busy; b[0] = b[1] = false;
    if (H && H.kind !== 'worn') { b[1] = true; if (TWO_HANDED.has(H.kind) && !(H.kind === 'sheet' && H.W < 0.13)) b[0] = true; }
    if (this.leftFull) b[0] = true;
    const om = this.overOn && this.over ? this.over.mv : null;
    if (om && om !== gripMv && om !== mv) {
      if (!om.loop) room = room.full ? room : room.none ? NONE : { ...room, give: room.torso, torso: room.torso * 0.3, head: om.mask === 'head' ? 0 : room.head * 0.3, arms: [0, 0], fidget: null, after: null };
      else if (om.mask === 'sideR' || om.mask === 'armR') b[1] = true;
      else if (om.mask !== 'head') room = room.full ? room : { ...room, give: room.torso, torso: room.torso * 0.3, head: room.head * 0.6, arms: [0, 0], fidget: null, after: null };
    }
    act.update(dt, room, b);
  }

  /** Squares a club with poses written elsewhere that hold it the other way round. */
  trueClub(H) {
    const P = this.P;
    // with both hands on the shaft, the head lies beyond the upper one
    const now = propNow(P, H), d = sub(now.at, P.grip(0)), l = Math.hypot(...d);
    if (l < 0.05 || l > 0.2 || !P.held[0] || !P.held[1]) return;
    const along = dot(d, now.up) / l;
    if (along < -0.8) {
      const U = norm(d), F = P.dir('handR', -1, 0, 0);
      put(P, H, P.grip(1), U, F, { e: [-1, -0.5, 0], g: 'grip' });
      P.hand(0, P.grip(0), { f: F, p: cross(F, U), e: [1, -0.5, 0], g: 'grip' });
    }
  }

  /** Turns neck and head toward `target` (model space). */
  track(dt, mv) {
    const P = this.P, out = this.pose, T = TUNE;
    let yaw = 0, pitch = 0, on = 0, y0 = 0, p0 = 0; this.gaze[0] = this.gaze[1] = 0; this.aimAt = null;
    const allow = mv.lie || mv.air ? 0 : out.c[CH.look];
    if (this.target && allow > 0.01) {
      const h = P.at(HEAD), x = this.target[0] - h[0], y = this.target[1] - h[1] - 0.08, z = this.target[2] - h[2];
      y0 = Math.atan2(x, z); p0 = -Math.atan2(y, Math.hypot(x, z));
      if (Math.abs(y0) < T.lookDropRad) {
        on = allow; yaw = clamp(y0, -T.lookMaxYawRad, T.lookMaxYawRad); pitch = clamp(p0, -T.lookMaxPitchRad, T.lookMaxPitchRad);
        this.gaze[0] = y0 - this.lookYaw * this.lookW * T.lookShare; this.gaze[1] = p0 - this.lookPitch * this.lookW * T.lookShare;
      }
    }
    // someone who has just appeared is already looking
    const now = this.acting && on && this.act.age < 0.12;
    this.lookW = now ? on : damp(this.lookW, on, T.lookInPerSec, dt);
    if (now) { this.lookYaw = yaw; this.lookPitch = pitch; }
    else if (on) { this.lookYaw = damp(this.lookYaw, yaw, T.lookTurnPerSec, dt); this.lookPitch = damp(this.lookPitch, pitch, T.lookTurnPerSec, dt); }
    if (this.lookW < 0.01) return;
    const S = P.fk(), w = this.lookW * T.lookShare;
    let ay = this.lookYaw, ap = this.lookPitch, jut = 0;
    const talk = this.acting && this.act.room.swivel !== undefined;
    if (talk) {
      // the neck goes only so far round; the eyes cover the rest
      qrot(_v, 0, S.wq, UCHEST * 4, 1, 0, 0); const chest = Math.atan2(-_v[2], _v[0]);
      ay = chest + rein(wrap(ay - chest), T.neckMaxRad);
      if (this.seat.on) {
        ay = rein(ay, T.seatLookRad);
        // a slumped sitter keeps the neck carried forward and the chin a little down
        jut = this.seat.jut; ap = Math.max(ap, -0.08) + this.seat.chin * 1.3;
        ap = lerp(this.lookPitch, ap, Math.min(1, jut * 5));
      }
      if (on) { this.aimAt = this.aimTo; this.aimTo[0] = y0; this.aimTo[1] = p0; }
    }
    // aim in model space, shared between neck and head
    qeuler(_q, 0, ap, ay, 0);
    qinvmul(_q2, 0, S.wq, UCHEST * 4, _q, 0);
    const half = _h; qid(half); qnlerp(half, 0, half, 0, _q2, 0, 0.4);
    if (jut > 0.01) {
      qmul(_q3, 0, S.wq, UCHEST * 4, half, 0); qaxis(_q2, 0, Math.cos(ay), 0, -Math.sin(ay), jut); qmul(_q3, 0, _q2, 0, _q3, 0);
      qinvmul(half, 0, S.wq, UCHEST * 4, _q3, 0);
    }
    qnlerp(out.q, NECK * 4, out.q, NECK * 4, half, 0, w);
    S.fk(out, NECK, HEAD + 1);
    qinvmul(_q2, 0, S.wq, NECK * 4, _q, 0);
    qnlerp(out.q, HEAD * 4, out.q, HEAD * 4, _q2, 0, w);
    P.dirty = true;
  }
}
