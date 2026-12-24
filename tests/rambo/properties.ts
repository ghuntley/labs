import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const exclusive_combat_and_menu_screens = always(() => {
  const u = ui.current;
  return !u.screen || [u.play, u.pause, u.title, u.results].filter(Boolean).length === 1;
});
export const combat_meters_are_bounded = always(() => {
  const u = ui.current;
  return (
    !u.play ||
    (u.hp >= 0 &&
      u.hp <= 100 &&
      [8, 100].includes(u.capacity) &&
      u.ammo >= 0 &&
      u.ammo <= u.capacity &&
      u.life >= 0 &&
      u.life <= u.streak &&
      u.score >= 0 &&
      u.score <= u.high)
  );
});
export const records_include_this_run = always(() => {
  const u = ui.current;
  return !u.results || (u.kills >= 0 && u.kills <= u.record && u.result >= 0 && u.result <= u.resultHigh);
});
export const no_empty_match_or_overlay_in_combat = always(() => {
  const u = ui.current;
  return (!u.start || (u.lobby && u.peers >= 2 && u.peers <= 4)) && (!u.play || (!u.room && !u.panel));
});
export const two_rankings_when_panel_installed = always(() => {
  const u = ui.current;
  return !u.panel || u.rankings.join(',') === 'streak-v1,score-v1';
});
export const large_buttons = always(() => ui.current.sized);
