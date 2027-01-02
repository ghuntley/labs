// What a face does from moment to moment: speech, expression, blinking and gaze.
// Weights are worked out in the channels of channels.js and handed to `showFace`.
import { T as TUNE } from '../core/tuning.js';
import { FACES, faceOf } from '../core/moods.js';
import { CHANNELS, expand, reduce } from './channels.js';
import { M as U } from './move/tuning.js';
import { trackFor, fromText, mouthAt, mouthFromLevel, mouthState, beatAt, phraseAt, FLAG } from './move/track.js';
import { ACTS, SHADES, ANSWERS, HABITS } from './move/acting.js';
import { reactState, react, stepReacts } from './move/react.js';

const N = CHANNELS.length, IX = Object.fromEntries(CHANNELS.map((n, i) => [n, i]));
const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const sm = v => { v = sat(v); return v * v * (3 - 2 * v); };

// Brows lead, lids follow, cheeks and lips come last.
const RATE = CHANNELS.map(n => (/^brow/.test(n) ? U.browPerSec : /^eye/.test(n) ? U.eyePerSec : /^(cheek|nose|nostril)/.test(n) ? U.cheekPerSec : U.lipPerSec));
const MIRROR = CHANNELS.map(n => IX[/L$/.test(n) ? n.slice(0, -1) + 'R' : /R$/.test(n) ? n.slice(0, -1) + 'L' : n.replace(/Left|Right/, s => (s === 'Left' ? 'Right' : 'Left'))]);
const SIDE = CHANNELS.map(n => (/[a-z]L$/.test(n) ? 1 : /[a-z]R$/.test(n) ? -1 : 0));
const pack = w => Object.entries(w).filter(([n]) => IX[n] !== undefined).map(([n, v]) => [IX[n], v]);
const cache = new Map();
const packed = w => { let p = cache.get(w); if (!p) cache.set(w, (p = pack(w))); return p; };

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// The track of a line, recorded or guessed, and the time within it.
const guesses = new Map();
export const trackOf = (line, ch) => (line ? trackFor(ch, line.key) : null);
function guessed(line, dur) {
  const k = line.key + ':' + Math.round(dur * 10);
  let T = guesses.get(k);
  if (!T) { if (guesses.size > 40) guesses.delete(guesses.keys().next().value); guesses.set(k, (T = fromText(line.text, dur, line.mood))); }
  return T;
}
// Where in its track a line stands. Lines given some other length than their recording are stretched to fit.
const timeIn = (T, t, dur) => (!T.guessed && dur > 0 && Math.abs(T.dur - dur) > 0.2 ? t * T.dur / dur : t);

export function speechOf(sp, ch) {
  if (!sp?.line) return null;
  const T = trackOf(sp.line, ch || sp.ch) || guessed(sp.line, sp.dur || 2);
  return { T, t: timeIn(T, sp.t, sp.dur) };
}

class Performer {
  constructor(f) {
    this.f = f;
    const who = String(f.id || '').split('_')[0], h = hash(String(f.id || 'x'));
    this.habit = HABITS[who] || { k: 0.9 + (h % 20) / 100, side: h & 256 ? 1 : -1, w: {} };
    this.r = rng(h ^ ((Math.random() * 1e9) | 0));
    this.cur = new Float32Array(N); this.to = new Float32Array(N); this.out = new Float32Array(N); this.ex = new Float32Array(N); this.exW = {}; this.exL = {};
    this.W = {}; for (const n of CHANNELS) this.W[n] = 0;
    this.m = mouthState(); this.mt = mouthState(); this.beat = {};
    this.R = reactState();
    this.name = ''; this.act = ACTS.calm; this.age = 0; this.snap = true; this.legacy = null;
    this.line = null; this.T = null; this.t = 0; this.shade = null; this.flags = 0; this.energy = 0; this.live = 0; this.beatK = 0; this.beatI = -1; this.lastBeat = -1;
    this.heard = null; this.hT = null; this.echo = null; this.echoK = 0; this.echoT = 0;
    this.blink = -1; this.blinkT = 0.6 + this.r() * 3; this.blinkK = 1; this.sinceBlink = 1;
    this.sac = [0, 0]; this.sacT = this.r(); this.away = [0, 0]; this.awayT = 0; this.awayW = [0, 0];
    this.head = [0, 0, 0]; this.headTo = [0, 0, 0]; // pitch, yaw, roll
    this.seed = this.r() * 100; this.clock = 0; this.press = 0;
    this.L = {};
  }
}

const get = f => (f.perf ||= new Performer(f));

// Methods mixed into Actor. `this.face` holds the weight of each of the older shapes.
export const Face = {
  // m: weights of the older mixed shapes. name: the mood in core/moods.js they came from, and strength its weight.
  setMood(m, k = 0.7, name, strength) {
    this.mood = !m ? {} : typeof m === 'string' ? { [m]: k } : m; this.moodName = name; this.moodK = strength;
    const P = get(this);
    P.legacy = name === undefined && Object.keys(this.mood).length ? pack(expand(this.mood)) : null;
  },
  settleFace() { for (const m of FACES) this.face[m] = (this.mood[m] || 0) * TUNE.faceGain; get(this).snap = true; },
  // Starts a passing reaction (see move/react.js).
  react(name, k = 1, side, delay = 0, auto = false) { const P = get(this); return react(P.R, name, k, side ?? (P.r() < 0.5 ? 1 : -1), delay, auto); },

  // Advances speech, beats and reactions. Runs before the body is posed, so that head and hands can follow.
  perform(dt) {
    const P = get(this), f = this, r = P.r;
    P.clock += dt;
    const who = f.person;
    if (who && who.reactN !== P.R.seen) { P.R.seen = who.reactN; if (who.reacted) f.react(who.reacted.name, who.reacted.k ?? 1); }

    // ---- the line being said
    const sp = f.speech;
    if (sp?.line) {
      if (sp.line !== P.line || sp.t < P.rawT - 0.3) {
        P.line = sp.line; P.rec = trackOf(sp.line, sp.ch); P.T = P.rec || guessed(sp.line, sp.dur || 2);
        P.shade = SHADES[P.T.shade] || null; P.flags = P.T.flags; P.lastBeat = -1; P.age = Math.min(P.age, 0.2);
        P.ask = /\?\s*["'’]?$/.test(sp.line.text || '');
        const A = ACTS[sp.line.mood] || ACTS.calm;
        // people look away as they gather a thought
        if (sp.t < 0.4 && r() < (A.av + (P.habit.av || 0) + (P.shade?.av || 0)) * 1.3) avert(P, A, 0.5 + r() * 0.6);
        if (r() < 0.4) P.blinkT = Math.min(P.blinkT, 0.05);
      }
      P.rawT = sp.t; P.t = timeIn(P.T, sp.t, sp.dur);
    } else if (P.line) {
      P.line = null; P.awayT = 0; P.after = 0;
      if (r() < 0.5) P.blinkT = Math.min(P.blinkT, 0.1);
      P.press = r() < 0.5 ? 1 : 0;
    }
    if (!P.line) P.after = (P.after || 0) + dt;

    // ---- the line being heard
    const h = f.hearing;
    if (h?.line && !f.extra && !f.eyesShut) {
      if (h.line !== P.heard) {
        P.heard = h.line; P.hT = null;
        const by = h.by, near = !f.stage?.d?.game && (!by || !who || Math.hypot(by.x - who.x, by.z - who.z) < U.listenM);
        if (near) {
          P.hT = trackOf(h.line, f.stage?.d?.ch?.id) || guessed(h.line, h.dur || 2);
          const A = ACTS[h.line.mood] || ACTS.calm, ans = ANSWERS[A.kin] || ANSWERS.calm;
          let mood = ans[0], list = ans[1];
          if (P.habit.hard && (A.kin === 'anger' || A.kin === 'smug' || A.kin === 'firm')) { mood = 'menace'; list = ['frown', 'scoff']; }
          P.echo = ACTS[mood]; P.echoName = mood; P.echoT = 0; P.echoTo = mood === 'calm' ? 0 : U.listenK;
          const at = P.hT.beats.find(b => b.k >= 1) || P.hT.beats[0];
          P.reply = r() < (A.kin === 'calm' ? U.listenNodChance : U.listenNodChance * 1.5) ? { name: list[Math.floor(r() * list.length)], t: Math.min(P.hT.dur, (at ? at.t : P.hT.dur * 0.5) + 0.25 + r() * 0.3) } : null;
          if (!P.reply && r() < U.listenNodChance && !/anger|fear/.test(A.kin)) P.reply = { name: 'nod', t: Math.max(0.3, P.hT.dur - 0.3), k: 0.5 };
        }
      }
      if (P.hT) {
        P.echoT += dt;
        const t = timeIn(P.hT, h.t, h.dur);
        if (P.reply && t >= P.reply.t) { if (t - P.reply.t < 0.5) f.react(P.reply.name, P.reply.k ?? 0.55 + r() * 0.3, undefined, 0, true); P.reply = null; }
      }
    } else if (P.heard) { P.heard = null; P.hT = null; P.echoTo = 0; }
    P.echoK = damp(P.echoK, P.heard && P.echoT > U.listenDelaySec ? P.echoTo || 0 : 0, P.heard ? 2.5 : 0.8, dt);

    // ---- mouth and beats
    const gain = 0.55 + 0.45 * (f.jaw ?? 1);
    if (P.line) {
      if (P.rec) mouthAt(P.T, P.t + U.lipLeadSec, P.mt, P.flags & (FLAG.shout | FLAG.whisper | FLAG.soft) ? 1 : gain);
      else if (f.lips) {
        // no track, but sound: the loudness leads and the guessed shapes colour it
        mouthFromLevel(f.lips, P.mt, gain);
        const g = mouthAt(P.T, P.t, P.gt ||= mouthState(), gain), o = sat(f.lips.open * 2);
        P.mt.funnel = Math.max(P.mt.funnel * 0.7, g.funnel * o * 0.7); P.mt.pucker = Math.max(P.mt.pucker * 0.7, g.pucker * o * 0.7); P.mt.spread = Math.max(P.mt.spread * 0.7, g.spread * o * 0.7);
      } else mouthAt(P.T, P.t + U.lipLeadSec, P.mt, gain);
      beatAt(P.T, P.t, P.beat);
      if (!P.rec && f.lips) P.beat.k = f.lips.stress || 0;
      const k = 1 - Math.exp(-U.mouthFollowPerSec * dt);
      for (const n in P.mt) if (n !== 'phone') P.m[n] += (P.mt[n] - P.m[n]) * (n === 'seal' || n === 'bite' ? Math.max(k, 0.8) : k);
      P.m.phone = P.mt.phone;
      if (P.beat.i >= 0 && P.beat.i !== P.lastBeat && P.beat.dt > -0.08) {
        P.lastBeat = P.beat.i; P.beatSide = (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.6); P.beatKind = r();
        P.beatN = (P.beatN || 0) + 1;
        if (P.awayT > 0 && P.beat.k > 0.5 && r() < 0.6) P.awayT = 0; // back to the listener for the point
        else if (r() < P.act.av * 0.3) avert(P, P.act, 0.4 + r() * 0.5);
      }
      // eyes return to the listener as the line ends
      if (P.t > P.T.dur - 0.5 && P.act.dir !== 'd') P.awayT = Math.min(P.awayT, 0.05);
    } else {
      const k = Math.exp(-U.mouthReleasePerSec * dt);
      for (const n in P.m) if (n !== 'phone') P.m[n] *= k;
      P.m.phone = 'sil'; P.beat.k = 0;
      if (f.talking && !sp) { // driven by hand, without a line
        const t = f.time; mouthFromLevel(f.lips || { open: Math.max(0, Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.4 + 0.25), round: Math.max(0, Math.sin(t * 4.1)), wide: Math.max(0, Math.sin(t * 3.3 + 2)) }, P.m, gain);
        P.beat.k = f.lips ? f.lips.stress || 0 : Math.max(0, Math.sin(t * 4.3) * Math.sin(t * 1.7));
      }
    }
    f.talk = damp(f.talk, f.talking ? 1 : 0, 12, dt);
    P.live = damp(P.live, P.m.live, 8, dt);
    P.energy = damp(P.energy, P.m.loud, 3, dt);
    P.beatK = damp(P.beatK, P.beat.k, 18, dt);
    f.stress = P.beatK; f.nod = damp(f.nod, P.beatK, 14, dt);
    const M = f.mouth; M.open = sat(P.m.jaw * (1 - P.m.seal) / 0.4); M.round = Math.max(P.m.funnel, P.m.pucker); M.wide = P.m.spread;

    stepReacts(P.R, dt);

    // ---- carriage of the head
    const A = P.act, mk = P.k || 0, R = P.R, c = P.clock + P.seed, talk = f.talk;
    const side = P.beatSide || 1, kind = P.beatKind || 0, b = f.nod * (P.flags & FLAG.shout ? 1.5 : P.flags & FLAG.whisper ? 0.5 : 1);
    const H = P.headTo;
    H[0] = (A.chin + (P.habit.chin || 0) * 0.5) * mk + (P.shade && P.line ? P.shade.chin || 0 : 0) + P.awayW[1] * 0.35;
    H[1] = P.awayW[0] * 0.45; H[2] = A.tilt * P.habit.side * mk;
    if (P.line && P.ask && P.t > P.T.dur - 0.7) { H[2] += 0.06 * P.habit.side; H[0] -= 0.03; }
    for (let i = 0; i < 3; i++) P.head[i] = P.snap ? H[i] : damp(P.head[i], H[i], 5, dt);
    const o = (f.headAdd ||= [0, 0, 0]), d = U.headDriftRad * (0.35 + 0.65 * talk);
    o[0] = P.head[0] + (kind < 0.75 ? b : -b * 0.6) * U.nodRad + Math.sin(c * 1.9) * d * 0.5 + R.pitch;
    o[1] = P.head[1] + (kind > 0.4 ? side * b * U.nodTurnRad : 0) + Math.sin(c * 1.3) * d * 1.4 + R.yaw;
    o[2] = P.head[2] + side * b * 0.04 + Math.sin(c * 0.9 + 1) * d + R.roll;
    return P;
  },

  faceUpdate(dt) {
    const P = get(this), f = this, r = P.r, F = f.face, m = P.m, R = P.R;
    const name = f.moodName || '', A = ACTS[name] || ACTS.calm;
    if (name !== P.name) { P.age = 0; if (!P.snap && r() < 0.5) P.blinkT = Math.min(P.blinkT, 0.08); P.name = name; P.act = A; }
    P.age += dt;
    if (!P.line && P.after > TUNE.faceLingerSec) { P.shade = null; P.flags = 0; P.T = null; }
    const sh = P.shade, T = P.T;

    // ---- how strongly the feeling shows just now
    let k = (f.moodK ?? 0.7) * P.habit.k * U.faceGain * TUNE.faceGain;
    if (!ACTS[name]) k *= 0.6;
    if (sh?.k) k *= sh.k;
    if (T && !T.guessed) k *= 1 + clamp(T.aro, -0.2, 0.25) * 0.8;
    const arc = A.arc + (sh?.arc || 0);
    if (P.line && T) {
      const u = sat(P.t / Math.max(0.5, T.dur));
      k *= 1 + arc * (u - 0.4) * 1.4;
      k *= 0.94 + 0.14 * P.energy + 0.1 * P.beatK;
      const ph = phraseAt(T, P.t);
      if (ph && P.t > ph.t1) k *= 0.94;
    } else k *= U.faceSettle + (1 - U.faceSettle) * Math.exp(-P.age / U.faceSettleSec);
    k *= 1 + (U.facePeak - 1) * Math.exp(-Math.max(0, P.age - A.on) / 0.8) * (P.snap ? 0 : 1);
    k *= 1 + Math.sin(P.clock * 0.7 + P.seed) * U.lifeAmt;
    P.k = k;
    // the same movement, apart from its level, for heads that wear the older shapes
    P.dyn = k / Math.max(0.05, (f.moodK ?? 0.7) * P.habit.k * U.faceGain * TUNE.faceGain * (ACTS[name] ? 1 : 0.6));

    const to = P.to, cur = P.cur, out = P.out, mir = P.habit.side < 0;
    to.fill(0);
    const add = (list, w) => { for (let i = 0; i < list.length; i++) { const e = list[i]; to[mir ? MIRROR[e[0]] : e[0]] += e[1] * w; } };
    if (P.legacy) add(P.legacy, 1); else add(packed(A.w), k);
    if (sh) add(packed(sh.w), Math.min(1, k));
    if (P.habit.w) add(packed(P.habit.w), 1 - 0.5 * sat(k));
    if (P.echo && P.echoK > 0.01) add(packed(P.echo.w), P.echoK * (ACTS[name] && name !== 'calm' ? 0.5 : 1));
    if (P.flags & FLAG.laugh && P.line) { add(LAUGH, 0.25 + 0.6 * m.laugh); }
    else if (m.laugh > 0.01) add(LAUGH, m.laugh);
    if (P.flags & FLAG.cry) add(CRY, 0.6 * sat(k));
    if (P.flags & FLAG.strained && P.line) add(STRAIN, 0.5 + 0.5 * P.energy);
    if (P.line && P.ask && T && P.t > T.dur - 0.8) add(ASK, sm((P.t - (T.dur - 0.8)) / 0.4));

    const rate = P.line || P.age < 1 ? 0.35 / A.on : 1.1 / A.off;
    for (let i = 0; i < N; i++) {
      let v = to[i]; if (SIDE[i]) v *= 1 + SIDE[i] * P.habit.side * U.asym * 0.5;
      cur[i] = P.snap ? v : damp(cur[i], v, RATE[i] * clamp(rate, 0.4, 3), dt);
      out[i] = cur[i];
    }
    const snapped = P.snap; P.snap = false;
    const dyn = clamp(P.dyn, 0.6, 1.3), echo = P.echo && P.echoK > 0.01 ? faceOf(P.echoName) : null, ek = P.echoK * (ACTS[name] && name !== 'calm' ? 0.5 : 1);
    for (const n of FACES) { const v = ((f.mood[n] || 0) * dyn + (echo?.[n] || 0) * ek) * TUNE.faceGain; F[n] = snapped ? v : damp(F[n] || 0, v, TUNE.faceBlendPerSec, dt); }

    const ex = P.ex; ex.fill(0);
    const both = (n, v) => { const l = IX[n + 'L'], q = IX[n + 'R']; out[l] += v; out[q] += v; ex[l] += v; ex[q] += v; };
    const put = (n, v) => { out[IX[n]] += v; ex[IX[n]] += v; };
    const scale = (n, v) => { out[IX[n + 'L']] *= v; out[IX[n + 'R']] *= v; };

    // ---- the upper face takes part in speech
    const b = P.beatK * U.browBeat * P.habit.k, how = sh?.beat || A.beat, lead = (P.beatSide || 1) > 0 ? 'L' : 'R';
    if (b > 0.005) {
      if (how === 'd') { both('browDown', b * 0.7); both('eyeSquint', b * 0.4); both('noseSneer', b * 0.3); }
      else if (how === 'i') { put('browInnerUp', b * 0.8); both('browOuterUp', b * 0.25); }
      else { put('browOuterUp' + lead, b * 1.1); put('browOuterUp' + (lead === 'L' ? 'R' : 'L'), b * 0.8); put('browInnerUp', b * 0.6); both('eyeWide', b * 0.35); }
    }
    const open = sat(m.jaw / 0.4), round = Math.max(m.funnel, m.pucker), live = P.live;
    const ck = m.spread * 0.25 + open * 0.08, sq = m.spread * 0.12 + (P.flags & FLAG.shout ? open * 0.2 : 0);
    out[IX.cheekSquintL] += ck; out[IX.cheekSquintR] += ck; out[IX.eyeSquintL] += sq; out[IX.eyeSquintR] += sq;
    out[IX.nostrilDilate] += open * 0.2 * (P.flags & (FLAG.shout | FLAG.strained) ? 2 : 1);

    // ---- reactions
    for (const n in R.face) {
      const v = R.face[n], i = IX[n];
      if (i !== undefined) { if (n.startsWith('eyeBlink')) out[i] = Math.max(out[i], v); else put(n, v); }
      else if (IX[n + 'L'] !== undefined) both(n, v);
    }

    // ---- mouth: expression gives way to speech where they conflict
    const free = 1 - live, seal = m.seal, bite = m.bite, shut = Math.max(seal, bite * 0.8);
    scale('mouthPress', 1 - 0.9 * live); scale('mouthSmile', 1 - 0.2 * live - 0.45 * round); scale('mouthFrown', 1 - 0.35 * live - 0.3 * round);
    scale('mouthDimple', 1 - 0.5 * live); scale('mouthStretch', 1 - 0.4 * live - 0.5 * round * live);
    scale('mouthUpperUp', 1 - 0.3 * live); scale('mouthLowerDown', 1 - 0.4 * live);
    out[IX.mouthShrugLower] *= 1 - 0.8 * live; out[IX.mouthShrugUpper] *= 1 - 0.8 * live; out[IX.mouthRollLower] *= free; out[IX.mouthRollUpper] *= free;
    out[IX.mouthLeft] *= 1 - 0.6 * live; out[IX.mouthRight] *= 1 - 0.6 * live; out[IX.mouthFunnel] *= free; out[IX.mouthPucker] *= free;
    P.held = out[IX.jawOpen] - Math.min(out[IX.jawOpen], ex[IX.jawOpen]);
    let jaw = Math.max(m.jaw, out[IX.jawOpen] * (1 - 0.7 * live)) + Math.min(m.jaw, out[IX.jawOpen]) * 0.3 * live;
    if (f.name === 'sleep' || (f.eyesShut && /lie|sleep|sprawl/.test(f.name))) jaw = Math.max(jaw, 0.03 + 0.02 * Math.sin(P.clock * 1.4));
    if (P.flags & FLAG.strained && !P.line && P.after < 3 && name === 'breathless') jaw += 0.05 * (0.5 + 0.5 * Math.sin(P.clock * 9));
    jaw = jaw * (1 - seal) + Math.min(Math.max(jaw, 0.04), U.sealJaw) * seal;
    out[IX.jawOpen] = Math.min(0.8, jaw);
    out[IX.mouthClose] = seal > 0.01 ? seal : 0;
    out[IX.mouthFunnel] += m.funnel; out[IX.mouthPucker] += m.pucker;
    out[IX.mouthRollLower] += bite * 0.9 + seal * 0.25; out[IX.mouthRollUpper] += seal * 0.2 + bite * 0.1;
    out[IX.mouthShrugLower] += bite * 0.3 + seal * 0.15;
    both('mouthPress', m.press * 0.45 + seal * 0.15);
    both('mouthStretch', m.spread * 0.8); both('mouthSmile', m.spread * 0.12);
    both('mouthUpperUp', m.upper + bite * 0.2); both('mouthLowerDown', m.lower);
    out[IX.tongueUp] = m.tUp; out[IX.tongueOut] = m.tOut;
    if (shut > 0) { scale('mouthUpperUp', 1 - seal); scale('mouthLowerDown', 1 - shut); scale('mouthStretch', 1 - 0.5 * shut); scale('mouthSmile', 1 - 0.35 * shut); }
    const tr = (A.tr + (sh?.tr || 0)) * sat(k);
    if (tr > 0.01) { const q = Math.sin(P.clock * 31) * 0.5 + Math.sin(P.clock * 19.7) * 0.5; out[IX.mouthShrugLower] += tr * 0.12 * (q + 1) * free; both('mouthLowerDown', tr * 0.06 * (q + 1)); }
    if (!P.line && P.press > 0.01) { // lips settle after speaking
      const e = Math.sin(Math.PI * sat((P.after - 0.1) / 0.5)); both('mouthPress', 0.3 * e); if (P.after > 0.7) P.press = 0;
    }

    // ---- gaze
    gaze(P, f, dt, A);
    const gx = f.gaze[0], gy = f.gaze[1];

    // ---- lids
    P.blinkT -= dt; P.sinceBlink += dt;
    if (R.blink && P.sinceBlink > 0.5) P.blinkT = 0;
    if (P.blinkT <= 0 && P.blink < 0) {
      P.blink = 0; P.sinceBlink = 0; P.blinkK = r() < 0.1 ? 0.6 : 1;
      const pace = (A.bl * (P.habit.bl || 1) * (sh?.bl || 1)) * (P.line ? 1.25 : 1);
      P.slow = (A.bl < 0.75 && A.dir === 'd') || P.shade === SHADES.drowsy ? 1.6 : 1;
      P.blinkT = r() < U.blinkDouble ? 0.32 : (U.blinkEverySec / clamp(pace, 0.4, 2)) * (0.45 + r() * 1.1);
    }
    let lid = 0;
    if (P.blink >= 0) {
      P.blink += dt / P.slow; const t = P.blink, c = U.blinkCloseSec, h = c + U.blinkHoldSec;
      lid = t < c ? sm(t / c) : t < h ? 1 : 1 - sm((t - h) / U.blinkOpenSec);
      if (t > h + U.blinkOpenSec) { P.blink = -1; lid = 0; }
      lid *= P.blinkK;
    }
    f.blink = P.blink; f.blinkT = P.blinkT;
    const wide = (out[IX.eyeWideL] + out[IX.eyeWideR]) / 2;
    const rest = U.lidRest * sat(1 - 2.5 * wide) + Math.max(0, gy) * 0.5;
    for (const s of SIDES) {
      const i = IX['eyeBlink' + s], base = sat(Math.max(out[i], 0) + rest * (1 - sat(out[i] * 3)));
      out[i] = f.eyesShut && !R.winking ? 1 : base + (1 - base) * lid;
      out[IX['eyeWide' + s]] *= 1 - lid;
      out[IX['eyeLookDown' + s]] = sat(gy / 0.35); out[IX['eyeLookUp' + s]] = sat(-gy / 0.35);
    }
    F.lookL = gx / 0.3; F.lookD = Math.max(-0.5, gy / 0.24);

    const W = P.W;
    for (let i = 0; i < N; i++) W[CHANNELS[i]] = sat(out[i]);
    if (f.facePose) for (const n of CHANNELS) W[n] = f.facePose[n] || 0;
    f.shown = W;
    const has = f.hasShape || {};
    if (has.jawOpen) { f.showFace(W); return; }
    legacy(P, f, W, lid, has);
    f.showFace(P.L);
  },
};

const SIDES = ['L', 'R'];
const LAUGH = pack({ mouthSmileL: 0.8, mouthSmileR: 0.75, cheekSquintL: 0.6, cheekSquintR: 0.55, eyeSquintL: 0.4, eyeSquintR: 0.4 });
const CRY = pack({ browInnerUp: 0.3, mouthFrownL: 0.2, mouthFrownR: 0.2, mouthShrugLower: 0.3, eyeSquintL: 0.2, eyeSquintR: 0.2 });
const STRAIN = pack({ browInnerUp: 0.15, browDownL: 0.12, browDownR: 0.12, mouthStretchL: 0.12, mouthStretchR: 0.12, nostrilDilate: 0.3 });
const ASK = pack({ browOuterUpL: 0.3, browOuterUpR: 0.25, browInnerUp: 0.2, eyeWideL: 0.1, eyeWideR: 0.1 });

function avert(P, A, sec) {
  const r = P.r, s = r() < 0.5 ? -1 : 1, a = U.avertRad * (0.7 + r() * 0.5);
  P.away[0] = s * a * (A.dir === 's' ? 1 : 0.6);
  P.away[1] = A.dir === 'd' ? a * 0.7 : A.dir === 'u' ? -a * 0.6 : (r() - 0.4) * a * 0.4;
  P.awayT = sec * (U.avertSec / 0.7);
  if (P.sinceBlink > 1 && r() < 0.5) P.blinkT = 0;
}

function gaze(P, f, dt, A) {
  const r = P.r, fixed = !!f.look && f.lookW > 0.2;
  P.sacT -= dt; P.awayT -= dt;
  if (P.sacT <= 0) {
    if (fixed) {
      // between the eyes and the mouth of whoever is faced
      const q = r(), a = U.scanRad;
      if (q < 0.4) { P.sac[0] = a; P.sac[1] = 0; } else if (q < 0.8) { P.sac[0] = -a; P.sac[1] = 0; } else if (q < 0.93) { P.sac[0] = 0; P.sac[1] = a * 1.6; } else { P.sac[0] = P.sac[1] = 0; }
      P.sac[0] += (r() - 0.5) * 0.015; P.sac[1] += (r() - 0.5) * 0.015;
    } else {
      const a = U.wanderRad * (A.dir === 'd' ? 0.6 : 1);
      P.sac[0] = r() < 0.3 ? 0 : (r() * 2 - 1) * a; P.sac[1] = (r() * 1.3 - 0.5) * a * 0.6 + (A.dir === 'd' ? 0.06 : 0);
      if (Math.abs(P.sac[0] - f.gaze[0]) > 0.15 && P.sinceBlink > 1.2 && r() < 0.4) P.blinkT = 0;
    }
    const dart = A.kin === 'fear' ? 0.55 : A.bl < 0.7 ? 1.5 : 1;
    P.sacT = (U.saccadeMinSec + r() * r() * (U.saccadeMaxSec - U.saccadeMinSec) * 1.6) * dart;
    if (P.awayT <= -1.5 && r() < (A.av + (P.habit.av || 0)) * (P.line ? 0.5 : P.heard ? 0.12 : 0.25)) avert(P, A, 0.5 + r() * 1.1);
  }
  const on = P.awayT > 0 && !f.person?.lookAt ? 1 : 0;
  P.awayW[0] = damp(P.awayW[0], P.away[0] * on, 25, dt); P.awayW[1] = damp(P.awayW[1], P.away[1] * on, 25, dt);
  const lim = f.hasShape?.jawOpen ? U.gazeMaxRad : U.gazeMaxLegacyRad;
  const tx = clamp(f.gazeTo[0] + P.sac[0] + P.awayW[0] + P.R.gazeX, -lim, lim), ty = clamp(f.gazeTo[1] + P.sac[1] + P.awayW[1] + P.R.gazeY, -lim * 0.8, lim * 0.8);
  f.glance[0] = P.sac[0]; f.glance[1] = P.sac[1];
  f.gaze[0] = damp(f.gaze[0], tx, U.saccadePerSec, dt); f.gaze[1] = damp(f.gaze[1], ty, U.saccadePerSec, dt);
}

// Heads with only the older mixed shapes keep the expressions written for them, moved by the same performance.
function legacy(P, f, W, lid, has) {
  const F = f.face, m = P.m, L = P.L, live = P.live, ex = P.ex;
  for (let i = 0; i < N; i++) P.exW[CHANNELS[i]] = sat(ex[i]);
  const X = reduce(P.exW, P.exL);
  const open = Math.max(0, (W.jawOpen - P.held * 0.6 * (1 - live)) * (1 - m.seal)), round = Math.max(m.funnel, m.pucker, ex[IX.mouthFunnel]);
  const wide = sat(m.spread * 1.1 + m.bite * 0.5) * (1 - round), gate = sat(open * 10 + m.bite);
  L.oo = has.oo ? sat(round * U.legacyRound * Math.max(gate, live * 0.6) * (1 - m.seal)) : 0;
  L.ee = has.ee ? sat(wide * U.legacyWide * gate) : 0;
  L.talk = Math.min(U.legacyJawMax, open * U.legacyJaw * (1 - 0.55 * L.oo) * (1 - 0.45 * L.ee));
  const talkK = sat(open / 0.4), laugh = P.flags & FLAG.laugh && P.line ? 0.15 + 0.4 * m.laugh : 0.5 * m.laugh;
  L.smile = Math.min(1.1, (F.smile + X.smile + laugh) * (1 - 0.15 * talkK - 0.4 * L.oo));
  L.angry = Math.min(1.1, (F.angry + X.angry * 0.8) * (1 - 0.15 * talkK));
  L.sad = Math.min(1.1, (F.sad + Math.max(0, X.sad) * 0.7) * (1 - 0.15 * talkK));
  L.fear = Math.min(1.1, (F.fear + X.fear * 0.8) * (1 - lid));
  L.brow = Math.min(1.1, F.brow + X.brow * (1 - 0.7 * sat(F.angry)));
  if (!has.brow) L.fear += L.brow * 0.5;
  const lids = (W.eyeBlinkL + W.eyeBlinkR) / 2, calmLids = lids * (1 - 0.5 * sat(F.smile + F.sad + F.angry) * (1 - lid) * (f.eyesShut && !P.R.winking ? 0 : 1));
  L.blink = P.R.wink > 0 ? Math.max(lids, Math.max(W.eyeBlinkL, W.eyeBlinkR) * 0.8) : Math.max(calmLids, sat(ex[IX.eyeBlinkL]));
  F.talk = L.talk; F.oo = L.oo; F.ee = L.ee; F.blink = L.blink;
}
