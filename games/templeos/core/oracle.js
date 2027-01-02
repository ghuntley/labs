// The oracle, after Adam/God: a bit FIFO fed 24 bits per key press.
import { WORDS, PASSAGES } from './data/words.js';
import { rng } from './util.js';
import { SPOKEN } from './lines.js';

export const VOCAB = WORDS.split(' ');
export const GOOD_BITS = 24;
export { PASSAGES };

export class Oracle {
  constructor(seed = 1) { this.fifo = []; this.r = rng(seed); this.latch = 0; this.presses = 0; }
  ins(n, v) { for (let i = 0; i < n; i++) { this.fifo.push(v & 1); v = Math.floor(v / 2); } }
  /** Latch a timestamp (microseconds) the way KbdMsEvtTime is latched. */
  press(us) { this.latch = Math.floor(us) % 2 ** GOOD_BITS; this.presses++; this.ins(GOOD_BITS, this.latch); return this.latch; }
  hex(s) { for (const c of s) { const v = parseInt(c, 16); if (!isNaN(v)) for (let i = 3; i >= 0; i--) this.fifo.push((v >> i) & 1); } }
  flush() { this.fifo.length = 0; }
  bits(n) {
    let r = 0;
    for (let i = 0; i < n; i++) { if (!this.fifo.length) this.ins(GOOD_BITS, Math.floor(this.r() * 2 ** GOOD_BITS)); r = r * 2 + this.fifo.shift(); }
    return r;
  }
  wordIndex() { return this.bits(17) % VOCAB.length; }
  /** A word the oracle can say aloud, drawn from the same bits. */
  spokenIndex() { return SPOKEN_AT[this.bits(17) % SPOKEN_AT.length]; }
  word() { return VOCAB[this.wordIndex()]; }
  words(n) { return Array.from({ length: n }, () => this.word()); }
  passage() { return PASSAGES[this.bits(21) % PASSAGES.length]; }

  /** GodSongStr: two measures. */
  songStr({ complexity = 1, rests = false, sixEight = false, octave = 4 } = {}) {
    octave = Math.max(1, Math.min(7, octave));
    let st = octave + 1, s = String(st), last = -1;
    const table = [[0, 0, 0, 0, 1], [0, 0, 1, 2, 3], [0, 0, 1, 1, 4, 2, 5, 6, 3]][complexity] || [0];
    const ins = (k = this.bits(4)) => {
      if (!k && rests) { s += 'R'; return; }
      k >>= 1; const o = k < 3 ? octave : octave + 1;
      if (st !== o) { st = o; s += o; }
      s += k ? String.fromCharCode(64 + k) : 'G';
    };
    if (sixEight) s += 'M6/8';
    for (let i = 0; i < (sixEight ? 6 : 8); i++) {
      let d = table[this.bits(8) % table.length];
      const set = (c, as) => { if (last !== as) s += c; };
      if (d === 1) { set('e', 1); ins(); ins(); }
      else if (d === 4) { s += 'e.'; ins(); s += 's'; ins(); d = 3; }
      else if (d === 2) { set('et', 2); ins(); ins(); ins(); }
      else if (d === 5) { set('e', 1); ins(); s += 's'; ins(); ins(); d = 3; }
      else if (d === 6) { set('s', 3); ins(); ins(); s += 'e'; ins(); d = 1; }
      else if (d === 3) { set('s', 3); const a = this.bits(4), b = this.bits(4); ins(a); ins(b); ins(a); ins(b); }
      else { set('q', 0); ins(); }
      last = d;
    }
    return s;
  }
  song(o) { const a = this.songStr(o), b = this.songStr(o); return a + a + b + b; }
}

const AT = new Map(VOCAB.map((w, i) => [w, i]));
/** Indices of the words that have a recording. */
export const SPOKEN_AT = SPOKEN.map(w => AT.get(w)).filter(i => i !== undefined);
export const wordAt = i => VOCAB[((i % VOCAB.length) + VOCAB.length) % VOCAB.length];
