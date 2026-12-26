import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const one_active_screen_and_touch_safe_controls = always(() => {
  const u = ui.current;
  return !u.ready || (u.locked && u.targets && u.playing === (u.screen === 'play') &&
    u.title === (u.screen === 'title') && u.panel === (!u.playing && !u.title));
});
export const motion_switch_matches_effects_in_help_and_pause = always(() => {
  const u = ui.current;
  return !u.ready || (u.motion === (u.screen === 'help' || u.screen === 'paused') &&
    u.pressed === u.reduced && ['true', 'false'].includes(u.reduced!));
});
export const needle_and_distance_stay_on_the_rail = always(() => {
  const u = ui.current;
  return !u.playing || (u.needle >= 0 && u.needle <= 100 && u.speed >= 0 &&
    u.distance >= 0 && u.distance <= u.length && !!u.clicks.pause);
});
export const only_one_lean_and_only_during_landing_or_grinding = always(() => {
  const u = ui.current;
  return !u.playing || (u.on <= 1 && (!u.on || u.arrows) && (!u.arrows || u.grinding || /Ollie!$/.test(u.cue ?? '')));
});
export const launch_prompt_and_retry_never_inherit_a_lean = always(() => {
  const u = ui.current;
  return !u.runway || (!u.on && !u.arrows && !u.distance && (u.speed > 0 || (u.needle === 0 && u.prompt === 'Hold to push')) &&
    (u.prompt !== 'Release!' || (u.needle >= 72 && u.needle <= 93)));
});
