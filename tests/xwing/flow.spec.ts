import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: join the live squadron, pause and leave; then fly solo,
// win the first battle, jump to the second and win that too.
export const join_leave_and_win_twice = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.runs === 1) return [u.net.startsWith('Live') && c.pause ? c.pause : 'Wait'];
  if (u.debrief && u.stage === 0) return [c.dgo || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_squadron = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const solo_flight_has_wingmen = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.net === 'Solo' && ui.current.mates === 2).within(45, 'seconds');
export const first_battle_is_won = eventually(() => ui.current.debrief && ui.current.won && ui.current.stage === 0 && ui.current.final >= 2000 && ui.current.kills > 0).within(75, 'seconds');
export const jumps_to_the_second_battle = eventually(() => ui.current.stage === 1 && ui.current.sector.startsWith('The Shattered Halo') && !ui.current.debrief).within(95, 'seconds');
export const second_battle_is_won = eventually(() => ui.current.debrief && ui.current.won && ui.current.stage === 1).within(115, 'seconds');
