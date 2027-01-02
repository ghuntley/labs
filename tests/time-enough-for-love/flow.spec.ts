import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&keep=1: drive the wagon in chapter 8 live, leave partway
// and resume it, finish the chapter, win a duel, then carry on into the flight.
export const wagon_resume_chapter_and_duel = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs === 0 ? c.chapters : c.play)];
  if (u.screen === 'select') return u.runs === 0 ? [or(c.first || c.chapter)] : [or(c.duel || c.other)];
  if (u.screen === 'paused') return [or(u.runs === 1 ? c.quit : c.tochapters)];
  if (u.result) return [or(u.scene === '8.4' ? c.rquit : c.rgo)];
  if (u.scene === '8.2' && u.runs === 1 && u.mode === 'trek' && u.progress > 5) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_other_travellers = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const the_wagon_is_resumed = eventually(() => ui.current.scene === '8.2' && ui.current.runs === 2 && ui.current.banner === 'Resuming').within(45, 'seconds');
export const the_wagon_arrives = eventually(() => ui.current.scene === '8.3').within(70, 'seconds');
export const the_chapter_is_finished = eventually(() => ui.current.result && ui.current.won && ui.current.scene === '8.4' && ui.current.final >= 500).within(90, 'seconds');
export const a_duel_from_the_chapter_list_is_won = eventually(() => ui.current.scene === '3.3').within(118, 'seconds');
