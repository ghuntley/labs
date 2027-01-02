import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: fight in a sweep beside the AI partner, leave, choose
// chapter 20, finish it, carry on and finish chapter 21, then return to the menu.
const reveal = registerCustomAction('revealChapter', async d => {
  d.querySelector('#chlist [data-ch="20"]')?.scrollIntoView({ block: 'center' });
});
export const sweep_then_finish_two_chapters = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [c.ch20 || (u.dialog === 'dlg-ch' ? reveal() : u.close) || 'Wait'];
  if (u.screen === 'title') return u.runs === 0 ? [c.sweep || 'Wait'] : u.runs === 1 ? [c.chapters || 'Wait'] : ['Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.goalKind === 'sweep') return [u.score > 0 && u.crew === 2 && c.pause ? c.pause : 'Wait'];
  if (u.mode === 'end') return [(u.ch === 20 ? c.go : c.endq) || 'Wait'];
  return ['Wait'];
});
export const sweep_scores_with_a_partner = eventually(() => ui.current.goalKind === 'sweep' && ui.current.crew === 2 && ui.current.score > 0).within(40, 'seconds');
export const chosen_chapter_starts = eventually(() => ui.current.live && ui.current.ch === 20).within(60, 'seconds');
export const first_chapter_is_finished = eventually(() => ui.current.mode === 'end' && ui.current.ch === 20).within(80, 'seconds');
export const second_chapter_is_finished = eventually(() => ui.current.mode === 'end' && ui.current.ch === 21).within(110, 'seconds');
export const returns_to_the_menu = eventually(() => ui.current.runs === 3 && ui.current.screen === 'title').within(118, 'seconds');
