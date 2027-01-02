// Where the recordings of oracle words and sung hymns live, and how a run of words is paced.
import { BANK, WORD_BYTES, WORD_RATE, SUNG, LEAD } from './data/sung.js';
import { indexOf } from './oracle.js';
import { hashStr } from './util.js';
import { T } from './tuning.js';

export { BANK, SUNG, LEAD };

// WORD_BYTES holds the size of each word's clip in vocabulary order; BANK rows are [name, hash, clips].
const AT = [];
{
  let i = 0;
  BANK.forEach(([, , n], b) => { let o = 0; for (let k = 0; k < (n || 0); k++, i++) { AT[i] = [b, o, WORD_BYTES[i], WORD_BYTES[i] / WORD_RATE]; o += WORD_BYTES[i]; } });
}
export const wordCount = () => AT.length;
/** [bank, offset, bytes, seconds] of one oracle word. */
export const wordClip = w => AT[indexOf(w)] || null;
export const sungClip = name => (Object.prototype.hasOwnProperty.call(SUNG, name) ? SUNG[name] : null);

/**
 * Lay out a run of words as speech: [{w, clip, at, rate}].
 * Words fall in small groups with a breath between, and each is shaded a little so repeats differ.
 */
export function phrase(ws) {
  const out = []; let at = 0;
  ws.forEach((w, i) => {
    const clip = wordClip(w); if (!clip) return;
    const h = hashStr(w + i), rate = ws.length > 1 ? 1 + ((h % 200) / 100 - 1) * T.wordVary : 1;
    out.push({ w, i, clip, at, rate });
    at += clip[3] / rate + ((i + 1) % T.wordBreathEvery === 0 && ws.length - i > 2 ? T.wordBreathSec : T.wordGapSec);
  });
  return out;
}
export const phraseLen = ws => { const p = phrase(ws), l = p[p.length - 1]; return l ? l.at + l.clip[3] / l.rate : 0; };
