// Every spoken line in the game, grouped into the packs they are loaded in.
// One pack per chapter, plus a shared pack of lines heard during operations.
import { CHAPTERS, chapterLabel } from './story.js';
import { VOICES, SCRIPT, BARKS } from './script.js';

export { VOICES };
export const speaker = who => VOICES[who] || VOICES.narr;
export const linesOf = s => (s.t === 'b' ? SCRIPT[s.page] : null);

const HERO = { shaftoe: 'shaftoe', lawrence: 'lawrence', randy: 'randy', goto: 'goto', comstock: 'comstock', bischoff: 'bischoff', enoch: 'root' };
export const heroVoice = pov => HERO[pov] || '';

const GOAL = { field: 'resolve', drive: 'urgent', cipher: 'curious', haven: 'firm', tunnel: 'resolve', hunt: 'curious', task: 'think' };
const SOFT = new Set(['shout', 'fear', 'angry', 'grief', 'whisper', 'urgent', 'surprise', 'joy']);

// Speakers heard from elsewhere: over a telephone, in a letter or email, or calling from a distance.
const AWAY = { phone: [[24, 'avi'], [558, 'oldroot'], [559, 'oldroot'], [561, 'oldroot'], [562, 'doug'], [665, 'alan'], [667, 'alan']],
  far: [[32, 'goto'], [702, 'loeb']],
  letter: [[25, 'avi'], [26, 'avi'], [29, 'avi'], [46, 'avi'], [47, 'avi'], [76, 'avi'], [192, 'oldroot'], [236, 'oldroot'], [300, 'oldroot'], [313, 'oldroot'], [420, 'doug']] };
const away = new Map(Object.entries(AWAY).flatMap(([k, l]) => l.map(([p, w]) => [p + w, k])));
export const heardFrom = (page, who) => away.get(page + who) || '';

// [{ id, who, mood, text, kind }]
export function chapterCues(ch) {
  const out = [];
  const add = (id, who, mood, text, kind) => out.push({ id, who: who || 'narr', mood, text, kind });
  const first = ch.steps.find(s => s.t === 'b');
  const open = SCRIPT[first.page].find(l => !l[0])[1];
  add('title', '', ['grave', 'grief', 'sad', 'fear'].includes(open) ? 'grave' : 'proud', ch.id === 103 ? 'Appendix. Solitaire.' : ch.id === 0 ? 'Cryptonomicon. Prologue.' : `${chapterLabel(ch)}. ${ch.title}`, 'title');
  for (const s of ch.steps) {
    if (s.t === 'b') {
      const L = SCRIPT[s.page];
      L.forEach(([who, mood, text], k) => { add(`${s.i}.${k}`, who, mood, text, who ? 'line' : 'narr'); const via = who && heardFrom(s.page, who); if (via) out.at(-1).via = via; });
      const mood = L.find(l => !l[0])[1];
      for (const n of s.notes) add('n' + n.id, '', SOFT.has(mood) ? 'tense' : mood, n.text, 'note');
    } else if (s.t === 'q') add(`${s.i}`, '', 'curious', s.q, 'ask');
    else add(`${s.i}`, '', GOAL[s.mode] || 'firm', s.goal, 'goal');
  }
  return out;
}
export const barkCues = () => BARKS.map(([who, ev, mood, text], i) => ({ id: 'b' + i, who, ev, mood, text, kind: 'bark' }));
export const packCues = key => (key === 'barks' ? barkCues() : chapterCues(CHAPTERS[key]));

// Pick a line for an event, falling back to the narrator only where silence would be odd.
const FALLBACK = new Set(['win', 'lose']);
export function barkFor(who, ev, r = Math.random) {
  const all = barkCues();
  let c = all.filter(b => b.who === who && b.ev === ev);
  if (!c.length && ev.startsWith('dig.')) c = all.filter(b => b.ev === ev);
  if (!c.length && FALLBACK.has(ev)) c = all.filter(b => b.who === 'narr' && b.ev === ev);
  return c.length ? c[Math.floor(r() * c.length) % c.length] : null;
}
