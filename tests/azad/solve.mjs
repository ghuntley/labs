// Proves the set pieces solvable.
import * as E from '../../games/azad/core/engine.js';
import { actions, solve } from '../../games/azad/js/solve.js';

export { actions, solve };
// Share of random-ish lines that succeed: a rough gauge of how forgiving a problem is.
export function ease(s, done, tries = 300) {
  let x = 12345, win = 0; const r = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < tries; i++) {
    const c = E.clone(s);
    for (let d = 0; d < 6 && !c.over && !done(c); d++) { const A = actions(c); if (!A.length) break; E.act(c, c.cur, A[Math.floor(r() * A.length)]); }
    if (done(c)) win++;
  }
  return win / tries;
}
