// TempleOS Play() notation, after Adam/ASnd.HC.
const MAP = [0, 2, 3, 5, 7, 8, 10];
const LEN = { w: 4, h: 2, q: 1, e: .5, s: .25 };
export const ona2freq = o => (o ? 440 / 32 * 2 ** (o / 12) : 0);
export const freq2ona = f => (f > 0 ? Math.max(1, Math.min(127, Math.trunc(12 * Math.log2(32 / 440 * f)))) : 0);
export const note2ona = (n, o = 4) => (n < 3 ? (o + 1) * 12 + n : o * 12 + n);
export const NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];
export const onaName = o => NAMES[((o % 12) + 12) % 12];
export const musicState = () => ({ octave: 4, len: 1, meter: '4/4' });

/** Parse one Play() call. Returns [{ona, beats, tie, word, god}]. */
export function parse(st, words = [], m = musicState()) {
  const out = []; let i = 0;
  while (i < st.length) {
    let tie = false;
    for (;;) {
      const c = st[i];
      if (c === '(') { tie = true; i++; }
      else if (c === 'M') { const mm = /^M(\d)\/?(\d)/.exec(st.slice(i, i + 4)); if (mm) { m.meter = mm[1] + '/' + mm[2]; i += mm[0].length; } else i++; }
      else if (c >= '0' && c <= '9') { m.octave = +c; i++; }
      else if (LEN[c]) { m.len = LEN[c]; i++; }
      else if (c === 't') { m.len *= 2 / 3; i++; }
      else if (c === '.') { m.len *= 1.5; i++; }
      else break;
    }
    if (i >= st.length) break;
    const k = st.charCodeAt(i++) - 65; let ona = 0;
    if (k >= 0 && k < 7) {
      let n = MAP[k], o = m.octave;
      if (st[i] === 'b') { n--; if (n === 2) o--; i++; } else if (st[i] === '#') { n++; if (n === 3) o++; i++; }
      ona = note2ona(n, o);
    }
    let word = words[out.length] || '', god = false;
    if (word[0] === '^') { god = true; word = word.slice(1); }
    if (word === ' ') word = '';
    out.push({ ona, beats: m.len, tie, word, god });
  }
  return out;
}

/** Flatten parts into timed notes: [{t, d, ona, word, god, part}] in seconds. */
export function sequence(parts, tempo = 2.5, stac = .9) {
  const m = musicState(), notes = []; let t = 0;
  parts.forEach(([st, words], part) => {
    for (const n of parse(st, words, m)) {
      const d = n.beats / tempo;
      notes.push({ t, d, on: n.tie ? d : d * stac, ona: n.ona, word: n.word, god: n.god, part, beats: n.beats });
      t += d;
    }
  });
  return { notes, len: t, tempo };
}

export const DURATIONS = [['w', 4], ['h.', 3], ['h', 2], ['q.', 1.5], ['q', 1], ['e.', .75], ['qt', 2 / 3], ['e', .5], ['et', 1 / 3], ['s', .25], ['st', 1 / 6], ['w.', 6]];
/** Encode [{ona, beats}] back into Play() notation, as Psalmody's PsmCvtSong does. */
export function encode(notes) {
  let s = '', oct = -1, dur = '';
  for (const n of notes) {
    const d = DURATIONS.reduce((a, b) => (Math.abs(b[1] - n.beats) < Math.abs(a[1] - n.beats) ? b : a))[0];
    if (d !== dur || /[.t]/.test(d)) { s += d; dur = d; }
    if (!n.ona) { s += 'R'; continue; }
    const k = n.ona % 12, o = Math.floor(n.ona / 12) - (k < 3 ? 1 : 0);
    if (o !== oct) { s += o; oct = o; }
    s += NAMES[k];
  }
  return s;
}

/** A simple chord root per bar so the orchestral arrangement can accompany the single voice. */
export function harmony(seq) {
  const bar = 4 / seq.tempo, out = [], hist = new Array(12).fill(0);
  for (const n of seq.notes) if (n.ona) hist[n.ona % 12] += n.d;
  const triads = [];
  for (let r = 0; r < 12; r++) for (const third of [4, 3]) triads.push({ r, third, g: hist[r] * 1.5 + hist[(r + third) % 12] + hist[(r + 7) % 12] });
  triads.sort((a, b) => b.g - a.g);
  const cands = triads.slice(0, 6);
  let prev = cands[0];
  for (let t = 0; t < seq.len - .01; t += bar) {
    let best = prev, bs = -1;
    for (const c of cands) {
      let s = c.g * .05 + (c === prev ? .1 : 0);
      for (const n of seq.notes) if (n.ona && n.t < t + bar && n.t + n.d > t) {
        const iv = (n.ona - c.r + 120) % 12, w = Math.min(n.t + n.d, t + bar) - Math.max(n.t, t);
        s += (iv === 0 ? 1.3 : iv === c.third || iv === 7 ? 1 : iv === 1 || iv === 6 ? -.8 : -.1) * w;
      }
      if (s > bs) { bs = s; best = c; }
    }
    out.push({ t, d: Math.min(bar, seq.len - t), root: 36 + ((best.r - 36 + 120) % 12), third: best.third }); prev = best;
  }
  return out;
}
