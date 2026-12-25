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
export const timing_tracks_both_trucks_and_a_sub_second_window = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.bars === 2 && u.width >= .4 && u.width <= .85 && /^(gap|double) \d+ · \d+ m$/.test(u.crossing));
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
export const can_resume_or_bank = always(() => ui.current.view !== 'paused' ||
  !!(ui.current.clicks.resume && ui.current.clicks.restart && ui.current.clicks.quit));
export const bail_keeps_exact_result_and_retry = always(() => {
  const u = ui.current;
  return u.view !== 'result' || (u.distance === u.result && u.points === u.score && u.gaps === u.cleared &&
    (u.modal || !!(u.clicks.home && u.clicks.again)));
});
