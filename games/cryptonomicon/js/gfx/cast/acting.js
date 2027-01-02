// Body language for people in a scene. Each speaker gestures in the mood of the line,
// listeners answer with their own posture, and anyone left waiting shifts and fidgets.
// Clips come from assets/ext/cast/act.bin (tests/cryptonomicon/art/cast_anim.py).
import { loadPack } from '../assets.js';
import { damp, smooth, rng, hash } from '../../../core/util.js';
import { T } from '../../../core/tuning.js';

export const ACT = { clips: null, job: null };
export function readActs(pk) {
  const Q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767), H = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
  for (const c of Object.values(pk.meta.clips)) { c.Q = Q; c.H = H; }
  return pk.meta.clips;
}
export function loadActs() {
  return ACT.job ||= loadPack('ext/cast/act.bin').then(pk => { ACT.clips = readActs(pk); }).catch(e => { ACT.job = null; console.warn(e); });
}

// How each mood of the script moves the body.
const GROUPS = {
  plain: 'neutral curious wonder awe focus',
  calm: 'calm warm tender relief flat whisper',
  story: 'story',
  proud: 'proud firm resolve smug',
  cool: 'wry sly cold joke',
  think: 'think',
  angry: 'angry shout bitter disgust',
  excited: 'excited joy surprise',
  nervous: 'nervous tense fear urgent',
  sad: 'sad grief grave weary pain',
};
export const MANNER = {};
for (const g in GROUPS) for (const m of GROUPS[g].split(' ')) MANNER[m] = g;

export const SAY = {
  plain: ['say', 'say2', 'say3', 'say4'], calm: ['sayCalm', 'sayCalm2'], story: ['show', 'say2', 'show2', 'say3'],
  proud: ['sayProud', 'sayProud2'], cool: ['sayCalm', 'sayCool', 'say4'], think: ['think', 'sayCalm2', 'say'],
  angry: ['sayAngry', 'sayAngry2'], excited: ['sayExcited', 'sayExcited2'], nervous: ['sayNervous', 'say3'], sad: ['saySad'],
};
export const HEAR = {
  plain: ['hear', 'hear2', 'hear3'], calm: ['hearCalm', 'hear'], story: ['hear2', 'hear3'], proud: ['hear', 'hear3'], cool: ['hearCalm', 'hear2'],
  think: ['think', 'hear3'], angry: ['hearAngry'], excited: ['hearExcited'], nervous: ['hearNervous'], sad: ['hearSad'],
};
export const STAND = ['stand', 'stand2', 'stand3', 'stand4', 'wait'];
export const FIDGET = ['look', 'look2', 'scratch', 'chin'];
// postures away from standing: resting, speaking and fretting
export const POSTURE = {
  seat: { rest: ['seat', 'seat2', 'lounge', 'seatWait'], say: ['seatSay', 'seatSay2'], think: 'seatThink', fret: 'seatFret' },
  table: { rest: ['table', 'table2'], say: ['tableSay', 'tableSay2'], think: 'tableThink', fret: 'tableFret' },
  squat: { rest: ['squat'], say: ['squatSay'], think: 'squat', fret: 'squat' },
};
// what a listener does once, a moment into the line
const ANSWER = { calm: ['nod', 'nod2'], proud: ['nod', 'nod2'], story: ['nod2', 'chin'], plain: ['nod', 'chin'], think: ['chin', 'nod'], angry: ['deny', 'deny2'], cool: ['nod', 'shrug'], sad: ['deny'] };

// carriage added to the capture: [lean of the trunk, bow of the head] in radians
export const CARRY = { plain: [0, 0], calm: [0, 0], story: [0.02, 0], proud: [-0.05, -0.04], cool: [-0.03, 0], think: [0.02, 0.06], angry: [0.1, 0.04], excited: [0.05, -0.04], nervous: [0.03, 0.03], sad: [0.06, 0.08] };

const NO = /^(no\b|nope|never|i don.t|i can.t|we can.t|that.s not|absolutely not)/i;
const DUNNO = /(i don.t know|who knows|no idea|beats me|i suppose|maybe|perhaps|who cares)/i;
const POINT = /\b(look at|over there|there it|this is the|that way|see that|down there|up there)\b/i;

export const manner = mood => MANNER[mood] || 'plain';
export const clipFor = (name, female, C = ACT.clips) => (female && C[name + 'F']) || C[name] || null;

// The clip that opens a line.
export function opener(line, r, last) {
  const g = manner(line?.mood), text = line?.cue?.text || '';
  if (line?.gesture === 'laugh') return g === 'excited' ? 'laugh2' : 'laugh';
  if (line?.gesture === 'shrug') return 'shrug';
  if (line?.gesture === 'shout') return pick(SAY.angry, r, last);
  if (g !== 'angry' && g !== 'sad' && g !== 'excited') {
    if (DUNNO.test(text) && r() < 0.7) return 'shrug';
    if (NO.test(text) && r() < 0.5) return 'deny2';
    if (POINT.test(text)) return r() < 0.5 ? 'show' : 'show2';
    if (line?.mood === 'joke' && r() < 0.3) return 'laugh';
  }
  return pick(SAY[g], r, last);
}
function pick(list, r, last) { const l = list.length > 1 ? list.filter(n => n !== last) : list; return l[Math.floor(r() * l.length)]; }

const pose = () => ({ q: new Float32Array(104), h: new Float32Array(3) });

// kit: { sample, blend, copy, upper } from actors.js
export class Acting {
  constructor(a, kit, C = ACT.clips) {
    this.a = a; this.kit = kit; this.C = C; this.f = !!a.def?.female;
    this.r = rng(hash(a.name || `${a.look.head}${a.look.extra ? `${a.x.toFixed(1)}${a.z.toFixed(1)}` : ''}`));
    this.role = 'idle'; this.mode = ''; this.posture = ''; this.busy = null;
    this.cur = null; this.t = 0; this.from = pose(); this.out = pose(); this.tmp = pose(); this.fade = 1; this.fadeT = 0.5;
    this.home = pick(STAND, this.r); this.turn = {}; this.lean = 0; this.bow = 0; this.next = 4 + this.r() * 10; this.hold = 0; this.pending = null; this.mood = a.look.mood || 'neutral';
    this.seatK = Math.floor(this.r() * 12);
  }
  get(n) { return clipFor(n, this.f, this.C); }
  // role: 'idle' | 'hear' | 'say'
  set(role) { this.role = role; }
  // '' standing, or a key of POSTURE
  sit(posture, snap = true) { if ((posture || '') === this.posture) return; this.posture = posture || ''; if (snap) this.snap = true; this.mode = ''; this.hold = 0; }
  go(name, { at, fade = T.actBlendS, then = null } = {}) {
    const c = this.get(name); if (!c) return;
    if (this.cur && !this.snap && fade > 0) { this.kit.copy(this.from, this.out); this.fade = 0; this.fadeT = fade; } else this.fade = 1;
    this.snap = false; this.name = name; this.cur = c; this.then = then;
    // the strongest opening first, then the others in turn
    this.t = at ?? (c.at ? c.at[(this.turn[name] = (this.turn[name] ?? -1) + 1) % c.at.length] : c.l ? this.r() * c.d : 0);
    this.left = c.l ? 5 + this.r() * 4 : c.d - 0.25;
  }
  rest() {
    const P = POSTURE[this.posture], g = manner(this.mood);
    if (P) return this.role !== 'idle' && (g === 'nervous' || g === 'angry') && !this.f ? P.fret : P.rest[this.seatK % P.rest.length];
    if (this.busy) return this.busy;
    if (this.role === 'idle') return this.home;
    const l = HEAR[g]; return l[this.seatK % l.length];
  }
  speak(line, first) {
    const P = POSTURE[this.posture], g = manner(line?.mood || this.mood);
    if (P) {
      if (g === 'think' && first) return this.go(P.think);
      const n = pick(P.say, this.r, this.name), c = this.get(n);
      return this.go(n, { fade: 0.35, then: c && !c.l ? 'pause' : null });
    }
    const n = first ? opener(line || { mood: this.mood }, this.r, this.name) : pick(SAY[g], this.r, this.name);
    this.go(n, { fade: T.actOpenS, then: this.get(n)?.l ? null : 'say' });
  }
  update(dt, out) {
    const a = this.a, r = this.r, line = a.line, heard = a.heard;
    let role = this.role;
    // hold the gesture through short gaps between lines
    if (role === 'say') this.hold = T.actHoldS; else if (this.mode === 'say' && (this.hold -= dt) > 0 && !heard) role = 'say';
    if (role === 'say' && (this.mode !== 'say' || (line && line !== this.line))) {
      this.line = line; if (line) this.mood = line.mood; this.mode = 'say'; this.pending = null;
      this.speak(line, true);
      if (line?.from) this.t += line.from;
    } else if (role !== 'say' && role !== this.mode) {
      const was = this.mode; this.mode = role; this.line = null; this.pending = null;
      if (role === 'idle' && was) this.mood = a.look.mood || 'neutral';
      this.go(this.rest(), { fade: was === 'say' ? T.actSettleS : T.actBlendS });
    }
    if (heard && heard !== this.heard && role === 'hear') {
      this.heard = heard; this.mood = heard.mood; const g = manner(heard.mood);
      const ans = heard.gesture === 'laugh' ? ['laugh'] : ANSWER[g];
      if (!this.posture && ans && r() < (heard.gesture === 'laugh' ? 0.7 : T.actAnswerK)) this.pending = { n: pick(ans, r), in: 0.5 + r() * 1.3 };
      else if (this.rest() !== this.name && !this.then) this.go(this.rest(), { fade: T.actSettleS });
    }
    if (!heard) this.heard = null;
    if (this.pending && (this.pending.in -= dt) <= 0) { this.go(this.pending.n, { then: 'rest' }); this.pending = null; }

    this.t += dt; this.left -= dt;
    if (this.left <= 0) {
      if (this.then === 'say') this.speak(this.line, false);
      else if (this.then === 'pause') { this.go(this.rest(), { then: 'say' }); this.left = 0.8 + r() * 1.5; }
      else if (this.then === 'rest') this.go(this.rest(), { fade: T.actSettleS });
      else if (this.mode === 'say') this.speak(this.line, false);
      else this.left = 5;
    }
    if (this.mode === 'idle' && !this.posture && (!this.busy || this.fidgets?.length) && !this.then && (this.next -= dt) <= 0) {
      this.next = T.actFidgetS * (0.6 + r()) * (this.fidgets ? 0.6 : 1);
      if (this.fidgets) this.go(pick(this.fidgets, r), { then: 'rest' });
      else if (r() < 0.65) this.go(pick(FIDGET, r), { then: 'rest' }); else { this.home = pick(STAND, r, this.home); this.go(this.home, { fade: 1 }); }
    }
    const [ln, bw] = this.mode === 'idle' ? CARRY.plain : CARRY[manner(this.mood)], ck = (this.mode === 'say' ? 1 : 0.5) * (this.posture ? 0.6 : 1) * T.actCarryK;
    this.lean = damp(this.lean, ln * ck, 3, dt); this.bow = damp(this.bow, bw * ck, 3, dt);
    const K = this.kit; K.sample(this.cur, this.t, this.out);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeT); K.blend(this.out, this.from, 1 - smooth(this.fade)); }
    K.copy(out, this.out);
    return out;
  }
}
