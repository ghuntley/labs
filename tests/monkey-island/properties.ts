import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const gibber_isle_listed_once = always(() => ui.current.listed);
export const stage_locks_touch = always(() => !ui.current.screen || ui.current.locked);
export const one_screen_at_a_time = always(() => {
  const u = ui.current;
  if (!u.screen) return true;
  if (u.screen === 'title') return u.title && !u.hud && !u.end;
  if (u.screen === 'end') return u.end && !u.title && !u.hud;
  return u.screen === 'play' && u.hud && !u.title && !u.end;
});
export const progress_stays_in_range = always(() => {
  const u = ui.current;
  return u.screen !== 'play' || (u.progress >= 0 && u.progress <= 20 && u.goals >= 0 && u.goals <= 3 && u.goalText === `${u.goals}/3`);
});
export const satchel_is_consistent = always(() => {
  const u = ui.current;
  return u.screen !== 'play' || (u.items.length === u.count && new Set(u.items).size === u.items.length && u.items.includes('lens') && u.held.length <= 1);
});
export const held_item_is_named = always(() => ui.current.screen !== 'play' || !ui.current.held.length || ui.current.sentence.startsWith('Use '));
export const choices_only_while_busy = always(() => {
  const u = ui.current;
  if (!u.choosing) return u.options.length === 0;
  return u.screen === 'play' && u.options.length > 0 && new Set(u.options).size === u.options.length;
});
export const conversations_can_be_left = always(() => ui.current.choosing !== 'talk' || ui.current.options.includes('bye'));
export const duel_choices_need_a_duel = always(() => !['attack', 'defend'].includes(ui.current.choosing) || !!ui.current.duel);
export const panels_fit_the_window = always(() => !ui.current.screen || ui.current.fits);
export const reduced_motion_stills_effects = always(() => !ui.current.calm || ui.current.still);
export const final_score_in_range = always(() => ui.current.screen !== 'end' || (ui.current.score > 0 && ui.current.score <= 5000));
