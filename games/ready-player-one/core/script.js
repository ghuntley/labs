// Every line the cast speaks, and the key that finds its recording.
import { STORY, LORE, SIDE } from './story.js';
import { hashStr } from './util.js';
import { PHRASES } from './live.js';

export const voiceKey = (who, text) => hashStr(who + '|' + text).toString(36);
const quoted = t => /^".*"$/.test(t) ? t.slice(1, -1) : null;
const hero = s => { const o = s.outfit || STORY[s.q].outfit; return (o === 'wade' || o === 'bryce') ? 'wade' : 'me'; };

/** What is said when a choice opens. */
export const promptLine = s => { const q = quoted(s.prompt); return q ? { who: s.who, text: q, call: !!s.opts[0].lines[0]?.call } : { who: 'narr', text: s.prompt }; };
/** The hero speaks a quoted option aloud. */
export const optionLine = (s, o) => { const q = quoted(o.t); return q ? { who: hero(s), text: q } : null; };

// Who asks each puzzle question.
const ASK = { 0: 'anorak', 1: 'sys', 13: 'news', 11: 'narr', 29: 'nancy', 35: 'sys', 38: 'narr' };
export const askLine = (s, i) => ({ who: s.who || ASK[s.q] || 'narr', text: s.qs[i][0] });
export const loreLine = n => ({ who: 'narr', text: `${LORE[n][0].replace(/[.!?]$/, '')}. ${LORE[n][1]}` });
export const sideLine = c => ({ who: c.giver, text: c.text });
export const phraseLine = (i, v) => ({ who: v ? 'gunterb' : 'guntera', text: PHRASES[i] });

export const BARKS = {
  level: [{ who: 'sys', text: 'Level up.' }, { who: 'sys', text: 'Congratulations. You have gained a level.' }],
  raid: [{ who: 'herald', text: 'Attention, gunters! A world boss has appeared!' }, { who: 'herald', text: 'All hunters, rally! There is a bounty on the board!' }],
  raidwon: [{ who: 'herald', text: 'The beast is down! Well fought, gunters!' }, { who: 'herald', text: 'Victory! Drinks are on the Herald tonight!' }],
  sidedone: [{ who: 'herald', text: 'Contract complete. Your payment is on its way.' }],
  shop: [{ who: 'merchant', text: 'Looking for an edge? You came to the right place.' }, { who: 'merchant', text: 'Fresh stock, fair prices. Mostly fair.' }, { who: 'merchant', text: 'Welcome back, gunter. What will it be?' }],
  buy: [{ who: 'merchant', text: 'Pleasure doing business.' }, { who: 'merchant', text: 'Excellent choice. No refunds.' }],
  board: [{ who: 'herald', text: 'Plenty of work for a brave hunter.' }, { who: 'herald', text: 'Got a contract with your name on it.' }],
  wizard: [{ who: 'wizard', text: 'Ah, an adventurer. I have need of a steady blade.' }],
  aech: [{ who: 'aech', text: 'Right behind you, Z!' }, { who: 'aech', text: 'Is that all you got?' }, { who: 'aech', text: 'Eat this, Sixer!' }],
  art3mis: [{ who: 'art3mis', text: 'Covering you!' }, { who: 'art3mis', text: 'Try to keep up!' }, { who: 'art3mis', text: 'That one was mine.' }],
  shoto: [{ who: 'shoto', text: 'For honor!' }, { who: 'shoto', text: 'I have your flank!' }],
  daito: [{ who: 'daito', text: 'Stand firm!' }],
  sixer: [{ who: 'sixer', text: 'Target acquired.' }, { who: 'sixer', text: 'Hostile contact. Engaging.' }, { who: 'sixer', text: 'Surrender, gunter.' }],
  titan: [{ who: 'sorrento', text: 'You should have taken the deal, Wade!' }],
  lich: [{ who: 'acererak', text: 'You return to my tomb. Foolish.' }],
  die: [{ who: 'sys', text: 'Avatar destroyed.' }],
  wrong: [{ who: 'sys', text: 'Incorrect dialogue.' }],
  heal: [{ who: 'me', text: 'That was close.' }, { who: 'me', text: 'Not today.' }],
  ultra: [{ who: 'me', text: 'Time to go big!' }],
};

/** Every voiced line, grouped by the audio pack that carries it. */
export function script() {
  const packs = {}, seen = new Set();
  const add = (pack, l, ctx) => { if (!l) return; const key = voiceKey(l.who, l.text); if (seen.has(key)) return; seen.add(key); (packs[pack] ||= []).push({ key, who: l.who, text: l.text, call: !!l.call, ...ctx }); };
  for (const q of STORY) {
    const pack = 'c' + String(q.n).padStart(2, '0');
    q.steps.forEach((s, i) => {
      const ctx = { ch: q.n, i, k: s.k, zone: s.zone };
      if (s.k === 'choose') { add(pack, promptLine(s), { ...ctx, ask: 1 }); for (const o of s.opts) { add(pack, optionLine(s, o), ctx); o.lines.forEach(l => add(pack, l, ctx)); } }
      if (s.k === 'quiz') s.qs.forEach((_, j) => add(pack, askLine(s, j), { ...ctx, ask: 1 }));
      s.lines.forEach(l => add(pack, l, ctx));
    });
    add(pack, loreLine(q.n), { ch: q.n, k: 'lore' });
  }
  for (const c of SIDE) add('world', sideLine(c), { k: 'side' });
  for (const [k, ls] of Object.entries(BARKS)) ls.forEach(l => add('world', l, { k: 'bark', b: k }));
  PHRASES.forEach((_, i) => { add('world', phraseLine(i, 0), { k: 'bark', b: 'phrase' }); add('world', phraseLine(i, 1), { k: 'bark', b: 'phrase' }); });
  return packs;
}
