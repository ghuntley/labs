import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export const river_listed_once = always(() => ui.current.listed);
export const play_surface_locked_and_controls_tappable = always(
  () => !ui.current.screen || (ui.current.locked && ui.current.targets)
);
export const hand_only_contains_playable_colours = always(() => {
  const u = ui.current;
  return (
    !u.screen ||
    (Math.abs(u.angle) <= 1150 && [u.current, u.next].every(k => Number.isInteger(k) && k >= 1 && k <= 5))
  );
});
export const hearts_score_and_retry_match_state = always(() => {
  const u = ui.current;
  return (
    !u.screen ||
    (Number.isInteger(u.score) &&
      u.score >= 0 &&
      u.lives === u.hearts &&
      u.lives <= 5 &&
      u.stage >= 1 &&
      u.over === (u.screen === 'over') &&
      (!u.over || (u.lives === 0 && !u.ready)))
  );
});
export const shared_scores_add_up_and_exactly_one_shooter = always(() => {
  const u = ui.current;
  return (
    !u.screen ||
    (u.players === 1
      ? u.rows === 0
      : u.players >= 2 && u.players <= 4 && u.active === 1 && u.team === u.score && u.rows === u.players)
  );
});
export const motion_control_disables_both_effects = always(
  () => !ui.current.screen || ui.current.effects.every(n => n >= 0 && n <= (ui.current.reduced ? 0 : 100))
);
