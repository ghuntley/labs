// Performance tracks. Written by py/face/track.py; see README.md for the layout.
// A track is a run of contiguous phonetic segments plus sparse events. Curves are built from it at runtime.

export const HZ = 100; // ticks per second

// Segment classes. Index is the stored byte; append only.
export const PHONES = ['sil',
  'AA', 'AE', 'AH', 'AX', 'EH', 'IH', 'IY', 'AO', 'UH', 'UW', 'ER',
  'P', 'B', 'M', 'F', 'V', 'TH', 'DH', 'T', 'D', 'N', 'L', 'S', 'Z', 'SH', 'ZH', 'CH', 'JH', 'R', 'W', 'Y', 'K', 'G', 'NG', 'HH',
  'voice', 'laugh', 'breath', 'sigh', 'gasp', 'sob', 'other'];
export const PHONE = Object.fromEntries(PHONES.map((p, i) => [p, i]));
export const isVowel = c => c >= 1 && c <= 11;

// Event kinds. Index is the stored byte; append only.
export const EVENTS = ['beat', 'phrase', 'end', 'question', 'mood', 'moodK', 'nod', 'shake', 'shrug', 'think', 'glance', 'blink', 'delivery', 'cut'];
export const EVENT = Object.fromEntries(EVENTS.map((e, i) => [e, i]));

// Delivery bit flags.
export const DELIVERY = { whisper: 1, shout: 2, laugh: 4, sing: 8, cry: 16, soft: 32, strained: 64, fallback: 128 };

// Segment attribute byte: bits 0-3 loudness 0..15, bits 4-5 stress 0..3, bit 6 starts a word, bit 7: the next segment continues this one.

/**
 * In-memory track:
 * { id, dur, expr, k, arousal, valence, flags, conf,
 *   n, cls: Uint8Array, t0: Float32Array, t1: Float32Array, amp: Float32Array, stress: Uint8Array, word: Uint8Array,
 *   events: [{ t, kind, v, expr? }] }
 */
export function makeTrack(o = {}) {
  const segs = o.segs || [], n = segs.length;
  const tr = { id: o.id ?? '', dur: o.dur ?? (n ? segs[n - 1].t1 : 0), expr: o.expr || 'neutral', k: o.k ?? 0, arousal: o.arousal ?? 0.4, valence: o.valence ?? 0,
    flags: o.flags || 0, conf: o.conf ?? 1, n, cls: new Uint8Array(n), t0: new Float32Array(n), t1: new Float32Array(n), amp: new Float32Array(n),
    stress: new Uint8Array(n), word: new Uint8Array(n), events: o.events || [] };
  segs.forEach((s, i) => { tr.cls[i] = typeof s.c === 'string' ? PHONE[s.c] ?? PHONE.AX : s.c; tr.t0[i] = s.t0; tr.t1[i] = s.t1; tr.amp[i] = s.amp ?? 0.6; tr.stress[i] = s.stress || 0; tr.word[i] = s.word ? 1 : 0; });
  return tr;
}

// Wraps a decoded kit pack. Tracks are expanded lazily.
export class TrackPack {
  constructor(pack) {
    const m = pack.meta, a = pack.arrays;
    if (m.kind !== 'face-tracks') throw new Error('not a face track pack');
    this.meta = m; this.a = a; this.hz = m.hz || HZ; this.exprs = m.exprs || ['neutral'];
    this.ids = a.ids && a.ids.length ? new TextDecoder().decode(a.ids).split('\n') : [];
    this.index = new Map(this.ids.map((id, i) => [id, i]));
    this.segAt = new Uint32Array(this.ids.length + 1); this.evAt = new Uint32Array(this.ids.length + 1);
    for (let i = 0; i < this.ids.length; i++) { this.segAt[i + 1] = this.segAt[i] + a.nseg[i]; this.evAt[i + 1] = this.evAt[i] + a.nev[i]; }
    this.silent = new Set(m.silent || []);
    this.cache = new Map();
  }
  has(id) { return this.index.has(String(id)); }
  get(id) {
    id = String(id); const i = this.index.get(id); if (i === undefined) return null;
    let tr = this.cache.get(i); if (tr) return tr;
    const a = this.a, s0 = this.segAt[i], n = this.segAt[i + 1] - s0, q = 1 / this.hz;
    tr = makeTrack({ id, dur: a.dur[i] * q, expr: this.exprs[a.expr[i]] || 'neutral', k: a.k[i] / 255, arousal: a.aro[i] / 255, valence: a.val[i] / 127, flags: a.flags[i], conf: a.conf[i] / 255 });
    if (this.silent.has(i)) tr.silent = true;
    const o = this.meta.opts?.[i]; if (o) { if (o.blink !== undefined) tr.blink = o.blink; if (o.mouth !== undefined) tr.mouth = o.mouth; }
    // merge continuation segments (same class, no new word) that the encoder split to fit a byte
    const cls = new Uint8Array(n), t0 = new Float32Array(n), t1 = new Float32Array(n), amp = new Float32Array(n), stress = new Uint8Array(n), word = new Uint8Array(n);
    let t = 0, j = 0, cont = false;
    for (let s = s0; s < s0 + n; s++) {
      const c = a.cls[s], d = a.len[s], at = a.att[s];
      if (cont && j > 0) { t1[j - 1] = (t + d) * q; }
      else { cls[j] = c; t0[j] = t * q; t1[j] = (t + d) * q; amp[j] = (at & 15) / 15; stress[j] = (at >> 4) & 3; word[j] = (at >> 6) & 1; j++; }
      cont = (at & 128) !== 0; t += d;
    }
    Object.assign(tr, { n: j, cls: cls.subarray(0, j), t0: t0.subarray(0, j), t1: t1.subarray(0, j), amp: amp.subarray(0, j), stress: stress.subarray(0, j), word: word.subarray(0, j) });
    if (t * q > tr.dur) tr.dur = t * q;   // lines longer than the 16-bit field
    let et = 0;
    for (let e = this.evAt[i]; e < this.evAt[i + 1]; e++) {
      et += a.evt[e]; const kind = EVENTS[a.evk[e]] || 'other', v = a.evv[e];
      tr.events.push(kind === 'mood' ? { t: et * q, kind, v: 1, expr: this.exprs[v] || 'neutral' } : { t: et * q, kind, v: kind === 'delivery' ? v : v / 255 });
    }
    if (this.cache.size > 256) this.cache.delete(this.cache.keys().next().value);
    this.cache.set(i, tr);
    return tr;
  }
}

// Index of the segment covering t (or the last one before it).
export function segAt(tr, t) {
  let lo = 0, hi = tr.n - 1; if (hi < 0) return -1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tr.t0[mid] <= t) lo = mid; else hi = mid - 1; }
  return lo;
}
