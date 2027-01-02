// Which recorded lines each game event calls for. Pure, so it can be tested.
import { PARTS } from './story.js';
import { DECK, MAIN } from './deck.js';
import { PH } from './arena.js';
import { CAST, nameOf } from './cast.js';

const A_POWER = { a_revise: 'revise', a_misdirect: 'misdirect', a_foresee: 'foresee', a_shift: 'shift' };
const cardKeys = d => { const [c, q, s] = DECK[d]; return { s: `c${c}.s${s}`, q: `c${c}.q${q}`, a: `c${c}.a${q}`, pack: 'c' + c }; };
const OFFSTAGE = { narrator: '', stranger: 'A stranger', radio: 'Ground control' };

// The pack that holds a line. A part's blurb travels with its first chapter.
export const packOf = key => (/^c\d+\./.test(key) ? key.slice(0, key.indexOf('.')) : /^p\d+$/.test(key) ? 'c' + PARTS[+key.slice(1) - 1].first : 'common');
export const packsFor = g => (g.mode === 'arena' ? ['common', ...new Set(g.v.cards.map(c => cardKeys(c.d).pack))] : ['c' + g.id, 'common']);
export function speakerName(who, key = '') {
  if (who in OFFSTAGE) return OFFSTAGE[who];
  if (who === 'hierarch' && +(/^c(\d+)/.exec(key)?.[1] ?? 0) > 10) return 'Primate Statho';
  return CAST[who] ? nameOf(who) : '';
}

// The text as the reader shows it, one piece per spoken segment.
export const pieces = lines => lines.map(([who, text]) => (who === 'narrator' ? text : `"${text}"`));

// Break a long sentence near its middle, preferably after a comma.
function halves(s, max) {
  if (s.length <= max) return [s];
  let at = -1, best = 1e9;
  for (let i = 1; i < s.length - 1; i++) if (s[i] === ' ') { const d = Math.abs(i - s.length / 2) - (/[,;:]/.test(s[i - 1]) ? s.length * 0.2 : 0); if (d < best) { best = d; at = i; } }
  return at < 0 ? [s] : [...halves(s.slice(0, at), max), ...halves(s.slice(at), max)];
}

// Long lines are shown a sentence or two at a time. Returns [[text, from, to]] in 0..1.
export function captions(text, max = 110) {
  const out = [];
  for (const s of text.replace(/A\.R\./g, 'A\u2024R\u2024').match(/[\s\S]+?(?:[.!?]+['"]?(?=\s|$)|$)/g) || [text]) {
    if (!s.trim()) continue;
    for (const part of halves(s, max * 1.35)) if (out.length && out[out.length - 1].length + part.length <= max) out[out.length - 1] += part; else out.push(part);
  }
  const total = out.reduce((n, s) => n + s.length, 0) || 1; let at = 0;
  return out.map(s => { const a = at / total; at += s.length; return [s.trim().replace(/\u2024/g, '.'), a, at / total]; });
}

// Returns a list of { keys, mode, tag } or { stop: true }.
export function opening(g) {
  if (g.mode !== 'chapter' || g.resumed) return [];
  const k = `c${g.id}.`, P = PARTS[g.ch.part - 1];
  return [{ keys: [P.first === g.id ? 'p' + P.n : null, g.ch.epi ? k + 'e' : null, k + 'i'].filter(Boolean), mode: 'now', tag: 'card' }];
}

export function linesFor(g, e, { carry = true, pick = Math.random } = {}) {
  const one = (keys, mode = 'now', tag = '') => [{ keys: [].concat(keys), mode, tag }];
  const stop = [{ stop: true }];
  if (g.mode === 'arena') {
    const c = g.v.cards[g.v.qi], K = c && cardKeys(c.d);
    if (e.type === 'aread') return g.reading && g.v.cards[e.i] ? one(cardKeys(g.v.cards[e.i].d).s, 'now', 'reader') : [];
    if (e.type === 'aphase') {
      if (e.ph === PH.GATHER) return one('a.gather');
      if (e.ph === PH.STUDY) return one('a.study');
      if (e.ph === PH.ASK && K) return one(g.v.qi === 0 ? ['a.dialog', K.q] : K.q, 'now', 'ask');
      if (e.ph === PH.REVEAL && K) return one(K.a, 'now', 'ask');
      if (e.ph === PH.RESULT) return one(g.v.winner ? 'a.win' + g.v.winner : 'a.draw');
    }
    if (A_POWER[e.type] && e.b !== 9) return one(`a.${A_POWER[e.type]}.${pick() < 0.5 ? 1 : 2}`, e.mine ? 'now' : 'bark');
    if (e.type === 'a_claim' && !e.mine && (e.f === 1 || e.f === 2)) return one('a.claim.' + e.f, 'bark');
    return [];
  }
  const k = `c${g.id}.`, r = `r.${g.rival.key}.`;
  switch (e.type) {
    case 'phase':
      if (e.ph === 'study') return carry ? [] : stop;
      if (e.ph === 'brief') return one(k + 'b', carry ? 'next' : 'now', 'card');
      if (e.ph === 'praxis') return carry && g.P?.world && g.P.kind !== 'vlor' ? [] : stop;
      if (e.ph === 'choose') return one('turn', 'now', 'card');
      if (e.ph === 'outro') return one(k + 'o', 'now', 'card');
      return [];
    case 'read': return one(k + 's' + e.i, 'now', 'reader');
    case 'closed': return carry ? [] : stop;
    case 'lore': return one(k + 'l' + e.i, 'next', 'lore');
    case 'rivalClaim': return one(r + 'claim', 'bark');
    case 'rivalPower': return one(r + 'power', 'bark');
    case 'rivalWon': return one(r + 'won', 'bark');
    case 'chosen': return one('chosen.' + e.f, 'now', 'chosen');
    case 'ask': { const Q = g.D.qs[e.k]; if (!Q || g.ph !== 'dialog') return []; return one(`c${Q.ch}.q${Q.i}`, e.k === 0 && g.afterChoice ? 'next' : 'now', 'ask'); }
    case 'answer': { const Q = g.D.qs[e.k ?? g.D.k]; if (!Q) return []; return one(`c${Q.ch}.a${Q.i}`, 'now', 'ask'); }
    case 'end': return one(g.id === MAIN - 1 ? 'end' : r + (e.won ? 'lost' : 'won'), carry ? 'next' : 'now');
  }
  return [];
}
