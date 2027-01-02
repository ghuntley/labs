import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&auto=1&q=min&ch=dinner-theatre&beat=31: finish the first chapter, go on to the second, skip a scene,
// leave, pick another chapter from the list and then join a live brawl.
export const through_the_story_and_into_a_brawl = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') return [or(!u.done ? c.play : u.ch === 'frog-king' ? c.together : c.chapters)];
  if (u.screen === 'results') return [or(u.done === 'dinner-theatre' ? c.next : c.quit)];
  if (u.screen === 'chapters') return [or(c.card)];
  if (u.screen === 'chapter') return [or(c.scene)];
  if (u.screen === 'together') return [or(c.brawl)];
  if (u.screen === 'failed') return [or(c.skipscene)];
  if (u.screen === 'paused') return [or(u.ch === 'royal-duties' && u.beat === 0 ? c.skipscene : c.quit)];
  if (u.screen === 'play' && u.ch === 'royal-duties') return [or(c.pause)];
  if (u.screen === 'play' && u.ch === 'frog-king') return [or(c.pause)];
  return ['Wait'];
});
export const first_chapter_is_finished = eventually(() => ui.current.done === 'dinner-theatre' && ui.current.stars >= 1).within(70, 'seconds');
export const second_chapter_follows = eventually(() => ui.current.ch === 'royal-duties' && ui.current.beat >= 1).within(85, 'seconds');
export const chapter_chosen_from_the_list = eventually(() => ui.current.ch === 'frog-king').within(100, 'seconds');
export const live_brawl_begins = eventually(() => ui.current.ch === 'brawl-v1' && ui.current.net === 'live' && ui.current.act === 'brawl').within(115, 'seconds');
export const cast_appears_on_stage = eventually(() => ui.current.figs > 0).within(60, 'seconds');
