// One face: speech, expression, gaze, blinking, head motion and reactions.
import * as THREE from '../three.js';
import { BONE, PARENTS } from '../core/rig.js';
import { clamp, damp, lerp, smooth, rng, hash } from '../core/util.js';
import { T } from './tuning.js';
import { EXPRESSIONS, ECHO, HOSTILE, FRIENDLY } from './expressions.js';
import { CH, C, NCH, REGION, KEEP, KEEP_C, KEEP_R, IS_CORE, FOLD, CONTROLS, expand, mirrorName } from './channels.js';
import { A, deriveVisemes, closureBetween, sampleCurves, makeFrame, toShapes, toVisemes, phoneAt, softLimit } from './speech.js';
import { DELIVERY } from './track.js';
import { fromText, fromAudio, liveInput, isBuffer } from './fallback.js';
import { affect, moodFromText } from './mood.js';
import { profileFor, reduce, applyProfile } from './profiles.js';

const DNAMES = Object.keys(DELIVERY).filter(d => d !== 'fallback');
export const deliveryOf = f => DNAMES.filter(d => f & DELIVERY[d]);
const flagsOf = list => [].concat(list || []).reduce((f, d) => f | (DELIVERY[d] || 0), 0);

// Critically damped spring, stable at any dt.
function spring(s, target, time, dt) {
  if (dt <= 0) return s.x;
  const w = 2 / Math.max(1e-3, time), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = s.x - target, tmp = (s.v + w * d) * dt;
  s.v = (s.v - w * tmp) * e; s.x = target + (d + tmp) * e; return s.x;
}
const sp = (x = 0) => ({ x, v: 0 });
// Smooth value noise in -1..1.
function noise(seed) {
  const r = rng(seed), tab = Float32Array.from({ length: 256 }, () => r() * 2 - 1);
  return t => { const i = Math.floor(t), u = t - i, a = tab[i & 255], b = tab[(i + 1) & 255]; return a + (b - a) * u * u * (3 - 2 * u); };
}
// Impulse response of a beat: quick rise before the peak at 0, slower fall.
const pulse = (t, rise, fall) => t < -rise || t > fall ? 0 : t < 0 ? smooth(-rise, 0, t) : 1 - smooth(0, fall, t);

// One-shot reactions: duration, face weights over time, head motion.
const env = (u, a = 0.2, b = 0.5) => smooth(0, a, u) * (1 - smooth(b, 1, u));
const REACT = {
  nod: { dur: 0.9, head: (u, o) => { o.pitch -= T.nodRad * Math.sin(u * Math.PI * 4 - 0.3) * env(u, 0.1, 0.6) * (u < 0.5 ? 1 : 0.6) + T.nodRad * 0.3 * env(u, 0.1, 0.5); } },
  shake: { dur: 1.0, head: (u, o) => { o.yaw += T.shakeRad * Math.sin(u * Math.PI * 5) * env(u, 0.12, 0.55); } },
  shrug: { dur: 1.1, w: { browInnerUp: 0.4, browOuterUp: 0.4, mouthFrown: 0.3, mouthShrugLower: 0.5, mouthPress: 0.3 }, head: (u, o) => { o.roll += 0.08 * env(u); }, gesture: 'shrug' },
  laugh: { dur: 1.6, w: { mouthSmile: 0.8, cheekSquint: 0.7, eyeSquint: 0.45, mouthUpperUp: 0.3 }, f: (u, t, add) => add('jawOpen', 0.08 + 0.1 * Math.max(0, Math.sin(t * 30))), head: (u, o, t) => { o.pitch += 0.06 * env(u) + 0.015 * Math.sin(t * 30) * env(u); }, gesture: 'laugh' },
  sigh: { dur: 1.8, w: { eyeBlink: 0.3, browInnerUp: 0.25 }, f: (u, t, add) => add('jawOpen', 0.1 * env(u, 0.35, 0.6)), head: (u, o) => { o.pitch += 0.04 * Math.sin(u * Math.PI * 2) * env(u, 0.1, 0.8); }, gesture: 'sigh' },
  gasp: { dur: 0.9, w: { jawOpen: 0.25, mouthFunnel: 0.3, eyeWide: 0.6, browInnerUp: 0.5, browOuterUp: 0.4 }, head: (u, o) => { o.pitch += 0.05 * env(u, 0.1, 0.4); } },
  wince: { dur: 0.8, w: { eyeSquint: 0.7, eyeBlink: 0.4, browDown: 0.5, noseSneer: 0.4, mouthStretch: 0.4, mouthUpperUp: 0.3 }, head: (u, o) => { o.pitch -= 0.06 * env(u, 0.1, 0.4); o.roll += 0.05 * env(u, 0.1, 0.4); } },
  startle: { dur: 0.9, w: { eyeWide: 0.8, browInnerUp: 0.6, browOuterUp: 0.7, jawOpen: 0.15 }, head: (u, o) => { o.pitch += 0.08 * env(u, 0.08, 0.3); }, gesture: 'startle' },
  smile: { dur: 1.6, w: { mouthSmile: 0.5, cheekSquint: 0.35, eyeSquint: 0.15 } },
  frown: { dur: 1.4, w: { browDown: 0.5, mouthFrown: 0.35, eyeSquint: 0.2 } },
  browRaise: { dur: 0.7, w: { browInnerUp: 0.4, browOuterUp: 0.55, eyeWide: 0.15 } },
  squint: { dur: 1.4, w: { eyeSquint: 0.5, browDown: 0.3 } },
  swallow: { dur: 0.6, w: { mouthPress: 0.5, mouthShrugLower: 0.3, mouthRollLower: 0.2 }, head: (u, o) => { o.pitch += 0.015 * env(u); } },
  glance: { dur: 1.0 },
  tilt: { dur: 1.8, head: (u, o) => { o.roll += 0.1 * env(u, 0.25, 0.65); } },
  eyeroll: { dur: 1.1, w: { browOuterUp: 0.3, mouthPress: 0.3 } },
};
// Ongoing habits, switched on with layer(name, strength).
const HABITS = {
  chew: (t, add, both) => { const ph = t * 8.5, c = 0.5 + 0.5 * Math.sin(ph), s = Math.sin(ph * 0.5 + 1); add('jawOpen', 0.09 * c); add('mouthClose', 0.09 * c); add(s > 0 ? 'jawLeft' : 'jawRight', 0.35 * Math.abs(s)); both('mouthPress', 0.35 * (1 - c)); add('mouthShrugLower', 0.2 * (1 - c)); add('cheekPuff', 0.12 * c); },
  pant: (t, add, both) => { const c = 0.5 + 0.5 * Math.sin(t * 9); add('jawOpen', 0.1 + 0.06 * c); add('nostrilDilate', 0.5 * c); both('mouthLowerDown', 0.15); },
  shiver: (t, add, both) => { const c = Math.sin(t * 55) * Math.sin(t * 7); add('jawOpen', 0.03 + 0.025 * c); both('mouthStretch', 0.2); both('browDown', 0.2); },
};
export const HABIT_NAMES = Object.keys(HABITS);
for (const r of Object.values(REACT)) r.list = Object.entries(expand(r.w || {})).map(([k, v]) => [C[k], v]);
export const REACTIONS = Object.keys(REACT);

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _hq = new THREE.Quaternion();
const LIDS = ['L', 'R'].map(s => [C['browDown' + s], C['eyeSquint' + s], C['eyeWide' + s]]);
const CHAIN = []; for (let i = BONE.head; i >= 0; i = PARENTS[i]) CHAIN.unshift(i);

export class Performer {
  constructor(svc, target, o = {}) {
    this.svc = svc; this.o = o;
    // a beast, a figure, or a plain object
    let f = target || {};
    if (f.figure && f.figure.pose) f = f.figure;
    else if (typeof f.set === 'function' && !f.stages && f.root) { this.beast = f; f = { face: {}, gaze: { yaw: 0, pitch: 0 }, intent: {}, root: f.root, meta: {} }; }
    this.figure = f; f.face ||= {}; f.gaze ||= { yaw: 0, pitch: 0 }; f.intent ||= {};
    const meta = f.meta?.face || {};
    this.meta = meta; this.rigged = !!(f.pose?.q && f.joints && f.bones);
    const seed = o.seed ?? f.id ?? this.beast?.id ?? svc.performers.size + 1;
    this.seed = typeof seed === 'string' ? hash(seed || 'face') : seed;
    this.r = rng(this.seed); this.n1 = noise(this.seed + 11); this.n2 = noise(this.seed + 23); this.n3 = noise(this.seed + 37);
    this.mirror = o.mirror ?? this.r() < 0.5;
    this.side = this.r() < 0.5 ? 1 : -1;
    this.gain = o.gain ?? 1; this.mouthGain = o.mouth ?? 1; this.life = o.life ?? 1; this.blinkRate = o.blink ?? 1;
    this.profile = profileFor(o.profile || meta.profile || (meta.kind === 'jaw' ? 'jaw' : null), this.beast);
    const chans = meta.channels ? new Set(meta.channels) : f.shapes?.size ? f.shapes : null;
    this.has = chans;
    let mode = o.speech || 'auto'; if (mode === 'auto') mode = meta.speech || (chans && chans.has('aa') && !chans.has('mouthFunnel') && !chans.has('mouthPucker') ? 'visemes' : 'shapes');
    this.visemes = mode === 'visemes';
    this.ownLids = (o.lids || meta.lids || 'face') !== 'cast';
    const cal = { ...meta.calibrate, ...o.calibrate }; this.cal = Object.keys(cal).length ? Float32Array.from(CH, n => cal[n] ?? 1) : null;
    // per-person asymmetry
    this.jit = Float32Array.from({ length: NCH }, () => 1 + (this.r() * 2 - 1) * T.asymJitter);
    this.tempo = 0.9 + 0.2 * this.r();

    this.ex = new Float32Array(NCH); this.w = new Float32Array(NCH); this.tmp = {}; this.fr = makeFrame(); this.ctl = { pupil: 0, tears: 0, flush: 0, pallor: 0 }; this.ctlOn = {};
    this.stack = new Map(); this.reacts = []; this.over = new Map(); this.handlers = {};
    this.rest = this.resolve(o.rest || 'neutral'); this.restK = o.restK ?? (o.rest ? 0.5 : 0);
    this.base = null; this.mood = { expr: this.rest.expr, k: this.restK, until: Infinity, src: 'rest' };
    this.line = null; this.heard = null; this.time = 0; this.acc = 0;
    this.blinkT = -1; this.nextBlink = 0.8 + this.r() * 3; this.blinkK = 1; this.blinkSlow = 1;
    this.sac = { x: 0, y: 0, next: 0.3 + this.r() }; this.eye = { x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, t: 1, d: 0.05 };
    this.away = { x: 0, y: 0, left: 0, on: false }; this.wander = { x: 0, y: 0, next: 1 + this.r() * 2 };
    this.hy = sp(); this.hp = sp(); this.my = sp(); this.mp = sp(); this.mr = sp(); this.hold = { y: 0, p: 0, wait: 0 };
    this.breath = this.r(); this.energy = 0; this.beatV = 0; this.beatId = 0; this.gid = 0; this.gLeft = 0; this.talkK = 0;
    this.target = null; this.lookW = 1; this.lookV = new THREE.Vector3(); this.ownsLook = false;
    this.saved = null; this.fixed = null;
    this.out = { open: 0, wide: 0, round: 0, close: 0, smile: 0, frown: 0, snarl: 0, browUp: 0, browDown: 0, worry: 0, blink: 0, squint: 0, wideEyes: 0, energy: 0, pulse: 0, ears: 0, head: { yaw: 0, pitch: 0, roll: 0 } };
    this.state = { line: null, t: 0, dur: 0, speaking: false, listening: false, source: null, silent: false, mood: 'neutral', expr: 'neutral', k: 0, open: 0, energy: 0, phone: 'sil' };
    Object.assign(f.intent, { mood: 'neutral', moodK: 0, expr: 'neutral', energy: 0, arousal: 0.4, valence: 0, speaking: false, listening: false, thinking: false, beat: 0, beatId: 0, gesture: null, delivery: '',
      breath: { phase: 0, depth: 1, rate: 1 }, head: { yaw: 0, pitch: 0, roll: 0 }, headDriven: false });
    this.enter(this.mood.expr, this.mood.k, true);
    if (typeof f.on === 'function' && f.stages) { this.off = f.on('face', dt => this.update(dt)); this.hooked = true; }
    if (this.beast) this.beast.performer = this; else f.performer = this;
  }

  resolve(m) { return this.svc.resolveMood(m); }
  get E() { return EXPRESSIONS[this.mood.expr] || EXPRESSIONS.neutral; }

  // ------------------------------------------------------------ lines
  makeLine(id, o) {
    let tr = o.track || (id != null ? this.svc.track(id) : null), source = 'track', live = null;
    const forced = o.mood != null ? this.resolve(o.mood) : o.direction ? this.resolve(o.direction) : null;
    if (!tr) {
      const g = forced?.known ? forced : moodFromText(o.text) || { expr: 'neutral', k: 0 };
      const [ar, va] = affect(g.expr), base = { id: id ?? '', expr: g.expr, k: o.k ?? g.k, flags: flagsOf(o.delivery || g.delivery), arousal: ar, valence: va * g.k };
      const dur = o.duration ?? o.dur;
      if (o.audio && isBuffer(o.audio)) { tr = this.svc.cached(id, o.audio, () => fromAudio(o.audio, { ...base, text: o.text })); source = 'audio'; }
      else if (o.audio) { live = liveInput(o.audio); tr = fromText('', { ...base, dur: dur || 1e6 }); source = 'live'; }
      else if (o.text) { tr = fromText(o.text, { ...base, dur }); source = 'text'; }
      else { tr = fromText(babble(String(id), dur || 20), { ...base, dur }); source = 'auto'; }
    }
    const L = { id, tr, source, live, t: o.t || 0, o, ext: false, rate: o.rate || 1, done: false, ei: 0, fresh: true };
    L.expr = forced?.known ? forced.expr : EXPRESSIONS[tr.expr] ? tr.expr : 'neutral';
    L.k = o.k ?? (forced?.known ? (tr.k && source === 'track' ? tr.k : forced.k) : tr.k);
    // silent lines (thoughts, telepathy) carry feeling and attention but no mouth or body motion
    L.silent = !!(o.silent ?? o.mute ?? tr.silent);
    L.loop = source === 'auto' && !o.duration && !o.dur;
    L.cv = live ? null : this.svc.curves(tr, this.visemes);
    return L;
  }
  say(id, o = {}) {
    if (id == null && !o.text && !o.audio && !o.track) return this.stop();
    if (this.line) this.finish(true);
    const L = this.line = this.makeLine(id, o);
    this.paused = false;
    if (L.expr !== 'neutral' || o.mood != null) this.feel(L.expr, L.k, Infinity, 'line');
    else if (this.mood.src === 'line' || this.mood.src === 'heard') this.mood.until = this.time + 0.4;
    this.seekEvents(L);
    // speakers often glance away as they begin
    const g = EXPRESSIONS[L.expr].gaze;
    if (L.t < 0.3 && L.tr.dur > 1.5 && this.r() < (g.avert ?? 0.3) * 1.3) this.avert(0.5 + this.r() * 0.7);
    const gest = o.gesture || EXPRESSIONS[L.expr].gesture;
    if (L.silent) { if (o.gesture) this.gesture(o.gesture, L.k || 0.6); } else if (L.tr.flags & DELIVERY.laugh) this.gesture('laugh', 0.6); else if (L.tr.flags & DELIVERY.cry) this.gesture('cry', 0.6); else if (gest && L.k > 0.6 && this.r() < 0.5) this.gesture(gest, L.k);
    this.emit('start', { id, source: L.source, expr: L.expr, k: L.k });
    return this;
  }
  sync(id, t = 0, o) {
    if (id == null) { if (this.line) { if (this.line.t >= this.line.tr.dur - 0.15) { this.finish(false); this.ended = undefined; } else this.stop(); } return this; }
    let L = this.line;
    if (!L || L.id !== id) {
      if (this.ended === id && t >= this.endedAt - 0.05) return this;       // the same finished line, still reported
      this.say(id, { ...o, t }); L = this.line;
    } else {
      if (L.loop) t %= L.tr.dur;
      if (Math.abs(t - L.t) > T.seekJumpSec || t < L.t - 0.02) { L.t = t; L.prev = undefined; this.seekEvents(L); }
    }
    if (L.loop) t %= L.tr.dur;
    L.t = t; L.ext = true; this.ended = undefined;
    return this;
  }
  seek(t) { if (this.line) { this.line.t = t; this.seekEvents(this.line); } return this; }
  pause(on = true) { this.paused = on; return this; }
  stop() { if (this.line) this.finish(true); this.ended = undefined; return this; }
  finish(cut) {
    const L = this.line; this.line = null;
    if (!cut) { this.ended = L.id; this.endedAt = L.tr.dur; }
    if (this.mood.src === 'line') this.mood.until = this.time + (L.o.hold ?? T.moodHoldSec);
    // carry the mouth's last shape out smoothly
    this.tail = this.tail || makeFrame(); this.tail.set(this.fr); this.tailK = 1;
    this.away.left = Math.min(this.away.left, 0.1);
    L.o.onEnd?.(L.id); this.emit('end', { id: L.id, cut });
  }
  seekEvents(L) {
    const ev = L.tr.events; L.ei = 0; let e = L.expr, k = L.k;
    while (L.ei < ev.length && ev[L.ei].t < L.t) { const x = ev[L.ei++]; if (x.kind === 'mood' && L.o.mood == null) e = x.expr; if (x.kind === 'moodK' && L.o.k == null) k = x.v; }
    if (L.t > 0.05 && e !== this.mood.expr && EXPRESSIONS[e]) this.feel(e, k, Infinity, 'line');
  }

  // ------------------------------------------------------------ listening
  listen(src, o = {}) {
    if (src == null) { if (this.heard) { this.heard = null; if (this.mood.src === 'heard') this.mood.until = this.time + 1.2; } return this; }
    const other = src instanceof Performer ? src : src.performer instanceof Performer ? src.performer : null;
    let tr = other ? other.line?.tr : o.track || this.svc.track(src);
    const forced = o.mood != null ? this.resolve(o.mood) : null;
    if (!tr && !other) { const g = forced || moodFromText(o.text) || { expr: 'neutral', k: 0 }; tr = fromText(o.text || babble(String(src), o.duration || 4), { id: src, dur: o.duration, expr: g.expr, k: o.k ?? g.k }); }
    const H = this.heard = { id: other ? other.line?.id : src, other, tr, t: o.t || 0, o, ext: false, ei: 0, age: 0, stance: o.stance || this.o.stance || 'neutral', delay: T.listenerDelaySec * (0.7 + 0.6 * this.r()), reacted: false, lastNod: -9 };
    H.expr = forced?.known ? forced.expr : other ? other.line?.expr || other.mood.expr : tr.expr; H.k = o.k ?? (other ? other.line?.k ?? 0.5 : tr.k || forced?.k || 0);
    if (tr) while (H.ei < tr.events.length && tr.events[H.ei].t < H.t) H.ei++;
    return this;
  }
  hear(id, t = 0, o) {
    if (id == null) return this.heard ? this.listen(null) : this;
    if (!this.heard || this.heard.id !== id) { if (this.heardEnd === id) return this; this.listen(id, { ...o, t }); }
    this.heardEnd = undefined;
    const H = this.heard; if (Math.abs(t - H.t) > T.seekJumpSec && H.tr) { H.ei = 0; while (H.ei < H.tr.events.length && H.tr.events[H.ei].t < t) H.ei++; }
    H.t = t; H.ext = true; return this;
  }
  echo(expr, stance) {
    if (stance === 'none' || expr === 'neutral') return null;
    if (stance === 'mirror') return expr;
    if (stance === 'hostile') return HOSTILE[EXPRESSIONS[expr]?.mood] || 'cold';
    if (stance === 'friendly') return FRIENDLY[expr] || FRIENDLY[EXPRESSIONS[expr]?.mood] || ECHO[expr];
    return ECHO[expr] || null;
  }

  // ------------------------------------------------------------ mood
  setMood(m, k, o = {}) {
    if (typeof k === 'object' && k) { o = k; k = undefined; }
    if (m == null) { this.base = null; this.feel(this.rest.expr, this.restK, Infinity, 'rest', o); return this; }
    const r = this.resolve(m); if (!r.known) return this;
    const kk = clamp(k ?? (r.k || 0.7));
    this.base = o.hold ? this.base : { expr: r.expr, k: kk };
    this.feel(r.expr, kk, o.hold ? this.time + o.hold : Infinity, o.hold ? 'held' : 'base', o);
    return this;
  }
  feel(expr, k, until, src, o = {}) {
    if (!EXPRESSIONS[expr]) expr = 'neutral';
    const changed = expr !== this.mood.expr;
    this.mood = { expr, k, until, src, fade: o.fade };
    this.enter(expr, k, o.snap, o.fade);
    if (changed) { if (!o.snap && this.r() < 0.4 && this.time - (this.lastBlink ?? -9) > T.blinkRestSec) this.nextBlink = Math.min(this.nextBlink, 0.05 + this.r() * 0.1); this.emit('mood', { expr, mood: EXPRESSIONS[expr].mood, k }); }
  }
  enter(expr, k, snap, fade) {
    for (const [n, s] of this.stack) if (n !== expr) { s.target = 0; s.fade = fade; if (snap) this.stack.delete(n); }
    if (expr === 'neutral' || k <= 0) return;
    let s = this.stack.get(expr);
    if (!s) {
      const E = EXPRESSIONS[expr], list = [], ctl = {};
      for (let [n, v] of Object.entries(expand(E.w))) {
        if (n in this.ctl) { ctl[n] = v; continue; }
        if (this.mirror) n = mirrorName(n);
        if (n === 'browInnerUpL' || n === 'browInnerUpR') { if (this.has && !this.has.has(n)) { n = 'browInnerUp'; v *= 0.5; } }
        list.push([C[n], v * (E.still ? 1 : this.jit[C[n]])]);
      }
      this.stack.set(expr, s = { E, list, ctl, lv: [0, 0, 0], age: 0, target: k });
    }
    s.target = k; s.fade = fade; if (k > s.lv[0] + 0.2) s.age = 0;
    if (snap) { s.lv.fill(k); }
  }

  // ------------------------------------------------------------ gaze and reactions
  lookAt(target, o = {}) {
    this.target = target ?? null; this.lookW = o.weight ?? 1;
    if (o.snap) this.snapLook = true;
    if (!this.target && this.ownsLook) { this.figure.look = null; this.ownsLook = false; }
    return this;
  }
  avert(sec, yaw, pitch) {
    const g = this.E.gaze, s = this.r() < 0.7 ? this.side : -this.side;
    this.away.x = s * (yaw ?? g.yaw ?? T.avertYawRad) * (0.7 + 0.5 * this.r()); this.away.y = (pitch ?? g.pitch ?? -0.06) * (0.7 + 0.5 * this.r()) + (this.r() - 0.5) * 0.05;
    this.away.left = sec; this.away.on = true;
  }
  think(sec = 1.5) { this.avert(sec, 0.28, 0.16); this.thinking = sec; return this; }
  // A blink prompted by an event, unless one just happened.
  prompt(k = 1) { if (this.blinkRate > 0 && this.time - (this.lastBlink ?? -9) > T.blinkRestSec) this.blink(k); }
  blink(k = 1) { if (this.blinkT < 0) { this.lastBlink = this.time; this.blinkT = 0; this.blinkK = k; this.blinkSlow = (this.E.slow || 1) * (0.9 + 0.2 * this.r()); } return this; }
  react(name, k = 1) {
    const R = REACT[name]; if (!R) { this.gesture(name, k); return this; }
    if (name === 'glance') { this.avert(0.5 + 0.4 * this.r()); return this; }
    this.reacts = this.reacts.filter(r => r.name !== name); this.reacts.push({ name, R, k, t: 0, s: this.r() < 0.5 ? 1 : -1 });
    if (R.gesture) this.gesture(R.gesture, k); else if ((name === 'nod' || name === 'shake') && !this.drivesHead()) this.gesture(name, k);
    return this;
  }
  gesture(name, k = 1, extra) { this.figure.intent.gesture = { name, id: ++this.gid, k: clamp(k), ...extra }; this.gLeft = T.gestureHoldSec; this.emit('gesture', this.figure.intent.gesture); }
  layer(name, w, fade = 0.25) {
    let l = this.over.get(name);
    if (!w) { if (l) { l.target = 0; l.fade = fade; } return this; }
    if (typeof w !== 'object') { if (HABITS[name]) this.over.set(name, { habit: HABITS[name], k: w === true ? 1 : +w, list: [], v: l ? l.v : fade > 0 ? 0 : 1, target: 1, fade }); return this; }
    const list = Object.entries(expand(w)).filter(([n]) => C[n] !== undefined).map(([n, v]) => [C[n], v]);
    this.over.set(name, { list, v: l ? l.v : fade > 0 ? 0 : 1, target: 1, fade }); return this;
  }
  pose(w) { this.fixed = w ? expand(w) : null; if (!w) for (const n of CH) if (this.figure.face[n]) this.figure.face[n] = 0; return this; }
  on(ev, fn) { (this.handlers[ev] ||= []).push(fn); return () => { this.handlers[ev] = this.handlers[ev].filter(f => f !== fn); }; }
  emit(ev, d) { const h = this.handlers[ev]; if (h) for (const f of h) f(d, this); const a = this.handlers['*']; if (a) for (const f of a) f({ type: ev, ...d }, this); }
  // After a cut: the next update, even with dt 0, lands fully in the current expression and look direction.
  reset() { this.enter(this.mood.expr, this.mood.k, true); this.snapLook = true; this.reacts.length = 0; this.away.left = 0; this.away.on = false; this.tailK = 0; this.fr.fill(0); this.blinkT = -1; this.sway = this.swayR = 0; this.thinkK = 0; this.thinking = 0; this.driveK = 1; for (const l of this.over.values()) l.v = l.target; return this; }

  headMode() {
    const m = this.o.head || 'auto';
    if (!this.rigged || m === 'off' || !this.svc.tier.head) return 'off';
    if (m !== 'auto') return m;
    return this.figure.anim || this.figure.stages?.anim?.length ? 'additive' : 'full';
  }
  drivesHead() { return this.headMode() !== 'off'; }

  // ------------------------------------------------------------ frame
  update(dt) {
    if (this.figure.disposed) return this.dispose();
    if (!this.hooked) this.manual = true;
    const tier = this.svc.tier, L = this.line;
    if (L && !L.ext && !this.paused) L.t = L.o.clock ? L.o.clock() : L.t + dt * L.rate;
    if (this.heard && !this.heard.ext && !this.heard.other) this.heard.t += dt;
    if (this.figure.cut !== this.cut) { if (this.cut !== undefined) this.reset(); this.cut = this.figure.cut; }
    let hz = L ? tier.speakHz : tier.idleHz; const lod = this.figure.lod || 0;
    if (lod >= 2) hz = Math.min(hz || 60, L ? 20 : 10); else if (lod === 1 && !L) hz = Math.min(hz || 60, 20);
    this.acc += dt;
    if (hz && this.acc < 1 / hz - 1e-4 && !this.snapLook && !(L && L.fresh)) { this.applyHead(); return; }
    dt = Math.min(this.acc, 0.25); this.acc = 0;
    this.step(dt);
  }

  step(dt) {
    const f = this.figure, r = this.r, tier = this.svc.tier; this.time += dt;
    let L = this.line;
    // ---- speech clock and events
    let beat = 0, beatHead = 0, beatSide = 0, quest = 0, sway = 0, swayR = 0;
    if (L) {
      L.fresh = false;
      if (L.loop && L.t >= L.tr.dur) { L.t %= L.tr.dur; L.ei = 0; L.prev = undefined; }
      const ev = L.tr.events, t = L.t;
      while (L.ei < ev.length && ev[L.ei].t <= t + 0.08) {
        const e = ev[L.ei++];
        switch (e.kind) {
          case 'beat': if (L.silent) break; this.beatId++; this.beatV = Math.max(this.beatV, e.v); this.emit('beat', e);
            if (e.v > 0.8 && r() < 0.06) this.prompt(0.9); break;
          case 'phrase': this.emit('phrase', e); if (t > 0.5 && !this.away.on && r() < (this.E.gaze.avert ?? 0.3) * 0.8) this.avert(lerp(T.avertMinSec, T.avertMaxSec, r())); break;
          case 'end': if (e.v > 0.7) { this.away.left = Math.min(this.away.left, 0); if (r() < 0.35 * this.blinkRate && this.time - (this.lastBlink ?? -9) > T.blinkRestSec) this.nextBlink = Math.min(this.nextBlink, 0.05); } break;
          case 'think': if (r() < 0.7) this.think(0.5 + e.v * 0.8); break;
          case 'nod': case 'shake': if (!L.silent && r() < 0.75) this.react(e.kind, e.v * 0.8); break;
          case 'shrug': if (!L.silent && r() < 0.6) this.react('shrug', e.v); break;
          case 'glance': this.avert(0.6); break;
          case 'blink': this.blink(); break;
          case 'mood': if (L.o.mood == null && EXPRESSIONS[e.expr]) { const n = ev[L.ei]; this.feel(e.expr, n?.kind === 'moodK' && L.o.k == null ? n.v : L.k || 0.7, Infinity, 'line'); } break;
        }
      }
      // look-ahead envelopes, evaluated from time so they survive seeking
      for (let i = Math.max(0, L.ei - 8); i < ev.length && ev[i].t < t + 0.6; i++) {
        const e = ev[i], d = t - e.t;
        if (e.kind === 'beat') { const p = pulse(d, 0.16, 0.4) * e.v; if (p > beat) beat = p; const h = pulse(d - 0.06, T.beatRiseSec, T.beatFallSec) * e.v; beatHead += h; beatSide += h * (((i * 7919 + this.seed) % 5) - 2) / 2; }
        else if (e.kind === 'phrase' && d > -0.2) { const h = ((i + 1) * 2654435761 + this.seed * 40503) >>> 0; sway = ((h >>> 8) % 200 - 100) / 100; swayR = ((h >>> 16) % 200 - 100) / 100; }
        else if (e.kind === 'phrase' && d > -0.2) { const h = Math.imul((i + 1) ^ this.seed, 2654435761) >>> 0; sway = ((h >>> 8) % 200 - 100) / 100; swayR = ((h >>> 20) % 200 - 100) / 100; }
        else if (e.kind === 'question') quest = Math.max(quest, pulse(d - 0.35, 0.4, 0.7) * (0.5 + 0.5 * e.v));
        else if (e.kind === 'end' && e.v > 0.7 && d > -0.5 && this.away.on) this.away.left = 0;   // eyes return before yielding the floor
      }
      if (L.live) { this.fr.set(L.live.update(dt)); if (this.visemes) deriveVisemes(this.fr); if (L.live.beat && !L.silent) { this.beatId++; this.beatV = L.live.beat; } beat = beatHead = this.beatV; }
      else {
        const lead = T.lipLeadSec + (this.svc.lead || 0);
        let at = t + lead;
        // at low frame rates, do not step over a closure
        if (dt > 0.025 && L.prev !== undefined && t > L.prev && t - L.prev < 0.2) { const c = closureBetween(L.cv, L.prev + lead, at); if (c !== null) at = c; }
        sampleCurves(L.cv, at, this.fr);
        L.prev = t;
      }
      this.pulse = this.fr[A.loud] * (1 - 0.6 * this.fr[A.close]);
      if (L.silent) { this.fr.fill(0); beat *= 0.5; beatHead = beatSide = sway = swayR = 0; quest *= 0.6; }
      if (t >= L.tr.dur + (L.ext ? 0.25 : 0)) { this.finish(false); L = null; }
    }
    if (!L) {
      this.pulse = 0;
      if (this.tailK > 0.01) { this.tailK = damp(this.tailK, 0, 14, dt); for (let i = 0; i < this.fr.length; i++) this.fr[i] = this.tail[i] * this.tailK; }
      else if (this.tailK) { this.tailK = 0; this.fr.fill(0); }
    }
    const fr = this.fr, act = fr[A.act];

    // ---- listening
    const H = this.heard;
    if (H) {
      if (H.other) { if (H.other.line) { if (H.tr !== H.other.line.tr) { H.tr = H.other.line.tr; H.ei = 0; H.expr = H.other.line.expr; H.k = H.other.line.k; H.reacted = false; H.age = 0; H.id = H.other.line.id; } H.t = H.other.line.t; } else H.t = Infinity; }
      H.age += dt;
      if (!H.reacted && H.age > H.delay && H.tr) {
        H.reacted = true; const e = this.echo(H.expr, H.stance);
        if (e && !L && this.mood.src !== 'held') this.feel(e, clamp(H.k * T.listenerGain * (H.stance === 'mirror' ? 1.4 : H.stance === 'neutral' ? 1 : 1.2)), Infinity, 'heard');
      }
      if (H.tr && H.t !== Infinity) {
        const ev = H.tr.events;
        while (H.ei < ev.length && ev[H.ei].t <= H.t - 0.25) {
          const e = ev[H.ei++];
          if (L || H.stance === 'none') continue;
          const warm = H.stance === 'friendly' || H.stance === 'mirror' ? 1.8 : H.stance === 'hostile' ? 0.2 : 1;
          if (e.kind === 'end' && H.t - H.lastNod > 2.2 && r() < 0.4 * warm) { H.lastNod = H.t; this.react('nod', 0.45 + 0.3 * r()); }
          else if (e.kind === 'beat' && e.v > 0.75 && r() < 0.25 * warm) this.react('browRaise', 0.5);
        else if (e.kind === 'question') this.react(r() < 0.5 ? 'tilt' : 'browRaise', 0.6);
          else if (e.kind === 'mood') { const x = this.echo(e.expr, H.stance); if (x) this.feel(x, H.k * T.listenerGain, Infinity, 'heard'); }
        }
        if (H.tr.flags & DELIVERY.laugh && !H.laughed && H.age > 1 && H.stance !== 'hostile' && H.stance !== 'none') { H.laughed = true; if (r() < 0.6) this.react('smile', 0.8); }
      }
      if (!H.other && H.tr && H.t > H.tr.dur + 0.3) { this.heardEnd = H.id; this.listen(null); }
    }

    // ---- mood lifetime
    if (this.time > this.mood.until) { const b = this.base; this.feel(b ? b.expr : this.rest.expr, b ? b.k : this.restK, Infinity, b ? 'base' : 'rest', { fade: T.moodFadeSec }); }
    const E = this.E, still = !!E.still && this.mood.k > 0.5;

    // ---- expression layers
    const ex = this.ex; ex.fill(0); const ctl = { pupil: 0, tears: 0, flush: 0, pallor: 0 };
    let jawK = 0, lipK = 0, beatK = 0, browK = 0, tremor = 0;
    const drive = L ? 1 + 0.2 * fr[A.loud] : 1;
    this.driveK = damp(this.driveK ?? 1, drive, 4, dt);
    for (const [n, s] of this.stack) {
      s.age += dt; const X = s.E, settle = lerp(1, X.settle ?? 1, smooth(0.6, 0.6 + T.settleSec, s.age));
      const goal = s.target * settle;
      for (let g = 0; g < 3; g++) {
        const up = goal > s.lv[g], time = (s.fade ?? (up ? X.on : X.off)) * (up ? 1 + g * 0.25 : 1);
        if (up && g > 0 && s.age < T.mouthLagSec * g * 0.5 && !s.fade) continue;
        s.lv[g] = damp(s.lv[g], goal, 3 / Math.max(0.03, time), dt);
      }
      const lv = s.lv[0];
      if (s.target === 0 && lv < 0.004 && s.lv[2] < 0.004) { this.stack.delete(n); continue; }
      const k = X.still ? 1 : T.exprGain * this.gain * this.driveK, L3 = this.l3 || (this.l3 = [0, 0, 0]);
      for (let g = 0; g < 3; g++) L3[g] = (X.still ? s.lv[g] : Math.pow(s.lv[g], T.exprCurve)) * k;
      for (let i = 0; i < s.list.length; i++) { const c = s.list[i][0]; ex[c] += s.list[i][1] * L3[REGION[c]]; }
      for (const c in s.ctl) ctl[c] += s.ctl[c] * lv;
      const tk = X.talk || {}; jawK += ((tk.jaw ?? 1) - 1) * lv; lipK += ((tk.lips ?? 1) - 1) * lv; beatK += ((tk.beat ?? 1) - 1) * lv; browK += ((tk.brow ?? 1) - 1) * lv; tremor += (X.tremor || 0) * lv;
    }
    jawK = (1 + jawK) * this.mouthGain; lipK = (1 + lipK) * this.mouthGain * T.lipGain; beatK = Math.max(0, 1 + beatK); browK = 1 + browK;

    const w = this.w, add = (n, v) => { w[C[n]] += v; }, both = (n, v) => { w[C[n + 'L']] += v; w[C[n + 'R']] += v; };

    // ---- speech over expression
    const close = fr[A.close], round = clamp(fr[A.round] + fr[A.bite] * 0.5);
    // a smiling mouth rounds less
    const smiling = clamp((ex[C.mouthSmileL] + ex[C.mouthSmileR]) * 0.8);
    for (let i = 0; i < NCH; i++) { let v = ex[i]; if (v !== 0 && act > 0) v *= lerp(1, KEEP[i], act) * lerp(1, KEEP_R[i], round) * lerp(1, KEEP_C[i], close); w[i] = v; }
    const exJaw = w[C.jawOpen]; w[C.jawOpen] = 0;
    let open = 0;
    if (act > 0.001 || close > 0) {
      const tmp = this.tmp; for (const k in tmp) tmp[k] = 0;
      open = this.visemes ? toVisemes(fr, tmp, jawK) : toShapes(fr, tmp, jawK * (1 - 0.15 * smiling), lipK, 1 - 0.7 * smiling, 1 - 0.6 * clamp(ex[C.mouthFrownL] * 2 + ex[C.browDownL]));
      for (const k in tmp) if (tmp[k]) w[C[k]] += tmp[k];
      if (fr[A.laugh] > 0 || (L && L.tr.flags & DELIVERY.laugh)) { const g = Math.max(fr[A.laugh], L && L.tr.flags & DELIVERY.laugh ? 0.5 * act : 0); both('mouthSmile', 0.35 * g); both('cheekSquint', 0.35 * g); both('eyeSquint', 0.2 * g); }
      if (L && L.tr.flags & DELIVERY.shout) { add('neckTension', 0.6 * fr[A.loud]); add('nostrilDilate', 0.3 * act); }
      if (L && L.tr.flags & DELIVERY.strained) { add('neckTension', 0.5 * act); both('mouthStretch', 0.2 * act); }
    }
    // expression opening yields to speech and never breaks a closure
    const ej = exJaw * (1 - 0.6 * act) * (1 - close);
    w[C.jawOpen] = this.visemes ? ej : Math.max(w[C.jawOpen], ej) + 0.3 * Math.min(w[C.jawOpen], ej) * (1 - close);
    if (!this.visemes && w[C.jawOpen] > T.jawKnee && act > 0) w[C.jawOpen] = softLimit(w[C.jawOpen], T.jawKnee + 0.1, 0.85);
    open = Math.max(open, ej);

    // ---- accents
    const micro = tier.micro * this.life * T.microGain * (still ? 0 : 1);
    if (beat > 0.001) {
      // accents push further in the direction the expression already leans
      const b = beat * this.gain * T.accentGain, room = 1 - 0.6 * clamp(ex[C.browOuterUpL] + ex[C.browInnerUp] * 0.6);
      if (smiling > 0.1) { both('cheekSquint', 0.25 * b * smiling); both('eyeSquint', 0.2 * b * smiling); both('mouthSmile', 0.15 * b * smiling * (1 - round * 0.5)); }
      if (browK >= 0) { const q = b * browK * room; add('browInnerUp', 0.2 * q * (1 - 0.7 * smiling)); add('browOuterUpL', 0.42 * q * (this.mirror ? 0.8 : 1)); add('browOuterUpR', 0.42 * q * (this.mirror ? 1 : 0.8)); both('eyeWide', 0.12 * q * (1 - smiling)); }
      else { both('browDown', -0.3 * b * browK); both('noseSneer', -0.2 * b * browK * clamp(ex[C.noseSneerL] * 3)); both('eyeSquint', -0.12 * b * browK); }
    }
    for (const [d, q, o] of LIDS) {

      if (w[d] > 0.6) w[d] = softLimit(w[d], 0.6, T.browMax);
      // lowered brows already narrow the eye; stacking a full squint and widening on top pinches the lid
      if (w[o] > 0.1 && w[q] > 0) w[q] *= 1 - 0.6 * clamp(w[o] * 1.5);
      if (w[d] > 0.5 && w[q] > 0) w[q] *= 1 - 0.35 * clamp((w[d] - 0.5) * 2);
    }
    if (quest > 0) { add('browInnerUp', 0.25 * quest); both('browOuterUp', 0.3 * quest); both('eyeWide', 0.1 * quest); }
    if (this.thinking > 0) { this.thinking -= dt; }
    this.thinkK = damp(this.thinkK || 0, this.thinking > 0 ? 1 : 0, 5, dt);
    if (this.thinkK > 0.01) { const s = this.mirror ? 'R' : 'L'; add('browDown' + s, 0.2 * this.thinkK); add('eyeSquint' + s, 0.15 * this.thinkK); if (act < 0.5) both('mouthPress', 0.25 * this.thinkK * (1 - act)); }

    // ---- life
    const br = E.breath || {}, bRate = lerp(1, br.rate ?? 1, this.mood.k), bDepth = lerp(1, br.depth ?? 1, this.mood.k);
    this.breath = (this.breath + dt * bRate * this.tempo / T.breathPeriodSec * (L ? 1.3 : 1)) % 1;
    const inhale = Math.sin(this.breath * Math.PI * 2);
    if (micro > 0) {
      const t = this.time * this.tempo;
      add('nostrilDilate', 0.12 * Math.max(0, inhale) * bDepth * micro);
      const a = this.n1(t * 0.35), b = this.n2(t * 0.5 + 40), c = this.n3(t * 0.27 + 90);
      add('browInnerUp', 0.05 * Math.max(0, a) * micro); add('browOuterUpL', 0.06 * Math.max(0, b) * micro); add('browOuterUpR', 0.06 * Math.max(0, c) * micro);
      both('browDown', 0.05 * Math.max(0, -a) * micro); both('eyeSquint', 0.05 * Math.max(0, -b) * micro);
      if (act < 0.3) { const q = (1 - act / 0.3) * micro; both('mouthPress', 0.12 * Math.max(0, this.n2(t * 0.21 + 7) - 0.3) * q); add(c > 0 ? 'mouthLeft' : 'mouthRight', 0.05 * Math.abs(c) * q); }
      if (tremor > 0.01) { const j = this.n3(t * 9) * tremor; add('mouthShrugLower', 0.12 * Math.max(0, j)); both('mouthFrown', 0.08 * Math.max(0, -j)); w[C.jawOpen] += 0.012 * Math.max(0, j) * (1 - close); }
      // now and then a swallow or a small shift while idle
      this.fidget = (this.fidget ?? 6 + r() * 10) - dt;
      if (this.fidget < 0) { this.fidget = 8 + r() * 14; if (!L && !this.heard) this.react(r() < 0.6 ? 'swallow' : 'browRaise', 0.5); }
    }

    // ---- reactions
    const hd = this.hd || (this.hd = { yaw: 0, pitch: 0, roll: 0 }); hd.yaw = hd.pitch = hd.roll = 0;
    let roll = null;
    for (let i = this.reacts.length - 1; i >= 0; i--) {
      const x = this.reacts[i]; x.t += dt; const u = x.t / x.R.dur;
      if (u >= 1) { this.reacts.splice(i, 1); continue; }
      const e = env(u, x.R.dur < 1 ? 0.15 : 0.22, 0.55) * x.k;
      for (const [c, v] of x.R.list) w[c] += v * e * (act > 0 ? lerp(1, KEEP[c], act) * lerp(1, KEEP_C[c], close) * (c === C.jawOpen ? 1 - act : 1) : 1);
      if (x.R.f) x.R.f(u, x.t, (n, v) => add(n, v * e * (1 - act)));
      if (x.R.head) { const o = { yaw: 0, pitch: 0, roll: 0 }; x.R.head(u, o, x.t); hd.yaw += o.yaw * x.k; hd.pitch += o.pitch * x.k; hd.roll += o.roll * x.k * x.s; }
      if (x.name === 'eyeroll') roll = u;
    }
    for (const [n, l] of this.over) {
      l.v = l.fade > 0 ? clamp(l.v + Math.sign(l.target - l.v) * Math.min(Math.abs(l.target - l.v), dt / l.fade)) : l.target;
      if (l.v <= 0 && l.target === 0) { this.over.delete(n); continue; }
      for (const [c, v] of l.list) w[c] += v * l.v;
      if (l.habit && act < 1) { const k = l.v * l.k * (1 - act); l.habit(this.time * this.tempo, (c, v) => add(c, v * k), (c, v) => both(c, v * k)); }
    }

    // ---- gaze and head
    this.sway = damp(this.sway || 0, L ? sway * Math.min(1.3, beatK) : 0, 2.5, dt); this.swayR = damp(this.swayR || 0, L ? swayR * Math.min(1.3, beatK) : 0, 2.5, dt);
    this.look(dt, E, still, Math.min(1.2, beatHead * beatK), clamp(beatSide * beatK, -1, 1), quest, roll, inhale * bDepth);

    // ---- blink
    let b = 0; const rate = (E.blink ?? 1) * this.blinkRate * (L ? 1.15 : 1);
    if (rate > 0 && !still) {
      this.nextBlink -= dt * rate;
      if (this.nextBlink <= 0 && this.blinkT < 0) { this.blink(r() < 0.1 ? 0.7 : 1); this.nextBlink = r() < T.doubleBlinkChance ? 0.32 : lerp(T.blinkGapMinSec, T.blinkGapMaxSec, r() ** 1.3); }
    }
    if (this.blinkT >= 0) {
      this.blinkT += dt / this.blinkSlow; const c = T.blinkCloseSec, h = c + T.blinkHoldSec, t = this.blinkT;
      if (t < c) b = (t / c) ** 1.5; else if (t < h) b = 1; else { const u = (t - h) / T.blinkOpenSec; if (u >= 1) { this.blinkT = -1; if (this.nextBlink < 0.2) this.nextBlink = 0.2 + r(); } else b = (1 - u) ** 2; }
      b *= this.blinkK;
    }
    for (const s of ['L', 'R']) { const i = C['eyeBlink' + s], base = clamp(w[i]); w[i] = base + (1 - base) * b; }

    // ---- output
    const face = f.face;
    if (this.fixed) { for (const n of CH) if (face[n] !== undefined || this.fixed[n] !== undefined) face[n] = this.fixed[n] || 0; }
    else if (!this.profile.custom) {
      if (!tier.full) for (let i = 0; i < FOLD.length; i++) { const [a, b, k] = FOLD[i]; w[b] += w[a] * k * (b === C.jawOpen ? 1 - close : 1); }
      for (let i = 0; i < NCH; i++) {
        let v = w[i]; if (this.cal) v *= this.cal[i];
        v = v > 1 ? 1 : v > 0.001 ? v : 0;
        if (!tier.full && !IS_CORE[i]) v = 0;
        if (v || face[CH[i]] !== undefined) face[CH[i]] = v;
      }
    }
    if (tier.extras && this.o.controls !== false && !this.fixed) {
      const ar = L ? L.tr.arousal : affect(this.mood.expr)[0];
      ctl.pupil += (ar - 0.45) * 0.5 * (L ? 1 : this.mood.k);
      for (const c of CONTROLS) {
        this.ctl[c] = damp(this.ctl[c], clamp(ctl[c], c === 'pupil' ? -1 : 0, 1), c === 'pupil' ? 2 : 0.8, dt);
        // flush and pallor are also game-set states on cast figures: leave them alone while the game holds one
        const shared = c === 'flush' || c === 'pallor';
        if (shared && !this.ctlOn[c] && (f.state?.[c] > 0.01 || face[c] > 0.01)) continue;
        if (Math.abs(this.ctl[c]) > 0.01) { face[c] = this.ctl[c]; this.ctlOn[c] = true; }
        else if (this.ctlOn[c]) { if (shared && face[c] !== 0) face[c] = 0; else { this.ctlOn[c] = false; delete face[c]; } }
      }
    }

    // ---- intent
    const I = f.intent, [pa, pv] = affect(this.mood.expr), mk = this.mood.k;
    const arousal = L ? L.tr.arousal : lerp(0.35, pa, mk);
    const talk = !!L && !L.silent;
    this.energy = damp(this.energy, talk ? clamp(arousal * 0.6 + fr[A.loud] * 0.5) : clamp((arousal - 0.3) * 0.8), talk ? 5 : 2, dt);
    this.beatV = damp(this.beatV, 0, 6, dt);
    if (this.gLeft > 0 && (this.gLeft -= dt) <= 0) I.gesture = null;
    I.mood = E.mood; I.moodK = mk; I.expr = this.mood.expr; I.energy = this.energy; I.arousal = arousal; I.valence = L ? L.tr.valence : pv * mk;
    I.speaking = talk; I.thinking = !!L && L.silent; I.listening = !!this.heard && !L && (!this.heard.other || !!this.heard.other.line); I.beat = !talk ? 0 : !L.live ? beat : this.beatV; I.beatId = this.beatId;
    I.delivery = talk ? (L.dl ??= deliveryOf(L.tr.flags)[0] || '') : '';
    I.breath.phase = this.breath; I.breath.depth = bDepth; I.breath.rate = bRate;
    const S = this.state; S.line = L ? L.id : null; S.t = L ? L.t : 0; S.dur = L ? L.tr.dur : 0; S.speaking = !!L; S.silent = !!L && L.silent; S.listening = I.listening; S.source = L ? L.source : null;
    S.mood = E.mood; S.expr = this.mood.expr; S.k = mk; S.open = open; S.energy = this.energy; S.phone = talk && !L.live ? phoneAt(L.tr, L.t) : 'sil';
    reduce(this, w, fr, open, dt);
    if (!this.fixed) applyProfile(this);
  }

  // World position of a look target.
  targetPos(t, out) {
    if (!t) return null;
    if (typeof t === 'function') t = t(); if (!t) return null;
    if (t.isVector3) return out.copy(t);
    if (Array.isArray(t)) return out.set(t[0], t[1], t[2]);
    if (t instanceof Performer) return t.eyePos(out);
    if (t.performer instanceof Performer) return t.performer.eyePos(out);
    if (t.figure?.pose) t = t.figure;
    if (t.bones && t.joints) { t.root.updateMatrixWorld(true); t.bones[BONE.eyeL].getWorldPosition(out); return out.lerp(t.bones[BONE.eyeR].getWorldPosition(_w), 0.5); }
    if (t.socket && t.root) { const s = t.socket('eyes') || t.socket('head'); if (s) return s.getWorldPosition(out); }
    if (t.isObject3D) return t.getWorldPosition(out);
    if (t.x !== undefined) return out.set(t.x, t.y, t.z);
    return null;
  }
  eyePos(out = new THREE.Vector3()) {
    const f = this.figure;
    if (this.rigged) { f.root.updateMatrixWorld(true); f.bones[BONE.eyeL].getWorldPosition(out); return out.lerp(f.bones[BONE.eyeR].getWorldPosition(_w), 0.5); }
    const b = this.beast; if (b) { const s = b.socket?.('eyes') || b.socket?.('head'); if (s) return s.getWorldPosition(out); b.root.getWorldPosition(out); out.y += (b.height || 1) * 0.8; return out; }
    return f.root ? f.root.getWorldPosition(out) : out.set(0, 0, 0);
  }

  // Head transform from the pose being built this frame (before our own offsets).
  headFrame() {
    const f = this.figure, q = f.pose.q, pos = this._hp || (this._hp = new THREE.Vector3()), rot = this._hr || (this._hr = new THREE.Quaternion()), chest = this._cr || (this._cr = new THREE.Quaternion());
    this.unapply();
    f.root.updateWorldMatrix(true, false);
    f.root.matrixWorld.decompose(pos, rot, _w); const sc = _w.x;
    for (const i of CHAIN) {
      const b = f.bones[i];
      if (i === 0) { const j = f.joints, k = f.hipHeight; _v.set(j[0] + f.pose.hips[0] * k, j[1] + f.pose.hips[1] * k, j[2] + f.pose.hips[2] * k); } else _v.copy(b.position);
      pos.add(_v.multiplyScalar(sc).applyQuaternion(rot)); rot.multiply(_q.fromArray(q, i * 4));
      if (i === BONE.chest2) chest.copy(rot);
    }
    const j = f.joints, e = BONE.eyeL * 3, h = BONE.head * 3;
    pos.add(_v.set(0, j[e + 1] - j[h + 1], j[e + 2] - j[h + 2]).multiplyScalar(sc).applyQuaternion(rot));
  }

  look(dt, E, still, beat, side, quest, roll, breath) {
    const f = this.figure, r = this.r, g = E.gaze || {}, L = this.line, mode = this.headMode();
    const motion = (this.svc.engine?.comfort?.motion ?? 1) * T.headGain * (this.o.headGain ?? 1);
    const tgt = (L && L.o.to) || (this.heard && !L && (this.heard.o.from || (this.heard.other?.line ? this.heard.other : null))) || this.target;
    const tp = this.tp || (this.tp = new THREE.Vector3());
    let has = !!this.targetPos(tgt, tp), own = has;
    if (!has && f.look?.isVector3 && !this.ownsLook) { tp.copy(f.look); has = true; }
    if (own && this.o.driveLook !== false) { this.lookV.copy(tp); f.look = this.lookV; this.ownsLook = true; }
    else if (!own && this.ownsLook) { f.look = null; this.ownsLook = false; }

    // direction to the target in chest space and in head space
    let cy = 0, cp = 0, dist = 0;
    if (this.rigged) this.headFrame();
    const toAngles = q => { _v.subVectors(tp, this._hp).applyQuaternion(_q2.copy(q).invert()); return [Math.atan2(_v.x, _v.z), Math.atan2(_v.y, Math.hypot(_v.x, _v.z))]; };
    if (has) {
      if (this.rigged) { [cy, cp] = toAngles(this._cr); dist = tp.distanceTo(this._hp); }
      else if (f.root) { this.eyePos(this._hp || (this._hp = new THREE.Vector3())); f.root.getWorldQuaternion(_q); [cy, cp] = toAngles(_q); dist = tp.distanceTo(this._hp); }
    }
    const behind = has && Math.abs(cy) > 2.2;

    // ---- attention offsets
    const engaged = !!(L || this.heard);
    if (this.away.on && (this.away.left -= dt) <= 0) this.away.on = false;
    this.sac.next -= dt / (g.hold ?? 1);
    if (this.sac.next <= 0 && !still) {
      this.sac.next = lerp(T.saccadeGapMinSec, T.saccadeGapMaxSec, r() ** 1.5);
      // scan between the other person's eyes and mouth
      const amp = (has ? (dist > 0 ? clamp(Math.atan(0.035 / dist), 0.012, 0.06) : T.saccadeRad) : T.idleSaccadeRad * 0.4) * (g.sac ?? 1);
      const pick = r();
      if (has && pick < 0.75) { const P = [[1, 0.1], [-1, 0.1], [0, -1.6], [0, 0]][Math.floor(r() * 4)]; this.sac.x = P[0] * amp + (r() - 0.5) * amp * 0.4; this.sac.y = P[1] * amp + (r() - 0.5) * amp * 0.4; }
      else { this.sac.x = (r() * 2 - 1) * amp * 1.5; this.sac.y = (r() * 2 - 1) * amp; }
      if (!this.away.on && has) {
        const p = (g.avert ?? 0.3) * (L ? 0.35 : this.heard ? 0.12 : 0.4);
        if (r() < p && !(L && L.tr.dur - L.t < 0.8)) this.avert(lerp(T.avertMinSec, T.avertMaxSec, r()));
      }
    }
    if (!has && !still && (this.wander.next -= dt) <= 0) {
      this.wander.next = 1.5 + r() * 4; const k = this.life * (engaged ? 0.4 : 1);
      this.wander.x = r() < 0.35 ? 0 : (r() * 2 - 1) * 0.45 * k; this.wander.y = (r() * 2 - 1) * 0.12 * k + (g.bias || 0);
    }
    let ox = this.sac.x, oy = this.sac.y + (g.bias || 0) * this.mood.k * (has ? 0.5 : 1);
    let ax = this.away.on ? this.away.x : 0, ay = this.away.on ? this.away.y : 0;
    if (!has) { ax += this.wander.x; ay += this.wander.y; }
    if (roll !== null) { ax = Math.cos(roll * Math.PI) * 0.25; ay = Math.sin(roll * Math.PI) * 0.3; ox = oy = 0; }
    if (still) { ox = oy = ax = ay = 0; }

    // ---- head
    const mk = this.mood.k * (E.still ? 1 : this.gain), hm = E.head || {}, ms = this.mirror ? -1 : 1;
    let gy = 0, gp = 0;
    if (mode === 'full' || !this.rigged) {
      let ty = 0, tpch = 0;
      if (has && !behind) { ty = cy * this.lookW; tpch = cp * this.lookW; }
      ty += ax * (has ? 0.35 : 0.6); tpch += ay * (has ? 0.35 : 0.5);
      const share = a => { const m = Math.abs(a); return Math.sign(a) * Math.max(m * T.headShare * smooth(0, T.headDeadRad * 2, m), m - 0.35); };
      ty = clamp(share(ty), -T.headYawMaxRad, T.headYawMaxRad); tpch = clamp(share(tpch), -T.headPitchMaxRad, T.headPitchMaxRad);
      // the eyes go first; the head follows large shifts after a moment
      const err = Math.hypot(ty - this.hold.y, tpch - this.hold.p);
      if (this.snapLook) { this.hold.y = this.hy.x = ty; this.hold.p = this.hp.x = tpch; this.hy.v = this.hp.v = 0; }
      else if (err > 0.25) { if ((this.hold.wait += dt) > T.headDelaySec) { this.hold.y = ty; this.hold.p = tpch; this.hold.wait = 0; this.hold.track = 0.6; } }
      else { this.hold.wait = 0; if (err > 0.06 || this.hold.track > 0) { this.hold.y = ty; this.hold.p = tpch; } }
      this.hold.track = (this.hold.track || 0) - dt;
      gy = spring(this.hy, this.hold.y, T.headFollowSec, dt); gp = spring(this.hp, this.hold.p, T.headFollowSec, dt);
    }
    const t = this.time, idle = T.idleRad * this.life * (still ? 0 : 1);
    if (this.snapLook) { this.my.x = (hm.yaw || 0) * mk * ms; this.mp.x = (hm.pitch || 0) * mk; this.mr.x = (hm.roll || 0) * mk * ms; this.my.v = this.mp.v = this.mr.v = 0; }
    const my = spring(this.my, (hm.yaw || 0) * mk * ms + (mode === 'additive' ? ax * 0.25 : 0), 0.5, dt);
    const mp = spring(this.mp, (hm.pitch || 0) * mk + (mode === 'additive' ? ay * 0.25 : 0), 0.5, dt);
    const mr = spring(this.mr, (hm.roll || 0) * mk * ms, 0.6, dt);

    const hd = this.hd;
    const ay2 = (my + hd.yaw + side * T.beatRad * 0.6 + this.sway * T.swayRad + this.n1(t * 0.23 + 11) * idle * 1.4) * motion;
    const ap2 = (mp + hd.pitch - beat * T.beatRad * (1 - 0.5 * clamp(-mp * 10)) + quest * 0.03 + this.n2(t * 0.19 + 5) * idle + breath * 0.004 * this.life) * motion;
    const ar2 = (mr + hd.roll + side * T.beatRad * 0.35 + this.swayR * T.swayRad * 0.8 + quest * 0.03 * this.side + this.n3(t * 0.17) * idle) * motion;
    const I = f.intent; I.head.yaw = ay2; I.head.pitch = ap2; I.head.roll = ar2; I.headDriven = mode !== 'off';
    const oh = this.out.head; oh.yaw = gy + ay2; oh.pitch = gp + ap2; oh.roll = ar2;
    this.hoff = mode === 'off' ? null : oh;
    if (mode === 'off') this.unapply(); else this.applyHead();

    // ---- eyes, relative to where the head ended up
    let ey, ep;
    if (has && this.rigged) {
      _hq.copy(this._hr); if (this.hoff) _hq.multiply(_q2.setFromEuler(_e.set(-oh.pitch, oh.yaw, oh.roll, 'YXZ')));
      [ey, ep] = toAngles(_hq);
      if (behind) { ey = clamp(ey, -0.5, 0.5) * 0.5; ep *= 0.5; }
      ey = ey * this.lookW + ax + ox; ep = ep * this.lookW + ay + oy;
    } else if (has) { ey = (cy - oh.yaw) * this.lookW + ax + ox; ep = (cp - oh.pitch) * this.lookW + ay + oy; }
    else { ey = ax + ox - oh.yaw; ep = ay + oy - oh.pitch; }
    ey = clamp(ey, -T.gazeYawMaxRad, T.gazeYawMaxRad); ep = clamp(ep, -T.gazePitchMaxRad, T.gazePitchMaxRad);
    // saccades: ballistic for jumps, pursuit for drift
    const s = this.eye, jump = Math.hypot(ey - s.tx, ep - s.ty);
    if (this.snapLook) { s.x = s.tx = ey; s.y = s.ty = ep; s.t = 1; this.snapLook = false; }
    else {
      if (jump > 0.02 && s.t >= 1) { s.fx = s.x; s.fy = s.y; s.t = 0; s.d = 0.025 + 0.12 * jump; if (jump > T.blinkOnShiftRad && r() < 0.5) this.prompt(); }
      s.tx = ey; s.ty = ep;
      if (s.t < 1) { s.t = Math.min(1, s.t + dt / s.d); const u = s.t * s.t * (3 - 2 * s.t); s.x = lerp(s.fx, ey, u); s.y = lerp(s.fy, ep, u); }
      else { s.x = ey; s.y = ep; }
    }
    f.gaze.yaw = s.x; f.gaze.pitch = s.y; f.gaze.dist = has && !this.away.on && !E.unfocused ? dist : 0;
    if (this.ownLids) {
      const w = this.w; w[C.eyeLookUp] += clamp(s.y / T.lidFollowRad) * (1 - 0.6 * clamp(w[C.eyeSquintL] + w[C.browDownL] * 0.7)); w[C.eyeLookDown] += clamp(-s.y / T.lidFollowRad);
      w[C.eyeLookLeft] += clamp(s.x / T.lidSideRad); w[C.eyeLookRight] += clamp(-s.x / T.lidSideRad);
    }
  }

  // Additive head rotation on top of whatever wrote the pose, without accumulating when nothing rewrites it.
  unapply() {
    const s = this.saved; if (!s || !s.on) return; const q = this.figure.pose.q; s.on = false;
    [BONE.neck, BONE.head].forEach((b, i) => { const o = b * 4; let same = true; for (let k = 0; k < 4; k++) if (q[o + k] !== s.out[i * 4 + k]) same = false; if (same) for (let k = 0; k < 4; k++) q[o + k] = s.base[i * 4 + k]; });
  }
  applyHead() {
    if (!this.hoff || !this.rigged) return;
    this.unapply();
    const s = this.saved || (this.saved = { base: new Float32Array(8), out: new Float32Array(8), on: false }), q = this.figure.pose.q, h = this.hoff;
    [[BONE.neck, T.neckShare], [BONE.head, 1 - T.neckShare]].forEach(([b, k], i) => {
      for (let c = 0; c < 4; c++) s.base[i * 4 + c] = q[b * 4 + c];
      _q.fromArray(q, b * 4).multiply(_q2.setFromEuler(_e.set(-h.pitch * k, h.yaw * k, h.roll * k, 'YXZ'))).toArray(q, b * 4);
      for (let c = 0; c < 4; c++) s.out[i * 4 + c] = q[b * 4 + c];
    });
    s.on = true;
  }

  dispose() {
    if (this.dead) return; this.dead = true;
    this.off?.(); this.unapply(); this.svc.performers.delete(this);
    const f = this.figure; for (const n of CH) if (f.face[n]) f.face[n] = 0;
    for (const c of CONTROLS) if (this.ctlOn[c]) { delete f.face[c]; if ((c === 'flush' || c === 'pallor') && f.state && f.set) f.set(c, 0); }
    f.gaze.yaw = f.gaze.pitch = 0; if (this.ownsLook) f.look = null;
    Object.assign(f.intent, { speaking: false, thinking: false, listening: false, beat: 0, gesture: null, headDriven: false, energy: 0 });
    if (this.beast) { this.beast.set('mouth', 0); this.beast.set('talk', 0); this.beast.performer = null; } else f.performer = null;
  }
}

const BABBLE = ' well I think we should go there now, before the others come back. maybe tomorrow is better? nobody told me about that. bring the map and some water. it was a long way home, but here we are.'.split(/(?<=[.,?]) /);
function babble(seed, dur) { const r = rng(hash(seed) || 1); let s = ''; const n = Math.min(200, Math.ceil(dur / 1.5) + 1); for (let i = 0; i < n; i++) s += BABBLE[Math.floor(r() * BABBLE.length)] + ' '; return s; }
