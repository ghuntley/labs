// Every spoken line in the game, who voices it, and the key its recording is filed under.
import { parseLine, answerLine, replyLines } from './director.js';

const SAME = { boy: 'theoboy', xanboy: 'xanboy', theo_y: 'theo', xan_y: 'xan', xancoat: 'xan', xanwood: 'xan', julianw: 'julian', julianc: 'julian', julians: 'julian', julianm: 'julian', rolfw: 'rolf', omega: 'omega', omega2: 'omega', omegam: 'omega', cox: 'cox', daisy: 'daisy' };
// Minor parts that recur across scenes keep one voice.
const PARTS = { landlady: 'landlady', yule: 'yule', chaplain: 'chaplain', priest: 'priest', apron: 'apron', host: 'host', keeper: 'keeper', owner: 'owner', henry: 'henry' };
const POOL = { woman: 'f1', woman2: 'f2', woman3: 'f3', oldwoman: 'of', robed: 'of', omegaf: 'f2', nurse: 'f1', man: 'm1', man2: 'm2', oldman: 'om', don: 'om', grenadier: 'guard', ssp: 'guard', bandsman: 'm1', sojourner: 'm2' };
const NAMED = new Set(['theo', 'xan', 'julian', 'rolf', 'miriam', 'luke', 'gascoigne', 'jasper', 'hilda', 'helena', 'rupert', 'rawlings', 'cathcart', 'carl', 'martin', 'felicia', 'harriet', 'hedges', 'mother', 'george', 'serena', 'don', 'radio']);

export const meModel = sc => { const me = sc.me || ['theo']; return typeof me === 'string' ? 'theo' : me[0]; };
export function modelOf(sc, id) {
  if (sc.cast[id]) return sc.cast[id].model;
  for (const st of sc.steps) if (st.cast?.[id]) return st.cast[id][0];
  return null;
}
const base = id => SAME[id] || id;

// The voice that speaks a line in a scene.
export function roleOf(sc, who) {
  if (!who) return 'narr';
  const me = meModel(sc);
  if (who === 'me') return base(me);
  const model = modelOf(sc, who);
  if (!model) {
    if (who === 'theo' || who === me) return base(me);
    if (NAMED.has(base(who)) || PARTS[who] || SAME[who]) return base(who);
    return POOL[who] || 'm1';
  }
  if (SAME[model]) return SAME[model];
  if (NAMED.has(base(who))) return base(who);
  if (SAME[who] || PARTS[who]) return base(who);
  if (SAME[model] || (NAMED.has(base(model)) && model !== 'don')) return base(model);
  return POOL[model] || 'm1';
}

export function hash(s) {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h2 >>> 13); }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36).slice(0, 4);
}
export const keyOf = (role, text) => hash(role + '|' + text);

// The spoken form of a choice: only quoted choices are said aloud.
export function choiceLine(t) { const m = /^"(.+)"$/.exec(t); return m ? { who: 'me', text: m[1] } : null; }
export const spokenChoice = o => o.lines[0] && /^(theo|me)$/.test(o.lines[0].who) ? null : choiceLine(o.text);
// What is read out for a card or a document.
export function pageLine(st) {
  if (st.k === 'doc') return { who: st.voice || '', text: st.text, doc: true, ...(st.tone ? { mood: st.tone } : {}) };
  if (st.k === 'card') return { who: 'title', text: [st.title, st.text].filter(Boolean).join('. ').replace(/\n/g, '. ') };
  return null;
}

// Walks a chapter in reading order: fn(line, scene, context)
export function eachLine(ch, fn) {
  const out = (l, sc, ctx) => { if (l && l.text) { const role = l.who === 'title' ? 'narr' : roleOf(sc, l.who); fn({ ...l, role, key: keyOf(role, l.text), ctx }, sc); } };
  for (const sc of ch.scenes) for (const st of sc.steps) {
    for (const l of st.lines || []) out(l, sc, st.k);
    for (const it of st.items || []) for (const l of it.lines || []) out(l, sc, 'item');
    if (st.k === 'card' || st.k === 'doc') out(pageLine(st), sc, st.k);
    if (st.k === 'choose') for (const o of st.opts) { out(spokenChoice(o), sc, 'choice'); for (const l of o.lines) out(l, sc, 'say'); }
    if (st.k === 'debate') for (const r of st.rounds) {
      out(parseLine(r.who + ': ' + r.q), sc, 'ask');
      for (const o of r.o) { out({ ...answerLine(o[0]), q: o[1] }, sc, 'answer'); for (const l of replyLines(r.who, o[2])) out({ ...l, q: o[1] }, sc, 'reply'); }
    }
  }
}
export function chapterLines(ch) { const seen = new Map(); eachLine(ch, (l, sc) => { if (!seen.has(l.key)) seen.set(l.key, { ...l, music: sc.music, set: sc.set }); }); return [...seen.values()]; }
