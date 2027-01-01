import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const bomber_listed_once = always(() => ui.current.listed);
export const canvas_stays_touch_locked = always(() => !ui.current.screen || ui.current.locked);
export const hud_counts_never_negative = always(() => {
  const u = ui.current;
  if (u.screen !== 'play' && u.screen !== 'over' && u.screen !== 'pause') return true;
  return u.alive >= 0 && u.round >= 1 && u.players >= 2 && u.players <= 10 && u.wins >= 0 && u.kills >= 0;
});
export const living_never_exceed_roster = always(() => {
  const u = ui.current;
  return u.screen !== 'play' || u.alive <= u.players;
});
