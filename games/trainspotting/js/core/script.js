// How chapters are declared.
import { parseLines } from './lines.js';
import { personOf } from './roster.js';

// cast: { id: anchor | [model, anchor, anim?, opts?] }
export function scene(o) {
  const cast = {};
  for (const id in o.cast || {}) {
    const c = o.cast[id];
    cast[id] = typeof c === 'string' ? { model: id, at: c, anim: 'idle' } : { model: c[0] || id, at: c[1], anim: c[2] || 'idle', ...(c[3] || {}) };
  }
  const me = o.me === undefined ? ['renton', 'start'] : typeof o.me === 'string' ? ['renton', o.me] : o.me;
  if (!o.id || !o.set || !o.run) throw new Error(`Scene ${o.id} needs id, set and run`);
  return { look: 'day', ...o, cast, me: { model: me[0], at: me[1] || 'start', anim: me[2] || 'idle', ...(me[3] || {}) } };
}

// games: { name: GameClass } for gameplay used only in this chapter.
export function chapter(o) {
  if (!o.id || !o.scenes?.length) throw new Error(`Chapter ${o.id} needs id and scenes`);
  return { games: {}, ...o, lines: parseLines(o.lines) };
}

export function modelsIn(sc) {
  return [...new Set([sc.me.model, ...Object.values(sc.cast).map(c => c.model), ...(sc.extra || [])])];
}
export { personOf };

// Grave moments are left undisturbed by the crew and its chatter.
const GRAVE = new Set(['overdose', 'withdrawal']);
// Chapters that close without a tally.
const MOURN = new Set(['relapse', 'overdose', 'withdrawal', 'funeral']);
export const isMourning = g => !!g?.sc && (MOURN.has(g.ch?.id) || isSolemn(g));
export const isSolemn = g => !!g?.sc && (g.sc.solemn ?? (GRAVE.has(g.ch?.id) || /^(grief|elegy)$/.test(g.musicName || '')));
