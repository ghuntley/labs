import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Join the live cove and leave it; then, offline, an
// autopilot lands a fish, wins a fight, visits Mae and beats Ol' Chompers.
export const join_leave_fish_shop_and_win = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'results') return [(u.runs === 1 ? c.home : c.again) || 'Wait'];
  if (u.screen === 'shop') return [(u.shopTab !== 'tackle' ? c['tab-tackle'] : u.shopBought >= 1 ? c.shopclose : c['buy-bait']) || 'Wait'];
  if (u.runs === 1 && u.online) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_cove = eventually(() => ui.current.online && ui.current.net.startsWith('Live')).within(25, 'seconds');
export const fishes_offline_afterwards = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.net === 'Offline').within(40, 'seconds');
export const lands_a_fish_and_wins_a_fight = eventually(() => ui.current.runs === 2 && ui.current.catches >= 2 && ui.current.kills >= 1).within(60, 'seconds');
export const buys_from_mae = eventually(() => ui.current.runs === 2 && ui.current.bought >= 1).within(70, 'seconds');
export const faces_ol_chompers = eventually(() => ui.current.runs === 2 && ui.current.boss === 'boss' && ui.current.bossBar).within(85, 'seconds');
export const victory_shows_results = eventually(() => ui.current.screen === 'results' && ui.current.won && ui.current.final > 5000).within(100, 'seconds');
export const another_session_starts_fresh = eventually(() => ui.current.runs >= 3 && ui.current.screen === 'play' && ui.current.score === 0).within(115, 'seconds');
