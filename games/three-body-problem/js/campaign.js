// The order of scenes, the choices a player has made, and the saved record.
import { CHAPTERS } from './story.js';

export { CHAPTERS };
export const PARTS = ['I · Silent Spring', 'II · Three Body', 'III · Sunset for Humanity'];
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
export const STANDING = { heart: 'Compassion', reason: 'Reason', doubt: 'Disillusion', shi: 'Da Shi' };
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

// ---------------------------------------------------------------- saved record. Mirrors services/realtime/three-body-problem.mjs.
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

// The most of each standing one playthrough can earn.
export const STANDING_MAX = {};
for (const b of CHOICES) {
  const top = {};
  for (const it of b.items) for (const s of it.set || []) { const m = /^([a-z_]+)\+(\d+)$/.exec(s); if (m) top[m[1]] = Math.max(top[m[1]] || 0, +m[2]); }
  for (const k in top) STANDING_MAX[k] = (STANDING_MAX[k] || 0) + top[k];
}

// ---------------------------------------------------------------- what standing is worth in play
export const PERKS = [
  { id: 'resolve', if: 'reason>=5', name: 'A trained mind', d: 'Instruments forgive a little more and you have longer to act.' },
  { id: 'kind', if: 'heart>=6', name: 'Patience with people', d: 'More time to choose your words.' },
  { id: 'anchor', if: 'heart>=10', name: 'Something to hold on to', d: 'Easier to catch what drifts past, and the Chaotic Era bites less.' },
  { id: 'company', if: 'shi>=3', name: 'Da Shi has your back', d: 'Knocks and strain hurt less.' },
  { id: 'cold', if: 'doubt>=3', name: 'Nothing left to lose', d: 'Steadier hands when it matters most.' },
];
export const perksOf = f => PERKS.filter(p => test(p.if, f));
export function verdict(f) {
  const h = f.heart || 0, r = f.reason || 0, d = f.doubt || 0;
  if (!h && !r && !d) return ['An observer', 'The sun goes down over Radar Peak. Whoever watched left no mark on the record.'];
  if (d >= 5 && d * 3 > h) return ['You looked for something better', 'Again and again you turned from people toward the sky. Whatever answers, it will not be kinder.'];
  if (h > r * 1.3) return ['You chose people', 'With the laws of physics failing, you kept stopping for the person in front of you. That is the part of us no sophon can lock away.'];
  if (r > h * 1.3) return ['You kept asking why', 'Every impossible sky was a problem to be solved. Science may be locked, but the habit of asking is not.'];
  return ['You held both', 'A clear head and an open hand. Bugs, perhaps. But bugs that look up and still look after one another.'];
}

// What particular decisions are worth when their moment comes. `k` scales how forgiving that moment is.
const FATE = (flag, scene, beat, k, text) => ({ if: flag, scene, beat, k, text });
export const FATES = [
  FATE('called_out', 'spring/cell', 'recall', 1.25, 'You called out to him once. His face comes back easily.'),
  FATE('look_down', 'spring/cell', 'recall', 0.9, 'You looked away that day. The faces are harder to hold.'),
  FATE('kept_book', 'spring/hut', 'hold', 1.2, 'You took the book gladly. Your hand is steady.'),
  FATE('wary_book', 'spring/hut', 'hold', 0.9, 'You never trusted this. Your hand hesitates.'),
  FATE('offered_copy', 'spring/hut', 'hold', 1.25, 'You offered before he asked. The words come easily.'),
  FATE('hesitate_copy', 'spring/hut', 'hold', 0.9, 'You had to be asked. The pen drags.'),
  FATE('refused_plain', 'redcoast2/monitor', 'tune', 1.2, 'A clear head in that cell. A clear head at the receiver.'),
  FATE('refused_father', 'spring/cell', 'recall', 1.25, 'You thought of your father. He is close now.'),
  FATE('chose_refuge', 'redcoast2/monitor', 'tune', 1.2, 'This place is your refuge. The work steadies you.'),
  FATE('chose_exile', 'redcoast6/nightshift', 'tune', 1.25, 'You left the world behind long ago. You listen harder than anyone.'),
  FATE('asked_yang', 'redcoast3/archive', 'link', 1.3, 'Yang remembers that you asked. He guides you through it.'),
  FATE('snubbed_shi', 'dashi/moat', 'link', 0.9, 'Da Shi remembers being brushed off. He makes you work for it.'),
  FATE('humoured_shi', 'dashi/moat', 'link', 1.3, 'Da Shi liked your nerve. He lays it all out.'),
  FATE('defied_shi', 'pool/flat', 'pool', 1.25, 'You came to prove something. A steadier cue.'),
  FATE('for_dong', 'shooter/night', 'hold', 1.25, 'You are doing this for Yang Dong. Breathe.'),
  FATE('pressed_ding', 'protons/midnight', 'link', 1.3, 'You pressed Ding once before. He skips the pleasantries.'),
  FATE('pressed_shen', 'kingwen/waste', 'trek', 1.15, 'You pushed Shen for answers. You came prepared.'),
  FATE('accused_shen', 'kingwen/waste', 'trek', 0.92, 'You came in angry. The cold finds you sooner.'),
  FATE('trusted_wen', 'kingwen/hall', 'link', 1.3, 'You walked beside him in hope. You know his figures.'),
  FATE('shared_ye', 'flicker/miyunlab', 'morse', 1.2, 'You spoke with her as a scientist. Your mind is on the numbers.'),
  FATE('warned_sha', 'mozi/summit', 'track', 1.15, 'You warned Sha off. Your conscience is quiet and your eye is steady.'),
  FATE('told_sha', 'flicker/planetarium', 'morse', 1.2, 'You said it aloud once. Reading it again is easier.'),
  FATE('toasted_shi', 'dashi/moat', 'link', 1.25, 'You drank to his rule. Now you see how it works.'),
  FATE('argued_shi', 'mozi/summit', 'hold', 0.9, 'You insisted nothing could do this. It shakes you.'),
  FATE('chose_truth', 'redcoast3/archive', 'link', 1.3, 'You asked for the truth. The primer falls into place.'),
  FATE('thanked_yang', 'redcoast5/transmit', 'track', 1.15, 'Yang trusts you. Nobody watches your hands.'),
  FATE('sat_quiet', 'copernicus/trisolar', 'hold', 1.2, 'You sat with her in silence. You can bear witness to this.'),
  FATE('asked_model', 'newton/qin1', 'orbit', 1.35, "Wei Cheng's model is in your head. The fit comes easily."),
  FATE('consoled_wei', 'newton/qin1', 'orbit', 1.25, 'Wei Cheng trusted you with his model. The fit comes more easily.'),
  FATE('objected_qin', 'newton/qin1', 'recall', 1.2, 'You stood your ground before. You keep your nerve now.'),
  FATE('silent_qin', 'newton/qin1', 'orbit', 1.2, "It's only a game. You tune the model without a tremor."),
  FATE('terse_cover', 'rebellion/standoff', 'act', 1.2, 'Your cover held. Da Shi had time to prepare.'),
  FATE('zeal_cover', 'rebellion/standoff', 'act', 0.9, 'You played the believer a little too well. Da Shi hesitated.'),
  FATE('paid_einstein', 'pendulum/monument', 'orbit', 1.25, 'Einstein remembers the coin. He points the way.'),
  FATE('asked_moon', 'pendulum/launch', 'track', 1.2, 'You have been watching that sky. The fleet is easy to follow.'),
  FATE('stayed_calm', 'rebellion/standoff', 'act', 1.25, 'You kept your cover to the end. Da Shi has his opening.'),
  FATE('asked_why', 'rebellion/standoff', 'act', 0.9, 'Your question put the guards on edge. Less time.'),
  FATE('for_father', 'ruins/ruins', 'hold', 1.15, 'She did it for her father. She will stand for him once more.'),
  FATE('for_forest', 'ruins/ruins', 'hold', 1.15, 'The forest has grown back. That gives her strength.'),
  FATE('no_hesitation', 'ruins/ruins', 'hold', 0.9, 'There was nothing left in her then. There is little now.'),
  FATE('gentle_bluff', 'rebellion/standoff', 'act', 1.3, 'The soft voice worked. She looks away longer.'),
  FATE('cocky_bluff', 'rebellion/standoff', 'act', 1.15, 'Swagger buys you a moment.'),
  FATE('thanked_shi', 'bugs/highway', 'drive', 1.25, 'Wang once told Da Shi he was right. Da Shi means to be right again.'),
  FATE('scolded_shi', 'bugs/highway', 'drive', 1.15, 'Wang scolded him for taking risks. Da Shi takes a few less.'),
  FATE('spared_thought', 'ruins/ruins', 'hold', 1.2, 'She thought of Yang at the end. She thinks of him now.'),
  FATE('no_feeling', 'ruins/ruins', 'hold', 0.92, 'She felt nothing at that cliff. The memory weighs on her now.'),
  FATE('kind_answer', 'evans/loess', 'track', 1.2, 'Feng taught her to look gently. The swallows settle.'),
  FATE('true_answer', 'evans/loess', 'track', 1.15, 'She has a patient, exact eye.'),
  FATE('last_doubt', 'ruins/ruins', 'hold', 0.92, 'She let the last doubt go long ago. Nothing holds her up but will.'),
  FATE('took_hand', 'guzheng/canal', 'track', 1.1, 'It began with a handshake among the stumps. Watch how it ends.'),
  FATE('warned_evans', 'guzheng/canal', 'track', 1.15, 'Evans was told there was no way back. Watch how it ends.'),
  FATE('pressed_on', 'guzheng/briefing', 'link', 1.3, 'You pressed Ding for the whole truth. The plan is clear.'),
  FATE('let_go', 'guzheng/briefing', 'link', 1.1, 'A night off cleared your head.'),
  FATE('asked_innocent', 'guzheng/canal', 'track', 0.9, 'You asked who else was aboard. It is hard to watch.'),
  FATE('agreed_plan', 'guzheng/canal', 'zither', 1.25, 'You vouched for Flying Blade. You know its tension.'),
  FATE('for_earth', 'sophon/collider', 'fly', 0.92, 'One listener tried to spare this world. The sophon wavers.'),
  FATE('for_meaning', 'sophon/etch', 'fly', 1.15, 'On Trisolaris every life serves a purpose. The etching runs true.'),
  FATE('toasted_bugs', 'ruins/ruins', 'hold', 1.15, 'Somewhere, three men drank to survival. Hold on.'),
  FATE('back_to_work', 'ruins/ruins', 'hold', 1.15, 'Somewhere, the work goes on. Hold on.'),
];
export const fatesOf = (f, scene) => FATES.filter(x => (!scene || x.scene === scene) && test(x.if, f));
