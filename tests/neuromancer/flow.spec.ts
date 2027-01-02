import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: fly a raid with AI wingmen, leave, choose chapter 6,
// finish it, carry on and finish chapter 7, then return to the menu.
const reveal = registerCustomAction('revealChapter', async d => {
  d.querySelector('#chlist [data-ch="5"]')?.scrollIntoView({ block: 'center' });
});
export const raid_then_finish_two_chapters = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [c.ch5 || (u.dialog === 'dlg-ch' ? reveal() : u.close) || 'Wait'];
  if (u.screen === 'title') return u.runs === 0 ? [c.raid || 'Wait'] : u.runs === 1 ? [c.chapters || 'Wait'] : ['Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.mode === 'raid') return [u.score > 0 && u.crew === 3 && c.pause ? c.pause : 'Wait'];
  if (u.mode === 'chapterEnd') return [(u.ch === 5 ? c.go : c.endq) || 'Wait'];
  return ['Wait'];
});
export const raid_scores_with_wingmen = eventually(() => ui.current.mode === 'raid' && ui.current.crew === 3 && ui.current.score > 0).within(40, 'seconds');
export const chosen_chapter_starts = eventually(() => ui.current.live && ui.current.ch === 5).within(60, 'seconds');
export const first_chapter_is_finished = eventually(() => ui.current.mode === 'chapterEnd' && ui.current.ch === 5).within(90, 'seconds');
export const second_chapter_is_finished = eventually(() => ui.current.mode === 'chapterEnd' && ui.current.ch === 6).within(110, 'seconds');
export const returns_to_the_menu = eventually(() => ui.current.runs === 2 && ui.current.screen === 'title').within(118, 'seconds');
export const raid_course_is_drawn_with_wingmen = eventually(() => ui.current.world.startsWith('run:') && ui.current.cast === 2).within(40, 'seconds');
export const story_sets_are_drawn_with_their_cast = eventually(() => ui.current.ch === 6 && !!ui.current.world && !ui.current.world.startsWith('run:') && ui.current.cast >= 2).within(110, 'seconds');
export const conversations_are_framed = eventually(() => ui.current.shot === 1).within(110, 'seconds');
export const walking_is_followed = eventually(() => ui.current.follow === 1).within(110, 'seconds');
export const objectives_get_marked = eventually(() => ui.current.cues === 1).within(110, 'seconds');
