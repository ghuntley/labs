import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?demo=12: a classic run, a retry, then a live race to the finish.
let stage = 0;
export const play_classic_then_race = actions(() => {
  const u = ui.current, c = u.clicks;
  if (u.screen === 'title') return [(stage < 2 ? c.play : c.race) || 'Wait'];
  if (u.screen === 'play') return [{ PressKey: { code: 32 } }, { PressKey: { code: 83 } }, 'Wait', 'Wait', 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.screen === 'result') {
    if (u.mode === 'classic' && stage === 0) { if (c.again) stage = 1; return [c.again || 'Wait']; }
    if (stage === 1) { if (u.run < 2) return [c.again || 'Wait']; stage = 2; }
    return [c.home || 'Wait'];
  }
  return ['Wait'];
});

export const classic_run_starts = eventually(() => ui.current.screen === 'play' && ui.current.mode === 'classic').within(30, 'seconds');
export const swooping_scores_points = eventually(() => ui.current.score > 0).within(50, 'seconds');
export const classic_run_reaches_results = eventually(() => ui.current.screen === 'result').within(60, 'seconds');
export const live_race_joins_the_flock = eventually(() => ui.current.mode === 'race' && ui.current.live >= 1 && ui.current.rows.length >= 4).within(100, 'seconds');
export const race_reaches_standings = eventually(() => ui.current.screen === 'result' && ui.current.mode === 'race' && ui.current.final >= 4).within(115, 'seconds');
