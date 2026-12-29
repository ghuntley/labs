import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const chalk_walk_listed_once = always(() => ui.current.listed);
export const playable_touch_surface_and_seven_chalk_sticks = always(() => {
  const u = ui.current;
  return !u.screen || (u.ready && u.locked && u.targets && u.picks === 1 && /^chalk[0-6]$/.test(u.colour));
});
export const streak_only_counts_new_bricks = always(() => {
  const { bricks, streak } = ui.current;
  return Number.isInteger(bricks) && Number.isInteger(streak) && streak >= 0 && streak <= bricks;
});
export const pause_and_live_panels_are_exclusive = always(() => {
  const u = ui.current;
  return !u.screen || (u.screen === (u.dialog ? 'paused' : 'play') && (!u.dialog || (!u.walkers && u.live === 'Solo')));
});
export const headcount_includes_local_walker = always(() => {
  const u = ui.current;
  return !u.screen || (/^(Solo|[1-8] live)$/.test(u.live) && (!u.walkers || u.rows === (parseInt(u.live) || 1)));
});
export const named_shared_cursors_never_block_local_input = always(() => {
  const u = ui.current;
  return !u.screen || (u.shared && u.cursors.length < (parseInt(u.live) || 1) && u.cursors.every(c =>
    /.+ · ↑\d+/.test(c.label) && (c.active === 'true' || c.active === 'false') && c.pointer === 'none'));
});
export const competition_only_with_active_rivals = always(() => {
  const u = ui.current;
  return !u.screen || (u.competitive === (parseInt(u.live) >= 2) && u.arena === u.competitive && u.ticker === u.competitive);
});
export const ranked_hud_and_ticker_are_bounded_and_nonblocking = always(() => {
  const u = ui.current;
  return !u.competitive || (u.readable && !!u.identity && u.run === `${u.lit}/3` && u.lit <= 3 &&
    u.scores.length === 2 && u.scores.every(s => Number.isInteger(s) && s >= 0) &&
    u.events.length > 0 && u.events.length <= 2);
});
export const reduced_motion_zeroes_shake_and_flash = always(() => {
  const u = ui.current;
  return !u.screen || ((!u.system || u.reduced) && u.effects.every(n => n >= 0 && n <= (u.reduced ? 0 : 100)));
});
