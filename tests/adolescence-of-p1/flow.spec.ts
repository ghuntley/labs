import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: take a city on the co-op map with two helpers, leave, choose
// chapter 16, finish it, carry on and finish chapter 17, then return to the menu.
const reveal = registerCustomAction('revealChapter', async d => {
  d.querySelector('#chlist [data-ch="15"]')?.scrollIntoView({ block: 'center' });
});
export const coop_then_finish_two_chapters = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [c.ch15 || (u.dialog === 'dlg-ch' ? reveal() : u.close) || 'Wait'];
  if (u.screen === 'title') return u.runs === 0 ? [c.coop || 'Wait'] : u.runs === 1 ? [c.chapters || 'Wait'] : ['Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.mode === 'coop') return [u.score > 0 && u.crew === 3 && c.pause ? c.pause : 'Wait'];
  if (u.mode === 'end') return [(u.ch === 15 ? c.go : c.endq) || 'Wait'];
  return ['Wait'];
});
export const coop_scores_with_helpers = eventually(() => ui.current.mode === 'coop' && ui.current.crew === 3 && ui.current.score > 0).within(40, 'seconds');
export const chosen_chapter_starts = eventually(() => ui.current.live && ui.current.ch === 15).within(60, 'seconds');
export const first_chapter_is_finished = eventually(() => ui.current.mode === 'end' && ui.current.ch === 15).within(90, 'seconds');
export const second_chapter_is_finished = eventually(() => ui.current.mode === 'end' && ui.current.ch === 16).within(110, 'seconds');
export const returns_to_the_menu = eventually(() => ui.current.runs === 2 && ui.current.screen === 'title').within(118, 'seconds');
