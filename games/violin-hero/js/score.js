// Compact score notation shared by the charts, the live violin and the
// offline arranger that rendered the backing tracks.
//
// Melody token:  PITCH[+PITCH...][:BEATS][FLAGS]   e.g.  F#5:1/2~   D4+A4:1!
//   BEATS  1  .5  1/3  3/2 ; omitted repeats the previous length
//   r      rest   -:2 tie onto the previous note   |  bar line (checked)
//   ~  slurred from the previous note (same bow)
//   '  spiccato, bounced off the string
//   ,  pizzicato
//   >  accent
//   !  grand bow stroke (a chord swept in one direction)
//   *  espressivo: asks for vibrato
//X
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function pitch(name) {
  const m = /^([A-G])([#b]*)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad pitch ${name}`);
  let n = 12 * (Number(m[3]) + 1) + STEP[m[1]];
  for (const c of m[2]) n += c === '#' ? 1 : -1;
  return n;
}
export const pc = name => ((pitch(name + '4') % 12) + 12) % 12;

function beats(s) {
  if (s.includes('/')) { const [a, b] = s.split('/'); return Number(a) / Number(b); }
  return Number(s);
}

const TOKEN = /^(r|-|[A-G][#b]*\d(?:\+[A-G][#b]*\d)*)(?::([\d./]+))?([~',>!*^]*)$/;

export function parseMelody(src, metre = 4, transpose = 0) {
  const notes = [];
  let t = 0, dur = 1, bar = 0;
  for (const tok of src.trim().split(/\s+/)) {
    if (!tok) continue;
    if (tok === '|') {
      bar++;
      if (Math.abs(t - bar * metre) > 1e-6) throw new Error(`bar ${bar} ends at ${t} in "${src.slice(0, 40)}"`);
      t = bar * metre;
      continue;
    }
    const m = TOKEN.exec(tok);
    if (!m) throw new Error(`bad token ${tok}`);
    if (m[2]) dur = beats(m[2]);
    if (m[1] === '-') notes[notes.length - 1].d += dur;
    else if (m[1] !== 'r') {
      const ps = m[1].split('+').map(p => pitch(p) + transpose);
      const f = m[3];
      notes.push({
        b: t, d: dur, p: ps[0], x: ps.slice(1),
        slur: f.includes('~'), spic: f.includes("'"), pizz: f.includes(','),
        acc: f.includes('>') || f.includes('!'), grand: f.includes('!'), vib: f.includes('*'), ten: f.includes('^'),
      });
    }
    t += dur;
  }
  return { notes, len: t };
}

const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6],
  dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], sus4: [0, 5, 7], sus2: [0, 2, 7], 5: [0, 7],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 9: [0, 4, 7, 10, 14], '7b9': [0, 4, 7, 10, 13],
  m9: [0, 3, 7, 10, 14], '7sus4': [0, 5, 7, 10],
};
export function parseChord(sym, transpose = 0) {
  const m = /^([A-G][#b]?)([a-z0-9]*)(?:\/([A-G][#b]?))?$/.exec(sym);
  if (!m || !QUAL[m[2]]) throw new Error(`bad chord ${sym}`);
  const root = (pc(m[1]) + transpose + 120) % 12;
  return { sym, root, iv: QUAL[m[2]], bass: m[3] ? (pc(m[3]) + transpose + 120) % 12 : root, minor: QUAL[m[2]][1] === 3 };
}
// "Dm | Bb C | F . . C" : chords split the bar evenly; "." holds.
export function parseChords(src, metre = 4, transpose = 0) {
  const out = [];
  const bars = src.split('|').map(s => s.trim()).filter(Boolean);
  bars.forEach((bar, i) => {
    const toks = bar.split(/\s+/), w = metre / toks.length;
    toks.forEach((tok, j) => {
      if (tok === '.') { out[out.length - 1].d += w; return; }
      out.push({ ...parseChord(tok, transpose), b: i * metre + j * w, d: w });
    });
  });
  return { chords: out, len: bars.length * metre };
}

// Expand a song's form into absolute-time melody, harmony and sections.
const cache = new Map();
export function compile(song) {
  if (cache.has(song.id)) return cache.get(song.id);
  const metre = song.metre || 4, spb = 60 / song.bpm;
  const lead = [], chords = [], sections = [];
  let at = 0;
  for (const part of song.form) {
    const [name, opts = {}] = typeof part === 'string' ? [part, {}] : part;
    const sec = song.sections[name];
    if (!sec) throw new Error(`${song.id}: no section ${name}`);
    const tr = opts.tr || 0;
    const mel = parseMelody(sec.mel, metre, tr);
    const har = parseChords(sec.ch, metre, tr);
    if (Math.abs(mel.len - har.len) > 1e-6) throw new Error(`${song.id}.${name}: melody ${mel.len} beats, chords ${har.len}`);
    const s = { name, kind: sec.kind || name, label: opts.label || sec.label || name, b: at, len: har.len, energy: opts.e ?? sec.e ?? 0.6,
      style: opts.style || sec.style || sec.kind || name, star: opts.star ?? sec.star ?? false, tr, ...opts };
    s.t = at * spb; s.end = (at + har.len) * spb;
    sections.push(s);
    for (const c of har.chords) chords.push({ ...c, b: c.b + at, t: (c.b + at) * spb, sec: sections.length - 1 });
    for (const n of mel.notes) lead.push({ ...n, b: n.b + at, t: (n.b + at) * spb, dur: n.d * spb, sec: sections.length - 1, i: lead.length });
    at += har.len;
  }
  const out = { song, id: song.id, metre, spb, bpm: song.bpm, beats: at, length: at * spb, lead, chords, sections };
  cache.set(song.id, out);
  return out;
}

export function chordAt(score, b) {
  const cs = score.chords;
  let lo = 0, hi = cs.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cs[mid].b <= b + 1e-6) lo = mid; else hi = mid - 1; }
  return cs[lo];
}
export function sectionAt(score, t) {
  const ss = score.sections;
  for (let i = ss.length - 1; i >= 0; i--) if (t >= ss[i].t) return i;
  return 0;
}
// Chord tones that sit comfortably under a melody note, for double stops and sweeps.
export function under(chord, p, count = 1, floor = 55) {
  const tones = chord.iv.map(i => (chord.root + i) % 12), out = [];
  let q = p - 3;
  while (out.length < count && q >= floor) {
    if (tones.includes(q % 12)) { out.push(q); q -= 3; } else q--;
  }
  return out;
}
