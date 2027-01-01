import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Pick a racer, join a live race, then let the
// autopilot finish a shortened solo race and go again.
export const join_race_finish_and_retry = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog === 'd-pause') return [(u.mode === 'live' ? c.quit : c.resume) || 'Wait'];
  if (u.dialog) return [(u.chosen === 0 ? u.skin : u.close) || 'Wait'];
  if (u.screen === 'title') return [(u.chosen === 0 ? c.garage : u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'over') return [u.tally === u.final ? c.again || 'Wait' : 'Wait'];
  if (u.screen === 'play' && u.mode === 'live' && u.joined) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const picks_another_racer = eventually(() => ui.current.chosen === 1).within(15, 'seconds');
export const joins_a_live_race = eventually(() => ui.current.mode === 'live' && ui.current.net === 'live' && ui.current.netText.startsWith('LIVE')).within(30, 'seconds');
export const solo_race_starts = eventually(() => ui.current.screen === 'play' && ui.current.mode === 'solo' && ui.current.time > 0).within(40, 'seconds');
export const sends_earn_glory = eventually(() => ui.current.mode === 'solo' && ui.current.sends >= 2 && ui.current.score > 300).within(50, 'seconds');
export const crosses_into_the_next_leg = eventually(() => ui.current.mode === 'solo' && ui.current.leg >= 1 && ui.current.perks >= 1).within(65, 'seconds');
export const reaches_the_final_leg = eventually(() => ui.current.mode === 'solo' && ui.current.leg === 3).within(80, 'seconds');
export const race_ends_with_results = eventually(() => ui.current.screen === 'over' && ui.current.state === 'done' && ui.current.final > 5000 && ui.current.best === ui.current.final).within(100, 'seconds');
export const going_again_starts_fresh = eventually(() => ui.current.races >= 1 && ui.current.screen === 'play' && ui.current.mode === 'solo' && ui.current.leg === 0 && ui.current.score < 1000).within(112, 'seconds');
