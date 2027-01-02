// Shared set pieces. Every one is `async (g, spec) => result`. See README.md for all options.
// Common spec: { text (goal), hint, easy, noFail, fail }.
// Common result: { won, grade 0..1, ...extra }. Most games forgive failure unless `strict`, `lives`
// or `noFail` is set; a lost game calls g.fail(reason), or resolves { won: false } with `noFail`.
import { timing, balance, effort, toss, catchGame, fiddle, rhythm } from './small.js';
import { search, inspect, deduce, bluff, knack } from './sleuth.js';
import { dodge, scuffle, sneak, haul } from './action.js';
import { drive, ride, push } from './drive.js';
import { craps, blackjack } from './tables.js';

export { knack };
export const GAMES = { timing, balance, effort, search, inspect, deduce, bluff, drive, ride, push, dodge, scuffle, sneak, toss, catch: catchGame, haul, rhythm, craps, blackjack, fiddle };
