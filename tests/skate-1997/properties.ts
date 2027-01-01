import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.live || !ui.current.hud || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', results: 'results' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const one_screen_at_a_time = ok(u => {
  if (u.screen === 'play' || u.screen === 'cine') return u.panels.length === 0 && u.hud === (u.screen === 'play') && u.cine === (u.screen === 'cine');
  if (u.screen === 'paused' && u.dialog) return u.panels.length <= 1;
  return u.panels.length === 1 && u.panels[0] === PANEL[u.screen];
});
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_game_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog.startsWith('d-'));
export const score_is_whole_and_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const meters_stay_bounded = playing(u => u.hp >= 0 && u.hp <= 100 && u.fizz >= 0 && u.fizz <= 100 && u.cash >= 0 && Number.isInteger(u.cash));
export const heat_stars_match = playing(u => u.heat >= 0 && u.heat <= 5 && u.stars === u.heat);
export const skater_stays_in_the_city = playing(u => u.x >= -197 && u.x <= 215 && u.z >= -139 && u.z <= 205 && u.speed <= 40 && ['ride', 'air', 'grind', 'skitch', 'bail'].includes(u.mode));
export const stories_progress_in_order = playing(u => u.done >= 0 && u.done <= 6 && (u.mission ? u.step >= 0 && u.obj.length > 0 : u.step === -1));
export const connection_label_matches = playing(u => u.screen !== 'play' || u.online === u.net.startsWith('LIVE'));
export const sessions_have_no_heat = playing(u => !u.session || (u.heat === 0 && !u.mission));
export const shop_has_one_equipped_item = ok(u => u.dialog !== 'd-shop' || u.equipped === 1);
export const session_results_add_up = ok(u => u.screen !== 'results' || !u.session || (u.final === u.score && u.stats === 6));
