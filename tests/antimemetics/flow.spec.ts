import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: play the prelude live, read its summary, carry on into
// Induction, then pick a chase, a keypad and a gunfight from the chapter list.
export const prelude_induction_chase_and_escape = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [u.runs < 4 ? or(c.chase || c.chapter) : or(c.lake || c.chapter2)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return [or(c.rgo)];
  if (u.scene === 2 || u.scene === 7 || u.scene === 12) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_live_office = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const prelude_is_investigated = eventually(() => ui.current.scene === 0 && ui.current.beat === 'find').within(40, 'seconds');
export const prelude_summary_lists_the_decision = eventually(() => ui.current.result && ui.current.chapter === 'prelude' && ui.current.final > 300 && ui.current.decided === 1).within(55, 'seconds');
export const reception_flows_into_the_office = eventually(() => ui.current.scene === 2 && ui.current.runs === 3).within(70, 'seconds');
export const chase_chosen_from_chapters_is_escaped = eventually(() => ui.current.scene === 6 && ui.current.runs === 5).within(90, 'seconds');
export const escape_from_the_lake_is_finished = eventually(() => ui.current.scene === 12 && ui.current.runs === 8).within(115, 'seconds');
