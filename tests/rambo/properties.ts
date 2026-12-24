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
export const one_play_button_no_lobbies_or_codes = always(() => {
  const u = ui.current;
  const expected = u.starting === 'play' ? 'DEPLOYING…' : 'PLAY';
  return !u.screen || (!u.legacy && u.primary.join(',') === expected && u.title === u.playButton);
});
export const only_deploying_can_lock_the_menu = always(() => {
  const u = ui.current;
  if (!u.screen) return true;
  if (u.starting === 'play') return u.title;
  if (u.starting === 'again') return u.results && u.again === 'Deploying…';
  return !u.inert;
});
export const ready_play_is_reachable_even_with_a_notice = always(() => {
  const u = ui.current;
  return !u.title || !!u.starting || u.panel || u.guide || (!!u.clicks.play && u.passThrough);
});
export const play_means_a_rendered_frame_not_a_failed_start = always(() => {
  const u = ui.current;
  return (
    (!u.play || (u.rendered && !u.inert && !u.starting)) &&
    !/could not start|download failed|could not load/i.test(u.notice)
  );
});
export const continuous_waves_with_live_count_or_local_fallback = always(() => {
  const u = ui.current;
  return (
    !u.play ||
    (!u.panel &&
      !u.guide &&
      /^Wave \d+$/.test(u.wave) &&
      /^([1-9] hostiles|Reinforcements)$/.test(u.enemies) &&
      /^(LIVE · [1-8] IN YARD|OFFLINE)$/.test(u.live))
  );
});
export const nobody_stays_connected_in_menus = always(
  () => !ui.current.screen || ui.current.play || ui.current.live === 'OFFLINE'
);
export const game_surface_locks_zoom = always(() => !ui.current.screen || ui.current.zoomLocked);
export const two_rankings_when_panel_installed = always(() => {
  const u = ui.current;
  return !u.panel || u.rankings.join(',') === 'streak-v1,score-v1';
});
export const large_buttons = always(() => ui.current.sized);
