import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&keep=1: play chapter 1 live (the drill, the drop, a trial),
// leave partway down the shaft and resume it, finish the chapter, then explore
// and brawl in chapter 3 and carry on into the chapters that follow.
export const drill_drop_resume_trial_and_brawl = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs === 0 ? c.chapters : c.play)];
  if (u.screen === 'select') return u.runs === 0 ? [or(c.first || c.chapter)] : [or(c.duel || c.other)];
  if (u.screen === 'paused') return [or(u.runs === 1 ? c.quit : c.tochapters)];
  if (u.result) return [or(u.scene === '1.3' ? c.rquit : c.rgo)];
  if (u.scene === '1.2' && u.runs === 1 && u.mode === 'drop') return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_pack = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const the_drill_is_worked = eventually(() => ui.current.scene === '1.2' && ui.current.mode === 'drill').within(40, 'seconds');
export const the_drop_is_resumed = eventually(() => ui.current.scene === '1.2' && ui.current.runs === 2 && ui.current.banner === 'Resuming').within(60, 'seconds');
export const the_drop_lands = eventually(() => ui.current.scene === '1.3').within(75, 'seconds');
export const the_chapter_is_finished = eventually(() => ui.current.result && ui.current.won && ui.current.scene === '1.3' && ui.current.final >= 300).within(90, 'seconds');
export const a_brawl_from_the_chapter_list_is_won = eventually(() => ui.current.scene === '3.1' && ui.current.result && ui.current.won).within(118, 'seconds');
