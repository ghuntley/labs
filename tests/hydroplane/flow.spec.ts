import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Stock rolling starts, no test hooks: the wing stack scrubs too much speed
// for 175 m. The much faster crimson hypercar can skim it even off throttle.
export const run_showdown = actions(() => {
  const u = ui.current;
  const click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (u.busy) return ['Wait'];
  if (u.screen === 'title') return click(u.showdown ? 'play' : 'showdown');
  if (u.screen === 'paused') return click('resume');
  if (u.screen === 'result' && u.marks.includes('·')) return click('advance');
  return ['Wait'];
});
export const play_enters_showdown = eventually(() => ui.current.screen === 'hud' && ui.current.showdown && ui.current.ready).within(20, 'seconds');
export const reaches_the_water = eventually(() => ui.current.screen === 'hud' && ui.current.distance > 0).within(30, 'seconds');
export const watches_a_sink = eventually(() => ui.current.stamp === '✗').within(45, 'seconds');
export const lands_on_deck = eventually(() => ui.current.stamp === '✓').within(80, 'seconds');
export const both_verdicts_on_one_card = eventually(() => ui.current.marks.startsWith('✗✓') && ui.current.metres === 175).within(95, 'seconds');
export const complete_stock_gauntlet = eventually(() => /^[✓✗]{11}$/.test(ui.current.marks)).within(165, 'seconds');
