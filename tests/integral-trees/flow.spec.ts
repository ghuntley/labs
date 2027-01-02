import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: finish a short skirmish, leave, choose chapter 6,
// finish it, carry on and finish chapter 7, then return to the menu.
const reveal = registerCustomAction('revealChapter', async d => {
  d.querySelector('#chlist [data-ch="6"]')?.scrollIntoView({ block: 'center' });
});
export const skirmish_then_finish_two_chapters = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [u.runs === 0 ? c.skirmish || 'Wait' : u.runs === 1 ? c.chapters || 'Wait' : 'Wait'];
  if (u.screen === 'warmenu') return [c.gosolo || 'Wait'];
  if (u.screen === 'chapters') return [c.ch6 || reveal()];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.screen === 'result') return [(u.rkicker === 'Chapter 6 complete' ? c.rgo : c.rquit) || 'Wait'];
  return ['Wait'];
});
export const skirmish_is_played = eventually(() => ui.current.mode === 'war' && ui.current.live && ui.current.riders === 10).within(40, 'seconds');
export const skirmish_ends = eventually(() => ui.current.mode === 'war' && ui.current.screen === 'result').within(60, 'seconds');
export const first_chapter_is_finished = eventually(() => ui.current.screen === 'result' && ui.current.rkicker === 'Chapter 6 complete').within(90, 'seconds');
export const second_chapter_is_finished = eventually(() => ui.current.screen === 'result' && ui.current.rkicker === 'Chapter 7 complete').within(112, 'seconds');
export const returns_to_the_menu = eventually(() => ui.current.runs === 3 && ui.current.screen === 'title').within(118, 'seconds');
