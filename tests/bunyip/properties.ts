import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const hp_and_supplies_stay_in_bounds = always(() => {
  const u = ui.current;
  return !u.ready || (u.hp >= 0 && u.hp <= u.max && u.max >= 24 && u.tea >= 0 && u.rang >= 0 && u.score >= 0 &&
    Number.isInteger(u.turn) && u.turn >= 0);
});
export const no_stuck_input_outside_play = always(() => {
  const u = ui.current;
  return u.mode === 'play' || (!u.held && !u.aiming);
});
export const chuck_requires_a_boomerang = always(() => !ui.current.aiming || ui.current.rang > 0);
export const menu_and_pause_honour_motion_preference = always(() => !ui.current.ready || ui.current.synced);
export const play_surface_and_buttons_have_distinct_zoom_locks = always(() => !ui.current.ready || ui.current.zoomLocked);
