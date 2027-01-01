import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: an autopilot plays each evening at triple speed.
export const sit_through_an_evening_and_another = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.screen === 'paused') return [u.clicks.resume || 'Wait'];
  if (u.menu) return [u.clicks.close || 'Wait'];
  if (u.screen === 'title') return [u.clicks.play || 'Wait'];
  if (u.screen === 'results') return [u.clicks.again || 'Wait'];
  return ['Wait'];
});
export const joins_a_live_table = eventually(() => ui.current.online).within(40, 'seconds');
export const picks_up_the_controller = eventually(() => ui.current.holding === 'pad' && ui.current.goals >= 1).within(45, 'seconds');
export const flies_through_rings = eventually(() => ui.current.rings >= 2).within(55, 'seconds');
export const sips_coffee = eventually(() => ui.current.sips >= 1).within(65, 'seconds');
export const catches_the_ball = eventually(() => ui.current.catches >= 2).within(75, 'seconds');
export const opens_the_drawer = eventually(() => ui.current.drawer).within(80, 'seconds');
export const evening_ends_with_results = eventually(() => ui.current.screen === 'results' && ui.current.final >= 800).within(90, 'seconds');
export const another_evening_starts_fresh = eventually(() => ui.current.runs >= 2 && ui.current.screen === 'play' && ui.current.goals < 8).within(105, 'seconds');
