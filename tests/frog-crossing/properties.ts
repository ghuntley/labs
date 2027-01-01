import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const listed_once_in_catalogues = always(() => ui.current.listed);
export const game_boots_without_failing = always(() => !ui.current.failed);
export const surface_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.tappable));
export const exactly_the_right_screens_show = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want: Record<string, string> = { title: 'title', play: 'hud', paused: 'hud,paused', over: 'over' };
  return want[u.screen] === u.views;
});
export const frog_stays_on_the_course = always(() => {
  const u = ui.current;
  return u.screen !== 'play' || (Math.abs(u.x) <= 7 && u.row >= 0 && u.rows >= 0 && Number.isFinite(u.x));
});
export const hearts_and_score_in_bounds = always(() => {
  const u = ui.current;
  if (u.screen !== 'play' && u.screen !== 'paused') return true;
  return Number.isInteger(u.score) && u.score >= 0 && u.hearts >= 0 && u.hearts <= 3 && u.heartsShown === u.heartsDrawn &&
    u.score >= u.rows * 10;
});
export const pack_size_is_bounded = always(() => ui.current.screen !== 'play' || (ui.current.pack >= 1 && ui.current.pack <= 8));
export const results_add_up = always(() => {
  const u = ui.current;
  return u.screen !== 'over' || (u.breakdown === u.score && u.missions === 3 && u.state === 'out');
});
export const three_missions_on_offer = always(() => !ui.current.ready || ui.current.screen !== 'title' || ui.current.missions === 3);
export const reduced_motion_zeroes_shake = always(() => ui.current.dialog !== 'dlg-settings' || !ui.current.calm || ui.current.shake === 0);
export const no_dialogs_over_live_play = always(() => ui.current.screen !== 'play' || ui.current.dialog === '');
