// The warm-up: a short étude that introduces one technique at a time.
import { compile } from './score.js';
import { T, LEVELS } from './tuning.js';

// Each entry: [beat, lane, length in beats, flags]. Flags: p pluck, h hand-bowed,
// s slur, v vibrato, t split by one bow change, o grand stroke.
const P = { 0: 67, 1: 71, 2: 74, 3: 79 };
const STEPS = [
  ['count', 4, 'G', []],
  ['pluck', 8, 'G | C', [[0, 0, 0, 'p'], [1, 1, 0, 'p'], [2, 2, 0, 'p'], [3, 3, 0, 'p'], [4, 3, 0, 'p', 76], [5, 2, 0, 'p', 72], [6, 1, 0, 'p'], [7, 0, 0, 'p']]],
  ['bow', 12, 'G | Em | D', [[0, 0], [1, 1], [2, 2], [3, 1], [4, 2, 0, '', 76], [5, 3], [6, 2, 0, '', 76], [7, 1], [8, 1, 0, '', 69], [9, 2], [10, 3, 0, '', 78]].map(n => [n[0], n[1], 0, 'h', n[4]])],
  ['hold', 8, 'G | D', [[0, 1, 1.5, 'h'], [2, 2, 1.5, 'h'], [4, 3, 1.5, 'h', 78], [6, 1, 1.5, 'h', 69]]],
  ['vib', 8, 'Em | D', [[0, 3, 2.5, 'hv'], [4, 2, 2.5, 'hv', 78]]],
  ['turn', 8, 'C | D', [[0, 2, 3, 'ht', 76], [4, 1, 3, 'ht', 69]]],
  ['slur', 8, 'G | C', [0, 2, 4, 6].flatMap((b, i) => (i % 2 ? [3, 2, 1] : [0, 1, 2]).map((l, j) => [b + j * 0.5, l, 0, j ? 's' : 'h', b >= 4 ? [67, 72, 76, 79][l] : undefined]))],
  ['grand', 8, 'G | G', [[0, 1, 0, 'o'], [2, 1, 0, 'o'], [4, 3, 3, 'hv']]],
];
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nm = p => NAMES[p % 12] + (Math.floor(p / 12) - 1);

export const LESSON = { id: 'lesson', title: 'Warm-up', genre: 'Étude', bpm: 100, key: 'G major', tonic: 67, scale: [0, 2, 4, 5, 7, 9, 11], tier: 0, venue: 0, tone: 'classic', look: 2, sections: {}, form: [] };
for (const [name, len, ch, ns] of STEPS) {
  // Bars are left unmarked here; lengths are checked by the tests.
  const mel = []; let at = 0;
  for (const [b, l, d, f, p] of ns) {
    if (b > at) mel.push(`r:${b - at}`);
    const dur = d || 0.5, pitch = p || P[l];
    mel.push(`${nm(pitch)}${f.includes('o') ? '+G4' : ''}:${dur}${f.includes('p') ? ',' : ''}${f.includes('s') ? '~' : ''}${f.includes('o') ? '!' : ''}`);
    at = b + dur;
  }
  if (len > at) mel.push(`r:${len - at}`);
  LESSON.sections[name] = { label: ' ', e: 0.4 + LESSON.form.length * 0.05, ch, mel: mel.join(' ') };
  LESSON.form.push(name);
}

export function lessonChart(manual) {
  const sc = compile(LESSON), spb = sc.spb, notes = [];
  let src = 0, dir = -1, off = 0, par = 0;
  const push = o => { const n = { i: notes.length, lane2: -1, len: 0, kind: 'bow', hand: false, from: -1, vib: false, acc: false, phrase: -1, x: [], tied: false, head: -1, ...o }; n.t = n.b * spb; notes.push(n); return n; };
  STEPS.forEach(([, len, , ns], sec) => {
    for (const [b0, lane, d, f] of ns) {
      const b = off + b0, L = sc.lead[src], c = { b, lane, p: L.p, x: L.x, src, srcEnd: src, sec };
      src++;
      if (f.includes('s')) { push({ ...c, kind: 'slur', dir, from: notes.length - 1 }); continue; }
      if (f.includes('p')) { push({ ...c, kind: 'pizz', dir }); continue; }
      dir = b0 === 0 ? 1 : -dir;
      if (f.includes('o')) { push({ ...c, kind: 'open', dir, hand: true, acc: true }); continue; }
      const base = { ...c, dir, hand: true, len: d * spb, vib: f.includes('v') };
      if (f.includes('t')) {
        const h = push({ ...base, len: d / 2 * spb, tied: true }); dir = -dir;
        push({ ...base, b: b + d / 2, len: d / 2 * spb, dir, kind: 'turn', from: h.i, head: h.i, src: -1, srcEnd: -1 });
      } else push(base);
    }
    off += len;
  });
  notes.forEach((n, i) => { par += (T.perfectPoints + (n.len ? n.len / spb * T.holdPointsPerBeat + T.holdDoneBonus : 0)) * Math.min(T.maxMult, 1 + Math.floor((i + 1) / T.comboStep)); });
  const owner = sc.lead.map(() => -1); for (const n of notes) if (n.src >= 0) owner[n.src] = n.i;
  const L = { ...LEVELS[manual ? 2 : 1], name: 'Warm-up', sub: 'Étude', window: 1.35, approachSec: 2, anyWay: false };
  return { sc, chart: { id: 'lesson', level: 1, L, manual: true, notes, phrases: [], owner, par: Math.round(par), spb, length: sc.length } };
}

// [heading, text] per section for each way of playing.
export function lessonText(name, { manual, touch, k }) {
  const S = touch ? 'Tap' : 'Press', keys = `${k.s0} ${k.s1} ${k.s2} ${k.s3}`;
  switch (name) {
    case 'count': return ['Warm-up', 'Four strings: G, D, A and E. Nothing can go wrong here.'];
    case 'pluck': return ['Pluck the strings', touch ? 'Tap each string as its note reaches the ring.' : `Press ${keys} as each note reaches its ring.`];
    case 'bow': return manual ? ['Now draw the bow', touch ? 'Hold the string, then tap the bow pad the arrow points to.' : `Hold the string key, then press ${k.bowL} for ← or ${k.bowR} for →.`] : ['Play in rhythm', `${S} each string right on the beat.`];
    case 'hold': return ['Sustain', manual ? `Bow once, then keep holding the string to the end.` : `Keep holding until the tail runs out.`];
    case 'vib': return ['Vibrato', touch ? 'On wavy tails, wiggle your finger or hold VIBRATO.' : `On wavy tails, also hold ${k.vib} to build Crescendo.`];
    case 'turn': return ['Change bow', manual ? 'Out of bow! Keep holding and bow back at the marker.' : `Long notes need a fresh bow. ${S} again at the marker.`];
    case 'slur': return ['Slurs', manual ? 'Bow the first note only. Just finger the small ones joined to it.' : touch ? 'Slide across joined notes, or tap each one.' : 'Roll smoothly from one joined note to the next.'];
    case 'grand': return ['Grand strokes', manual ? `Full-width bars need only the bow: ${touch ? 'tap a bow pad' : `${k.bowL} / ${k.bowR}`}.` : `Full-width bars: ${S.toLowerCase()} any string.`];
  }
  return null;
}

// A soft pad and pulse under the étude, rendered on the spot.
export function lessonBacking(ctx, sc) {
  const sr = 22050, n = Math.ceil((sc.length + 1.5) * sr), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  for (const c of sc.chords) {
    const i0 = Math.floor(c.t * sr), len = Math.floor(c.d * sc.spb * sr);
    const tones = [36 + c.root + (c.root < 4 ? 12 : 0), ...c.iv.map(i => 55 + ((c.root + i - 55) % 12 + 12) % 12)];
    tones.forEach((m, k) => {
      const w = 2 * Math.PI * hz(m) / sr, a = k ? 0.05 : 0.16;
      for (let i = 0; i < len + 4000 && i0 + i < n; i++) { const env = Math.min(1, i / 1500) * (i > len ? Math.max(0, 1 - (i - len) / 4000) : 1) * (k ? 1 : 0.4 + 0.6 * Math.exp(-((i / sr) % sc.spb) * 5)); d[i0 + i] += a * env * (Math.sin(w * i) + 0.3 * Math.sin(2 * w * i) + 0.12 * Math.sin(3 * w * i)); }
    });
  }
  let seed = 7;
  for (let b = 0; b < sc.beats * 2; b++) {
    const i0 = Math.floor(b * sc.spb / 2 * sr), on = b % 2 === 0;
    let ph = 0;
    for (let i = 0; i < (on ? 4000 : 900) && i0 + i < n; i++) {
      const t = i / sr;
      if (on) { ph += 2 * Math.PI * (50 + 90 * Math.exp(-t * 30)) / sr; d[i0 + i] += 0.4 * Math.sin(ph) * Math.exp(-t * 16); }
      else { seed = (seed * 16807) % 2147483647; d[i0 + i] += 0.05 * ((seed / 1073741823.5) - 1) * Math.exp(-t * 90); }
    }
  }
  return { buf, off: 0 };
}
