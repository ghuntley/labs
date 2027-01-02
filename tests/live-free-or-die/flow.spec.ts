import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: sort the night's streaks, track the anomaly, carry on to the
// President's call, then pause and choose the woods from the chapter list.
export const skywatch_anomaly_call_and_woods = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(c.woods || c.chapter)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return [or(c.rgo)];
  if (u.scene === 2) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_shared_system = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const streaks_are_sorted = eventually(() => ui.current.scene === 0 && ui.current.mode === 'sort' && ui.current.side).within(40, 'seconds');
export const first_mission_is_won = eventually(() => ui.current.result && ui.current.won && ui.current.scene === 0 && ui.current.final >= 1000).within(70, 'seconds');
export const the_anomaly_is_tracked = eventually(() => ui.current.scene === 1 && ui.current.mode === 'track').within(85, 'seconds');
export const firewood_chosen_from_chapters_is_cut = eventually(() => ui.current.scene === 5 && ui.current.mode === 'chop' && ui.current.progress > 0).within(115, 'seconds');
