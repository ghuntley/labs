// The order of scenes, the choices a player has made, and the saved record.
import { CHAPTERS } from './story.js';

export { CHAPTERS };
export const PARTS = ['Prelude', 'I · Unknowns', 'II · Escapee', 'III · Five Five Five Five Five'];
export const SCENES = CHAPTERS.flatMap((c, ci) => c.scenes.map((s, si) => Object.assign(s, { ci, si, ch: c })));
SCENES.forEach((s, i) => { s.i = i; s.key = `${s.ch.id}/${s.id}`; });
export const sceneById = id => SCENES.find(s => s.key === id || s.id === id);

export function walk(beats, f) { for (const b of beats) { f(b); for (const it of b.items || []) walk(it.beats, f); } }
export const CHOICES = [];
export const CARDS = [];
for (const s of SCENES) {
  s.choices = []; s.cards = [];
  walk(s.beats, b => {
    if (b.k === 'choice') { b.n = CHOICES.length; b.scene = s.i; CHOICES.push(b); s.choices.push(b); }
    if (b.card) { b.n = CARDS.length; b.scene = s.i; CARDS.push(b); s.cards.push(b); }
  });
}

// ---------------------------------------------------------------- consequences
export const STANDING = { heart: 'Compassion', duty: 'Duty', sun: 'Sunshine', mahlo: 'Mahlo', lee: 'Simon Lee', ives: 'Geoff Ives', oli: 'Oli Morgan', adam: 'Adam & Marie', hix: 'Ed Hix' };
export const chosen = (picks, n) => { const c = picks.charCodeAt(n) - 49; return c >= 0 && c < 8 ? c : -1; };
export const withPick = (picks, n, i) => { const p = picks.padEnd(CHOICES.length, '0').slice(0, CHOICES.length); return p.slice(0, n) + (i + 1) + p.slice(n + 1); };

// Flags in force at scene `upto`. Choices made later in the story are ignored, so replaying rewinds them.
export function flagsAt(picks, upto = Infinity) {
  const f = {};
  for (const b of CHOICES) {
    if (b.scene >= upto) break;
    const it = b.items[chosen(picks, b.n)];
    if (it?.set) applySet(f, it.set);
  }
  return f;
}
export function applySet(f, set) {
  for (const s of set) {
    const m = /^([a-z_]+)([+-]\d+)?$/.exec(s); if (!m) continue;
    f[m[1]] = m[2] ? (f[m[1]] || 0) + +m[2] : 1;
  }
  return f;
}
export function test(cond, f) {
  if (!cond) return true;
  return cond.split(',').every(c => {
    const m = /^(!?)([a-z_]+)(?:(>=|<=|>|<)(-?\d+))?$/.exec(c.trim()); if (!m) return false;
    const v = f[m[2]] || 0, n = +m[4];
    const r = !m[3] ? v > 0 : m[3] === '>=' ? v >= n : m[3] === '<=' ? v <= n : m[3] === '>' ? v > n : v < n;
    return m[1] ? !r : r;
  });
}
// How many later moments remember a choice.
export function echoes(b, i) {
  const names = (b.items[i]?.set || []).map(s => s.replace(/[+-]\d+$/, '')); let n = 0;
  if (!names.length) return 0;
  const uses = c => c && names.some(k => new RegExp(`(^|[!,])${k}($|[<>,])`).test(c));
  for (const s of SCENES) if (s.i >= b.scene) walk(s.beats, x => { if (uses(x.if)) n++; for (const it of x.items || []) if (uses(it.if)) n++; });
  for (const x of FATES) if (uses(x.if) && sceneById(x.scene).i >= b.scene) n++;
  return n;
}

// ---------------------------------------------------------------- saved record. Mirrors services/realtime/antimemetics.mjs.
export const LIMITS = { at: 127, beat: 255, best: 50_000, total: 10_000_000, kept: 1_000_000, started: 1 };
export const MAX_PICKS = 96;
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, beat: 0, best: 0, total: 0, kept: 0, started: 0, done: [0, 0, 0], picks: '' });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 8 &&
  Object.entries(LIMITS).every(([k, max]) => Object.prototype.hasOwnProperty.call(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 3 && d.done.every(v => int(v, 2 ** 30 - 1)) &&
  typeof d.picks === 'string' && d.picks.length <= MAX_PICKS && /^[0-8]*$/.test(d.picks);

export const isDone = (d, i) => i < 90 && !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterDone = (d, c) => c.scenes.filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
export const hasProgress = d => !!d.started || countDone(d) > 0;
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));

export const checkpoint = (d, at, beat, picks) => ({ ...d, at: cap('at', at), beat: cap('beat', beat), started: 1, picks: picks.slice(0, MAX_PICKS) });
export function record(d, i, score, kept, picks) {
  const done = d.done.slice();
  if (i < 90) done[Math.floor(i / 30)] |= 1 << (i % 30);
  const last = i + 1 >= SCENES.length;
  return { at: last ? i : i + 1, beat: 0, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score), kept: cap('kept', d.kept + kept), started: 1, done, picks: picks.slice(0, MAX_PICKS) };
}
export const describe = d => `${countDone(d)}/${SCENES.length} scenes · ${SCENES[resumeAt(d)].ch.title}`;

// ---------------------------------------------------------------- what standing is worth in play
export const PERKS = [
  { id: 'trust', if: 'sun>=2', name: 'Sunshine trusts you', d: 'Its light leads faster and you find your way sooner.' },
  { id: 'wary', if: 'sun<0', name: 'Sunshine is wary', d: 'Its light hangs back.', bad: true },
  { id: 'funded', if: 'mahlo>=3', name: 'Mahlo backs the Division', d: 'Mnestics last longer and there is always a spare dose.' },
  { id: 'anchor', if: 'adam>=3', name: 'Something to hold on to', d: 'Memories fade more slowly and are easier to catch.' },
  { id: 'resolve', if: 'duty>=5', name: 'Duty first', d: 'More time to act and steadier hands under pressure.' },
  { id: 'kind', if: 'heart>=6', name: 'People first', d: 'More time to choose your words.' },
  { id: 'company', if: 'company>=2', name: 'The Division is with you', d: 'Blows hurt less and chasers start further back.' },
];
export function perksOf(f) {
  const g = { ...f, company: ['lee', 'ives', 'oli', 'hix'].filter(k => f[k] > 0).length };
  return PERKS.filter(p => test(p.if, g));
}
export function verdict(f) {
  const h = f.heart || 0, d = f.duty || 0;
  if (!h && !d) return ['Somebody remembers', 'The file is closed. Whoever opened it left no mark on it at all.'];
  if (h > d * 1.3) return ['You chose people', 'Again and again, with the world ending, you stopped for the person in front of you. That is what the Division was for, in the end.'];
  if (d > h * 1.3) return ['You chose the work', 'You made the hard calls and carried them alone. Nobody will thank you. That was always the arrangement.'];
  return ['You held both', 'Mercy when there was room for it, duty when there was not. The Division could not have asked for more.'];
}

// What particular decisions are worth when their moment comes. `k` scales how forgiving that moment is.
const FATE = (flag, scene, beat, k, text) => ({ if: flag, scene, beat, k, text });
export const FATES = [
  FATE('mocked_levene', 'induction/office', 'act', 1.3, 'Levene is still smarting. You have longer to act.'),
  FATE('asked_levene', 'induction/office', 'act', 1.3, 'Your question rattled Levene. You have longer to act.'),
  FATE('shook', 'intro/lab', 'act', 0.85, 'Gage has had a taste of you. Less time to swing.'),
  FATE('wary', 'intro/lab', 'act', 1.25, 'You never trusted Gage. More time to swing.'),
  FATE('wrote_it', 'intro/lab', 'act', 0.9, 'Writing it down cost you a moment.'),
  FATE('sunlight', 'unforgettable/founding', 'find', 1.5, 'Hilton is at ease. His mnestics last longer.'),
  FATE('drew', 'unforgettable/escapee', 'shoot', 1.35, 'Your gun was already drawn. Easier to aim.'),
  FATE('note_war', 'immemorial/rider', 'act', 1.3, 'Oli wrote that a war was coming. You were ready.'),
  FATE('hush', 'immemorial/rider', 'act', 1.2, 'The rider is still guessing. More time to throw.'),
  FATE('bold_oli', 'immemorial/rider', 'hold', 1.25, "Oli's nerve hasn't left her. Easier to keep going."),
  FATE('joked', 'where/basement', 'hold', 1.25, 'The joke steadied you both. A firmer grip.'),
  FATE('selfless', 'where/stairs', 'fight', 1.25, 'She fights harder for someone who offered to stay behind.'),
  FATE('hunt', 'green/inside', 'link', 1.4, "Ives's digging left threads to follow."),
  FATE('defied', 'green/inside', 'hold', 1.3, 'You refused to give up. The thought holds.'),
  FATE('pitied', 'green/inside', 'hold', 1.2, 'You were gentle with her. Something of that survives.'),
  FATE('backup', 'green/exit601', 'flee', 1.3, 'Lee was watching the door. You get a head start.'),
  FATE('asked_raise', 'lastday/freight', 'hold', 1.25, 'Mahlo funded better training. Your mind holds together.'),
  FATE('mercy', 'ojai/house', 'hold', 1.3, 'Red let his guard down. The spiral comes easier.'),
  FATE('gloat', 'ojai/house', 'hold', 0.85, 'Your gloating put Red on guard.'),
  FATE('doubt', 'hatered/stage', 'flee', 1.4, 'You knew something was wrong. A head start.'),
  FATE('thanked', 'unthinkable/road', 'flee', 1.3, 'Sunshine pulls you clear. A head start.'),
  FATE('spurned', 'unthinkable/road', 'flee', 0.85, 'Sunshine hangs back. Less of a head start.'),
  FATE('raised', 'u3125/edge', 'act', 1.3, 'The gun was already up. More time to fire.'),
  FATE('forgave_sun', 'u3125/edge', 'act', 1.3, 'Sunshine throws everything it has at Red.'),
  FATE('blank_cheque', 'wild/limo', 'drive', 1.3, 'Hix had this car armoured. Crashes hurt less.'),
  FATE('evacuated', 'wild/limo', 'drive', 1.2, 'Your people cleared part of the road.'),
  FATE('vow', 'tombstone/north', 'hold', 1.3, 'Your vow on the recording keeps you walking.'),
  FATE('saved', 'tombstone/north', 'hold', 1.3, 'She saved your life. That thought holds.'),
  FATE('grieve_later', 'tombstone/north', 'hold', 0.85, 'The grief you put off catches up with you.'),
  FATE('best', 'tombstone/ascent', 'fly', 1.15, 'Somebody has to be the best. She flies truer.'),
  FATE('stubborn', 'tombstone/ascent', 'fly', 1.15, "Adam's stubbornness burns in her."),
  FATE('for_her', 'tombstone/ascent', 'fly', 1.3, 'Adam held on to her. The light comes easily.'),
  FATE('for_all', 'tombstone/ascent', 'fly', 1.3, 'Adam held on to everyone. The light comes easily.'),
  FATE('carry_me', 'tombstone/ascent', 'fly', 1.2, 'She carries a little of Adam with her.'),
  FATE('composed', 'induction/office', 'hold', 1.25, 'You kept your head. Easier to stay still.'),
  FATE('objected', 'induction/office', 'hold', 0.9, 'Levene is watching your hands. Harder to stay still.'),
  FATE('excused', 'intro/canteen', 'flee', 1.3, 'You were already edging away. A head start.'),
  FATE('confronted', 'intro/canteen', 'flee', 0.85, 'Gage liked being challenged. He is right behind you.'),
  FATE('offered', 'immemorial/rider', 'act', 0.9, "You drew the rider's attention. Less time to throw."),
  FATE('fight_on', 'immemorial/rider', 'hold', 1.15, 'You refuse to let her go.'),
  FATE('trust_self', 'immemorial/rider', 'hold', 1.35, "Oli's own words reach her. Keep going."),
  FATE('win_war', 'lastday/freight', 'hold', 1.25, 'You swore to win this war. Your mind holds.'),
  FATE('kept_plan', 'green/exit601', 'act', 1.25, 'The plan is clear in your head. More time to react.'),
  FATE('lied_lee', 'green/exit601', 'flee', 1.3, 'Your lie bought a moment. A head start.'),
  FATE('every_name', 'tombstone/ascent', 'fly', 1.15, 'She remembers every one of them. Their light answers.'),
  FATE('checked_on', 'hatered/stage', 'flee', 1.25, 'You saw how ill Lourenço looked. You move first.'),
  FATE('brushed_off', 'hatered/stage', 'flee', 0.9, 'You brushed the warning off. The crowd is closer.'),
  FATE('one_more', 'hatered/stage', 'rhythm', 1.3, 'One more show, played properly. The music comes easily.'),
  FATE('asked_out', 'blood/trek', 'sneak', 1.25, 'Sunshine showed you what is out there. More warning.'),
  FATE('understood', 'tombstone/north', 'hold', 1.3, 'She told you more than she should have. You know this trick.'),
  FATE('called_lie', 'u3125/edge', 'act', 0.9, 'Arguing cost you a moment.'),
  FATE('kept_moving', 'tombstone/north', 'hold', 0.9, 'The grief you walked away from is still there.'),
  FATE('theorem', 'wild/germ', 'hold', 1.25, 'Hix has spent years on impossible problems. The link holds.'),
  FATE('refused', 'wild/germ', 'fight', 1.25, 'Hix is still furious about that meeting.'),
  FATE('took_time', 'wild/limo', 'drive', 1.2, 'That moment to think paid off. You drive more carefully.'),
  FATE('fetch_it', 'tombstone/ascent', 'fly', 1.1, 'Adam would have fetched it himself. She knows it.'),
  FATE('told_me', 'tombstone/ascent', 'fly', 0.9, 'She carries the weight of what she kept from him.'),
  FATE('kept_word', 'tombstone/ascent', 'fly', 1.25, 'A promise kept, on a technicality. She flies lighter.'),
  FATE('sang', 'tombstone/ascent', 'fly', 1.15, 'She remembers that she used to sing.'),
  FATE('owed_bach', 'tombstone/ascent', 'fly', 1.25, 'Bach, still owed. The light keeps time.'),
  FATE('played_for', 'tombstone/ascent', 'fly', 1.25, 'Every night of Mendelssohn was for her.'),
];
export const fatesOf = (f, scene) => FATES.filter(x => (!scene || x.scene === scene) && test(x.if, f));
