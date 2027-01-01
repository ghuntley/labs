import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const catalogues_list_the_game = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen = always(() => {
  const { screen, views } = ui.current;
  const want: Record<string, string> = { title: 'title', play: 'hud', launch: 'cine', results: 'results' };
  return !(screen in want) || views === want[screen];
});
export const surface_is_touch_locked = always(() => !['title', 'play'].includes(ui.current.screen) || ui.current.locked);
export const factory_stays_in_bounds = always(() => {
  const u = ui.current;
  if (u.screen !== 'play' || !u.mode) return true;
  return u.machines >= 0 && u.machines <= 140 && u.belts >= 0 && u.belts <= 900 && u.plates >= 0 && u.plates <= 9999 &&
    u.power >= 0 && u.power <= 100 && u.phase >= 0 && u.speed >= 1 && u.speed <= 3 && u.crew <= 4 && u.pending <= 80;
});
export const goals_never_overflow = always(() => ui.current.screen !== 'play' || ui.current.goals.every(([v, n]) => v >= 0 && n > 0 && v <= n));
export const stock_is_a_count = always(() => ui.current.screen !== 'play' || ui.current.stock.every((s) => /^\d+(\.\d)?k?$/.test(s)));
export const one_tool_at_a_time = always(() => ui.current.screen !== 'play' || !ui.current.mode || ui.current.pressed === 1);
export const coop_runs_at_normal_speed = always(() => ui.current.mode !== 'coop' || ui.current.screen !== 'play' || ui.current.speed === 1);
export const results_follow_a_launch = always(() => ui.current.screen !== 'results' || ui.current.stats === 4);
export const hud_targets_are_tappable = always(() => ui.current.small.length === 0);
