// Reads the lip-sync tracks written by tests/shrek-2/audio/voice/lips.py.
// A track is [loudness, legacy shapes, word times, words, phones, beats, reach]. Phones are aligned sounds,
// blended here into viseme weights with coarticulation. Every sample depends on time alone.
import { MIX, LIPS } from './tuning.js';

export const VISEMES = ['A', 'E', 'I', 'O', 'U', 'M', 'F', 'L', 'S', 'C', 'T', 'R', 'W'];
/** The shape an older seven-shape face shows for each viseme. */
export const LEGACY = { A: 'A', E: 'E', I: 'I', O: 'O', U: 'U', M: 'M', F: 'F', L: 'E', S: 'I', C: 'I', T: 'E', R: 'U', W: 'U' };
const N = VISEMES.length, IX = Object.fromEntries(VISEMES.map((v, i) => [v, i]));
const ROUND = [IX.O, IX.U, IX.W, IX.C];
// How far each shape drops the jaw.
const JAW = Float32Array.from([1, 0.75, 0.6, 0.88, 0.55, 0, 0.3, 0.55, 0.36, 0.4, 0.45, 0.5, 0.4]);

// Sound classes: target mix, dominance, how readily neighbours colour it, anticipation and release (s).
// Vowels first. Upper case in a track marks a stressed vowel or a firmly spoken consonant.
const SOUNDS = {
  a: [{ A: 1 }, 1.2, 0.05, 0.07, 0.07],            // father
  c: [{ A: 0.8, E: 0.2 }, 1.2, 0.05, 0.07, 0.07],  // cat
  u: [{ A: 0.75, E: 0.25 }, 1.1, 0.1, 0.07, 0.07], // cup
  e: [{ E: 1 }, 1.1, 0.1, 0.07, 0.07],             // bed
  x: [{ E: 0.85, A: 0.15 }, 0.7, 0.3, 0.05, 0.05], // about
  i: [{ I: 1 }, 1.2, 0.05, 0.07, 0.07],            // see
  j: [{ I: 0.8, E: 0.2 }, 1, 0.15, 0.06, 0.06],    // sit
  o: [{ O: 1 }, 1.3, 0.05, 0.09, 0.08],            // law
  q: [{ U: 0.8, O: 0.2 }, 1.2, 0.05, 0.09, 0.08],  // book
  v: [{ U: 1 }, 1.4, 0.05, 0.1, 0.08],             // food
  r: [{ R: 0.85, E: 0.15 }, 1.2, 0.05, 0.08, 0.07], // her
  m: [{ M: 1 }, 1.5, 0, 0.05, 0.05],
  f: [{ F: 1 }, 2.6, 0, 0.055, 0.05],
  l: [{ L: 1 }, 1.6, 0.2, 0.05, 0.05],
  s: [{ S: 1 }, 1.6, 0.2, 0.06, 0.05],             // s z
  d: [{ S: 1 }, 0.8, 0.45, 0.04, 0.04],            // t d n
  k: [{ S: 0.6, E: 0.4 }, 0.6, 0.65, 0.04, 0.04],  // k g ng
  h: [{ C: 1 }, 1.8, 0.1, 0.08, 0.06],             // sh ch j
  t: [{ T: 1 }, 2, 0.1, 0.05, 0.045],
  y: [{ I: 1 }, 1, 0.3, 0.05, 0.04],
  g: [{ R: 1 }, 1.7, 0.15, 0.07, 0.05],
  w: [{ W: 1 }, 2, 0.05, 0.09, 0.05],
  n: [{ E: 1 }, 0.5, 1, 0.06, 0.05],               // h takes the next vowel
  z: [{ A: 0.5, E: 0.5 }, 0.8, 0, 0.06, 0.08],     // a laugh or sigh outside the script
};
const VOWEL = new Set('acuexijoqvr');
const vec = mix => { const v = new Float32Array(N); for (const k in mix) v[IX[k]] = mix[k]; return v; };
for (const k in SOUNDS) SOUNDS[k][0] = vec(SOUNDS[k][0]);
const OLD = { A: 'a', E: 'e', I: 'i', O: 'o', U: 'v', M: 'm', F: 'f' };

const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const blank = () => { const o = {}; for (const v of VISEMES) o[v] = 0; return o; };

function envAt(env, t) {
  const x = t * MIX.mouthHz, i = Math.floor(x), n = env.length;
  if (i < 0 || i >= n) return 0;
  const a = env[i], b = i + 1 < n ? env[i + 1] : 0;
  return a + (b - a) * (x - i);
}
const swell = (env, t) => { t -= 0.5 / MIX.mouthHz; return (envAt(env, t - 0.03) + 2 * envAt(env, t) + envAt(env, t + 0.03)) / 4; };
function peak(env, a, b) {
  let m = 0; const i0 = Math.max(0, Math.floor(a * MIX.mouthHz)), i1 = Math.min(env.length - 1, Math.floor(b * MIX.mouthHz));
  for (let i = i0; i <= i1; i++) if (env[i] > m) m = env[i];
  return m;
}

/** Builds blendable segments from [{ c, a, b, strong }]. */
function prepare(raw, env, reach) {
  const S = [];
  for (const r of raw) {
    const d = SOUNDS[r.c]; if (!d) continue;
    const vow = VOWEL.has(r.c);
    S.push({ c: r.c, a: r.a, b: r.b, vow, strong: r.strong, v: Float32Array.from(d[0]), dom: d[1], give: d[2], lead: d[3] * LIPS.blend, lag: d[4] * LIPS.blend, amp: 1, free: r.c === 'z' });
  }
  // Close hairline gaps so the mouth flows from word to word.
  for (let i = 1; i < S.length; i++) {
    const g = S[i].a - S[i - 1].b;
    if (g > 0 && g < LIPS.bridgeSec) { const m = S[i - 1].b + g / 2; S[i - 1].b = m; S[i].a = m; if (g > 0.03) { S[i - 1].dipB = m; S[i].dipA = m; } }
  }
  // Loudness contour with the dips under closures filled in.
  const contour = Float32Array.from(env);
  for (const s of S) if (s.c === 'm' || s.c === 'f') {
    const i0 = Math.max(0, Math.floor(s.a * MIX.mouthHz) - 1), i1 = Math.min(env.length - 1, Math.ceil(s.b * MIX.mouthHz) + 1);
    for (let i = i0 + 1; i < i1; i++) contour[i] = Math.max(env[i], env[i0] + (env[i1] - env[i0]) * (i - i0) / (i1 - i0));
  }
  let top = 0.3; for (const v of contour) top = Math.max(top, v);
  for (let i = 0; i < contour.length; i++) contour[i] /= top;
  const joined = (i, j) => S[i] && S[j] && Math.abs(S[Math.max(i, j)].a - S[Math.min(i, j)].b) < 1e-4;
  const near = (i, dir, reach) => {
    for (let j = i + dir; joined(j - dir, j); j += dir) {
      if ((dir > 0 ? S[j].a - S[i].b : S[i].a - S[j].b) > reach) return null;
      if (S[j].vow) return S[j];
    }
    return null;
  };
  S.forEach((s, i) => { s.i = i; });
  const base = S.map(s => s.v);
  S.forEach((s, i) => {
    const len = s.b - s.a, loud = peak(contour, s.a, s.b);
    const next = near(i, 1, LIPS.reachSec), prev = near(i, -1, LIPS.reachSec * 0.6);
    const nv = next && base[next.i], pv = prev && base[prev.i];
    if (s.vow) {
      // Unstressed and hurried vowels fall short of their target and lean toward their neighbours.
      const full = s.strong ? LIPS.firmGain : LIPS.weakGain;
      const hurry = smooth(len / LIPS.fullVowelSec);
      s.amp = Math.min(1, reach * full * (LIPS.quietGain + (1 - LIPS.quietGain) * smooth(loud * 1.25)) * (0.7 + 0.3 * hurry));
      s.loud = Math.max(0.2, loud);
      // Vowel runs into vowel: glide across most of both.
      const nx = S[i + 1], pv0 = S[i - 1];
      if (nx?.vow && joined(i, i + 1)) s.lag = Math.max(s.lag, Math.min(LIPS.glideSec, (nx.b - nx.a) * 0.8));
      if (pv0?.vow && joined(i - 1, i)) s.lead = Math.max(s.lead, Math.min(LIPS.glideSec, (pv0.b - pv0.a) * 0.8));
      s.dom *= (s.strong ? 1.25 : 0.8) * (0.6 + 0.4 * hurry);
      const give = s.give * (s.strong ? 0.5 : 1) * LIPS.coarticulation;
      if (nv || pv) s.v = mix(base[i], nv, give * 0.6, pv, give * 0.4);
    } else if (!s.free) {
      s.amp = Math.min(1, reach * LIPS.consonantGain * (s.strong ? 1 : LIPS.weakConsonant) * (0.75 + 0.25 * smooth(loud * 1.5)));
      if ('mfwhltg'.includes(s.c)) s.amp = Math.min(1, (s.strong ? 1 : 0.85) * (0.6 + 0.4 * reach)); // shapes that must read clearly
      if (!s.strong) s.dom *= 0.7;
      if (s.give > 0 && (nv || pv)) {
        const give = Math.min(1, s.give * LIPS.coarticulation);
        // Rounding reaches back through a whole cluster ("stew", "true"); spreading reaches less far.
        const round = nv ? ROUND.reduce((m, k) => m + nv[k], 0) : 0;
        const fwd = nv ? Math.min(1, give * (0.75 + 0.6 * round)) : 0, back = pv ? Math.min(1 - fwd, give * (nv ? 0.3 : 0.8)) : 0;
        s.v = mix(base[i], nv, fwd, pv, back);
      }
      if (s.c === 'n' && !nv && !pv) s.amp *= 0.5;
    }
    if (s.free) s.amp = Math.min(1, reach);
    // Lips get ready before the first sound and let go slowly after the last.
    if (!joined(i - 1, i)) s.lead = Math.max(s.lead, LIPS.onsetSec);
    if (!joined(i, i + 1)) {
      s.lag = Math.max(s.lag, LIPS.releaseSec);
      // The end of a phrase relaxes before the sound is over.
      if (s.c !== 'm' && s.c !== 'f' && !s.free) s.tail = Math.min(len * 0.7, LIPS.tailSec);
    }
  });
  return { S, contour };
}
function mix(v, a, wa, b, wb) {
  const o = new Float32Array(N), w = Math.max(0, 1 - (a ? wa : 0) - (b ? wb : 0));
  for (let k = 0; k < N; k++) o[k] = v[k] * w + (a ? a[k] * wa : 0) + (b ? b[k] * wb : 0);
  return o;
}

/** [loudness, shapes, word times in centiseconds, words, phones, beats, reach in percent] -> track */
export function unpack([env, shapes, times, words, phones, beats, reach]) {
  const n = env.length, open = new Float32Array(n), shape = new Array(n).fill('M');
  for (let i = 0; i < n; i++) { const c = env.charCodeAt(i); open[i] = (c < 58 ? c - 48 : c - 87) / 31; }
  let at = 0; const raw = [];
  for (const m of shapes.matchAll(/([A-Z])(\d+)/g)) {
    const k = +m[2]; shape.fill(m[1], at, at + k);
    if (phones == null && (m[1] !== 'M' || (k <= 3 && at > 0 && at + k < n))) raw.push({ c: OLD[m[1]] || 'e', a: at / MIX.mouthHz, b: (at + k) / MIX.mouthHz, strong: true });
    at += k;
  }
  if (phones != null) {
    at = 0;
    for (const m of phones.matchAll(/([A-Za-z_])(\d+)/g)) {
      const k = +m[2], ch = m[1], c = ch.toLowerCase();
      if (c !== '_') raw.push({ c, a: at / 100, b: (at + k) / 100, strong: ch !== c });
      at += k;
    }
  }
  const w = words ? words.split(' ') : [];
  const B = [];
  if (beats) for (let i = 0; i + 1 < beats.length; i += 2) B.push([beats[i] / 100, beats[i + 1] / 100]);
  else if (phones == null) { // older tracks: beats from loudness peaks
    let last = -1;
    for (let i = 1; i < n - 1; i++) if (open[i] > 0.55 && open[i] >= open[i - 1] && open[i] > open[i + 1] && i / MIX.mouthHz - last > 0.4) { last = i / MIX.mouthHz; B.push([last, open[i] * 0.8]); }
  }
  const R = reach ? reach / 100 : 1, { S, contour } = prepare(raw, open, R);
  const T = { open, shape, words: times.map((t, i) => [t / 100, w[i] || '']), segs: S, contour, beats: B, jaw: 0 };
  if (phones != null) {
    // The jaw follows the blend. Lines with little open sound are lifted so that they still read.
    const o = blank(), jaw = new Float32Array(n); let top = 0; T.jaw = 1;
    for (let i = 0; i < n; i++) { blend(T, (i + 0.5) / MIX.mouthHz, o); jaw[i] = jawOf(o); top = Math.max(top, jaw[i]); }
    T.jaw = LIPS.jawGain * Math.min(LIPS.jawLift, Math.max(1, LIPS.jawFloor * R / Math.max(0.05, top * LIPS.jawGain)));
    for (let i = 0; i < n; i++) jaw[i] = knee(jaw[i] * T.jaw);
    T.open = jaw;
  }
  return T;
}

const acc = new Float32Array(N);
const knee = v => (v < 0.75 ? v : 0.75 + 0.25 * Math.tanh((v - 0.75) / 0.25));
function jawOf(o) { let j = 0; for (let k = 0; k < N; k++) j += o[VISEMES[k]] * JAW[k]; return j; }
function blend(T, t, out) {
  const S = T.segs; acc.fill(0);
  let lo = 0, hi = S.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (S[m].b < t - 0.4) lo = m + 1; else hi = m; }
  let sum = 0, amp = 0, on = 0, shut = 0;
  for (let i = lo; i < S.length && S[i].a < t + 0.4; i++) {
    const s = S[i];
    // The plateau sits inside the sound, so neighbours cross over at their boundary.
    const len = s.b - s.a, ia = Math.min(len * 0.45, Math.max(LIPS.crossSec, s.lead * 0.6)), ib = Math.min(len * 0.45, Math.max(LIPS.crossSec, s.lag * 0.6));
    const a = s.a + ia, b = s.b - ib;
    const k = t < a ? smooth(1 - (a - t) / (s.lead + ia)) : t > b ? smooth(1 - (t - b) / (s.lag + ib)) : 1;
    if (k <= 0) continue;
    let g = s.amp;
    if (s.free) {
      const e = swell(T.contour, t), o = smooth((e - 0.2) / 0.6);
      g = Math.min(1, e * 1.3) * s.amp;
      const f = k * s.dom; acc[IX.A] += f * o; acc[IX.E] += f * (1 - o);
      sum += f; amp += f * g; on += k; continue;
    }
    // Closures must land: hold them fully through their core.
    if (s.c === 'm') {
      const h = Math.min(len * 0.3, 0.02), d = t < s.a + h ? (s.a + h - t) / LIPS.closeSec : (t - s.b + h) / (LIPS.closeSec * 0.7);
      shut = Math.max(shut, smooth(1 - d) * (s.strong ? 1 : 0.85));
    }
    // Each syllable swells and fades with the voice, so the jaw keeps the rhythm of speech.
    if (s.vow) {
      const u = (t - s.a) / len, arch = len > 0.08 ? 1 - 0.18 * smooth(Math.abs(u - 0.4) / 0.6) : 1;
      g *= arch * (1 - LIPS.rhythm + LIPS.rhythm * Math.min(1, swell(T.contour, Math.min(s.b, Math.max(s.a, t))) / s.loud));
    }
    if (s.c !== 'm') { if (s.dipA != null) g *= 0.65 + 0.35 * smooth((t - s.dipA) / 0.07); if (s.dipB != null) g *= 0.65 + 0.35 * smooth((s.dipB - t) / 0.07); }
    if (s.tail) g *= 1 - 0.6 * smooth((t - (s.b - s.tail)) / (s.tail + s.lag));
    const f = k * Math.sqrt(k) * s.dom;
    for (let j = 0; j < N; j++) if (s.v[j]) acc[j] += f * s.v[j];
    sum += f; amp += f * g; on += k;
  }
  if (sum <= 1e-6) { for (let j = 0; j < N; j++) out[VISEMES[j]] = 0; return out; }
  const g = (amp / sum) * Math.min(1, on) / sum;
  for (let j = 0; j < N; j++) {
    let w = acc[j] * g;
    w = Math.min(1, w); w = j === IX.M ? w + (1 - w) * shut : w * (1 - shut);
    out[VISEMES[j]] = w < 0.002 ? 0 : Math.min(1, w);
  }
  return out;
}

/** Emphasis 0..1: swells ahead of each stressed syllable and eases off after it. */
export function stressAt(T, t) {
  let r = 1;
  for (const [b, s] of T.beats) {
    const d = t - b;
    if (d < -LIPS.stressRiseSec) break;
    if (d > LIPS.stressFallSec * 4) continue;
    const k = d < 0 ? smooth(1 + d / LIPS.stressRiseSec) : Math.exp(-d / LIPS.stressFallSec);
    r *= 1 - Math.min(1, s * k);
  }
  return 1 - r;
}

/** The mouth at t seconds into a line. Pass `into` to reuse an object. */
export function sample(track, t, into) {
  const x = (t + MIX.mouthLeadSec) * MIX.mouthHz, i = Math.floor(x), n = track.open.length;
  const out = into || { open: 0, viseme: 'M', visemes: blank(), stress: 0 };
  blend(track, t + LIPS.leadSec, out.visemes);
  if (i < 0 || i >= n) { out.open = 0; out.viseme = 'M'; } else {
    out.viseme = track.shape[i];
    if (!track.jaw) { const a = track.open[i], b = i + 1 < n ? track.open[i + 1] : 0; out.open = a + (b - a) * (x - i); }
  }
  if (track.jaw) out.open = knee(jawOf(out.visemes) * track.jaw);
  out.stress = stressAt(track, t);
  return out;
}
