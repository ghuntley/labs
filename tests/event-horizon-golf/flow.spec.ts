import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const H = 72, SPACE = 32, F = 70;

// Play the first hole with the caddie, pick up on the rest, see the final card,
// then drop into the Live Open.
export const finish_a_tour_then_go_live = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.fading) return ['Wait'];
  if (u.modal) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.finalCells === 9 ? c.playLive : c.playTour) || 'Wait'];
  if (u.screen === 'done') return [c.btnNext || 'Wait'];
  if (u.screen === 'final') return [c.btnHome || 'Wait'];
  if (u.screen === 'paused') return [c.btnConcede || c.btnResume || 'Wait'];
  if (u.mode === 'live') return u.phase === 'aim' ? [key(SPACE)] : ['Wait'];
  if (u.phase === 'intro') return [key(SPACE)];
  if (u.phase === 'fly') return [key(F), 'Wait'];
  if (u.phase !== 'aim') return ['Wait'];
  if (u.hole > 1) return [c.btnPause || 'Wait'];
  return [u.aimed ? key(SPACE) : key(H)];
});

export const tour_starts_on_the_first_tee = eventually(() => ui.current.mode === 'tour' && ui.current.hole === 1).within(15, 'seconds');
export const caddie_sets_a_line = eventually(() => ui.current.aimed && ui.current.power > 0).within(25, 'seconds');
export const first_hole_is_holed_out = eventually(() => ui.current.screen === 'done' && ui.current.hole === 1 && ui.current.points > 0).within(60, 'seconds');
export const final_card_has_nine_holes = eventually(() => ui.current.screen === 'final' && ui.current.finalCells === 9).within(100, 'seconds');
export const live_open_seats_the_golfer = eventually(() => ui.current.mode === 'live' && ui.current.live >= 1 && ui.current.rows >= 1).within(115, 'seconds');
