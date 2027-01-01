import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const leapfrog_listed_once = always(() => ui.current.listed);
export const stage_locks_touch_when_ready = always(() => !ui.current.ready || ui.current.locked);
export const score_and_lives_stay_in_range = always(() => {
  const u = ui.current;
  if (!u.ready || u.screen === 'title') return true;
  return Number.isInteger(u.score) && u.score >= 0 && u.lives >= 0 && u.lives <= 3;
});
export const live_label_is_solo_or_count = always(() => {
  const u = ui.current;
  return !u.ready || /^(Solo|[1-8] live)$/.test(u.live);
});
export const screens_are_exclusive = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  if (u.screen === 'title') return u.title && !u.result;
  if (u.screen === 'result') return u.result && !u.title;
  if (u.screen === 'paused') return !u.title && !u.result;
  return u.screen === 'play' && !u.title && !u.result;
});
export const reduced_motion_zeroes_effects = always(() => !ui.current.ready || !ui.current.reduced || ui.current.effectsOff);
