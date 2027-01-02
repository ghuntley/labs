// Overrides and additions to MOVES in core/ids.js: { name: { dur, loop, hold, upper, hits, travel } }. Pure data.
// The procedural animator lands every contact exactly on the default timing, so the table mirrors it.
import { MOVES } from '../core/ids.js';

export const MOVE_INFO = Object.fromEntries(Object.entries(MOVES).map(([n, m]) => [n, { ...m, hits: [...m.hits] }]));
