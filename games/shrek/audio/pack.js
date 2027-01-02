// Packs and pure helpers. No Web Audio here, so all of it runs in node.
// A pack is MP3 clips end to end, then a JSON index, its length (uint32 LE) and the tag 'SHRK'.

export function readPack(buf) {
  const v = new DataView(buf), n = buf.byteLength;
  if (n < 8 || String.fromCharCode(v.getUint8(n - 4), v.getUint8(n - 3), v.getUint8(n - 2), v.getUint8(n - 1)) !== 'SHRK') throw new Error('not an audio pack');
  const len = v.getUint32(n - 8, true);
  return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, n - 8 - len, len))), buf };
}
export const clipBytes = (pack, c) => pack.buf.slice(c[0], c[0] + c[1]);

// Voice clip: [offset, bytes, seconds, start in the whole stream, envelope, phones, pitch, flags (1 sung, 2 held note), text hash, [bpm, first downbeat, next line's downbeat, key] for songs]
// Sound clip: [offset, bytes, seconds, start].  Ambience loop: [offset, bytes, seconds, start, run-in].
export const LIP_FPS = 25;
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VAL = new Uint8Array(128);
for (let i = 0; i < 64; i++) VAL[ABC.charCodeAt(i)] = i;
export const PHONES = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split(' ');
const VOWELS = 15;
// The eight older mouth shapes, for figures that still use them.
const OLD = { AA: 'A', AE: 'A', AH: 'A', AO: 'O', AW: 'AU', AY: 'AI', EH: 'E', ER: 'E', EY: 'EI', IH: 'I', IY: 'I', OW: 'OU', OY: 'OI', UH: 'U', UW: 'U',
  M: 'M', B: 'M', P: 'M', F: 'F', V: 'F', L: 'L', TH: 'L', DH: 'L', W: 'U', R: 'U', SH: 'U', ZH: 'U', CH: 'U', JH: 'U' };
const plain = text => String(text).normalize('NFKD').replace(/’/g, "'").replace(/[^\x00-\x7f]/g, ' ');

function reader(s) {
  let i = 0;
  const one = () => VAL[s.charCodeAt(i++)];
  return { one, more: () => i < s.length, num() { let v = 0, d; do { d = one(); v += d; } while (d === 63 && i < s.length); return v; } };
}

// Measured speech for engine/speech.js: { dur, segs, words, beats, phrases, fps, loud, pitch }.
function decode(c, text, env) {
  const [main, rest = ''] = String(c[5] || '').split('~'), R = reader(main), T = [];
  for (const m of plain(text).matchAll(/([A-Za-z']+)([^A-Za-z']*)/g)) {
    const word = m[1].replace(/^'+|'+$/g, ''), tail = m[2];
    if (word) T.push({ word, end: tail.includes('?') ? '?' : tail.includes('!') ? '!' : tail.includes('.') ? '.' : /[,;:]|--/.test(tail) ? ',' : '' });
  }
  const segs = [], words = [], ends = [], peaks = []; let at = 0, k = 0;
  while (R.more()) {
    at += R.num(); const stress = R.one() / 63, n = R.num(), t0 = at; let peak = -1, long = 0;
    for (let i = 0; i < n; i++) {
      const p = R.one(), d = R.num();
      if (p >= PHONES.length) { at += d; continue; }
      if (p < VOWELS && d > long) { long = d; peak = at + Math.min(6, d / 2); }
      // The engine opens 'aa' fully; an unstressed 'uh' stays smaller.
      segs.push([at / 100, (at + d) / 100, PHONES[p], p < VOWELS ? Math.min(1, 0.6 + 0.45 * stress) * (p === 2 && stress < 0.4 ? 0.6 : 1) : 1]); at += d;
    }
    if (n) { words.push({ t0: t0 / 100, t1: at / 100, word: T[k]?.word || '', stress }); ends.push(T[k]?.end || ''); peaks.push((peak < 0 ? t0 : peak) / 100); }
    k++;
  }
  const X = reader(rest); at = 0;
  while (X.more()) { at += X.num(); const p = X.one(), d = X.num(); segs.push([at / 100, (at + d) / 100, PHONES[p], 0.8]); at += d; }
  segs.sort((a, b) => a[0] - b[0]);

  const beats = [];
  words.forEach((w, i) => {
    if (w.stress < 0.55) return;
    const last = beats[beats.length - 1];
    if (last && peaks[i] - last[0] < 0.45) { if (w.stress > last[1]) { last[0] = peaks[i]; last[1] = w.stress; } } else beats.push([peaks[i], w.stress]);
  });
  const phrases = []; let cur = null;
  words.forEach((w, i) => {
    if (cur && w.t0 - cur.t1 > 0.28) { phrases.push(cur); cur = null; }
    cur ||= { t0: w.t0, t1: w.t1, end: '' }; cur.t1 = w.t1;
    if (ends[i]) { cur.end = ends[i]; phrases.push(cur); cur = null; }
  });
  if (cur) phrases.push(cur);

  // Pitch is stored every 80 ms; carry it across consonants and let it settle in pauses.
  const P = String(c[6] || ''), raw = new Float32Array(P.length), on = [];
  for (let i = 0; i < P.length; i++) { const v = VAL[P.charCodeAt(i)]; if (v) { raw[i] = (v - 1) / 31 - 1; on.push(i); } }
  for (let i = 0, j = 0; i < raw.length && on.length; i++) {
    while (j < on.length && on[j] < i) j++;
    if (on[j] === i) continue;
    const a = on[j - 1], b = on[j];
    if (a !== undefined && b !== undefined && b - a <= 5) raw[i] = raw[a] + (raw[b] - raw[a]) * (i - a) / (b - a);
    else raw[i] = (a !== undefined ? raw[a] * Math.max(0, 1 - (i - a) / 5) : 0) + (b !== undefined ? raw[b] * Math.max(0, 1 - (b - i) / 5) : 0);
  }
  const pitch = new Float32Array(env.length);
  for (let i = 0; i < pitch.length && raw.length; i++) { const f = Math.min(raw.length - 1, i / 2), q = Math.floor(f); pitch[i] = raw[q] + (raw[Math.min(raw.length - 1, q + 1)] - raw[q]) * (f - q); }
  const end = Math.max(segs.length ? segs[segs.length - 1][1] : 0, env.length / LIP_FPS > c[2] + 0.05 ? env.length / LIP_FPS : 0);
  return { dur: Math.max(c[2], end), segs, words, beats, phrases, fps: LIP_FPS, loud: env, pitch };
}

export function lips(c, text = '') {
  if (c.lips && (c.lips.text === text || !text)) return c.lips;
  const e = c[4] || '', env = new Float32Array(e.length);
  for (let i = 0; i < e.length; i++) { const k = e.charCodeAt(i); env[i] = (k < 58 ? k - 48 : k - 87) / 31; }
  const speech = decode(c, text, env), open = env.slice(), vis = new Array(env.length).fill('rest'), rank = new Uint8Array(env.length);
  for (const [t0, t1, p] of speech.segs) {
    const sh = OLD[p] || 'E', k = sh === 'M' || sh === 'F' ? 3 : PHONES.indexOf(p) < VOWELS ? 2 : 1;
    const i0 = Math.floor(t0 * LIP_FPS + 0.5), i1 = Math.min(env.length, Math.max(i0 + 1, Math.round(t1 * LIP_FPS)), k === 3 ? i0 + 3 : 1e9);
    for (let i = i0; i < i1; i++) if (k >= rank[i]) { rank[i] = k; vis[i] = sh[Math.min(sh.length - 1, Math.floor((i - i0) / (i1 - i0) * sh.length))]; }
  }
  let last = 'A';
  for (let i = 0; i < env.length; i++) {
    if (vis[i] === 'M') open[i] = Math.min(open[i], 0.12);
    else if (vis[i] === 'F') open[i] = Math.min(open[i], 0.3);
    else if (env[i] < 0.06) vis[i] = 'rest';
    else if (vis[i] === 'rest') { if (env[i] > 0.25) vis[i] = last; }
    else if (vis[i] !== 'L') last = vis[i];
  }
  return (c.lips = { text, env: open, vis, words: speech.words.map(w => [w.t0, w.word]), speech });
}

export function mouthAt(L, t) {
  const f = t * LIP_FPS, i = Math.floor(f);
  if (i < 0 || i >= L.env.length) return { open: 0, viseme: 'rest' };
  const a = L.env[i], b = L.env[i + 1] ?? 0;
  return { open: a + (b - a) * (f - i), viseme: L.vis[i] || 'rest' };
}

// FNV-1a over the letters of a line, so a recording is never played for rewritten words.
export function textHash(s) {
  let h = 0x811c9dc5;
  const t = String(s).toLowerCase();
  for (let i = 0; i < t.length; i++) { const k = t.charCodeAt(i); if ((k >= 97 && k <= 122) || (k >= 48 && k <= 57)) { h ^= k; h = Math.imul(h, 0x01000193) >>> 0; } }
  return h.toString(16).padStart(8, '0').slice(0, 6);
}

export const db = d => Math.pow(10, d / 20);
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

// Where a source sits for a listener: { gain, pan, dist, cut }.
export function place(ear, pos, T, range = 1) {
  const dx = pos[0] - ear.pos[0], dy = pos[1] - ear.pos[1], dz = pos[2] - ear.pos[2], d = Math.hypot(dx, dy, dz);
  const near = T.nearM * range, far = T.farM * range;
  let gain = d <= near ? 1 : Math.pow(near / d, T.rolloff);
  gain *= clamp(1 - (d - far * 0.7) / (far * 0.3));
  // right = forward x up
  const fl = Math.hypot(ear.fwd[0], ear.fwd[2]) || 1, rx = -ear.fwd[2] / fl, rz = ear.fwd[0] / fl;
  const cx = pos[0] - ear.cam[0], cz = pos[2] - ear.cam[2], cl = Math.hypot(cx, cz) || 1;
  const pan = clamp((cx * rx + cz * rz) / cl, -1, 1) * T.panWidth * clamp(cl / 1.5);
  const behind = (cx * ear.fwd[0] + cz * ear.fwd[2]) / fl / cl < -0.3;
  const cut = clamp((d - near) / (far - near)) * 0.8 + (behind ? 0.15 : 0);
  return { gain, pan, dist: d, cut: clamp(cut) };
}

// Picks a variant, never the one used last.
export function pickVariant(state, n, rnd = Math.random) {
  if (n <= 1) return 0;
  let i = Math.floor(rnd() * (state.last === undefined ? n : n - 1));
  if (state.last !== undefined && i >= state.last) i++;
  return (state.last = i);
}

// Layer mix for an energy value.
export function layerMix(e, T, layered) {
  e = clamp(e ?? 0.5);
  const calm = clamp((T.calmBelow - e) / T.calmBelow);
  return { layer: layered ? clamp((e - T.layerFrom) / (T.layerFull - T.layerFrom)) : 0, base: db(T.calmDb * calm + (layered ? 0 : (e - 0.5) * 3)), cutoff: calm > 0 ? 18000 * Math.pow(T.calmCutoffHz / 18000, calm) : 20000 };
}

// Seconds until the next bar line.
export function nextBar(t, bar) { return bar > 0 ? (Math.floor(t / bar + 1e-6) + 1) * bar - t : 0; }
