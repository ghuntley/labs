import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: explore the attic, finish the first chapter in the kitchen,
// carry on to the second, then pause and choose the void from the chapter list.
export const attic_kitchen_morning_and_void = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(c.void || c.chapter)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return [or(c.rgo)];
  if (u.scene === 2) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_shared_sky = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const attic_leads_to_the_kitchen = eventually(() => ui.current.playing && ui.current.scene === 1).within(40, 'seconds');
export const boots_come_off = eventually(() => ui.current.scene === 1 && ui.current.mode === 'hold' && ui.current.stage).within(60, 'seconds');
export const first_chapter_is_completed = eventually(() => ui.current.result && ui.current.won && ui.current.scene === 1 && ui.current.final >= 1000).within(80, 'seconds');
export const void_chosen_from_chapters_is_crossed = eventually(() => ui.current.scene === 10 && ui.current.name === 'The meadows of Uriel').within(115, 'seconds');
