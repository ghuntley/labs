import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Join a live pack and leave; then an autopilot drives
// the end of Malibu, crosses into Point Mugu and is caught there.
export const join_drive_escape_and_retry = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'results') return [c.again || 'Wait'];
  if (u.runs === 1 && u.online && u.phase === 'run' && u.score > 0) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const joins_a_live_pack = eventually(() => ui.current.online && ui.current.net.startsWith('LIVE') && ui.current.rows >= 2).within(25, 'seconds');
export const solo_escape_starts = eventually(() => ui.current.screen === 'play' && ui.current.mode === 'solo' && ui.current.phase === 'run').within(40, 'seconds');
export const powers_wreck_a_cruiser = eventually(() => ui.current.mode === 'solo' && ui.current.surges > 0 && ui.current.vanishes > 0 && ui.current.takedowns > 0).within(60, 'seconds');
export const crosses_into_point_mugu = eventually(() => ui.current.mode === 'solo' && ui.current.chapter === 1 && ui.current.score >= 5000).within(75, 'seconds');
export const run_ends_with_results = eventually(() => ui.current.screen === 'results' && ui.current.hp === 0 && ui.current.final >= 5000).within(95, 'seconds');
export const driving_again_starts_fresh = eventually(() => ui.current.runs >= 3 && ui.current.screen === 'play' && ui.current.driving && ui.current.chapter === 0 && ui.current.hp === 100).within(115, 'seconds');
