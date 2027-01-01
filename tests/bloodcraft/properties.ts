import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const catalogue_lists_the_game = always(() => ui.current.listed);
export const renderer_starts = always(() => !ui.current.error);
export const one_screen_at_a_time = always(() => {
  const u = ui.current;
  if (!u.ready || !u.onGame) return true;
  if (u.screen === 'title') return u.title && !u.hud && !u.modal;
  if (u.screen === 'play') return u.hud && !u.title && !u.modal;
  return u.screen === 'paused' && u.modal && u.title !== u.hud;
});
export const vitals_stay_in_bounds = always(() => {
  const u = ui.current;
  if (u.screen !== 'play' || !u.maxhp) return true;
  return u.hp >= 0 && u.hp <= u.maxhp + 1 && u.ess >= 0 && u.ess <= 100 && u.lvl >= 1 && u.lvl <= 10 && u.xp >= 0 && u.ichor >= 0 && (u.alive === 1) === (u.hp > 0);
});
export const hero_stays_in_the_vale = always(() => {
  const u = ui.current;
  return u.screen !== 'play' || (u.x > -125 && u.x < 130 && u.z > -165 && u.z < 140);
});
export const party_and_bar_are_consistent = always(() => {
  const u = ui.current;
  if (u.screen !== 'play' || !u.maxhp) return true;
  return u.slots === 8 && u.party !== 1 && u.party <= 4 && u.frames === Math.max(0, u.party - 1) && u.peers <= 7;
});
export const at_most_one_window = always(() => !(ui.current.dialog && ui.current.panel));
