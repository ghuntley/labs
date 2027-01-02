// Unfinished games kept on this device, so a board can be picked up mid-turn.
import * as A from './azad.js';
import * as X from './tactics.js';
import { GAMES } from './games/index.js';
import { SCENARIOS } from './scenarios.js';

export const RESUME_V = 1;
const obj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

/** JSON-safe copy that keeps Sets. */
export const freeze = v => JSON.parse(JSON.stringify(v, (_, x) => (x instanceof Set ? { $set: [...x] } : x)));
export const thaw = v => JSON.parse(JSON.stringify(v), (_, x) => (obj(x) && Array.isArray(x.$set) ? new Set(x.$set) : x));

export function freezeGame(kind, s, extra = {}) {
  const { def, ev, ...rest } = s;
  return { v: RESUME_V, kind, s: freeze(rest), ...extra };
}

/** The live state inside a frozen game, or null when it cannot be trusted. */
export function thawGame(f, kind, id) {
  try {
    if (!obj(f) || f.v !== RESUME_V || f.kind !== kind || !obj(f.s)) return null;
    const s = thaw(f.s); s.ev = [];
    if (s.over) return null;
    if (kind === 'azad') {
      if (!int(s.R, 2, 12) || !A.BOARDS[s.board] || !Array.isArray(s.pl) || !int(s.pl.length, 2, A.MAXP) || !int(s.turn, 0, s.pl.length - 1) || !int(s.round, 1, s.rounds)) return null;
      const n = A.geo(s.R).n;
      if (![s.t, s.own, s.burn].every(a => Array.isArray(a) && a.length === n) || !Array.isArray(s.pc) || !Array.isArray(s.traps)) return null;
      if (!s.pc.every(p => int(p.c, 0, n - 1) && int(p.o, 0, s.pl.length - 1) && A.PIECES[p.k])) return null;
      A.scores(s); A.canMove(s, s.turn);
      return s;
    }
    if (kind === 'tac') {
      const def = SCENARIOS[id];
      if (!def || s.id !== def.id || s.R !== (def.R || 6) || !Array.isArray(s.t) || s.t.length !== A.geo(s.R).n || !Array.isArray(s.u) || !Array.isArray(s.items) || !Array.isArray(s.marks)) return null;
      if (!s.u.every(u => X.UNITS[u.kind] && int(u.c, 0, s.t.length - 1) && obj(u.cd))) return null;
      s.def = def; s.goal = def.goal; X.objective(s);
      return s;
    }
    if (kind === 'game') {
      const G = GAMES[id];
      if (!G || !int(s.n, 2, 6) || !int(s.turn, 0, s.n - 1)) return null;
      G.status(s); G.legal(s); if (G.view === 'table') G.table(s); else G.board(s);
      return s;
    }
  } catch { /* a stale or damaged save starts the game afresh */ }
  return null;
}

/** Where in the story this device last stood, if that is further along the same path as the checkpoint. */
export function bookmark(d, mark, chapters) {
  if (!obj(mark) || mark.base !== `${d.ch}:${d.beat}` || mark.ch !== d.ch || !int(mark.beat, d.beat, 255) || !chapters[mark.ch] || mark.beat >= chapters[mark.ch].beats.length) return null;
  return mark;
}
