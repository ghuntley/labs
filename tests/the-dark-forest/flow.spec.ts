import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: play the first two chapters live, then pause in the
// fourth and choose The Unfinished Carrier from the chapter list.
export const two_chapters_then_the_carrier = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(u.chosen === 'The Unfinished Carrier' ? c.chapgo : c.chapter)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return u.beat < 6 ? [or(c.rgo)] : ['Wait'];
  if (u.beat === 9) return [or(c.pause)];
  return ['Wait'];
});
const done = (i: number) => ui.current.result && ui.current.won && ui.current.beat === i && ui.current.final >= 500;
export const joins_the_live_fleet = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const the_axioms_are_heard = eventually(() => done(2) && ui.current.name === 'The Ant and the Axioms').within(50, 'seconds');
export const trisolaris_learns_fear = eventually(() => done(5) && ui.current.name === 'Think and Say').within(80, 'seconds');
export const chosen_chapter_founds_the_space_force = eventually(() => done(8) && ui.current.name === 'The Unfinished Carrier').within(115, 'seconds');
