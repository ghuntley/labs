import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const inGame = () => ui.current.screen === 'play' || ui.current.screen === 'paused';

export const listed_once_in_catalogues = always(() => ui.current.listed);
export const game_boots_without_failing = always(() => !ui.current.failed);
export const surface_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.tappable));
export const exactly_the_right_screens_show = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want: Record<string, string> = { title: 'title', menu: 'title,panel', play: 'hud', paused: 'hud,panel' };
  return want[u.screen] === u.views;
});
export const player_stays_inside_the_city = always(() => {
  const u = ui.current;
  return !inGame() || (u.x > -400 && u.x < 420 && u.z > -400 && u.z < 410);
});
export const vitals_stay_in_bounds = always(() => {
  const u = ui.current;
  return !inGame() || (Number.isInteger(u.cash) && u.cash >= 0 && u.stars >= 0 && u.stars <= 5 && u.hp >= 0 && u.hp <= 100 &&
    u.speed >= 0 && u.speed < 260 && u.done >= 0 && u.done <= 7 && u.station >= 0 && u.station <= 5);
});
export const traffic_and_peers_are_bounded = always(() => !inGame() || (ui.current.cars < 400 && ui.current.peers <= 7));
export const hud_shows_rupees_and_five_stars = always(() => ui.current.screen !== 'play' || (ui.current.cashText.startsWith('₹') && ui.current.starsDrawn === 5));
export const mode_is_known = always(() => !inGame() || ['drive', 'foot', 'riding'].includes(ui.current.mode));
export const job_book_lists_every_job = always(() => ui.current.screen !== 'paused' || ui.current.tab !== 'jobs' || ui.current.cards >= 7);
export const garage_lists_every_upgrade = always(() => ui.current.screen !== 'paused' || ui.current.tab !== 'garage' || ui.current.cards === 5);
export const panels_never_show_broken_values = always(() => !ui.current.tab || !/undefined|NaN|\[object/.test(ui.current.panelText));
export const pausing_alone_frees_the_seat = always(() => ui.current.screen !== 'paused' || ui.current.peers > 0 || ui.current.net !== 'live');
