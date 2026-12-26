import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const game_and_overlay_agree = always(() => {
  const u = ui.current;
  return !u.ready || (u.engine && u.pad === (u.state === 'playing') &&
    (u.state === 'menu' ? ['menu', 'shop'].includes(u.view) :
      u.view === (u.state === 'playing' ? '' : u.state === 'paused' ? 'pause' : 'results')));
});
export const thumb_controls_stay_reachable_and_zoom_locked = always(() => !ui.current.ready || (ui.current.locked && ui.current.reachable));
export const pause_results_and_quit_release_every_pointer = always(() => ui.current.pad || !ui.current.held);
export const motion_preference_matches_both_menus_and_effects = always(() => !ui.current.ready || ui.current.comfort);
export const jump_pull_and_flare_match_altitude_and_prompt = always(() => {
  const u = ui.current;
  if (!u.pad) return true;
  return u.altitude >= 92 && u.altitude <= 14000 && u.shield <= 100 &&
    (u.ramp ? u.chute === 'JUMP' && !u.chain && !u.score : ['CHUTE', 'FLARE'].includes(u.chute || ''));
});
export const touchdown_settles_the_displayed_score = always(() => {
  const u = ui.current;
  return u.state !== 'results' || (u.landed && u.result === u.score);
});
