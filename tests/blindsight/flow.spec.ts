import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: cross the playground, wake aboard Theseus, finish the first chapter,
// carry on to the second, then pause and choose the First Wave from the chapter list.
export const playground_to_theseus_and_the_first_wave = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(c.wave || c.chapter)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return [or(c.rgo)];
  if (u.scene === 3) return [or(c.pause)];
  return ['Wait'];
});
export const joins_consensus = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const playground_leads_to_the_crypt = eventually(() => ui.current.playing && ui.current.scene === 1).within(40, 'seconds');
export const the_body_is_forced_back_to_life = eventually(() => ui.current.scene === 1 && ui.current.mode === 'hold' && ui.current.stage).within(60, 'seconds');
export const first_chapter_is_completed = eventually(() => ui.current.result && ui.current.won && ui.current.scene === 2 && ui.current.final >= 1000).within(85, 'seconds');
export const first_wave_chosen_from_chapters_is_flown = eventually(() => ui.current.scene === 8 && ui.current.mode === 'fly').within(115, 'seconds');
