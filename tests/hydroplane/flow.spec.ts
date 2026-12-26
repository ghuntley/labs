import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Stock rolling starts for the first two verdicts. Try a brief Nitro press on
// the third car, without a test hook or a sustained hold.
export const run_showdown = actions(() => {
  const u = ui.current;
  const click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (u.busy || !u.ready) return ['Wait'];
  if (u.screen === 'title') {
    if (!u.reduced) return click(u.guide ? 'motion' : 'help');
    if (u.guide) return click('closeGuide');
    return click(u.showdown ? 'play' : 'showdown');
  }
  if (u.drive && u.driver === 'Mud-Tire SUV' && u.boost === 1) return click('boost');
  if (u.screen === 'paused') return click('resume');
  if (u.screen === 'result' && u.marks.includes('·')) return click('advance');
  return ['Wait'];
});
export const play_enters_showdown = eventually(() => ui.current.screen === 'hud' && ui.current.showdown && ui.current.ready).within(20, 'seconds');
export const reaches_the_water = eventually(() => ui.current.screen === 'hud' && ui.current.distance > 0).within(30, 'seconds');
export const watches_a_quiet_sink = eventually(() => ui.current.reduced && ui.current.stamp === '✗').within(45, 'seconds');
export const nitro_tap_spends_fuel = eventually(() => ui.current.driver === 'Mud-Tire SUV' &&
  ui.current.drive && ui.current.boost < 1 && !ui.current.held.includes('boost')).within(105, 'seconds');
export const lands_on_deck = eventually(() => ui.current.stamp === '✓').within(80, 'seconds');
export const both_verdicts_on_one_card = eventually(() => ui.current.marks.startsWith('✗✓') && ui.current.metres === 175).within(95, 'seconds');
export const complete_stock_gauntlet = eventually(() => /^[✓✗]{11}$/.test(ui.current.marks)).within(165, 'seconds');
