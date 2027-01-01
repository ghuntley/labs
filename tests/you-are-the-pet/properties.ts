import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const listed_once_in_catalog = always(() => ui.current.listed);
export const stage_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.targets));
export const one_panel_per_screen = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want = u.screen === 'play' || u.screen === 'paused' ? '' : u.screen;
  return u.panels === want && (u.screen !== 'play' || u.pauseShown) && (u.screen === 'play' || u.screen === 'paused' || !u.pauseShown);
});
export const vitals_stay_in_range = always(() => {
  const u = ui.current;
  if (!u.ready || !u.inWorld) return true;
  return Number.isInteger(u.score) && u.score >= 0 && u.score <= 9999999 && u.hearts >= 0 && u.hearts <= 5 &&
    u.tummy >= 0 && u.tummy <= 100 && u.fun >= 0 && u.fun <= 100 && u.zaps >= 0 && u.zaps <= 5 &&
    u.x >= 0 && u.x <= u.width && u.y >= -1 && u.y <= 500 && ['away', 'arrive', 'choose', 'press', 'watch', 'leave'].includes(u.owner);
});
export const solo_screens_agree = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'solo') return true;
  if (u.screen === 'title') return !u.inWorld;
  if (u.day < 1 || u.day > 5) return false;
  if (u.screen === 'card') return u.goals === 3 && u.muts === u.day - 1 && u.hearts > 0;
  if (u.screen === 'evolve') return u.choices === 3 && u.day < 5 && u.muts === u.day - 1;
  if (u.screen === 'over') return u.hearts === 0;
  if (u.screen === 'ending') return u.runs > 0 && u.final === u.score;
  return u.hearts >= 0;
});
export const roommates_are_bounded = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'party' || !u.inWorld) return true;
  return u.pets >= 1 && u.pets <= 6 && u.peers <= 5 && u.hearts <= 3 && u.score <= 150000 && (u.screen !== 'podium' || (u.rows >= 1 && u.phase === 'over'));
});
export const exactly_one_colour_worn = always(() => !ui.current.ready || ui.current.modal !== 'closetMenu' || ui.current.worn === 1);
