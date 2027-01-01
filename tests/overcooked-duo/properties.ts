import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const overclocked_kitchen_listed_once = always(() => ui.current.listed);
export const kitchen_opens = always(() => !ui.current.failed);
export const stage_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.targets));
export const one_panel_per_screen = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want = ['title', 'result'].includes(u.screen) ? u.screen : '';
  return u.panels === want && u.pauseShown === (u.screen === 'play') && (u.screen !== 'paused' || !!u.modal) &&
    (u.screen === 'title') === (u.mode === 'none');
});
export const kitchen_numbers_stay_in_range = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  if (!(u.stars >= 0 && u.stars <= 18)) return false;
  if (u.mode === 'none') return true;
  return [u.score, u.served, u.orders, u.left, u.dashes].every(n => Number.isInteger(n) && n >= 0) &&
    u.orders <= 5 && u.level >= 0 && u.level < 6 && u.rating <= 3 && u.left <= 180 && (u.me === 0 || u.me === 1) &&
    ['', 'ing', 'plate', 'dirty', 'ware', 'ext'].includes(u.held);
});
export const plates_are_conserved_and_chefs_stay_inside = always(() => !ui.current.ready || ui.current.mode === 'none' || (ui.current.platesOk && ui.current.inside));
export const offline_flow_is_consistent = always(() => {
  const u = ui.current;
  if (!u.ready || (u.mode !== 'solo' && u.mode !== 'local')) return true;
  if (u.drivers !== (u.mode === 'local' ? 2 : 1) || u.peers !== 0 || u.tally !== u.score) return false;
  if (u.phase === 'count') return u.score === 0 && u.served === 0;
  if (u.screen === 'result') return u.phase === 'over' && u.shownTotal === u.score && u.rows === 3 && u.duo === 2 && u.shifts > 0 &&
    u.won === (u.rating > 0) && (u.level < 5 ? !u.won || u.nextShown : !u.nextShown);
  return u.screen === 'play' || u.screen === 'paused';
});
export const online_kitchen_is_bounded = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'online') return true;
  return u.peers <= 1 && u.drivers === 1 && ['live', 'open', 'joining', 'offline'].includes(u.net) &&
    (u.screen !== 'result' || (u.phase === 'over' && u.rows === 3));
});
export const menus_are_filled = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  if (u.chefs !== 1 || u.partners !== 1) return false;
  if (u.modal === 'briefMenu') return u.recipes >= 3;
  if (u.modal === 'levelMenu') return u.levels === 6;
  if (u.modal === 'hatMenu') return u.hats === 1;
  return true;
});
