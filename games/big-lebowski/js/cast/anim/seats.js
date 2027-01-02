// Ways of sitting. Each sitter takes up a posture that suits them and the seat they are on, lives in it with
// captured motion, and shifts now and then or when the conversation moves them.
// Postures (ways.js) are written with the featured side on the left (+X) and mirrored as a whole.
import { SEAT } from '../../core/moves.js';
import { B, Pose } from './skeleton.js';
import { clamp, lerp, smooth, noise, spring } from './math.js';
import { bank, sample, meanPose } from './clips.js';
import { additive, sway } from './blend.js';
import { hash, rng, chuckle } from './acting.js';
import { survey, above, nudge, edgeAt } from './contact.js';
import { cupHold, heldAs, readHold, phoneHold, norm, cross, add, sub } from './holding.js';
import { ROOMS } from './rooms.js';
import { bearing } from './manner.js';
import { skinOf, CORE, TRUNK } from './skin.js';
import { UP, LIE, LIMP, DRAPE, LACED, dist, mix, shoulder, poleTo, elbowOn, elbowAlong, bearOn, foreAt, foldArm, palm, prop, lap, lapLine, clearOf, shinOf } from './rest.js';
import { WAYS, FOR, ANY, TASTE } from './ways.js';
import { cradle, BALL_R } from './bowl.js';

export { WAYS };
export const SITTING = {
  shiftSec: 1.4, everySec: 22, moodAfterSec: 5, life: 1, fitM: 0.05, slideM: 0.1, reachM: 0.5,
  driftM: 0.13,      // how far the head may wander from where cameras were framed before the hips give way
  propMaxRad: 0.58,  // deepest lean taken to bring the forearms down onto the thighs
  propEasyRad: 0.46, // the same when nobody asked for a forward lean
  tableMaxRad: 0.4,
  legMax: 0.83,      // furthest a seated leg stretches, as a share of its length
  tableGapM: 0.05,   // room left between belly and table edge when drawing up to it
  tableShiftM: 0.06, // furthest a sitter shifts sideways toward a table off to one side
};

const _p = new Pose(), _o = new Pose();
const sg = i => (i ? -1 : 1);
const off = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z];

export const sits = name => !!FOR[name];
// Where the heads of the plainer sitters this replaces used to be, ahead of the origin.
const HOME = { sit: 0.05, sitTalk: 0.05, sitForward: 0.2, sitSlouch: 0.0, sitAngry: 0.17, sitArms: 0.0, sitBall: 0.1, sitPolish: 0.12, sitSprawl: 0.0 };
const FIXED = new Set(['sitLaugh', 'sitThink', 'sitRead', 'sitPhone', 'sitArms', 'sitBall', 'sitPolish', 'sitSprawl', 'sitHunch', 'sitDespair', 'sitTurned', 'sitStoolPhone', 'sitCarPhone']);
const BUSY = new Set(['sitRead', 'sitBall', 'sitPolish']);
const PHONE = new Set(['sitPhone', 'sitStoolPhone', 'sitCarPhone']);

const KIND = n => (/^sit(Stool|Hunch|Despair|Turned)/.test(n) ? 'stool' : n === 'sitChair' ? 'chair' : /^sitCar|^drive/.test(n) ? 'car' : 'seat');
const HEIGHT = n => (KIND(n) === 'stool' ? SEAT.sitStool : n === 'sitChair' ? SEAT.sitChair : SEAT.sit);

// ------------------------------------------------------------ one sitter
export class Seat {
  constructor(an) {
    this.an = an; this.on = false; this.style = null; this.way = null; this.flip = false; this.env = null; this.key = '';
    this.t = 0; this.mix = 1; this.from = null; this.age = 0; this.next = 10; this.lean = new Float64Array(4);
    this.pin = [0, 0]; this.jut = 0; this.chin = 0; this.room = null; this.held = false; this.fits_ = new Map();
  }

  /** Looks over the place this body has sat down in. */
  settle(name, p) {
    const an = this.an, kind = KIND(name), h0 = typeof p?.seat === 'number' ? p.seat : HEIGHT(name);
    const key = `${kind}|${h0}|${kind === 'chair' ? '' : an.spot || ''}`;
    const dressed = an.dressed || '';
    if (key === this.key) {
      if (dressed === this.dressed || kind === 'chair') return false;
      // the set has changed around a sitter who found nothing to sit on
      this.dressed = dressed;
      if (this.env.known || !an.around) return false;
    }
    this.again = key === this.key;
    this.key = key; this.kind = kind; this.dressed = dressed; this.fits_.clear();
    this.rand = rng(hash((an.seeded ?? an.seed) + '|' + key)); this.rand(); this.rand();
    let E = null, W = null;
    if (an.around && kind !== 'chair' && !an.scene?.who?.ride) { W = an.around(); if (W) E = survey(W.probe, h0, { table: kind !== 'car' }); }
    const env = this.env = { h: h0, back: -0.26, backTop: 0.4, rake: 0.15, edge: 0.25, deep: 0.1, known: !!E && E.seat !== null, table: null, rest: [null, null], floor: [0, 0], ahead: 1.2, side: [1, 1], near: [9, 9], pal: 0, things: [] };
    if (E) {
      if (E.seat !== null && typeof p?.seat !== 'number') env.h = h0 + clamp(E.seat - h0, -SITTING.fitM, SITTING.fitM);
      if (env.known) { env.back = E.back; env.backTop = E.backTop; env.rest = E.rest; env.side = E.side; env.ahead = E.ahead; env.rake = E.rake; env.edge = E.edge; env.deep = E.backDeep ?? 0.1; }
      env.table = E.table;
      env.floor = E.floor.map(y => clamp(y, -0.35, 0.25));
      if (Math.abs(env.floor[0] - env.floor[1]) > 0.06) { const y = kind === 'car' ? Math.max(...env.floor) : Math.abs(env.floor[0]) < Math.abs(env.floor[1]) ? env.floor[0] : env.floor[1]; env.floor = [y, y]; }
    }
    if (kind === 'car') {
      if (!env.known) env.floor = [h0 - 0.25, h0 - 0.25];
      env.table = null; env.rest = [null, null];
      if (E && W.probe.tris) env.wheel = findWheel(W.probe.tris, h0);
    }
    if (kind === 'chair') { const x = Math.max(0.285, an.P.m.belly.w + 0.04), r = { x, y: h0 + 0.23, z0: -0.2, z1: 0.2, w: 0.06 }; env.rest = [r, r]; env.floor = [Math.max(0, h0 - 0.4), Math.max(0, h0 - 0.4)]; }
    if (W) {
      env.things = W.things;
      for (const n of W.near) {
        const [x, , z] = n.p, i = x > 0 ? 0 : 1;
        if (Math.abs(z) < 0.9 && Math.abs(x) > 0.3) env.near[i] = Math.min(env.near[i], Math.hypot(x, Math.max(0, z) * 0.7));
      }
      const pal = W.near.find(n => !n.extra && !an.scene?.extra) || W.near[0];
      if (pal && Math.abs(pal.p[0]) > 0.3) env.pal = pal.p[0] > 0 ? 1 : -1;
    }
    return true;
  }

  fits(w, flip) {
    const W = WAYS[w], E = this.env, i = flip ? 1 : 0, j = 1 - i;
    if (!W) return false;
    const room = k => Math.min(E.side[k] + 0.05, E.near[k] * 0.55);
    if (W.roomy && (room(i) < 0.34 || room(j) < 0.28)) return false;
    if (W.legs === 'four' && (E.near[i] < 1.0 || E.near[j] < 0.9 || E.side[i] < 0.4)) return false;
    if (W.need === 'back' && E.back === null) return false;
    if (W.need === 'open' && (E.table && E.table.z < 0.6 || E.ahead < (w === 'ankles' ? 0.85 : 0.65) || E.floor[0] > 0.08)) return false;
    if (W.need === 'drape' && (E.back === null || E.backTop < 0.3 || E.backTop > 0.52 || E.rest[i] || E.near[i] < 0.95 || E.side[i] < 0.5 && this.kind !== 'car')) return false;
    if (W.table && !this.table) return false;
    if (this.kind === 'car' && w === 'rideBack' && E.near[i] < 0.7) return false;
    if (w === 'rideTurn' && E.pal !== sg(i)) return false;
    if ((w === 'oneArm' || w === 'barTurn' || w === 'barBack') && E.pal && E.pal !== -sg(i)) return false;
    // one arm on a table that lies off to one side is the arm on that side
    if (w === 'oneArm' && this.table?.edge && (flip ? this.table.x0 : -this.table.x1) > -0.2) return false;
    return true;
  }

  options(name) {
    const an = this.an, me = an.act.me, F = FOR[name], taste = TASTE[an.role] || {}, T = taste.like || [];
    let L;
    if (this.table && F[1]) L = F[1];
    else L = taste[name] || F[0] || (me.sit || ANY[an.sex] || ANY.m);
    if (an.sex === 'f' && name === 'sitSlouch' && !this.table) L = ['slouch', 'crossed', 'drape'];
    if (an.sex === 'f' && name === 'sitForward' && !this.table) L = ['perch1', 'clasp'];
    if (!this.table && !FIXED.has(name) && an.role !== 'larry' && this.kind === 'seat' && L.filter(w => this.fits(w, false) || this.fits(w, true)).length < 2) {
      // a cramped seat: fall back on the nearest in spirit
      L = [...new Set([...L, ...(name === 'sitSlouch' || (WAYS[L[0]].mood || 0) < -0.5 ? ['slouch', 'lounge2', 'easy'] : name === 'sitForward' ? ['perch1', 'clasp'] : ['easy', 'perch1', 'square'])])];
    }
    return L.map((w, k) => [w, 1.0 / (1 + k * 0.25) + (T.includes(w) ? 1.2 : 0)]);
  }

  choose(name, want = 0, avoid = null) {
    const opts = this.options(name), H = this.an.A.held, cup = H?.kind === 'cup';
    let best = null, bs = -1e9;
    for (const [w, wt] of opts) for (const flip of [false, true]) {
      if (!this.fits(w, flip)) continue;
      const W = WAYS[w];
      let s = wt * 0.6 + this.rand() * 1.5 - (want || avoid ? Math.abs((W.mood || 0) - want) * 1.2 : 0);
      if (w === avoid) s -= 3;
      if ((this.kind === 'chair' || FIXED.has(name)) && flip) continue; // the joystick and the receiver are on the right
      if (this.kind === 'seat' && !this.env.known && flip !== (this.an.act.side === 1)) s -= 0.3;
      const right = W.arms[flip ? 0 : 1], left = W.arms[flip ? 1 : 0];
      if (H && H.kind !== 'worn' && H.kind !== 'cup' && /fold|clasp|stack|lace|drape|steeple|between/.test(W.arms.join())) s -= 1.5;
      if (cup && (W.legs === 'four' || W.legs === 'cross')) s -= 3;
      if (cup && /fold|clasp|stack|lace|drape|steeple|between|hang/.test(right)) s -= 2;
      if (cup && PAIRED[left]) s -= 2;
      // turn a little toward company
      if (this.env.pal && W.yaw && this.kind === 'seat') s += Math.sign(W.yaw) * (flip ? -1 : 1) === this.env.pal ? 0.7 : 0;
      if (s > bs) { bs = s; best = [w, flip]; }
    }
    return best || [this.table && FOR[name][1] ? FOR[name][1][0] : (FOR[name][0] || ['square'])[0], false];
  }

  take([w, flip], now) {
    if (w === this.style && flip === this.flip) return;
    if (!now && this.way) { this.from = { way: this.way, flip: this.flip, life: this.life, jit: this.jit, style: this.style }; this.mix = 0; } else { this.from = null; this.mix = 1; }
    this.style = w; this.way = WAYS[w]; this.flip = flip; this.age = 0;
    const L = bank(this.an.sex, this.way.life), M = L.length ? L : bank(this.an.sex, 'life.calm');
    this.life = { c: M[Math.floor(this.rand() * M.length)], t: this.rand() * 20 };
    this.jit = [this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5];
    this.next = SITTING.everySec * (0.6 + this.rand() * 0.8) / clamp(this.an.act.me.fidget + 0.3, 0.6, 1.4);
  }

  /** Called each frame before the move is evaluated. */
  update(dt, name, p, cut) {
    const an = this.an, act = an.act, fresh = this.settle(name, p), E = this.env;
    this.t += dt; this.age += dt;
    const turn = name === 'sitTurned' ? p.turn ?? 0.6 : 0;
    if (fresh || name !== this.name || p.posture !== this.asked || turn !== this.turn) {
      const kind = this.kind;
      let T = E.table;
      if (T && (T.z > (name === 'sitTable' ? 0.62 : SITTING.reachM) || T.y - E.h > 0.45)) T = null;
      if (T && BUSY.has(name)) T = null;
      if (!T && (name === 'sitTable' || WAYS[p.posture]?.table)) T = { y: E.h + 0.31, z: 0.28 };
      if (!T && kind === 'stool') T = { y: E.h + 0.32, z: 0.34 };
      const was = this.name; this.table = T;
      this.tableM = T?.edge ? { ...T, x0: -T.x1, x1: -T.x0, edge: T.edge.slice().reverse(), under: T.under.slice().reverse() } : T; this.name = name; this.asked = p.posture; this.turn = turn;
      const want = name === 'sitForward' || name === 'sitAngry' ? 0.8 : name === 'sitSlouch' ? -0.8 : 0;
      this.want = want;
      const pick = WAYS[p.posture] ? [p.posture, !!p.mirror] : name === 'sitTurned' ? ['barSide', turn > 0] : this.choose(name, want);
      // the animator blends changes of move; ask it to do the same after a turn on the spot
      if (fresh && (an.turned || this.again) && name === was && !cut) an.fadeNext = Math.max(an.fadeNext, 0.6);
      this.take(pick, true);
      this.room = this.roomFor(name);
    } else if (!p.posture && !FIXED.has(name) && this.mix >= 1 && !(an.overOn && an.over?.mv.name !== an.A.held?.over)) {
      // the conversation draws people in or lets them sink back
      const st = act.state === 'speak' ? act.R?.name : act.state === 'listen' ? act.H?.st : null;
      const pull = /angry|irked|frantic|plead|hush|sly|firm/.test(st) ? 0.8 : /easy|cool|woozy|low|proud/.test(st) ? -0.6 : null;
      const target = pull === null ? this.want : lerp(this.want, pull, this.want ? 0.4 : 0.8);
      const offBy = Math.abs((this.way.mood || 0) - target);
      if ((this.age > this.next && act.state !== 'speak') || (pull !== null && offBy > 0.9 && this.age > SITTING.moodAfterSec && act.since < 0.5)) {
        const pick = this.choose(name, target, this.style);
        if (pull !== null && this.age <= this.next && Math.abs((WAYS[pick[0]].mood || 0) - target) > offBy - 0.4) this.age = Math.min(this.age, 1);
        else this.take(pick, cut);
      }
    }
    if (this.mix < 1) { this.mix = Math.min(1, this.mix + dt / SITTING.shiftSec); if (this.mix >= 1) this.from = null; }
    this.life.t += dt * act.tempo; if (this.from) this.from.life.t += dt;
    if (name === 'drive') this.steer = (typeof p?.steer === 'number' ? p.steer : noise(this.t * 0.4, 5) * 0.3) * 0.8;
    // a slow drift of weight
    spring(this.lean, 0, noise(this.t * 0.12, 3 + an.act.side) * 0.035, 1, dt);
    spring(this.lean, 2, noise(this.t * 0.09, 7) * 0.03, 1, dt);
    // at the wheel one hand always stays on the rim; a draped arm stays where it lies
    const A = this.way.arms, free = i => A[this.flip ? 1 - i : i], base = ROOMS[name].arms;
    for (let i = 0; i < 2; i++) {
      const a = free(i), o = free(1 - i);
      this.room.arms[i] = a === 'drape' || (a[0] === 'w' && o[0] !== 'w') ? 0 : base[i];
      // a forearm propped on a knee gestures from the elbow
      this.room.busy[i] = /^hang/.test(a) ? 1 : 0;
    }
    this.on = true;
  }

  roomFor(name) {
    const base = ROOMS[name], S = this;
    const r = { ...base, table: !!this.table, fidget: base.fidget ? (this.table ? 'table' : 'sit') : null, busy: [0, 0], pal: this.env.pal * 0.8 };
    r.swivel = this.kind === 'car' || this.kind === 'chair' || FIXED.has(name) ? 0 : this.table ? 0.6 : 1;
    if (this.table) { r.one = true; r.level = 0.8; }
    if (this.kind === 'car') r.wide = 0.42;
    r.after = (P, i, w) => S.clear(P, i, w);
    r.arms = base.arms.slice();
    return r;
  }

  /** Keeps a gesturing hand out of the table, the lap and the belly. */
  clear(P, i, w) {
    const T = this.table, K = skinOf(P);
    if (T) {
      const g = P.grip(i), tz = edgeAt(T, g[0]);
      // over a table gestures rise from the forearm: fold the space below the top up above it
      const k = smooth(w * 1.5), lo = T.y + 0.05, y = g[1] < lo + 0.22 ? lo + 0.22 * Math.exp((g[1] - lo - 0.22) / 0.22) : g[1];
      const z = g[2] < tz ? tz - (tz - g[2]) * 0.4 : g[2];
      // and clear of a glass held in the other hand
      let dx = 0; if (i === 0 && this.held && T.edge && T.x0 > -0.2) dx = Math.max(0, T.x0 + 0.24 - g[0]) * k;
      nudge(P, i, dx, (y - g[1]) * k, (z - g[2]) * k);
      if (P.grip(i)[2] > tz - 0.05) above(P, i, T.y + 0.01, tz - 0.05, 0.04);
    }
    // out of the lap and the belly
    const k = Math.min(1, w * 2.5);
    for (let n = 0; n < 2; n++) {
      const d = clearOf(P, P.grip(i), 0.035, CORE);
      if (!d) break;
      nudge(P, i, d[0] * k, d[1] * k, d[2] * k);
    }
    const wr = P.at(i ? B.handR : B.handL), d = clearOf(P, wr, K.wrist, CORE);
    if (d) nudge(P, i, d[0] * k, d[1] * k, d[2] * k);
    if (this.kind === 'car') {
      // inside the cabin
      const q2 = P.grip(i), lim = 0.34, top = this.env.h + 0.95;
      const dx = Math.abs(q2[0]) > lim ? (lim - Math.abs(q2[0])) * Math.sign(q2[0]) : 0, dy = q2[1] > top ? top - q2[1] : 0, dz = q2[2] > 0.55 ? 0.55 - q2[2] : 0;
      if (dx || dy || dz) nudge(P, i, dx, dy, dz);
    }
  }

  /** Poses the body. */
  pose(P, p, A) {
    this.held = false;
    if (this.from) {
      const F = this.from;
      this.build(P, p, A, F);
      _o.copy(P.pose); const j0 = this.jut, c0 = this.chin;
      this.build(P, p, A, this);
      this.jut = lerp(j0, this.jut, smooth(this.mix)); this.chin = lerp(c0, this.chin, smooth(this.mix));
      // the body leads and the limbs follow a beat behind, with a little lift of the weight between
      const u = smooth(this.mix), v = smooth((this.mix - 0.15) / 0.85), lift = Math.sin(Math.PI * this.mix);
      _p.copy(P.pose); P.pose.copy(_o); P.pose.blend(_p, u);
      for (let b = 6; b < 14; b++) for (let k = 0; k < 4; k++) P.pose.q[b * 4 + k] = _o.q[b * 4 + k];
      P.pose.blend(_p, v, ARMS_ONLY, false);
      P.dirty = true;
      P.keepFeet(); P.shift(0, lift * 0.012, 0); P.spine(lift * 0.06); P.shoulders(lift * 0.04); P.putFeet();
      if (this.held) this.cup(P, A, p);
    } else this.build(P, p, A, this);
  }

  context(P, W, flip, jit) {
    const E = this.env, I = i => (flip ? 1 - i : i); this.curFlip = flip;
    return { h: E.h, P, W, S: this, K: skinOf(P), T: flip && this.tableM || this.table, back: E.back ?? -0.26, backTop: E.back === null ? 0 : E.backTop, rake: E.rake, edge: E.edge, deep: E.deep,
      rest: [E.rest[I(0)], E.rest[I(1)]], floor: [E.floor[I(0)], E.floor[I(1)]], ahead: E.ahead,
      room: [0, 1].map(i => Math.min(E.side[I(i)], E.near[I(i)] * 0.55)), pin: [1, 1], t: this.t, jit, kind: this.kind };
  }

  /** Shapes the torso. */
  torso(C, F, live) {
    const { P, W, jit: j } = C, { tilt, fwd, x } = F;
    const pitch = F.pitch + (live ? this.lean[2] : 0), roll = F.roll + (live ? this.lean[0] : 0), yaw = F.yaw, curl = W.curl || 0;
    P.clear();
    P.hip(x, F.y, fwd);
    P.tilt(-tilt, yaw * 0.35, -roll * 0.25);
    // the lower back carries on from the pelvis and the upper back rounds over, so that the chest ends at `pitch`
    const bend = pitch + tilt;
    const A = W.arc;
    P.rot(B.spine, A ? bend * A[0] : bend * 0.25 - curl * 0.5, yaw * 0.2, -roll * 0.3);
    P.rot(B.chest, A ? bend * A[1] : bend * 0.35 + curl * 0.1, yaw * 0.22, -roll * 0.3);
    P.rot(B.upperChest, A ? bend * A[2] : bend * 0.4 + curl * 0.4, yaw * 0.23, -roll * 0.15);
    if (W.sh || W.round) P.shoulders(W.sh || 0, (W.sh || 0) * 0.8 + (W.round || 0));
    if (roll) { P.shoulder(0, -roll * 0.3); P.shoulder(1, roll * 0.2); }
    if (F.drop) P.shoulders(-F.drop, F.drop * 1.8);
    if (this.an.M) bearing(P, this.an.M, this.t, 0.6, { name: this.name });
  }

  /** Works out, once, how this posture sits in this seat. */
  fit(C, style, flip) {
    const key = `${style}|${flip}|${this.name}|${this.table ? this.table.y : ''}|${this.turn}`;
    let F = this.fits_.get(key); if (F) return F;
    const { P, W, K, jit: j } = C, E = this.env;
    F = { tilt: W.tilt, pitch: W.pitch + j[0] * 0.05, fwd: (W.fwd || 0) - 0.04, roll: (W.roll || 0) + j[1] * 0.04, yaw: (W.yaw || 0) + j[2] * 0.06, x: 0, drop: 0, y: 0 };
    if (this.name === 'sitTurned') F.yaw = -clamp(Math.abs(this.turn) * 0.6, 0.2, 0.6);
    C.F = F; F.x = -F.roll * 0.3;
    if (E.back === null && F.tilt > 0.15) { F.pitch += (F.tilt - 0.15) * 0.7; F.tilt = 0.15; F.fwd = Math.min(F.fwd, 0); }
    // the seat of the body in the cushion
    F.y = C.h + P.drop + Math.min(K.under * 0.8, P.m.thighR * 0.85) - (W.sink || 0);
    const known = E.known && E.back !== null && this.kind !== 'stool';
    const backZ = y => E.back - E.rake * (y - E.h - 0.22);
    // how far the back stands off the backrest (negative: inside it)
    const gap = () => {
      let g = 9;
      for (const [n, u] of W.arc ? BACKS2 : BACKS) { const q = K.front(P, n, u, 0, -1).p; if (q[1] < E.h + E.backTop - 0.03) g = Math.min(g, q[2] - backZ(q[1])); }
      return g;
    };
    const set = () => this.torso(C, F, false);
    set();
    const home = HOME[this.name];
    const settle = () => {
      const leans = known && (F.pitch < 0.08 || W.arc) && F.tilt > 0.1 && !W.table;
      if (leans && W.arc && W.tilt > 0.4 && this.kind === 'seat') {
        // sunk back: the hips keep forward on the seat and the lower back reclines until it meets the backrest,
        // while the shoulders stay rounded over
        for (let n = 0; n < 5; n++) {
          const g = gap(); if (g > 8 || Math.abs(g) < 0.01) break;
          const d = clamp(g * 2.5, -0.15, 0.15);
          F.tilt = clamp(F.tilt + d, W.tilt - 0.2, W.tilt + 0.08); F.pitch = clamp(F.pitch - d * 0.4, W.pitch - 0.06, W.pitch + 0.1); set();
        }
        const g = gap(); if (g < 8) { F.fwd = clamp(F.fwd - g, -0.06, (W.fwd || 0) + 0.06); set(); }
      } else if (leans && F.tilt > 0.3) {
        // sunk back: the hips stay forward and the back tips until the shoulders meet the backrest
        for (let n = 0; n < 4; n++) {
          const g = gap(); if (g > 8 || Math.abs(g) < 0.01) break;
          const d = clamp(g * 1.6, -0.12, 0.12);
          F.tilt = clamp(F.tilt + d, W.tilt - 0.15, W.tilt + 0.08); F.pitch = clamp(F.pitch - d, W.pitch - 0.08, W.pitch + 0.15); set();
        }
      }
      // cameras were framed on the old, plainer sitters: keep the head near where theirs was
      if (home !== undefined && !(C.T && W.table)) {
        const slack = W.prop === 'thigh' || W.prop === 'thigh1' ? SITTING.driftM * 1.4 : SITTING.driftM;
        const dz = home * P.k - (this.an.M?.slump || 0) * 0.25 - P.at(B.head)[2], over = Math.abs(dz) - slack;
        if (over > 0) { F.fwd += clamp(Math.sign(dz) * over, -0.08, 0.08); set(); }
      }
      if (known) {
        const g = gap(); if (g > 8) return;
        F.fwd += leans ? clamp(-g - 0.01, -SITTING.slideM, SITTING.slideM) : clamp(-g, 0, SITTING.slideM); set();
      }
    };
    settle();
    // lean in as far as it takes for the forearms to come to rest
    const la = P.S.limbs[0].la;
    if (W.prop === 'thigh' || W.prop === 'thigh1') {
      F.drop = 0.08;
      for (let n = 0; n < 6; n++) {
        set(); legs(C, W.legs);
        let short = -1;
        for (let i = 0; i < (W.prop === 'thigh' ? 2 : 1); i++) { const [a, b] = lapLine(P, i, 0.6, 0.9, -0.15); short = Math.max(short, elbowAlong(P, i, a, b).short); }
        const cap = W.most || (this.name === 'sitForward' || this.asked ? SITTING.propMaxRad : SITTING.propEasyRad);
        if (short <= 0.005 || F.pitch >= cap) break;
        const d = Math.min(cap - F.pitch, short * 2.5);
        F.pitch += d; F.tilt -= d * 0.6;
      }
    } else if (W.prop === 'knees') {
      // and for the hands to come down over the knees
      for (let n = 0; n < 5; n++) {
        set(); legs(C, W.legs);
        const short = dist(shoulder(P, 0), lap(P, 0, 0.88, 0.1).p) - (P.armLen + P.m.palm[0] * 0.4) * 0.97;
        if (short <= 0.005 || F.pitch >= (W.most || 0.34)) break;
        const d = Math.min((W.most || 0.34) - F.pitch, short * 2);
        F.pitch += d; F.tilt -= d * 0.6; F.drop = Math.min(0.08, F.drop + 0.03);
      }
    } else if (W.table && C.T) {
      const T = C.T, ey = T.y + K.elbow, own = this.kind === 'seat';
      let most = 0.06;
      if (own) {
        // a table off to one side: shift over toward it
        if (T.edge && (T.x0 > -0.3 || T.x1 < 0.3)) F.x += clamp((Math.max(T.x0, -0.6) + Math.min(T.x1, 0.6)) / 2 * 0.3, -SITTING.tableShiftM, SITTING.tableShiftM);
        // draw up to the table, and sit tall at a high one
        const high = clamp((T.y - C.h - 0.29) / 0.06, 0, 1);
        F.y += 0.025 * high; F.pitch -= 0.06 * high;
        set();
        let room = 1;
        for (const x of [-0.1, 0, 0.1]) for (const [n, u] of BACKS) {
          const q = K.front(P, n, u, x, 1).p; if (q[0] < (T.x0 ?? -9) || q[0] > (T.x1 ?? 9) || Math.abs(q[1] - T.y) > 0.12) continue;
          room = Math.min(room, edgeAt(T, q[0]) - SITTING.tableGapM - q[2] - (W.prop ? 0 : 0.06));
        }
        if (room === 1) room = 0;
        // nor so far that the knees meet a panel beneath it
        if (T.under && walled(T.under)) room = Math.min(room, T.under[6] - P.thigh * 0.85 - F.fwd);
        most = clamp(F.fwd + Math.max(0, room), 0.06, Math.max(0.06, Math.min(0.16, C.edge - 0.1)));
        if (room > 0) F.fwd = Math.min(most, F.fwd + room);
        most = Math.max(most, F.fwd);
      }
      for (let n = 0; n < 6; n++) {
        set();
        let short = -1;
        for (let i = 0; i < (W.prop === 'table' ? 2 : 1); i++) {
          const s = shoulder(P, i);
          if (own) {
            // the forearm need only come to bear on the edge
            const q = onT(C, i, W.prop ? 0.12 : 0.14, 0.08), e = edgeAt(T, q[0]);
            short = Math.max(short, W.prop ? dist(s, [lerp(s[0], q[0], 0.6), ey, Math.max(e, s[2] + 0.08)]) - la * 1.25 : dist(s, [q[0], T.y + 0.03, q[2]]) - P.armLen * 0.92);
          } else short = Math.max(short, W.prop ? dist(s, [s[0] + sg(i) * 0.06, ey, Math.max(T.z, s[2] + 0.08)]) - la * 1.08 : dist(s, [sg(i) * 0.14, T.y + 0.03, T.z + 0.06]) - P.armLen * 0.92);
        }
        if (short <= 0.005) break;
        F.pitch = Math.min(Math.max(F.pitch, W.prop ? (own ? SITTING.tableMaxRad * 0.8 : SITTING.tableMaxRad) : 0.3), F.pitch + short * 1.5); F.fwd = Math.min(most, F.fwd + short * 0.4);
        if (W.prop) F.drop = Math.min(this.kind === 'seat' ? 0.05 : 0.1, F.drop + 0.03);
      }
    } else if (E.wheel && this.name === 'drive') {
      for (let n = 0; n < 3; n++) {
        const short = dist(shoulder(P, 0), [0.17, E.wheel.y + 0.08, E.wheel.z]) - P.armLen * 0.92;
        if (short <= 0) break;
        F.pitch = Math.min(Math.max(F.pitch, 0.36), F.pitch + short * 1.2); F.fwd = Math.min(0.08, F.fwd + short * 0.4); set();
      }
    }
    set();
    if (C.T && this.kind === 'seat') {
      // keep the belly off the edge of the table
      let over = -1;
      for (const [n, u] of BACKS) { const q = K.front(P, n, u, 0, 1).p; if (Math.abs(q[1] - C.T.y) < 0.06) over = Math.max(over, q[2] + 0.01 - edgeAt(C.T, q[0])); }
      if (over > 0) { F.fwd -= Math.min(over, 0.1); set(); }
    }
    if (known) { const g = gap(); if (g < -0.02) { F.fwd += Math.min(-g - 0.02, 0.06); set(); } }
    if (this.fits_.size > 24) this.fits_.clear();
    this.fits_.set(key, F);
    return F;
  }

  carry(C, F, live) {
    const { P, W, jit: j } = C;
    this.torso(C, F, live);
    // the head rides level, carried a little forward in a slump
    const slump = clamp(F.tilt - 0.15, 0, 0.4);
    C.chin = (W.chin || 0) + (W.arc ? slump * 0.1 : 0);
    P.level(W.arc ? 1 : 0.9, C.chin + slump * 0.1);
    const jut = slump * (W.arc ? 0.7 : 0.5);
    if (live) { this.jut = W.arc ? jut : 0; this.chin = W.arc ? C.chin : 0; }
    P.rot(B.neck, jut); P.rot(B.head, -jut);
    P.head(0, -F.yaw * (this.name === 'sitTurned' ? 0.1 : 0.5), F.roll * 0.6 + (W.cock || 0) + j[3] * 0.05);
  }

  /** Where the arms of a posture come to rest, worked out once so that a hand never wavers between two places. */
  rested(C, F, cupAt, armOf) {
    const M = F.arms ||= {}; if (M[cupAt]) return M[cupAt];
    C.cup = cupAt >= 0;
    const P = C.P, out = M[cupAt] = [null, null];
    this.carry(C, F, false); legs(C, C.W.legs);
    for (let i = 0; i < 2; i++) {
      const a = armOf(i); if (!a) continue;
      if (LIVE.has(a)) { out[i] = { live: a }; continue; }
      (ARM[a] || ARM.lap)(C, i);
      const b = 7 + i * 4, K = P.fk(), e = K.limbs[i].e;
      out[i] = { q: P.pose.q.slice(b * 4, b * 4 + 12), c: P.pose.c.slice(i * 7, i * 7 + 7), pin: C.pin[i], w: [K.wp[e * 3], K.wp[e * 3 + 1], K.wp[e * 3 + 2], ...K.wq.subarray(e * 4, e * 4 + 4)] };
    }
    C.pin = [1, 1];
    return out;
  }

  build(P, p, A, S) {
    const { way: W, flip, life, jit: j } = S, I = i => (flip ? 1 - i : i);
    const C = this.context(P, W, flip, j), F = this.fit(C, S.style, flip);
    C.F = F;
    const name = this.name, H = A.held;
    const cupAt = H?.kind === 'cup' && H.c && this.kind !== 'car' && (!FIXED.has(name) || /sitHunch|sitDespair|sitTurned/.test(name)) ? I(1) : -1;
    const arms = !BUSY.has(name) || name === 'sitRead';
    const armOf = i => (cupAt < 0 ? W.arms[i] : i === cupAt ? null : PAIRED[W.arms[i]] || W.arms[i]);
    const R = arms ? this.rested(C, F, cupAt, armOf) : null;
    this.carry(C, F, true);
    // captured life
    if (life.c) {
      sample(life.c, life.t, _p, 1, 1, false);
      additive(P.pose, _p, ZERO, SITTING.life * (this.an.eyesShut ? 0.3 : 1), LIFE);
      P.dirty = true;
    }
    const br = Math.sin(this.t * 1.6 + j[0] * 6);
    P.rot(B.chest, br * 0.01); P.shoulders(br * 0.008);
    P.head(noise(this.t * 0.35, 11) * 0.03, noise(this.t * 0.25, 12) * 0.07, 0);

    legs(C, W.legs);
    if (name === 'sitLaugh') this.laugh(P);
    if (name === 'sitHunch' && p.slump) P.spine(clamp(p.slump, 0, 1) * 0.1);
    if (R) for (let i = 0; i < 2; i++) {
      const r = R[i]; if (!r) continue;
      if (r.live) { ARM[r.live](C, i); continue; }
      const b = 7 + i * 4, o = P.pose;
      o.q.set(r.q, b * 4); o.c.set(r.c, i * 7); P.dirty = true; P.held[i] = 1; C.pin[i] = r.pin;
      // hands laid on something stay there while the torso breathes
      if (r.pin) { const K = P.fk(), L = K.limbs[i]; K.ikSwing(o, i, r.w[0], r.w[1], r.w[2], false); K.setWorld(o, L.e, r.w, 3); K.fkLimb(o, L); }
    }
    if (flip) { P.pose.mirror(); P.dirty = true; P.held = [1, 1]; P.aim = [null, null]; }
    this.pin = flip ? [C.pin[1], C.pin[0]] : C.pin;
    if (cupAt >= 0) { this.held = true; this.cup(P, A, p); }
    if (name === 'sitRead') { P.head(0.35, noise(this.t * 0.8, 2) * 0.05); readHold(P, A, 0, -0.22, 0.36); P.look(0); }
    else if (PHONE.has(name)) { P.head(0, 0, 0.12); phoneHold(P, A); }
    else if (name === 'sitThink') P.emote('focus', 0.4);
    else if (name === 'sitBall' || name === 'sitPolish') this.ball(P, p, A);
    else if (name === 'sitHunch') { const k = 1 - A.talk; P.head(0.16 * k + 0.02); P.look(0.8); }
    else if (name === 'sitDespair') P.look(0);
  }

  ball(P, p, A) {
    const a = lap(P, 0, 0.6, -0.5).p, b = lap(P, 1, 0.6, -0.5).p;
    let c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + BALL_R * 0.75, (a[2] + b[2]) / 2];
    const rub = this.name === 'sitPolish' || p.rub;
    if (this.name === 'sitPolish') c = mix(c, P.C(0, -0.3, 0.34), 0.6);
    const d = clearOf(P, c, BALL_R, TRUNK); if (d) c = add(c, d);
    cradle(P, c, { left: rub ? 0 : 1, e: [0.8, -1, -0.4] });
    if (rub) {
      const r = p.ph ?? this.t * 9, n = norm([0.25 + Math.cos(r) * 0.4, 1, Math.sin(r) * 0.4]);
      palm(P, 0, add(c, n, BALL_R), n, [-0.5, 0, 1], { e: [0.8, -0.5, -0.3], g: 'ball', gap: 0.012 });
      P.head(0.3); P.look(0.2);
    }
    this.pin = [1, 1];
  }

  laugh(P) {
    const L = bank(this.an.sex, 'do.laugh'), c = L[0];
    if (c) {
      // back and forth through the take, so that it never jumps
      const u = (this.t * 0.8) % (c.dur * 2), t = u < c.dur ? u : c.dur * 2 - u;
      sample(c, t, _p, 1, 1, false); sway(P.pose, _p, meanPose(c), 0.45, 0.5, 0.2); P.dirty = true;
    }
    chuckle(P, this.t, 1.2); P.emote('laugh', 0.9).look(0.5);
  }

  /** Rests a drink on the table or the thigh. */
  cup(P, A, p = {}) {
    const h = heldAs(A, 'cup'), T = this.table, low = h.L ? h.L - h.top : 0.05, K = skinOf(P), s = shoulder(P, 1);
    let at, e = [-0.7, -0.8, -0.4], f;
    if (T) {
      const hunch = this.name === 'sitHunch';
      at = this.spot(P, hunch ? -0.08 : -0.14, T.z + (hunch ? 0.14 : 0.13));
      if (T.edge && this.kind === 'seat') {
        // well onto the top, clear of its corners
        const w = Math.min(0.12, (T.x1 - T.x0) / 2); at[0] = clamp(at[0], T.x0 + w, T.x1 - w); at[2] = Math.max(at[2], edgeAt(T, at[0]) + 0.12);
      }
      if (p.stir) { at[0] += Math.cos(p.swirl || 0) * 0.025; at[2] += Math.sin(p.swirl || 0) * 0.025; }
      at[1] = T.y + low + 0.003;
      // the forearm lies back from the glass toward the edge
      // reaching across to a table off to the left, the elbow comes in
      const across = clamp((at[0] - s[0] - 0.02) / 0.15, 0, 1);
      const el = elbowOn(P, 1, T.y + K.elbow, [lerp(-0.8, -0.15, across), lerp(0.6, 1, across)]); e = poleTo(P, 1, at, el);
      f = norm([at[0] - el[0], 0, at[2] - el[2] + 0.05]);
    } else {
      const q = lap(P, 1, 0.62, -0.15);
      at = [q.p[0] + 0.01, Math.min(q.p[1], this.env.h + 0.26) + low, q.p[2]];
      const d = clearOf(P, at, 0.07, TRUNK); if (d) at = add(at, d);
    }
    // lift it a little with the talk
    const act = this.an.act, k = this.name === 'sitHunch' ? 0 : act.w * clamp(act.amp, 0, 1.2);
    if (k > 0.01) { at[1] += (T ? 0.03 : 0.05) * k - act.pulse[0] * 0.3; at[2] += 0.02 * k; at[0] -= 0.02 * k; }
    // never further than the arm goes
    const max = P.armLen + 0.04, dd = dist(s, at);
    if (dd > max) { const flat = Math.hypot(at[0] - s[0], at[2] - s[2]), r = Math.sqrt(Math.max(0.01, max * max - (at[1] - s[1]) ** 2)); if (flat > r) { at[0] = s[0] + (at[0] - s[0]) * r / flat; at[2] = s[2] + (at[2] - s[2]) * r / flat; } }
    cupHold(P, A, at, { e, f });
    this.pin[1] = 1;
  }
  /** A place on the table clear of whatever stands there. */
  spot(P, x, z) {
    const T = this.table;
    if (T.edge) {
      // onto the top itself, keeping the same way in from its edge
      const dz = z - T.z, w = Math.min(0.07, (T.x1 - T.x0) / 2);
      x = clamp(x + (T.x0 > -0.3 || T.x1 < 0.3 ? clamp((Math.max(T.x0, -0.6) + Math.min(T.x1, 0.6)) / 2, -0.3, 0.3) * 0.45 : 0), T.x0 + w, T.x1 - w);
      z = edgeAt(T, x) + dz;
    }
    for (const q of this.env.things) {
      if (Math.abs(q[1] - this.table.y) > 0.1) continue;
      const dx = x - q[0], dz = z - q[2];
      if (Math.abs(dx) < 0.13 && Math.abs(dz) < 0.13) { if (z - 0.1 > this.table.z + 0.04 && dz < 0) z = Math.max(this.table.z + 0.05, q[2] - 0.13); else x = q[0] + (x < 0 ? -0.14 : 0.14) * (Math.abs(q[0]) < 0.2 ? 1 : -1); }
    }
    if (T.edge) { const w = Math.min(0.07, (T.x1 - T.x0) / 2); x = clamp(x, T.x0 + w, T.x1 - w); z = Math.max(z, edgeAt(T, x) + 0.04); }
    return [x, this.table.y, z];
  }
}
const BACKS = [['spine', 0.5], ['chest', 0.6], ['upperChest', 0.3], ['upperChest', 0.6]];
// a curved back is felt for along its whole length
const BACKS2 = [['spine', 0.5], ['spine', 1], ['chest', 0.3], ['chest', 0.6], ['chest', 1], ['upperChest', 0.15], ['upperChest', 0.3], ['upperChest', 0.45], ['upperChest', 0.6]];
const ZERO = new Pose(), LIFE = Float32Array.from({ length: 22 }, (_, i) => ((i >= 1 && i <= 6) || i === 10 ? 1 : 0));
const ARMS_ONLY = Float32Array.from({ length: 22 }, (_, i) => (i >= 6 && i < 14 ? 1 : 0));
const LIVE = new Set(['w10', 'w12', 'brow']);
const PAIRED = { fold: 'lap', clasp: 'lap', stack: 'fore', lace: 'fore', steeple: 'rest', between: 'lap2' };

/** Finds a steering wheel ahead of the driver among the triangles there: its centre, radius and tilt. */
export function findWheel(T, h) {
  // the nearest point of the rim, low and in the middle
  let lo = null;
  for (let i = 0; i < T.length; i += 3) {
    const x = T[i], y = T[i + 1], z = T[i + 2];
    if (Math.abs(x) < 0.06 && z > 0.22 && z < 0.6 && y > h + 0.08 && y < h + 0.45 && (!lo || z < lo[1])) lo = [y, z];
  }
  if (!lo) return null;
  // try each plausible wheel resting on that point and keep the one most vertices lie on
  const V = [];
  for (let i = 0; i < T.length; i += 3) { const x = T[i], y = T[i + 1], z = T[i + 2]; if (x > 0.08 && x < 0.26 && z > lo[1] - 0.02 && z < lo[1] + 0.45 && y > lo[0] - 0.03 && y < lo[0] + 0.5) V.push(x, y, z); }
  let best = null, bs = 0;
  for (const r of [0.17, 0.185, 0.2, 0.215]) for (let tilt = 0.2; tilt <= 1.0; tilt += 0.05) {
    const c = Math.cos(tilt), s = Math.sin(tilt), cy = lo[0] + r * c, cz = lo[1] + 0.012 + r * s;
    let n = 0, top = 0;
    for (let i = 0; i < V.length; i += 3) {
      const dy = V[i + 1] - cy, dz = V[i + 2] - cz, v = dy * c + dz * s, w = dz * c - dy * s;
      if (Math.abs(w) < 0.025 && Math.abs(Math.hypot(V[i], v) - r) < 0.025) { n++; if (v > r * 0.4) top++; }
    }
    if (top > 3 && n > bs) { bs = n; best = { y: cy, z: cz, r, tilt }; }
  }
  return bs > 20 ? best : null;
}

// ------------------------------------------------------------ legs
/** Whether a panel runs right across beneath a table. */
const walled = U => U.slice(3, 10).every(u => u < 0.75);
/** Sets a foot down. out, ahead: where the ankle goes. splay: radians the knee falls outward. */
function plant(C, i, out, ahead, splay = 0.3, toes = 0.2, o = {}) {
  const P = C.P, s = sg(i), hp = P.at(i ? B.thighR : B.thighL);
  const lim = Math.max(0.12, C.room[i] - 0.1);
  out = Math.min(out * P.k + P.broad * 0.4, lim);
  const y = C.floor[i] + P.ankle + (o.lift || 0) + (o.rise ? o.rise * 0.7 : 0);
  // feet stay clear of the front of the seat
  let z = Math.min(Math.max(ahead * P.k + (C.F?.fwd ?? 0) * 0.6, C.kind === 'seat' ? C.edge + 0.08 : -9), C.ahead - 0.12);
  let x = s * out + (o.x || 0);
  const U = C.kind === 'seat' && C.T?.under;
  let stop = 9;
  if (U && !walled(U) && U.some(u => u > 0.32 && u < 0.75)) {
    // knees keep clear of whatever stands beneath a table: beside it if there is room, else short of it
    x += C.F.x * 0.7;
    const at = q => { let m = 9; for (let d = -0.06; d <= 0.07; d += 0.06) { const u = U[clamp(Math.round((q + d) * 10) + 6, 0, 12)]; if (u > 0.32) m = Math.min(m, u); } return m; };
    const want = hp[2] + P.thigh * 0.92;
    stop = at(x);
    if (stop < want) for (const d of [-0.08, -0.14, 0.08]) {
      const q = x + d * s; if (q * s < hp[0] * s - 0.06 || q * s > lim) continue;
      if (at(q) >= want) { x = q; stop = at(q); break; }
    }
    if (stop < want) z = Math.max(Math.min(z, stop - 0.08), Math.min(z, C.edge + 0.06));
    stop = Math.min(stop, 2);
  } else if (U) x += C.F.x * 0.7;
  // knees keep some bend
  const max = P.legLen * (C.kind === 'car' ? 0.95 : o.pitch !== undefined ? 0.93 : SITTING.legMax), dy = hp[1] - y, flat = Math.sqrt(Math.max(0.01, max * max - dy * dy)), d = Math.hypot(x - hp[0], z - hp[2]);
  if (d > flat) { x = hp[0] + (x - hp[0]) * flat / d; z = hp[2] + (z - hp[2]) * flat / d; }
  // a raised knee draws the foot in under it
  if (o.rise) { const want = P.thigh * 0.95, dd = Math.hypot(x - hp[0], z - hp[2]); if (dd > want) { x = hp[0] + (x - hp[0]) * want / dd; z = hp[2] + (z - hp[2]) * want / dd; } }
  const ext = clamp((Math.hypot(x - hp[0], z - hp[2]) / P.thigh - 1.1) * 2, 0, 1);
  // the knee heads out along the line to the foot and a little beyond it, held up by the seat
  const sp = splay * clamp((lim - 0.1) / 0.2, 0.3, 1);
  const az = Math.atan2((x - hp[0]) * s, z - hp[2]) + sp * 0.45;
  const rise = (o.rise ?? 0) + (C.W.arc && C.kind === 'seat' ? -0.015 : 0.03) - ext * 0.06;
  let kx = hp[0] + s * Math.sin(az) * P.thigh, kz = hp[2] + Math.cos(az) * P.thigh;
  if (kx * s > lim + 0.02) { kx = s * (lim + 0.02); kz = hp[2] + Math.sqrt(Math.max(0.01, P.thigh ** 2 - (kx - hp[0]) ** 2)); }
  let pole;
  if (stop < 9) {
    // swing the knee out, or in, until it clears
    const v = [x - hp[0], y - hp[1], z - hp[2]], L = Math.hypot(...v), d = v.map(c => c / L);
    const along = (P.thigh ** 2 + L * L - P.shin ** 2) / (2 * L), r = Math.sqrt(Math.max(1e-4, P.thigh ** 2 - along * along));
    const up = norm([-d[0] * d[1], 1 - d[1] * d[1], -d[2] * d[1]]);
    let out = cross(up, d); if (out[0] * s < 0) out = out.map(c => -c);
    const base = clamp(sp, -0.3, 0.8); let best = base, bs = 1e9;
    for (const a of [base, base + 0.2, base + 0.4, base - 0.2, base - 0.4]) {
      const c = Math.cos(a), n = Math.sin(a), k = [0, 1, 2].map(j => hp[j] + d[j] * along + (up[j] * c + out[j] * n) * r);
      let u = 9; for (const e of [-0.05, 0, 0.05]) { const q = U[clamp(Math.round((k[0] + e) * 10) + 6, 0, 12)]; if (q > 0.32) u = Math.min(u, q); }
      const cost = Math.max(0, k[2] + 0.05 - u) * 10 + Math.abs(a - base) * 0.5 + Math.max(0, hp[1] - 0.06 - k[1]) * 5 + (k[0] * s > lim + 0.05 ? 1 : 0);
      if (cost < bs) { bs = cost; best = a; }
    }
    const c = Math.cos(best), n = Math.sin(best);
    pole = [(up[0] * c + out[0] * n) * s, up[1] * c + out[1] * n, up[2] * c + out[2] * n];
  } else if (C.W.arc && C.kind === 'seat') {
    // in a slump the thighs lie level on the seat: swing the knee round the line of the leg to that height
    const v = [x - hp[0], y - hp[1], z - hp[2]], L = Math.hypot(...v), d = v.map(c => c / L);
    const along = (P.thigh ** 2 + L * L - P.shin ** 2) / (2 * L), r = Math.sqrt(Math.max(1e-4, P.thigh ** 2 - along * along));
    const up = norm([-d[0] * d[1], 1 - d[1] * d[1], -d[2] * d[1]]);
    let out = cross(up, d); if (out[0] * s < 0) out = out.map(c => -c);
    const c = clamp((rise - along * d[1]) / (r * up[1] || 1), -1, 1);
    // no further out than asked, nor than there is room for
    const room = clamp((lim + 0.02 - (hp[0] + d[0] * along) * s) / (r * Math.max(0.3, out[0] * s)), 0, 1);
    const sn = Math.min(Math.sqrt(1 - c * c), Math.sin(clamp(sp * 1.5, 0, 1.3)), room), cs = Math.sqrt(1 - sn * sn);
    pole = [(up[0] * cs + out[0] * sn) * s, up[1] * cs + out[1] * sn, up[2] * cs + out[2] * sn];
  } else {
    const kn = [kx, hp[1] + rise, kz], m = [(hp[0] + x) / 2, (hp[1] + y) / 2, (hp[2] + z) / 2];
    pole = [(kn[0] - m[0]) * s, kn[1] - m[1] + (o.rise || 0) * 3, kn[2] - m[2]];
  }
  const heel = o.pitch ?? (o.rise ? o.rise * 5 : -ext * 0.6);
  P.foot(i, x, y + (heel < 0 ? -heel * 0.02 : 0), z, { knee: pole, yaw: o.pitch !== undefined || splay < 0 ? toes : Math.max(toes, az * 0.8), pitch: heel });
}
function legs(C, L) {
  const P = C.P, K = C.K, r = K.thigh;
  if (Array.isArray(L)) {
    const low = C.floor[0] < -0.12;
    L.forEach((l, i) => {
      if (low) { const hp = P.at(i ? B.thighR : B.thighL); P.foot(i, sg(i) * Math.max(0.12, l[0] * 0.8), hp[1] - P.shin * (i ? 1.02 : 0.92), Math.min(hp[2] + P.thigh * (i ? 0.85 : 0.98), C.ahead - 0.1), { knee: [l[2], 0.3, 1], pitch: i ? 0.35 : 0.15, yaw: l[3] }); }
      else plant(C, i, l[0] + C.jit[i] * 0.04, l[1] + C.jit[i + 2] * 0.05, l[2], l[3], C.W.rise ? { rise: C.W.rise } : {});
    });
    return;
  }
  const hl = P.at(B.thighL), hr = P.at(B.thighR);
  // places a leg so that its knee passes through `kn` on the way to the ankle `an`
  const via = (i, hp, kn, an, o) => {
    const d = norm(sub(an, hp)), e = sub(kn, hp), v = add(e, d, -(e[0] * d[0] + e[1] * d[1] + e[2] * d[2])), c = Math.cos(o.turn || 0), n = Math.sin(o.turn || 0);
    P.foot(i, an[0], an[1], an[2], { ...o, knee: [(v[0] * c - v[2] * n) * sg(i), v[1], v[2] * c + v[0] * n] });
  };
  switch (L) {
    case 'four': { // the left ankle across the right knee
      plant(C, 1, 0.1, 0.36, 0.1, 0.15);
      const q = lap(P, 1, 0.8), an = off(q.p, 0.0, K.shin * 0.8, 0.0);
      // the knee swings out and up until both bones fit
      const kn = off(hl, P.thigh * 0.95, 0.04, P.thigh * 0.45);
      via(0, hl, kn, an, { turn: -1.3, yaw: 0, pitch: 0.25, roll: -1.1, toe: 0 });
      C.top = 0; break;
    }
    case 'cross': { // the left knee over the right
      plant(C, 1, 0.05, 0.44, 0.0, 0.1);
      const k = P.at(B.shinR);
      const kn = [k[0] + 0.01, k[1] + r * 1.45, k[2] + 0.01], an = [kn[0] - 0.08, kn[1] - P.shin * 0.9, kn[2] + P.shin * 0.36];
      via(0, hl, kn, an, { turn: -0.25, yaw: 0, pitch: 0.6, toe: 0 });
      C.top = 0; break;
    }
    case 'ankles':
      plant(C, 1, 0.04, 0.64, 0.2, 0.2, { pitch: -0.45 });
      plant(C, 0, -0.02, 0.68, 0.2, 0.1, { lift: K.shin * 1.5, pitch: -0.4 });
      break;
    case 'aside':
      plant(C, 0, 0.18, 0.4, 0.5, 0.5);
      plant(C, 1, 0.0, 0.38, -0.5, -0.3);
      break;
    case 'rung': case 'rung2': {
      const sp = 0.16 * P.k + P.broad * 0.5, two = L === 'rung2';
      P.foot(0, sp * 1.1, hl[1] - P.shin * 0.93, hl[2] + P.thigh * 0.98, { knee: [0.45, 0.3, 1], pitch: 0.1, yaw: 0.25 });
      if (two) P.foot(1, -sp, hr[1] - P.shin * 0.95, hr[2] + P.thigh * 0.95, { knee: [0.35, 0.3, 1], pitch: 0.12, yaw: 0.2 });
      else P.foot(1, -sp * 1.2, hr[1] - P.shin * 1.1, hr[2] + P.thigh * 0.8, { knee: [0.4, 0.2, 1], pitch: 0.4, yaw: 0.25 });
      break;
    }
  }
}

// ------------------------------------------------------------ hands
const top = (C, i) => C.top ?? i;
const axis = (P, i) => norm(sub(P.at(i ? B.shinR : B.shinL), P.at(i ? B.thighR : B.thighL)));
/** A direction along thigh i turned `a` radians inward. */
const inward = (P, i, a) => { const ax = axis(P, i), o = norm(cross(UP, ax)); return add(add([0, 0, 0], ax, Math.cos(a)), o, -Math.sin(a) * sg(i)); };
const elbow = (i, out = 0.7, up = -0.5, fw = -0.5) => [sg(i) * out, up, fw];
// elbows of a slumped sitter hang heavy beside the ribs
const heavy = (C, i, e) => (C.W.arc && C.W.tilt > 0.4 ? [e[0] * 0.65, e[1] - 0.6, e[2]] : e);

/** The furthest along the thigh, up to `u`, that hand i comfortably reaches. */
function reachU(C, i, leg, u, turn = 0, k = 0.95) {
  const P = C.P, s = shoulder(P, i), max = (P.armLen + P.m.palm[0] * 0.5) * k;
  for (let n = 0; n < 9 && u > 0.22; n++) { if (dist(s, lap(P, leg, u, turn).p) <= max) break; u -= 0.08; }
  return u;
}
const THIGHS = ['thighL', 'thighR'];
function onLap(C, i, u, turn, a, o = {}, leg = top(C, i)) {
  const P = C.P, K = C.K, far = reachU(C, i, leg, 0.9, turn);
  u = Math.min(u, far);
  let q = lap(P, leg, u, turn), f = inward(P, leg, a);
  const room = (q, f) => { const wr = add(add(q.p, f, -P.m.palm[0]), q.n, 0.03); return Math.min(K.dist(P, wr, TRUNK) - 0.025, K.dist(P, q.p, TRUNK) - 0.03, K.dist(P, wr, THIGHS) - 0.005); };
  let r = room(q, f);
  if (r < 0) {
    // a belly overhangs the lap: slide out from under it, or round to the side
    for (const [du, dt, ka] of [[0.1, 0, 1], [0.2, 0, 1], [0.3, 0.2, 0.8], [0.45, 0.3, 0.6], [0.2, 0.5, 0.4], [0.45, 0.6, 0.3], [0.1, 0.9, 0.2]]) {
      const nx = lap(P, leg, Math.min(far, u + du), turn + dt), nf = inward(P, leg, a * ka);
      if (C.T && nx.p[2] > C.T.z - 0.02 && nx.p[1] > C.T.y - 0.16) continue;
      const nr = room(nx, nf);
      if (nr > r) { r = nr; q = nx; f = nf; }
      if (r >= 0) break;
    }
    if (r < -0.02) return onBody(C, i, 'hips', 0.75, 0.1, [-1, -0.4], { g: o.g || LIE });
  }
  palm(P, i, q.p, q.n, f, { ...o, e: heavy(C, i, o.e || elbow(i)) });
}
/** A hand on the front of the torso. */
function onBody(C, i, part, u, x, f, o = {}) {
  const P = C.P, q = C.K.front(P, part, u, x * sg(i)); C.pin[i] = 0;
  const b = B[part];
  palm(P, i, q.p, q.n, P.dir(b, f[0] * sg(i), f[1], f[2] || 0), { ...o, e: heavy(C, i, o.e || elbow(i, 1, -0.5, -0.1)) });
}
/** Forearm laid along the thigh, the hand hanging past the knee. */
function along(C, i, o = {}) {
  const P = C.P, K = C.K, s = sg(i), turn = o.turn ?? -0.3, a = o.a ?? 0.45;
  const [l0, l1] = lapLine(P, i, 0.45, 0.85, turn);
  const hit = elbowAlong(P, i, l0, l1), dir = inward(P, i, a);
  const face = norm([-s * 0.8, -0.5, -0.25]);
  if (hit.short <= 0.01) {
    // down onto the knee and over it
    const kn = lap(P, i, 1, turn * 1.3), over = add(add(kn.p, kn.n, foreAt(K, 0.8)), dir, 0.1);
    return prop(P, i, hit.p, over, { droop: o.droop ?? 0.7, p: face, g: o.g || LIMP });
  }
  // the elbow falls short: the middle of the forearm bears on the knee
  const kn = lap(P, i, 0.86, turn), head = add(dir, UP, -0.3), share = o.share ?? 0.5;
  let R = bearOn(P, i, add(kn.p, kn.n, K.fore), head, share, 0.75);
  R = bearOn(P, i, add(kn.p, kn.n, foreAt(K, R.share)), head, share, 0.75);
  // the hand falls only as far as it has cleared the knee
  prop(P, i, R.el, R.w, { droop: (o.droop ?? 0.7) * clamp((0.9 - R.share) * 3, 0.3, 1), p: face, g: o.g || LIMP });
}

/** A hand on the crossed shin, as near `u` as it reaches. */
function onShin(C, i, u, alt, dir, f) {
  const P = C.P, s = shoulder(P, i), max = P.armLen + P.m.palm[0] * 0.3;
  let q = C.K.on(P, shinOf(0), u, dir);
  for (let n = 1; n <= 6 && dist(s, q.p) > max; n++) q = C.K.on(P, shinOf(0), lerp(u, alt, n / 6), dir);
  if (dist(s, q.p) > max + 0.02) return i ? onBody(C, i, 'spine', 0.4, 0.05, [-1, -0.3], { g: LIE }) : onLap(C, i, 0.8, 0, 0.3, { g: DRAPE }, 0);
  palm(P, i, q.p, q.n, f, { e: elbow(i, 0.8, -0.5, -0.3), g: DRAPE, gap: 0.005 });
}

// on a table
const onT = (C, i, x, dz) => {
  const fl = C.S.curFlip ? -1 : 1, q = C.S.spot(C.P, sg(i) * x * fl, C.T.z + dz), T = C.S.table;
  // beside a glass that had to come across onto a table off to the left
  if (C.cup && T.edge && T.x0 > -0.2) { q[0] = Math.max(q[0], Math.min(T.x0 + 0.3, T.x1 - 0.07)); q[2] = edgeAt(T, q[0]) + dz; }
  return [q[0] * fl, C.T.y, q[2]];
};
/** Brings a point on a level surface within reach, sliding along it. */
function reachIn(C, i, to, k = 1) {
  const P = C.P, sh = shoulder(P, i), max = (P.armLen + 0.04) * k, dy = to[1] - sh[1], dx = to[0] - sh[0], dz = to[2] - sh[2];
  const flat = Math.hypot(dx, dz), room = Math.sqrt(Math.max(0.01, max * max - dy * dy));
  if (flat <= room) return to;
  const x = sh[0] + dx / flat * room;
  return [x, to[1], Math.max(C.T ? edgeAt(C.T, x) + 0.04 : -9, sh[2] + dz / flat * room)];
}
/** Forearm lying on the table from an elbow near its edge toward `to`. */
function foreOn(C, i, to, o = {}) {
  const P = C.P, K = C.K, s = sg(i), sh = shoulder(P, i), T = C.T.edge ? { y: C.T.y, z: edgeAt(C.T, lerp(sh[0], to[0], 0.6)) } : C.T, ey = T.y + K.elbow * 0.85 + (o.lift || 0);
  const wy = T.y + Math.max(K.wrist, -P.m.palm[1] + 0.004) + (o.lift || 0) + (o.up || 0);
  let el = elbowOn(P, i, ey, [s * (o.out ?? 0.7), 0.7]);
  const w = [to[0], wy, to[2]];
  if (el[2] < T.z - 0.02) el = elbowOn(P, i, ey, [s * 0.4, 1]);
  const L = P.S.limbs[i];
  if ((sh[1] - ey > L.la * 1.02 || el[2] < T.z - 0.06) && !o.f) {
    // the elbow stops short of the edge: the forearm crosses it and the wrist comes down beyond
    const bear = [lerp(sh[0], to[0], 0.3) + s * 0.05, ey, T.z + 0.02];
    const from = [sh[0] + s * 0.08, sh[1] - L.la, sh[2] + 0.05];
    const run = norm([to[0] - bear[0], (wy - ey) * 3, Math.max(0.08, to[2] - bear[2])]);
    let wr = add(bear, run, L.lb * 0.55); wr[1] = wy;
    wr = reachIn(C, i, wr, 0.92);
    if (dist(sh, wr) < P.armLen) return P.hand(i, wr, { f: norm([run[0], 0.0, run[2]]), p: o.p || [-s * (o.roll ?? 0.4), -1, 0], e: poleTo(P, i, wr, mix(from, add(bear, run, -L.lb * 0.45), 0.7)), g: o.g || 'relaxed', wrist: true, soft: 0.01 });
  }
  if (sh[1] - ey > L.la * 1.05 || el[2] < T.z - 0.1) {
    // too far to prop the elbow: rest the wrist on the edge
    const q = reachIn(C, i, [to[0], T.y, Math.min(to[2], T.z + 0.1)]);
    return palm(P, i, q, UP, [-s * 0.4, 0, 1], { e: elbow(i, 0.8, -0.6, -0.2), g: o.g || LIE, tilt: o.tilt || 0, gap: o.lift || 0 });
  }
  const d = norm(sub(w, el)), f = norm([d[0], 0.02, d[2]]);
  prop(P, i, el, w, { f: o.f || f, p: o.p || [-s * (o.roll ?? 0.4), -1, 0], g: o.g || 'relaxed' });
}

const ARM = {
  lap: (C, i) => onLap(C, i, 0.62, 0.1, 0.35),
  lap2: (C, i) => onLap(C, i, 0.5, -0.2, 0.7, { g: 'relaxed', tilt: 0.3 }),
  // loose in the hollow of the lap, half turned over
  lapLow: (C, i) => onLap(C, i, 0.42, -0.45, 0.75, { g: LIMP, tilt: 0.7, e: elbow(i, 1, -0.4, -0.3) }),
  knee: (C, i) => { // cupped over the kneecap, or as near it as the arm goes
    const P = C.P, u = reachU(C, i, i, 0.95, 0.1, 0.97), ax = axis(P, i);
    if (u < 0.9) return onLap(C, i, u, 0.15, 0.25, { e: elbow(i, 1, -0.4, -0.3), g: DRAPE });
    const q = lap(P, i, 0.95, 0.1), n = norm(add(q.n, ax, 0.45));
    palm(P, i, add(q.p, ax, 0.015), n, ax, { e: elbow(i, 1, -0.3, -0.3), g: DRAPE, gap: 0.004 });
  },
  knee2: (C, i) => onLap(C, i, 0.82, 0.0, 0.45, { e: elbow(i, 1, -0.4, -0.3), g: 'relaxed' }),
  hang: (C, i) => along(C, i),
  hang2: (C, i) => along(C, i, { a: 0.7, turn: -0.4, droop: 0.5, share: 0.6 }),
  between: (C, i) => {
    const P = C.P, a = lap(P, 0, 0.85, -0.6).p, b = lap(P, 1, 0.85, -0.6).p, k = mix(a, b, 0.5);
    P.hand(i, off(k, sg(i) * 0.022, 0.0, 0.02), { f: [0, -0.6, 0.8], p: [-sg(i), 0, 0], e: elbow(i, 0.8, -0.4, -0.3), g: 'relaxed' });
  },
  clasp: (C, i) => {
    const P = C.P, k = mix(lap(P, 0, 0.6, -0.5).p, lap(P, 1, 0.6, -0.5).p, 0.5), s = sg(i);
    let at = [k[0] + s * 0.025, k[1] + 0.03 + i * 0.012, k[2] + i * 0.015];
    const d = clearOf(P, at, 0.05, TRUNK); if (d) at = add(at, d);
    P.hand(i, at, { f: [-s, -0.2, 0.5], p: [-s * 0.4, -1, -0.3], e: elbow(i, 0.8, -0.5, -0.4), g: LACED });
  },
  belly: (C, i) => onBody(C, i, 'spine', 0.4, 0.04, [-1, -0.3], { g: LIE }),
  rest: (C, i) => {
    const P = C.P, R = C.rest[i], K = C.K, s = sg(i);
    if (R) {
      const sh = shoulder(P, i), x = s * Math.min(R.x, Math.abs(sh[0]) + 0.2), z1 = R.z1 ?? 0.22, z0 = R.z0 ?? -0.2, ey = R.y + K.elbow * 0.85;
      const hit = elbowAlong(P, i, [x, ey, Math.max(z0, sh[2] - 0.05)], [x, ey, z1]);
      if (R.x - Math.abs(sh[0]) > 0.22) return onLap(C, i, 0.55, 0.4, 0.25, { e: elbow(i, 1, -0.4, -0.4), g: 'relaxed' });
      if (hit.short < 0.03 && hit.p[2] < z1 - 0.08) {
        const end = Math.min(hit.p[2] + P.S.limbs[i].lb, z1 + 0.02), over = hit.p[2] + P.S.limbs[i].lb - z1;
        const to = [x - s * (over > 0.05 ? 0.08 : 0.01), R.y + K.wrist, end + 0.1];
        return prop(P, i, hit.p, to, { droop: over > -0.02 ? 0.6 : 0.1, p: [-s * 0.3, -1, 0], g: over > -0.02 ? LIMP : 'relaxed' });
      }
      const q = [x, R.y, clamp(sh[2] + 0.25, z0 + 0.05, z1 - 0.03)];
      if (dist(sh, q) < P.armLen + 0.05) return palm(P, i, q, UP, [0, 0, 1], { e: elbow(i, 0.6, -0.5, -0.8), g: 'relaxed' });
    }
    // without an armrest the hand lies on the outside of the thigh, elbow out
    return onLap(C, i, 0.55, 0.5, 0.25, { e: elbow(i, 1.2, -0.3, -0.4), g: 'relaxed' });
  },
  stick: (C, i) => { const R = C.rest[i]; C.P.reachTo(i, [sg(i) * R.x, R.y + 0.08, 0.22], { f: [-0.2, -0.1, 1], p: [-0.5, -1, 0], e: [0.5, -0.6, -0.8], g: 'loose' }); },
  drape: (C, i) => { // the arm laid along the top of the backrest
    const P = C.P, K = C.K, s = sg(i), sh = shoulder(P, i), L = P.S.limbs[i];
    const y = C.h + C.backTop + K.upper * 0.6, z = C.back - C.rake * (C.backTop - 0.22) - Math.min(C.deep, 0.2) * 0.4;
    const dy = y - sh[1], dz = z - sh[2], r = Math.sqrt(Math.max(0.01, L.la * L.la - dy * dy - dz * dz));
    const el = [sh[0] + s * r, y, z];
    // the forearm comes forward off the top and the hand hangs loose
    prop(P, i, el, off(el, s * 0.16, -0.1, 0.2), { droop: 0.9, p: [-s * 0.5, -0.6, -0.6], g: LIMP });
  },
  ankle: (C, i) => onShin(C, i, 0.7, 0.2, [0.1, 1, -0.4], [-0.3, 0, 1]),
  over: (C, i) => onLap(C, i, 0.85, 0, 0.6, { g: DRAPE }),
  // the other hand, beside crossed legs
  shin: (C, i) => (C.rest[i] ? ARM.rest(C, i) : onShin(C, i, 0.92, 0.6, [-0.2, 1, -0.4], [0.3, 0, 1])),
  over2: (C, i) => (C.rest[i] ? ARM.rest(C, i) : onLap(C, i, 0.7, 0, -0.5, { g: 'relaxed' })),
  fold: (C, i) => { C.pin[i] = 0; foldArm(C.P, i); },
  chin: (C, i) => { C.pin[i] = 0; C.P.touch(i, 'chin', [0.0, -0.03, 0.03], { f: [-0.3, 1, -0.2], p: [0, 0.3, -1], e: [0.2, -1, 0.5], g: 'loose' }); },
  steeple: (C, i) => { const P = C.P; C.pin[i] = 0; P.arm(i, [0.03, -0.24, 0.3], { f: [-0.4, 0.7, 0.6], p: [-1, -0.2, 0], e: [1, -0.6, -0.2], g: 'flat' }); },
  // on a table
  fore: (C, i) => foreOn(C, i, onT(C, i, 0.1, 0.2), { g: [0.28, 0.2, 0.27, 0.35, 0.42, 0.18, 0.3], up: 0.006 }),
  fore2: (C, i) => foreOn(C, i, onT(C, i, 0.07, 0.13), { roll: 1.2, g: LIMP, up: 0.01 }),
  edge: (C, i) => palm(C.P, i, reachIn(C, i, onT(C, i, 0.16, 0.08)), UP, [-sg(i) * 0.3, 0, 1], { e: elbow(i, 0.6, -0.8, -0.4), g: 'relaxed', tilt: 0.2 }),
  stack: (C, i) => foreOn(C, i, onT(C, i, -0.12, i ? 0.15 : 0.1), { out: 1.2, lift: i ? C.K.fore * 1.5 : 0, roll: 0.3, g: 'relaxed' }),
  lace: (C, i) => {
    const s = sg(i), q = onT(C, i, 0.05, 0.16);
    foreOn(C, i, q, { out: 0.9, up: 0.03, f: [-s * 0.8, 0.15, 0.6], p: [-s, -0.3, -0.4], g: LACED });
  },
  fist: (C, i) => foreOn(C, i, onT(C, i, 0.15, 0.14 + i * 0.03), { out: 0.6, up: 0.02, p: [-sg(i), -0.2, 0], g: 'fist' }),
  brow: (C, i) => { // head in hand, elbow on the counter
    const P = C.P, s = sg(i), el = elbowOn(P, i, C.T.y + C.K.elbow, [s * 0.2, 1]);
    P.spine(0.12); P.head(0.45, 0, -0.08 * s);
    const to = P.F('brow', s * 0.015, -0.01, 0.012);
    P.hand(i, to, { f: P.dir(B.head, -s * 0.6, 1, -0.1), p: P.dir(B.head, 0, 0, -1), e: poleTo(P, i, to, el), g: LIE, soft: 0.005 });
  },
  // on the wheel
  w10: (C, i) => wheel(C, i, 0.45),
  w12: (C, i) => wheel(C, i, 1.35),
};
function wheel(C, i, a) {
  const P = C.P, S = C.S, W = S.env.wheel || { y: C.h + 0.5, z: 0.42 + P.deep * 0.5, r: 0.18, tilt: 0.42 };
  const st = S.steer || 0, fl = S.curFlip ? -1 : 1, s = sg(i);
  // angle round the rim from the side toward the top
  const th = a - st * s * fl * 0.8, u = Math.cos(th) * W.r * s, v = Math.sin(th) * W.r, ct = Math.cos(W.tilt), sn = Math.sin(W.tilt);
  const at = [u, W.y + v * ct, W.z + v * sn];
  // fingers wrap over the rim, palm toward the hub
  const inn = [-Math.cos(th) * s, -Math.sin(th) * ct, -Math.sin(th) * sn];
  const fwd = [0, -sn, ct];
  P.hand(i, off(at, inn[0] * 0.015, inn[1] * 0.015, -0.015), { f: [inn[0] * 0.6 + fwd[0] * 0.8, inn[1] * 0.6 + 0.5, fwd[2] * 0.8 + inn[2] * 0.6], p: [inn[0] * 0.7, inn[1] * 0.7 - 0.2, inn[2] * 0.7 + 0.7], e: [s * 0.6, -1, -0.2], g: 'grip' });
}
