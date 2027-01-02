// Voice direction. A line may carry delivery tags, "[wry] Nice try. [cold] Now sit down.",
// which are stripped from the subtitle and steer the recorded performance.
import { hash } from './rng.js';

// delivery -> facial expression used when none is given
export const MOODS = {
  neutral: 'neutral', warm: 'warm', joy: 'grin', wry: 'smug', joke: 'grin', cold: 'cold', flat: 'neutral', stern: 'stern', angry: 'angry',
  sad: 'sad', grief: 'grief', fear: 'fear', nervous: 'nervous', shock: 'shock', disgust: 'disgust',
  tired: 'tired', awe: 'awe', hushed: 'calm', tense: 'wary', smug: 'smug', doubt: 'doubt', pain: 'pain', grave: 'stern',
  plead: 'sad', menace: 'cold',
};
const FROM_EXPR = { calm: 'neutral', grin: 'joy', wary: 'tense', flinch: 'pain' };
const TAG = /\[(\w+)\]\s*/g;

export const moodFor = expr => (MOODS[expr] ? expr : FROM_EXPR[expr] || 'neutral');

// [{ mood, text }] for each directed stretch of a line.
export function spans(text, expr) {
  const out = []; let mood = moodFor(expr), at = 0;
  const push = s => { s = s.trim(); if (s) out.push({ mood, text: s }); };
  for (const m of String(text).matchAll(TAG)) { if (!MOODS[m[1]]) continue; push(text.slice(at, m.index)); mood = m[1]; at = m.index + m[0].length; }
  push(String(text).slice(at));
  return out;
}

export function direct(text, expr) {
  const sp = spans(text, expr), mood = sp[0]?.mood || moodFor(expr);
  const tagged = /^\s*\[\w+\]/.test(text);
  return { mood, text: sp.map(s => s.text).join(' '), expr: expr ? MOODS[expr] || expr : tagged ? MOODS[mood] : expr };
}
export const plain = text => (text ? direct(text).text : '');

// Stable clip id for a speaker and a line.
export const clipId = (who, text) => hash(`${who}|${text}`).toString(36) + hash(`${text}|${who}#`).toString(36).slice(0, 3);

// Stock lines shared by interviews and haggling.
export const TACTICS = {
  reassure: ['[warm] Easy. Nobody is accusing you of anything yet.', '[nervous] All right. All right, go on.'],
  press: ['[stern] Look at me. Stop performing.', '[cold] I am looking at you.'],
  steady: ['Hold still while I zero the needles.', ''],
};
export const DODGES = [
  { t: 'Rephrase it more gently', need: ['heart', 2], ok: true, cost: 0, heat: -0.05, say: '[warm] Put another way, then. Take your time.' },
  { t: 'Insist on an answer', ok: true, cost: 0, heat: 0.18, say: '[stern] Answer the question.' },
  { t: 'Wait in silence', need: ['nerve', 3], ok: true, cost: 0, heat: 0.05, say: '…' },
  { t: 'Note the evasion and move on', ok: false, cost: 1, heat: -0.05 },
];
export const STOCK = { skip: '[cold] Thank you. Next question.', breaks: '[angry] That is enough. I am done with your questions.', rep: 'Nothing more here.' };
export const HAGGLE = { open: '[smug] That is the price, and not a cent less.', insulted: '[angry] You insult us both.', counter: '[doubt] I could come down a little.', poor: '[wry] You do not have that much.', final: '[stern] That is my final price.' };

// How the examiner delivers each kind of question.
export const ASK = { base: 'warm', animal: 'grave', social: 'stern', self: 'tense', bait: 'grave', trap: 'cold', probe: 'stern' };
export const asked = q => (/^\[/.test(q.text) ? q.text : `[${ASK[q.cat] || 'neutral'}] ${q.text}`);

// Every spoken string of an interview: [who, text, expr].
export function caseLines(c, asker = c.asker || 'deckard') {
  const who = c.voice || c.who, out = [];
  const me = t => t && /[a-z]/i.test(t) && out.push([asker, t]), them = (t, e) => t && /[a-z]/i.test(t) && out.push([who, t, e]);
  them(c.opener, c.rest || 'neutral'); if (c.stops) them(c.stops, 'stern');
  if (c.patience > 3) {
    them(c.calm || TACTICS.reassure[1], 'nervous'); them(c.pressed || TACTICS.press[1], 'cold'); them(c.breaks || STOCK.breaks, 'angry');
    for (const k in TACTICS) me(TACTICS[k][0]);
  } else me(TACTICS.steady[0]);
  for (const q of c.questions) {
    me(asked(q)); them(q.answer, q.expr);
    if (q.evade) {
      them(q.evade.text, q.evade.expr || 'wary');
      for (const d of q.evade.options || DODGES) { me(d.say); if (!d.ok) them(d.reply || STOCK.skip, 'cold'); }
    }
  }
  return out;
}

// What the narrator reads over a title card.
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
export const chapterCard = (n, title) => `[grave] Chapter ${n < 20 ? ONES[n] : 'twenty' + (n > 20 ? '-' + ONES[n - 20] : '')}. ${title.replace('St. ', 'Saint ').replace('3967-C', 'three nine six seven C')}.`;
export const cardLines = (title, sub, o = {}) => (o.say ? [].concat(o.say) : [title, sub].filter(Boolean));

// Voice packs: u32 header length, JSON { id: [offset, length, ms] }, then the MP3 clips.
export const packFor = n => `c${String(n).padStart(2, '0')}`;
export function parsePack(buf) {
  const n = new DataView(buf).getUint32(0, true);
  return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), buf, base: 4 + n };
}
