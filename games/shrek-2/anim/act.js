// A biped's performance in conversation: a plan of gestures for each line, timed so strokes land on
// stressed words, the bearing of the mood, and the reactions of those listening.
import { clamp, lerp, damp, smooth, rng, hash } from '../core/math.js';
import { C, A, ARM0, ARMN, LEG0, LEGN, SIZE, mix } from './body.js';
import { Pose, sin, nz, ease } from './pose.js';
import { clip, at, frameBuf, fitArm, M, MA0, MAN, layer, BANK } from './motion.js';
import { GESTURES as G, ONE_ARM, SETS, MOOD_SETS, FLAVOUR, CUES } from './talk.js';
import { stressAt, clauseAt } from './speech.js';
import { moodOf } from './life.js';
import { Spring } from './steps.js';
import { gripOf } from './hold.js';
import { ANIM as T } from './tuning.js';

// Bearing per mood family: [bend, nod, tilt, shrug, hunch, shift forward, drop, bounce, rate, density]
const BEAR = {
  calm: [0.02, 0, 0.04, 0, 0, 0, 0, 0, 1, 0.7],
  warm: [0.06, 0.02, 0.1, 0.02, 0.03, 0.4, 0, 0, 0.9, 0.75],
  bright: [-0.04, -0.05, 0.08, 0.04, -0.03, 0.4, 0, 0.5, 1.1, 1],
  smug: [-0.07, -0.08, 0.1, 0, -0.06, -0.3, 0, 0, 0.95, 0.8],
  grand: [-0.1, -0.1, 0.06, 0.02, -0.1, 0, 0, 0.2, 1, 1.1],
  angry: [0.08, 0.02, 0.03, 0.1, 0.08, 1, 0.05, 0, 1.2, 1.15],
  cross: [0.04, 0.03, 0.06, 0.03, 0.02, 0.3, 0, 0, 1.1, 0.8],
  urgent: [0.08, -0.02, 0.03, 0.05, 0.05, 0.9, 0.04, 0.2, 1.2, 1.05],
  fear: [-0.06, 0.04, 0.06, 0.16, 0.12, -0.8, 0.05, 0.3, 1.2, 1],
  plead: [0.1, -0.08, 0.1, 0.12, 0.08, 0.7, 0.05, 0, 1, 0.95],
  sad: [0.06, 0.06, 0.06, -0.03, 0.1, -0.2, 0.03, 0, 0.8, 0.45],
  shock: [-0.1, -0.06, 0.04, 0.14, -0.02, -0.8, 0, 0.2, 1.2, 0.9],
  doubt: [-0.03, 0, 0.14, 0.1, 0, -0.2, 0, 0, 1, 0.8],
  flat: [0.04, 0.04, 0.06, -0.03, 0.04, 0, 0.02, 0, 0.85, 0.4],
};
const HOSTILE = new Set(['angry', 'cross', 'urgent']);
// Families each manner of speaking borrows from.
const BORROW = { gruff: 'cross', suave: 'smug', grand: 'grand', prim: 'smug', fussy: 'fear', poised: 'warm', lively: 'bright', flat: 'flat' };
// The hand a character keeps on the hip while talking with the other.
const PARKED = { swagger: 1, preen: -1 };

// What a listener does with a mood: posture choices, reaction choices, clip, [bend, nod, shrug].
const HEAR = {
  calm: { pose: ['rest', 'ponder', 'onehip', 'prim'], re: ['nod', 'nod', 'tilt'], clip: 'calm', b: [0.03, 0, 0] },
  warm: { pose: ['rest', 'prim', 'hearts', 'collar'], re: ['nod', 'tilt', 'melt'], clip: 'warm', b: [0.05, 0.02, 0.02] },
  bright: { pose: ['rest', 'clasp', 'onehip', 'prim'], re: ['nod', 'laugh', 'bounce'], clip: 'bright', b: [0, -0.03, 0.02] },
  smug: { pose: ['fold', 'onehip', 'hips', 'rest'], re: ['roll', 'tilt', 'shake', 'sigh'], clip: 'smug', b: [-0.03, -0.02, 0] },
  grand: { pose: ['rest', 'fold', 'prim', 'onehip'], re: ['nod', 'roll', 'lean'], clip: 'calm', b: [-0.02, -0.04, 0] },
  angry: { pose: ['guard', 'fold', 'hug', 'fists', 'rest'], re: ['flinch', 'recoil', 'bristle'], clip: 'cross', b: [-0.06, 0.02, 0.08] },
  cross: { pose: ['fold', 'hips', 'rest', 'fret'], re: ['recoil', 'shrug', 'shake', 'bristle'], clip: 'cross', b: [-0.03, 0, 0.03] },
  urgent: { pose: ['rest', 'ready', 'fists', 'onehip'], re: ['nod', 'lean', 'startle'], clip: 'calm', b: [0.06, 0, 0.03] },
  fear: { pose: ['collar', 'calm', 'rest', 'clasp'], re: ['lean', 'startle', 'nod'], clip: 'fear', b: [0.05, 0, 0.05] },
  plead: { pose: ['rest', 'fold', 'collar', 'ponder'], re: ['tilt', 'melt', 'sigh'], clip: 'warm', b: [0.02, 0.03, 0] },
  sad: { pose: ['prim', 'collar', 'hug', 'rest'], re: ['melt', 'nod', 'sigh'], clip: 'warm', b: [0.06, 0.08, 0] },
  shock: { pose: ['rest', 'gasp', 'collar'], re: ['startle', 'lean', 'recoil'], clip: 'bright', b: [0, -0.03, 0.06] },
  doubt: { pose: ['ponder', 'rest', 'onehip'], re: ['shrug', 'tilt', 'shake'], clip: 'calm', b: [0, 0, 0.04] },
  flat: { pose: ['rest', 'fold', 'ponder', 'ear'], re: ['nod', 'lean', 'sigh'], clip: 'calm', b: [0.05, 0, 0] },
};
const HEAR_MOOD = { joking: ['laugh', 'laugh', 'roll'], amused: ['laugh', 'nod'], menacing: ['flinch', 'recoil'], sarcastic: ['roll', 'sigh', 'shake'], whisper: ['lean'], disgusted: ['recoil'], flirty: ['melt', 'tilt', 'recoil'], cold: ['flinch', 'bristle'], commanding: ['nod', 'nod'] };
const HEAR_FACE = { laugh: ['laugh', 0.5], roll: ['bored', 0.5], flinch: ['fear', 0.5], startle: ['surprise', 0.6], bristle: ['angry', 0.5], melt: ['love', 0.35], sigh: ['bored', 0.35], shrug: ['confused', 0.35] };
const OWN_HEAR = { gruff: ['fold', 'hips', 'rest'], suave: ['onehip', 'ponder', 'fold'], grand: ['nails', 'hips', 'fold'], prim: ['prim', 'steeple', 'onehip'], fussy: ['fret', 'rub', 'pat'], poised: ['prim', 'collar', 'onehip'], lively: ['clasp', 'rest', 'hips'], flat: ['fold', 'rest'] };
// Reactions to a hostile line from someone who gives as good as they get.
const TOUGH = new Set(['gruff', 'suave', 'grand', 'prim']);
const RE_CLIP = { nod: 'react_yes', shake: 'react_no', recoil: 'react_no2', laugh: 'react_laugh', shrug: 'react_shrug' };
const RE_ARMS = { laugh: 'belly', flinch: 'guard', startle: 'gasp', shrug: 'shrug', melt: 'self', bristle: 'fists' };
const RE_DUR = { nod: 0.9, shake: 1, tilt: 1.4, laugh: 1.4, bounce: 0.9, roll: 1.3, sigh: 1.5, flinch: 0.7, recoil: 1.1, bristle: 1.3, lean: 1.4, startle: 0.8, melt: 1.5, shrug: 1.1 };

const pools = {};
function pool(f, fem) {
  const key = `talk_${f}_${fem ? 'f' : 'm'}`;
  if (!clip(key + '1')) return null;
  return (pools[key] ||= Object.values(BANK.clips).filter(c => c.name.startsWith(key) && /\d$/.test(c.name)).sort((a, b) => a.e - b.e));
}

// Postures in which only one hand is free, and how much of the trunk may join in.
const ONE_HAND = /^(sit_table|sit_eat|sit_drive|sit_throne|ride|ride_gallop|ride_shoulder|hands_hips|idle_proud|kneel|lean|crouch)$/;

const buf = frameBuf();
const BODY = [C.bend, C.twist, C.lean, C.nod, C.turn, C.tilt, C.shL, C.shR, C.fwdL, C.fwdR];

export class Acting {
  constructor(D) {
    this.D = D; this.B = D.B; this.st = D.st;
    this.Q = new Pose(D.B); this.Q2 = new Pose(D.B); this.cur = new Float32Array(SIZE);
    this.nod = new Spring(); this.push = new Spring(); this.sway = new Spring(); this.bob = new Spring();
    this.recent = []; this.armsT = [0, 0]; this.took = [0, 0];
    this.reset();
  }
  reset() {
    this.line = null; this.plan = null; this.holdW = 0; this.idle = 9; this.rw = 0; this.ready = null; this.tiltS = this.turnS = this.stepW = 0; this.R = null; this.lnext = null; this.lclip = null; this.w = 0; this.armW = [0, 0]; this.t = 0; this.on = false; this.bi = -1;
    this.bear = [0, 0, 0, 0, 0, 0, 0, 0]; this.step = 0; this.stepSide = 1; this.stepGoal = 0; this.tiltG = 0; this.turnG = 0; this.cl = -1;
    this.heard = null; this.lpose = null; this.lw = 0; this.re = null; this.reT = 0; this.reCool = 0; this.lb = [0, 0, 0];
    for (const s of [this.nod, this.push, this.sway, this.bob]) s.reset();
  }

  // Whether anything is still playing out.
  busy() { return this.w > 0.002 || this.rw > 0.01 || this.lw > 0 || !!this.re || !!this.lpose || this.D.life.talk > 0.01 || this.D.life.listen > 0.01 || this.idle < 1.5; }

  // ------------------------------------------------------------ planning
  make(L, S) {
    const D = this.D, c = D.c, st = this.st, mood = L.mood || 'neutral', fam = moodOf(mood).f, B = BEAR[fam] || BEAR.calm, d = S.dir;
    const r = rng(hash(String(L.id || '') + (L.text || '')) + Math.floor(c.seed * 100));
    const power = L.power ?? 0.6;
    let e = moodOf(mood).e * (0.55 + power * 0.75) * st.energy * T.talkAmp;
    if (d.hush) e *= 0.7; if (d.loud) e *= 1.15; if (d.dry || d.icy) e *= 0.75; if (d.bounce) e *= 1.15;
    const hostile = HOSTILE.has(fam) ? 1 : 0;
    const seated = !!(c.pose && /^(sit|ride|kneel|crouch)/.test(c.pose)), one = ONE_HAND.test(c.pose || '') || D.moving > 0.5;
    const free = c.prop && !c.propL && gripOf(c.prop) === 'wand' && r() < 0.5 ? -1 : c.prop && !c.propL ? 1 : c.propL && !c.prop ? -1 : 0;
    const parked = !free && !seated ? PARKED[st.idle] || 0 : 0;
    const rate = B[8] * (d.fast ? 1.15 : d.slow ? 0.85 : 1) * clamp(1.1 - st.weight * 0.1, 0.8, 1.1);
    let density = B[9] * (0.6 + power * 0.6) * st.energy * (d.dry || d.icy || d.hush ? 0.6 : 1);
    const gap = lerp(T.gestureGapSec[1], T.gestureGapSec[0], clamp(density - 0.3));

    // Choose which beats carry a gesture: the strongest first.
    // Walk through the line, taking the strongest beat in each stretch.
    const worth = b => b[1] + (b[2]?.cue ? 0.15 : 0) + (b === S.peak ? 0.2 : 0);
    const chosen = [], beats = S.beats.filter(b => b[0] <= S.dur);
    let from = -1;
    while (beats.length) {
      const win = beats.filter(b => b[0] >= from && b[0] < Math.max(from, 0) + (chosen.length || from > 0 ? gap * 1.1 : 1.1));
      if (!win.length) { const nx = beats.find(b => b[0] >= from); if (!nx) break; from = nx[0]; continue; }
      const b = win.reduce((x, y) => (worth(y) > worth(x) ? y : x));
      if (b === S.peak || r() < density + (chosen.length ? 0.1 : 0.35)) { chosen.push(b); from = b[0] + gap; }
      else from = b[0] + gap * 0.6;
    }

    const set = MOOD_SETS[mood] || SETS[fam] || SETS.calm, flav = FLAVOUR[st.talk] || FLAVOUR.plain;
    const special = !!(MOOD_SETS[mood]);
    let side = free || (parked ? -parked : r() < 0.6 ? -1 : 1);
    const items = [];
    const fresh = list => { const ok = list.filter(n => !this.recent.includes(n) && !(one && !ONE_ARM.has(n)) && !(seated && FLOORISH.has(n)) && !(e < 0.95 && LOUD.has(n))); const l = ok.length ? ok : list.filter(n => !(e < 0.95 && LOUD.has(n))).length ? list.filter(n => !(e < 0.95 && LOUD.has(n))) : list; const n = r.pick(l); this.recent.push(n); if (this.recent.length > 5) this.recent.shift(); return n; };
    chosen.forEach((b, i) => {
      const [t, s, w] = b;
      // A cue on a nearby word counts too.
      let cue = w?.cue;
      if (!cue && w) for (const j of [w.i - 1, w.i + 1]) { const o = S.words[j]; if (o?.cue && o.cl === w.cl && !WEAKCUE.has(o.cue)) { cue = o.cue; break; } }
      if (!free && !parked && !one && r() < 0.3) side = -side;
      let name = null, k = null;
      if (i === 0 && d.hush && (mood === 'whisper' || fam === 'smug') && r() < 0.6) name = 'hush';
      else if (i === 0 && d.loud && /call/.test(String(L.dir).toLowerCase()) && r() < 0.6) name = 'call';
      else if (S.laugh && cue === 'laugh') name = 'belly';
      else if (cue && r() < T.authoredShare * (WEAKCUE.has(cue) ? 0.5 : 1.3) * (MOODY.has(fam) ? 0.6 : 1)) name = fresh(MOODY.has(fam) && !KEEP.has(cue) ? set : CUES[cue][hostile]);
      else if (w && S.clauses[w.cl]?.q && w.top && !MOODY.has(fam) && r() < 0.35) name = fresh(CUES.ask[hostile]);
      if (!name) {
        const share = (special ? 0.5 : 0.3) + (this.B.stout > 0.6 || st.stiff > 0.4 ? 0.2 : 0) + (b === S.peak ? 0.15 : 0);
        const src = r() < 0.2 && BORROW[st.talk] && fam !== 'sad' && fam !== 'angry' ? BORROW[st.talk] : fam;
        const P = pool(src, st.fem) || pool(src, !st.fem);
        if (!P || r() < share) name = fresh(r() < 0.3 && fam !== 'sad' ? flav : set);
        else {
          // Stronger beats take livelier phrases.
          const want = clamp(s * 0.6 + (e - 0.5) * 0.6 + (r() - 0.5) * 0.5);
          let j = Math.round(want * (P.length - 1));
          for (let n = 0; n < P.length && this.recent.includes(P[j].name); n++) j = (j + 3) % P.length;
          k = P[j]; this.recent.push(k.name); if (this.recent.length > 5) this.recent.shift();
        }
      }
      const hit = Math.max(0.12, t - T.gestureLeadSec);
      const it = { t: hit, s, side, name, clip: k, rate, amp: clamp(0.55 + e * 0.5 + (s - 0.6) * 0.4, 0.5, 1.25) };
      if (k) {
        it.pre = Math.min(k.hit / rate, 0.6); it.post = Math.min((k.dur - k.hit) / rate, 1.3);
        it.mirror = k.hand ? k.hand !== side : r() < 0.4;
        it.arms = one || free || (parked && e < 1.2) || (k.hand && e < 0.6) ? side : 0;
      } else { it.pre = 0.32 / rate; it.post = (0.55 + r() * 0.5) / rate + T.gestureHoldSec * 0.4; it.arms = ONE_ARM.has(name) || one || free ? side : 0; if (parked && !ONE_ARM.has(name) && e < 1.2) it.arms = side; }
      items.push(it);
    });
    // Join gestures that follow closely.
    for (let i = 0; i < items.length; i++) {
      const a = items[i], n = items[i + 1];
      a.t0 = Math.max(i ? items[i - 1].t + 0.2 : -0.1, a.t - a.pre);
      if (i && items[i - 1].join) a.t0 = Math.max(items[i - 1].t + 0.25, a.t - Math.max(a.pre, 0.3));
      if (n && n.t - n.pre - (a.t + a.post) < (e > 0.8 ? 1.8 : 1)) a.join = true;
    }
    for (let i = 0; i < items.length; i++) { const a = items[i]; a.t1 = a.join ? items[i + 1].t0 + T.gestureMixSec : Math.min(a.t + a.post, Math.max(a.t + 0.5, S.end + 0.2)); }

    const bear = B.slice(0, 8);
    if (d.lean) { bear[0] += 0.08; bear[5] += 0.5; } if (d.back) { bear[0] -= 0.08; bear[5] -= 0.6; }
    if (d.proud) { bear[0] -= 0.06; bear[1] -= 0.06; bear[4] -= 0.06; } if (d.shy) { bear[3] += 0.08; bear[4] += 0.08; bear[1] += 0.08; }
    if (d.hush) { bear[0] += 0.07; bear[3] += 0.05; } if (d.sigh || d.tears) { bear[1] += 0.08; bear[6] += 0.02; } if (d.bounce) bear[7] = 1;
    if (d.icy) bear[7] = 0;
    const stepping = !seated && Math.abs(bear[5]) > 0.6 && e > 0.8 && S.dur > 1 && r() < 0.7;
    const ready = !one && !free && !parked && e > 0.6 && S.dur > 1.5 && !(c.prop || c.propL) ? READY[fam] || null : null;
    return { S, L, items, e, fam, bear, side, ready, seated, stepping, seed: r() * 50, shake: S.words.some(w => w.cue === 'no' && w.s > 0.6), tilt: (r() < 0.5 ? 1 : -1) };
  }

  // ------------------------------------------------------------ posing one gesture into Q
  pose(Q, it, t, b) {
    const B = this.B, v = Q.v, u = t - it.t;
    if (it.clip) {
      const k = it.clip; at(k, k.hit + (u > 0.5 ? 0.5 + (u - 0.5) * 0.6 : u) * it.rate, buf);
      const g = T.gestureBig * lerp(0.85, 1.1, clamp(it.amp - 0.4));
      for (let i = 0; i < 2; i++) {
        const a = MA0 + i * MAN, sg = i ? -1 : 1, w = clamp((buf[a + 1] + 0.9) / 0.4), gg = 1 + (g - 1) * w;
        buf[a] = sg * (buf[a] * sg * gg + B.stout * 0.12 * w); buf[a + 1] = -0.6 + (buf[a + 1] + 0.6) * gg + (B.stout * 0.15 + (this.plan?.seated ? 0.15 : 0)) * w; buf[a + 2] = 0.3 + (buf[a + 2] - 0.3) * gg;
      }
      if (it.mirror) mirror(buf);
      const amp = it.amp;
      for (let i = 0; i < 2; i++) {
        const s = i ? -1 : 1; if (it.arms && it.arms !== s) continue;
        fitArm(Q, i, buf, FIT);
        v[ARM0 + i * ARMN + 1] -= b * 0.05 * B.arm;
      }
      v[C.bend] += clamp(buf[M.bend], -0.15, 0.15) * amp; v[C.twist] += clamp(buf[M.twist], -0.3, 0.3) * amp; v[C.lean] += clamp(buf[M.lean], -0.2, 0.2) * amp;
      v[C.nod] += clamp(buf[M.nod], -0.25, 0.25) * 0.7 * amp; v[C.turn] += clamp(buf[M.turn], -0.3, 0.3) * 0.35 * amp; v[C.tilt] += clamp(buf[M.tilt], -0.25, 0.25) * 0.8 * amp;
      v[C.shL] += clamp(buf[M.shL], -0.1, 0.25) * 0.6; v[C.shR] += clamp(buf[M.shR], -0.1, 0.25) * 0.6;
      v[C.hx] += buf[M.hx] * B.leg * amp * 0.6; v[C.hz] += buf[M.hz] * B.leg * amp * 0.6; v[C.hy] += Math.min(0.02, buf[M.hy]) * B.leg * amp * 0.6;
      return;
    }
    // Anticipation, a quick stroke that overshoots, then a slow settle.
    const x = clamp(1 + u / (it.pre * 0.7)), k = x < 1 ? x * x * (3 - 2 * x) : 1 + 0.18 * Math.exp(-u * 7) * Math.sin(Math.min(Math.PI, u * 14)) ;
    const b0 = v[C.bend], n0 = v[C.nod];
    G[it.name](Q, it.side, b, t + it.t * 3, k);
    if (u > 0) for (let i = 0; i < 2; i++) { const o = ARM0 + i * ARMN; v[o + 1] += (sin(t * 2.3 + i) * 0.012 - Math.min(0.05, u * 0.03)) * B.arm; v[o] += sin(t * 1.7 + i * 2) * 0.012 * B.arm; }
    // The trunk turns into a one-armed gesture.
    if (ONE_ARM.has(it.name)) { v[C.twist] -= it.side * 0.05 * Math.min(1, k); v[C.lean] -= it.side * 0.02 * Math.min(1, k); }
    v[C.bend] = b0 + (v[C.bend] - b0) * Math.min(1, it.amp); v[C.nod] = n0 + (v[C.nod] - n0) * 0.8;
  }

  // ------------------------------------------------------------ per frame
  // amt: share of gesturing the stance D0 allows.
  apply(dt, P, amt, D0, fresh) {
    const D = this.D, L = D.life, c = D.c, v = P.v, B = this.B, st = this.st;
    const line = L.line && T.on.talk ? L.line : null;
    if (line && (line !== this.line || (this.plan && this.plan.S !== L.score && (line.t || 0) < 0.4))) {
      if (this.w > 0.05 && this.on) { this.hold = (this.hold || new Float32Array(SIZE)); this.hold.set(this.cur); this.holdW = 1; this.holdK = this.w; this.holdArms = [...this.armW]; this.w = 0; }
      this.line = line; this.plan = this.make(line, L.score); this.t = line.t || 0; this.bi = -1; this.cl = -1;
      this.stepGoal = this.plan.stepping ? Math.sign(this.plan.bear[5]) : 0; this.stepSide = this.plan.side;
      if (this.plan.fam === 'shock') this.push.kick(-1, 2.5);
    }
    if (line) this.t = line.t || 0; else { this.t += dt; this.stepGoal = 0; }
    this.idle = line || L.hearing ? 0 : this.idle + dt;
    const pl = this.plan, stand = !!D0.walk && !D0.lock && D.moving < 0.3, fixed = amt <= 0 && !D0.bear;
    const trunkK = D0.down ? 0.15 : D0.still ? 0.3 : amt > 0 || D0.bear ? 1 : 0.5;

    // ---- bearing of the mood
    const on = line && pl ? 1 : 0, e = pl ? pl.e : 0, ek = clamp(0.4 + e * 0.6, 0.4, 1.3);
    for (let i = 0; i < 8; i++) { const g = on ? pl.bear[i] * ek : 0; this.bear[i] = fresh ? g : damp(this.bear[i], g, on ? 5 : 2.5, dt); }

    if (pl && L.talk > 0.01) {
      const S = pl.S, t = this.t, w = L.talk, br = this.bear, ee = Math.min(1.4, e);
      // beats
      if (line && L.bi !== this.bi && L.bi >= 0 && S.beats[L.bi]) {
        this.bi = L.bi; const s = S.beats[L.bi][1] * ee, sd = (this.bi % 2 ? 1 : -1) * pl.tilt;
        this.nod.kick(s * (pl.fam === 'grand' || pl.fam === 'shock' ? -0.7 : 1), 3.2); this.push.kick(s * (br[0] < -0.03 ? -0.6 : 0.8), 2.4);
        this.sway.kick(sd * s, 1.8); if (br[7] > 0.05 || HOSTILE.has(pl.fam)) this.bob.kick(s, 3);
        this.turnG = sd * 0.08 * s;
      }
      const cl = clauseAt(S, t);
      if (cl && cl.i !== this.cl) { this.cl = cl.i; this.tiltG = (cl.i % 2 ? -1 : 1) * pl.tilt; }
    }
    this.nod.step(0, 3.2, 0.45, dt); this.push.step(0, 2.4, 0.55, dt); this.sway.step(0, 1.8, 0.6, dt); this.bob.step(0, 3, 0.5, dt);
    this.tiltS = damp(this.tiltS || 0, on ? this.tiltG : 0, 4, dt); this.turnS = damp(this.turnS || 0, on ? this.turnG : 0, 5, dt);

    // ---- hands wait in front of the body between gestures
    const rw = line && pl?.ready && amt > 0.6 && this.t < pl.S.end - 0.2 ? 0.75 : 0;
    if (rw) this.ready = pl.ready;
    this.rw = fresh ? rw : damp(this.rw, rw, rw ? 5 : 4, dt);
    if (this.rw > 0.01 && this.ready && amt > 0) {
      const Q = this.Q2; Q.copy(P); G[this.ready](Q, pl?.side || 1, L.beat, L.t, 1);
      this.lay(v, Q.v, BOTH, this.rw * Math.min(1, amt) * (1 - D.moving), false, false);
    }

    // ---- gestures
    let target = 0; const arms = this.armsT;
    if (pl && amt > 0 && pl.items.length) {
      const t = this.t, I = pl.items; let i = -1;
      for (let j = 0; j < I.length; j++) if (t >= I[j].t0 && t < I[j].t1 + T.gestureOutSec) { i = j; if (t < I[j].t1) { if (I[j + 1] && I[j].join && t >= I[j + 1].t0) i = j + 1; break; } }
      if (i >= 0 && line) {
        const it = I[i], prev = i > 0 && I[i - 1].join ? I[i - 1] : null, b = L.beat * Math.min(1.2, e);
        const Q = this.Q; Q.copy(P); this.pose(Q, it, t, b);
        let wa = prev ? 1 : ease((t - it.t0) / Math.max(T.gestureInSec, Math.min(0.35, it.pre)));
        if (!it.join) wa *= 1 - ease((t - it.t1 + T.gestureOutSec * 0.5) / T.gestureOutSec);
        const strength = it.clip ? clamp(0.75 + it.amp * 0.4) : clamp(0.6 + it.amp * 0.5);
        const use = (g, k) => (!g.arms || g.arms === (k ? -1 : 1) ? 1 : 0);
        arms[0] = use(it, 0); arms[1] = use(it, 1);
        if (prev) {
          const m = ease((t - it.t0) / T.gestureMixSec);
          if (m < 1) {
            const Q2 = this.Q2; Q2.copy(P); this.pose(Q2, prev, t, b);
            for (let k = 0; k < 2; k++) {
              const a0 = use(prev, k), a1 = arms[k], o = ARM0 + k * ARMN;
              if (a0 && !a1) for (let j = 0; j < ARMN; j++) Q.v[o + j] = Q2.v[o + j];
              if (!a0 && a1) for (let j = 0; j < ARMN; j++) Q2.v[o + j] = Q.v[o + j];
              arms[k] = lerp(a0, a1, m);
            }
            mix(Q.v, Q2.v, Q.v, m);
          }
        }
        target = wa * strength;
        this.cur.set(Q.v); this.armW[0] = arms[0]; this.armW[1] = arms[1]; this.on = true; this.w = target;
      } else this.w = fresh ? 0 : damp(this.w, 0, 7, dt);
    } else this.w = fresh ? 0 : damp(this.w, 0, 7, dt);
    const k = this.w * Math.min(1, amt * 1.15) * (1 - D.moving * 0.45);
    if (this.holdW > 0.01) {
      this.holdW = Math.max(0, this.holdW - dt / 0.3);
      this.lay(v, this.hold, this.holdArms, ease(this.holdW) * this.holdK * Math.min(1, amt) * (1 - k), stand, false);
    }
    if (k > 0.005 && this.on) this.lay(v, this.cur, this.armW, k, stand, !!line);

    // ---- head and trunk
    if (pl && (L.talk > 0.01 || Math.abs(this.nod.x) > 0.01)) {
      const w = L.talk, br = this.bear, ee = Math.min(1.4, e), t = L.t, sd = pl.seed, S = pl.S;
      const n = clamp(this.nod.x, -1.5, 1.5), p = clamp(this.push.x, -1.5, 1.5), sw = clamp(this.sway.x, -1.5, 1.5);
      const hk = D0.down ? 0.4 : 1;
      v[C.nod] += (n * T.talkNodRad + br[1] * 0.7 + nz(t * 1.4, sd) * 0.035 * w) * hk;
      v[C.turn] += (this.turnS + nz(t * 0.8, sd + 3) * 0.08 * ee) * w * hk;
      v[C.tilt] += (this.tiltS * br[2] + sw * 0.04 + nz(t * 0.6, sd + 5) * 0.04) * w * hk;
      // The head follows a wandering gaze.
      const F = L.mug; v[C.turn] += F.ax * 0.5 * w; v[C.nod] -= F.ay * 0.6 * w;
      if (pl.shake && this.t < 0.9) v[C.turn] += sin(this.t * 16) * 0.1 * Math.sin((this.t / 0.9) * Math.PI) * w;
      const cl = clauseAt(S, this.t);
      if (cl?.q) { const q = smooth((this.t - cl.end + 0.5) / 0.4) * (1 - smooth((this.t - cl.end - 0.2) / 0.5)); v[C.nod] -= q * 0.06 * w; v[C.tilt] += q * 0.08 * pl.tilt * w; v[C.bend] += q * 0.04 * w * trunkK; }
      if (S.laugh) { const l = Math.abs(sin(this.t * 10)) * w; v[C.shL] += l * 0.1; v[C.shR] += l * 0.1; v[C.bend] += (l * 0.04 - 0.04) * trunkK * w; v[C.nod] -= 0.06 * w; }
      if (S.dir.sigh || S.dir.tears) { const l = S.dir.tears ? Math.max(0, sin(this.t * 9)) * 0.08 : Math.sin(clamp(this.t / 1.5) * Math.PI) * 0.15; v[C.shL] += l * w; v[C.shR] += l * w; }
      if (pl.fam === 'fear' && e > 0.9) v[C.twist] += sin(t * 31) * 0.008 * w;
      const tk = trunkK * (1 - D.moving * 0.6) * (D0.lock ? 0.8 : 1);
      v[C.bend] += (br[0] * (T.talkLeanRad / 0.1) + p * 0.045) * tk;
      v[C.twist] += (sw * 0.07 + nz(t * 0.5, sd + 9) * 0.06 * ee * w) * tk; v[C.lean] += this.tiltS * 0.025 * w * tk;
      v[C.shL] += (br[3] + Math.max(0, n) * 0.05) * tk; v[C.shR] += (br[3] + Math.max(0, n) * 0.05) * tk;
      v[C.fwdL] += br[4] * tk; v[C.fwdR] += br[4] * tk;
      if (stand && !fixed) {
        const Lg = B.leg, bb = clamp(this.bob.x, -1, 1.5);
        v[C.hz] += (br[5] * T.talkShiftFrac + p * 0.015) * Lg; v[C.hx] += (sw * 0.02 + this.tiltS * 0.025 * w) * Lg;
        v[C.hy] -= (br[6] + Math.abs(bb) * (0.02 + br[7] * 0.05)) * Lg;
        v[C.hipTilt] -= this.tiltS * 0.03 * w;
      }
    }
    // A step into or away from the line.
    if (stand && D0.free) {
      if (this.stepGoal) { this.stepDir = this.stepGoal; this.stepS = this.stepSide; }
      this.step = this.stepGoal && this.t > 0.05 ? 1 : line ? this.step : 0;
      if (this.step) { const o = LEG0 + (this.stepS > 0 ? 0 : LEGN); v[o + 2] += this.stepDir * T.talkStepFrac * B.leg; v[o] += this.stepS * 0.04 * B.leg; }
      this.stepW = damp(this.stepW || 0, this.step * (this.stepDir || 0), 6, dt);
      v[C.hz] += this.stepW * T.talkStepFrac * 0.45 * B.leg;
    } else { this.step = 0; this.stepW = 0; }

    if (T.on.listen) this.listen(dt, P, amt, D0, fresh, stand, trunkK);
  }

  // Blend a gesture pose over v.
  lay(v, g, arms, k, stand, live) {
    const c = this.D.c;
    for (let i = 0; i < 2; i++) {
      const o = ARM0 + i * ARMN, prop = i ? c.prop : c.propL; let kk = k * arms[i];
      if (kk <= 0.001) continue;
      this.took[i] = Math.max(this.took[i], kk);
      if (prop) {
        // Hands holding things gesture a little and keep their grip.
        const kind = gripOf(prop); kk *= kind === 'wand' ? 0.75 : /^(pole|staff|tray|read|shield|aim|dangle|bow)$/.test(kind) ? 0.15 : 0.4;
        for (let j = 0; j < 3; j++) v[o + j] += (g[o + j] - v[o + j]) * kk;
        continue;
      }
      if (v[o + A.ow] < 0.01) for (let j = A.fx; j < A.fx + 6; j++) v[o + j] = g[o + j];
      else if (g[o + A.ow] < 0.01) for (let j = A.fx; j < A.fx + 6; j++) g[o + j] = v[o + j];
      for (let j = 0; j < ARMN; j++) v[o + j] += (g[o + j] - v[o + j]) * kk;
    }
    for (const i of BODY) v[i] += clamp(g[i] - v[i], -0.4, 0.4) * k * (i === C.turn ? 0.7 : 1);
    if (stand && live) for (let i = 0; i < 3; i++) v[i] += clamp(g[i] - v[i], -0.1 * this.B.leg, 0.1 * this.B.leg) * k;
  }

  // ------------------------------------------------------------ listening
  listen(dt, P, amt, D0, fresh, stand, trunkK) {
    const D = this.D, L = D.life, c = D.c, v = P.v, st = this.st, B = this.B;
    const H = L.hearing ? L.heardLine : null;
    if (!H && L.listen < 0.01 && this.lw < 0.01 && !this.re) return;
    if (H && H !== this.heard) {
      this.heard = H;
      const fam = moodOf(H.mood).f, R = HEAR[fam] || HEAR.calm, r = rng(hash(String(H.id || '') + (H.text || '')) + Math.floor(c.seed * 77));
      this.R = R; this.rr = r; this.res = HEAR_MOOD[H.mood] || R.re; this.hfam = fam;
      if (HOSTILE.has(fam) && fam !== 'urgent' && TOUGH.has(st.talk) && r() < 0.6) this.res = ['bristle', 'shake', 'roll'];
      // Postures change every few lines.
      const canPose = (D0.free || D0.listen) && !c.prop && !c.propL && L.addressed;
      if (!canPose) this.lnext = null;
      else if (!this.lpose || this.lfam !== fam || r() < 0.35) {
        const own = OWN_HEAR[st.talk], list = own && r() < 0.4 ? own : R.pose;
        this.lnext = (H.dur || 0) > 1.6 && r() < 0.85 ? r.pick(list) : 'rest'; this.lfam = fam; this.lside = r() < 0.5 ? 1 : -1;
        if (fam === 'angry' && TOUGH.has(st.talk)) this.lnext = r.pick(['fold', 'fists', 'hips']);
      }
      const seat = /^sit/.test(c.pose || '');
      const cn = seat ? (c.pose === 'sit_table' ? 'listen_table' : r() < 0.5 ? 'listen_seat' : 'listen_seat2') : 'listen_' + R.clip;
      this.lclip = (st.fem && clip(cn + '_f')) || clip(cn);
      this.reCool = Math.min(this.reCool, 0.2); this.reN = 0;
    }
    // cross-fade postures through the stance
    const want = H && this.lnext && this.lnext !== 'rest' && (D0.free || D0.listen) && D.moving < 0.3 && !c.prop && !c.propL ? this.lnext : null;
    if (want !== this.lpose) {
      this.lw = fresh ? 0 : Math.max(0, this.lw - dt / 0.45);
      if (this.lw <= 0) { this.lpose = want; this.ls = this.lside; }
    } else if (want) this.lw = fresh ? 1 : Math.min(1, this.lw + dt / 0.6);
    if (this.lpose && this.lw > 0) {
      const Q = this.Q2; Q.copy(P); G[this.lpose](Q, this.ls || 1, 0, L.t, 1);
      const one = ONE_ARM.has(this.lpose) ? (this.ls > 0 ? [1, 0] : [0, 1]) : [1, 1];
      this.lay(v, Q.v, one, ease(this.lw) * 0.95, false, false);
    }
    const w = L.listen * T.listenAmt * (1 - L.talk);
    const R = this.R; if (!R) return;
    for (let i = 0; i < 3; i++) this.lb[i] = damp(this.lb[i], R.b[i] * w, 3, dt);
    const hk = D0.down ? 0.3 : 1, tk = trunkK * (1 - D.moving * 0.7);
    v[C.bend] += this.lb[0] * tk; v[C.nod] += this.lb[1] * hk; v[C.shL] += this.lb[2] * tk; v[C.shR] += this.lb[2] * tk;
    if (this.lclip && w > 0.01 && !D0.down) { LL.arms = amt > 0 && !this.lpose ? 0.25 : 0; layer(P, this.lclip, L.t, w * 0.8 * tk, LL); }

    // reactions to stressed words
    this.reCool -= dt;
    if (H && L.heardHit && !this.re && this.reCool <= 0 && this.reN < 3) {
      const big = L.heardHit === L.heardScore.peak;
      if (this.rr() < (big || !this.reN ? 0.9 : 0.45) * (L.addressed ? 1 : 0.6)) {
        this.re = this.reN === 0 || this.rr() < 0.5 ? this.rr.pick(this.res) : 'nod';
        if (this.reN > 0 && HOSTILE.has(this.hfam)) this.re = this.rr.pick(this.res);
        this.reT = 0; this.reA = clamp(0.9 + L.react * 0.7, 0.9, 1.7) * (L.addressed ? 1 : 0.7) * clamp(st.energy, 0.7, 1.3); this.reS = this.rr() < 0.5 ? 1 : -1; this.reN++;
        const rc = RE_CLIP[this.re]; this.reC = rc ? (st.fem && clip(rc + '_f')) || clip(rc) : null;
        if (HEAR_FACE[this.re]) L.heardFace = HEAR_FACE[this.re];
      } else this.reCool = 0.4;
    }
    if (!this.re) return;
    const dur = RE_DUR[this.re]; this.reT += dt; const u = this.reT / dur;
    if (u >= 1) { this.re = null; this.reCool = 0.5 + (this.rr ? this.rr() : 0.5); return; }
    const a = this.reA * T.listenAmt * (1 - L.talk * 0.8), s = this.reS, env = Math.sin(Math.PI * Math.min(1, u)) ** 0.8 * a, fast = (u < 0.15 ? ease(u / 0.15) : 1 - ease((u - 0.15) / 0.85)) * a;
    const N = T.listenNodRad;
    let nod = 0, turn = 0, tilt = 0, bend = 0, sh = 0, tw = 0, hy = 0, hz = 0;
    switch (this.re) {
      case 'nod': nod = Math.max(-0.2, sin(u * Math.PI * 4 - 0.3)) * N * env; bend = 0.02 * env; break;
      case 'shake': turn = sin(u * Math.PI * 5) * 0.2 * env; nod = 0.04 * env; break;
      case 'tilt': tilt = 0.16 * s * env; turn = 0.06 * s * env; break;
      case 'laugh': { const l = Math.abs(sin(this.reT * 11)); sh = l * 0.14 * env; bend = (-0.08 + l * 0.08) * env; nod = (-0.14 + l * 0.08) * env; hy = -l * 0.02 * env; break; }
      case 'bounce': hy = -Math.abs(sin(u * Math.PI * 3)) * 0.04 * env; nod = -0.06 * env; sh = 0.08 * env; break;
      case 'roll': nod = -0.14 * env; turn = sin(u * Math.PI * 1.5) * 0.18 * s * env; tilt = 0.1 * s * env; sh = -0.03 * env; break;
      case 'sigh': sh = (u < 0.4 ? ease(u / 0.4) * 0.16 : lerp(0.16, -0.05, ease((u - 0.4) / 0.4))) * a * (1 - ease((u - 0.8) / 0.2)); nod = 0.1 * ease((u - 0.4) / 0.3) * env; bend = 0.05 * env; break;
      case 'flinch': bend = -0.1 * fast; sh = 0.2 * fast; nod = 0.08 * fast; turn = 0.2 * s * fast; hz = -0.04 * fast; break;
      case 'recoil': bend = -0.12 * fast; nod = -0.1 * fast; sh = 0.08 * fast; hz = -0.05 * fast; break;
      case 'bristle': bend = 0.1 * env; nod = 0.06 * env; sh = 0.1 * env; hz = 0.04 * env; break;
      case 'lean': bend = 0.1 * env; tilt = 0.08 * s * env; nod = -0.04 * env; break;
      case 'startle': bend = -0.1 * fast; nod = -0.12 * fast; sh = 0.2 * fast; hy = -0.03 * fast; break;
      case 'melt': tilt = 0.14 * s * env; sh = 0.06 * env; bend = 0.04 * env; nod = 0.04 * env; break;
      case 'shrug': sh = 0.22 * env; tilt = 0.12 * s * env; nod = -0.03 * env; break;
    }
    const ra = RE_ARMS[this.re];
    if (ra && amt > 0.5 && !c.prop && !c.propL && D.moving < 0.3 && (D0.free || D0.listen) && (!this.lpose || this.lw < 0.3 || this.re === 'flinch' || this.re === 'startle')) {
      const Q = this.Q2; Q.copy(P); G[ra](Q, s, 0, L.t, 1);
      this.lay(v, Q.v, ONE_ARM.has(ra) ? (s > 0 ? [1, 0] : [0, 1]) : [1, 1], clamp((this.re === 'flinch' || this.re === 'startle' || this.re === 'recoil' ? fast : env) * 0.8), false, false);
    }
    v[C.nod] += nod * hk; v[C.turn] += turn * hk; v[C.tilt] += tilt * hk;
    v[C.bend] += bend * tk; v[C.twist] += tw * tk; v[C.shL] += sh * tk; v[C.shR] += sh * tk;
    if (stand) { v[C.hy] += hy * B.leg; v[C.hz] += hz * B.leg; }
    if (this.reC && !D0.down) {
      const m = at(this.reC, u * this.reC.dur, buf), q = env * 0.5 * tk;
      v[C.bend] += clamp(m[M.bend], -0.3, 0.3) * q; v[C.twist] += clamp(m[M.twist], -0.4, 0.4) * q; v[C.lean] += clamp(m[M.lean], -0.3, 0.3) * q;
      v[C.tilt] += clamp(m[M.tilt], -0.3, 0.3) * q;
    }
  }
}
const BOTH = [1, 1], FIT = { head: 0.6 }, LL = { upper: true, neck: 0.6, lim: 0.3, cap: 0.2 };
// In these moods feeling outweighs the literal word.
const MOODY = new Set(['fear', 'sad', 'plead']), KEEP = new Set(['love', 'self', 'stop', 'no', 'laugh', 'gasp']);
const READY = { angry: 'brace', cross: 'brace', urgent: 'brace', fear: 'fret', plead: 'clasp', warm: 'ready', bright: 'ready', grand: 'ready', calm: 'ready', doubt: 'ready', shock: 'ready' };
// Gestures kept for strong delivery.
const LOUD = new Set(['toss', 'guard', 'flail', 'head', 'cheeks', 'cheer', 'wide', 'slam', 'grab', 'call', 'bow', 'flex']);
const WEAKCUE = new Set(['self', 'you', 'yes', 'here', 'there']);
// Gestures that read poorly from a chair.
const FLOORISH = new Set(['bow', 'fists', 'drop', 'hips', 'back', 'ground', 'flex', 'cheer']);

const MIR = [M.hx, M.twist, M.lean, M.turn, M.tilt, M.hipTwist, M.hipTilt];
function mirror(m) {
  for (const i of MIR) m[i] = -m[i];
  let t = m[M.shL]; m[M.shL] = m[M.shR]; m[M.shR] = t; t = m[M.fwdL]; m[M.fwdL] = m[M.fwdR]; m[M.fwdR] = t;
  for (let i = 0; i < MAN; i++) { t = m[MA0 + i]; m[MA0 + i] = m[MA0 + MAN + i]; m[MA0 + MAN + i] = t; }
  for (let k = 0; k < 2; k++) for (const i of [0, 3, 6, 9]) m[MA0 + k * MAN + i] *= -1;
}

// Background chatter for the talking stances, without a line.
let CQ;
export function chatter(P, t, c, fam, every = 1.8, amt = 1) {
  const list = pool(fam, c.st.fem); if (!list) return false;
  CQ ||= new Pose(P.B); CQ.B = P.B;
  const n = Math.floor(t / every), u = t - n * every, pick = i => list[(((i + 1000) * 5 + Math.floor(c.seed)) % list.length)];
  const one = (Q, i, x) => {
    const k = pick(i); at(k, Math.min(k.dur, (x / every) * Math.min(k.dur, every * 1.1)), buf);
    if ((i + 1000) % 3 === 0) mirror(buf);
    fitArm(Q, 0, buf, FIT); fitArm(Q, 1, buf, FIT);
    Q.v[C.bend] += clamp(buf[M.bend], -0.2, 0.2); Q.v[C.twist] += clamp(buf[M.twist], -0.35, 0.35); Q.v[C.lean] += clamp(buf[M.lean], -0.2, 0.2);
    Q.v[C.nod] += clamp(buf[M.nod], -0.25, 0.25); Q.v[C.turn] += clamp(buf[M.turn], -0.4, 0.4) * 0.6; Q.v[C.tilt] += clamp(buf[M.tilt], -0.2, 0.2);
  };
  const m = ease(u / 0.4);
  if (m < 1) { CQ.copy(P); one(P, n - 1, u + every); one(CQ, n, u); mix(P.v, P.v, CQ.v, m); }
  else one(P, n, u);
  return true;
}
