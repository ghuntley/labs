import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const zoom_locked_without_disabling_menu_taps = always(() => !ui.current.ready || ui.current.locked);
export const both_motion_controls_agree_and_reduction_removes_flash = always(() => !ui.current.ready || ui.current.motion);
export const no_stuck_controls_after_pause_or_result = always(() => {
  const u = ui.current;
  return (u.state === 'fight' && !u.paused) || !u.active.length;
});
export const only_one_strike_and_one_side_at_a_time = always(() => {
  const active = ui.current.active;
  return active.filter(a => ['jab', 'hook', 'shove'].includes(a)).length <= 1 &&
    !(active.includes('dodgeL') && active.includes('dodgeR'));
});
export const bounded_health_stamina_and_round_time = always(() => {
  const u = ui.current;
  return u.state !== 'fight' || (u.timer >= 0 && u.timer <= 60 && u.bars.length === 3 && u.bars.every(n => n >= 0 && n <= 100));
});
export const rematch_requires_an_outcome = always(() => {
  const u = ui.current;
  return u.state !== 'result' || (!!u.result && !!u.report && !u.paused);
});
