// One performer's body: chooses captured motion, blends it, and layers bearing, gaze, contact and business on top.
import * as THREE from '../three.js';
import { clamp, lerp, damp, smooth, wrap, rng, hashStr, noise } from '../../util.js';
import { A } from './tuning.js';
import { Skel, Frame, K, UPPER, X, Y, Z, writeHand, writeTwist, mask } from './skel.js';
import { Inertia } from './clips.js';
import { DEFS, OVER, build } from './poses.js';
import { measure, place, rest, lap, clear, hug, settle, sink, HOLDS, SEATED_HOLDS } from './hands.js';
import { persona, personOf, isFemale, SAY, LISTEN, urgency } from './persona.js';
import { plan, weight, perform } from './gestures.js';
import { Face, HEARD } from './face.js';
import { makeBall, makeCigarette, BALL_R } from './props.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4();
const F1 = new Frame(), F2 = new Frame(), F3 = new Frame();
const SEAT_UP = mask((n, i) => (i === 0 || i >= 14 ? 0 : i === 1 ? 0.25 : i === 2 ? 0.6 : i < 6 ? 0.8 : 1));
const AIR_UP = mask((n, i) => (i >= 6 && i < 14 ? 1 : i >= 4 && i < 6 ? 0.6 : i === 3 ? 0.4 : 0));
// Captured speech gestures: the speaking arm in full, the trunk only a little.
const talkMask = (l, r, trunk) => mask((n, i) => (i === 0 || i >= 14 ? 0 : i < 6 ? trunk * (i === 1 ? 0.5 : 1) : i < 10 ? l * (i === 6 ? 0.6 : 1) : r * (i === 10 ? 0.6 : 1)));
const TALK = [0, 1].map(air => [talkMask(1, 0, air ? 0.1 : A.gestureTorsoK), talkMask(0, 1, air ? 0.1 : A.gestureTorsoK), talkMask(1, 1, air ? 0.1 : A.gestureTorsoK)]);
const LEISURE = new Set(['steeple', 'behind', 'hips', 'fold']);
const nz = (t, s) => noise(t, s * 7.31, 11) * 2 - 1;
const SIDES = [['L', 1, 0], ['R', -1, 1]];
const LIMP = new Set(['dead', 'lie', 'adrift', 'seize']);
const cache = new WeakMap();

function posesFor(S, joints) {
  let P = cache.get(joints);
  if (!P) { P = {}; for (const [k, d] of Object.entries({ ...DEFS, ...OVER })) P[k] = build(S, d); cache.set(joints, P); }
  return P;
}

// A critically damped follower.
class Spring { constructor(x = 0) { this.x = x; this.v = 0; } to(g, k, dt) { const w = k * 1.6, e = Math.exp(-w * dt), d = this.x - g, j = this.v + d * w; this.x = g + (d + j * dt) * e; this.v = (this.v - j * w * dt) * e; return this.x; } set(x) { this.x = x; this.v = 0; return x; } }

export class Actor {
  constructor(body, o, ctx) {
    this.b = body; this.o = o; this.ctx = ctx; this.lib = ctx.lib;
    const meta = body.meta || {};
    this.model = meta.model || body.def?.name || body.id || '';
    this.person = personOf(this.model);
    this.female = isFemale(this.model, meta);
    this.seed = hashStr(this.model) ^ Math.floor((o.seed ?? Math.random() * 1000) * 7919);
    this.r = rng(this.seed); this.ns = this.r() * 100;
    this.S = new Skel(body.joints); this.M = measure(this.S, meta); this.poses = posesFor(this.S, body.joints);
    this.suit = this.M.suit || /^(ike|bates|susan|robert)S$/.test(this.model);
    this.P = this.base = persona(this.person, null, meta);
    this.face = new Face(body, this.r);
    this.cur = new Frame(); this.tgt = new Frame(); this.gfr = new Frame(); this.inertia = new Inertia(); this.ginertia = new Inertia();
    this.t = this.r() * 20; this.state = ''; this.stateT = 0; this.key = '';
    this.clip = null; this.ct = 0; this.swapT = 5 + this.r() * 10; this.fidgetT = 4 + this.r() * 12; this.shot = null; this.gest = null; this.gw = 0; this.plan = []; this.move1 = null; this.mw = 0; this.mem = { recent: [], hand: null, caps: [] }; this.rested = 9; this.alarm = 0; this.alarmT = 0;
    this.phase = 0; this.move = 0; this.speed = 0; this.acc = 0; this.bank = 0; this.glide = 0; this.kick = 0; this.brake = 0;
    this.hy = new Spring(); this.hp = new Spring(); this.ey = 0; this.ep = 0; this.lead = 0; this.ty = 0; this.tp = 0; this.lookW = 0;
    this.sacT = 0; this.sy = 0; this.sp = 0; this.avT = 0; this.avy = 0; this.avp = 0; this.wanderT = 0; this.wy = 0; this.wp = 0;
    this.line = null; this.lt = 0; this.heard = null; this.ht = 0; this.mood = this.P.rest || 'neutral'; this.moodK = this.P.rest ? this.P.restK : 0; this.moodT = 0; this.energy = 0.3;
    this.nods = []; this.beat = new Spring(); this.beatTo = 0; this.shrug = 0; this.lean = new Spring(); this.flinch = 0; this.react = [];
    this.post = { lean: 0, chin: 0, tilt: 0, shrug: 0, round: 0, spread: 0, stance: 0, weight: 0, twist: 0 };
    this.hold = null; this.holdW = 0; this.curl = [new Float32Array(5).fill(0.3), new Float32Array(5).fill(0.3)]; this.spread = [0, 0];
    this.feet = [0, 1].map(() => ({ p: V(), from: V(), to: V(), yaw: 0, fy: 0, ty: 0, u: 1, lock: false, w: 0, off: V() }));
    this.drop = 0; this.last = V(); this.lastYaw = 0; this.stress = 0; this.breath = this.r() * 6; this.table = undefined; this.seatW = 0;
    this.ticT = 2; this.tic = 0; this.ticDir = V(); this.busy = { t: 0, mode: 'hold', next: 2 + this.r() * 4, w: 0, n: 0 };
    this.eye = V(); this.offset = V(); this.shiftTo = V(); this.recoil = 0; this.turnBy = 0; this.gazeAt = null; this.teeth = 0; this.who = null;
    this.st = {};
    if (this.P.prop === 'ball' && !this.suit && !o.ghost) this.ball = makeBall(body);
    if (this.P.prop === 'cigarette' && !this.suit && !o.ghost && !meta.props?.cigarette) {
      this.cig = makeCigarette(body); body.bone('handR').add(this.cig.o);
      const d = V(-0.15, -1, 0.1).normalize(); this.cig.o.position.copy(this.M.filter).addScaledVector(d, 0.035); this.cig.o.quaternion.setFromUnitVectors(Y, d);
    }
    this.smokes = this.P.prop === 'cigarette' && !this.suit;
  }

  clipFor(n) { return this.lib.get(n, this.female); }
  pick(list) { const ok = (list || []).filter(n => this.clipFor(n)); return ok.length ? ok[Math.floor(this.r() * ok.length)] : null; }

  // ---- outside events
  act(name) {
    const map = { punch: 'punch', stagger: 'stagger', getup: 'getup', hit: 'hit', catch: 'catch', duck: 'duck' };
    const c = this.clipFor(map[name] || name); if (!c) return;
    this.shot = { c, t: 0, rate: name === 'punch' ? 1.3 : 1 }; this.switch = A.quickHalfS;
    if (!this.b.init) this.pending = this.shot;
  }
  startle(k = 1) { this.rouse(k); if (this.P.still < 1) this.react.push({ at: this.t + 0.08 + this.r() * 0.15, f: () => { this.flinch = Math.max(this.flinch, k); this.face.gasp = k * 0.8; this.face.doBlink(); } }); }
  // Leisurely business stops while things are pressing.
  rouse(k) { if (k > 0.3) { this.alarm = Math.max(this.alarm, k); this.alarmT = A.alarmHoldS; } }
  get pressed() { return Math.max(this.alarm, this.scene?.alarm || 0, this.ctx.alarm?.(this) || 0, this.stress) > A.alarmAbove; }
  bounce(n = 4) { if (this.ball) Object.assign(this.busy, { mode: 'bounce', t: 0, n }); }
  glance(at, dur = 1.5) { this.glanceAt = at; this.glanceT = dur; }

  // ---- speech bookkeeping
  listen(dt, s) {
    const sp = this.ctx.speech, S = s.line, H = s.heard;
    // own line
    let L = S ? sp.get(S) : null, t = S ? S.t : 0;
    if (L && S) {
      if (!this.ctx.voiced?.(S) && S.dur > 0 && !L.guessed && Math.abs(S.dur - L.dur) > 0.15) t *= L.dur / S.dur;
      if (this.ctx.muted?.(S, s)) L = null;
    }
    if (L && (L !== this.line || t < this.lt - 0.3)) this.begin(L, S, t);
    if (L) { L.each(this.lt, t + 0.08, c => this.cue(c)); this.lt = Math.max(this.lt, t + 0.08); }
    this.speaking = !!L && t < L.end + 0.15 && t > -0.2;
    this.ltNow = t;
    if (!L) { if (this.line) { this.line = null; this.plan = []; } this.speaking = !!s.talk && !S; }
    if (this.speaking) { this.moodT = A.exprHoldS; this.spokeT = 3; } else this.spokeT = (this.spokeT || 0) - dt;
    // someone else's
    const HL = H && H.who !== 'n' ? sp.get(H) : null;
    if (HL && HL !== this.heard) {
      this.heard = HL; this.ht = -1; this.rouse(urgency(HL) * 0.9);
      const near = !s.lookAt || s.lookAt.distanceTo(this.b.root.position) < 12;
      if (near && this.P.empathy > 0) this.react.push({ at: this.t + A.listenDelayS + this.r() * 0.4, f: () => {
        if (this.speaking) return;
        const m = HEARD[HL.mood] || 'neutral';
        if (m !== 'neutral') { this.mood = m; this.moodK = HL.k * A.listenShare * this.P.empathy; this.moodT = Math.min(6, HL.dur + 1); }
        this.heardMood = HL.mood;
        if (HL.flags.shout && this.r() < 0.6) this.flinch = 0.35;
      } });
    }
    if (HL) {
      HL.each(this.ht, H.t, c => {
        if ((c.k === 'end' || c.k === 'ask' || c.k === 'yes') && c.s > 0.6 && this.r() < 0.3 * this.P.nod) this.react.push({ at: this.t + 0.25 + this.r() * 0.4, f: () => { if (!this.speaking) this.nods.push({ k: this.heardMood === 'angry' && this.P.empathy < 0.7 ? 'no' : 'yes', t: 0, s: 0.5 + this.r() * 0.4 }); } });
      });
      this.ht = H.t;
    } else if (!H) this.heard = null;
    if (H?.who === 'n' && this.person === 'sarasti' && /smiled with all his teeth/.test(H.text || '')) this.teeth = 4;
    this.teeth = Math.max(0, this.teeth - dt);
    for (let i = this.react.length - 1; i >= 0; i--) if (this.react[i].at <= this.t) this.react.splice(i, 1)[0].f();
    this.moodT -= dt;
    if ((this.alarmT -= dt) < 0) this.alarm = 0;
    if (this.moodT <= 0 && !this.speaking) {
      this.mood = this.P.rest || 'neutral'; this.moodK = this.P.rest ? this.P.restK : 0; this.heardMood = null;
      // nobody looks pleased in an emergency
      if (this.pressed && this.P.expr > 0.2 && this.P.rest !== 'afraid' && this.P.still < 1) { this.mood = this.person === 'bates' || this.person === 'jim' ? 'determined' : 'afraid'; this.moodK = 0.3; }
    }
    if (L && this.speaking) { const m = L.moodAt(t); this.mood = m.mood; this.moodK = m.k; this.energy = damp(this.energy, m.e, 3, dt); }
    else this.energy = damp(this.energy, 0.3, 0.8, dt);
  }

  begin(L, S, t) {
    this.line = L; this.lt = t > 0.5 ? t : -1;
    const who = S.who;
    if (who && who !== this.who) {
      const next = persona(this.person, who, this.b.meta);
      if (next !== this.P) { if (this.who) { this.face.doBlink(1, true); this.shift = 1; this.swapT = 0; } this.P = next; }
      this.who = who;
    }
    const P = this.P;
    this.rouse(urgency(L));
    const hand = this.smokes || this.ball ? 0 : P.hold === 'hips' ? 1 : null;
    const capture = (mood, e, both) => {
      if (this.state === 'sit' && this.table) return null;
      const list = P.say?.[mood] || (mood === 'neutral' || !SAY[mood] ? P.say?.neutral : null) || SAY[mood] || SAY.neutral;
      return this.lib.stroke(list.map(n => this.clipFor(n)), clamp(0.25 + e * P.gesture * 0.6, 0.25, 1), this.r, { recent: this.mem.caps, hand, both, big: e > 0.85 && P.gesture > 0.9 });
    };
    this.plan = plan(L, P, this.r, this.mem, Math.max(0, t), { hand, capture, since: this.rested, suit: this.suit });
    // speakers often look away as they start
    if (P.avert > 0 && L.dur > 2 && this.r() < A.avertChance * P.avert * (L.mood === 'thinking' || L.flags.away ? 2 : 1)) this.avert(L.flags.away || L.mood === 'sad' || L.mood === 'grief' ? -0.4 : 0.8);
  }
  gesture(c, n, t, talk, w = 1) {
    if (this.gest && this.gw > 0.05) this.gswitch = true;
    this.gest = { c, n, t, talk, w: Math.min(1, w) };
  }
  avert(up = 0) {
    const s = this.r() < 0.5 ? -1 : 1; this.avT = A.avertS * (0.6 + this.r() * 0.8);
    this.avy = s * A.avertRad * (0.6 + this.r() * 0.6); this.avp = up * 0.1 + (this.r() - 0.4) * 0.05;
  }
  cue(c) {
    const P = this.P; this.face.cue(c, P);
    switch (c.k) {
      case 'beat': this.beatTo = Math.max(this.beatTo, c.s * (0.5 + this.energy)); this.beatYaw = (this.r() - 0.5) * 1.2; break;
      case 'yes': case 'no': if (P.still < 1 && (c.s > 0.6 || this.r() < 0.4)) this.nods.push({ k: c.k, t: 0, s: c.s }); break;
      case 'shrug': this.shrug = 0.8; break;
      case 'ask': this.askT = 1.2; this.avT = 0; break;
      case 'end': if (c.s > 0.6) this.avT = Math.min(this.avT, 0.1); break;
      case 'start': if (this.lt > 1 && P.avert > 0 && this.r() < A.avertChance * 0.6 * P.avert) this.avert(this.mood === 'sad' ? -0.3 : 0.4); break;
      case 'think': if (P.avert > 0) this.avert(1); break;
      case 'laugh': { const k = this.clipFor('laugh'); if (k && P.gesture > 0.3) this.gesture(k, 'laugh', 0.3, true, 0.6); break; }
      case 'cough': { const k = this.clipFor('cough'); if (k) this.gesture(k, 'cough', 0.2, false, 1); break; }
      case 'sigh': this.sighT = 1; break;
      case 'turn': this.face.doBlink(1, true); this.flinch = 0.2; break;
    }
  }

  // ---- choosing the base motion
  baseFor(state, s) {
    const P = this.P, stress = this.stress > 0.45 && P.still < 0.5;
    if (this.force) return this.force;
    if (state === 'sit') {
      if (this.table && this.leans) return stress ? 'tableFret' : this.pick(P.table);
      if (this.pressed && !stress && P.still < 0.5) return 'sit3';
      if (stress) return this.stress > 0.8 && this.person === 'susan' && !this.speaking ? 'despair' : 'sitFret';
      return this.pick(P.sit);
    }
    if (state === 'crouch') return this.speaking ? 'crouchSay' : 'crouch';
    if (state === 'cower') return 'cower';
    if (state === 'pull') return 'pull';
    if (state === 'lie') return this.person === 'helenbed' ? '#lie' : s.actor && this.person === 'bully' ? 'lieSide' : 'lie';
    if (state === 'dead') return 'fall';
    if (state === 'seize') return '#seize';
    if (state === 'float') return P.still >= 1 ? '#hover' : this.r() < 0.5 ? '#float' : '#float2';
    if (state === 'curl') return '#curl';
    if (state === 'adrift') return '#adrift';
    if (state === 'brace') return '#brace';
    if (state === 'huddle') return '#huddle';
    if (this.scene?.cold && P.still < 0.5 && this.person !== 'bates') return 'shiver';
    if (this.scene?.work && !this.speaking && !s.lookAt) return 'work';
    if (stress) return 'fret';
    if (this.pressed && P.still < 0.5) return this.person === 'bates' || this.person === 'jim' ? 'still' : this.heard ? 'listenNervous' : 'fret';
    if (this.heard && P.still < 0.5) return LISTEN[this.heardMood] && this.r() < 0.6 ? LISTEN[this.heardMood] : this.pick(P.listen);
    return this.pick(P.idle) || 'idle';
  }

  resolve(s) {
    let p = s.pose || 'idle'; const air = s.air || p === 'float';
    if (air) return p === 'dead' ? 'adrift' : p === 'curl' ? 'curl' : 'float';
    if (p === 'curl') return 'huddle';
    if (p === 'kneel') return 'crouch';
    if (this.move > 0.5 && !LIMP.has(p)) return 'idle';
    return ['idle', 'sit', 'lie', 'dead', 'seize', 'pull', 'gawk', 'point', 'crouch', 'brace', 'cower'].includes(p) ? p : 'idle';
  }

  sampleBase(out) {
    if (this.shot) return this.lib.sample(this.shot.c, this.shot.t, out);
    if (this.clip[0] === '#') return out.copy(this.poses[this.clip.slice(1)]);
    return this.lib.sample(this.C, this.ct, out);
  }

  // ---- per frame
  update(dt, s) {
    const b = this.b, S = this.S, snap = !b.init;
    if (snap) { this.inertia.reset(); this.ginertia.reset(); this.shot = this.pending || null; this.feet.forEach(f => { f.lock = false; f.u = 1; f.w = 0; f.off.set(0, 0, 0); }); this.table = undefined; this.react.length = 0; }
    this.pending = null;
    dt = this.dt = Math.min(dt, 0.1); this.t += dt;
    this.stage(s);
    b.root.updateWorldMatrix(true, false);
    this.scene = this.ctx.sceneFor?.(this, s) || this.scene;
    const comp = s.composure ?? 0.6;
    const stress = clamp((A.stressBelow - comp) / 0.35, 0, 1);
    this.stress = snap ? stress : damp(this.stress, stress, 1.5, dt);
    this.listen(dt, s);
    const P = this.P;

    // locomotion state
    const sp = (s.speed || 0) / (b.scale || 1);
    const prev = this.speed; this.speed = snap ? sp : damp(this.speed, sp, 10, dt);
    if (dt > 0) this.acc = damp(this.acc, clamp((this.speed - prev) / dt, -10, 10), 6, dt);
    const mv = clamp((sp - A.moveOffMps) / (A.moveOnMps * 2), 0, 1);
    this.move = snap ? mv : damp(this.move, mv, A.moveFadePerS, dt);
    const yaw = this.yawNow();
    if (dt > 0 && !snap) this.bank = damp(this.bank, clamp(wrap(yaw - this.lastYaw) / dt, -4, 4), 5, dt);
    this.lastYaw = yaw;

    const state = this.resolve(s);
    if (state === 'sit' && this.table === undefined) { this.table = this.findTable(s); const T = this.table, S = this.S, sh = (s.seat ?? 0.46) + this.M.seat + (S.bind[K.uaL].y - S.bindMid.y);
      const can = T && Math.hypot(T.d + 0.08 - 0.2 * S.k, sh - T.y) < S.arm * 0.92;
      this.leans = !!can && (s.lean ?? (T.d < 0.42 || (this.r() < 0.7 && !this.suit))); }
    if (state !== 'sit') this.table = undefined;
    let changed = false;
    if (state !== this.state) {
      const was = this.state; this.state = state; this.stateT = snap ? 9 : 0; changed = true;
      this.clip = this.baseFor(state, s);
      if (state === 'dead' && was === 'seize') this.clip = 'lie';
      if (state === 'dead' && !snap && was === 'idle' && this.person === 'sarasti') this.clip = 'collapse';
      if (state === 'lie' && !snap && was !== '' && was !== 'lie') this.clip = 'fall';
      this.enter(snap);
      if (state === 'dead' || state === 'lie') this.ct = snap ? 99 : 0;
      if (!snap) this.switch = state === 'dead' || state === 'lie' ? A.quickHalfS * 1.5 : state === 'sit' || was === 'sit' ? A.slowHalfS : A.blendHalfS;
      if (was && LIMP.has(state)) { this.gest = null; this.gw = 0; this.move1 = null; this.mw = 0; }
    } else {
      this.stateT += dt; this.swapT -= dt;
      const free = state === 'idle' || state === 'sit' || state === 'gawk' || state === 'point';
      if (free && !this.force && (this.swapT <= 0 || (this.mode !== this.modeNow(s) && this.stateT > 1.5))) {
        const n = this.baseFor(state, s);
        if (n !== this.clip) { this.clip = n; this.enter(false); this.switch = A.slowHalfS; }
        this.swapT = A.idleSwapMinS + this.r() * (A.idleSwapMaxS - A.idleSwapMinS); this.mode = this.modeNow(s);
      }
      if (this.force && this.force !== this.clip) { this.clip = this.force; this.enter(true); this.switch = A.blendHalfS; }
      if (state === 'crouch' && !this.force) { const n = this.baseFor(state, s); if (n !== this.clip) { this.clip = n; this.enter(false); this.switch = A.slowHalfS; } }
    }
    if (changed) this.mode = this.modeNow(s);

    // one-shots
    if (this.shot) { this.shot.t += dt * this.shot.rate; if (this.shot.t >= this.shot.c.dur) { this.shot = null; this.switch = A.slowHalfS; } }
    const rate = P.still >= 1 ? 0.15 : P.tempo * (1 - P.still * 0.5);
    this.ct += dt * (LIMP.has(state) ? 1 : rate);
    const T = this.sampleBase(this.tgt);

    // fidgets
    if (!this.speaking && !this.gest && !this.force && !this.pressed && P.still < 0.5 && this.move < 0.1 && (state === 'idle' || state === 'sit') && !this.hold) {
      this.fidgetT -= dt;
      if (this.fidgetT < 0) {
        this.fidgetT = A.fidgetMinS + this.r() * (A.fidgetMaxS - A.fidgetMinS);
        const n = this.pick(state === 'sit' ? (this.table ? [] : P.sitFidget) : P.fidget), c = n && this.clipFor(n);
        if (c && !(s.lookAt && /look/i.test(n))) this.gesture(c, n, 0, false, 0.9);
      }
    }

    const air = state === 'float' || state === 'curl' || state === 'adrift';
    if (!air && !LIMP.has(state) && this.move > 0.01 && !this.shot) this.locomote(T, dt, sp);
    if (state === 'float') this.drift(T, dt, sp, snap);
    if (state === 'gawk' || state === 'point') T.blend(this.poses[state], 1, UPPER);

    // the gesture of the moment
    let M1 = this.move1;
    if (M1) M1.clock += dt;
    if (this.line) {
      if (M1 && M1.line === this.line) M1.clock = this.ltNow;
      const nx = this.plan[0];
      if (nx && this.ltNow >= nx.t0) {
        this.plan.shift();
        if (this.ltNow < nx.t1) { M1 = this.move1 = { ...nx, line: this.line, clock: this.ltNow }; this.ginertia.reset(); }
      }
    }
    if (M1) {
      const ok = (state === 'idle' || state === 'sit' || state === 'float') && !this.shot && this.move < 0.5 && this.hold !== 'self';
      if (!ok) M1.off = true;
      this.mw = M1.off ? damp(this.mw, 0, 8, dt) : weight(M1, M1.clock);
      if (M1.clock > M1.t1 + A.gestureOutS || (M1.off && this.mw < 0.01)) { this.move1 = M1 = null; this.mw = 0; }
    }
    this.rested = M1 ? 0 : this.rested + dt;
    if (M1?.cap && this.mw > 0.005) {
      const C = M1.cap;
      this.lib.sample(C.c, C.at + (M1.clock - M1.at) * P.tempo, F1);
      T.blend(F1, this.mw * A.gestureCaptureK * clamp(0.7 + 0.35 * M1.amp, 0, 1.15), TALK[air ? 1 : 0][M1.both ? 2 : M1.hand]);
    }

    // one-off gestures
    let gw = 0;
    if (this.gest) {
      const G = this.gest; G.t += dt * P.tempo;
      let on = G.t < G.c.dur - A.gestureFadeS && (G.talk ? G.t < 3 : !this.speaking);
      if (LIMP.has(state) || this.shot || state === 'curl' || state === 'pull' || this.move > 0.5) on = false;
      gw = on ? G.w : 0;
      this.gw = snap ? gw : damp(this.gw, gw, gw > this.gw ? 5 : 3, dt);
      this.lib.sample(G.c, G.t, F1);
      if (this.gswitch) { this.ginertia.start(this.gfr, F1, A.gestureHalfS); this.gswitch = false; }
      this.gfr.copy(this.ginertia.apply(F1, dt));
      if (this.gw > 0.005) {
        let m = state === 'sit' ? SEAT_UP : air ? AIR_UP : UPPER;
        if (this.smokes && !air) m = this.leftOnly ||= mask((n, i) => (i >= 10 && i < 14 ? 0 : UPPER[i]));
        if (this.ball && this.busy.mode !== 'hold') m = this.leftOnly ||= mask((n, i) => (i >= 10 && i < 14 ? 0 : UPPER[i]));
        T.blend(this.gfr, smooth(this.gw) * (state === 'sit' ? 0.85 : 1), m);
      } else if (!on) { this.gest = null; this.ginertia.reset(); }
    }
    if (this.switch && !snap) this.inertia.start(this.cur, T, this.switch);
    this.switch = 0;
    this.cur.copy(this.inertia.apply(T, dt));

    S.load(this.cur);
    for (let i = 0; i < 2; i++) { const c = this.cur.curl, o = this.curl[i]; o[0] = c[i * 4]; o[1] = c[i * 4 + 1]; o[2] = c[i * 4 + 2]; o[3] = c[i * 4 + 3]; o[4] = c[i * 4 + 3] + 0.05; this.spread[i] = 0; }
    this.layer(dt, s, state, snap, air);
    S.write(b.pose, b.joints, b.hipHeight);
    for (let i = 0; i < 2; i++) writeHand(b.pose.q, i, this.curl[i], this.spread[i]);
    if (b.meta.twist !== 'cast' && !b.meta.legacy) writeTwist(b.pose.q);
    S.at(K.head, S.eyeOff.x, S.eyeOff.y, S.eyeOff.z, this.eye);
    this.faceUpdate(dt, s, state, snap);
  }
  modeNow(s) { return (this.stress > 0.45 ? 's' : '') + (this.heard ? 'h' : '') + (this.scene?.work && !this.speaking && !s.lookAt ? 'w' : '') + (this.pressed ? 'a' : ''); }
  enter(snap) {
    this.C = this.clip[0] === '#' ? null : this.clipFor(this.clip) || this.clipFor('idle');
    this.ct = this.C ? (this.C.loop ? (this.force ? 0 : this.r() * this.C.dur) : 0) : 0;
    if (this.C && !this.C.loop && snap) this.ct = this.C.dur;
  }
  yawNow() { const e = this.b.root.matrixWorld.elements; return Math.atan2(e[8], e[10]); }

  faceNow() { this.snapTurn = true; }

  // Visual offsets chosen by the director. The simulation never sees them.
  stage(s) {
    if (!s.actor) return;
    const r = this.b.root;
    const want = this.turnTo != null && !s.actor.path ? wrap(this.turnTo - s.actor.yaw) : 0;
    this.turnBy = this.b.init && this.turnBy !== undefined && !this.snapTurn ? this.turnBy + wrap(want - this.turnBy) * (1 - Math.exp(-4 * (this.dt || 0))) : want;
    // `ahead` finishes a turn early, across a cut, and melts away as the body catches up
    const left = s.actor.face !== undefined && !s.actor.path && this.turnTo == null ? wrap(s.actor.face - s.actor.yaw) : 0;
    if (this.snapTurn) { this.ahead = left; this.snapTurn = false; this.snapLook = true; }
    else if (this.ahead) this.ahead = Math.sign(left) === Math.sign(this.ahead) && Math.abs(left) < Math.abs(this.ahead) + 0.05 ? left : this.ahead * Math.exp(-6 * (this.dt || 0));
    if (this.b.init) this.offset.lerp(this.shiftTo, 1 - Math.exp(-5 * (this.dt || 0))); else this.offset.copy(this.shiftTo);
    r.position.set(s.actor.x + this.offset.x, s.actor.y + this.offset.y, s.actor.z + this.offset.z); r.rotation.y = s.actor.yaw + this.turnBy + (this.ahead || 0);
  }

  locomote(T, dt, sp) {
    const k = this.S.k, v = Math.max(this.speed, 0.5) / k, meat = this.b.fx.meat > 0.5;
    const walk = this.clipFor(meat ? 'shamble' : v < 1.05 ? 'stroll' : v > A.briskFromMps ? 'brisk' : this.P.walk);
    const jog = this.clipFor('jog'), run = this.clipFor('run');
    const a = meat ? 0 : smooth((v - A.jogFromMps) / A.gaitBandMps + 0.5), c = meat ? 0 : smooth((v - A.runFromMps) / A.gaitBandMps + 0.5);
    const stride = lerp(lerp(walk.stride, jog.stride, a), run.stride, c) * k;
    this.phase = (this.phase + dt * Math.max(sp, 0.4) / stride) % 1;
    this.lib.sample(walk, this.phase * walk.dur, F2);
    if (a > 0.01) { this.lib.sample(jog, this.phase * jog.dur, F3); if (c > 0.01) F3.blend(this.lib.sample(run, this.phase * run.dur, F1), c); F2.blend(F3, a); }
    T.blend(F2, smooth(this.move));
  }

  drift(T, dt, sp, snap) {
    const want = smooth((sp - A.glideFromMps) / (A.glideFullMps - A.glideFromMps));
    if (!snap) {
      if (want > 0.3 && this.glide < 0.15 && this.kick <= 0.05) this.kick = 1;
      if (want < 0.1 && this.glide > 0.4 && this.brake <= 0.05) this.brake = 1;
    }
    this.glide = snap ? want : damp(this.glide, want, A.glidePerS, dt);
    this.kick = damp(this.kick, 0, 2.5, dt); this.brake = damp(this.brake, 0, 1.8, dt);
    if (this.P.still >= 1) { if (this.glide > 0.01) T.blend(this.poses.glide, this.glide * 0.6); return; }
    if (this.glide > 0.01) T.blend(this.poses.glide, this.glide);
    if (this.kick > 0.01) T.blend(this.poses.push, Math.sin(this.kick * Math.PI) * 0.7);
    if (this.brake > 0.01) T.blend(this.poses.brake, Math.sin(this.brake * Math.PI) * 0.8);
  }

  findTable(s) {
    if (s.table !== undefined) return s.table;
    if (this.P.table[0]?.startsWith('sit')) return null;
    return this.ctx.tableAt?.(this, s) || null;
  }

  // ---- procedural layers
  layer(dt, s, state, snap, air) {
    const S = this.S, M = this.M, P = this.P, t = this.t, k = S.k, limp = LIMP.has(state), sit = state === 'sit';
    const stand = (state === 'idle' || state === 'gawk' || state === 'point') && !this.shot;
    const Q = this.post;
    for (const n in Q) { const g = P[n] * (this.suit ? 0.6 : 1); Q[n] = snap ? g : damp(Q[n], g, 4, dt); }
    const scale = this.b.scale || 1;

    // remember where the clip put the feet
    const fl = v5.copy(S.wp[K.ftL]), fr = v6.copy(S.wp[K.ftR]);
    const footL = (this._fl ||= V()).copy(fl), footR = (this._fr ||= V()).copy(fr);
    const qL = (this._ql ||= new THREE.Quaternion()).copy(S.wq[K.ftL]), qR = (this._qr ||= new THREE.Quaternion()).copy(S.wq[K.ftR]);

    // seating
    if (sit) {
      const seat = (s.seat ?? 0.46) / scale;
      S.getMid(v1); const dy = seat + M.seat - v1.y;
      const back = this.table && this.leans && this.table.d > 0.42 ? -0.06 : A.seatBackM * k;
      S.wp[0].y += dy; S.wp[0].z -= back; S.fk();
      for (const f of [footL, footR]) { f.z -= back; if (dy > 0) f.z -= Math.min(0.12, dy); }
    }
    if (state === 'lie' || state === 'dead' || state === 'seize') {
      const lift = state === 'lie' ? (s.seat || 0) / scale : 0;
      S.wp[0].y += lift + (this.clip[0] === '#' ? (M.depth - 0.12 * k) * 0.8 : 0); S.fk();
      if (state !== 'seize' && this.C) {
        const w = this.C.loop ? 1 : smooth((this.ct - this.C.dur * 0.45) / (this.C.dur * 0.5));
        if (w > 0) { S.wp[0].y -= clamp(sink(S, M) - lift, -0.1, 0.2) * w; S.fk(); settle(S, M, lift, w); }
      }
    } else if (this.shot?.c.k === 'floor') {
      const w = 1 - smooth(this.shot.t / 0.5);
      if (w > 0) { S.wp[0].y -= clamp(sink(S, M), -0.1, 0.2) * w; S.fk(); settle(S, M, 0, w); }
    }

    if (!limp) {
      // bearing
      const st = this.stress * (P.still < 1 ? 1 : 0);
      const moodLean = { angry: 0.08, urgent: 0.08, afraid: -0.04, surprised: -0.07, sad: 0.08, grief: 0.12, tired: 0.1, pain: 0.12, smug: -0.06, joy: -0.03, determined: 0.03, awe: -0.04 }[this.mood] || 0;
      const moodChin = { sad: 0.08, grief: 0.14, tired: 0.08, smug: -0.08, awe: -0.1, afraid: 0.04, cold: 0.04, angry: 0.06 }[this.mood] || 0;
      const moodShrug = { afraid: 0.08, urgent: 0.04, grief: 0.05, pain: 0.08, tired: -0.03 }[this.mood] || 0;
      const mk = this.moodK * Math.min(1, P.expr + 0.2) * (P.still >= 1 ? 0.2 : 1);
      const reachIn = sit && this.table && this.leans ? clamp((this.table.d - 0.3) * 1.1, 0, 0.3) : 0;
      const leanT = moodLean * mk + st * 0.08 + (this.pressed && this.person === 'sarasti' ? 0.06 : 0) + (sit && this.speaking ? 0.05 * this.energy : 0) + reachIn;
      const lean = Q.lean + (snap ? this.lean.set(leanT) : this.lean.to(leanT, 2.5, dt));
      this.mchin = snap ? moodChin * mk : damp(this.mchin || 0, moodChin * mk, 3, dt);
      this.mshrug = snap ? moodShrug * mk : damp(this.mshrug || 0, moodShrug * mk + st * 0.06, 3, dt);
      this.flinch = damp(this.flinch, 0, 4, dt); this.shrug = damp(this.shrug, 0, 2.2, dt); this.sighT = damp(this.sighT || 0, 0, 1.5, dt); this.shift = damp(this.shift || 0, 0, 5, dt);
      const upright = stand || sit || state === 'float';
      if (upright) {
        // weight on one leg
        if (stand && this.move < 0.5 && (Q.weight || Q.stance)) {
          const w = 1 - this.move * 2;
          S.wp[0].x += Q.weight * k * w; S.wp[0].y -= Math.abs(Q.stance) * 0.15 * w; S.fk();
          S.turn(0, Z, Q.weight * 1.6 * w); S.turn(K.spine, Z, -Q.weight * 2.2 * w);
          footL.x += Q.stance * k * w; footR.x -= Q.stance * k * w;
        }
        const L = lean - this.flinch * 0.12 + (this.move > 0.1 ? clamp(this.acc * A.leanPerMps2, -A.leanMaxRad, A.leanMaxRad) * this.move : 0);
        S.bend(K.spine, L * 0.3, Q.twist * 0.3, 0); S.bend(K.chest, L * 0.4, Q.twist * 0.4, 0); S.bend(K.chest2, L * 0.3, Q.twist * 0.3, 0);
        if (this.move > 0.1 && !air) S.turn(0, Z, -this.bank * A.bankPerRadS * this.move);
        // breath
        const hz = A.breathHz * (1 + st * 0.8 + (this.line?.flags.breath && this.speaking ? 0.8 : 0)) * (0.8 + 0.2 * P.breath);
        this.breath += dt * hz * Math.PI * 2;
        const br = (Math.sin(this.breath) * A.breathRad * P.breath * (1 + st)) * (P.still >= 1 ? 0.3 : 1) + Math.sin(this.sighT * Math.PI) * 0.04;
        S.bend(K.chest2, -br, 0, 0); S.bend(K.neck, br * 0.6, 0, 0);
        const sh = Q.shrug + this.mshrug + Math.sin(Math.min(1, this.shrug) * Math.PI) * 0.14 + this.flinch * 0.12 + br * 0.8 + this.shift * 0.05;
        for (const [sd, g] of SIDES) {
          S.bend(K['clav' + sd], 0, -g * (Q.round + st * 0.05), g * sh);
          const out = Q.spread + (this.suit ? 0.1 : 0) + sh * 0.3;
          if (out && !air) S.turnIn(K['ua' + sd], K.chest2, 0, 0, g * out);
        }
      }
      // accents of speech
      this.beatTo = damp(this.beatTo, 0, 7, dt);
      const bt = this.beat.to(this.beatTo, 9, dt) * P.head * (P.still >= 1 ? 0.15 : 1);
      this.bt = bt;
      if (upright && bt > 0.002) {
        S.bend(K.chest2, bt * 0.025, 0, 0);
        const G = this.move1; if (G?.cap) for (const [sd, , i] of SIDES) if (G.both || i === G.hand) S.turnIn(K['fa' + sd], K.chest2, bt * 0.1 * this.mw, 0, 0);
      }
      if (this.face.laugh > 0.05) S.bend(K.chest, Math.sin(t * 26) * 0.012 * this.face.laugh, 0, 0);
    } else this.bt = 0;

    // weightless drift
    if (air) {
      const w = t * A.floatDriftHz * 6.283, amp = (state === 'adrift' ? 2 : 1) * (P.still >= 1 ? 0.25 : 1) * (1 - this.glide * 0.6), n = this.ns;
      S.wp[0].x += nz(w * 0.5, n) * A.floatDriftM * amp; S.wp[0].y += nz(w * 0.6, n + 3) * A.floatDriftM * 1.4 * amp; S.wp[0].z += nz(w * 0.4, n + 5) * A.floatDriftM * amp; S.fk();
      const sw = A.floatSwayRad * amp;
      S.turn(0, X, nz(w * 0.5, n + 7) * sw); S.turn(0, Z, nz(w * 0.45, n + 9) * sw - this.bank * 0.12 * this.glide); S.turn(0, Y, nz(w * 0.3, n + 11) * sw);
      if (state !== 'curl') for (const [sd, g, i] of SIDES) {
        const o = n + i * 13;
        S.turnIn(K['ua' + sd], K.chest2, nz(w * 1.3, o) * 0.14 * amp, 0, g * nz(w * 1.1, o + 1) * 0.1 * amp);
        S.turnIn(K['fa' + sd], K.chest2, nz(w * 1.7, o + 2) * 0.16 * amp, 0, 0);
        S.turnIn(K['th' + sd], 0, nz(w * 0.9, o + 3) * 0.13 * amp, 0, g * nz(w, o + 4) * 0.05 * amp);
        S.turnIn(K['sh' + sd], 0, nz(w * 0.9, o + 5) * 0.15 * amp + 0.05, 0, 0);
      } else { S.bend(K.chest, Math.sin(t * 2.4) * 0.05, 0, 0); S.bend(K.head, 0, Math.sin(t * 4.3) * 0.06, 0); }
    }
    if (state === 'seize') {
      const j = (f, o) => Math.sin(t * f + o) * (0.6 + 0.4 * Math.sin(t * 1.3 + o));
      const burst = 0.55 + 0.45 * Math.max(0, Math.sin(t * 0.9));
      S.bend(K.spine, j(19, 0) * 0.05 * burst, 0, 0); S.bend(K.chest, j(21, 1) * 0.05 * burst, j(13, 2) * 0.08, 0);
      S.bend(K.head, j(23, 3) * 0.12 * burst, j(17, 4) * 0.2 * burst, 0);
      for (const [sd, g, i] of SIDES) {
        S.turnIn(K['ua' + sd], K.chest2, j(22, i * 2) * 0.2 * burst, 0, g * j(18, i) * 0.1);
        S.turnIn(K['fa' + sd], K.chest2, j(25, i * 3) * 0.3 * burst, 0, 0);
        S.turnIn(K['th' + sd], 0, j(16, i * 1.7) * 0.1 * burst, 0, 0); S.turnIn(K['sh' + sd], 0, j(16, i * 1.7 + 1) * 0.12 * burst, 0, 0);
      }
    }
    if (state === 'lie' && this.clip[0] === '#') S.bend(K.chest2, -Math.sin(t * 1.2) * 0.012, 0, 0);
    if (state === 'huddle') { S.bend(K.chest, Math.sin(t * 1.8) * 0.03, 0, 0); S.bend(K.head, 0, nz(t * 0.7, this.ns) * 0.15, 0); }
    if (state === 'pull') { S.bend(K.spine, 0.08, 0, 0); S.bend(K.chest, 0.1 + Math.sin(t * 3) * 0.03, 0, 0); }
    if (this.recoil > 0.01) { S.bend(K.chest, -0.1 * this.recoil, 0, 0); this.recoil = damp(this.recoil, 0, 3, dt); }

    // tics of the body
    if (P.tic && !limp) {
      this.ticT -= dt * (1 + this.stress);
      if (this.ticT < 0) { this.ticT = 2.2 + this.r() * 4.5; this.tic = 1; this.ticDir.set(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5); this.ticArm = this.r() < 0.5 ? 0 : 1; }
      this.tic = damp(this.tic, 0, 8, dt); const q = Math.sin(this.tic * Math.PI) * P.tic;
      const sd = this.ticArm ? 'R' : 'L', g = this.ticArm ? -1 : 1;
      S.bend(K['clav' + sd], 0, 0, g * q * 0.1);
      const tr = (Math.sin(t * 37) + Math.sin(t * 23 + 1)) * 0.012;
      for (const [x, , i] of SIDES) { S.bend(K['hand' + x], tr, 0, (i === this.ticArm ? q * 0.3 : 0) + tr); }
    }

    // gaze and head
    this.look(dt, s, state, snap || this.snapLook, limp); this.snapLook = false;

    // feet
    if (!air && !limp && !this.shot && state !== 'huddle' && state !== 'cower') this.plant(dt, state, snap, footL, footR, qL, qR);
    else if (state === 'huddle') for (const [sd, f, q] of [['L', footL, qL], ['R', footR, qR]]) { S.reach('leg' + sd, f, null); S.setWorld(K['ft' + sd], q); }

    // hands
    this.hands(dt, s, state, snap, air, limp);
  }

  look(dt, s, state, snap, limp) {
    const S = this.S, P = this.P, b = this.b, r = this.r;
    let target = null;
    if (this.glanceT > 0) { this.glanceT -= dt; target = this.glanceAt; }
    else if (this.gazeAt) target = this.gazeAt;
    else if (s.lookAt) target = (s.lookWho === 'siri' && this.ctx.viewer?.(s)) || s.lookAt;
    else if (!limp && s.actor) target = this.ctx.idleGaze?.(this, s) || null;
    else if (s.holo) target = this.ctx.viewer?.(s) || null;
    const fixed = limp || state === 'gawk' || state === 'point' || (this.shot && this.shot.c.k !== 'stand') || (state === 'curl' && !(this.spokeT > 0));
    let ty = 0, tp = 0, has = false;
    S.at(K.head, S.eyeOff.x, S.eyeOff.y, S.eyeOff.z, v1);
    if (target && !fixed) {
      v2.copy(target).applyMatrix4(m1.copy(b.root.matrixWorld).invert()).sub(v1);
      ty = Math.atan2(v2.x, v2.z); tp = Math.atan2(v2.y, Math.hypot(v2.x, v2.z)); has = Math.abs(ty) < 2.3;
    } else if (!fixed && s.look !== undefined && !s.lookAt) { ty = s.look; tp = s.lookUp || 0; has = true; }
    else if (state === 'float' && this.glide > 0.3) { ty = 0; tp = -0.1; has = true; }
    // where the clip itself looks
    S.dir(K.head, 0, 0, 1, v3);
    const cy = Math.atan2(v3.x, v3.z), cp = Math.asin(clamp(v3.y, -1, 1));
    if (!has) {
      this.wanderT -= dt;
      if (this.wanderT < 0) { this.wanderT = 1.5 + r() * 4; const on = r() < 0.5 * (1 - P.still); this.wy = on ? (r() - 0.5) * 0.9 : 0; this.wp = on ? (r() - 0.45) * 0.15 : 0; }
      ty = cy + this.wy * (1 - this.move); tp = cp + this.wp;
    }
    // looking away
    if (this.avT > 0) { this.avT -= dt; if (has) { ty += this.avy; tp += this.avp; } }
    if (P.away && has) { ty += P.away * (this.ns > 50 ? 1 : -1); tp -= 0.1; }
    if (this.stress > 0.3 && has && this.avT <= 0 && r() < dt * this.stress * 0.5 * P.avert) this.avert(-0.2);
    if (this.lookDown > 0) tp -= this.lookDown;
    const jump = Math.hypot(wrap(ty - this.ty), tp - this.tp);
    if (snap) { this.ty = ty; this.tp = tp; this.lead = 0; }
    else {
      if (jump > 0.25) { this.lead = A.eyeLeadS * (P.snap ? 0.3 : 1) + (this.speaking ? 0 : r() * 0.12); if (P.blink > 0.3 && r() < A.blinkGazeChance) this.face.doBlink(); }
      this.ty = ty; this.tp = tp; this.lead -= dt;
    }
    // the head takes most of a large turn and little of a small one
    const share = has ? 1 : 0.6;
    let gy = clamp(ty, -A.headMaxYawRad, A.headMaxYawRad) * share, gp = clamp(tp, -A.headMaxPitchRad, A.headMaxPitchRad) * share;
    if (has) {
        const rel = wrap(ty - cy); gy = cy + rel * lerp(0.6, 0.95, smooth((Math.abs(rel) - 0.1) / 0.5)); gy = clamp(gy, -A.headMaxYawRad - 0.2, A.headMaxYawRad + 0.2);
        // looking down, the head goes with the eyes so the lids stay up
        gp = cp + (gp - cp) * (gp < cp ? 0.95 : 0.85);
      }
    else { gy = cy + this.wy * 0.5 * (1 - this.move); gp = cp + this.wp * 0.5; }
    if (this.suit) gy = clamp(gy, -1.05, 1.05);
    const hk = A.headPerS * (P.snap ? 2.6 : 0.6 + 0.4 * P.head) * (0.8 + this.energy * 0.5);
    if (snap) { this.hy.set(gy); this.hp.set(gp); this.lookW = has ? 1 : 0; }
    else { if (this.lead <= 0) { this.hy.to(gy, hk, dt); this.hp.to(gp, hk, dt); } this.lookW = damp(this.lookW, has ? 1 : 0, 4, dt); }

    if (!fixed) {
      // keep some of the captured head motion under the aim
      const C = this.C, mean = C?.look;
      let dyaw = wrap(this.hy.x - cy), dpit = this.hp.x - cp;
      if (mean && has && this.lookW > 0) { const keep = 0.35 * this.lookW * (1 - P.still); dyaw += clamp(wrap(cy - mean[0]), -0.3, 0.3) * keep; dpit += clamp(cp - mean[1], -0.2, 0.2) * keep; }
      dyaw = clamp(dyaw, -1.4, 1.4); dpit = clamp(dpit, -0.7, 0.7);
      const chest = lerp(A.chestShare * 0.4, A.chestShare * (state === 'sit' ? 1.4 : 1), smooth((Math.abs(dyaw) - 0.2) / 0.5));
      if (state !== 'huddle') { S.turn(K.chest, Y, dyaw * chest * 0.5); S.turn(K.chest2, Y, dyaw * chest * 0.5); }
      const rest = state !== 'huddle' ? 1 - chest : 1;
      S.turn(K.neck, Y, dyaw * rest * 0.45); S.turn(K.head, Y, dyaw * rest * 0.55);
      // nods and shakes
      let nx = 0, ny = 0;
      for (let i = this.nods.length - 1; i >= 0; i--) {
        const n = this.nods[i]; n.t += dt; const d = n.k === 'yes' ? 0.9 : 1.0, u = n.t / d;
        if (u >= 1) { this.nods.splice(i, 1); continue; }
        const e = Math.sin(u * Math.PI) * n.s * Math.max(0.4, P.head);
        if (n.k === 'yes') nx += (0.5 - 0.5 * Math.cos(u * Math.PI * 4)) * A.nodRad * e * 1.3; else ny += Math.sin(u * Math.PI * 5) * A.shakeRad * e;
      }
      this.askT = Math.max(0, (this.askT || 0) - dt);
      const ask = Math.sin(clamp(this.askT / 1.2, 0, 1) * Math.PI) * P.head;
      const tq = P.tic ? Math.sin(this.tic * Math.PI) * 0.09 : 0;
      const idle = (1 - P.still) * 0.02;
      const pitch = -dpit + (this.post.chin + (this.mchin || 0)) * (has ? 0.5 : 1) + nx + this.bt * A.beatRad - ask * 0.04 + this.ticDir.x * tq + nz(this.t * 0.5, this.ns + 20) * idle - this.flinch * 0.06;
      const yawA = ny + this.bt * (this.beatYaw || 0) * 0.05 + this.ticDir.y * tq + nz(this.t * 0.4, this.ns + 21) * idle;
      const roll = clamp(this.post.tilt + ask * 0.035 * P.side + (this.mood === 'thinking' ? 0.025 * P.side * this.moodK : 0) + nz(this.t * 0.3, this.ns + 22) * idle, -A.rollMaxRad, A.rollMaxRad) + this.ticDir.z * tq;
      S.turn(K.head, Y, yawA);
      S.dir(K.head, 1, 0, 0, v4); v4.y = 0; if (v4.lengthSq() > 1e-4) { v4.normalize(); S.turn(K.neck, v4, pitch * 0.4); S.turn(K.head, v4, pitch * 0.6); }
      // level out most of the roll that came with the capture
      S.dir(K.head, 1, 0, 0, v4); S.dir(K.head, 0, 0, 1, v3);
      if (Math.abs(v3.y) < 0.8) { const had = Math.asin(clamp(v4.y, -1, 1)); S.turn(K.head, v3, clamp(had, -0.12, 0.12) * A.rollKeep * (1 - P.still) - had); S.turn(K.head, v3, roll); }
      else S.bend(K.head, 0, 0, roll);
    }

    // eyes: saccades over the face of whoever is watched
    this.sacT -= dt * Math.max(0.05, P.saccade) * (1 + this.stress);
    if (this.sacT < 0) {
      this.sacT = A.saccadeMinS + r() * r() * (A.saccadeMaxS - A.saccadeMinS) * 1.5;
      const amp = A.saccadeRad * Math.min(1.5, 0.4 + P.saccade * 0.6) * (has ? 1 : 2.5), pickI = r();
      // left eye, right eye, mouth
      if (has && pickI < 0.8) { const i = Math.floor(pickI / 0.27); this.sy = [-1, 1, 0][Math.min(2, i)] * amp * 0.7; this.sp = i >= 2 ? -amp * 0.8 : amp * 0.1; }
      else { this.sy = (r() - 0.5) * 2 * amp; this.sp = (r() - 0.5) * amp; }
      if (P.saccade === 0) this.sy = this.sp = 0;
    }
    let ey = 0, ep = 0;
    if (!fixed) {
      q1.copy(S.wq[K.head]).invert();
      const c = Math.cos(tp); v2.set(Math.sin(ty) * c, Math.sin(tp), Math.cos(ty) * c).applyQuaternion(q1);
      ey = Math.atan2(v2.x, v2.z); ep = Math.atan2(v2.y, Math.hypot(v2.x, v2.z));
      if (!has) { ey *= 0.8; ep *= 0.8; }
    } else if (state === 'gawk' || state === 'point') ep = 0.2;
    if (state === 'seize') { ey = Math.sin(this.t * 9) * 0.2; ep = 0.3; }
    ey = clamp(ey + this.sy, -A.eyeMaxYawRad, A.eyeMaxYawRad); ep = clamp(ep + this.sp, -A.eyeDownRad - (this.lookDown || 0) * 0.5, A.eyeMaxPitchRad);
    this.ey = snap ? ey : damp(this.ey, ey, A.eyePerS, dt); this.ep = snap ? ep : damp(this.ep, ep, A.eyePerS, dt);
    b.gaze.yaw = this.ey; b.gaze.pitch = this.ep;
  }

  toWorld(v, o) { return o.copy(v).applyMatrix4(this.b.root.matrixWorld); }
  toLocal(v, o) { return o.copy(v).applyMatrix4(this._inv); }

  plant(dt, state, snap, fl, fr, ql, qr) {
    const S = this.S, k = S.k, root = this.b.root, yaw = this.lastYaw, sit = state === 'sit';
    this._inv ||= new THREE.Matrix4(); this._inv.copy(root.matrixWorld).invert();
    const ground = this.ctx.groundAt && this.b.root.parent === this.ctx.root?.();
    const F = [fl, fr], Qs = [ql, qr], moving = this.move > 0.15;
    const far = this.toWorld(v1.set(0, 0, 0), v2).distanceTo(this.last) > 1; this.last.copy(v2);
    const stepping = this.feet.some(f => f.u < 1);
    let lowest = 0;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], want = F[i];
      v3.set(0, 0, 1).applyQuaternion(Qs[i]); const wy = Math.atan2(v3.x, v3.z) + yaw;
      if (sit) want.y = Math.max(want.y, S.ankle);
      const W = this.toWorld(want, v4);
      if (moving && !f.walked) { f.lock = false; f.off.set(0, 0, 0); f.walked = true; }
      if (!moving && f.walked) { f.walked = false; f.lock = false; }
      if (snap || far || sit || (!f.lock && !moving)) { f.p.copy(W); f.yaw = wy; f.u = 1; f.lock = !moving; f.off.set(0, 0, 0); f.w = 0; }
      if (sit) { f.goal = (f.goal || V()).copy(want); continue; }
      if (!moving) {
        if (f.u < 1) {
          f.u = Math.min(1, f.u + dt / A.footStepS); f.to.copy(W); f.ty = wy;
          const e = smooth(f.u); f.p.lerpVectors(f.from, f.to, e); f.p.y += Math.sin(f.u * Math.PI) * A.footLiftM * k;
          f.yaw = f.fy + wrap(f.ty - f.fy) * e;
        } else {
          const d = Math.hypot(f.p.x - W.x, f.p.z - W.z), da = Math.abs(wrap(wy - f.yaw));
          const other = this.feet[1 - i];
          if ((d > A.footStepM * k || da > A.footStepRad) && !stepping && other.u >= 1) {
            const od = i === 0 ? Math.hypot(other.p.x - this.toWorld(fr, v1).x, other.p.z - v1.z) : 0;
            if (od <= d * 1.2 || da > A.footStepRad) { f.from.copy(f.p); f.fy = f.yaw; f.u = 0; }
          }
          if (f.u >= 1) f.p.y = W.y;
        }
        f.goal = this.toLocal(f.p, f.goal || V());
        f.dyaw = wrap(f.yaw - wy);
      } else {
        // while walking, hold a planted foot where it landed
        const down = want.y < S.ankle + (f.lock ? A.footPlantM * 1.6 : A.footPlantM) * k && this.move > 0.8;
        if (down && !f.lock) { f.lock = true; f.p.copy(W).add(f.off); }
        if (f.lock) {
          const d = Math.hypot(f.p.x - W.x, f.p.z - W.z);
          if (!down || d > A.footReleaseM * k) f.lock = false; else f.off.set(f.p.x - W.x, 0, f.p.z - W.z);
        }
        if (!f.lock) f.off.multiplyScalar(Math.exp(-12 * dt));
        f.u = 1; f.dyaw = 0; f.yaw = wy;
        f.goal = this.toLocal(v1.copy(W).add(f.off), f.goal || V());
        if (!f.lock) f.p.copy(W);
      }
      if (ground) {
        const g = this.toWorld(f.goal, v1), h = (this.ctx.groundAt(g.x, g.z) - root.position.y) / (this.b.scale || 1);
        if (Math.abs(h) < 0.4) { f.goal.y += h; lowest = Math.min(lowest, h); }
      }
    }
    if (!sit) {
      // sink the pelvis rather than let a planted foot come loose
      let need = 0;
      for (const [sd, , i] of SIDES) {
        const L = S.limbs['leg' + sd], h = S.wp[L.u], g = this.feet[i].goal, R = (L.L1 + L.L2) * 0.995, dx = Math.hypot(g.x - h.x, g.z - h.z);
        if (dx < R) need = Math.min(need, g.y + Math.sqrt(R * R - dx * dx) - (h.y + Math.min(0, lowest)));
      }
      lowest = Math.min(0, lowest) + need;
    }
    this.drop = snap ? lowest : damp(this.drop, Math.max(-A.pelvisDropM, lowest), lowest < this.drop ? 25 : 10, dt);
    if (this.drop < -0.001 && !sit) { S.wp[0].y += this.drop; S.fk(); }
    for (const [sd, g, i] of SIDES) {
      const f = this.feet[i], L = S.limbs['leg' + sd];
      if (f.goal.distanceToSquared(S.wp[L.e]) < 1e-7 && !f.dyaw) continue;
      v3.subVectors(S.wp[L.l], S.wp[L.u]); v2.subVectors(S.wp[L.e], S.wp[L.u]).normalize(); v3.addScaledVector(v2, -v3.dot(v2));
      if (v3.length() < 0.03) v3.set(g * 0.15, 0, 1);
      v3.normalize();
      S.reach('leg' + sd, f.goal, v1.copy(v3), 1, false);
      q1.copy(Qs[i]); if (f.dyaw && !sit) q1.premultiply(_qy.setFromAxisAngle(Y, f.dyaw));
      S.setWorld(L.e, q1);
    }
  }

  hands(dt, s, state, snap, air, limp) {
    const S = this.S, M = this.M, P = this.P, sit = state === 'sit', t = this.t;
    const o = this._ho ||= { curl: this.curl, spread: this.spread, sit };
    o.sit = sit;
    const free = !limp && !this.shot && (state === 'idle' || sit || state === 'float');
    // held posture
    let want = free && this.move < 0.3 ? (this.scene?.hold ?? P.hold) : null;
    if (want && LEISURE.has(want) && this.pressed) want = null;
    if (want && (sit || air) && !SEATED_HOLDS.has(want)) want = null;
    if (want && air && want !== 'steeple' && want !== 'self') want = null;
    if (want && this.suit && want !== 'self') want = null;
    if (want && this.table && want !== 'steeple') want = null;
    if (want && this.ball && this.busy.mode !== 'hold') want = null;
    if (this.hold !== want) {
      this.holdW = snap ? 0 : damp(this.holdW, 0, 6, dt);
      if (this.holdW < 0.02) this.hold = want;
    }
    if (this.hold && this.hold === want) {
      const g = this.hold === 'steeple' || this.hold === 'self' || this.hold === 'hips' ? 1 : 1 - smooth(Math.max(this.gw, this.mw) * 1.3);
      this.holdW = snap ? g : damp(this.holdW, g, 3.5, dt);
    }
    if (!limp && !this.hold && (state === 'idle' || sit)) clear(S, M);

    // resting hands when seated
    if (sit && free) {
      for (const [sd, g, i] of SIDES) {
        const G = this.move1, used = G && (G.both || G.hand === i) ? this.mw : 0;
        const w = (1 - smooth(Math.max(this.gw, used) * 1.5)) * (1 - this.holdW);
        const hand = S.wp[K['hand' + sd]], T = this.table;
        if (T && hand.z > T.d - 0.05 && hand.y < T.y + 0.03 && hand.y > T.y - 0.25) S.reach('arm' + sd, v1.set(hand.x, T.y + 0.04, hand.z), null, 1, true);
        if (w < 0.01) continue;
        let done = false;
        if (T && this.leans) { // { y, d } in model space
          v1.set(g * 0.16 * S.k, T.y + 0.012, clamp(hand.z, T.d + 0.07, T.d + 0.2));
          if (v1.distanceTo(S.wp[K['ua' + sd]]) < S.arm + M.palm) { rest(S, M, sd, v1, w, v2.set(0, 0, 1)); for (let j = 0; j < 5; j++) this.curl[i][j] = lerp(this.curl[i][j], 0.18 + j * 0.04, w); done = true; }
        }
        if (!done && this.clip !== 'despair') {
          const L = S.limbs['leg' + sd]; v1.lerpVectors(S.wp[L.u], S.wp[L.l], 0.6);
          if (hand.distanceTo(v1) < (this.table ? 0.5 : 0.3) * S.k) lap(S, M, sd, w * 0.85, clamp(v2.subVectors(hand, S.wp[L.u]).dot(v3.subVectors(S.wp[L.l], S.wp[L.u]).normalize()) / L.L1, 0.45, 0.85));
        }
      }
    }
    if (this.hold && this.holdW > 0.01) HOLDS[this.hold]?.(S, M, smooth(this.holdW), o);
    if (this.move1?.move && this.mw > 0.005) perform(S, M, this.move1, this.move1.clock, this.mw, Object.assign(o, { air, table: this.table, suit: this.suit }));
    else if (free && this.pressed && state === 'idle' && !this.hold) for (let i = 0; i < 2; i++) for (let j = 1; j < 5; j++) this.curl[i][j] = Math.max(this.curl[i][j], 0.45 + j * 0.04);
    if (state === 'point') { this.curl[1].set([0.7, 0, 1, 1, 1]); }
    if (state === 'huddle' || state === 'curl') hug(S, M, smooth(this.stateT * 2.5), o);
    if (state === 'pull' && this.ctx.reachFor) {
      const at = this.ctx.reachFor(this, s);
      if (at) { this.toLocal(at, v1); place(S, M, 'R', v1, v2.subVectors(v1, S.wp[K.uaR]).normalize(), v3.set(0.5, -1, 0), v4.set(-1, -1, 0), smooth(this.stateT * 3)); }
    }

    // business with props
    const B = this.busy; B.t += dt;
    if (this.ball) this.playBall(dt, s, state, free && this.move < 0.3, snap);
    if (this.smokes) this.smoke(dt, s, state, free, snap);

    // tremor and tapping
    const tr = P.tremor + this.stress * 0.5 + (this.line?.flags.tremble && this.speaking ? 0.6 : 0);
    if (tr > 0.01 && !limp) for (let i = 0; i < 2; i++) {
      for (let j = 1; j < 5; j++) this.curl[i][j] += (Math.sin(t * 41 + j * 1.3 + i) + Math.sin(t * 29 + j)) * 0.025 * tr;
      S.bend(K[i ? 'handR' : 'handL'], Math.sin(t * 33 + i * 2) * 0.012 * tr, 0, 0);
    }
    if (P.tap && !limp && free) {
      const on = Math.sin(t * 0.7 + this.ns) > -0.2 || this.speaking;
      this.tapW = damp(this.tapW || 0, on ? 1 : 0, 4, dt);
      for (let j = 1; j < 5; j++) this.curl[0][j] += (0.5 + 0.5 * Math.sin(t * 16 - (5 - j) * 1.1)) * 0.3 * this.tapW - 0.1 * this.tapW;
    }
    if (P.tic && !limp) for (let i = 0; i < 2; i++) for (let j = 1; j < 5; j++) this.curl[i][j] += nz(t * 3 + j * 0.7, this.ns + i * 5 + j) * 0.12;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 5; j++) this.curl[i][j] = clamp(this.curl[i][j], 0, 1);
  }

  playBall(dt, s, state, free, snap) {
    const S = this.S, M = this.M, B = this.busy, ball = this.ball.o, k = S.k, sit = state === 'sit';
    const show = !LIMP.has(state) && !s.air && state !== 'float' && this.b.fx.dissolve < 0.5 && this.b.fx.meat < 0.5;
    ball.visible = show; if (!show) return;
    this.ball.sync();
    if (B.mode === 'hold' && free && !this.speaking && !this.pressed) {
      B.next -= dt * (this.scene?.play ? 4 : 1);
      if (B.next < 0) { B.mode = sit || this.r() < 0.4 ? 'toss' : 'bounce'; if (this.scene?.play && !sit) B.mode = 'bounce'; B.t = 0; B.n = 3 + Math.floor(this.r() * 4); }
    }
    const period = B.mode === 'toss' ? 0.75 : 0.62, lead = 0.35;
    let active = B.mode !== 'hold';
    if (active && (!free || B.t > lead + B.n * period || (this.speaking && B.t % period < 0.05 && B.t > lead))) { if (B.mode !== 'hold') { B.mode = 'hold'; B.t = 0; B.next = 6 + this.r() * 10; } active = false; }
    if (active) B.kind = B.mode;
    B.w = snap ? +active : damp(B.w, active ? 1 : 0, 6, dt);
    const w = smooth(B.w), u = active && B.t > lead ? ((B.t - lead) % period) / period : 0;
    let lift = 0;
    if (w > 0.01) {
      const toss = B.kind === 'toss';
      if (!toss && !sit) { const bob = Math.sin(u * Math.PI * 2) * 0.5 + 0.5; S.bend(K.spine, (0.1 + bob * 0.03) * w, 0.12 * w, -0.04 * w); S.bend(K.chest, 0.06 * w, 0.08 * w, 0); }
      S.getMid(v4);
      const hx = -0.3 * k, hy = v4.y + (sit ? 0.3 : toss ? 0.15 : 0.1) * k, hz = v4.z + (sit ? 0.38 : 0.36) * k;
      const flick = Math.sin(clamp(u / 0.5, 0, 1) * Math.PI) * (toss ? 0.05 : 0.09) + (u > 0.8 ? -Math.sin((u - 0.8) / 0.2 * Math.PI) * 0.02 : 0);
      if (toss) { v1.set(hx * 0.8, hy + flick, hz); place(S, M, 'R', v1, v2.set(0.2, 0.1, 1), v3.set(0, 1, 0), v5.set(-0.5, -1, -0.3), w); lift = 4 * 0.2 * u * (1 - u); }
      else { v1.set(hx, hy - flick * 1.4, hz); place(S, M, 'R', v1, v2.set(0.15, -0.35, 1), v3.set(0, -1, -0.3), v5.set(-0.5, 0.2, -1), w); }
      this.lookDown = toss ? 0.1 * w : 0.3 * w;
    } else this.lookDown = 0;
    // squeeze
    const sq = 0.5 + 0.5 * Math.sin(this.t * 2.2) * Math.max(0, Math.sin(this.t * 0.5));
    const c = this.curl[1], grip = lerp(0.42 + sq * 0.1, 0.3, w);
    c[0] = 0.3; for (let j = 1; j < 5; j++) c[j] = grip + j * 0.02;
    const g = M.grip[1]; S.at(K.handR, g.x - 0.01, g.y - BALL_R * 0.45, g.z, ball.position);
    ball.scale.set(1, 1 - sq * 0.06 * (1 - w), 1);
    if (active && B.t > lead) {
      if (B.kind === 'toss') ball.position.y += lift;
      else { const h = ball.position.y - BALL_R, x = Math.abs(1 - 2 * u); ball.position.y = BALL_R + h * (1 - (1 - x) * (1 - x)); if (x < 0.08) ball.scale.set(1.1, 0.85, 1.1); }
    }
  }

  smoke(dt, s, state, free, snap) {
    const S = this.S, M = this.M, B = this.busy, k = S.k, sit = state === 'sit';
    if (this.cig) { this.cig.o.visible = !LIMP.has(state) && this.b.fx.dissolve < 0.5; this.cig.sync(); }
    if (B.mode === 'hold' && free && !this.speaking && !this.pressed) { B.next -= dt; if (B.next < 0) { B.mode = 'drag'; B.t = 0; } }
    let up = 0;
    if (B.mode === 'drag') {
      const T = B.t; up = smooth(T / 0.8) * (1 - smooth((T - 2.0) / 0.8));
      if (this.speaking && T < 2.0) B.t = Math.max(T, 2.8 - 0.8 * up);
      this.face.pucker = smooth((T - 0.6) / 0.3) * (1 - smooth((T - 1.9) / 0.3));
      this.face.puff = smooth((T - 2.6) / 0.4) * (1 - smooth((T - 3.8) / 0.6));
      if (T > 4.5 || !free) { B.mode = 'hold'; B.next = 7 + this.r() * 9; this.face.pucker = this.face.puff = 0; }
    }
    B.w = snap ? +free : damp(B.w, free ? 1 : 0, 4, dt);
    const w = smooth(B.w); if (w < 0.01) return;
    // held before the waist, elbow in, ember up and out
    S.at(K.chest2, -0.16 * k, M.chestY - (sit ? 0.16 : 0.2) * k, M.front + 0.14 * k, v1);
    S.dir(K.chest2, 0.45, 0.55, 0.7, v2).normalize(); S.dir(K.chest2, 0.75, 0.55, 0.1, v3).normalize();
    if (up > 0) {
      // the filter sits on the back of the hand, so the palm faces away from the lips
      S.at(K.head, M.mouth.x - 0.004, M.mouth.y - 0.004, M.mouth.z + 0.004, v4);
      v1.lerp(v4, up);
      v2.lerp(S.dir(K.head, 0.85, 0.4, 0.35, v5).normalize(), up).normalize();
      v3.lerp(S.dir(K.head, -0.45, -0.35, 0.8, v5).normalize(), up).normalize();
    }
    place(S, M, 'R', v1, v2, v3, v5.set(-0.35, -1, 0.1), w, M.filter);
    const c = this.curl[1], tap = !up && Math.sin(this.t * 0.9) > 0.7 ? Math.max(0, Math.sin(this.t * 18)) * 0.15 : 0;
    const want = [0.35 + tap, 0.05, 0.1, 0.75, 0.85];
    for (let j = 0; j < 5; j++) c[j] = lerp(c[j], want[j], w);
    this.spread[1] = 0.5 * w;
  }

  faceUpdate(dt, s, state, snap) {
    const st = this.st, b = this.b;
    st.P = this.P; st.mood = this.mood; st.k = this.moodK; st.line = this.line; st.t = this.ltNow; st.speaking = this.speaking; st.mouth = s.mouth;
    st.stress = this.stress; st.gazePitch = this.ep; st.teeth = this.teeth > 0;
    st.state = state === 'dead' || state === 'adrift' ? 'dead' : state === 'lie' && s.asleep ? 'sleep' : state === 'seize' ? 'seize' : '';
    if (state === 'curl' || state === 'huddle' || state === 'brace') { if (!this.speaking) { st.mood = state === 'huddle' && this.scene?.cold ? 'pain' : 'afraid'; st.k = 0.8; } }
    if (state === 'gawk' || state === 'point') { st.mood = 'awe'; st.k = 0.9; }
    if (b.lod < 2 || snap) this.face.update(dt, st, snap);
    const I = b.intent; I.mood = st.mood; I.energy = this.energy; I.speaking = this.speaking; I.listening = !!this.heard && !this.speaking; I.gesture = this.move1 && this.mw > 0.3 ? this.move1.n : this.gest && this.gw > 0.3 ? this.gest.n : null; I.beat = this.bt || 0; I.who = this.P.id;
  }

  dispose() { this.ball?.dispose(); this.cig?.dispose(); }
}
const _qy = new THREE.Quaternion();
