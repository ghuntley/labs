import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: perform the prelude live, explore the cabin, fly to the
// treeship, then pause and pick a brawl from the chapter list.
export const prelude_cabin_flight_and_brawl = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(c.fight || c.chapter)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return u.runs < 4 ? [or(c.rgo)] : ['Wait'];
  if (u.scene === 3 && u.runs === 4) return [or(c.pause)];
  return ['Wait'];
});
const done = (i: number) => ui.current.result && ui.current.won && ui.current.scene === i && ui.current.final >= 500;
export const joins_the_live_pilgrimage = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const prelude_is_performed = eventually(() => done(0) && ui.current.mode === 'rhythm').within(45, 'seconds');
export const cabin_is_explored = eventually(() => done(1) && ui.current.mode === 'explore').within(65, 'seconds');
export const flight_reaches_the_treeship = eventually(() => done(2) && ui.current.mode === 'flight').within(90, 'seconds');
export const brawl_chosen_from_chapters_is_won = eventually(() => ui.current.result && ui.current.won && ui.current.mode === 'brawl' && ui.current.name === "Cicero's").within(115, 'seconds');
