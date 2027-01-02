import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: play through gear, a strike and a choice, finish chapter 6,
// carry on through Donut's loot boxes in chapter 7 and return to the title.
export const play_through_two_chapters = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [u.runs ? 'Wait' : or(c.play)];
  if (u.screen === 'paused') return [or(c.resume)];
  if (u.mode === 'end') return [or(u.endCh === 6 ? c.next : c.endquit)];
  return ['Wait'];
});
export const gear_menu_and_choice_are_visited = eventually(() => ui.current.seen.includes('menu') && ui.current.seen.includes('ask') && ui.current.seen.includes('play')).within(50, 'seconds');
export const first_chapter_ends = eventually(() => ui.current.open.includes('end') && ui.current.endCh === 6 && ui.current.final > 0).within(65, 'seconds');
export const next_chapter_opens_loot = eventually(() => ui.current.ch === 7 && ui.current.runs === 2 && ui.current.seen.includes('boxes')).within(95, 'seconds');
export const second_chapter_ends = eventually(() => ui.current.open.includes('end') && ui.current.endCh === 7).within(110, 'seconds');
export const back_at_the_title = eventually(() => ui.current.runs === 2 && ui.current.screen === 'title').within(118, 'seconds');
