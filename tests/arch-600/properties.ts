import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
import { ROPE_BARS, ROPE_DROP } from '../../games/arch-600/js/race.js';

export const catalogues_link_once = always(() => ui.current.listed);
export const exactly_one_screen = always(() => {
  const u = ui.current;
  return !u.screen || (u.screen === u.view && !u.error && (!!u.modal || u.view !== 'title' || !!u.clicks.play));
});
export const no_zoom_and_full_size_targets = always(() => !ui.current.screen || (ui.current.locked && ui.current.sized));
export const webgl_buffer_tracks_viewport = always(() => !ui.current.rendered || ui.current.valid);
export const instruments_never_steal_touches = always(() => !ui.current.screen || ui.current.passThrough);
export const no_stuck_input_after_interruptions = always(() => {
  const u = ui.current;
  return !u.held || (u.view === 'hud' && !['rescue', 'fall', 'impact'].includes(u.state ?? ''));
});
export const all_controls_reachable_from_both_views = always(() => {
  const u = ui.current;
  const ended = ['rescue', 'impact', 'fall', 'finished'].includes(u.state ?? '');
  return u.view !== 'hud' || (u.rendered && (ended ? !u.controls : u.accessible) && ['pov', 'drone'].includes(u.camera ?? ''));
});
export const bounded_live_position = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.rank >= 1 &&
    u.count >= u.rank && u.count <= 8 && (u.live === 'Live' || (u.live === 'Solo' && u.count === 1)));
});
export const arch_and_progress_agree = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (Number.isInteger(u.bar) && u.bar >= 0 && u.bar <= 600 && Math.abs(u.route * 6 - u.bar) < .01 &&
    u.phase === (u.bar < 300 ? 'Ascent' : u.bar === 300 ? 'Middle' : u.bar === 600 ? 'Finish' : 'Descent'));
});
export const safety_badge_matches_last_secure_bar = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.roped === (u.bar <= ROPE_BARS) &&
    u.safety === (u.roped ? `Safety rope · 0–${ROPE_BARS}` : 'Free solo'));
});
export const resting_hand_is_secure_and_the_next_pair_is_clear = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || !u.hanging || (u.state === 'swing' && !u.drop && !u.ready && !u.perfect &&
    u.power === `Hanging · ${u.next === '0' ? 'Q + P' : 'W + O'}`);
});
export const ready_only_in_the_forward_band = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || !u.ready || (u.forward && u.state === 'swing' &&
    u.marker >= u.zone - .01 && u.marker <= u.zone + u.width + .01);
});
export const perfect_glow_matches_the_inner_forward_band = always(() => {
  const u = ui.current;
  if (u.view !== 'hud') return true;
  if (!u.forward || u.state !== 'swing') return !u.perfect && !u.sweetVisible;
  const end = u.sweet + u.sweetWidth;
  return u.sweetVisible && u.zone < u.sweet && u.sweet < end && end < u.zone + u.width &&
    (u.perfect ? u.ready && u.marker >= u.sweet - .01 && u.marker <= end + .01 :
      !u.ready || u.marker <= u.sweet + .01 || u.marker >= end - .01);
});
export const streak_cannot_exceed_secure_bars = always(() => {
  const u = ui.current;
  if (!u.combo) return true;
  const n = Number(u.combo.split('×')[1]);
  return Number.isInteger(n) && n >= 2 && n <= u.bar;
});
export const live_pads_show_cross_body_rhythm_and_pressed_state = always(() => {
  const u = ui.current;
  return !u.screen || (u.marked && (u.view === 'hud' ?
    u.lit === (u.state !== 'swing' ? '' : u.next === '0' ? 'qp' : 'wo') : !u.keys));
});
export const dyno_shows_the_airborne_hand_until_contact = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || u.state !== 'reach' || (!u.lit && !u.ready && u.power.startsWith('Dyno') &&
    u.prompt.startsWith(u.next === '0' ? 'Keep Q' : 'Keep W'));
});
export const only_four_limb_pads_and_look = always(() => !ui.current.screen || ui.current.limbControls);
export const climbing_is_either_a_swing_or_a_dyno = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || !u.controls || (u.state === 'swing' || u.state === 'reach');
});
export const recovery_cues_name_the_free_arm_and_opposite_leg = always(() => {
  const u = ui.current;
  if (u.view !== 'hud' || !/^(Hold|Switch to) [QW] /.test(u.prompt)) return true;
  return u.state === 'swing' && (u.next === '0' ? / Q .*P/ : / W .*O/).test(u.prompt);
});
export const motion_preference_honours_device_and_pause_setting = always(() => {
  const u = ui.current;
  return !u.screen || !u.rendered || (u.reduced === (u.forceReduce || u.systemReduce) && (!u.reduced || u.still) &&
    u.motion === (u.forceReduce ? 'Motion low' : 'Motion auto') && (u.view !== 'paused' || !!u.modal || !!u.clicks.motion));
});
export const plunge_has_no_grab_or_chain = always(() => {
  const u = ui.current;
  if (u.view !== 'hud') return true;
  if (u.state === 'rescue') return u.roped && !u.combo && !u.controls && !u.ready &&
    u.drop >= 0 && u.drop <= Math.round(ROPE_DROP) && u.prompt.endsWith(`Back to Bar ${u.bar}`);
  return u.state === 'fall' || u.state === 'impact' ?
    !u.roped && !u.combo && !u.controls && !u.ready && u.drop >= (u.state === 'impact' ? 149 : 0) && u.drop <= 216 : u.drop === 0;
});
export const wipeout_ends_at_last_secure_bar = always(() => {
  const u = ui.current;
  return u.view !== 'result' || !u.wipeout || (u.state === 'impact' && u.result === `Bar ${u.bar} / 600` && u.bar > ROPE_BARS && u.bar < 600);
});
export const pause_and_results_have_exits = always(() => {
  const u = ui.current;
  return !!u.modal || (u.view === 'paused' ? !!(u.clicks.resume && (u.clicks.bank || !u.controls) && u.clicks.quit) :
    u.view !== 'result' || !!(u.clicks.home && u.clicks.again && u.result));
});
export const either_time_or_bars = always(() => ui.current.modal !== 'boards' || ui.current.speed !== ui.current.far);
