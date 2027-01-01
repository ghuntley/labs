import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Join a live sortie and leave it; then, solo, an
// autopilot flies the tail of Coral Run, crosses into Ember Canyon and is
// shot down there.
export const fly_clear_fall_and_fly_again = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'results') return [c.again || 'Wait'];
  if (u.runs === 1 && u.online && u.squad >= 2) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const joins_a_live_sortie = eventually(() => ui.current.online && ui.current.net.startsWith('LIVE')).within(25, 'seconds');
export const sortie_launches_with_wingmen = eventually(() => ui.current.screen === 'play' && ui.current.net === 'SOLO' && ui.current.squad === 3).within(35, 'seconds');
export const missiles_and_cannon_score_kills = eventually(() => ui.current.kills > 0 && ui.current.score >= 100 && ui.current.shots > 0).within(45, 'seconds');
export const first_stage_is_cleared = eventually(() => ui.current.phase === 'clear' || ui.current.stage === 1).within(60, 'seconds');
export const crosses_into_ember_canyon = eventually(() => ui.current.stage === 1 && ui.current.stageName.includes('Ember Canyon')).within(80, 'seconds');
export const run_ends_with_results = eventually(() => ui.current.screen === 'results' && ui.current.lives === 0 && ui.current.final >= 2000).within(100, 'seconds');
export const flying_again_starts_fresh = eventually(() => ui.current.runs >= 3 && ui.current.screen === 'play' && ui.current.flying && ui.current.stage === 0 && ui.current.lives === 1).within(115, 'seconds');
