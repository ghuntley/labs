// Speech tracks for lip sync and acting. Pure data and maths, so it runs in node.
//
// `line.speech` describes the whole line: { dur, voiced, segs, words, beats, phrases, at(t, out) }.
//   segs    [[t0, t1, shape, strength], ...] in seconds, shapes from LIP_SHAPES
//   words   [{ t0, t1, word, stress }]
//   beats   [[t, strength], ...] stressed syllables, in time order
//   phrases [{ t0, t1, end }] where `end` is '.', '?', '!', ',' or ''
// `line.lips` is the track sampled for this frame (see `blankLips`).
//
// Recorded lines come from audio.speech(line), which returns the same fields as plain data (plus optional
// `fps`, `loud` and `pitch` curves). Anything left out is worked out here from the text.
import { clamp, mix, hash, random } from './math.js';

export const LIPS = {
  fps: 60,
  leadSec: 0.04,          // lips move a little before the sound
  attackSec: 0.07, releaseSec: 0.08,
  roundAttackSec: 0.12,   // rounding is prepared early
  shutAttackSec: 0.05, shutReleaseSec: 0.04,
  minShutSec: 0.05,
  beatRiseSec: 0.14, beatFallSec: 0.4,
  phraseGapSec: 0.28,
  loudFloor: 0.45,        // share of jaw travel kept in quiet speech
};

// shape: [jaw opening, dominance, rounding, widening, legacy viseme, relative length]
const SHAPE = {
  aa: [1.0, 1.0, 0, 0.15, 'A', 2.2], E: [0.62, 0.9, 0, 0.6, 'E', 2.0], I: [0.36, 0.9, 0, 0.9, 'I', 1.9],
  O: [0.72, 1.1, 0.8, 0, 'O', 2.2], U: [0.28, 1.1, 1, 0, 'U', 1.8],
  PP: [0, 4, 0, 0, 'M', 1.0], FF: [0.1, 3, 0, 0.1, 'F', 1.1], TH: [0.3, 1.2, 0, 0.2, 'L', 1.0],
  DD: [0.28, 0.5, 0, 0.2, 'E', 0.8], kk: [0.36, 0.4, 0, 0.2, 'E', 0.9], CH: [0.24, 1.3, 0.6, 0, 'U', 1.2],
  SS: [0.14, 1.0, 0, 0.5, 'E', 1.2], nn: [0.32, 0.6, 0, 0.2, 'L', 0.9], RR: [0.3, 0.9, 0.45, 0, 'U', 1.0],
};
export const LIP_SHAPES = Object.keys(SHAPE);
const IDX = Object.fromEntries(LIP_SHAPES.map((s, i) => [s, i])), N = LIP_SHAPES.length;
const VOWEL = new Set(['aa', 'E', 'I', 'O', 'U']), SHUT = new Set(['PP', 'FF']);
const ALIAS = { A: 'aa' };
// ARPAbet phonemes, with or without a stress digit.
const ARPA = { AA: 'aa', AE: 'aa', AH: 'aa', AY: 'aa I', AW: 'aa U', EH: 'E', EY: 'E I', ER: 'RR', IH: 'I', IY: 'I', OW: 'O U', OY: 'O I', AO: 'O', UH: 'U', UW: 'U',
  P: 'PP', B: 'PP', M: 'PP', F: 'FF', V: 'FF', TH: 'TH', DH: 'TH', T: 'DD', D: 'DD', K: 'kk', G: 'kk', NG: 'kk', CH: 'CH', JH: 'CH', SH: 'CH', ZH: 'CH',
  S: 'SS', Z: 'SS', N: 'nn', L: 'nn', R: 'RR', W: 'U', Y: 'I', HH: '' };
export const legacyViseme = s => SHAPE[s]?.[4] || 'rest';

// ------------------------------------------------------------------ spelling to sounds
const LEX = Object.fromEntries(`the:TH E|a:E|i:aa I|you:I U|your:I O RR|to:DD U|do:DD U|of:E FF|one:U aa nn|once:U aa nn SS|two:DD U|who:U|what:U aa DD|was:U aa SS|are:aa RR|is:I SS|as:aa SS|has:aa SS|his:I SS
have:aa FF|give:kk I FF|live:nn I FF|love:nn aa FF|come:kk aa PP|some:SS aa PP|done:DD aa nn|none:nn aa nn|gone:kk O nn|move:PP U FF|said:SS E DD|says:SS E SS|again:E kk E nn|been:PP I nn|were:U RR
there:TH E RR|where:U E RR|here:I RR|their:TH E RR|they:TH E I|eye:aa I|eyes:aa I SS|oh:O U|no:nn O U|so:SS O U|go:kk O U|know:nn O U|though:TH O U|through:TH RR U|enough:I nn aa FF|rough:RR aa FF|tough:DD aa FF
laugh:nn aa FF|could:kk U DD|would:U U DD|should:CH U DD|people:PP I PP nn|friend:FF RR E nn DD|great:kk RR E I DD|heart:aa RR DD|sure:CH U RR|any:E nn I|many:PP E nn I|very:FF E RR I|only:O U nn nn I
because:PP I kk O SS|about:E PP aa U DD|now:nn aa U|how:aa U|down:DD aa U nn|out:aa U DD|our:aa U RR|hour:aa U RR|four:FF O RR|door:DD O RR|floor:FF nn O RR|poor:PP O RR|good:kk U DD|look:nn U kk|book:PP U kk|took:DD U kk
put:PP U DD|full:FF U nn|pull:PP U nn|push:PP U CH|all:O nn|talk:DD O kk|walk:U O kk|want:U O nn DD|water:U O DD RR|watch:U O CH|yeah:I E|hey:E I|okay:O U kk E I|wow:U aa U|ooh:U|uh:aa|um:aa PP|hmm:PP|mmm:PP
ogre:O U kk RR|ogres:O U kk RR SS|shrek:CH RR E kk|donkey:DD O nn kk I|fiona:FF I O U nn E|farquaad:FF aa RR kk U aa DD|duloc:DD U nn O kk|princess:PP RR I nn SS E SS|dragon:DD RR aa kk E nn|swamp:SS U O PP PP
onion:aa nn I E nn|onions:aa nn I E nn SS|castle:kk aa SS nn|knight:nn aa I DD|knights:nn aa I DD SS|monsieur:PP E SS I RR|gingerbread:CH I nn CH RR PP RR E DD|thelonius:TH E nn O U nn I E SS|listen:nn I SS nn|island:aa I nn E nn DD`.replace(/\n/g, '|').split('|').map(e => { const [w, p] = e.split(':'); return [w, p]; }));
const RULES = [['tion', 'CH E nn'], ['sion', 'CH E nn'], ['ture', 'CH RR'], ['ough', 'O'], ['augh', 'O'], ['eigh', 'E I'], ['igh', 'aa I'], ['tch', 'CH'], ['dge', 'CH'], ['sch', 'SS kk'],
  ['ch', 'CH'], ['sh', 'CH'], ['th', 'TH'], ['ph', 'FF'], ['wh', 'U'], ['ck', 'kk'], ['ng', 'kk'], ['qu', 'kk U'], ['gh', ''], ['wr', 'RR'], ['kn', 'nn'],
  ['ee', 'I'], ['ea', 'I'], ['oo', 'U'], ['ou', 'aa U'], ['ow', 'O U'], ['oa', 'O U'], ['ai', 'E I'], ['ay', 'E I'], ['oi', 'O I'], ['oy', 'O I'], ['au', 'O'], ['aw', 'O'], ['ie', 'I'], ['ei', 'E I'], ['eu', 'I U'], ['ew', 'I U'], ['ue', 'U'], ['ui', 'U'],
  ['ar', 'aa RR'], ['er', 'RR'], ['ir', 'RR'], ['ur', 'RR'], ['or', 'O RR']];
const ONE = { a: 'aa', b: 'PP', c: 'kk', d: 'DD', e: 'E', f: 'FF', g: 'kk', h: '', i: 'I', j: 'CH', k: 'kk', l: 'nn', m: 'PP', n: 'nn', o: 'aa', p: 'PP', q: 'kk', r: 'RR', s: 'SS', t: 'DD', u: 'aa', v: 'FF', w: 'U', x: 'kk SS', y: 'I', z: 'SS' };
const LONG = { a: 'E I', e: 'I', i: 'aa I', o: 'O U', u: 'U' };
const spelled = new Map();
export function spell(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, '');
  if (spelled.has(w)) return spelled.get(w);
  const key = w; let out;
  if (LEX[w]) out = LEX[w].split(' ');
  else {
    w = w.replace(/(.)\1{2,}/g, '$1$1'); out = [];
    const magic = w.length > 2 && /[aeiou][^aeiouwxy]e$/.test(w) ? w.length - 3 : -1;
    const body = w.length > 2 && /[^aeiou]e$/.test(w) && !/[^aeiou]le$/.test(w) ? w.slice(0, -1) : w;
    for (let i = 0; i < body.length;) {
      const c = body[i], nx = body[i + 1] || '';
      let s = null, n = 1;
      if (i === magic) s = LONG[c];
      else for (const [r, p] of RULES) if (body.startsWith(r, i)) { if ((r === 'wr' || r === 'kn') && i) continue; s = p; n = r.length; break; }
      if (s === null) {
        if (c === nx && !'aeiou'.includes(c)) { i++; continue; }
        s = ONE[c] ?? '';
        if (c === 'c' && 'eiy'.includes(nx) && nx) s = 'SS';
        if (c === 'g' && 'ei'.includes(nx) && nx && i > 0) s = 'CH';
        if (c === 'y' && body.length <= 3 && i === body.length - 1) s = 'aa I';
        if (c === 'o' && i === body.length - 1) s = 'O U';
        if (c === 'e' && body.length <= 2 && i === body.length - 1) s = 'I';
      }
      if (s) for (const q of s.split(' ')) if (out[out.length - 1] !== q || VOWEL.has(q)) out.push(q);
      i += n;
    }
  }
  if (spelled.size > 4000) spelled.clear();
  spelled.set(key, out); return out;
}

const SMALL = new Set('a an the of to in on at for and or but is am are was be it its i you he she we they me my your his her our as by with that this do so if from'.split(' '));
const bare = w => String(w).toLowerCase().replace(/[^a-z']/g, '').replace(/^'+|'+$/g, '');
function tokens(text) {
  const out = [], s = String(text || '').normalize('NFKD').replace(/’/g, "'").replace(/[^\x00-\x7f]/g, ' ');
  for (const m of s.matchAll(/([A-Za-z']+)([^A-Za-z']*)/g)) {
    const word = m[1].replace(/^'+|'+$/g, ''); if (!word) continue;
    const tail = m[2], end = tail.includes('?') ? '?' : tail.includes('!') ? '!' : tail.includes('.') ? '.' : /[,;:]|--/.test(tail) ? ',' : '';
    out.push({ word, end });
  }
  return out;
}
const stressSet = L => new Set(String(Array.isArray(L.stress) ? L.stress.join(' ') : L.stress || '').split(/[\s,]+/).map(bare).filter(Boolean));

// ------------------------------------------------------------------ building a track
function expand(seg) {
  const [t0, t1, name, k = 1] = Array.isArray(seg) ? seg : [seg.t0, seg.t1, seg.shape ?? seg.v ?? seg.ph, seg.k];
  let list;
  if (SHAPE[name]) list = [name];
  else { const base = String(name).replace(/\d$/, ''); list = ARPA[base] !== undefined ? ARPA[base].split(' ').filter(Boolean) : ALIAS[name] ? [ALIAS[name]] : []; }
  const d = (t1 - t0) / (list.length || 1);
  return list.map((s, i) => [t0 + i * d, t0 + (i + 1) * d, s, k]);
}

// Lay the sounds of each word over its span.
function lay(words) {
  const segs = [];
  for (const W of words) {
    const ph = spell(W.word); if (!ph.length) continue;
    const first = ph.findIndex(p => VOWEL.has(p));
    const len = ph.map((p, i) => SHAPE[p][5] * (i === first ? 1 + 0.5 * W.stress : 1)), tot = len.reduce((a, b) => a + b, 0);
    let t = W.t0;
    ph.forEach((p, i) => { const d = (W.t1 - W.t0) * len[i] / tot; segs.push([t, t + d, p, VOWEL.has(p) ? clamp(0.6 + 0.45 * W.stress) : 1]); t += d; });
  }
  return segs;
}

function guessWords(L, dur, onsets) {
  const T = tokens(L.text), want = stressSet(L), R = random(hash(L.id || L.text || 'x'));
  const W = T.map(({ word, end }) => {
    const b = bare(word), ph = spell(word), size = ph.reduce((n, p) => n + SHAPE[p][5], 0) || 1;
    const stress = want.has(b) ? 1 : SMALL.has(b) ? 0.15 : clamp(0.35 + size * 0.03 + R() * 0.15, 0, 0.7);
    return { word, end, size: size * (0.85 + 0.4 * stress), stress };
  });
  if (!W.length) return W;
  if (!W.some(w => w.stress === 1)) W.reduce((a, b) => (b.stress > a.stress ? b : a)).stress = 0.85;
  if (onsets?.length === W.length) {
    W.forEach((w, i) => { w.t0 = onsets[i][0]; const next = onsets[i + 1]?.[0] ?? Math.max(w.t0 + 0.15, dur - 0.08); w.t1 = Math.min(next, w.t0 + 0.12 + w.size * 0.07); });
  } else {
    const pause = w => (w.end ? (w.end === ',' ? 2.5 : 4.5) : 0);
    const tot = W.reduce((n, w, i) => n + w.size + (i < W.length - 1 ? pause(w) : 0), 0);
    const t0 = Math.min(0.06, dur * 0.05), span = Math.max(0.1, dur - t0 - Math.min(0.25, dur * 0.12)), k = Math.min(span / tot, 0.075);
    let t = t0;
    for (const w of W) { w.t0 = t; w.t1 = t + w.size * k; t = w.t1 + pause(w) * k; }
  }
  return W;
}

// Build a track for a line. `src` is optional measured data with any of the track's fields.
export function makeSpeech(L, src = null) {
  src ||= {};
  const dur = src.dur || L.dur || 2, voiced = !!(src.segs || src.words || src.loud || L.words?.length);
  let words = src.words?.map(w => (Array.isArray(w) ? { t0: w[0], t1: w[1], word: w[2], stress: w[3] ?? 0.5 } : { stress: 0.5, ...w }));
  const guessed = words ? null : guessWords(L, dur, L.words);
  words ||= guessed;
  let segs = src.segs ? src.segs.flatMap(expand) : lay(words);
  segs = segs.filter(s => s[1] > s[0]).sort((a, b) => a[0] - b[0]);
  // Closures need a moment to be seen.
  for (const s of segs) if (SHUT.has(s[2]) && s[1] - s[0] < LIPS.minShutSec) { const c = (s[0] + s[1]) / 2; s[0] = c - LIPS.minShutSec / 2; s[1] = c + LIPS.minShutSec / 2; }

  let beats = src.beats;
  if (!beats) {
    beats = [];
    for (const w of words) {
      if (w.stress < 0.55) continue;
      const v = segs.find(s => s[0] >= w.t0 - 0.01 && s[0] < w.t1 && VOWEL.has(s[2])), t = v ? v[0] + Math.min(0.06, (v[1] - v[0]) / 2) : w.t0;
      const last = beats[beats.length - 1];
      if (last && t - last[0] < 0.45) { if (w.stress > last[1]) { last[0] = t; last[1] = w.stress; } } else beats.push([t, w.stress]);
    }
  }
  let phrases = src.phrases;
  if (!phrases) {
    phrases = []; const ends = guessed ? null : tokens(L.text); let cur = null;
    words.forEach((w, i) => {
      const end = w.end ?? (ends?.length === words.length ? ends[i].end : '');
      if (cur && w.t0 - cur.t1 > LIPS.phraseGapSec) { phrases.push(cur); cur = null; }
      cur ||= { t0: w.t0, t1: w.t1, end: '' }; cur.t1 = w.t1;
      if (end) { cur.end = end; phrases.push(cur); cur = null; }
    });
    if (cur) phrases.push(cur);
  }
  for (const w of words) { delete w.size; if (guessed) delete w.end; }

  // Bake the curves once.
  const fps = LIPS.fps, n = Math.ceil((dur + 0.3) * fps) + 1, curve = new Float32Array(n * N), jaw = new Float32Array(n), loud = new Float32Array(n), stress = new Float32Array(n), pitch = new Float32Array(n);
  const power = L.power ?? 0.6, amp = L.mood === 'whisper' ? 0.6 : 0.75 + 0.35 * power;
  const sample = (arr, t) => { if (!arr?.length) return 0; const f = clamp(t * (src.fps || 25), 0, arr.length - 1), i = Math.floor(f); return mix(arr[i], arr[Math.min(arr.length - 1, i + 1)], f - i); };
  for (const [t, k] of beats) for (let f = Math.max(0, Math.floor((t - LIPS.beatRiseSec) * fps)); f < Math.min(n, (t + LIPS.beatFallSec) * fps); f++) {
    const d = f / fps - t, u = d < 0 ? 1 + d / LIPS.beatRiseSec : 1 - d / LIPS.beatFallSec, v = clamp(u); stress[f] = Math.max(stress[f], k * v * v * (3 - 2 * v));
  }
  for (let f = 0; f < n; f++) {
    const t = f / fps;
    if (src.pitch) pitch[f] = clamp(sample(src.pitch, t), -1, 1);
    else { const P = phrases.find(p => t >= p.t0 - 0.1 && t <= p.t1 + 0.1); if (P) { const u = clamp((t - P.t0) / Math.max(0.2, P.t1 - P.t0)); pitch[f] = clamp(0.2 - 0.4 * u + 0.5 * stress[f] + (P.end === '?' ? 0.9 * u ** 3 : P.end === ',' ? 0.4 * u ** 3 : -0.3 * u ** 3), -1, 1); } }
    if (src.loud) loud[f] = clamp(sample(src.loud, t));
  }
  if (!src.loud) for (const [t0, t1, s, k] of segs) {
    const v = VOWEL.has(s) ? k * (0.55 + 0.45 * SHAPE[s][0]) * amp : SHUT.has(s) ? 0.15 : 0.35 * amp;
    for (let f = Math.max(0, Math.floor(t0 * fps)); f < Math.min(n, t1 * fps); f++) loud[f] = Math.max(loud[f], clamp(v));
  }
  // Dominance blending: each sound reaches into its neighbours, and strong shapes win.
  const dom = new Float32Array(n * N), tot = new Float32Array(n), cover = new Float32Array(n), shut = new Float32Array(n);
  for (const [t0, t1, s, k] of segs) {
    const S = SHAPE[s], i = IDX[s], hard = SHUT.has(s);
    const att = hard ? LIPS.shutAttackSec : S[2] > 0.5 ? LIPS.roundAttackSec : LIPS.attackSec, rel = hard ? LIPS.shutReleaseSec : LIPS.releaseSec;
    for (let f = Math.max(0, Math.floor((t0 - att) * fps)); f < Math.min(n, (t1 + rel) * fps); f++) {
      const t = f / fps; let u = t < t0 ? 1 - (t0 - t) / att : t > t1 ? 1 - (t - t1) / rel : 1; u = clamp(u); u = u * u * (3 - 2 * u);
      if (!u) continue;
      const d = u * S[1]; dom[f * N + i] += d * (VOWEL.has(s) ? k : 1); tot[f] += d; if (u > cover[f]) cover[f] = u;
      if (hard && u > shut[f]) shut[f] = u;
    }
  }
  const iP = IDX.PP, iF = IDX.FF;
  for (let f = 0; f < n; f++) {
    if (!tot[f]) continue;
    const gain = src.loud ? mix(LIPS.loudFloor, 1.1, clamp(loud[f] * 1.3)) : amp;
    let j = 0;
    for (let i = 0; i < N; i++) {
      let w = dom[f * N + i] / tot[f] * cover[f]; if (!w) continue;
      const s = LIP_SHAPES[i];
      if (i === iP || i === iF) w = Math.max(w, shut[f] * (dom[f * N + i] / (dom[f * N + iP] + dom[f * N + iF])));
      else { w *= 1 - 0.85 * shut[f]; if (VOWEL.has(s)) w = clamp(w * gain); }
      curve[f * N + i] = w; j += w * SHAPE[s][0];
    }
    jaw[f] = clamp(j * 1.15);
  }
  const T = { dur, voiced, segs, words, beats, phrases, fps, measured: !!src.segs,
    at(t, out = blankLips()) {
      out.t = t; out.voiced = voiced;
      const x = clamp((t + LIPS.leadSec) * fps, 0, n - 1), f = Math.floor(x), g = Math.min(n - 1, f + 1), u = x - f;
      let best = 0.05, shape = 'sil', round = 0, wide = 0;
      for (let i = 0; i < N; i++) {
        const s = LIP_SHAPES[i], w = mix(curve[f * N + i], curve[g * N + i], u); out.w[s] = w;
        if (w > best) { best = w; shape = s; } round += w * SHAPE[s][2]; wide += w * SHAPE[s][3];
      }
      out.shape = shape; out.round = clamp(round); out.wide = clamp(wide); out.shut = clamp(out.w.PP + out.w.FF);
      out.jaw = mix(jaw[f], jaw[g], u); out.loud = mix(loud[f], loud[g], u); out.stress = mix(stress[f], stress[g], u); out.pitch = mix(pitch[f], pitch[g], u);
      return out;
    },
    // The next beat after t, or null.
    next(t) { for (const b of beats) if (b[0] >= t) return b; return null; },
  };
  return T;
}
export function blankLips() { const w = {}; for (const s of LIP_SHAPES) w[s] = 0; return { t: 0, w, shape: 'sil', jaw: 0, loud: 0, stress: 0, pitch: 0, round: 0, wide: 0, shut: 0, voiced: false }; }

// Keep `L.speech` and `L.lips` current. `src` is measured data or a ready track; `heard` is live loudness when known.
export function speak(L, src, heard) {
  if (!L.speech || (src && L.speechSrc !== src)) { L.speechSrc = src || null; L.speech = src?.at ? src : makeSpeech(L, src); }
  else if (!src && !L.speech.voiced && L.words?.length) L.speech = makeSpeech(L);
  const o = L.speech.at(L.heard ?? L.t ?? 0, L.lips ||= blankLips());
  // Fitted to word onsets only: let the recording's own loudness open and close the mouth.
  if (!L.speech.measured && heard != null && L.speech.voiced) {
    o.loud = heard;
    const k = mix(0.35, 1.15, clamp(heard * 1.4)) * (heard < 0.04 ? 0.3 : 1);
    for (const s of VOWEL) o.w[s] = clamp(o.w[s] * k);
    o.jaw = clamp(o.jaw * k);
  }
  return o;
}
