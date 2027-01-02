import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: work one live round at the checkpoint, leave, then
// play chapter 3 from the chapter list through its interview to the end.
export const work_a_round_then_finish_a_chapter = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog === 'dlg-chapters') return [u.ch3 || 'Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.chapters : c.wedge) || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.runs === 1 && u.xp > 0 && u.net.startsWith('Live')) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_checkpoint = eventually(() => ui.current.live && ui.current.net.startsWith('Live') && ui.current.peers >= 2).within(30, 'seconds');
export const a_round_is_judged = eventually(() => ui.current.runs === 1 && ui.current.xp > 0).within(70, 'seconds');
export const chapter_three_starts = eventually(() => ui.current.chapter === 3 && ui.current.screen === 'play').within(80, 'seconds');
export const an_interview_is_held = eventually(() => ui.current.chapter === 3 && ui.current.mode === 'vk' && ui.current.log >= 1).within(100, 'seconds');
export const chapter_three_is_finished = eventually(() => ui.current.done === 3).within(115, 'seconds');
