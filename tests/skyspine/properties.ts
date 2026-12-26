import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const catalogues_link_to_skyspine_once = always(() => ui.current.listed);
export const one_view_and_one_drop_in = always(() => {
  const u = ui.current;
  return !u.screen || (u.view === (u.screen === 'play' ? 'hud' : u.screen) && !u.error && u.endless && u.buttons === 1 &&
    u.play === (u.busy ? 'loading…' : 'play') && (u.view !== 'title' || u.modal || !!u.clicks.play));
});
export const reachable_touch_targets_and_locked_game = always(() => !ui.current.screen || (ui.current.sized && ui.current.locked));
export const circular_stick_and_three_independent_actions = always(() => {
  const u = ui.current;
  return !u.screen || (!u.retired && u.uniqueFlip && u.drive === 'stick,flip,trick,tuck' && u.circle &&
    (!u.touch || (u.separated && u.drive.split(',').every(id => !!u.clicks[id]))));
});
export const merged_preload_and_air_controls = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.charge >= 0 && u.charge <= 1 && u.airborne === u.flipReady && (!u.airborne || u.charge === 0));
});
export const aerial_points_are_pending_until_a_clean_landing = always(() => {
  const u = ui.current;
  if (u.view !== 'hud') return true;
  if (!u.combo) return !u.banked && !u.risk && !u.landing;
  return /^×[1-9]\d*\s+\+\d/.test(u.combo) && /flip|360|barrel|tailwhip|barspin|tabletop|superman|no-hander|nac-nac/.test(u.cue) &&
    (u.banked ? !u.airborne && !u.risk && u.landing === 'boost' : u.airborne && u.landing === (u.risk ? 'rotating' : 'upright'));
});
export const motion_switches_agree_and_reduction_removes_streaks_and_bank_pulse = always(() => {
  const u = ui.current;
  if (!u.rendered) return true;
  const reduced = u.motion === 'reduced';
  return (reduced || u.motion === 'full') && u.motionButtons.every(value => value === String(reduced)) &&
    (!reduced || (!u.streaks && u.bankAnimation === 'none'));
});
export const bounded_webgl_surface_in_both_cameras = always(() => !ui.current.rendered || ui.current.framebuffer);
export const valid_race_telemetry = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.rendered && !!u.clicks.camera && !!u.clicks.pause && ['pov', 'chase'].includes(u.camera || '') &&
    u.speed >= 0 && u.speed <= 90 && u.meters >= 0 && u.score >= u.meters * 10 && !!u.course && u.rank >= 1 && u.rank <= u.field &&
    u.field >= 4 && u.field <= 8 && u.dots === u.field && /^(ai pacers|live · (1 racer|[2-8] racers))$/.test(u.live));
});
export const endless_sector_and_kilometre_bar_agree = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (parseInt(u.course, 10) === 1 + Math.floor(u.meters / 125) &&
    Math.abs(u.split * 10 - u.meters % 1000) < 1.01 && u.split >= 0 && u.split <= 100 &&
    u.distance === (u.meters >= 1000 ? `${(u.meters / 1000).toFixed(3)} km` : `${u.meters} m`) && /^\d+(\.\d{3})? k?m$/.test(u.drop));
});
export const can_resume_restart_or_bank = always(() => ui.current.view !== 'paused' ||
  !!(ui.current.clicks.resume && ui.current.clicks.restart && ui.current.clicks.quit && ui.current.clicks.endRun));
export const complete_run_can_rematch = always(() => {
  const u = ui.current;
  return u.view !== 'result' || (u.total === u.distance && u.points === u.score && u.place.includes('jumps') && u.air >= 0 && u.peak >= 0 && u.peak <= 90 &&
    (u.modal || !!(u.clicks.again && u.clicks.home)));
});
export const only_endless_boards = always(() => !ui.current.boards.length || ui.current.boards.join() === 'distance-v1,score-v2');
