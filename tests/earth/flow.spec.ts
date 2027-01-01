import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?fast=1&auto=1&stream=0: a descent, a visit from the atlas, then another descent.
export const descend_explore_and_descend_again = actions(() => {
  const u = ui.current, c = (id: string) => u.clicks[id] || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c('play')];
  if (u.screen === 'paused') return [c('resume')];
  if (u.atlas) return [u.fresh || 'Wait'];
  if (u.result) return [u.runs === 1 ? c('stay') : c('again')];
  if (u.mode === 'free' && u.primary !== 'Take control') {
    if (u.charted < 2) return u.uncharted ? ['Wait'] : [c('atlas-btn')];
    return [c('act-main')];
  }
  return ['Wait'];
});
export const joins_live_sky = eventually(() => ui.current.live).within(25, 'seconds');
export const descent_begins_in_orbit = eventually(() => ui.current.mode === 'dive' && ui.current.alt > 2e5).within(30, 'seconds');
export const gates_score = eventually(() => ui.current.hit >= 3 && ui.current.score >= 300).within(40, 'seconds');
export const survey_completes = eventually(() => ui.current.result && ui.current.final >= 1500 && ui.current.charted === 1).within(60, 'seconds');
export const atlas_visit_charts_a_site = eventually(() => ui.current.mode === 'free' && ui.current.charted === 2).within(80, 'seconds');
export const second_descent_completes = eventually(() => ui.current.runs >= 2 && ui.current.result).within(110, 'seconds');
