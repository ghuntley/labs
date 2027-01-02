// A small vocabulary for writing quests.
// Lines are "speaker: text". A leading "~" marks a remote call; no speaker means narration.

export const lines = src => (Array.isArray(src) ? src : src.split('\n')).map(l => l.trim()).filter(Boolean).map(l => {
  const m = /^(@?)([a-z0-9_]+)(?:\[([a-z0-9]+)\])?: (.*)$/.exec(l);
  return m ? { who: m[2], text: m[4], call: !!m[1], pose: m[3] } : { who: 'narr', text: l };
});
const S = (k, o, x) => ({ k, ...o, ...x });

/** Conversation that starts at once. */
export const say = (src, x) => S('say', { lines: lines(src) }, x);
/** Walk to a character and talk. */
export const talk = (who, at, goal, src, x) => S('talk', { who, at, goal, lines: lines(src) }, x);
/** Reach a place. */
export const go = (at, goal, src, x) => S('go', { at, goal, lines: src ? lines(src) : [] }, x);
/** Interact with something. */
export const use = (at, goal, src, x) => S('use', { at, goal, lines: src ? lines(src) : [], verb: 'Examine' }, x);
/** Gather items scattered around places. */
export const get = (at, goal, item, src, x) => S('get', { at: [].concat(at), goal, item, lines: src ? lines(src) : [] }, x);
/** Defeat a group. foes: {type: n} or [{...}, {...}] for waves. */
export const fight = (at, goal, foes, src, x) => S('fight', { at, goal, waves: [].concat(foes), lines: src ? lines(src) : [] }, x);
/** Play an arcade or puzzle challenge. */
export const play = (game, at, goal, src, x) => S('play', { game, at, goal, lines: src ? lines(src) : [] }, x);
/** Answer questions. qs: [[prompt, right, wrong, wrong...], ...] */
export const quiz = (at, goal, qs, src, x) => S('quiz', { at, goal, qs, lines: src ? lines(src) : [] }, x);
/** Travel to another zone. */
export const travel = (to, goal, x) => S('travel', { to, goal, lines: [] }, x);
/** Free choice with no wrong answer; each option has its own reply. */
export const choose = (who, prompt, opts, x) => S('choose', { who, prompt, opts: opts.map(([t, r]) => ({ t, lines: lines(r) })), lines: [] }, x);

export const Q = (n, title, zone, o, steps) => ({ n, title, zone, act: n === 0 ? 0 : n < 17 ? 1 : n < 28 ? 2 : 3, ...o, steps });
