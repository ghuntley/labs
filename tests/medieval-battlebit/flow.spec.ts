import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Join the live battle and leave it; then, alone, an
// autopilot fights, redeploys as another class, sees the result and goes again.
export const join_leave_fight_and_go_again = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.pick !== '0' ? c['classes-knight'] : u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'deploy') return [(u.pick2 !== '3' ? c['classes2-warden'] : c.go) || 'Wait'];
  if (u.screen === 'results') return [(u.runs === 1 ? c.home : c.again) || 'Wait'];
  if (u.runs === 1 && u.online && u.state === 'alive' && u.humans >= 1 && u.max === 500) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const deploys_into_the_live_battle = eventually(() => ui.current.online && ui.current.net.startsWith('LIVE') && ui.current.state === 'alive' && ui.current.max === 500).within(30, 'seconds');
export const fights_alone_afterwards = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.net === 'SOLO' && ui.current.max === 30).within(45, 'seconds');
export const earns_valor_in_the_fight = eventually(() => ui.current.runs === 2 && ui.current.score > 0 && ui.current.kills > 0).within(65, 'seconds');
export const reaches_the_deploy_map = eventually(() => ui.current.runs === 2 && ui.current.screen === 'deploy').within(70, 'seconds');
export const redeploys_as_another_class = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.cls === 'warden' && ui.current.state === 'alive').within(85, 'seconds');
export const battle_ends_with_results = eventually(() => ui.current.screen === 'results' && ui.current.final > 0).within(100, 'seconds');
export const fighting_again_starts_fresh = eventually(() => ui.current.runs >= 3 && ui.current.screen === 'play' && ui.current.score === 0 && ui.current.kills === 0).within(115, 'seconds');
