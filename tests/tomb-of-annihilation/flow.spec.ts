import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=flow: begin the story and reach the harbor, then choose the last
// level of the tomb from the chapter list, solve its puzzle, win the final battles and see the end.
export const from_the_summons_to_the_end = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'create') return [or(c.cgo)];
  if (u.screen === 'select') return [or(c.level6 || c.last)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.runs === 1 && u.site === 'harbor') return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_shared_chult = eventually(() => ui.current.net.startsWith('Live')).within(40, 'seconds');
export const the_summons_leads_to_the_harbor = eventually(() => ui.current.site === 'harbor' && ui.current.chose > 0).within(50, 'seconds');
export const the_last_level_is_chosen = eventually(() => ui.current.site === 'level6' && ui.current.lvl >= 10).within(70, 'seconds');
export const a_puzzle_is_solved = eventually(() => ui.current.trials > 0).within(80, 'seconds');
export const the_final_battles_are_won = eventually(() => ui.current.fights >= 2).within(105, 'seconds');
export const the_curse_is_broken = eventually(() => ui.current.won && ui.current.screen === 'ending').within(115, 'seconds');
