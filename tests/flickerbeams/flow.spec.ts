import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Join the live tide and leave it; then, alone, an
// autopilot fells all three wardens in turn and crosses again.
export const join_leave_and_cross_the_sea = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'results') return [(u.runs === 1 ? c.home : c.again) || 'Wait'];
  if (u.runs === 1 && u.online && u.allies === 1) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_tide_with_an_echo = eventually(() => ui.current.online && ui.current.net.startsWith('LIVE') && ui.current.allies === 1).within(25, 'seconds');
export const walks_alone_afterwards = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.net === 'SOLO' && ui.current.allies === 0).within(40, 'seconds');
export const faces_a_warden = eventually(() => ui.current.runs === 2 && !!ui.current.boss && ui.current.bossBar).within(55, 'seconds');
export const first_relay_is_relit = eventually(() => ui.current.runs === 2 && (ui.current.bosses & 1) === 1 && ui.current.score >= 3000).within(65, 'seconds');
export const second_relay_is_relit = eventually(() => ui.current.runs === 2 && (ui.current.bosses & 3) === 3).within(80, 'seconds');
export const morning_comes_with_results = eventually(() => ui.current.screen === 'results' && ui.current.won && ui.current.final >= 15000).within(100, 'seconds');
export const crossing_again_starts_fresh = eventually(() => ui.current.runs >= 3 && ui.current.screen === 'play' && ui.current.bosses === 0 && ui.current.score === 0).within(115, 'seconds');
