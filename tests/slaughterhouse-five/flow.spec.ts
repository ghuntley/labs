import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&m=cook&stay=campbell,nosleep: finish chapter 7, enter chapter 8, pick a
// conversation aboard the saucer from the chapter list, then play All at Once.
export const finish_a_chapter_jump_and_play_together = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.coop)];
  if (u.screen === 'select') return [or(c.whyme || c.chapter)];
  if (u.screen === 'paused') return [or(u.moment === 'campbell' ? c.tochapters : c.quit)];
  if (u.screen !== 'play') return ['Wait'];
  if (u.result) return u.coop ? ['Wait'] : [or(c.rgo)];
  if (u.moment === 'campbell' || u.moment === 'nosleep') return [or(c.pause)];
  return ['Wait'];
});
export const joins_other_travellers = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const sneaks_for_syrup = eventually(() => ui.current.moment === 'syrup' && ui.current.score > 0).within(30, 'seconds');
export const chapter_seven_is_finished = eventually(() => ui.current.result && ui.current.kicker === 'Chapter 7 complete' && ui.current.final >= 200).within(50, 'seconds');
export const saucer_is_reached_from_chapters = eventually(() => ui.current.moment === 'whyme' && ui.current.screen === 'play').within(70, 'seconds');
export const all_at_once_gathers_fragments = eventually(() => ui.current.coop && ui.current.score > 0).within(100, 'seconds');
