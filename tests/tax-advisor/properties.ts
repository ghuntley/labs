import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const listed_as_hold_the_file = always(() => ui.current.listed);
export const labelled_as_a_game_not_advice = always(() => !ui.current.ready || ui.current.disclaimer);
export const score_never_negative = always(() => !ui.current.ready || ui.current.score >= 0);
export const file_marks_stay_in_range = always(() => !ui.current.ready || ui.current.health >= 0 && ui.current.health <= 3);
export const streak_never_negative = always(() => !ui.current.ready || ui.current.combo >= 0);
export const desk_controls_lock_touch = always(() => ui.current.screen !== 'play' || ui.current.pad);
export const live_label_is_solo_or_count = always(() => {
  if (!ui.current.ready || ui.current.screen !== 'play') return true;
  return ui.current.live === 'Solo' || /^\d+ live$/.test(ui.current.live);
});
export const one_screen_has_a_way_forward = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  if (u.screen === 'title') return !!u.play;
  if (u.screen === 'play') return !!u.catchBtn && !!u.clearBtn && !!u.pause;
  if (u.screen === 'paused') return !!u.resume;
  if (u.screen === 'result') return !!u.again;
  return true;
});
