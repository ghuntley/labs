// Performance on principal faces: thirteen mouth shapes that flow into one another, richer and lopsided feelings,
// brows and head that land on stressed syllables, acted cues, and listeners who react to what they hear.
import { clamp, damp, smooth } from '../core/util.js';
import { Face } from './face.js';
import { visemes } from './feel.js';
import { A } from './tune.js';

export const VIS = ['aa', 'eh', 'ee', 'oh', 'oo', 'mm', 'ff', 'th', 'dd', 'kk', 'ch', 'ss', 'rr'];
// How each mouth shape behaves: [gain, how far loudness scales it, how firmly it holds against its neighbours].
const SHAPE = { aa: [1.05, 1, 1], eh: [1.1, .9, 1], ee: [1.1, .6, 1], oh: [1.1, .8, 1.1], oo: [1.15, .4, 1.2], mm: [1, 0, 3], ff: [1.1, 0, 2.5],
  th: [1, .3, 1], dd: [1, .5, .7], kk: [1, .6, .6], ch: [1.1, .2, 1.3], ss: [1, .2, 1.1], rr: [1, .4, 1] };
const ROUND = { oh: .8, oo: 1, ch: .5, rr: .5 }, WIDE = { ee: 1, eh: .5, ss: .5 };

// What the richer faces add to each feeling. Values replace or join those in feel.js.
export const RICH = {
  calm: { smileL: .08 }, dry: { browR: .25, press: .15 }, wry: { browL: .5, smileL: .3, smirk: .8 }, jokey: { cheek: .3, laugh: .15 },
  warm: { cheek: .25, worry: .1 }, tender: { worry: .3, sad: .15 }, joy: { laugh: .35, cheek: .4, grin: .2 }, excite: { laugh: .3, grin: .2, browL: .2 },
  triumph: { smileL: .3, glower: .2, grin: .3 }, smug: { browL: .8, smileL: .4, smirk: 1, cheek: .2, blink: .25 }, sly: { sneerL: .35, glower: .3, frown: .2 },
  pompous: { brow: .9, browR: .6, press: .3, blink: .3, smirk: .7, sneerL: .25 }, menace: { glower: .5, sneerL: .4, sneer: 0 }, command: { glower: .4, flare: .4 }, resolve: { press: .5, mm: 0, glower: .3 },
  annoy: { frown: .9, sneerL: .5, sneer: 0, aside: .3, glower: .4 }, anger: { frown: 1.1, shout: .4, glower: .4, flare: .5, grin: 0, wide: .3, sneer: .2 }, outrage: { frown: 1, shout: .6, wide: .8, gasp: .15, flare: .8, jaw: .1, sneer: .2 },
  disgust: { sneer: 1.1, sneerL: .4, wince: .15, glower: .3 }, whine: { worry: .6, sad: .7 }, panic: { fear: .9, wide: .7, sad: .2, grin: .3, jaw: .25 }, fear: { fear: 1, wide: .5, sad: .2, ee: 0 },
  nervous: { fear: .35, worry: .4, sad: .25, grin: .2 }, plead: { worry: .6, sad: .7 }, surprise: { gasp: .8, wide: .6, jaw: 0, oo: 0, brow: .4 },
  confuse: { browL: .8, glower: .3, aside: -.4, smirk: .2, frown: .15 }, awe: { gasp: .4, jaw: .1 }, curious: { browR: .6, brow: .3 }, think: { aside: .5, browR: .5, press: .3, pout: 0 },
  relief: { worry: .3, sad: .1, cheek: .2 }, sad: { worry: .5, sad: .8 }, weary: { worry: .3 }, sleepy: { worry: .1 }, pain: { wince: 1, frown: .3, sad: .2, sneer: 0, squint: .2, grin: 0 },
  flirt: { smileL: .4, browR: .4, smirk: .4 }, solemn: { press: .3, worry: .2 }, sneaky: { sneerL: .3, browL: .3 }, manic: { laugh: .5, grin: .3 }, hope: { worry: .3, sad: .1 },
};
const FLUSH = { anger: .8, outrage: 1, annoy: .4, pain: .5, flirt: .3, whine: .4, manic: .4, panic: .3 };
const PUPIL = { fear: 1, panic: 1, surprise: .8, awe: .8, flirt: .7, tender: .5, anger: -.5, menace: -.6, sly: -.4 };
// Shapes that work the same part of the face share a budget.
const SHARE = [[['smile', 'smirk', 'grin', 'laugh', 'smileL', 'smileR'], 1.5], [['frown', 'sneer', 'sneerL', 'glower', 'shout', 'wince'], 1.9], [['frown', 'glower', 'squint', 'sneer'], 1.5], [['wide', 'brow', 'browL', 'browR', 'gasp', 'fear', 'worry'], 1.9],
  [['sad', 'worry', 'fear'], 1.3], [['squint', 'cheek', 'wince'], 1.2], [['jaw', 'gasp', 'shout', 'laugh'], 1.0]];
// How much each held shape gives way to speech, and to closed lips.
const YIELD = { jaw: .8, pout: .8, grin: .7, laugh: .6, shout: .65, gasp: .75, press: 1, mm: 1, smile: .3, smirk: .35, smileL: .3, smileR: .3, wince: .5, fear: .4, sneer: .55, sneerL: .6, flare: .4, aside: .6, aa: 1, oo: 1, ee: 1 };
const OPENS = ['jaw', 'grin', 'laugh', 'shout', 'gasp', 'aa', 'oo', 'ee', 'sneer', 'sneerL', 'wince', 'fear'];
// How far each shape drops the jaw, in units of the `jaw` shape.
const JAW = { jaw: 1, laugh: .5, shout: .8, gasp: .6, grin: .1, fear: .15, aa: .52, eh: .34, ee: .15, oh: .43, oo: .12, th: .2, dd: .2, kk: .28, ch: .12, rr: .18 };
const VISET = new Set(VIS);
// Brows move first, mouths after.
const QUICK = new Set(['wide', 'brow', 'browL', 'browR', 'worry', 'glower', 'gasp', 'fear', 'flare']);

// Cues: face, and how the head and shoulders move. env(u, t) shapes it over the line.
const pulse = (t, a, d) => smooth(t / a) * (1 - smooth((t - a) / d));
export const CUES = {
  laugh: { f: { laugh: .8, cheek: .5 }, env: (u, t) => .55 + .45 * Math.abs(Math.sin(t * 13)), head: (t, e) => [-.08 * e + Math.sin(t * 26) * .02, 0, .04], sh: t => .06 * Math.abs(Math.sin(t * 13)), open: 1.1 },
  sigh: { f: { worry: .4, blink: .3 }, env: (u, t) => pulse(t, .3, 1.6), head: (t, e) => [.08 * e, 0, .05 * e], sh: (t, e) => -.08 * e },
  gasp: { f: { gasp: .9 }, env: (u, t) => pulse(t, .08, 1.2), head: (t, e) => [-.1 * e, 0, 0], sh: (t, e) => .15 * e },
  whisper: { f: { brow: .2, squint: .15 }, env: () => 1, open: .55, lean: .08 },
  shout: { f: { shout: .6, flare: .8 }, env: () => 1, open: 1.3, lean: .08 },
  sob: { f: { worry: .8, wince: .4, sad: .4 }, env: (u, t) => .7 + .3 * Math.sin(t * 9), head: (t, e) => [.1 * e, 0, 0], sh: t => .08 + .05 * Math.sin(t * 9) },
  shrug: { f: { brow: .5, press: .3, aside: .3 }, env: (u, t) => pulse(t, .2, 1.2), head: (t, e) => [0, 0, .12 * e], sh: (t, e) => .2 * e },
  nod: { f: {}, env: (u, t) => pulse(t, .1, 1), head: (t, e) => [Math.max(0, Math.sin(t * 12)) * .12 * e, 0, 0] },
  sing: { f: { brow: .4, smile: .3 }, env: () => 1, head: t => [-.06, Math.sin(t * 2.2) * .08, Math.sin(t * 2.2) * .1], open: 1.25 },
  pant: { f: { jaw: .25, worry: .4 }, env: (u, t) => .6 + .4 * Math.sin(t * 11), sh: t => .08 * Math.sin(t * 11), head: t => [Math.sin(t * 11) * .02, 0, 0] },
  groan: { f: { wince: .6, worry: .4 }, env: (u, t) => .6 + .4 * pulse(t, .2, 1.5), head: (t, e) => [-.1 * e, 0, .1 * e] },
  sniff: { f: { flare: 1, sneer: .3 }, env: (u, t) => pulse(t, .1, .8) * (.6 + .4 * Math.sin(t * 30)), head: (t, e) => [-.08 * e, 0, 0] },
  chew: { f: { cheek: .2 }, env: () => 1, chew: 1, open: .7 },
  yawn: { f: { jaw: .8, squint: .8, brow: .4 }, env: (u, t) => pulse(t, .5, 1.5), head: (t, e) => [-.15 * e, 0, 0] },
  scoff: { f: { sneerL: .7, smirk: .5, browL: .5 }, env: (u, t) => .4 + .6 * pulse(t, .1, 1), head: (t, e) => [-.06 * e, .12 * e, 0] },
  wince: { f: { wince: .9 }, env: (u, t) => .5 + .5 * pulse(t, .08, 1.2), head: (t, e) => [.05 * e, -.12 * e, .08 * e], sh: (t, e) => .12 * e },
};

const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// The beat nearest ahead or just past. Returns { k, i, d } with d = time since the beat.
export function beatNear(beats, t, lead = .18, tail = .45) {
  let best = null;
  if (beats) for (let i = 0; i < beats.length; i++) {
    const d = t - beats[i].t; if (d < -lead) break; if (d > tail) continue;
    const e = beats[i].k * (d < 0 ? smooth(1 + d / lead) : 1 - smooth(d / tail));
    if (!best || e > best.e) best = { e, k: beats[i].k, i, d };
  }
  return best;
}

// Motion of head and shoulders that speech and listening bring. Shared by every face.
// out: { pitch, yaw, roll, sh, lean, beat }
export class Delivery {
  constructor(seed = 0) { this.seed = seed * 100; this.o = { pitch: 0, yaw: 0, roll: 0, sh: 0, lean: 0, beat: 0, react: 0, kind: 0 }; this.line = null; this.n = 0; this.heard = null; this.lag = .25 + hash(seed * 7) * .3; }
  update(dt, talk, lips, hear, heard, energy = .6) {
    const o = this.o; let pitch = 0, yaw = 0, roll = 0, sh = 0, lean = 0, beat = 0, react = 0;
    if (talk && lips) {
      if (talk !== this.line) { this.line = talk; this.n = hash((talk.id || 0) + this.seed) * 50; }
      const b = beatNear(lips.beats, lips.t, A.beatLeadS, A.beatTailS);
      if (b) {
        const r = hash(this.n + b.i), r2 = hash(this.n + b.i + 31), e = b.k * (.5 + energy * .7);
        // a small lift before the stress, a drop onto it
        const hit = b.d < 0 ? -Math.sin((1 + b.d / A.beatLeadS) * Math.PI) * .35 : Math.sin(Math.min(1, b.d / A.beatTailS) * Math.PI) ;
        pitch += hit * A.beatNodRad * e; yaw += (r - .5) * 2 * A.beatTurnRad * e * b.e / Math.max(b.k, .01); roll += (r2 - .5) * 2 * A.beatTurnRad * e * b.e / Math.max(b.k, .01);
        beat = b.e; o.kind = r;
      }
      pitch -= (lips.pitch || 0) * A.pitchTiltRad;
      const u = lips.t / Math.max(.5, talk.dur || 3);
      for (const c of lips.cues || []) { const C = CUES[c]; if (!C) continue; const e = C.env(u, lips.t);
        if (C.head) { const h = C.head(lips.t, e); pitch += h[0]; yaw += h[1]; roll += h[2]; }
        if (C.sh) sh += C.sh(lips.t, e); if (C.lean) lean += C.lean; }
    } else if (hear && heard) {
      // listeners answer the speaker's stresses a moment later
      const t = (hear.t || 0) - this.lag, b = beatNear(heard.beats, t, .15, .7);
      if (b && hash(this.n + (hear.id || 0) * 3 + b.i) < A.listenReactK) {
        const e = b.k * (b.d < 0 ? 0 : Math.sin(Math.min(1, b.d / .7) * Math.PI));
        pitch += Math.max(0, Math.sin(Math.max(0, b.d) * 11)) * A.listenNodRad * e; react = e; o.kind = hash(b.i + this.seed);
      }
      const u = (hear.t || 0) / Math.max(.5, hear.dur || 3);
      roll += (hash((hear.id || 0) + this.seed) - .5) * .12 * smooth(u * 2);
      if (heard.cues?.includes('laugh')) { sh += .03 * Math.abs(Math.sin(t * 12)) * smooth(u * 3); }
      if (heard.cues?.includes('shout') || heard.cues?.includes('gasp')) { const e = pulse(Math.max(0, t), .1, .8); lean -= .06 * e; pitch -= .05 * e; }
    }
    const r = 18;
    o.pitch = damp(o.pitch, pitch, r, dt); o.yaw = damp(o.yaw, yaw, 8, dt); o.roll = damp(o.roll, roll, 6, dt); o.sh = damp(o.sh, sh, 14, dt); o.lean = damp(o.lean, lean, 5, dt);
    o.beat = damp(o.beat, beat, 20, dt); o.react = damp(o.react, react, 10, dt);
    return o;
  }
}

export class Performer extends Face {
  constructor(head, rnd) {
    super({ face: head.face, meta: {} }, head.W, rnd);
    this.head = head; this.names = head.face.names; this.V = {}; this.carry = { round: 0, wide: 0 }; this.side = rnd() < .5 ? 1 : -1; this.age = 0; this.emo = null; this.t = rnd() * 10;
    for (const v of VIS) this.V[v] = 0;
  }
  // Mouth shapes for this instant, with the rounding of neighbouring sounds carried across consonants.
  speak(dt, L, gain) {
    const V = this.V, w = L.w, loud = clamp(L.open * 1.3, 0, 1);
    let round = 0, wide = 0, sum = 0;
    for (const v of VIS) { round += (ROUND[v] || 0) * w[v]; wide += (WIDE[v] || 0) * w[v]; }
    // look ahead: lips round before an o or u arrives
    const soon = L.until < A.coartS ? (1 - L.until / A.coartS) : 0;
    round = Math.max(round, (ROUND[L.next] || 0) * soon);
    this.carry.round = damp(this.carry.round, round, round > this.carry.round ? 30 : 10, dt); this.carry.wide = damp(this.carry.wide, wide, wide > this.carry.wide ? 30 : 12, dt);
    const shut = clamp(Math.max(w.mm * 1.6, L.vis === 'mm' ? 1 : 0), 0, 1), bite = clamp(Math.max(w.ff * 1.5, L.vis === 'ff' ? .9 : 0), 0, 1) * (1 - shut);
    const tgt = this.tgt ||= {};
    for (const v of VIS) {
      const [g, dep, hold] = SHAPE[v];
      let x = Math.min(1.2, w[v] * (hold > 1 ? 1.25 : 1.15)) * g * (1 - dep + dep * (.45 + .75 * loud)) * (v === 'mm' || v === 'ff' ? 1 : gain);
      if (v === 'dd' || v === 'kk' || v === 'th') x *= 1 - .6 * Math.max(this.carry.round, this.carry.wide * .6);
      tgt[v] = x; if (v !== 'mm' && v !== 'ff') sum += x;
    }
    tgt.oo = Math.max(tgt.oo, this.carry.round * .5 * Math.min(1, w.dd + w.kk + w.th + w.ss + w.rr));
    tgt.ee = Math.max(tgt.ee, this.carry.wide * .3 * (w.dd + w.kk + w.th > .2 ? 1 : 0));
    const norm = sum > 1.1 ? 1.1 / sum : 1;
    for (const v of VIS) {
      let x = v === 'mm' ? shut : v === 'ff' ? bite : tgt[v] * norm * (1 - shut) * (1 - bite * .8);
      const fast = v === 'mm' || v === 'ff' || shut > .5;
      V[v] = damp(V[v], x, fast ? A.lipShutPerS : x > V[v] ? A.lipOpenPerS : A.lipClosePerS, dt);
    }
    this.shut = V.mm;
    return V;
  }
  update(dt, s) {
    const R = this.rnd, b = s.mood?.b || {}, L = s.talk ? s.lips : null, D = s.delivery;
    this.t += dt;
    // loudness, stress and beat as every face keeps them
    const keep = this.W; this.W = null; super.update(dt, s); this.W = keep;
    const emo = s.mood?.emo || null;
    if (emo !== this.emo) { this.emo = emo; this.age = 0; }
    this.age += dt;

    // ---- feeling, which lands hard and then settles, and swells again through a line
    let k = (s.mood ? s.mood.k : 0) * (s.k ?? 1) * A.feelK * A.richK;
    const onset = 1 + A.onsetK * Math.exp(-this.age * 2.5) * (this.age > 0 ? 1 : 0);
    let arc = 1;
    if (s.talk && s.talk.dur > 1 && s.talk.dur < 60) { const u = clamp((s.talk.t || 0) / s.talk.dur, 0, 1); arc = .85 + .3 * Math.sin(u * Math.PI * .9); }
    else if (s.hear && s.hear.dur > 1 && s.hear.dur < 60) arc = .6 + .7 * smooth((s.hear.t || 0) / s.hear.dur);
    k *= (s.snap ? 1 : onset) * arc * (1 - .12 * smooth((this.age - 4) / 6));
    const W = this.want; for (const n in W) W[n] = 0;
    if (s.rest) for (const n in s.rest) W[n] = s.rest[n] * (s.mood ? .4 : 1);
    if (s.mood) {
      const rich = RICH[emo] || {};
      for (const n in s.mood.face) W[n] = Math.max(W[n] || 0, (rich[n] ?? s.mood.face[n]) * k);
      for (const n in rich) if (s.mood.face[n] === undefined) W[n] = rich[n] * k;
      // nobody's face is even
      const asym = .12 * Math.min(1, k); const sd = this.side > 0 ? 'L' : 'R';
      if (W.smile > .2) W['smile' + sd] = (W['smile' + sd] || 0) + asym;
      if (W.brow > .2) W['brow' + sd] = (W['brow' + sd] || 0) + asym;
    }
    let over = 0;
    if (s.over) { for (const n in s.over) over = Math.max(over, s.over[n]); if (over > 0) { for (const n in W) W[n] *= 1 - Math.min(.8, over); for (const n in s.over) W[n] = Math.max(W[n] || 0, s.over[n]); } }
    const add = (n, v) => { W[n] = (W[n] || 0) + v; };

    // ---- cues
    let gain = (s.mood ? s.mood.open : 1) * A.lipK, chew = 0;
    if (L?.cues?.length) { const u = L.t / Math.max(.5, s.talk.dur || 3);
      for (const c of L.cues) { const C = CUES[c]; if (!C) continue; const e = C.env(u, L.t); for (const n in C.f) W[n] = Math.max(W[n] || 0, C.f[n] * e); if (C.open) gain *= C.open; if (C.chew) chew = 1; } }

    this.tk = s.snap ? +!!s.talk : damp(this.tk || 0, s.talk ? 1 : 0, 8, dt);
    for (const n in YIELD) if (W[n] && !(s.over?.[n] && !L)) W[n] *= 1 - this.tk * YIELD[n] * (s.over?.[n] ? .5 : 1);

    // ---- speech in the upper face
    const cross = Math.min(1, (W.frown || 0) + (W.glower || 0) + (W.shout || 0));
    const beat = L ? (D ? D.beat : this.beat) : this.beat, kind = D ? D.kind : .5;
    if (beat > .01) {
      const g = beat * A.beatBrowK;
      if (cross > .4) { add('glower', g * .4); add('flare', g * .3); add('wide', g * .3); }
      else if (kind < .3) add(this.side > 0 ? 'browL' : 'browR', g * 1.3);
      else if (kind < .45) add('squint', g * .6);
      else { add('brow', g); add('wide', g * .35); }
      if ((W.smile || 0) > .3) add('cheek', g * .6);
    }
    if (L) { add('brow', Math.max(0, L.pitch) * .15 * (1 - cross)); add('cheek', this.open * .12); add('flare', this.open * .15 * cross); }

    // ---- listening
    if (s.hear && !s.talk) {
      const r = D ? D.react : 0, cues = s.heard?.cues || [];
      if (r > .01) { if (cross > .3) add('glower', r * .5); else if (kind < .5) add('brow', r * .5); else add(this.side > 0 ? 'browR' : 'browL', r * .6); }
      const u = smooth(((s.hear.t || 0) - .4) / .8);
      if (cues.includes('laugh')) { add('smile', .5 * u); add('cheek', .3 * u); }
      if (cues.includes('gasp') || cues.includes('shout')) { add('wide', .5 * u); add('brow', .3 * u); }
      if (cues.includes('sob') || cues.includes('wince') || cues.includes('groan')) add('worry', .5 * u);
      if (cues.includes('whisper')) add('squint', .3 * u);
    }
    // a face at rest is never quite still
    const idle = Math.sin(this.t * .7) * Math.sin(this.t * .31 + 1);
    add(this.side > 0 ? 'browL' : 'browR', Math.max(0, idle) * .08); if (!s.talk) add('press', Math.max(0, -idle) * .15);
    if (s.tongue > .05) W.tongue = s.tongue;

    for (const [names, max] of SHARE) {
      let sum = 0; for (const n of names) sum += Math.min(1.2, Math.max(0, W[n] || 0));
      if (sum > max) for (const n of names) if (W[n] > 0) W[n] = Math.min(1.2, W[n]) * max / sum;
    }

    // ---- blinks and eyes
    this.blinkT -= dt * (b.blink || 1);
    if (this.blinkT < -A.blinkS) { if (!this.twice && R() < .15) { this.twice = true; this.blinkT = .08; } else { this.twice = false; this.blinkT = A.blinkEveryS * (.5 + R()); } }
    if (Math.abs(s.lookErr || 0) > .5 && this.blinkT > .3 && R() < dt * 6) this.blinkT = 0;
    // people blink as they finish a phrase
    if (this.wasTalk && !s.talk && this.blinkT > .5 && R() < .5) this.blinkT = 0; this.wasTalk = !!s.talk;
    const bu = -this.blinkT / A.blinkS;
    const shut = s.shut ? 1 : bu > 0 ? (bu < .35 ? smooth(bu / .35) : 1 - smooth((bu - .35) / .65)) : 0;
    this.gT -= dt * (b.dart || 1);
    if (this.gT < 0) {
      const engaged = s.talk || s.hear; this.gT = (engaged ? .4 : .6) + R() * 2;
      const wide = (b.dart || 1) > 1.4 ? 1.6 : engaged ? .45 : 1;
      // in talk the eyes move between the other's eyes and mouth, and leave now and then to think
      if (s.talk && R() < .15) { this.tx = (R() < .5 ? -1 : 1) * .6; this.ty = .4; this.gT = .5 + R() * .5; }
      else { this.tx = R() < .3 ? 0 : (R() - .5) * .9 * wide; this.ty = (R() - .5) * .5 * wide; }
    }
    const gx = clamp(this.tx + (s.lookErr || 0) * 2.5 + (s.gazeX || 0), -1, 1), gy = clamp(this.ty + (s.up || b.up || 0) - (s.pitchErr || 0) * 2, -1, 1);
    this.gx = damp(this.gx, s.shut ? 0 : gx, s.snap ? 1e3 : A.dartPerS, dt); this.gy = damp(this.gy, s.shut ? 0 : gy, s.snap ? 1e3 : A.dartPerS, dt);

    // ---- lips
    let V = this.V;
    if (L) this.speak(dt, L, gain);
    else {
      const C = s.talk ? visemes(this.open * A.mouthK, this.tone, this.lips, this.close) : {};
      for (const v of VIS) V[v] = damp(V[v], C[v] || 0, 30, dt);
      V.jaw = C.jaw || 0; this.shut = V.mm; this.carry.round = this.carry.wide = 0;
    }
    if (L) V.jaw = damp(V.jaw || 0, Math.max(0, L.open * gain - .8) * .6 * (1 - this.shut), 20, dt);

    const out = this.W; out.fill(0);
    const rate = s.snap ? 1e3 : over > .2 ? 18 : A.feelPerS;
    for (const n in this.cur) if (W[n] === undefined) W[n] = 0;
    for (const n in W) {
      const i = this.at[n]; if (i === undefined) continue;
      const lim = n === 'aside' ? clamp(W[n], -1, 1) : clamp(W[n], 0, 1.2);
      const r = QUICK.has(n) ? rate * 1.5 : lim < (this.cur[n] || 0) ? rate * .7 : rate;
      const v = this.cur[n] = damp(this.cur[n] || 0, lim, r, dt);
      out[i] = Math.abs(v) < .005 ? 0 : v;
    }
    // closed lips win over any feeling that holds the mouth open
    const cl = Math.max(this.shut || 0, V.ff * .7), rnd_ = Math.max(V.oo, V.oh);
    if (cl > .01) for (const n of OPENS) out[this.at[n]] *= 1 - cl * .9;
    if (rnd_ > .01) for (const n of ['smile', 'smirk', 'grin', 'laugh', 'smileL', 'smileR']) out[this.at[n]] *= 1 - rnd_ * .5;
    // held feelings and speech share one jaw
    let held = 0; for (const n in JAW) held += out[this.at[n]] * JAW[n];
    let said = (V.jaw || 0); for (const v of VIS) said += V[v] * (JAW[v] || 0);
    const room = held + said > A.jawMax ? Math.max(.3, (A.jawMax - said) / Math.max(held, 1e-3)) : 1;
    if (room < 1) for (const n in JAW) if (!VISET.has(n)) out[this.at[n]] *= room;
    for (const v of VIS) { const i = this.at[v]; out[i] = Math.min(1.3, out[i] + V[v]); }
    out[this.at.jaw] = Math.min(1.2, out[this.at.jaw] + (V.jaw || 0) + (chew ? .12 + .1 * Math.sin(this.t * 9) : 0));
    if (chew) out[this.at.aside] += Math.sin(this.t * 4.5) * .4;
    const bi = this.at.blink; out[bi] = Math.min(1, Math.max(shut, out[bi]));
    // lids that are closing cannot also be wide
    if (out[bi] > .3) { const q = 1 - smooth((out[bi] - .3) / .6); for (const n of ['wide', 'squint']) out[this.at[n]] *= q; for (const n of ['gasp', 'fear', 'wince']) out[this.at[n]] *= .4 + .6 * q; }
    out[this.at.gaze] = this.gx; out[this.at.look] = this.gy * (1 - out[bi]);
    const X = this.head.extra;
    if (X) { X.flush = damp(X.flush, (FLUSH[emo] || 0) * Math.min(1, k), s.snap ? 1e3 : 1.5, dt); X.pupil = damp(X.pupil, PUPIL[emo] || 0, s.snap ? 1e3 : 3, dt); }
  }
}
