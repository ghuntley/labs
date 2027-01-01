import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const working = () => ui.current.screen === 'play' && !!ui.current.hudMode;

export const catalogues_list_the_game = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen = always(() => {
  const u = ui.current;
  if (u.screen === 'title') return u.views === 'title' && !u.menu && !u.sheet && !u.packing;
  if (u.screen === 'play') return u.views === 'hud' && !u.menu;
  if (u.screen === 'summary') return u.views === '' && u.sheet === 'summary' && !u.packing;
  if (u.screen === 'paused') return u.menu && (u.views === 'title' || u.views === 'hud');
  return true;
});
export const surface_is_touch_locked = always(() => !['title', 'play'].includes(ui.current.screen) || ui.current.locked);
export const panels_match_the_mode = always(() => {
  const u = ui.current;
  if (u.screen !== 'play') return true;
  return u.packing === (u.mode === 'pack') && u.sheet === (u.mode === 'shop' || u.mode === 'board' ? u.mode : '');
});
export const vitals_stay_in_bounds = always(() => {
  const u = ui.current;
  return !working() || (u.wind >= 0 && u.wind <= 100 && Math.abs(u.lean) <= 200 && u.scrip >= 0 && u.rank >= 0 && u.rank <= 5);
});
export const collier_stays_in_the_workings = always(() => {
  const u = ui.current;
  return !working() || (u.x >= -18 && u.x <= 23 && u.z >= -77 && u.z <= 13);
});
export const frame_never_overfills = always(() => {
  const u = ui.current;
  return !working() || (u.used >= 0 && u.used <= u.cells && u.cells >= 21 && (u.items > 0) === (u.kg > 0) && u.used >= u.items * 2);
});
export const stowage_mark_is_a_grade = always(() => !ui.current.packing || ['–', 'A', 'B', 'C', 'D'].includes(ui.current.mark));
export const pit_population_is_bounded = always(() => !working() || (ui.current.mates <= 7 && ui.current.drops <= 36 && ui.current.toasts <= 3));
export const pay_follows_a_weighed_load = always(() => !working() || !ui.current.practice || ui.current.loads > 0 || (ui.current.scrip === 0 && !ui.current.docket));
export const tally_reports_the_shift = always(() => ui.current.screen !== 'summary' || (ui.current.tally >= 9 && (ui.current.loads > 0) === (ui.current.stamp !== 'Nil')));
export const no_garbled_text = always(() => !ui.current.garbled);
