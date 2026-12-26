import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const exactly_one_driving_or_menu_surface = always(() => {
  const u = ui.current;
  return !u.ready || u.shown === (u.state === 'play' ? 'hud' : u.state);
});
export const touch_lock_survives_transitions = always(() => !ui.current.ready || ui.current.locked);
export const leaving_the_road_releases_all_controls = always(() => {
  const u = ui.current;
  return !u.ready || u.state === 'play' || !u.held;
});
export const motion_preference_is_consistent_and_suppresses_flash = always(() => {
  const u = ui.current;
  return !u.ready || (u.samePreference && (!u.systemReduced || u.reduced) && (!u.reduced || !u.flashing));
});
export const instruments_stay_in_range = always(() => {
  const u = ui.current;
  return !u.ready || (u.speed >= 0 && u.speed <= 195 && u.fuel >= 0 && u.fuel <= 100 && u.hp >= 0 && u.hp <= 100);
});
