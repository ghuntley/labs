import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const playing = () => ui.current.ready && ui.current.screen !== 'title';
export const listed_once_in_catalogue = always(() => ui.current.listed);
export const map_surface_is_touch_locked = always(() => !ui.current.ready || ui.current.locked);
export const controls_are_finger_sized = always(() => !ui.current.ready || ui.current.small.length === 0);
export const page_never_scrolls_sideways = always(() => !ui.current.ready || !ui.current.overflow);
export const one_screen_at_a_time = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  return u.title === (u.screen === 'title') && u.hud === (u.screen === 'play') && (!u.passed || u.screen === 'chase');
});
export const dialog_matches_state = always(() => !ui.current.ready || ui.current.card === (ui.current.modal !== '' && ui.current.modal !== 'passed'));
export const budget_and_score_stay_in_range = always(() => {
  const u = ui.current;
  return !playing() || (Number.isInteger(u.cash) && u.cash >= 0 && u.cash < 1e6 && Number.isInteger(u.score) && u.score >= 0 && u.score <= 200000);
});
export const season_counters_are_bounded = always(() => {
  const u = ui.current;
  return !playing() || (u.day >= 0 && u.day <= 4 && u.homes >= 0 && u.homes <= 40 && u.fleet >= 0 && u.fleet <= 3 && u.peers >= 0 && u.peers <= 2 && u.crewOk);
});
export const tools_belong_to_the_phase = always(() => {
  const u = ui.current;
  if (!playing() || u.screen !== 'play') return true;
  if (u.phase === 'prep') return ['break', 'trail', 'burn', 'look'].includes(u.tool) && u.fires === 0;
  if (u.phase === 'fire') return ['crew', 'air', 'dozer'].includes(u.tool) && u.hr === 0;
  return true;
});
export const pursuit_only_during_a_shift = always(() => ui.current.screen !== 'chase' || (ui.current.phase === 'fire' && ui.current.bust >= 0 && ui.current.bust <= 100));
export const reports_follow_their_phase = always(() => (ui.current.modal !== 'report' || ui.current.phase === 'report') && (ui.current.modal !== 'over' || ui.current.phase === 'over'));
