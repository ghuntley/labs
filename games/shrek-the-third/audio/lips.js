// Lip sync tracks: phoneme-aligned mouth shapes with coarticulation, plus the rhythm of the line.
//
// Every frame `g.mouth(actor)` refreshes `line.lips`:
//   { t, open, wide, round, press, tuck, tongue, teeth, stress, pitch, viseme, w }
//   open    jaw opening 0..1            wide    lips spread 0..1 (ee)
//   round   lips rounded/pushed 0..1    press   lips sealed 0..1 (m b p)
//   tuck    lower lip under teeth 0..1  tongue  tongue tip up 0..1 (l th n d t)
//   teeth   teeth together 0..1 (s ch)  stress  emphasis pulse 0..1, peaks on stressed syllables
//   pitch   melody relative to the speaker, -1..1
//   viseme  dominant shape as one of A E I O U M F (older rigs)   w  weight per shape in SHAPES
// `line.track` (when recorded) gives the whole line ahead of time:
//   { dur, words: [{ w, t0, t1, stress }], beats: [seconds of stressed syllables], at(t) -> lips }
export const SHAPES = ['rest', 'A', 'E', 'I', 'O', 'U', 'M', 'F', 'L', 'S', 'K', 'R'];
const FPS = 25;
export const blankLips = () => ({ t: 0, open: 0, wide: 0, round: 0, press: 0, tuck: 0, tongue: 0, teeth: 0, stress: 0, pitch: 0, viseme: 'M', w: Object.fromEntries(SHAPES.map(s => [s, 0])) });

// [open, wide, round, press, tuck, tongue, teeth]
export const SHAPE = {
  rest: [0, 0, 0, 0, 0, 0, 0], A: [1, 0.2, 0, 0, 0, 0, 0], E: [0.55, 0.7, 0, 0, 0, 0.1, 0.1], I: [0.3, 1, 0, 0, 0, 0.2, 0.3], O: [0.7, 0, 0.8, 0, 0, 0, 0], U: [0.3, 0, 1, 0, 0, 0, 0],
  M: [0, 0, 0, 1, 0, 0, 0], F: [0.12, 0.2, 0, 0, 1, 0, 0.2], L: [0.4, 0.2, 0, 0, 0, 1, 0], S: [0.15, 0.5, 0, 0, 0, 0.3, 1], K: [0.35, 0.2, 0, 0, 0, 0, 0], R: [0.3, 0, 0.55, 0, 0, 0.4, 0.1],
};
const OLD = { rest: 'M', A: 'A', E: 'E', I: 'I', O: 'O', U: 'U', M: 'M', F: 'F', L: 'E', S: 'I', K: 'E', R: 'U' };
const KEYS = ['open', 'wide', 'round', 'press', 'tuck', 'tongue', 'teeth'];
const val = c => parseInt(c, 36) / 35;
const sample = (s, x) => { if (!s) return 0; const i = Math.max(0, Math.min(s.length - 1, Math.floor(x))), j = Math.min(s.length - 1, i + 1), u = Math.max(0, Math.min(1, x - i)); return val(s[i]) * (1 - u) + val(s[j]) * u; };

// e: [offset, bytes, seconds, mouth, visemes, extra?]
// extra: { v: one char per frame indexing SHAPES (base 36), s: stress, p: pitch (0..35, 18 level), w: [[word, t0, t1, stress], ...], b: [beats] }
export function makeTrack(e) {
  const [, , dur, mouth, vis, x = {}] = e, n = mouth.length;
  const code = x.v ? Array.from(x.v, c => parseInt(c, 36)) : Array.from(vis, c => Math.max(0, SHAPES.indexOf(c === 'M' ? 'rest' : c)));
  const words = (x.w || []).map(([w, t0, t1, stress]) => ({ w, t0, t1, stress }));
  const out = blankLips();
  const at = (t, o = out) => {
    const f = t * FPS, live = f >= 0 && f < n;
    for (const s of SHAPES) o.w[s] = 0;
    o.t = t; o.viseme = 'M';
    if (!live) { for (const k of KEYS) o[k] = 0; o.stress = o.pitch = 0; o.w.rest = 1; return o; }
    // Coarticulation: neighbours bleed in, and the mouth leads the sound slightly.
    let tot = 0; const c = Math.round(f + 0.5);
    for (let d = -2; d <= 2; d++) { const k = Math.max(0, Math.min(n - 1, c + d)), g = Math.exp(-(((k - f - 0.5) / 1.1) ** 2)) * (SHAPES[code[k]] === 'M' ? 2.2 : 1); o.w[SHAPES[code[k]] || 'rest'] += g; tot += g; }
    for (const k of KEYS) o[k] = 0;
    let best = 'rest', bw = 0;
    for (const s of SHAPES) { const w = (o.w[s] /= tot || 1); if (!w) continue; if (w > bw) { bw = w; best = s; } for (let i = 0; i < 7; i++) o[KEYS[i]] += SHAPE[s][i] * w; }
    const loud = sample(mouth, f);
    o.open *= 0.45 + 0.55 * loud; o.press = Math.min(1, o.press * 1.4);
    o.stress = x.s ? sample(x.s, f) : loud * loud; o.pitch = x.p ? sample(x.p, f) * 2 - 1 : 0;
    o.viseme = loud < 0.05 && best !== 'M' ? 'M' : OLD[best];
    return o;
  };
  return { dur, words, beats: x.b || [], at, aligned: !!x.v };
}
