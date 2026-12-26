import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const both_catalogues_put_gapshift_first = always(() => ui.current.listed);
export const single_screen_with_a_real_framebuffer = always(() => {
  const u = ui.current;
  return !u.screen || (!u.error && (!u.loaded || u.frame) && u.view === (u.screen === 'play' ? 'hud' : u.screen));
});
export const four_independent_zoom_locked_controls = always(() => {
  const u = ui.current;
  return !u.screen || (u.locked && u.sized && !u.brake && u.circle && u.pad === 'stick,flip,trick,tuck' &&
    (!u.touch || (u.separated && u.pad.split(',').every(k => !!u.clicks[k]))));
});
export const timing_tracks_both_trucks_and_tightens_by_gap_four = always(() => {
  const u = ui.current;
  if (u.view !== 'hud') return true;
  const gap = Number(u.crossing.split(' ')[1]);
  return u.bars === 2 && /^gap \d+ · \d+ m$/.test(u.crossing) && u.line >= 7.5 && u.line <= 11.25 &&
    (gap <= 3 ? u.width === [.52, .44, .38][gap - 1] : u.width >= .32 && u.width <= .36 && u.line === 7.5);
});
export const release_signal_matches_tuck_and_timing_bars = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.green === u.release && u.green === (u.kind === 'go') &&
    (!u.green || (u.charge === 1 && u.cue.includes('green'))) && (u.kind !== 'stop' || u.cue.includes('hold')));
});
export const valid_telemetry_and_cameras = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.frame && u.clicks.camera && !!u.clicks.pause && ['pov','chase'].includes(u.camera || '') &&
    u.speed >= 0 && u.speed <= 105 && u.meters >= 0 && u.score >= u.meters * 10 && u.cleared >= 0 && /^(solo|live · [1-8]\/[1-8])$/.test(u.live));
});
export const air_actions_active_only_in_flight = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.charge >= 0 && u.charge <= 1 && u.ready === (u.air ? 2 : 0) && (!u.air || u.charge === 0));
});
export const shot_and_trick_feedback = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || ((!u.cue.includes('threaded') || u.detail.includes('spare')) &&
    (u.kind !== 'go' || (u.cue.includes('release') && !u.air)) && (!u.detail.includes('rotating') || u.air));
});
export const motion_switches_agree_and_reduced_rides_never_flash = always(() => {
  const u = ui.current;
  return !u.loaded || (u.settingsMatch && (!u.systemReduced || u.reduced) && (!u.reduced || u.view !== 'hud' || u.quiet));
});
export const release_grades_leave_steering_visible_and_keep_the_physical_bail_reason = always(() => {
  const u = ui.current;
  if (u.view === 'result' && u.note) return !!u.reason && /^(tow not ready|held past the lip|[1-9]\d* ms (early|late))$/.test(u.note);
  if (u.view !== 'hud' || !u.detail.endsWith('m to lip')) return true;
  return !u.air && !u.green && /hold line|steer/.test(u.cue) &&
    /^(perfect release|on time|tow not ready|[1-9]\d* ms (early|late)) · \d+ m to lip$/.test(u.detail);
});
export const can_resume_or_bank = always(() => ui.current.view !== 'paused' ||
  !!(ui.current.clicks.resume && ui.current.clicks.restart && ui.current.clicks.quit));
export const bail_keeps_exact_result_and_retry = always(() => {
  const u = ui.current;
  return u.view !== 'result' || (u.distance === u.result && u.points === u.score && u.gaps === u.cleared &&
    (u.modal || !!(u.clicks.home && u.clicks.again)));
});
