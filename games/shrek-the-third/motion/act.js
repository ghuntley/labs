// Conversational acting: a captured performance chosen for the line and the speaker, retimed so its strokes land on
// stressed words, with accents from the voice, listeners who react and moods that linger.
import { C, SIDE, G, MT, Q0, Q1, Q2, Q3, newPose, clamp, lerp, sm, damp, env, rnd, strHash, mixG, addG, addSoft, usable, stateOf, clip, pick, takes, pose, meanOf, firstOf, clock, life } from './kit.js';
import { castOf, addPosture } from './clips.js';
import { textTrack, blankLips } from '../audio/lips.js';
import { reach, arm, pole, wrist, grip, fists } from '../beasts/rt/clipkit.js';
import { crossArms } from '../beasts/rt/talk.js';
import { GESTURE_OK } from '../beasts/rt/talk.js';
import { EMOTION_FACE } from '../core/vocab.js';

const sin = Math.sin;
// emotion -> [takes, family, keyed share]
const EMO = {};
const emo = (list, fam, tk, key = 0.25) => list.split(' ').forEach(e => (EMO[e] = { fam, tk, key }));
emo('neutral', 'neutral', 'say_neutral0 say_neutral1 say_neutral2 say_neutral3 say_explain0', 0.1);
emo('calm weary', 'calm', 'say_calm0 say_calm1 say_neutral1', 0.1);
emo('warm tender dreamy', 'warm', 'say_calm0 say_calm1 say_neutral2 say_chat0F', 0.3);
emo('pleading', 'warm', 'say_calm1 say_nervous0 say_explain0', 0.4);
emo('happy amused joking', 'open', 'say_neutral0 say_excited0 say_host0 say_host1 say_chat0F', 0.15);
emo('excited silly', 'open', 'say_excited0 say_excited1 say_excited2 say_explain1', 0.2);
emo('triumphant', 'open', 'say_excited1 say_explain1 say_quarrel0', 0.4);
emo('theatrical singing', 'grand', 'say_host0 say_explain1 say_quarrel0 say_teach0', 0.4);
emo('proud', 'grand', 'say_proud0 say_proud1 say_host0', 0.3);
emo('awed', 'grand', 'say_explain0 say_calm0 say_host1', 0.45);
emo('smug sly', 'sly', 'say_cool0 say_proud0 say_proud1', 0.3);
emo('sarcastic', 'sly', 'say_cool0 say_neutral3 say_proud1', 0.25);
emo('menacing', 'sly', 'say_angry1 say_cool0 say_proud0', 0.4);
emo('angry furious shouting', 'angry', 'say_angry0 say_angry1 say_angry2 say_quarrel0 say_quarrel1', 0.5);
emo('commanding urgent', 'angry', 'say_angry1 say_teach0 say_angry2 say_excited2', 0.35);
emo('disgusted', 'angry', 'say_angry0 say_quarrel1', 0.5);
emo('annoyed', 'annoyed', 'say_angry0 say_quarrel1 say_neutral3', 0.35);
emo('bored', 'annoyed', 'say_calm1 say_cool0', 0.4);
emo('determined', 'annoyed', 'say_proud1 say_angry1 say_teach0', 0.35);
emo('afraid panicked', 'fear', 'say_nervous0 say_nervous1 say_excited2', 0.5);
emo('nervous desperate', 'fear', 'say_nervous0 say_nervous1 say_neutral2', 0.4);
emo('awkward embarrassed', 'meek', 'say_nervous0 say_calm1 say_nervous1', 0.45);
emo('sad heartbroken', 'sad', 'say_sad0 say_sad1', 0.4);
emo('crying pained', 'sad', 'say_sad0 say_sad1', 0.7);
emo('surprised confused', 'wonder', 'say_explain0 say_excited0 say_neutral2', 0.45);
emo('whisper', 'hush', 'say_calm0 say_nervous0', 0.8);

// Body language per family: [spine, chest, head, tilt, shrug, forward shoulders, hip drop, ears, wag].
// Shoulders and ears carry most of it; the head stays near where close-ups look for it.
const MOODS = {
  neutral: [0.01, 0, 0, 0, 0, 0, 0, 0, 0.1], calm: [0, -0.01, 0, 0.03, -0.02, 0, 0, 0, 0.2], warm: [0.03, 0, -0.01, 0.08, 0, 0.03, 0, 0.2, 0.8],
  open: [-0.02, -0.04, -0.01, 0.04, 0.03, 0, 0, 0.5, 0.9], grand: [-0.04, -0.06, -0.08, 0, 0.02, -0.08, 0, 0.5, 0.3], sly: [0.04, 0.01, 0, 0.08, 0.03, 0.05, 0, -0.2, 0.1],
  angry: [0.06, 0.01, -0.03, 0, 0.1, 0.1, -0.015, -0.8, 0], annoyed: [0.02, 0, 0.02, 0.05, 0.04, 0.03, 0, -0.4, 0], fear: [-0.04, 0.04, 0.01, 0, 0.16, 0.12, -0.015, -0.8, 0],
  meek: [0.04, 0.04, 0.05, 0.07, 0.12, 0.14, -0.01, -0.5, 0], sad: [0.05, 0.06, 0.1, 0.04, -0.06, 0.16, -0.012, -0.9, 0], wonder: [-0.03, -0.02, 0.01, 0.07, 0.12, 0, 0, 0.6, 0.2], hush: [0.08, 0.03, -0.06, 0.07, 0.08, 0.1, -0.012, 0, 0],
};
const PREF = { neutral: 'neutral', calm: 'calm', warm: 'calm', open: 'excited', grand: 'proud', sly: 'proud', angry: 'angry', annoyed: 'angry', fear: 'nervous', meek: 'nervous', sad: 'sad', wonder: 'excited', hush: 'calm' };
const HEAR = { angry: 'hear_angry', annoyed: 'hear_angry', open: 'hear_excited', grand: 'hear_excited', fear: 'hear_nervous', meek: 'hear_nervous', sad: 'hear_sad', wonder: 'hear_excited' };

function mood(P, fam, w, side = 1, legs = 1) {
  const m = MOODS[fam]; if (!m || w <= 0.001) return;
  P[C.sx] += m[0] * w; P[C.cx] += m[1] * w; P[C.nx] += m[2] * w; P[C.nz] += m[3] * w * side;
  P[C.shrugL] += m[4] * w; P[C.shrugR] += m[4] * w; P[C.fwdL] += m[5] * w; P[C.fwdR] += m[5] * w;
  P[C.hy] += m[6] * w * legs; P[C.ear] += m[7] * w; P[C.wag] += m[8] * w;
}

export const trackOf = line => line.track || (line._mt ||= textTrack(line.text, Math.max(0.3, line.dur || 2)));
function beatsOf(tr, dur) {
  let b = tr.beats?.length ? tr.beats : [];
  if (!b.length && tr.words?.length) { const w = tr.words.reduce((a, x) => (x.stress > a.stress ? x : a), tr.words[0]); b = [(w.t0 + w.t1) / 2]; }
  if (!b.length) b = [Math.min(0.4, dur * 0.4)];
  return b;
}

// Plan a performance for one line: which take, and a time map that lands strokes on beats.
export function plan(S, line) {
  const E = EMO[line.emo] || EMO.neutral, I = clamp(line.int ?? 0.6), dur = Math.max(0.3, line.dur || 2), h = strHash((line.id || '') + (line.text || '')) ^ S.seed;
  const tr = trackOf(line), beats = beatsOf(tr, dur);
  const pref = S.K.say?.[PREF[E.fam]];
  let L = takes(pref && rnd(h, 1) < 0.7 ? pref : E.tk, S.fem); if (!L.length) L = takes('say_neutral0', S.fem);
  // never the same take twice running
  let i = Math.floor(rnd(h, 2) * L.length); if (L.length > 1 && L[i] === S.lastTake) i = (i + 1) % L.length;
  const tk = L[i]; S.lastTake = tk;
  const strokes = tk.b?.length ? tk.b : [tk.d * 0.3];
  // choose the stroke to start from: prefer one with company over the length of the line
  let best = 0, bs = -1e9;
  for (let j = 0; j < strokes.length; j++) {
    let n = 0; for (const s of strokes) { const d = (s - strokes[j] + tk.d) % tk.d; if (d < dur) n++; }
    const sc = -Math.abs(n - beats.length) + rnd(h, 10 + j) * 1.5; if (sc > bs) { bs = sc; best = j; }
  }
  const lead = MT.gestureLeadSec, map = [];
  let src = strokes[best], at = Math.max(0.05, beats[0] - lead);
  map.push([0, src - at], [at, src]);
  const un = []; for (let r = 0; r < 4; r++) for (const s of strokes) { const x = s + r * tk.d; if (x > src + 0.01) un.push(x); }
  let j = 0;
  for (let b = 1; b < beats.length; b++) {
    const t = beats[b] - lead, gap = t - at; if (gap < 0.3) continue;
    let pickJ = -1, err = 1e9;
    for (let q = j; q < un.length; q++) { const rate = (un[q] - src) / gap; if (rate > MT.warpMax) break; if (rate >= MT.warpMin && Math.abs(Math.log(rate)) < err) { err = Math.abs(Math.log(rate)); pickJ = q; } }
    if (pickJ < 0) continue;
    src = un[pickJ]; at = t; j = pickJ + 1; map.push([at, src]);
  }
  map.push([dur + 2, src + (dur + 2 - at) * 0.9]);
  // each drift of the head sets off from wherever the last one had got to
  const from = [0]; for (let b = 1; b < beats.length; b++) from.push(lerp(from[b - 1], rnd(h, 99 + b) * 2 - 1, sm(0, 0.35, beats[b] - beats[b - 1])));
  const text = String(line.text || '');
  return { line, tk, map, beats, from, E, I, dur, h, tr, flip: rnd(h, 3) < 0.4, ask: /\?\s*["']?$/.test(text), shout: /!/.test(text), side: rnd(h, 4) < 0.5 ? 1 : -1, lead: rnd(h, 5) < 0.7 ? 'R' : 'L', v: rnd(h, 6), lips: blankLips() };
}
export function srcTime(map, t) {
  for (let i = 1; i < map.length; i++) if (t <= map[i][0]) { const [t0, s0] = map[i - 1], [t1, s1] = map[i]; return s0 + ((s1 - s0) * (t - t0)) / Math.max(1e-4, t1 - t0); }
  const [t1, s1] = map[map.length - 1]; return s1 + (t - t1);
}
// Accent envelope: a quick rise into each beat and a slower release.
export function accent(beats, t, decay = MT.accentDecaySec) {
  let a = 0, n = -1;
  for (let i = 0; i < beats.length; i++) { const d = t - beats[i]; if (d < -0.12) break; n = i; const v = d < 0 ? sm(-0.12, 0, d) : Math.exp(-d / decay); if (v > a) a = v; }
  accent.i = n; return a;
}

// Signature shapes that capture underplays, laid over the take.
function signature(T, pl, R, t, k, acc) {
  const e = pl.line.emo, f = pl.E.fam, s = pl.lead, o = s === 'L' ? 'R' : 'L', I = pl.I, v = pl.v;
  const A = (sd, x, y, z, tw = -1.2, cu = 0.2, b = 0, pt = 0) => { arm(T, sd, x, y, z); pole(T, sd, 0.5, -1, -0.5); wrist(T, sd, b, tw); grip(T, sd, cu, pt, pt ? 0.8 : cu * 0.7); T[SIDE[sd].aw] = 0; };
  switch (f) {
    case 'warm': if (v < 0.45 && e !== 'pleading') { reach(T, R, s, 'chest', 0.08, -0.02, 0.03); pole(T, s, 0.8, -1, 0); wrist(T, s, 0.2, 0.3); grip(T, s, 0.15); return s; } A(s, 0.2, -0.5 + acc * 0.05, 0.6, -1.5); if (e === 'pleading') { A(o, 0.15, -0.5 + acc * 0.05, 0.6, -1.5); return 'B'; } return s;
    case 'open': if (e === 'triumphant') { A(s, 0.45, 0.6 + acc * 0.1, 0.3, 0, 1); A(o, 0.5, 0.3, 0.3, 0, 1); return 'B'; } A(s, 0.5, -0.3 + acc * 0.1, 0.5, -1.3, 0.1, -0.2); A(o, 0.5, -0.35 + acc * 0.08, 0.5, -1.3, 0.1, -0.2); return 'B';
    case 'grand': if (e === 'proud' && v < 0.5) { for (const d of 'LR') { reach(T, R, d, 'hip', 0.02, 0, 0); pole(T, d, 1, 0, -0.4); grip(T, d, 0.6); wrist(T, d, 0.3, 0); } return 'B'; } A(s, 0.7, 0.25 + acc * 0.1, 0.45, -1.4, 0.1, -0.3); A(o, 0.65, 0.0, 0.45, -1.4, 0.1, -0.3); return 'B';
    case 'sly': A(s, 0.1, -0.35, 0.55, -0.6 + sin(t * 2) * 0.5, v < 0.5 ? 1 : 0.45, 0, v < 0.5 ? 1 : 0); return s;
    case 'angry': if (e === 'commanding' || v < 0.4) { A(s, 0.15, -0.12 - acc * 0.1, 0.88, 0.3, 1, 0, 1); return s; }
      if (e === 'disgusted') { A(s, 0.25, -0.15, 0.6, 1.4, 0.1, -1); A(o, 0.3, -0.3, 0.5, 1.4, 0.1, -1); return 'B'; }
      A(s, 0.3, -0.25 - acc * 0.18, 0.55, 0, 1); A(o, 0.3, -0.35 - acc * 0.12, 0.5, 0, 1); return 'B';
    case 'annoyed': if (e === 'determined') { A(s, 0.1, -0.4 - acc * 0.1, 0.5, 0, 1); return s; } if (v < 0.5) { crossArms(T, R); return 'B'; } A(s, 0.4, -0.5, 0.5, -1.5); return s;
    case 'fear': if (I > 0.65 && e !== 'nervous') { for (const d of 'LR') A(d, 0.4, 0.05, 0.55, 1.2, 0.05, -0.9); } else for (const d of 'LR') A(d, -0.12, -0.5, 0.42, -0.3, 0.6); return 'B';
    case 'meek': if (v < 0.5) { reach(T, R, s, 'ear', 0.1, 0.1 + sin(t * 9) * 0.06, -0.5); pole(T, s, 1, 0.2, 0.3); grip(T, s, 0.5); return s; } for (const d of 'LR') A(d, -0.2, -0.68, 0.38, -0.5, 0.55); return 'B';
    case 'sad': if (e === 'crying') { for (const d of 'LR') { reach(T, R, d, 'eye', 0.15, -0.35, 0.25); pole(T, d, 0.4, -1, 0); grip(T, d, 0.5); } return 'B'; }
      if (e === 'pained' || v < 0.4) { reach(T, R, s, e === 'pained' ? 'belly' : 'chest', 0.05, 0, 0.03); pole(T, s, 0.8, -1, -0.2); grip(T, s, 0.3); return s; } return '';
    case 'wonder': for (const d of 'LR') A(d, 0.5, -0.5 + (e === 'surprised' ? 0.3 : 0), 0.4, -1.6, 0.1); return 'B';
    case 'hush': reach(T, R, s, 'mouth', 0.55, -0.1, 0.2); pole(T, s, 0.6, -1, 0); grip(T, s, 0.15); wrist(T, s, 0.2, 0); return s;
    default: A(s, 0.25, -0.55 + acc * 0.06, 0.5, -1.2); return s;
  }
}

const NOHEAD = { head: 0.3 }, R0 = newPose();
function perform(fig, P, line, w, c, moving, armsK = 1) {
  const S = castOf(fig), R = fig.rig;
  if (!S.pl || S.pl.line !== line || (line.track && S.pl.tr !== line.track)) S.pl = plan(S, line);
  const pl = S.pl; if (!pl.tk) return false;
  const live = c.a?.speaking === line || fig.lastA?.speaking === line;
  if (live) pl.t = line.t || 0; else pl.t = (pl.t ?? line.t ?? 0) + (fig.dt || 0);
  const t = pl.t, I = pl.I, f = pl.E.fam, amp = (0.55 + 0.7 * I) * S.K.amp;
  const e = sm(-0.05, MT.talkInSec, t) * (1 - 0.5 * sm(pl.dur - 0.15, pl.dur + MT.talkOutSec, t)), k = w * e;
  const acc = accent(pl.beats, t), bi = accent.i;
  const lips = live && line.lips ? line.lips : pl.tr.at(t, pl.lips);
  const stress = lips.stress || 0, pitch = lips.pitch || 0;
  pl.pitch = damp(pl.pitch || 0, pitch, 8, fig.dt || 0.016);
  const seated = /^(sit|kneel)/.test(fig.st.baseName || ''), go = moving, legs = seated ? 0 : 1 - go;

  const Q = pose(S, pl.tk, srcTime(pl.map, t), Q0, pl.flip, NOHEAD), M = meanOf(S, pl.tk, pl.flip);
  // torso and head ride on the body's own posture
  const bk = k * amp * (1 - 0.4 * go);
  const tk = bk * (1 - R.wide * 0.4), big = 1 - R.wide * 0.35;
  const lean0 = P[C.hrx] + P[C.sx] + P[C.cx], face0 = lean0 + P[C.nx];
  // Slow drift in the take is mostly removed, so the mood sets the carriage and the take supplies the life.
  const D = pl.drift ||= Float32Array.from(Q), dk = 1 - Math.exp(-(fig.dt || 0) / MT.talkDriftSec);
  for (const j of G.core) { D[j] += (Q[j] - D[j]) * dk; R0[j] = M[j] + (D[j] - M[j]) * MT.talkDriftCut; }
  addSoft(P, Q, R0, tk, G.torso, MT.talkTorsoRad * big); addSoft(P, Q, R0, tk, G.head, MT.talkHeadRad * big); addG(P, Q, M, bk, G.shrug);
  if (legs > 0) { addSoft(P, Q, R0, tk * legs, G.hips, 0.025); addSoft(P, Q, R0, tk * 0.7 * legs, G.hipR, 0.06); }
  for (const j of G.torso) P[j] += clamp(M[j], -0.15, 0.15) * 0.15 * k * (1 - R.wide * 0.7);
  mood(P, f, k * (0.5 + 0.7 * I), pl.side, legs);
  // accents on stressed syllables
  const a = acc * MT.accentRad * amp * k, dirn = rnd(pl.h, 100 + bi) * 2 - 1;
  const glide = bi < 0 ? 0 : lerp(pl.from[bi], dirn, sm(0, 0.35, t - pl.beats[bi] + 0.12));
  // faces stay readable: the head makes up for most of the lean below it
  const low = f === 'sad' || f === 'meek';
  P[C.nx] -= (P[C.hrx] + P[C.sx] + P[C.cx] - lean0) * (low ? 0.3 : 0.6);
  const dl = P[C.hrx] + P[C.sx] + P[C.cx] + P[C.nx] - face0, lim = (dl > 0 ? (low ? 0.24 : 0.16) : 0.13) * (0.7 + 0.3 * big);
  P[C.nx] += lim * Math.tanh(dl / lim) - dl;
  // nods swing about the level rather than only downward
  const nod = (acc - 0.3) * MT.accentRad * amp * k * big * (f === 'grand' || f === 'wonder' ? -0.5 : 1);
  P[C.nx] += nod - pl.pitch * 0.04 * k - stress * 0.015 * k;
  P[C.ny] += glide * 0.08 * amp * k; P[C.nz] += glide * 0.04 * amp * k; P[C.sy] += glide * 0.06 * amp * k;
  P[C.sx] += Math.abs(a) * 0.2; P[C.shrugL] += a * 0.5; P[C.shrugR] += a * 0.4;
  P[C.hy] -= a * (f === 'open' || f === 'angry' ? 0.12 : 0.05) * legs; P[C.hx] += glide * 0.015 * k * legs;
  if (pl.ask) { const q = sm(pl.dur * 0.6, pl.dur * 0.9, t) * k; P[C.nz] += 0.08 * q * pl.side; P[C.shrugL] += 0.08 * q; P[C.shrugR] += 0.08 * q; P[C.nx] -= 0.04 * q; }
  if (line.emo === 'crying') { const s = sin(t * 14) * 0.04 * k; P[C.shrugL] += s; P[C.shrugR] += s; }
  if (f === 'fear' && I > 0.6) P[C.hx] += sin(t * 31) * 0.004 * k * legs;

  // arms
  if (armsK > 0) {
    const gain = (0.85 + 0.6 * I * S.K.amp) * (1 - R.wide * 0.3);
    for (const j of G.hands) { const d = (Q[j] - M[j]) * gain; Q[j] = M[j] + 0.6 * Math.tanh(d / 0.6); }
    // lift low, mumbling gestures into a readable range and open them away from the body
    const quiet = f === 'sad' || f === 'calm' || f === 'meek' ? 0.35 : 1, lift = (0.1 + 0.16 * I) * quiet, wide = R.wide;
    for (const s of 'LR') { const ch = SIDE[s], up = sm(-0.95, -0.6, Q[ch.ay]); Q[ch.ay] += lift * up - acc * 0.09 * up * amp; Q[ch.az] += (0.1 - wide * 0.12) * up * quiet + acc * 0.06 * up; Q[ch.ax] += (0.08 * I + 0.04 + wide * 0.14) * up * quiet; Q[ch.ax] = Math.min(Q[ch.ax], 0.75); }
    Q1.set(Q); Q2.set(Q);
    const sig = signature(Q1, pl, R, t, k, acc), kw = clamp(pl.E.key * (0.8 + 0.7 * I) + S.K.odd * 0.5 + wide * 0.15);
    if (sig) for (const s of 'LR') if (sig === 'B' || sig === s) {
      // an arm the take leaves hanging borrows more of the signature
      const ch = SIDE[s], g = G['arm' + s], idleArm = sm(-0.55, -0.8, Q[ch.ay]) * (0.3 + 0.5 * I) * (pl.E.key > 0.2 ? 1 : 0.6);
      mixG(Q, Q1, Math.max(kw, idleArm), g);
      for (const j of G['hand' + s]) Q[j] += clamp((Q2[j] - M[j]) * 0.5 * kw, -0.15, 0.15);
    }
    // quiet lines use one hand; characters with a fixed stance keep the other where it was
    const one = I < 0.45 && !/open|grand|angry|fear|wonder/.test(f);
    const use = (0.6 + 0.4 * I) * (1 - 0.4 * go) * (seated ? 0.85 : 1) * armsK;
    const wl = k * use * (one && pl.lead !== 'L' ? 0.25 : 1), wr = k * use * (one && pl.lead !== 'R' ? 0.25 : 1);
    mixG(P, Q, wl * 0.97, G.armL); mixG(P, Q, wr * 0.97, G.armR);
  }
  if (live && !line.bark) { S.mood = f; S.moodI = I; S.moodT = 0; S.moodSide = pl.side; }
  S.spoke = fig.age;
  return true;
}

export function talkHook(fig, P, line, w, c, moving) {
  if (!MT.on.act || !usable(fig)) return false;
  // the runtime halves the weight the instant a walk starts; ease across instead
  const go = clamp(fig.st.moveW || 0);
  return perform(fig, P, line, (moving ? w * 2 : w) * (1 - 0.5 * go), c, go);
}

// Bases outside GESTURE_OK where the head and torso still act, and how much the arms may join.
const MORE = { arms_crossed: 0, hands_hips: 0, think: 0.3, carry: 0, hold_baby: 0, rock_baby: 0, bound: 0, chained: 0, struggle: 0, cower: 0, hands_up: 0, sit_slump: 0.6, sit_eat: 0, sneak_idle: 0.4, sneak_wall: 0, ride: 0.3, broom_ride: 0, carried: 0.4, hover: 0.6, tread: 0, cry: 0, beg: 0, sing: 0.5, fight_idle: 0, guard: 0, lie: 0, meditate: 0, steer: 0, play_piano: 0, hammer_work: 0, scrub: 0, stir: 0, tug: 0, push: 0, balance: 0, cheer: 0, dance: 0, clap: 0, laugh_loop: 0, flex: 0 };
const CALM = /^(idle|idle_\w+|listen|arms_crossed|hands_hips|sit|sit_floor|sit_slump|kneel|lean|think|carry|hold_baby)$/;

// Listening, lingering mood and acting in poses the talk hook does not reach.
export function actPose(fig, P, a, ctx, dt, fresh) {
  if (!MT.on.act || !usable(fig)) return;
  const S = castOf(fig), st = fig.st, base = st.baseName || 'idle', sp = a.speaking;
  const busy = a.act ? clamp(st.actLive ?? 1) : 0, free = 1 - busy;
  S.attend = fresh ? (sp ? 1 : 0) : damp(S.attend || 0, sp ? 1 : 0, sp ? 5 : 2, dt);
  // other bases
  const more = MORE[base];
  const on = sp && !a.act && more !== undefined && !GESTURE_OK(base);
  S.moreW = fresh ? (on ? 1 : 0) : damp(S.moreW || 0, on ? 1 : 0, on ? 6 : 4, dt);
  if (on) S.moreLine = sp;
  if (S.moreW > 0.01 && S.moreLine) { const c = fig.ctx; c.a = a; perform(fig, P, S.moreLine, S.moreW * 0.7 * (base === 'lie' ? 0.5 : 1), c, base === 'lie' || base === 'fight_idle' ? 1 : clamp(st.moveW || 0), more || 0); }

  const calm = CALM.test(base) && !a.data?.still && !a.mount, legs = /^(sit|kneel)/.test(base) ? 0 : 1 - sm(0.1, 0.5, st.moveW || 0);
  // lingering mood
  if (MT.on.mood && S.mood) {
    if (!sp) S.moodT += dt;
    const w = (1 - sm(MT.moodHoldSec, MT.moodHoldSec + MT.moodFadeSec, S.moodT)) * (1 - (st.talkW || 0)) * free * (calm ? 1 : 0);
    S.moodW = fresh ? w : damp(S.moodW || 0, w, 4, dt);
    if (S.moodT > MT.moodHoldSec + MT.moodFadeSec) S.mood = null;
    else mood(P, S.mood, S.moodW * (0.3 + 0.5 * S.moodI), S.moodSide, legs);
  }
  // listening
  if (!MT.on.listen) return;
  const L = ctx.g?.line, who = L?.actorRef;
  let hear = false;
  if (L && who && who !== a && !sp && calm && !a.act && fig.curLod < 2 && who.pos && a.pos) {
    const d = Math.hypot(who.pos[0] - a.pos[0], who.pos[2] - a.pos[2]);
    hear = d < MT.listenRangeM || a.lookAt === who;
  }
  if (hear && S.heard !== L) {
    const h = strHash(L.id || L.text) ^ S.seed, E = EMO[L.emo] || EMO.neutral;
    S.heard = L; S.hl = { h, E, delay: lerp(MT.listenDelaySec[0], MT.listenDelaySec[1], rnd(h, 1)), beats: beatsOf(trackOf(L), L.dur || 2), direct: a.lookAt === who || who.lookAt === a, kind: rnd(h, 2), I: clamp(L.int ?? 0.6) };
  }
  S.hearW = fresh ? (hear ? 1 : 0) : damp(S.hearW || 0, hear ? 1 : 0, hear ? MT.listenK : 1.5, dt);
  if (S.hearW < 0.01 || !S.hl) return;
  const H = S.hl, w = S.hearW * free * (H.direct ? 1 : 0.6) * (calm ? 1 : 0.3), t = (S.heard.t || 0) - H.delay, f = H.E.fam;
  if (hear) H.t = t; else H.t = (H.t ?? t) + dt;
  const tt = H.t, tk = pick(S, HEAR[f] || 'listen0 listen1 listen2', 70);
  if (tk) { const Q = pose(S, tk, clock(S, fig.t), Q0, S.flip), M = meanOf(S, tk, S.flip); addSoft(P, Q, M, w, G.torso, 0.06); addSoft(P, Q, M, w * 0.7, G.head, 0.1); addSoft(P, Q, M, w * legs, G.hips, 0.02); }
  const acc = accent(H.beats, tt, 0.35), r = sm(0, 0.5, tt) * w * (0.5 + 0.6 * H.I);
  // attention: lean in a little
  P[C.sx] += 0.02 * w; P[C.nz] += 0.05 * w * (S.flip ? 1 : -1);
  switch (f) {
    case 'angry': P[C.sx] -= 0.06 * r; P[C.nx] -= 0.01 * r; P[C.shrugL] += 0.08 * r; P[C.shrugR] += 0.08 * r; P[C.hz] -= 0.025 * r * legs; P[C.nx] -= acc * 0.05 * w; break;
    case 'annoyed': case 'sly': P[C.nz] += 0.08 * r; P[C.sx] -= 0.03 * r; if (H.kind < 0.4) P[C.ny] += sin(tt * 7) * 0.08 * r * env(clamp(tt / 1.5)); break;
    case 'open': P[C.nx] += acc * 0.1 * w; P[C.cx] -= 0.04 * r; if (H.kind < 0.5) { const b = Math.max(0, sin(tt * 16)) * acc * w; P[C.shrugL] += b * 0.08; P[C.shrugR] += b * 0.08; } break;
    case 'sad': P[C.nx] += 0.06 * r + acc * 0.05 * w; P[C.nz] += 0.07 * r; P[C.sx] += 0.03 * r; P[C.shrugL] -= 0.03 * r; P[C.shrugR] -= 0.03 * r; break;
    case 'fear': P[C.shrugL] += 0.08 * r; P[C.shrugR] += 0.08 * r; P[C.sx] += 0.04 * r; P[C.ny] += sin(tt * 2.5) * 0.12 * r * (H.kind < 0.5 ? 1 : 0); break;
    case 'wonder': case 'grand': P[C.sx] -= 0.04 * r; P[C.nx] -= 0.03 * r; P[C.shrugL] += 0.06 * r * acc; P[C.shrugR] += 0.06 * r * acc; break;
    default: if (H.kind < 0.7) P[C.nx] += acc * 0.1 * w; else P[C.nz] += 0.06 * r;
  }
  if (legs > 0) { const s = (rnd(H.h, 3) * 2 - 1) * sm(0.2, 1.2, tt) * w * legs; P[C.hx] += s * 0.03; P[C.hrz] -= s * 0.04; P[C.sz] += s * 0.04; }
}

const ECHO = { angry: 'fear', open: 'smile', sad: 'sad', fear: 'fear', wonder: 'surprise', grand: 'awe', sly: 'confused', annoyed: 'sheepish' };
export function faceHook(fig, fs, a, ctx, dt, fresh) {
  const S = fig.mo; if (!S || !MT.on.act) return;
  if (fs.face !== 'neutral' || fs.over || a.speaking) return;
  if (S.hearW > 0.05 && S.hl && S.hl.direct) { const e = ECHO[S.hl.E.fam]; if (e) { fs.over = e; fs.overW = 0.35 * S.hearW * S.hl.I * sm(0, 0.6, S.hl.t || 0); return; } }
  if (S.mood && S.moodW > 0.05 && S.pl) { const e = EMOTION_FACE[S.pl.line.emo]; if (e && e !== 'neutral') { fs.over = e; fs.overW = 0.3 * S.moodW; } }
}
