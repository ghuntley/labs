import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: short waves and an autopilot that bows out in 1940.
export const fly_through_an_era_and_again = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [u.clicks.play || 'Wait'];
  if (u.screen === 'paused') return [u.clicks.resume || 'Wait'];
  if (u.screen === 'over') return [u.clicks.again || 'Wait'];
  return ['Wait'];
});
export const joins_live_sky = eventually(() => ui.current.live).within(20, 'seconds');
export const scores_in_1910 = eventually(() => ui.current.era === 1910 && ui.current.kills > 0 && ui.current.score >= 100).within(30, 'seconds');
export const mothership_arrives = eventually(() => ui.current.phase === 'boss' || ui.current.phase === 'warning').within(45, 'seconds');
export const warps_to_1940 = eventually(() => ui.current.era === 1940 && ui.current.screen === 'play').within(90, 'seconds');
export const run_ends_with_results = eventually(() => ui.current.screen === 'over' && ui.current.lives === 0 && ui.current.final >= 5000).within(105, 'seconds');
export const flying_again_starts_fresh = eventually(() => ui.current.runs >= 2 && ui.current.screen === 'play' && ui.current.era === 1910 && ui.current.lives === 1).within(115, 'seconds');
