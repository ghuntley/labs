import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export const fire_ban_listed_once = always(() => ui.current.listed);
export const play_surface_locked_and_controls_tappable = always(
  () => !ui.current.screen || ui.current.title || (ui.current.locked && ui.current.targets)
);
export const budget_score_and_fire_never_go_nonsense = always(() => {
  const u = ui.current;
  return (
    !u.screen ||
    u.title ||
    (Number.isFinite(u.budget) &&
      u.budget >= 0 &&
      Number.isFinite(u.score) &&
      u.score >= 0 &&
      Number.isFinite(u.fire) &&
      u.fire >= 0 &&
      u.fire <= 800)
  );
});
export const over_panel_matches_season_end = always(
  () => !ui.current.screen || ui.current.title || ui.current.over === (ui.current.screen === 'over')
);
