import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&keep=1: play chapter 4 live (a trial, a haul, a parley whose first answer is clicked),
// leave partway through the haul and resume it, finish the chapter, win a duel,
// then carry on into the chapters that follow.
export const trial_haul_resume_parley_and_duel = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs === 0 ? c.chapters : c.play)];
  if (u.screen === 'select') return u.runs === 0 ? [or(c.first || c.chapter)] : [or(c.duel || c.other)];
  if (u.screen === 'paused') return [or(u.runs === 2 ? c.quit : c.tochapters)];
  if (u.result) return [or(u.scene === '4.4' ? c.rquit : c.rgo)];
  if (u.scene === '4.2' && u.runs === 2 && u.mode === 'trek') return [or(c.pause)];
  if (u.mode === 'choice') return [or(c.sure || c.insight || c.choice)];
  return ['Wait'];
});
export const an_answer_is_offered = eventually(() => ui.current.mode === 'choice' && ui.current.choices >= 2).within(85, 'seconds');
export const reading_them_reveals_the_answer = eventually(() => !!ui.current.clicks.sure).within(90, 'seconds');
export const joins_the_other_travellers = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const the_web_is_woven = eventually(() => ui.current.scene === '4.2').within(40, 'seconds');
export const the_haul_is_resumed = eventually(() => ui.current.scene === '4.2' && ui.current.runs === 3 && ui.current.banner === 'Resuming').within(55, 'seconds');
export const the_haul_arrives = eventually(() => ui.current.scene === '4.3').within(75, 'seconds');
export const the_chapter_is_finished = eventually(() => ui.current.result && ui.current.won && ui.current.scene === '4.4' && ui.current.final >= 500).within(95, 'seconds');
export const a_duel_from_the_chapter_list_is_won = eventually(() => ui.current.scene === '9.5').within(118, 'seconds');
