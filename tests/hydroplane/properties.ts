import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const listed_first = always(() => ui.current.listed);
export const only_one_screen = always(() => !ui.current.screen || ui.current.screen === ui.current.visible);
export const touch_safe = always(() => !ui.current.screen || ui.current.zoom && ui.current.sized);
export const directions_are_unambiguous_and_release_outside_play = always(() => {
  const { ready, drive, held } = ui.current;
  if (!ready) return true;
  return (drive || !held.length) && !(held.includes('left') && held.includes('right')) &&
    !(held.includes('up') && held.includes('down'));
});
export const both_motion_controls_match_the_display = always(() => {
  const u = ui.current;
  return !u.ready || (u.motion === u.reduced && u.pauseMotion === u.reduced &&
    (!u.systemReduced || u.reduced) && (!u.reduced || u.stampAnimation === 'none'));
});
export const menu_starts_a_valid_run = always(() => {
  const u = ui.current;
  return u.screen !== 'title' || (u.career !== u.showdown && u.cash >= 0 && u.cash <= 1e9 &&
    /^Stage \d+ · \d+ m gap$/.test(u.stage) && !!u.car && (u.panel || !!u.clicks.play) &&
    (u.busy ? u.play === 'Loading…' : u.locked ? /^Unlock /.test(u.play) && u.career : u.play === 'Play'));
});
export const play_waits_for_a_working_renderer = always(() => {
  const u = ui.current;
  if (!u.screen) return true;
  if (u.busy) return !u.ready && u.screen === 'title' && !!u.clicks.play;
  return u.screen === 'title' || u.ready;
});
export const three_categories = always(() => !ui.current.categories.length ||
  ui.current.categories.join(',') === 'distance-v1,score-v1,crossings-v1');
export const instruments_follow_the_course = always(() => {
  const u = ui.current;
  if (u.screen !== 'hud') return true;
  return u.speed >= 0 && u.speed < 850 && u.remaining >= 0 && u.distance >= 0 &&
    u.boost >= 0 && u.boost <= 1 && Number.isFinite(u.angle) && u.drive !== !!u.stamp &&
    (u.stamp !== '✓' || u.remaining === 0) && (!u.showdown || u.distance + u.remaining === 175);
});
export const outcomes_match_distance_and_destruction = always(() => {
  const u = ui.current;
  if (u.screen !== 'result') return true;
  return u.score >= u.metres * 10 + u.wreck && u.metres === u.distance && !!u.clicks.advance && !!u.clicks.home &&
    (u.verdict === '✓' ? u.wreck > 0 && u.remaining === 0 : u.verdict === '✗' && !u.wreck) &&
    (u.showdown ? /^[✓✗]+·*$/.test(u.marks) && u.marks.length === 11 && u.earnings.startsWith(`${u.marks.split('✓').length - 1} / 11`)
      : !u.marks && u.earnings.startsWith('+$'));
});
