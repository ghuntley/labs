import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const farty_bird_listed_once = always(() => ui.current.listed);
export const stage_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.targets));
export const flight_numbers_stay_in_range = always(() => {
  const u = ui.current;
  return !u.ready || (Number.isInteger(u.score) && u.score >= 0 && u.score <= 9999999 && u.gates >= 0 &&
    u.gas >= 0 && u.gas <= 99 && u.mult >= 1 && u.mult <= 5 && u.y >= 0 && u.y <= 640 && u.score >= u.gates * 10);
});
export const one_panel_per_screen = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want = ['title', 'over', 'podium'].includes(u.screen) ? u.screen : '';
  return u.panels === want && u.pauseShown === ['ready', 'play', 'dead'].includes(u.screen) &&
    (u.screen !== 'paused' || u.modal === 'pauseMenu' || u.modal === 'settingsMenu');
});
export const solo_states_agree = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'solo') return true;
  if (u.screen === 'ready') return u.score === 0 && u.toots === 0 && u.alive;
  if (u.screen === 'play') return u.alive && u.toots > 0;
  if (u.screen === 'dead') return !u.alive;
  if (u.screen === 'over') return !u.alive && u.final === u.score && u.finalBest >= u.score && u.goals === 3 && u.runs > 0;
  return u.screen === 'paused';
});
export const flock_is_bounded = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'battle') return true;
  return u.flock >= 1 && u.flock <= 8 && u.peers <= 7 && (u.net === 'live' || u.phase === 'over' || u.peers === 0) &&
    (u.screen !== 'podium' || u.rows >= 1);
});
export const exactly_one_bird_and_hat = always(() => !ui.current.ready || ui.current.modal !== 'wardrobeMenu' || ui.current.picked === 2);
