// What a spoken line asks of the face and body: timed mouth shapes, stressed beats and the manner of delivery.
// Pure data and arithmetic, shared by the stage, the capture hook and tests.

// Mouth shapes. The order is fixed: tests/big-lebowski/voice/lips.py writes their indices.
export const VISEMES = ['rest', 'aa', 'uh', 'eh', 'ee', 'oh', 'oo', 'mm', 'ff', 'th', 'dd', 'kk', 'ss', 'ch', 'rr'];
const V = Object.fromEntries(VISEMES.map((v, i) => [v, i]));
//            rest  aa    uh    eh    ee    oh    oo    mm    ff    th    dd    kk    ss    ch    rr
const OPEN = [0, 1.0, 0.55, 0.75, 0.4, 0.75, 0.3, 0, 0.12, 0.3, 0.35, 0.45, 0.15, 0.25, 0.3];
const ROUND = [0, 0, 0.1, 0, 0, 0.8, 1, 0, 0, 0, 0, 0, 0, 0.6, 0.5];
const WIDE = [0, 0.2, 0, 0.6, 1, 0, 0, 0, 0, 0.1, 0.2, 0.2, 0.6, 0, 0];
// How firmly each shape holds against its neighbours, and how far (seconds) it reaches before and after.
const DOM = [0.6, 1, 0.7, 1, 1, 1.1, 1.2, 4, 4, 0.8, 0.5, 0.3, 1.1, 1.3, 0.9];
const PRE = [0.08, 0.08, 0.07, 0.08, 0.08, 0.12, 0.13, 0.045, 0.045, 0.05, 0.04, 0.04, 0.05, 0.09, 0.09];
const POST = [0.12, 0.08, 0.07, 0.08, 0.08, 0.09, 0.09, 0.035, 0.035, 0.04, 0.04, 0.04, 0.05, 0.06, 0.06];
const isVowel = v => v >= 1 && v <= 6;
// Sounds made with the tongue alone leave the lips free to take the shape of the vowels around them.
const TONGUE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.4, 0.6, 0.8, 0.25, 0, 0];
// How much of a vowel's full shape ordinary speech uses.
const SIZE = [1, 0.85, 0.9, 0.9, 0.9, 0.9, 1, 1, 1, 1, 1, 1, 1, 1, 1];
export const SPEECH_HZ = 60;
export const LEAD_SEC = 0.035; // lips move a little ahead of the sound
export const EVENTS = [null, 'sigh', 'laugh', 'chuckle', 'gasp', 'groan', 'clear', 'scoff', 'sniff', 'yawn', 'cough'];

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

// How much energy each mood carries, 0 (barely moving) to 1 (full tilt).
export const ENERGY = {
  calm: 0.35, mellow: 0.22, warm: 0.45, smile: 0.55, tender: 0.28, joy: 0.85, excited: 0.9, amused: 0.55, laugh: 0.85, playful: 0.6,
  wry: 0.4, sarcastic: 0.5, smug: 0.45, sly: 0.38, scheming: 0.3, hopeful: 0.55, relieved: 0.4, innocent: 0.5, earnest: 0.5, awe: 0.55,
  surprise: 0.8, incredulous: 0.75, curious: 0.5, confused: 0.5, dazed: 0.25, firm: 0.55, stern: 0.55, defiant: 0.75, proud: 0.55, pompous: 0.65,
  cold: 0.35, menace: 0.45, contempt: 0.5, bitter: 0.5, irritated: 0.65, exasperated: 0.75, angry: 0.85, furious: 1, outraged: 0.95, shout: 1,
  urgent: 0.85, tense: 0.6, anxious: 0.6, flustered: 0.7, fear: 0.75, panic: 1, pleading: 0.7, pain: 0.7, groan: 0.4,
  sad: 0.28, grief: 0.45, wistful: 0.28, weary: 0.2, guilty: 0.35, solemn: 0.35, whisper: 0.15, flat: 0.2, deadpan: 0.2, bored: 0.15, folksy: 0.45,
};
const HUSH = /\b(quiet|quietly|soft|softly|hushed|whisper\w*|murmur\w*|mutter\w*|under (his|her|their) breath|subdued|restrained|barely|faint\w*|muffl\w*|muffled|half asleep|drowsy)\b/i;
const LOUD = /\b(shout\w*|yell\w*|bellow\w*|roar\w*|scream\w*|boom\w*|bark\w*|explod\w*|explosive|erupt\w*|thunder\w*|furious\w*|frantic\w*|loudly|loud|rais\w+ (his|her) voice|top of)\b/i;
const LEAD = [[/sigh|exhal/, 'sigh'], [/laugh|giggl|cackl/, 'laugh'], [/chuckl/, 'chuckle'], [/gasp/, 'gasp'], [/groan|moan/, 'groan'], [/clear/, 'clear'],
  [/scoff|snort/, 'scoff'], [/sniff/, 'sniff'], [/yawn/, 'yawn'], [/cough/, 'cough']];

// The manner of a line, read from its mood, direction and text.
export function manner(l) {
  if (l._manner) return l._manner;
  const note = l.note || '', text = l.text || '';
  let energy = ENERGY[l.mood] ?? 0.4;
  if (HUSH.test(note)) energy -= 0.15;
  if (LOUD.test(note)) energy += 0.15;
  const bangs = (text.match(/!/g) || []).length;
  if (bangs) energy += Math.min(0.12, 0.06 * bangs);
  let lead = null; const tag = /^\s*\[([^\]]+)\]/.exec(note);
  if (tag) lead = LEAD.find(([r]) => r.test(tag[1].toLowerCase()))?.[1] || null;
  else if (l.mood === 'laugh') lead = 'laugh'; else if (l.mood === 'groan') lead = 'groan';
  const m = { energy: clamp(energy, 0.05, 1), lead, ask: /\?["'”’]?\s*$/.test(text), trail: /(\.\.\.|…)\s*$/.test(text), cut: /(--|—|–)\s*$/.test(text) };
  Object.defineProperty(l, '_manner', { value: m, enumerable: false });
  return m;
}

// ---------------------------------------------------------------- tracks
// Packed form, written by voice/lips.py:
//   u8 version (1), u8 energy, u8 lead event, u8 flags, u16 lead end (5 ms units)
//   then 4 bytes per shape: u16 start (5 ms units), u8 shape | 0x80 stressed | 0x40 phrase start, u8 loudness
// Each shape lasts until the next; the last is a rest.
export function decodeTrack(b) {
  if (!b || b.length < 10 || b[0] !== 1) return null;
  const n = (b.length - 6) >> 2, t = new Float32Array(n), v = new Uint8Array(n), k = new Float32Array(n), f = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 4;
    t[i] = (b[o] | (b[o + 1] << 8)) * 0.005; v[i] = Math.min(VISEMES.length - 1, b[o + 2] & 15); f[i] = b[o + 2] >> 6; k[i] = b[o + 3] / 255;
  }
  return { t, v, k, f, energy: b[1] / 255, lead: EVENTS[b[2]] || null, leadEnd: (b[4] | (b[5] << 8)) * 0.005, real: true };
}
export function encodeTrack(ev, { energy = 0.5, lead = null, leadEnd = 0 } = {}) {
  const b = new Uint8Array(6 + ev.length * 4), q = s => clamp(Math.round(s / 0.005), 0, 65535);
  b[0] = 1; b[1] = Math.round(clamp(energy) * 255); b[2] = Math.max(0, EVENTS.indexOf(lead)); const e = q(leadEnd); b[4] = e & 255; b[5] = e >> 8;
  ev.forEach(([t, v, k = 0.7, f = 0], i) => { const o = 6 + i * 4, s = q(t); b[o] = s & 255; b[o + 1] = s >> 8; b[o + 2] = (typeof v === 'string' ? V[v] : v) | (f << 6); b[o + 3] = Math.round(clamp(k) * 255); });
  return b;
}

// Rough spelling to mouth shapes, for lines without an aligned track.
const RULES = [['tion', 'ch uh dd'], ['ough', 'oh'], ['igh', 'aa ee'], ['eigh', 'eh ee'], ['tch', 'ch'], ['sch', 'ss kk'], ['th', 'th'], ['sh', 'ch'], ['ch', 'ch'], ['ph', 'ff'],
  ['wh', 'oo'], ['ck', 'kk'], ['ng', 'kk'], ['qu', 'kk oo'], ['ee', 'ee'], ['ea', 'ee'], ['oo', 'oo'], ['ou', 'aa oo'], ['ow', 'aa oo'], ['oi', 'oh ee'], ['oy', 'oh ee'],
  ['ai', 'eh ee'], ['ay', 'eh ee'], ['au', 'oh'], ['aw', 'oh'], ['oa', 'oh oo'], ['ie', 'ee'], ['ew', 'oo'], ['er', 'rr'], ['ir', 'rr'], ['ur', 'rr'], ['ar', 'aa rr'], ['or', 'oh rr'], ['gh', '']];
const ONE = { a: 'aa', e: 'eh', i: 'ee', o: 'oh', u: 'uh', y: 'ee', b: 'mm', m: 'mm', p: 'mm', f: 'ff', v: 'ff', t: 'dd', d: 'dd', n: 'dd', l: 'dd', k: 'kk', g: 'kk', c: 'kk', q: 'kk',
  s: 'ss', z: 'ss', x: 'kk ss', j: 'ch', r: 'rr', w: 'oo', h: 'kk' };
const COMMON = { the: 'th uh', a: 'uh', i: 'aa ee', you: 'ee oo', to: 'dd oo', of: 'uh ff', one: 'oo uh dd', what: 'oo uh dd', are: 'aa rr', is: 'ee ss', was: 'oo uh ss',
  do: 'dd oo', who: 'kk oo', have: 'kk aa ff', oh: 'oh oo', no: 'dd oh oo', so: 'ss oh oo', go: 'kk oh oo', my: 'mm aa ee', me: 'mm ee', he: 'kk ee', we: 'oo ee', be: 'mm ee',
  man: 'mm aa dd', dude: 'dd oo dd', walter: 'oo oh dd dd rr', know: 'dd oh oo', said: 'ss eh dd', there: 'th eh rr', they: 'th eh ee', come: 'kk uh mm', some: 'ss uh mm' };
const SMALL = new Set('the a an of to in on at and or but is it i you he we be my me for as so do'.split(' '));
export function spell(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (COMMON[w]) return COMMON[w].split(' ').map(s => V[s]);
  if (w.length > 3 && /[^aeiou]e$/.test(w) && !/le$/.test(w)) w = w.slice(0, -1);
  const out = [];
  for (let i = 0; i < w.length;) {
    const r = RULES.find(([s]) => w.startsWith(s, i));
    let s;
    if (r) { s = r[1]; i += r[0].length; } else { const c = w[i++]; s = c === 'c' && /[eiy]/.test(w[i] || '') ? 'ss' : ONE[c] || ''; }
    for (const p of s ? s.split(' ') : []) if (out[out.length - 1] !== V[p]) out.push(V[p]);
  }
  return out;
}

// A plausible track for a line spoken over `dur` seconds, from its text alone.
export function textTrack(text, dur, m = { energy: 0.45 }) {
  const toks = String(text).replace(/[—–]|--/g, ' , ').match(/[A-Za-z']+|[.,!?;:…]+|\d+/g) || [];
  const seq = []; let total = 0, start = true;
  for (const tok of toks) {
    if (/^[.,!?;:…]/.test(tok)) { const d = /^[,;:]/.test(tok) ? 3 : 5; seq.push([0, d, 0, 0]); total += d; start = true; continue; }
    const ph = spell(/\d/.test(tok) ? 'number' : tok), big = !SMALL.has(tok.toLowerCase()); let first = true;
    for (const v of ph) {
      const vow = isVowel(v), d = vow ? (big ? 1.7 : 1.2) : v === V.ss || v === V.ch ? 1.1 : 0.85;
      seq.push([v, d, vow ? (big ? 0.85 : 0.6) : 0.5, (vow && big && first ? 2 : 0) | (start ? 1 : 0)]);
      if (vow) first = false; start = false; total += d;
    }
  }
  while (seq.length && seq[seq.length - 1][0] === 0) total -= seq.pop()[1];
  const t0 = Math.min(0.08, dur * 0.05), span = Math.max(0.2, dur - t0 - Math.min(0.15, dur * 0.08));
  const u = Math.min(0.09, span / Math.max(1, total)), n = seq.length + 1;
  const tr = { t: new Float32Array(n), v: new Uint8Array(n), k: new Float32Array(n), f: new Uint8Array(n), energy: m.energy, lead: m.lead || null, leadEnd: 0, real: false };
  let t = t0;
  seq.forEach(([v, d, k, f], i) => { tr.t[i] = t; tr.v[i] = v; tr.k[i] = k; tr.f[i] = f; t += d * u; });
  tr.t[n - 1] = t;
  return tr;
}

// Turns a track into smooth curves. Each shape claims the mouth around its own span (dominance blending),
// so neighbouring sounds colour one another and the lips anticipate rounded vowels.
export function perform(tr) {
  if (tr.curves) return tr;
  const n = tr.t.length, dur = tr.t[n - 1] + 0.3, N = Math.ceil(dur * SPEECH_HZ) + 1, C = VISEMES.length;
  const W = new Float32Array(N * C), open = new Float32Array(N), stress = new Float32Array(N), gain = 0.62 + 0.42 * tr.energy;
  const beats = [], phrases = [];
  const reach = (i0, i1, v, w) => {
    const a = Math.max(0, Math.floor((i0 - LEAD_SEC - PRE[v] * 2) * SPEECH_HZ)), b = Math.min(N - 1, Math.ceil((i1 + POST[v] * 2) * SPEECH_HZ));
    for (let j = a; j <= b; j++) {
      const t = j / SPEECH_HZ + LEAD_SEC; let d = 1;
      if (t < i0) { const x = (i0 - t) / PRE[v]; d = Math.exp(-x * x * 1.5); } else if (t > i1) { const x = (t - i1) / POST[v]; d = Math.exp(-x * x * 1.5); }
      W[j * C + v] += d * w;
    }
  };
  // the vowel that colours a consonant: the one ahead counts for more than the one behind
  const near = (i, dir) => { for (let k = i + dir, d = 0; k >= 0 && k < n && d < 3; k += dir, d++) { const v = tr.v[k]; if (!v) return -1; if (isVowel(v) || v === V.ch || v === V.rr) return k; } return -1; };
  if (tr.t[0] > 0) reach(-1, tr.t[0], 0, DOM[0]);
  let lastBeat = -1;
  for (let i = 0; i < n; i++) {
    const v = tr.v[i], a = tr.t[i]; let b = i + 1 < n ? tr.t[i + 1] : v ? a + 0.15 : dur + 1;
    if (v === V.mm || v === V.ff) b = Math.max(b, a + 0.06); // closures are held long enough to be seen
    else if (v && !isVowel(v)) b = Math.min(b, a + 0.14);
    else if (v) b = Math.min(b, a + 0.6);
    const amp = v ? (0.55 + 0.45 * tr.k[i]) : 1, e = Math.max(a, b - 0.01);
    let w = DOM[v] * amp;
    if (TONGUE[v]) {
      const f = near(i, 1), p = near(i, -1), share = TONGUE[v];
      if (f >= 0 || p >= 0) {
        const lent = share * 0.9;
        if (f >= 0) reach(a, e, tr.v[f], lent * (p >= 0 ? 0.65 : 1) * (0.55 + 0.45 * tr.k[f]));
        if (p >= 0) reach(a, e, tr.v[p], lent * (f >= 0 ? 0.35 : 0.7) * (0.55 + 0.45 * tr.k[p]));
        w *= 1 - share * 0.5;
      }
    }
    reach(a, e, v, w);
    if (v && i + 1 < n && tr.t[i + 1] - b > 0.08) reach(b + 0.04, tr.t[i + 1], 0, DOM[0]);
    if (tr.f[i] & 1) phrases.push(a);
    if ((tr.f[i] & 2) && a - lastBeat > 0.35) { beats.push(a); lastBeat = a; }
  }
  // loudness of the vowels, eased from one to the next
  const loud = new Float32Array(N).fill(0.7), rate = new Float32Array(N).fill(1);
  for (let i = 0; i + 1 < n; i++) if (isVowel(tr.v[i])) {
    // in quick speech the jaw travels less far
    const r = clamp(0.72 + (tr.t[i + 1] - tr.t[i]) * 2.4, 0.8, 1.05);
    for (let j = Math.max(0, Math.floor((tr.t[i] - 0.08) * SPEECH_HZ)); j < Math.min(N, (tr.t[i + 1] + 0.06) * SPEECH_HZ); j++) { loud[j] = tr.k[i]; rate[j] = r; }
  }
  ease(loud, 4); ease(rate, 4);
  const shutAt = new Float32Array(N), lipAt = new Float32Array(N);
  for (let j = 0; j < N; j++) {
    const o = j * C; let s = 0; for (let c = 0; c < C; c++) s += W[o + c];
    if (s < 1e-4) { W[o] = 1; continue; }
    // a closure wins outright, and so does the lip under the teeth
    const shut = shutAt[j] = clamp((W[o + V.mm] / s) * 1.6), lip = lipAt[j] = clamp((W[o + V.ff] / s) * 1.5) * (1 - shut);
    const amp = clamp((0.55 + 0.6 * loud[j]) * gain * rate[j], 0.35, 1.1), rest = Math.max(1e-4, s - W[o + V.mm] - W[o + V.ff]);
    for (let c = 0; c < C; c++) {
      if (c === V.mm) W[o + c] = shut; else if (c === V.ff) W[o + c] = lip;
      else { const w = W[o + c] / rest * (1 - shut) * (1 - lip); W[o + c] = c ? Math.min(1, w * amp * SIZE[c]) : w; }
    }
  }
  // the jaw has mass: soften every channel but the closures, without shifting them in time
  const ch = new Float32Array(N);
  for (let c = 1; c < C; c++) {
    if (c === V.mm || c === V.ff) continue;
    for (let j = 0; j < N; j++) ch[j] = W[j * C + c];
    ease(ch, 1);
    for (let j = 0; j < N; j++) W[j * C + c] = Math.min(ch[j], (1 - shutAt[j]) * (1 - lipAt[j]));
  }
  for (let j = 0; j < N; j++) { let op = 0; for (let c = 1; c < C; c++) op += W[j * C + c] * OPEN[c]; open[j] = clamp(op * 1.3); }
  for (const bt of beats) for (let j = Math.max(0, Math.floor((bt - 0.15) * SPEECH_HZ)); j < Math.min(N, (bt + 0.5) * SPEECH_HZ); j++) {
    const x = j / SPEECH_HZ - bt; stress[j] = Math.max(stress[j], x < 0 ? clamp(1 + x / 0.15) : Math.exp(-x * 6));
  }
  tr.curves = { W, open, stress, N }; tr.beats = beats; tr.phrases = phrases; tr.dur = tr.t[n - 1];
  return tr;
}

// A zero-phase low-pass over a curve.
function ease(x, r) {
  const n = x.length, y = Float32Array.from(x);
  for (let pass = 0; pass < 2; pass++) {
    y.set(x);
    for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const j = i + k; if (j < 0 || j >= n) continue; const q = r + 1 - Math.abs(k); s += y[j] * q; w += q; } x[i] = s / w; }
  }
}

// The mouth at time t. Fills `out` with { open, round, wide, stress, vis: { aa, uh, ... } }.
export function mouthAt(tr, t, out = {}) {
  const { W, open, stress, N } = perform(tr).curves, C = VISEMES.length;
  const x = clamp(t * SPEECH_HZ, 0, N - 1), j = Math.min(N - 2, Math.floor(x)), u = x - j, live = t >= 0 && t * SPEECH_HZ < N - 1;
  const vis = out.vis || (out.vis = {}); let r = 0, w = 0;
  for (let c = 1; c < C; c++) { const a = live ? W[j * C + c] * (1 - u) + W[(j + 1) * C + c] * u : 0; vis[VISEMES[c]] = a; r += a * ROUND[c]; w += a * WIDE[c]; }
  out.open = live ? open[j] * (1 - u) + open[j + 1] * u : 0; out.stress = live ? stress[j] : 0;
  out.round = clamp(r * 1.2); out.wide = clamp(w * 1.2);
  return out;
}

// The next stressed beat after t, or Infinity.
export function nextBeat(tr, t) { for (const b of perform(tr).beats) if (b > t) return b; return Infinity; }

// What one person is doing in a conversation. The stage keeps one of these on every figure as `f.perf`.
//   state    'speak' | 'listen' | 'ready' (about to speak) | 'idle'
//   mood     the mood shown now (a name from core/moods.js, or null); k its strength 0..1
//   line     { key, text, mood, note, role, how, energy, lead, leadEnd, ask, trail, cut, dur, beats, phrases } while speaking or ready
//   t        seconds into that line (negative while ready)
//   beat     0..1 pulse on stressed syllables; nextBeat seconds until the next one (Infinity if none)
//   energy   0..1 of the delivery
//   heard    while listening: { who (figure or null), mood, energy, t, dur, beat, key, ask, toMe }
//   since    seconds since `state` or the line last changed
export const blankPerf = () => ({ state: 'idle', mood: null, k: 1, line: null, t: 0, beat: 0, nextBeat: Infinity, energy: 0.3, heard: null, since: 0, n: 0 });
