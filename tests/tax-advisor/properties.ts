import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const listed_once_in_catalog = always(() => ui.current.listed);
export const exactly_one_screen_matches_state = always(() => {
  const u = ui.current;
  if (!u.screen) return true;
  return u.screen === 'play' ? u.screens.length === 0 : u.screens.length === 1 && u.screens[0] === u.screen;
});
export const surface_locked_and_disclaimer_present = always(() => !ui.current.screen || (ui.current.locked && ui.current.disclaimer));
export const menus_fit_and_buttons_are_tappable = always(() => !ui.current.screen || (ui.current.fits && ui.current.small.length === 0));
export const run_state_stays_in_bounds = always(() => {
  const u = ui.current;
  if (!u.screen || u.screen === 'title') return true;
  return Number.isInteger(u.score) && u.score >= 0 && u.score <= 2_000_000 && u.score % 5 === 0 &&
    u.hearts >= 0 && u.hearts <= 8 && u.cards >= 0 && u.cards <= 2 && u.shift >= 0 && u.shift <= 4 &&
    u.streak >= 0 && u.streak <= u.judged && u.lookups >= 0 && u.lookups <= 4 && u.mates >= 0 && u.mates <= 3;
});
export const screens_follow_the_phase = always(() => {
  const u = ui.current;
  if (u.screen === 'clear') return u.phase === 'clear' && u.perks === 3 && u.shift < 4;
  if (u.screen === 'brief') return u.phase === 'intro';
  if (u.screen === 'end') return (u.phase === 'won' ? u.hearts > 0 && u.shift === 4 : u.phase === 'lost' && u.hearts === 0) && u.endScore === u.score;
  if (u.screen === 'title') return u.phase === '';
  if (u.phase === 'play' && u.hearts === 0) return u.fix || u.review !== '';
  return true;
});
export const no_cards_during_fact_check = always(() => !ui.current.review || ui.current.cards === 0);
export const reduced_motion_zeroes_shake = always(() => ui.current.overlay !== 'settings' || !ui.current.calm || (ui.current.shake === 0 && ui.current.shakeLocked));
