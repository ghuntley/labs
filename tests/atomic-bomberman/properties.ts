import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const inGame = () => ['play', 'pause', 'scores'].includes(ui.current.screen);

export const listed_once_in_catalog = always(() => ui.current.listed);
export const no_script_errors = always(() => !ui.current.screen || ui.current.screen === 'loading' || ui.current.errors === 0);
export const one_screen_at_a_time = always(() => {
  const u = ui.current;
  if (!u.screen || u.screen === 'loading') return true;
  return u.screen === 'play' ? u.screens.length === 0 : u.screens.length === 1 && u.screens[0] === u.screen;
});
export const surface_locked_and_buttons_tappable = always(() => !ui.current.screen || (ui.current.locked && ui.current.small === '' && !ui.current.overflow));
export const hud_matches_the_arena = always(() => {
  const u = ui.current;
  if (!inGame()) return u.screen !== 'title' || !u.hud;
  return u.hud && u.players >= 2 && u.players <= 10 && u.roster === u.players && u.alive >= 0 && u.alive <= u.players &&
    u.players - u.dead === u.alive && u.round >= 1 && /^\d+:\d\d$/.test(u.clock) && u.bombs >= 0 && u.bombs <= 80;
});
export const bomber_stays_in_bounds = always(() => {
  const u = ui.current;
  if (u.screen !== 'play' || u.state !== 'alive') return true;
  return u.px >= -0.01 && u.px <= 14.01 && u.py >= -0.01 && u.py <= 10.01;
});
export const scoreboard_lists_everyone = always(() => {
  const u = ui.current;
  return u.screen !== 'scores' || (u.scores === u.players && ['score', 'final'].includes(u.phase));
});
