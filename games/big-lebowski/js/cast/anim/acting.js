// The body in conversation. Reads what a person is saying or hearing (core/speech.js) and plays captured
// performances to suit: a phrase chosen for each line, timed so that its strokes land on stressed words,
// listening and reacting in between, and small business when nothing is said.
import { ENERGY } from '../../core/speech.js';
import { Pose, CH } from './skeleton.js';
import { clamp, lerp, damp, smooth, spring, wobble, wrap, qeuler, qid, qlog, qexp, qrot, qaxis } from './math.js';
import { bank, sample, extra, meanPose } from './clips.js';
import { sway, graft, turnChain } from './blend.js';
import { readLine, styleOf, HEAR, STYLES } from './styles.js';
import { actOf } from './manner.js';
import { NONE } from './rooms.js';
import { measure, fuss, handOf, SPACES, reshape, pivot, ease, talkFingers, STROKES, stroke, strokeAt, pickBeats } from './shape.js';

export const ACT = {
  inSec: 0.4, outSec: 0.7, swapSec: 0.5, bedSec: 0.9,
  leadSec: 0.08,          // a stroke lands this long before the stressed syllable
  warpMin: 0.7, warpMax: 1.4,
  holdSec: 0.5,           // a gesture lingers this long after the line
  torso: 0.8, head: 0.7, maxSwayRad: 0.22, maxHeadRad: 0.2,
  turnShare: 0.4, turnMaxRad: 0.42, // share of a look the torso takes, and the most it turns
  neckEasyRad: 0.6,       // beyond this the torso takes up all the rest it can
  turnSec: 0.25, turnHoldSec: 3, hipShare: 0.2,
  fidgetEverySec: 16, reactChance: 0.55,
  aimShare: 0.5, aimMaxRad: 0.6,   // how far gestures turn toward the listener
  raiseM: 0.14,           // how far emphatic strokes rise when standing
  carry: 0.45,            // how much of a phrase's carriage a standing torso takes on
  armInPerSec: 3.2, armOutPerSec: 2.4,
  armAheadSec: 0.3,       // a hand sets off this long before its gesture
  armLingerSec: 0.5,      // and waits this long before dropping, longer in strong delivery
};

export function hash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Phrases lately used by anyone, so that two people in a scene do not make the same gesture.
const recent = []; let recentOf = null;
const remember = c => { recent.push(c); if (recent.length > 24) recent.shift(); };
/** Forgets what was played in the scene before. */
export function fresh(scene) { if (scene !== recentOf) { recentOf = scene; recent.length = 0; } }
export const ready = sex => bank(sex, 'talk.calm').length > 0;

const _q = new Float64Array(4), _q2 = new Float64Array(4), _v = new Float64Array(3), _p = new Pose(), _r = new Pose();
const first = c => { if (!c.first) { c.first = sample(c, 0, new Pose(), 1); } return c.first; };
const firstM = c => (c.firstM ||= first(c).clone().mirror());

/** One clip in play. */
export class Track {
  constructor() { this.c = null; this.t = 0; this.rate = 1; this.flip = false; this.pose = new Pose(); this.k = [0, 0]; this.w = 0; this.amp = 1; }
  start(c, t = 0, flip = false, rate = 1) { this.c = c; this.t = t; this.flip = flip; this.rate = rate; this.age = 0; return this; }
  read(hip, ref = 'mean') {
    const c = this.c; sample(c, this.t, this.pose, hip);
    let a = extra(c, this.t, 0), b = extra(c, this.t, 1);
    this.ref = ref === 'mean' ? meanPose(c) : first(c);
    if (this.flip) { this.pose.mirror(); [a, b] = [b, a]; this.ref = ref === 'mean' ? (c.meanM ||= this.ref.clone().mirror()) : firstM(c); }
    this.k[0] = a; this.k[1] = b; return this.pose;
  }
  get over() { return !this.c || (!this.c.loop && this.t >= this.c.dur); }
}

/** The start within a phrase whose next `len` seconds are as busy as `fill`, and how busy they are. */
function stretch(c, len, fill) {
  const a = c.a; if (!a) return [0, 0.6];
  const n = a.length, k = Math.max(2, Math.min(n, Math.round(len * 4)));
  let sum = 0; for (let i = 0; i < k; i++) sum += a.charCodeAt(i) - 48;
  let best = 0, bv = sum / k / 10, be = Math.abs(bv - fill);
  for (let i = 1; i + k <= n; i++) {
    sum += a.charCodeAt(i + k - 1) - a.charCodeAt(i - 1);
    const v = sum / k / 10, e = Math.abs(v - fill) + i * 0.01; if (e < be) { be = e; best = i; bv = v; }
  }
  return [best * c.dur / n, bv];
}
/** The quick heave of the shoulders in laughter. */
export function chuckle(P, t, k) {
  const u = Math.max(0, Math.sin(t * 27)) * (0.6 + 0.4 * Math.sin(t * 2.3));
  P.shoulders(0.07 * u * k, 0.03 * k); P.rot(2, 0.025 * u * k); P.rot(5, 0.03 * u * k);
}
const EMPHATIC = /angry|irked|firm|proud|lively|frantic|plead/;
const MILD = /calm|warm|easy|cool|firm|doubt|proud/;
const spaces = {};
function blendSpace(a, b) {
  const k = a + b; if (spaces[k]) return spaces[k];
  const A = SPACES[a], Bq = SPACES[b];
  return (spaces[k] = { at: A.at.map((v, j) => (v + Bq.at[j]) / 2), pull: Math.max(A.pull, Bq.pull), size: Math.min(A.size, Bq.size), wide: Math.min(A.wide, Bq.wide), high: Math.min(A.high, Bq.high), low: Math.max(A.low, Bq.low) });
}
const CARRY = Float32Array.from({ length: 22 }, (_, i) => (i >= 1 && i <= 5 ? 1 : i === 6 || i === 10 ? 0.5 : 0));
const ARMS = Float32Array.from({ length: 22 }, (_, i) => (i >= 6 && i < 14 ? 1 : 0));
const QUIET = /calm|warm|easy|cool|cold|low|flat|hush/;

export class Acting {
  constructor(an) {
    this.an = an; this.me = actOf(an.role);
    this.voice = new Track(); this.prev = new Track(); this.bed = new Track(); this.bedPrev = new Track(); this.acc = new Track();
    this.mix = 1; this.bedMix = 1; this.w = 0; this.u = 0; this.accW = 0;
    this.n = -1; this.state = 'idle'; this.line = null; this.R = null; this.since = 0; this.quiet = 9; this.heard = null;
    this.att = new Float64Array(12); // lean, chin, tilt, sh, turn, ready (value, velocity)
    this.pulse = new Float64Array(8); // nod, shake, jolt, breath
    this.nodT = -1; this.nodK = 0; this.nodKind = 0; this.plan = null;
    this.mine = []; this.fake = null; this.fakeT = 0; this.arm = [0, 0]; this.arm2 = [0, 0]; this.armOn = [false, false]; this.armIdle = [0, 0]; this.restEl = [[0, 0, 0], [0, 0, 0]]; this.clock = 0; this.solo = false; this.armPose = new Pose();
    this.out = new Pose(); this.later = qid(new Float64Array(4)); this.room = NONE; this.busy = [false, false]; this.bi = 0; this.lastBeat = -9; this.amp = 0;
    this.seed(an.seed * 7919 + hash(an.role));
  }
  seed(s) {
    this.rand = rng(s); this.id = s; this.side = this.rand() < 0.5 ? 0 : 1; this.tempo = 0.93 + this.rand() * 0.14;
    this.restless = this.rand() < 0.35; this.fidgetIn = 3 + this.rand() * ACT.fidgetEverySec;
    this.bed.c = this.bedPrev.c = null; this.bedKey = null; this.age = 0; this.face = 0; this.faced = 9;
  }
  pick(key, avoid) {
    const L = bank(this.an.sex, key); if (!L.length) return null;
    let c = L[Math.floor(this.rand() * L.length)];
    if (L.length > 1 && (c === avoid || recent.includes(c))) c = L[(L.indexOf(c) + 1 + Math.floor(this.rand() * (L.length - 1))) % L.length];
    return c;
  }

  // ------------------------------------------------------------ choosing
  choose(line, R, t, room, busy) {
    const an = this.an, me = this.me, left = clamp((line.dur || 3) - t, 0.8, 6);
    const mild = MILD.test(R.name);
    let groups = R.S.use.slice();
    if (mild && me.use.length && !(me.space === 'forth' && /easy|cool/.test(R.name))) groups = [...me.use.slice(0, R.name === 'calm' ? 2 : 1), ...groups];
    else if (me.space === 'loose' && /irked|sly/.test(R.name)) groups = [...me.use.slice(0, 1), ...groups.slice(R.name === 'irked' ? 1 : 0)];
    // a person's own habits colour the lines that leave room for them
    const own = me.space === 'forth' ? /calm|warm|firm|proud|irked|doubt/.test(R.name) : me.space === 'loose' ? /calm|warm|easy|cool|low|doubt|mirth|sly|irked/.test(R.name) : MILD.test(R.name);
    // one hand or two, and whether strokes ride on the beats
    const again = this.w > 0.05 && this.leadOf === line;
    const one = room.one || room.hot || busy[0] || busy[1] || !room.arms[0] || !room.arms[1] || (again ? this.solo : this.rand() > (R.S.both ?? 0.3) * me.both);
    let hit = null;
    if (one && !room.hot) {
      const list = own && me.hit ? me.hit : R.S.hit, ch = Math.max(R.S.hits || 0, own ? me.hits || 0 : 0) + (me.space === 'forth' && R.S.hit ? 0.2 : 0);
      if (R.hit && this.rand() < 0.8) hit = R.hit; else if (list && this.rand() < ch) hit = list[Math.floor(this.rand() * list.length)];
    }
    const space = (own && me.space) || R.S.space || null;
    if (room.seat && mild && !space && this.rand() < 0.2) groups.unshift('seated');
    const yaw = an.lookW > 0.3 ? an.lookYaw : room.pal || 0, amp = clamp(R.amp * me.amp, 0.3, 1.3);
    const want = 0.3 + (line.energy ?? 0.45) * 0.85 * clamp(amp, 0.6, 1.2), fill = clamp(0.25 + amp * 0.5, 0.4, 0.85);
    // the hand that should do the work
    let hand = me.hand ?? -1;
    const forced = busy[0] !== busy[1] || !room.arms[0] !== !room.arms[1] || !!(again && one);
    if (busy[1] && !busy[0]) hand = 0; else if (busy[0] && !busy[1]) hand = 1;
    else if (room.arms[0] && !room.arms[1]) hand = 0; else if (room.arms[1] && !room.arms[0]) hand = 1;
    else if (again) hand = this.lead;
    else if (Math.abs(yaw) > 0.5 && (hand < 0 || room.seat || this.rand() < 0.6)) hand = yaw > 0 ? 0 : 1;
    else if (room.busy && room.busy[0] !== room.busy[1]) hand = room.busy[0] ? 1 : 0;
    const wide = room.wide ?? (room.seat ? 0.5 : 0.75);
    let best = null, score = -1e9, flip = false, at = 0;
    const seen = new Set();
    groups.forEach((g, gi) => {
      if (seen.has(g)) return; seen.add(g);
      for (const c of bank(an.sex, 'talk.' + g)) {
        let s = -gi * 0.4 - Math.abs(Math.log((c.e + 0.1) / (want + 0.1))) * 1.1 + this.rand() * 0.9;
        if (c.dur < left) s -= (left - c.dur) * 0.2;
        if (this.mine.includes(c)) s -= 3; else if (recent.includes(c)) s -= 1.5;
        // the stretch of the phrase that keeps the hands about as busy as the line asks
        const [o, v] = stretch(c, left, fill);
        s -= Math.abs(v - fill) * 2.5;
        if (c.s) { s -= Math.max(0, c.s[0] - wide) * 6; if (room.seat && amp < 1) s -= Math.max(0, c.s[1] - 0.05) * 5; }
        const lead = c.k[1] > c.k[0] ? 1 : 0, lop = Math.abs(c.k[1] - c.k[0]), G = measure(c), gh = G.hand[lead];
        // phrases made with one hand suit one-handed talk, and narrow forward ones suit narrow spaces
        s += one ? -G.both * 1.2 : G.both * 0.8;
        if (gh) {
          if (space === 'forth') s += (gh.m[2] - 0.25) * 5 - Math.max(0, gh.wide - 0.12) * 6;
          else if (space === 'loose') s -= Math.max(0, gh.wide - 0.12) * 6 + Math.max(0, gh.m[1] + 0.2) * 5;
          else if (room.seat) s -= Math.max(0, gh.wide - 0.18) * 5;
          if (c.k[lead] < 0.4) s -= 0.8;
        } else s -= 1;
        let f = this.rand() < 0.3;
        if (hand >= 0 && (lop > 0.15 || forced || one)) { f = lead !== hand; s += lop * (forced ? 1.5 : 0.4); }
        if (s > score) { score = s; best = c; flip = f; at = o; }
      }
    });
    return best && { c: best, flip, at, one: !!one, hit, space };
  }

  /** Starts a phrase for the line, placed so that an early stroke meets an early beat. */
  begin(line, t, room, busy) {
    const R = this.R, ch = this.choose(line, R, t, room, busy); if (!ch) return false;
    const { c, flip, at } = ch, pace = this.me.pace * this.tempo * (0.94 + 0.12 * (line.energy ?? 0.45));
    let t0 = at;
    const beats = (line.beats || []).filter(b => b > t + 0.15), st = c.b || [];
    const slack = Math.max(0, c.dur - ((line.dur || 3) - t) * pace);
    if (beats.length && st.length) {
      let err = 1e9;
      for (const b of beats.slice(0, 3)) for (const s of st) {
        const o = s - (b - ACT.leadSec - t) * pace;
        if (o < at - 0.4 || o < -0.1 || o > Math.max(Math.min(slack, at + 0.6), at + 0.3) || s - o < 0.2) continue;
        const e = Math.abs(o - at) + (b - t) * 0.3; if (e < err) { err = e; t0 = Math.max(0, o); }
      }
    }
    this.swap(c, t0, flip, pace);
    const V = this.voice; V.space = ch.space; V.hit = null; V.bouts = null;
    this.solo = ch.one;
    // economical talkers gesture in bouts and rest the hand between
    const duty = (ch.space === 'loose' ? 0.55 : 1) * (this.me.duty ?? 1) * (R.amp < 0.5 ? 0.7 : 1);
    if (duty < 0.95) {
      V.bouts = []; const end = (line.dur || 3);
      for (let a = t + this.rand() * 0.5; a < end - 0.5;) {
        const b = (line.beats || []).find(x => x > a + 0.2 && x < a + 1.2); if (b !== undefined) a = Math.max(t, b - 0.45);
        const len = 1.3 + this.rand() * 1.3; V.bouts.push([a, a + len]); a += len + len * (1 / duty - 1) * (0.7 + this.rand() * 0.6) + 0.4;
      }
    }
    if (ch.hit) {
      let b = pickBeats(line.beats, t, Math.min(line.dur || 3, t + (c.dur - t0) / pace + 0.5), ch.space === 'loose' ? 0.9 : 0.5);
      if (V.bouts) b = b.filter(x => V.bouts.some(([p, q]) => x > p + 0.2 && x < q));
      if (b.length) { V.hit = STROKES[ch.hit]; V.beats = b; }
    }
    this.mine.push(c); if (this.mine.length > 8) this.mine.shift(); remember(c);
    return true;
  }
  swap(c, t0, flip, pace, amp = 1) {
    if (this.voice.c && (this.w > 0.05 || this.arm[0] + this.arm[1] > 0)) { const o = this.prev; this.prev = this.voice; this.voice = o; this.mix = 0; } else this.mix = 1;
    this.voice.clock = null;
    this.voice.start(c, t0, flip, pace); this.voice.base = pace; this.voice.amp = amp; this.voice.hit = null; this.voice.space = null; this.voice.bouts = null; this.solo = false;
    // one arm leads through the whole line
    if (!this.prev.c || this.lead === undefined || this.leadOf !== this.line) { this.lead = (c.k[1] >= c.k[0]) !== flip ? 1 : 0; this.leadOf = this.line; }
  }

  setBed(key) {
    if (this.bedKey === key && this.bed.c) return;
    let c = this.pick(key, this.bed.c) || this.pick(key.split('.')[0] + '.calm'); if (!c) return;
    // idles in which a hand wanders up to the face are for extras; the leads have fidgets of their own
    if (this.room.stand && !this.an.scene?.extra && fuss(c).up > 0.02) { const L = bank(this.an.sex, key).filter(o => fuss(o).up <= 0.02); if (L.length) c = L[Math.floor(this.rand() * L.length)]; }
    this.bedKey = key;
    if (this.bed.c) { const o = this.bedPrev; this.bedPrev = this.bed; this.bed = o; this.bedMix = 0; }
    this.bed.start(c, this.rand() * c.dur, this.rand() < 0.4, this.tempo * lerp(1, this.me.pace, 0.6));
    remember(c);
  }

  accent(key, amp = 1, o = {}) {
    const c = o.c || this.pick(key, this.acc.c); if (!c) return false;
    this.acc.start(c, o.t || 0, o.flip ?? this.rand() < 0.5, o.rate || 1); this.acc.amp = amp; this.acc.kind = key; this.acc.arms = o.arms ?? 1; this.acc.stop = false;
    return true;
  }
  nod(kind, k = 1) { this.nodT = 0; this.nodKind = kind; this.nodK = k; this.nodN = 1 + Math.floor(this.rand() * 2.5); this.nodF = 2.2 + this.rand() * 1.2; }

  /** A line to act when nobody supplied one. */
  invent(dt, mood) {
    if (!this.fake || this.fakeT > this.fake.line.dur + 0.8 || this.fake.mood !== (mood || 'calm')) {
      const dur = 3 + this.rand() * 3, beats = []; for (let b = 0.3; b < dur - 0.2; b += 0.5 + this.rand() * 0.7) beats.push(b);
      mood ||= 'calm'; this.fakes = (this.fakes || 0) + 1;
      this.fake = { state: 'speak', n: this.fakes, line: { mood, energy: ENERGY[mood] ?? 0.5, dur, beats, note: '' }, t: 0, mood }; this.fakeT = 0;
    }
    this.fakeT += dt; this.fake.t = this.fakeT; return this.fake;
  }

  // ------------------------------------------------------------ each frame
  /**
   * room: how free the body is (rooms.js). busy: [left, right] hands taken.
   */
  update(dt, room, busy) {
    const an = this.an; let P = an.perf;
    const scripted = room.talk;
    if (scripted && !(P && P.state === 'speak')) P = this.invent(dt, scripted === true ? P?.mood : scripted);
    else if (!P || P.state === 'idle') { if (an.talking && !an.perf) P = this.invent(dt, null); else this.fake = null; }
    this.room = room; this.busy = busy;
    const state = P ? P.state : 'idle';
    const fresh = P && (P.n !== this.n || (P === this.fake) !== this.wasFake);
    if (P) { this.n = P.n; this.wasFake = P === this.fake; }
    if (fresh || state !== this.state) {
      // each line draws its own choices, however the scene was reached
      const key = P?.line?.key || P?.heard?.key; if (key) this.rand = rng(this.id ^ hash(key));
      this.enter(state, P, room, busy); this.since = 0;
    } else this.since += dt;
    this.state = state;

    const V = this.voice, speaking = state === 'speak' && !!this.R;
    if (speaking) {
      this.quiet = 0;
      const L = P.line, t = P.t; this.clock = t; this.voice.clock = t;
      if (V.c && V.t > Math.min(V.c.dur - 0.25, V.c.group === 'do.chuckle' || V.c.group === 'do.laugh' ? 1.6 : 99) && (L.dur || 0) - t > 0.9) this.begin(L, t, room, busy);
      else if (!V.c && this.pending && !room.none) { this.pending = false; this.begin(L, t, room, busy); }
      // steer the tempo so the next stroke meets the next beat
      const v = this.voice;
      if (v.c) {
        let want = v.base; const nb = (L.beats || []).find(b => b - ACT.leadSec > t + 0.05), ns = (v.c.b || []).find(s => s > v.t + 0.05);
        if (nb !== undefined && ns !== undefined) { const r = (ns - v.t) / (nb - ACT.leadSec - t); if (r > 0.55 && r < 1.8) want = clamp(r, ACT.warpMin * v.base, ACT.warpMax * v.base); }
        v.rate = damp(v.rate, want, 6, dt);
      }
      // the head marks each stressed word, starting just before it
      const beats = L.beats || [];
      while (this.bi < beats.length && beats[this.bi] - 0.06 <= t) {
        if (t - beats[this.bi] < 0.2 && t - this.lastBeat > 0.45) { this.lastBeat = t; this.pulse[1] += (0.9 + this.rand() * 0.8) * clamp(this.R.amp * this.me.amp, 0.3, 1.4); this.beatSide = this.rand() * 2 - 1; }
        this.bi++;
      }
    } else { this.quiet += dt; this.clock += dt; if (this.voice.clock != null) this.voice.clock += dt; }
    if (this.prev.c && this.prev.clock != null) this.prev.clock += dt;
    const hold = speaking || (state === 'ready' && this.R && P.t > -0.5) || (this.quiet < ACT.holdSec && this.voice.c);
    const up = hold && this.voice.c;
    this.u = clamp(this.u + (up ? dt / ACT.inSec : -dt / ACT.outSec), 0, 1); this.w = smooth(this.u);
    if (this.R) { const a = clamp(this.R.amp * this.me.amp, 0.25, 1.2); this.amp = this.w > 0.02 && this.amp ? damp(this.amp, a, 5, dt) : a; }
    if (this.u <= 0 && !up && state !== 'ready' && this.arm[0] + this.arm[1] <= 0) { this.voice.c = null; this.prev.c = null; }
    const adv = state === 'ready' ? 0.3 : speaking ? 1 : 0.6;
    if (this.voice.c) this.voice.t += dt * this.voice.rate * adv;
    if (this.prev.c) { this.prev.t += dt * this.prev.rate; this.mix = Math.min(1, this.mix + dt / ACT.swapSec); if (this.mix >= 1) this.prev.c = null; }

    // attitude
    const S = speaking || state === 'ready' ? this.R?.S : null, k = S ? clamp(this.R.amp * this.me.amp, 0.3, 1.3) * (speaking ? 1 : 0.5) : 0;
    let lean = S ? (S.lean || 0) * k : 0, chin = S ? (S.chin || 0) * k : 0, tilt = S ? (S.tilt || 0) * k * (this.side ? 1 : -1) : 0, sh = S ? (S.sh || 0) * k : 0;
    if (state === 'listen' && this.H) { lean = this.H.lean; chin = this.H.chin; tilt = this.H.tilt; sh = this.H.sh; }
    if (speaking && P.line.ask && P.t > (P.line.dur || 0) - 0.7) { chin -= 0.05; tilt += 0.05 * (this.side ? 1 : -1); sh += 0.05; }
    if (speaking && P.line.trail && P.t > (P.line.dur || 0) - 0.8) { chin += 0.06; sh -= 0.03; }
    const A = this.att;
    spring(A, 0, lean, 0.35, dt); spring(A, 2, chin, 0.3, dt); spring(A, 4, tilt, 0.4, dt); spring(A, 6, sh, 0.25, dt);
    this.across = speaking && room.seat && this.solo && this.lead !== undefined && (an.lookYaw > 0) !== (this.lead === 0) && Math.abs(an.lookYaw) > 0.5;
    this.age += dt;
    spring(A, 10, state === 'ready' ? 1 : 0, 0.2, dt);
    wobble(this.pulse, 0, 0, 16, 0.55, dt); wobble(this.pulse, 4, 0, 9, 0.6, dt);

    // reactions planned for this line
    if (this.plan && this.since >= this.plan.at) { const p = this.plan; this.plan = null; this.react(p, room); }
    if (this.nodT >= 0) { this.nodT += dt; if (this.nodT > this.nodN / this.nodF + 0.2) this.nodT = -1; }

    // the bed under a standing body
    if (room.full || room.stand) {
      const mood = P?.mood, st = mood ? styleOf(mood) : 'calm';
      let key;
      if (room.bed) key = room.bed === 'hear.calm' && this.bedHear ? 'hear.' + this.bedHear : room.bed;
      else if (state !== 'idle') key = 'hear.' + (this.bedHear || HEAR[st] || 'calm');
      else if (this.bedKey && (this.since < 5 && this.wasHeard || this.bedKey.startsWith('idle'))) key = this.bedKey;
      else key = 'idle.' + (st === 'nervous' || st === 'frantic' ? 'nervous' : st === 'angry' ? 'angry' : st === 'woozy' ? 'woozy' : this.restless && an.scene?.extra ? 'restless' : 'calm');
      if (key !== this.bedKey && !bank(an.sex, key).length) key = key.split('.')[0] + '.calm';
      this.setBed(key);
    }
    if (this.bed.c) {
      this.bed.t += dt * this.bed.rate;
      if (this.bedPrev.c) { this.bedPrev.t += dt * this.bedPrev.rate; this.bedMix = Math.min(1, this.bedMix + dt / ACT.bedSec); if (this.bedMix >= 1) this.bedPrev.c = null; }
    }

    // small business
    if (room.fidget && !speaking && state !== 'ready' && !this.acc.c) {
      this.fidgetIn -= dt * this.me.fidget * (state === 'listen' ? 0.6 : 1) * (an.scene?.extra ? 1.4 : 1);
      if (this.fidgetIn <= 0) {
        this.fidgetIn = ACT.fidgetEverySec * (0.6 + this.rand() * 0.9);
        if (!busy[0] && !busy[1]) this.accent('fidget.' + room.fidget, 1, { flip: false, rate: 0.9 + this.rand() * 0.2 });
      }
    }
    const X = this.acc;
    if (X.c) {
      X.t += dt * X.rate;
      if ((speaking && X.kind.startsWith('fidget')) || (X.kind.startsWith('fidget') && 'fidget.' + room.fidget !== X.kind)) X.stop = true;
      const left = (X.c.dur - X.t) / X.rate;
      this.accW = X.stop ? damp(this.accW, 0, 8, dt) : smooth(X.t / 0.35) * smooth(left / 0.45);
      if (X.over || (X.stop && this.accW < 0.02)) { X.c = null; this.accW = 0; }
    }
  }

  enter(state, P, room, busy) {
    this.plan = null;
    if (state === 'speak' || state === 'ready') {
      const L = P.line || {}; if (this.line === L && this.voice.c) { if (state === 'speak') this.bi = 0; return; }
      if (L.key && this.line?.key === L.key && this.voice.c && state === 'speak') { this.line = L; this.bi = 0; return; }
      this.line = L; this.R = readLine(L); this.bi = 0; this.lastBeat = -9; this.H = null; this.pending = false;
      const tint = typeof room.talk === 'string' && room.talk !== 'warm' ? styleOf(room.talk) : room.lean;
      if (tint && MILD.test(this.R.name)) this.R = { name: tint, S: STYLES[tint], amp: Math.max(this.R.amp, STYLES[tint].amp * 0.8) };
      const t = Math.max(0, P.t || 0), R = this.R;
      while (L.beats && this.bi < L.beats.length && L.beats[this.bi] < t) this.bi++;
      const lead = L.lead;
      let done = false;
      if ((lead === 'laugh' || (R.S.laugh && this.rand() < R.S.laugh * 0.5)) && t < 0.5) done = this.special(L.energy > 0.8 && lead === 'laugh' ? 'do.laugh' : 'do.chuckle');
      else if (lead === 'chuckle') done = this.special('do.chuckle');
      else if ((R.S.shrug && this.rand() < R.S.shrug) || (L.ask && (L.dur || 3) < 2.2 && this.rand() < 0.2 && R.amp > 0.5)) done = this.special(room.table ? 'do.tableshrug' : room.seat ? 'do.sitshrug' : 'do.shrug', 0.8);
      else if (lead === 'cough') done = this.special(room.seat ? 'do.sitcough' : 'do.cough');
      else if (lead === 'yawn') done = this.special(room.seat ? 'fidget.sityawn' : 'fidget.yawn');
      if (lead === 'sigh' || lead === 'groan') this.pulse[5] += 1.6;
      if (lead === 'gasp' || L.mood === 'surprise') this.pulse[5] -= 2.2;
      if (lead === 'scoff') { this.nod(1, 0.6); this.pulse[5] -= 1; }
      if (!done) {
        // a few words in passing need no gesture at all
        const brief = (L.dur || 3) < 0.9 && R.amp < 0.9;
        const spare = !brief && !room.talk && QUIET.test(R.name) && !R.hit && (L.dur || 3) < 4.5 && this.rand() < this.me.spare * ((L.dur || 3) > 3 ? 0.6 : 1.2);
        if (brief) { if (/^\W*(no|nope|nah|never)\b/i.test(L.text || '')) this.nod(1, 0.8); else if (/^\W*(yes|yeah|yep|sure|right|okay|ok|uh-huh|mm)/i.test(L.text || '')) this.nod(0, 1); }
        else if (spare) { if (this.rand() < 0.5) this.nod(0, 0.6); }
        else if (room.none) this.pending = true;
        else this.begin(L, t, room, busy);
      }
      if (/^\W*(no|nope|nah)\b/i.test(L.text || '') && this.rand() < 0.6) this.nod(1, 0.7);
      else if (/^\W*(yes|yeah|yep|sure|exactly|absolutely)\b/i.test(L.text || '') && this.rand() < 0.6) this.nod(0, 0.9);
      this.wasHeard = true;
    } else if (state === 'listen') {
      const H = P.heard || {}, st = styleOf(H.mood), mine = P.mood ? styleOf(P.mood) : 'calm', e = H.energy ?? 0.4, r = this.me.react * (H.toMe ? 1 : 0.6);
      const hot = /angry|frantic/.test(st), j = () => this.rand() - 0.5;
      this.H = { st: hot ? 'angry' : /hush|sly/.test(st) ? 'hush' : null, lean: (hot ? -0.07 : /hush|low|sly/.test(st) ? 0.07 : 0.02) * r + j() * 0.04, chin: (hot ? -0.03 : 0.02) * r + j() * 0.05, tilt: (this.rand() < 0.5 ? j() * 0.16 : 0) * r, sh: hot ? 0.05 * r : 0 };
      this.bedHear = /angry|irked/.test(mine) ? 'angry' : /nervous|frantic/.test(mine) || (hot && H.toMe && this.me.react > 1) ? 'nervous' : /low/.test(mine) ? 'low' : /easy|cool|woozy/.test(mine) || this.me.use[0] === 'easy' ? 'easy' : /lively|mirth/.test(st) ? 'lively' : 'calm';
      this.wasHeard = true;
      if (!H.who) { this.H.lean *= 0.3; this.H.tilt = 0; return; } // a voice off
      const dur = H.dur || 2;
      if (hot && H.toMe && e > 0.7) this.pulse[5] -= 1.5 * r;
      if (dur > 1.2 && (H.t || 0) < dur * 0.6 && this.rand() < ACT.reactChance * r) {
        let kind = 'nod';
        if (/mirth|lively/.test(st) && this.rand() < 0.6) kind = 'laugh';
        else if ((hot || /irked|doubt/.test(st)) && this.rand() < 0.5) kind = /angry|irked|firm|cold/.test(mine) || this.rand() < 0.5 ? 'shake' : 'nod';
        else if (/low|plead/.test(st)) kind = this.rand() < 0.5 ? 'shake' : 'nod';
        else if (/angry|irked|cold/.test(mine)) kind = 'shake';
        if (kind === 'nod' && this.rand() > this.me.nod) kind = null;
        if (kind) this.plan = { kind, at: dur * (0.35 + this.rand() * 0.45), k: r * (0.6 + this.rand() * 0.5) };
      }
    } else this.H = null;
  }

  special(key, amp = 1) {
    const c = this.pick(key); if (!c) return false;
    const room = this.room, b = this.busy, free = b[1] || (room.arms[0] && !room.arms[1]) ? 0 : b[0] || (room.arms[1] && !room.arms[0]) ? 1 : -1;
    // a full laugh bends double; in the middle of a line half of it is plenty
    if (key === 'do.laugh') amp = this.room.full ? 0.6 : 0.5; else if (key === 'do.chuckle') amp = 0.8;
    this.swap(c, 0, free >= 0 && c.k[free] < c.k[1 - free], key.includes('shrug') ? 0.8 : 1, amp);
    // an economical shrug is made with one hand
    if (key.includes('shrug') && this.me.both < 0.6) this.solo = true;
    return true;
  }

  react(p, room) {
    if (p.kind === 'laugh') { if (!this.accent('do.chuckle', 0.6 * p.k, { arms: 0.5 })) this.nod(0, p.k); return; }
    const key = p.kind === 'nod' ? 'nod.yes' : 'nod.no';
    // captured nods that also use the hands suit a standing listener now and then
    if (!this.acc.c && this.rand() < 0.5 && this.accent(key, clamp(p.k, 0.5, 1.2), { arms: (room.full || room.seat) && !room.hot ? 0.8 : 0 })) this.nod(p.kind === 'nod' ? 0 : 1, p.k * 0.5);
    else this.nod(p.kind === 'nod' ? 0 : 1, p.k);
  }

  // ------------------------------------------------------------ onto the body
  /** The standing body: bed and voice blended whole. Returns false when there is nothing to play. */
  stand(out, quiet = false) {
    const an = this.an;
    if (!this.bed.c) return false;
    const B0 = this.bed; an.sample(B0.c, B0.t, out); if (B0.flip) out.mirror();
    if (this.bedPrev.c) { an.sample(this.bedPrev.c, this.bedPrev.t, _p); if (this.bedPrev.flip) _p.mirror(); _p.blend(out, smooth(this.bedMix)); out.copy(_p); }
    if (this.an.stance?.on) {
      // where every idle of a kind fusses, keep the arms down
      const F = !an.scene?.extra && fuss(B0.c);
      if (F && F.up > 0.02) { const R0 = B0.flip ? (B0.c.restM ||= sample(B0.c, F.at, new Pose(), 1).mirror()) : (B0.c.rest ||= sample(B0.c, F.at, new Pose(), 1)); out.blend(R0, 0.85, ARMS, false); }
      // the stance carries the legs and the arms are laid on later; the torso takes up the phrase's carriage
      if (!quiet && this.voice.c && this.w > 0.01) {
        const v = this.voiced(), amp = clamp(this.amp, 0.35, 1.15);
        const V = this.voice, m = this.prev.c ? smooth(this.mix) : 1, w = this.w * Math.min(1, 0.5 + amp * 0.7) * lerp(this.prev.c ? this.prev.amp : V.amp, V.amp, m);
        out.blend(v, w * (V.c.sit ? 0 : V.c.group.startsWith('do') ? 1 : ACT.carry), CARRY, false);
      }
      out.c[CH.look] = 1;
      return true;
    }
    if (!quiet && this.voice.c && this.w > 0.01) {
      const v = this.voiced(), amp = clamp(this.amp, 0.35, 1.15);
      // keep what the head does for after it has turned to its listener
      const V = this.voice, m = this.prev.c ? smooth(this.mix) : 1, w = this.w * Math.min(1, 0.5 + amp * 0.7) * lerp(this.prev.c ? this.prev.amp : V.amp, V.amp, m);
      this.gather(V, 0, ACT.head * this.w * amp * m);
      out.blend(v, w);
    }
    out.c[CH.look] = 1;
    return true;
  }
  gather(T, k, kh, out = null, max = ACT.maxSwayRad, yaw = 0) {
    T.read(this.an.P.hip0, /shrug|cough/.test(T.c.group) ? 'first' : 'mean');
    sway(out || _p, T.pose, T.ref, out ? k : 0, kh, max, yaw, this.later);
  }
  voiced() {
    const an = this.an, get = (T, o) => { an.sample(T.c, T.t, T.pose); if (T.flip) T.pose.mirror(); return o.copy(T.pose); };
    get(this.voice, this.out);
    if (this.prev.c) { get(this.prev, _r); _r.blend(this.out, smooth(this.mix)); this.out.copy(_r); }
    return this.out;
  }

  /** How far the torso comes round toward whoever is attended to, from where the chest faces now. */
  facing(P, dt) {
    const an = this.an, room = this.room, A = this.att, T = an.target, state = this.state;
    const S = P.fk(); qrot(_v, 0, S.wq, 12, 1, 0, 0);
    const chest = Math.atan2(-_v[2], _v[0]);
    let want = 0; const free = (room.turn ?? 1) * Math.min(1, (room.give ?? room.torso) * 1.4);
    const y0 = T ? Math.atan2(T[0] - S.wp[15], T[2] - S.wp[17]) : 9;
    if (state !== 'idle' && Math.abs(y0) < 2.1) {
      const rel = wrap(y0 - chest), a = Math.abs(rel), speaking = state !== 'listen';
      // a sitter who must gesture across the body turns further round to do it
      const share = (this.across ? 1.25 : 1) * ACT.turnShare * (speaking ? 1 : 0.85);
      // leaning far forward, a turn carries the head sideways: take less of it
      const lean = Math.hypot(S.wp[15] - S.wp[0], S.wp[17] - S.wp[2]), most = ACT.turnMaxRad * (this.across ? 1.2 : 1) * Math.min(1, 0.18 / Math.max(0.01, lean));
      want = Math.sign(rel) * Math.min(most, Math.max(a * share, a - ACT.neckEasyRad));
      this.face = want; this.faced = 0;
    } else {
      // the body stays turned through pauses in the talk
      this.faced += dt;
      if (this.faced < ACT.turnHoldSec) want = this.face * (state === 'idle' ? 0.8 : 1);
    }
    want *= free;
    if (this.age < 0.12 || an.scene?.jumped) { A[8] = want; A[9] = 0; }
    else spring(A, 8, want, want ? ACT.turnSec : ACT.turnSec * 2, dt);
    this.chest = chest + A[8];
    return A[8];
  }

  /** Lays the performance over the pose in P. */
  apply(P, dt) {
    const room = this.room, busy = this.busy, out = P.pose;
    this.arm2[0] = this.arm2[1] = 0;
    if (room.none) { this.arm[0] = this.arm[1] = 0; qid(this.later); this.att[8] = damp(this.att[8], 0, 6, dt); this.att[9] = 0; this.face = 0; return; }
    const A = this.att, amp = this.amp, tw = room.torso, hw = room.head, yaw = room.yaw || 0;
    this.hitNow = 0;

    // the attitude of the line, and a turn toward whoever is addressed
    const breath = A[10], jolt = this.pulse[4] * 0.6;
    const lean = (A[0] + jolt + breath * 0.03) * tw, turn = this.facing(P, dt);
    if (Math.abs(lean) + Math.abs(turn) > 0.002) {
      // the hips join in a broad turn; the feet stay where they are
      const hip = room.swivel ? turn * ACT.hipShare * room.swivel : 0;
      if (hip) { P.keepFeet(); qaxis(_q, 0, 0, 1, 0, hip); P.fk().addWorld(out, 0, _q); P.dirty = true; P.putFeet(); }
      const h = room.swivel !== undefined ? this.chest - turn * 0.5 : yaw, c = Math.cos(h), s = Math.sin(h);
      let rest = turn - hip;
      if (room.swivel !== undefined && rest) {
        // half of it twists about the spine itself, so that a leaning body does not swing its head aside
        P.dirty = true; P.spine(0, rest * 0.5, 0); rest *= 0.5;
      }
      qeuler(_q, 0, lean * c, rest, -lean * s); turnChain(out, _q, 1, 3);
    }
    const sh = (A[6] + breath * 0.06 - jolt * 0.5) * tw;
    if (Math.abs(sh) > 0.002) P.shoulders(sh, sh * 0.4);
    P.dirty = true;

    const layered = !room.full || room.stand, V = this.voice, live = layered && V.c && this.w > 0.01;
    let lead = -1, gain = 0, m = 1;
    if (live) {
      m = this.prev.c ? smooth(this.mix) : 1;
      const k = this.w * amp * lerp(this.prev.c ? this.prev.amp : V.amp, V.amp, m);
      const kt = ACT.torso * k * tw * (room.seat ? 0.8 : room.stand ? 0.6 : 1), kh = ACT.head * k * hw;
      if (this.prev.c) this.gather(this.prev, kt * (1 - m), kh * (1 - m), out, ACT.maxSwayRad, yaw);
      this.gather(V, kt * m, kh * m, out, ACT.maxSwayRad, yaw);
      P.dirty = true;
      if (room.one || room.hot || this.solo) lead = busy[1] || !room.arms[1] ? 0 : busy[0] || !room.arms[0] ? 1 : this.lead;
      gain = room.hot && this.R.amp * this.me.amp < room.hot ? 0 : 1;
      this.armPose.copy(V.pose);
      if (this.prev.c) { _r.copy(this.prev.pose); _r.blend(V.pose, m); this.armPose.copy(_r); }
    }
    if (layered) this.arms(P, dt, live && gain > 0, lead, m);
    else this.arm[0] = this.arm[1] = 0;

    // accents: nods, chuckles, fidgets
    const X = this.acc;
    if (X.c && this.accW > 0.01) {
      X.read(this.an.P.hip0, 'first');
      const k = this.accW * X.amp, fid = X.kind.startsWith('fidget');
      sway(out, X.pose, X.ref, k * tw * (fid ? 0.6 : 0.8), k * hw * (fid ? 0.8 : 1.2), 0.25, yaw, this.later);
      for (let i = 0; i < 2; i++) if (!busy[i] && X.arms && room.arms[i] && X.k[i] > 0.01) {
        this.arm2[i] = X.k[i] * this.accW * X.arms * Math.min(1, room.arms[i] + 0.2);
        graft(out, X.pose, i, this.arm2[i], fid ? 0.2 : 0.5);
        P.dirty = true;
        if (room.after) room.after(P, i, this.accW, this.an);
      }
      P.dirty = true;
      if (fid) out.c[CH.look] *= 1 - 0.7 * this.accW;
      if (X.kind === 'do.chuckle') P.emote('smile', 0.6 * this.accW);
    }
    const mirth = V.c && /do\.(laugh|chuckle)/.test(V.c.group) ? this.w * smooth(V.t / 0.3) * smooth((2.2 - V.t) / 0.6) : 0;
    const giggle = X.c && X.kind === 'do.chuckle' ? this.accW * 0.6 : 0;
    if (mirth + giggle > 0.01) { chuckle(P, this.an.time, Math.min(1, mirth + giggle) * tw); if (mirth) P.emote('laugh', 0.6 * mirth); }
  }

  /** Brings the arms into the gesture and lets them go again. A hand is either in it or at rest, never left hovering between. */
  arms(P, dt, live, lead, m) {
    const room = this.room, busy = this.busy, out = P.pose, V = this.voice, an = this.an;
    const aim = an.lookW > 0.2 ? clamp(wrap(an.lookYaw - (this.chest || 0)) * ACT.aimShare, -ACT.aimMaxRad, ACT.aimMaxRad) * an.lookW : 0;
    const base = room.table ? 'table' : room.wide ? 'car' : room.seat ? 'seat' : 'open';
    for (let i = 0; i < 2; i++) {
      let on = false;
      if (live && !busy[i] && room.arms[i] > 0 && (lead < 0 || lead === i)) {
        let e = V.k[i]; if (this.prev.c) e = lerp(this.prev.k[i], e, m);
        // look ahead, so that the hand is up when the gesture comes
        e = Math.max(e, extra(V.c, Math.min(V.c.dur, V.t + ACT.armAheadSec), V.flip ? 1 - i : i));
        const hit = V.hit && i === lead && this.clock > V.beats[0] - 0.7 && this.clock < V.beats[V.beats.length - 1] + 0.5;
        // weak delivery waits for a clearer gesture
        const th = lerp(0.7, 0.35, clamp(this.amp, 0, 1)) + (1 - room.arms[i]) * 0.5 - (room.stand && V.space === 'forth' && i === this.lead ? 0.2 : 0);
        const bout = !V.bouts || V.bouts.some(([p, q]) => this.clock > p && this.clock < q);
        const go = this.u > 0.3 && bout, want = go && (hit || e > (this.armOn[i] ? th * 0.5 : th));
        // and a hand once raised waits out short lulls
        this.armIdle[i] = want ? 0 : this.armIdle[i] + dt;
        on = want || (go && this.armOn[i] && this.state === 'speak' && this.armIdle[i] < ACT.armLingerSec * clamp(this.amp * 1.5, 0.5, 2.2));
      }
      this.armOn[i] = on;
      if (room.busy?.[i] && (on || this.arm[i] > 0)) { const e = P.at(i ? 12 : 8), R0 = this.restEl[i]; R0[0] = e[0]; R0[1] = e[1]; R0[2] = e[2]; }
      this.arm[i] = clamp(this.arm[i] + (on ? dt * ACT.armInPerSec : -dt * ACT.armOutPerSec), 0, 1);
      if (this.arm[i] <= 0.001) { this.arm[i] = 0; continue; }
      const w = smooth(this.arm[i]);
      graft(out, this.armPose, i, w, room.level ?? 0.5);
      P.dirty = true;
      if (V.c) this.form(P, i, V, w, aim, base, i === this.lead, m);
      if (room.after) room.after(P, i, this.arm[i], an);
    }
  }

  form(P, i, V, w, aim, base, leads, m) {
    const one = (T, k) => {
      if (!T.c || k <= 0.01) return;
      const room = this.room, loose = (T.space || this.me.space) === 'loose', beat = clamp(this.pulse[0] * 8, -0.5, 1);
      if (T.c.group.startsWith('do')) {
        if (T.c.group.includes('shrug')) {
          if (room.stand || room.seat) reshape(P, i, room.table ? SPACES.table : SPACES.shrug, handOf(T.c, i, T.flip)?.m || null, k, aim * 0.5, this.me.size);
          ease(P, i, k, 0.6, 0.5, 0.1);
        }
        return talkFingers(P, i, k, loose);
      }
      const g = handOf(T.c, i, T.flip);
      const strong = room.stand && T.space !== 'loose' && (T.space === 'forth' || EMPHATIC.test(this.R?.name || ''));
      const sp = T.space && (base === 'table' || base === 'car') ? blendSpace(T.space, base) : SPACES[base === 'seat' && T.space === 'loose' ? 'lap' : strong ? (T.space === 'forth' ? 'forthUp' : 'raised') : T.space || base];
      const size = this.me.size * clamp(0.55 + this.amp * 0.5, 0.6, 1.15) * (0.6 + 0.4 * room.arms[i]);
      if (room.busy?.[i] && !(T.hit && leads)) return pivot(P, i, this.restEl[i], g?.m || null, k, aim, size, beat);
      reshape(P, i, sp, g?.m || null, room.stand && !T.space && !this.solo && !strong ? k * 0.5 : k, aim, size);
      ease(P, i, k, loose ? 0.8 : 0.5, loose ? 0.45 : 0.25, loose ? 0.12 : 0);
      talkFingers(P, i, k, loose, beat);
      if (T.hit && leads) {
        const b = T.beats, c = T.clock ?? this.clock, s = strokeAt(b, c), env = smooth((c - b[0] + 0.7) / 0.4) * smooth((b[b.length - 1] + 0.7 - c) / 0.4);
        this.hitNow = s * k * env * clamp(this.amp, 0.6, 1.2);
        stroke(P, i, T.hit, s * clamp(this.amp, 0.6, 1.2), k * env * 0.85, aim, sp.at, 0.4, room.table ? 0.04 : strong ? ACT.raiseM : 0);
      }
    };
    if (this.prev.c && m < 1) one(this.prev, w * (1 - m));
    one(V, w * (this.prev.c ? m : 1));
  }

  /** Head motion that rides on top of where the head is looking. `tracked`: how far the head was turned by hand. */
  head(P, tracked = 0) {
    const room = this.room, L = this.later;
    if (room.none) { qid(L); return; }
    // a standing body already carries its own head motion unless tracking took it away
    const share = room.full ? tracked : 1;
    if (share > 0.01 && L[3] < 0.999999) {
      // softly limited, and least of all in roll
      qlog(_v, 0, L, 0); const M = ACT.maxHeadRad * (this.acc.c && this.acc.kind.startsWith('fidget') ? 1.8 : 1), lim = (v, m) => m * Math.tanh(v * share / m);
      qexp(_q2, 0, lim(_v[0], M), lim(_v[1], M * 1.2), lim(_v[2], M * 0.5)); turnChain(P.pose, _q2, 4, 5); P.dirty = true;
    }
    qid(L);
    const A = this.att, hw = room.head;
    let pitch = A[2] * hw + this.pulse[0] * 0.9 * hw, yaw = (this.beatSide || 0) * this.pulse[0] * 0.5 * hw, roll = A[4] * hw + (this.beatSide || 0) * this.pulse[0] * 0.3 * hw;
    if (this.nodT >= 0) {
      const u = this.nodT * this.nodF, env = Math.sin(Math.PI * clamp(u / this.nodN, 0, 1)) * (1 - 0.4 * u / this.nodN);
      if (this.nodKind === 0) pitch += (0.5 - 0.5 * Math.cos(u * Math.PI * 2)) * 0.2 * env * this.nodK * hw;
      else yaw += Math.sin(u * Math.PI * 2) * 0.2 * env * this.nodK * hw;
    }
    if (Math.abs(pitch) + Math.abs(yaw) + Math.abs(roll) > 0.001) P.head(pitch, yaw, roll);
  }
}
