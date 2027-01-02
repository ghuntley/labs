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
// `line.track` gives the whole line ahead of time:
//   { dur, words: [{ w, t0, t1, stress }], beats: [seconds of stressed syllables], at(t) -> lips, aligned, guessed }
// `guessed` tracks are spelled out from the text (no recording, or capture with `plain`). Headless runs have neither.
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

// Rough spelling-to-shape rules, for lines without a recording.
const RULES = [['ough', 'O'], ['igh', 'AI'], ['tch', 'S'], ['th', 'L'], ['sh', 'S'], ['ch', 'S'], ['ph', 'F'], ['wh', 'U'], ['ck', 'K'], ['ng', 'K'], ['qu', 'KU'],
  ['ee', 'I'], ['ea', 'I'], ['ie', 'I'], ['oo', 'U'], ['ou', 'AU'], ['ow', 'OU'], ['oa', 'OU'], ['oi', 'OI'], ['oy', 'OI'], ['ai', 'EI'], ['ay', 'EI'], ['au', 'O'], ['aw', 'O'], ['ew', 'U'],
  ['a', 'A'], ['e', 'E'], ['i', 'I'], ['o', 'O'], ['u', 'A'], ['y', 'I'], ['m', 'M'], ['b', 'M'], ['p', 'M'], ['f', 'F'], ['v', 'F'], ['l', 'L'], ['n', 'L'], ['d', 'L'], ['t', 'L'],
  ['s', 'S'], ['z', 'S'], ['c', 'K'], ['j', 'S'], ['x', 'KS'], ['k', 'K'], ['g', 'K'], ['h', 'K'], ['q', 'K'], ['r', 'R'], ['w', 'U']];
const VOWEL = /[AEIOU]/, WEAK = /^(a|an|the|of|to|and|or|in|on|at|is|it|i|you|we|he|she|my|your|for|be|am|are|was|do|so|but|as|if|me|us|that|with)$/;
const spell = w => {
  let s = w.toLowerCase().replace(/[^a-z]/g, ''); const out = [];
  if (s.length > 3 && /[^aeiou]e$/.test(s)) s = s.slice(0, -1);
  while (s) { const r = RULES.find(([k]) => s.startsWith(k)); for (const c of r[1]) if (out[out.length - 1] !== c) out.push(c); s = s.slice(r[0].length); }
  return out;
};
const ch36 = v => Math.round(Math.max(0, Math.min(1, v)) * 35).toString(36);

// A track guessed from the words alone, spread over `dur` seconds.
export function textTrack(text, dur) {
  const toks = String(text || '').match(/[A-Za-z']+[^A-Za-z'\s]*/g) || [], n = Math.max(1, Math.ceil(dur * FPS));
  const W = toks.map(tok => { const w = tok.replace(/[^A-Za-z']+$/, ''), sh = spell(w), len = sh.reduce((a, c) => a + (VOWEL.test(c) ? 1.7 : 1), 0); return { w, sh, len, gap: /[.!?…]/.test(tok) ? 5 : /[,;:—-]/.test(tok) ? 3 : 0.4, stress: /!/.test(tok) ? 1 : WEAK.test(w.toLowerCase()) ? 0.25 : Math.min(0.9, 0.4 + w.length * 0.07) }; });
  const total = W.reduce((a, x, i) => a + x.len + (i < W.length - 1 ? x.gap : 0), 0) || 1, lead = Math.min(0.08, dur * 0.05), k = Math.max(0.05, dur - lead - Math.min(0.3, dur * 0.2)) / total;
  const code = new Array(n).fill(0), loud = new Float32Array(n), st = new Float32Array(n), words = [], beats = [];
  let t = lead;
  for (const x of W) {
    const t0 = t; let first = true;
    for (const c of x.sh) {
      const d = (VOWEL.test(c) ? 1.7 : 1) * k, i0 = Math.floor(t * FPS), i1 = Math.max(i0 + 1, Math.floor((t + d) * FPS));
      for (let i = i0; i < Math.min(n, i1); i++) { code[i] = SHAPES.indexOf(c); loud[i] = VOWEL.test(c) ? 0.55 + 0.45 * x.stress : 0.35; }
      if (first && VOWEL.test(c)) { first = false; const m = t + d / 2; if (x.stress >= 0.6 && (!beats.length || m - beats[beats.length - 1] > 0.45)) beats.push(+m.toFixed(2)); for (let i = Math.max(0, i0 - 6); i < Math.min(n, i0 + 8); i++) st[i] = Math.max(st[i], x.stress * Math.exp(-(((i / FPS - m) / 0.1) ** 2))); }
      t += d;
    }
    words.push([x.w, +t0.toFixed(2), +t.toFixed(2), +x.stress.toFixed(2)]); t += x.gap * k;
  }
  const ask = /\?\s*$/.test(text || '');
  const p = Array.from(st, (v, i) => { const u = i / n; return ch36(0.5 + (0.5 - u) * 0.3 + v * 0.25 + (ask && u > 0.7 ? (u - 0.7) * 1.5 : 0)); }).join('');
  const tr = makeTrack([0, 0, dur, Array.from(loud, ch36).join(''), '', { v: code.map(c => c.toString(36)).join(''), s: Array.from(st, ch36).join(''), p, w: words, b: beats }]);
  tr.aligned = false; tr.guessed = true; return tr;
}

// Refresh line.lips from a guessed track.
export function guessLips(line) {
  if (!line.track) line.track = textTrack(line.text, line.dur || 1);
  line.lips = line.track.at(line.t, line.lips || undefined);
  return null;
}
