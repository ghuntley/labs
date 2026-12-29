import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const one_bedtime_link = always(() => ui.current.listed);
export const scene_fits_and_locks_touch = always(() => !ui.current.ready || ui.current.canvas && ui.current.locked);
export const one_scene_with_a_way_forward = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  if (u.screen === 'paused') return u.view === 'hud' && u.modal.includes('paused') && !u.held;
  if (u.screen === 'play') return u.view === 'hud' && !!u.pad && !!u.pause && !!u.prompt && !u.modal.length;
  return u.view === u.screen && (u.screen === 'title' || u.screen === 'result') &&
    (!!u.modal.length || !!(u.screen === 'title' ? u.play : u.retry));
});
export const no_impossible_scores = always(() => {
  const u = ui.current;
  return !u.ready || Number.isInteger(u.stars) && u.stars >= 0 && u.stars <= 20 &&
    (u.screen !== 'result' || u.total === u.stars && u.perfect >= 0 && u.perfect <= u.total);
});
export const at_most_four_cribs_and_no_offline_ghosts = always(() => {
  const u = ui.current;
  return !u.ready || (u.live === 'Solo' ? u.peers === 0 : u.peers <= 3 && u.live === `${u.peers + 1} live`);
});
export const reduced_motion_disables_both_effects = always(() => !ui.current.ready || !ui.current.reduced || ui.current.effectsOff);
