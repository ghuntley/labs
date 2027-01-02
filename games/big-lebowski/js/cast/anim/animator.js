// Drives one body: chooses and blends moves, walks, layers gestures and turns the head.
import { MOVES as CORE } from '../../core/moves.js';
import { B, Pose, CH, SPINE, UCHEST, NECK, HEAD } from './skeleton.js';
import { clamp, lerp, damp, qeuler, qnlerp, qinvmul, qid } from './math.js';
import { Inertia, MASKS, layer } from './blend.js';
import { clipFor, findClip, sample } from './clips.js';
import { Poser } from './poser.js';
import { setHand } from './hands.js';
import { MOVES } from './lib.js';
import { MANNER, bearing } from './manner.js';
import { legacy, isLegacy } from './legacy.js';
import './seated.js';
import './standing.js';
import './gestures.js';
import './dance.js';

export { MOVES };
export const TUNE = {
  overInPerSec: 7, overOutPerSec: 5, lookInPerSec: 5, lookTurnPerSec: 6, lookMaxYawRad: 1.15, lookMaxPitchRad: 0.5, lookDropRad: 2.1,
  lookShare: 0.85, moveInPerSec: 10, moveMinMps: 0.08, runBlend: 0.7, armClearPerM: 1.2, talkPerSec: 6,
};

const _q = new Float64Array(4), _q2 = new Float64Array(4), _h = new Float64Array(4);

/** The move that plays for a name, following fallbacks. */
export function moveFor(name) {
  for (let i = 0; i < 6 && name; i++) {
    if (isLegacy(name)) return legacy(name);
    if (MOVES[name]) return MOVES[name];
    const next = CORE[name]; if (!next || next === name) break; name = next;
  }
  return name && findClip('m', name) ? (MOVES[name] = { name, clip: name, loop: !!findClip('m', name).loop, dur: 0, mask: 'upper' }) : null;
}
export const known = name => !!(MOVES[name] || isLegacy(name));

const IDLE_LIKE = /^(idle|idle2|listen|look|talk|talk2|talkAngry|talkSad|talkNervous|proud|nervous|sad|angry|think|laugh|arms|slouch)$/;

export class Animator {
  constructor(m, { sex = 'm', role = '', seed = 1, host = null } = {}) {
    this.P = new Poser(m); this.m = m;
    this.sex = sex; this.role = role; this.seed = seed; this.host = host;
    this.M = MANNER[role] || null;
    this.pose = new Pose(); this.shown = new Pose(); this.tmp = new Pose(); this.base = new Pose();
    this.inertia = new Inertia();
    this.A = { sex, seed, talk: 0, eyesShut: false, held: null, role };
    this.params = {}; this.speed = 0; this.gait = 'walk'; this.rate = 1; this.t = 0; this.time = seed * 1.7; this.phase = (seed * 0.37) % 1;
    this.loco = false; this.moveW = 0; this.cur = null; this.fadeNext = -1; this.started = false;
    this.over = null; this.overW = 0; this.overOn = false; this.overT = 0;
    this.gripOver = null; this.gripW = 0;
    this.lookYaw = 0; this.lookPitch = 0; this.lookW = 0; this.gaze = [0, 0]; this.target = null;
    this.lean = 0; this.nod = 0; this.bearW = 1;
    this.face = null; this.ball = null; this.prop = null;
  }

  clip(name) {
    const sub = this.M?.clips?.[name];
    return (sub && findClip(this.sex, sub)) || clipFor(this.sex, name);
  }

  play(name, fade = 0.35, { restart = false, rate = 1, then = null } = {}) {
    if (this.cur && this.cur.name === name && !restart && !this.loco) { this.rate = rate; return; }
    const mv = moveFor(name) || MOVES.idle;
    const c = mv.clip ? this.clip(mv.clip) : null;
    const loop = mv.loop && !(c && !c.loop && !mv.fn);
    const dur = mv.dur || (c ? c.dur : 1);
    this.cur = { name, mv, c, loop, dur };
    this.loco = false; this.rate = rate; this.then = then;
    this.t = loop && !mv.sync ? ((this.seed * 0.618 + this.time * 0.37) % 1) * (c ? c.dur : 6) : 0;
    this.fadeNext = this.started ? fade : 0;
    if (this.started && fade <= 0) this.inertia.on = false;
  }
  move(fade = 0.25) {
    if (this.loco) return;
    this.loco = true; this.cur = { name: 'move', mv: MOVES.idle, c: this.clip('idle'), loop: true, dur: 4 };
    this.then = null; this.t = this.time; this.fadeNext = this.started ? fade : 0; this.moveW = this.speed > TUNE.moveMinMps ? 1 : 0;
  }
  get done() { return !this.loco && !!this.cur && !this.cur.loop && this.t >= this.cur.dur; }

  setOverlay(name) {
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
  evaluate(cur, t, out, under = null) {
    const P = this.P, mv = cur.mv;
    out.reset(); P.begin(out); P.over = false;
    if (cur.c) this.sample(cur.c, t, out);
    else P.clear();
    if (under) { this.overlay({ mv: under, c: null }, this.time, out, 1); P.over = false; }
    if (mv.legacy) mv.run(this, P, t, 1, false);
    else if (mv.fn) mv.fn(P, t, this.params, this.A);
    return P;
  }

  /** Lays a move over the upper body of `out`. */
  overlay(cur, t, out, w) {
    if (w <= 0.01) return;
    const P = this.P, mv = cur.mv, tmp = this.tmp;
    const lie = this.cur?.mv.lie;
    const mask = MASKS[lie ? 'loose' : mv.mask] || MASKS.upper;
    if (mv.legacy) { P.begin(out); mv.run(this, P, t, w, true); return; }
    const keep = [P.face, P.ball, P.prop];
    tmp.copy(out); P.begin(tmp); P.over = true;
    if (mv.full || mv.seat || mv.air || (!mv.fn && cur.c)) {
      if (cur.c) sample(cur.c, t, tmp, P.hip0); else P.clear();
      if (mv.fn) mv.fn(P, t, this.params, this.A);
      layer(out, tmp, w, mask, lie ? 0 : 0.3);
    } else {
      if (cur.c && mv.clip !== 'idle') { sample(cur.c, t, this.base, P.hip0); this.base.c[CH.look] = 1; layer(tmp, this.base, 1, mask, 0.3); }
      mv.fn(P, t, this.params, this.A);
      layer(out, tmp, w, mask, 0);
    }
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
    out.reset(); this.sample(this.cur.c, this.t, out);
    if (this.moveW > 0.01) {
      this.sample(a, this.phase * a.dur, out, this.moveW);
      if (k > 0.01 && b !== a) this.sample(b, this.phase * b.dur, out, k * this.moveW);
    }
    P.begin(out); P.over = false;
  }

  update(dt) {
    if (!this.cur) this.play('idle', 0);
    this.time += dt;
    const P = this.P, out = this.pose, A = this.A, p = this.params || (this.params = {});
    A.talk = damp(A.talk, this.talking ? 1 : 0, TUNE.talkPerSec, dt);
    A.eyesShut = !!this.eyesShut;
    const H = A.held, gripMv = H?.over ? moveFor(H.over) : null;
    if (this.loco) this.walk(dt, out);
    else {
      this.t += dt * this.rate;
      if (this.cur.mv.name === 'bowl' && typeof p.bowlT === 'number' && p.bowlT >= 0) this.t = p.bowlT;
      if (this.done && this.then) this.play(this.then);
      this.evaluate(this.cur, this.t, out, gripMv && !this.cur.loop && !this.cur.mv.full && !this.cur.mv.legacy ? gripMv : null);
    }
    const mv = this.cur.mv, name = this.loco ? 'idle' : mv.name;
    const standing = this.loco ? this.moveW < 0.5 : !mv.seat && !mv.air && !mv.full && mv.loop;
    const walking = this.loco && this.moveW >= 0.5;

    // broad bodies carry their arms a little out
    const clear = P.broad * TUNE.armClearPerM + (this.M?.arms || 0);
    if (clear > 0.005 && (this.loco || (!mv.fn && !mv.seat) || IDLE_LIKE.test(name)) && !mv.legacy) {
      P.turn(B.upperArmL, 0, 0, clear); P.turn(B.upperArmR, 0, 0, -clear);
    }
    const bear = this.loco || IDLE_LIKE.test(name) ? 1 : mv.seat && !mv.lie && !/kneel|crouch|bath|recline|lounge|slump|Cry/.test(name) ? 0.6 : 0;
    this.bearW = this.started ? damp(this.bearW, bear, 6, dt) : bear;
    if (this.M) bearing(P, this.M, this.time, this.bearW, { standing: standing && bear === 1, walking, name, phase: this.phase, free: !A.held && !this.overOn });

    // what the hands carry
    const gesture = !this.loco && !this.cur.loop;
    // the stage drops the carrying pose during gestures; keep it beneath them
    const wantGrip = gripMv && this.overOn && this.over.mv !== gripMv && !this.over.mv.loop && !mv.full && mv !== gripMv;
    this.gripW = this.started ? damp(this.gripW, wantGrip ? 1 : 0, 8, dt) : wantGrip ? 1 : 0;
    if (gripMv && this.gripW > 0.01) this.overlay({ mv: gripMv, c: null }, this.time, out, this.gripW);
    else if (H && H.kind === 'hang' && (standing || walking) && !this.overOn) {
      P.turn(B.upperArmR, 0, 0, -0.12);
      const g = P.grip(1); P.reachTo(1, g, { f: [0.05, -1, 0.1], p: [-1, 0, 0], e: [0.3, 0, -1], g: 'grip', w: 0.8 });
    }

    this.overW = !this.started || this.fadeNext === 0 ? (this.overOn ? 1 : 0) : damp(this.overW, this.overOn ? 1 : 0, this.overOn ? TUNE.overInPerSec : TUNE.overOutPerSec, dt);
    if (this.over) {
      this.overT += dt * (this.rate || 1);
      if (this.overW > 0.01) this.overlay(this.over, this.over.mv.loop ? this.overT : Math.min(this.overT, this.over.dur), out, this.overW);
      else if (!this.overOn) this.over = null;
    }
    if (H?.g && !mv.full) setHand(out.c, 1, H.g, 1);
    this.face = P.face; this.ball = P.ball; this.prop = P.prop;

    if (this.fadeNext > 0) this.inertia.start(this.shown, out, this.fadeNext, gesture && /hit|flinch|punch|recoil/.test(name));
    this.fadeNext = -1; this.started = true;
    this.inertia.apply(out, dt);
    this.shown.copy(out);

    P.pose = out; P.dirty = true;
    if (this.lean) P.rot(SPINE, Math.abs(this.lean) * 0.2, 0, -this.lean);
    this.track(dt, mv);
    if (A.talk > 0.01 || this.nod > 0.01) {
      const t = this.time, N = this.nodAmp ?? 0.06;
      P.rot(HEAD, (this.nod - 0.25 * A.talk) * N + Math.sin(t * 1.9) * 0.015 * A.talk, Math.sin(t * 1.3) * 0.05 * A.talk + Math.sin(t * 3.1) * N * 0.5 * this.nod, Math.sin(t * 0.9 + 1) * 0.035 * A.talk);
    }
    return out;
  }

  /** Turns neck and head toward `target` (model space). */
  track(dt, mv) {
    const P = this.P, out = this.pose, T = TUNE;
    let yaw = 0, pitch = 0, on = 0; this.gaze[0] = this.gaze[1] = 0;
    const allow = mv.lie || mv.air ? 0 : out.c[CH.look];
    if (this.target && allow > 0.01) {
      const h = P.at(HEAD), x = this.target[0] - h[0], y = this.target[1] - h[1] - 0.08, z = this.target[2] - h[2];
      const y0 = Math.atan2(x, z), p0 = -Math.atan2(y, Math.hypot(x, z));
      if (Math.abs(y0) < T.lookDropRad) {
        on = allow; yaw = clamp(y0, -T.lookMaxYawRad, T.lookMaxYawRad); pitch = clamp(p0, -T.lookMaxPitchRad, T.lookMaxPitchRad);
        this.gaze[0] = y0 - this.lookYaw * this.lookW * T.lookShare; this.gaze[1] = p0 - this.lookPitch * this.lookW * T.lookShare;
      }
    }
    this.lookW = damp(this.lookW, on, T.lookInPerSec, dt);
    if (on) { this.lookYaw = damp(this.lookYaw, yaw, T.lookTurnPerSec, dt); this.lookPitch = damp(this.lookPitch, pitch, T.lookTurnPerSec, dt); }
    if (this.lookW < 0.01) return;
    const S = P.fk(), w = this.lookW * T.lookShare;
    // aim in model space, shared between neck and head
    qeuler(_q, 0, this.lookPitch, this.lookYaw, 0);
    qinvmul(_q2, 0, S.wq, UCHEST * 4, _q, 0);
    const half = _h; qid(half); qnlerp(half, 0, half, 0, _q2, 0, 0.4);
    qnlerp(out.q, NECK * 4, out.q, NECK * 4, half, 0, w);
    S.fk(out, NECK, HEAD + 1);
    qinvmul(_q2, 0, S.wq, NECK * 4, _q, 0);
    qnlerp(out.q, HEAD * 4, out.q, HEAD * 4, _q2, 0, w);
    P.dirty = true;
  }
}
