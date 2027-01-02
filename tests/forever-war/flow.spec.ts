import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: enlist and join the live Strike Force, pause and leave,
// pick "They're Here" from the chapter list, fight it to the end and go on.
const reveal = registerCustomAction('revealChapter', async d => {
  d.querySelector('#chlist [data-ch="contact"]')?.scrollIntoView({ block: 'center' });
});
export const enlist_leave_choose_and_finish = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => [a || 'Wait'];
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return or(u.close);
  if (u.screen === 'title') return or(u.runs ? c.chapters : c.play);
  if (u.screen === 'select') return or(c.chapter || reveal());
  if (u.screen === 'paused') return or(c.quit);
  if (u.screen === 'debrief') return or(c.dgo);
  if (u.runs === 1 && u.net.startsWith('Live')) return or(c.pause);
  return ['Wait'];
});
export const enlists_in_the_live_strike_force = eventually(() => ui.current.runs === 1 && ui.current.ci === 0 && ui.current.net.startsWith('Live')).within(30, 'seconds');
export const chapter_list_opens_a_later_war = eventually(() => ui.current.runs === 2 && ui.current.ci === 21 && ui.current.year === 2761 && ui.current.screen === 'play').within(50, 'seconds');
export const chosen_chapter_is_won = eventually(() => ui.current.screen === 'debrief' && ui.current.finalCi === 21 && ui.current.final >= 1000).within(100, 'seconds');
export const campaign_continues_to_the_next_chapter = eventually(() => ui.current.runs === 3 && ui.current.ci === 22 && ui.current.done === 1 && ui.current.screen === 'play').within(115, 'seconds');
