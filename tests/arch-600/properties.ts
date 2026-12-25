import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const catalogues_link_once = always(() => ui.current.listed);
export const exactly_one_screen = always(() => {
  const u = ui.current;
  return !u.screen || (u.screen === u.view && !u.error && (!!u.modal || u.view !== 'title' || !!u.clicks.play));
});
export const no_zoom_and_full_size_targets = always(() => !ui.current.screen || (ui.current.locked && ui.current.sized));
export const webgl_buffer_tracks_viewport = always(() => !ui.current.rendered || ui.current.valid);
export const all_controls_reachable_from_both_views = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.rendered && u.accessible && ['pov', 'drone'].includes(u.camera ?? ''));
});
export const bounded_grip_and_position = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.grips.every(g => g >= 0 && g <= 100) && u.falls >= 0 && u.rank >= 1 &&
    u.count >= u.rank && u.count <= 8 && (u.live === 'Live' || (u.live === 'Solo' && u.count === 1)));
});
export const arch_and_progress_agree = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (Number.isInteger(u.bar) && u.bar >= 1 && u.bar <= 600 && Math.abs(u.route * 6 - u.bar) < .01 &&
    u.phase === (u.bar < 300 ? 'Ascent' : u.bar === 300 ? 'Middle' : u.bar === 600 ? 'Finish' : 'Descent'));
});
export const tether_breaks_the_chain = always(() => ui.current.state !== 'fall' || !ui.current.combo);
export const pause_and_results_have_exits = always(() => {
  const u = ui.current;
  return !!u.modal || (u.view === 'paused' ? !!(u.clicks.resume && u.clicks.bank && u.clicks.quit) :
    u.view !== 'result' || !!(u.clicks.home && u.clicks.again && u.result));
});
export const either_time_or_bars = always(() => ui.current.modal !== 'boards' || ui.current.speed !== ui.current.far);
