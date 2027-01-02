import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&keep=1: solve a case with Gwen, leave, choose chapter 14,
// finish it, carry on into chapter 15, then return to the menu and find the place kept.
const reveal = registerCustomAction('revealChapter', async d => {
  d.querySelector('[data-ch="14"]')?.scrollIntoView({ block: 'center' });
});
export const solve_a_case_then_play_on = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.sheet) return [c.ch14 || (u.sheet === 'chapters' ? reveal() : u.close) || 'Wait'];
  if (u.screen === 'title') return u.runs === 0 ? [c.coop || 'Wait'] : u.runs === 1 ? [c.chapters || 'Wait'] : ['Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.screen === 'result') return [c.next || 'Wait'];
  if (u.mode === 'case') return [u.cases > 0 && c.pauseb ? c.pauseb : 'Wait'];
  if (u.ch === 15) return [c.pauseb || 'Wait'];
  return ['Wait'];
});
export const case_is_solved = eventually(() => ui.current.cases > 0).within(45, 'seconds');
export const chosen_chapter_starts = eventually(() => ui.current.live && ui.current.ch === 14).within(70, 'seconds');
export const chapter_is_finished = eventually(() => ui.current.screen === 'result' && ui.current.final > 0).within(100, 'seconds');
export const next_chapter_follows = eventually(() => ui.current.ch === 15).within(110, 'seconds');
export const place_is_kept = eventually(() => ui.current.runs === 3 && ui.current.screen === 'title' && ui.current.playLabel === 'Continue' && ui.current.mark?.[0] === 15 && ui.current.chaps.startsWith('1 of 23')).within(118, 'seconds');
