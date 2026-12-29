import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const one_bedtime_link = always(() => ui.current.listed);
export const scene_fits_and_locks_touch = always(() => !ui.current.ready || ui.current.canvas && ui.current.locked);
export const one_scene_with_a_way_forward = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  if (u.screen === 'paused') return u.view === 'hud' && u.modal.includes('paused') && !u.held;
  if (u.screen === 'play') return u.view === 'hud' && !!u.pad && !!u.pause && !!u.prompt && !u.modal.length;
  return u.view === u.screen && (u.screen === 'title' || u.screen === 'result') &&
    (!!u.modal.length || !!(u.screen === 'title' ? u.play : u.retry));
});
export const no_impossible_scores = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  if (!Number.isInteger(u.stars) || u.stars < 0 || u.stars > u.target || u.target < 20 || u.target > 85) return false;
  if (u.screen === 'play' || u.screen === 'paused') return u.combo >= 0 && u.combo <= u.stars &&
    u.multiplier === Math.min(4, 1 + Math.floor(u.combo / 5)) && u.score >= 60 * u.stars && u.score <= 400 * u.stars &&
    (!u.stars || u.accuracy >= 0 && u.accuracy <= 100);
  if (u.screen !== 'result') return true;
  const [perfect, great, good, miss] = u.results;
  const credit = perfect * 100 + great * 80 + good * 60;
  return u.total === u.stars && perfect + great + good === u.total && u.total + miss === u.target &&
    u.maxCombo <= u.total && u.finalScore >= credit && u.finalScore <= credit * 4 &&
    Math.abs(credit / u.target - u.finalAccuracy) < .101 && /^[SABCD]$/.test(u.grade) &&
    (!u.unlock.startsWith('Unlocked:') || u.finalAccuracy >= 60 && (!!u.next || !!u.modal.length));
});
export const four_levels_and_five_nights_unlock_in_order = always(() => {
  const u = ui.current;
  return !u.ready || u.levels === 'Easy,Medium,Hard,Expert' && u.levels.split(',').includes(u.difficulty) &&
    (!u.modal.includes('songs') || u.selected === 1 && u.locks.length === 5 && /^O+L*$/.test(u.locks));
});
export const at_most_four_cribs_and_no_offline_ghosts = always(() => {
  const u = ui.current;
  return !u.ready || (u.live === 'Solo' ? u.peers === 0 : u.peers <= 3 && u.live === `${u.peers + 1} live`);
});
export const reduced_motion_disables_both_effects = always(() => !ui.current.ready || !ui.current.reduced || ui.current.effectsOff);
