// Packs and pure helpers. No Web Audio here, so all of it runs in node.
// A pack is MP3 clips end to end, then a JSON index, its length (uint32 LE) and the tag 'SHRK'.

export function readPack(buf) {
  const v = new DataView(buf), n = buf.byteLength;
  if (n < 8 || String.fromCharCode(v.getUint8(n - 4), v.getUint8(n - 3), v.getUint8(n - 2), v.getUint8(n - 1)) !== 'SHRK') throw new Error('not an audio pack');
  const len = v.getUint32(n - 8, true);
  return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, n - 8 - len, len))), buf };
}
export const clipBytes = (pack, c) => pack.buf.slice(c[0], c[0] + c[1]);

// Voice clip: [offset, bytes, seconds, start in the whole stream, envelope, visemes, word onsets, flags (1 sung, 2 held note), text hash, [bpm, first downbeat, next line's downbeat] for songs]
// Sound clip: [offset, bytes, seconds, start].  Ambience loop: [offset, bytes, seconds, start, run-in].
export const LIP_FPS = 25;
const SHAPE = { r: 'rest', A: 'A', E: 'E', I: 'I', O: 'O', U: 'U', M: 'M', F: 'F', L: 'L' };

export function lips(c, text = '') {
  if (c.lips) return c.lips;
  const e = c[4] || '', env = new Float32Array(e.length);
  for (let i = 0; i < e.length; i++) { const k = e.charCodeAt(i); env[i] = (k < 58 ? k - 48 : k - 87) / 31; }
  const vis = [];
  for (const m of (c[5] || '').matchAll(/([A-Za-z])(\d*)/g)) for (let i = +(m[2] || 1); i > 0; i--) vis.push(SHAPE[m[1]] || 'rest');
  const ws = String(text).normalize('NFKD').replace(/’/g, "'").replace(/[^\x00-\x7f]/g, '').match(/[A-Za-z']+/g)?.map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean) || [];
  let t = 0; const words = [];
  if (c[6] && c[6].length === ws.length) c[6].forEach((d, i) => { t += d; words.push([t / 100, ws[i]]); });
  return (c.lips = { env, vis, words });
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
