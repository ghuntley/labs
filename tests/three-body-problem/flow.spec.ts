import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: play the first chapter live, read its summary, carry on
// into the second, then pick two more scenes from the chapter list.
export const first_chapter_then_two_from_the_list = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [u.runs < 6 ? or(c.heli || c.chapter2) : or(c.hall || c.chapter3)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return [or(c.rgo)];
  if (u.scene === 4 || u.scene === 9 || u.scene === 11) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_live_observatory = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const first_choice_is_offered = eventually(() => ui.current.scene === 1 && (ui.current.ask || ui.current.picks > 0)).within(45, 'seconds');
export const chapter_summary_lists_the_decision = eventually(() => ui.current.result && ui.current.chapter === 'madness' && ui.current.final > 300 && ui.current.decided === 1).within(65, 'seconds');
export const summary_leads_into_the_next_chapter = eventually(() => ui.current.scene === 4 && ui.current.runs === 5).within(75, 'seconds');
export const scene_chosen_from_chapters_is_finished = eventually(() => ui.current.scene === 9 && ui.current.runs === 7).within(95, 'seconds');
export const another_chapter_is_played_through = eventually(() => ui.current.scene === 11 && ui.current.runs === 9).within(115, 'seconds');
