import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Join a live squad and leave; then an autopilot clears
// shortened stages, opening the code editor once along the way.
export const squad_then_campaign = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog === 'dlg-code') return [c['ed-run'] || c['ed-cancel'] || 'Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.play : c.squadbtn) || 'Wait'];
  if (u.screen === 'brief') return [c['br-go'] || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'results') return [c.next || c.again || 'Wait'];
  if (u.screen === 'play') {
    if (u.runs === 1 && u.online) return [c['btn-pause'] || 'Wait'];
    if (u.runs === 3 && !u.edited) return [c['btn-code'] || 'Wait'];
  }
  return ['Wait'];
});
export const joins_a_live_squad = eventually(() => ui.current.online && ui.current.net.startsWith('LIVE') && ui.current.squad >= 2).within(25, 'seconds');
export const solo_stage_starts = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.net === 'SOLO').within(40, 'seconds');
export const answers_crack_cores = eventually(() => ui.current.runs >= 2 && ui.current.solves > 0 && ui.current.score > 0).within(60, 'seconds');
export const drone_runs_its_code = eventually(() => ui.current.codeRuns > 0 && ui.current.runs >= 2).within(60, 'seconds');
export const stage_is_won_with_stars = eventually(() => ui.current.screen === 'results' && ui.current.won && ui.current.stars === 3).within(80, 'seconds');
export const editor_opens_mid_run = eventually(() => ui.current.screen === 'code' && ui.current.dialog === 'dlg-code').within(95, 'seconds');
export const next_stage_follows = eventually(() => ui.current.runs >= 3 && ui.current.stage === 1 && ui.current.screen === 'play' && ui.current.phase === 'fight').within(110, 'seconds');
