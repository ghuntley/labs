import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: a shortened, autopiloted migration through the last two habitats.
export const migrate_and_go_again = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [u.clicks.play || 'Wait'];
  if (u.screen === 'molt') return [u.clicks.molt || 'Wait'];
  if (u.screen === 'paused') return [u.clicks.resume || 'Wait'];
  if (u.screen === 'over') return [u.runs < 2 ? u.clicks.again || 'Wait' : 'Wait'];
  return ['Wait'];
});
export const joins_the_live_colony = eventually(() => ui.current.live).within(30, 'seconds');
export const gathers_food = eventually(() => ui.current.screen === 'play' && ui.current.score > 0).within(40, 'seconds');
export const molts_between_habitats = eventually(() => ui.current.screen === 'molt' || ui.current.stage === 3).within(60, 'seconds');
export const reaches_the_reef = eventually(() => ui.current.stage === 3 && ui.current.screen === 'play').within(75, 'seconds');
export const wins_the_migration = eventually(() => ui.current.screen === 'over' && ui.current.result === 'won' && ui.current.final > 0).within(100, 'seconds');
export const second_run_starts_fresh = eventually(() => ui.current.runs >= 2 && ui.current.screen === 'play' && ui.current.stage === 2).within(115, 'seconds');
