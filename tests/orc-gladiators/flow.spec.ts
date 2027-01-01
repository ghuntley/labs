import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&hands=1&q=min. Join the live pit and leave; then, offline,
// ready up, take a boon, buy steel, and let the autopilot win the rest.
export const join_leave_and_win_freedom = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'results') return [(u.runs === 2 ? c.again : c.home) || 'Wait'];
  if (u.runs === 1) return [(u.live && c.pause) || 'Wait'];
  if (u.runs > 2) return ['Wait'];
  if (u.offer) return [c.card1 || 'Wait'];
  if (u.phase === 'prep') {
    if (u.wave === 1 && u.weapon === 0) return [(u.panel ? c.buy : c.openshop) || 'Wait'];
    return [c.ready || c.ready2 || c.panelclose || 'Wait'];
  }
  return ['Wait'];
});
export const joins_the_live_pit = eventually(() => ui.current.runs === 1 && ui.current.live && ui.current.party === 3).within(25, 'seconds');
export const fights_offline_afterwards = eventually(() => ui.current.runs === 2 && ui.current.phase === 'fight' && ui.current.net.startsWith('OFFLINE')).within(45, 'seconds');
export const spoils_are_offered = eventually(() => ui.current.offer && ui.current.cards === 3 && ui.current.wave === 1).within(55, 'seconds');
export const boon_taken_and_steel_bought = eventually(() => ui.current.boons === 1 && ui.current.weapon === 1).within(65, 'seconds');
export const faces_a_champion = eventually(() => !!ui.current.boss && ui.current.bossBar).within(75, 'seconds');
export const freedom_is_won = eventually(() => ui.current.screen === 'results' && ui.current.won && ui.current.final >= 10000).within(110, 'seconds');
export const fighting_again_starts_fresh = eventually(() => ui.current.runs >= 3 && ui.current.screen === 'play' && ui.current.wave === 0 && ui.current.score === 0).within(118, 'seconds');
