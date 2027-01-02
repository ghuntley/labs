// Conversation in Eridian. Each round is one exchange.
//
//   echo  { w }                 hear a chord beside its picture, then play it back
//   hear  { w, opts, by }       one side sings a phrase, the other picks its meaning
//   speak { w, pal, ask }       compose the phrase that fits from a palette of words
//   make  { w, pal }            build a compound word out of its roots
//   count { n, opts }           read a base-six number
//   write { n }                 set a number on base-six rotors
//
// `by` names the role that answers (default: the lead). In a `hear` round the
// other role sings first. With `free` the meaning is drawn at random, so that
// only the singer knows it.
import { WORDS, rootsOf } from '../eridian.js';
import { ri, shuffle, ev, cue, good, bad, win, note, isInt, range } from './util.js';

export const OP = { CHORD: 1, PICK: 2, WORD: 3, UNDO: 4, SEND: 5, ROTOR: 6, SING: 7 };
export const mask = tones => tones.reduce((m, t) => m | (1 << t), 0);
export const tonesOf = m => range(6).filter(i => m & (1 << i));
const list = w => (Array.isArray(w) ? w : String(w).split(' '));

export function init(s, d) {
  s.i = 0; s.rounds = d.rounds.map(r => {
    const o = { k: r.k, by: r.by ?? s.lead };
    if (r.w) o.w = list(r.w);
    if (r.k === 'hear') {
      const opts = [o.w.join(' '), ...(r.opts || []).map(x => list(x).join(' '))];
      o.opts = shuffle(s, opts.slice());
      if (r.free) o.w = list(o.opts[ri(s, o.opts.length)]);
    }
    if (r.k === 'speak' || r.k === 'make') {
      o.want = r.k === 'make' ? rootsOf(o.w[0]) : o.w;
      const pal = [...new Set([...o.want, ...(r.pal || [])])];
      o.pal = shuffle(s, pal);
    }
    if (r.k === 'count') { o.n = r.n; o.opts = shuffle(s, [r.n, ...r.opts]); }
    if (r.k === 'write') { o.n = r.n; o.digits = r.digits || Math.max(2, r.n.toString(6).length); }
    return o;
  });
  open(s, d);
}

function open(s, d) {
  const r = s.rounds[s.i], R = d.rounds[s.i];
  s.buf = []; s.sung = r.k === 'hear' ? 0 : 1; s.tries = 0; s.out = [];
  s.rot = r.k === 'write' ? range(r.digits).map(() => 0) : [];
  if (r.k === 'write' && r.n === 0) s.rot[0] = 1;
  cue(s, R.pre);
  if (r.k === 'echo') ev(s, 'sing', { w: r.w, role: 1 - r.by });
}

export const round = s => s.rounds[s.i];
/** Who must act now. */
export function turn(s) { if (s.over) return []; const r = round(s); return [s.sung ? r.by : 1 - r.by]; }
export const rotorValue = rot => rot.reduce((a, v) => a * 6 + v, 0);
export const chordsOf = r => r.w.flatMap(w => WORDS[w].chords);

function next(s, d) {
  const R = d.rounds[s.i];
  good(s, { i: s.i, pts: Math.max(40, 120 - s.tries * 30) });
  cue(s, R.cue); note(s, R.after);
  if (R.learn || R.k === 'echo' || R.k === 'make') ev(s, 'learn', { w: list(R.learn || R.w) });
  s.i++;
  if (s.i >= s.rounds.length) { s.i = s.rounds.length - 1; win(s); } else open(s, d);
}
function wrong(s, d, o = {}) {
  s.tries++; const R = d.rounds[s.i];
  bad(s, { text: (R.wrong && R.wrong[o.key]) || R.no || o.text, ...o });
  if (s.tries === 1) cue(s, R.miss);
}

export function act(s, d, role, [op, a, b]) {
  if (!turn(s).includes(role)) return false;
  const r = round(s), R = d.rounds[s.i];
  if (op === OP.SING) {
    if (s.sung) return false;
    s.sung = 1; ev(s, 'sing', { w: r.w, role }); return true;
  }
  if (r.k === 'echo' && op === OP.CHORD) {
    if (!isInt(a, 1, 63)) return false;
    const want = chordsOf(r);
    ev(s, 'chord', { m: a, role });
    if (a !== mask(want[s.buf.length])) { wrong(s, d, { text: 'Not quite. Listen again.' }); s.buf = []; ev(s, 'sing', { w: r.w, role: 1 - r.by }); return true; }
    s.buf.push(a);
    if (s.buf.length === want.length) next(s, d);
    return true;
  }
  if ((r.k === 'hear' || r.k === 'count') && op === OP.PICK) {
    if (!isInt(a, 0, r.opts.length - 1) || s.out.includes(a)) return false;
    const ok = r.k === 'hear' ? r.opts[a] === r.w.join(' ') : r.opts[a] === r.n;
    if (ok) next(s, d); else { s.out.push(a); wrong(s, d, { i: a, key: String(r.opts[a]), text: r.k === 'hear' ? 'That is not what was sung.' : 'Check the place values again.' }); }
    return true;
  }
  if (r.k === 'speak' || r.k === 'make') {
    if (op === OP.WORD) {
      if (!isInt(a, 0, r.pal.length - 1) || s.buf.length >= 6) return false;
      s.buf.push(r.pal[a]); ev(s, 'sing', { w: [r.pal[a]], role, short: 1 });
      if (s.buf.length === r.want.length) judge(s, d, r, R);
      return true;
    }
    if (op === OP.UNDO) { if (!s.buf.length) return false; s.buf.pop(); return true; }
    if (op === OP.SEND) { if (!s.buf.length) return false; judge(s, d, r, R); return true; }
    return false;
  }
  if (r.k === 'write') {
    if (op === OP.ROTOR) { if (!isInt(a, 0, s.rot.length - 1) || !isInt(b, 0, 1)) return false; s.rot[a] = (s.rot[a] + (b ? 1 : 5)) % 6; ev(s, 'tick', { i: a }); return true; }
    if (op === OP.SEND) { if (rotorValue(s.rot) === r.n) next(s, d); else wrong(s, d, { text: `That reads ${rotorValue(s.rot)}. Each rotor is worth six of the one to its right.` }); return true; }
  }
  return false;
}

function judge(s, d, r, R) {
  const got = s.buf.join(' ');
  const ok = got === r.want.join(' ') || (R.alt || []).includes(got) || (!R.strict && [...s.buf].sort().join(' ') === [...r.want].sort().join(' '));
  if (ok) { ev(s, 'said', { w: s.buf.slice(), role: r.by }); next(s, d); }
  else { wrong(s, d, { key: got, text: r.k === 'make' ? 'Those roots do not add up to that idea.' : 'Your partner tilts, puzzled.' }); s.buf = []; }
}

export function ai(s, d, role) {
  if (!turn(s).includes(role)) return null;
  const r = round(s);
  if (!s.sung) return [OP.SING, 0, 0];
  if (r.k === 'echo') return [OP.CHORD, mask(chordsOf(r)[s.buf.length]), 0];
  if (r.k === 'hear') return [OP.PICK, r.opts.indexOf(r.w.join(' ')), 0];
  if (r.k === 'count') return [OP.PICK, r.opts.indexOf(r.n), 0];
  if (r.k === 'write') {
    let n = r.n; const want = s.rot.map(() => 0); for (let i = want.length - 1; i >= 0; i--) { want[i] = n % 6; n = Math.floor(n / 6); }
    const i = want.findIndex((v, k) => v !== s.rot[k]);
    return i < 0 ? [OP.SEND, 0, 0] : [OP.ROTOR, i, (want[i] - s.rot[i] + 6) % 6 <= 3 ? 1 : 0];
  }
  if (s.buf.some((w, i) => w !== r.want[i])) return [OP.UNDO, 0, 0];
  return [OP.WORD, r.pal.indexOf(r.want[s.buf.length]), 0];
}
export const progress = s => [s.over === 1 ? s.rounds.length : s.i, s.rounds.length];
