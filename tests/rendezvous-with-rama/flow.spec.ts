import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: play the first two chapters live, then pause in the
// third and choose Through the Hub from the chapter list.
export const two_chapters_then_through_the_hub = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(u.chosen === 'Through the Hub' ? c.chapgo : c.chapter)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return u.beat < 19 ? [or(c.rgo)] : ['Wait'];
  if (u.beat === 8) return [or(c.pause)];
  return ['Wait'];
});
const done = (i: number) => ui.current.result && ui.current.won && ui.current.beat === i && ui.current.final >= 500;
export const joins_the_live_expedition = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const spaceguard_is_founded = eventually(() => done(2) && ui.current.name === 'Spaceguard').within(45, 'seconds');
export const the_intruder_is_measured = eventually(() => done(6) && ui.current.name === 'Intruder').within(75, 'seconds');
export const chosen_chapter_enters_rama = eventually(() => done(20) && ui.current.name === 'Through the Hub').within(115, 'seconds');
