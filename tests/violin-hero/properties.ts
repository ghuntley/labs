import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const bowstorm_listed_once = always(() => ui.current.listed);
export const stage_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.targets));

export const one_panel_per_screen = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want = ['title', 'setlist', 'loading', 'results'].includes(u.screen) ? u.screen : '';
  return u.panels === want && u.pauseShown === (u.screen === 'play') &&
    (u.screen !== 'paused' || u.modal === 'pauseMenu' || u.modal === 'settingsMenu') &&
    (u.screen !== 'play' || u.modal === '');
});

export const performance_numbers_agree = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  return Number.isInteger(u.score) && u.score >= 0 && u.score <= 2000000 && u.combo >= 0 && u.combo <= u.hits &&
    u.judged === u.hits + u.miss && u.judged <= u.total && u.crowd >= 0 && u.crowd <= 100 &&
    u.charge >= 0 && u.charge <= 100 && u.mult >= 1 && u.mult <= 8 && u.held >= 0 && u.stars >= 0 && u.stars <= 100;
});

export const multiplier_follows_the_streak = always(() => {
  const u = ui.current;
  return !u.ready || u.mult === Math.min(4, 1 + Math.floor(u.combo / 8)) * (u.cresc ? 2 : 1);
});

export const setlist_has_one_choice = always(() => {
  const u = ui.current;
  return !u.ready || u.screen !== 'setlist' || u.loading || (u.picked === 11 && (u.level !== 'easy' || u.style === 'quick'));
});

export const results_match_the_run = always(() => {
  const u = ui.current;
  if (!u.ready || u.screen !== 'results' || u.loading) return true;
  if (u.mode === 'live') return u.final >= 0 && u.heading !== '';
  return u.final === u.score && u.stats === 8 && u.finalStars >= 0 && u.finalStars <= 5 && u.rows === 0 &&
    (u.heading !== 'Cut short' || u.finalStars === 0);
});

export const quartet_is_bounded = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'live' || u.screen !== 'play') return true;
  return u.mates <= 3 && u.peers <= 3 && u.harmony >= 0 && u.harmony <= 100 && (u.net === 'live' || u.peers === 0);
});

export const one_soloist_chosen = always(() => !ui.current.ready || ui.current.modal !== 'rosterMenu' || ui.current.roster === 1);
