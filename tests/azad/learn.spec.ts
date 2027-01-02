import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: take every lesson aboard the Limiting Factor and win the trial.
export const take_the_lessons = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.busy) return ['Wait'];
  if (u.screen === 'title' && !u.seen.includes('learn')) return [c['m-continue'] || 'Wait'];
  if (u.screen === 'result') return [c['r-menu'] || 'Wait'];
  return ['Wait'];
});
export const lessons_begin = eventually(() => ui.current.lesson >= 0).within(25, 'seconds');
export const lessons_reach_the_elements = eventually(() => ui.current.lesson >= 18).within(80, 'seconds');
export const trial_is_won = eventually(() => ui.current.last === 'learn' && ui.current.won === '1').within(110, 'seconds');
