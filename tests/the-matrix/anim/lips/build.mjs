// Builds games/the-matrix/assets/anim/lips.mxl from lips/aligned.json.gz.
//   node tests/the-matrix/anim/lips/build.mjs
// Each recorded line becomes a run of timed sounds with the strength and pitch of every vowel, and the
// words the voice leaned on. anim/lips.js reads it.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, deflateSync } from 'node:zlib';
import { resolve } from 'node:path';
import { PHONES, SIL, SIGH, textKey, isVowel } from '../../../../games/the-matrix/anim/lips.js';

const HERE = import.meta.dirname, OUT = resolve(HERE, '../../../../games/the-matrix/assets/anim/lips.mxl');
const A = JSON.parse(gunzipSync(readFileSync(resolve(HERE, 'aligned.json.gz'))));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const sd = l => { const m = mean(l); return Math.sqrt(mean(l.map(v => (v - m) ** 2))); };
const WEAK = new Set('a an the of to in on at is it and or but for as be by we i you he she they me my your his her its our that this with from was are am do so if have has had been will would there their them then than just'.split(' '));
const STRONG = /^(never|always|nothing|everything|everyone|nobody|must|can't|cannot|won't|don't|believe|free|truth|real|now|why|what|how|stop|kill|die|dead|choice|fate|impossible|only|all|no|not|yes|listen|look)$/;
// Questions that open with a question word lower the brows; the others raise them.
const WH = /^\W*(?:(?:and|but|so|then|well|now)\W+)?(what|why|where|who|whom|whose|how|which|when)\b/i;
// Typical length of each vowel in 20 ms frames, so that long vowels are not mistaken for stressed ones.
const typ = {};
for (const ch in A) for (const id in A[ch]) for (const p of A[ch][id].p) if (/\d$/.test(p[0])) (typ[p[0].slice(0, -1)] ||= []).push(p[2]);
for (const k in typ) typ[k] = mean(typ[k]);

export function track(L) {
  const P = L.p.map(([p, s, d, loud, pitch, w]) => ({ p: p.replace(/\d/, ''), lex: /\d$/.test(p) ? +p.slice(-1) : -1, s, d, loud, pitch: Math.abs(pitch) > 8 ? 0 : pitch, w }));
  const V = P.filter(p => p.lex >= 0);
  // loudness at 25 Hz
  const E = Array.from(L.e, ch => parseInt(ch, 32) / 31), loudAt = f => E[f >> 1] || 0;
  // a held cry lasts as long as it sounds
  P.forEach((p, i) => {
    if (p.lex < 0) return;
    const lim = i + 1 < P.length ? P[i + 1].s - 4 : E.length * 2; let e = p.s + p.d;
    while (e < lim && loudAt(e) > 0.55) e++;
    if (e - (p.s + p.d) >= 8) p.d = e - p.s;
  });
  const ml = mean(V.map(p => p.loud)), sl = Math.max(4, sd(V.map(p => p.loud)));
  const rel = V.map(p => Math.log(p.d / typ[p.p])), mr = mean(rel), sr = Math.max(0.2, sd(rel));
  const pitched = V.filter(p => p.pitch !== 0).map(p => p.pitch), sp = Math.max(1.5, sd(pitched));
  // phrases: runs of words between pauses
  const phrases = []; let cur = null;
  P.forEach((p, i) => {
    const prev = P[i - 1];
    if (!prev || p.s - (prev.s + prev.d) >= 9) phrases.push(cur = { a: p.s, b: 0, w0: p.w, w1: p.w });
    cur.b = p.s + p.d; cur.w1 = p.w; p.ph = phrases.length - 1;
  });
  V.forEach((p, i) => {
    const w = L.w[p.w][0], weak = WEAK.has(w);
    const fin = p.w === phrases[p.ph].w1;
    let z = 0.45 * (p.loud - ml) / sl + 0.3 * ((rel[i] - mr) / sr) * (fin ? 0.5 : 1) + 0.35 * (p.pitch / sp);
    z += p.lex === 1 ? 0.5 : p.lex === 2 ? 0.1 : -0.6;
    if (weak) z -= 0.5;
    if (STRONG.test(w)) z += 0.5;
    if (fin && !weak) z += 0.25;
    p.z = z;
    p.k = clamp(0.62 + z * 0.22, 0.15, 1);
  });
  // the words leaned on: strongest first, spaced apart
  const beats = [];
  for (const p of V.slice().sort((a, b) => b.z - a.z)) {
    if (p.z < 0.35 && beats.length) break;
    if (beats.every(b => Math.abs(b.s - p.s) >= 32)) beats.push(p);
  }
  beats.sort((a, b) => a.s - b.s);
  const top = Math.max(1, ...beats.map(b => b.z));
  // how each phrase ends
  for (const ph of phrases) {
    const ci = L.w[ph.w1][1], end = L.w[ph.w1 + 1]?.[1] ?? L.t.length;
    const tail = L.t.slice(ci, end > ci ? end : L.t.length);
    const head = L.t.slice(0, ci).split(/[.!?]/).pop() + tail;
    const vs = V.filter(v => v.s >= ph.a && v.s < ph.b), fin = vs.at(-1), before = vs.at(-3) || vs.at(-2);
    const rise = fin && before && fin.pitch && before.pitch ? fin.pitch - before.pitch : 0;
    ph.f = (/\?/.test(tail) ? 1 : 0) | (/!/.test(tail) ? 2 : 0) | (rise > 1.5 ? 4 : 0) | (/[.!?…]/.test(tail) || ph.w1 === L.w.length - 1 ? 8 : 0) | (WH.test(head) ? 16 : 0);
  }
  // vowels whose pitch went unheard take it from their neighbours
  const heard = V.map((p, i) => (p.pitch !== 0 ? i : -1)).filter(i => i >= 0);
  V.forEach((p, i) => {
    p.pt = p.pitch; if (p.pitch !== 0 || !heard.length) return;
    const a = heard.findLast(j => j < i), b = heard.find(j => j > i);
    p.pt = a === undefined ? V[b].pitch : b === undefined ? V[a].pitch : V[a].pitch + (V[b].pitch - V[a].pitch) * ((i - a) / (b - a));
  });
  // stream
  const code = [], len = [], str = [], pit = [];
  let t = 0;
  const put = (c, n) => { while (n > 0) { const m = Math.min(n, 255); code.push(c); len.push(m); n -= m; } };
  // breaths, sighs, laughs and gasps between and around the words
  const gap = end => {
    let f = t;
    while (f < end) {
      if (loudAt(f) < 0.5) { f++; continue; }
      let g = f, peak = 0; while (g < end && loudAt(g) >= 0.4) { peak = Math.max(peak, loudAt(g)); g++; }
      if (g - f >= 6 && peak > 0.65) {
        // long sounds are cut into pieces that follow their loudness
        put(SIL, f - t);
        for (let h = f; h < g; h += 8) { const n = Math.min(8, g - h); let m = 0; for (let j = 0; j < n; j++) m += loudAt(h + j); put(SIGH + clamp(Math.round(((m / n - 0.4) / 0.6) * 7), 0, 7), n); }
        t = g;
      }
      f = g;
    }
    put(SIL, end - t); t = end;
  };
  for (const p of P) {
    if (p.s > t) gap(p.s);
    const c = PHONES.indexOf(p.p); if (c < 0) throw new Error(p.p);
    put(c, p.d); t = p.s + p.d;
    if (isVowel(c)) { str.push(Math.round(p.k * 255)); pit.push(clamp(Math.round(p.pt * 8) + 128, 0, 255)); }
  }
  gap(Math.max(t, E.length * 2));
  while (code.length && code[code.length - 1] === SIL) { code.pop(); len.pop(); }
  return { code, len, str, pit, beats: beats.map(b => [b.s + Math.round(b.d * 0.4), Math.round(clamp(0.5 + 0.5 * (b.z / top), 0.5, 1) * 100) / 100]),
    phrases: phrases.map(p => [p.a, p.b, p.f]) };
}

if (process.argv[1] === import.meta.filename) {
  const head = { hz: 50, ch: {} }, streams = [[], [], [], []];
  let n = 0, v = 0, count = 0;
  for (const ch of Object.keys(A).sort()) {
    const C = (head.ch[ch] = {});
    for (const id of Object.keys(A[ch]).sort()) {
      const L = A[ch][id], T = track(L);
      // [dur, text key, offset, count, vowel offset, beats, phrases]
      C[id] = [L.d, textKey(L.t), n, T.code.length, v, T.beats.flat(), T.phrases.flat()];
      streams[0].push(...T.code); streams[1].push(...T.len); streams[2].push(...T.str); streams[3].push(...T.pit);
      n += T.code.length; v += T.str.length; count++;
    }
  }
  head.n = n; head.v = v;
  const js = Buffer.from(JSON.stringify(head)), pre = Buffer.alloc(8);
  pre.write('MXL1'); pre.writeUInt32LE(js.length, 4);
  const out = deflateSync(Buffer.concat([pre, js, ...streams.map(s => Buffer.from(s))]), { level: 9 });
  writeFileSync(OUT, out);
  console.log(`lips.mxl: ${count} lines, ${n} sounds, ${(out.length / 1024).toFixed(0)} KB`);
}
