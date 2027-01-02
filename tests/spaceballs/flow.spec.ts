import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?demo=1: pick a chapter, play it to the end, carry on into the next, then quit and find it saved.
export const finish_a_chapter_and_resume = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.screen === 'loading') return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'menu') return u.wrapped ? ['Wait'] : [or(c.mScenes)];
  if (u.screen === 'scenes') return [or(c.first || c.opening || c.gunners)];
  if (u.screen === 'results') return [or(c.rNext)];
  if (u.screen === 'paused') return [or(c.pQuit)];
  if (u.screen === 'play') return u.wrapped && u.ch === 5 && u.si >= 1 ? [or(c.pauseBtn)] : ['Wait'];
  return [or(c.back)];
});
export const joins_the_live_audience = eventually(() => ui.current.live >= 1).within(30, 'seconds');
export const earns_spacebucks_in_play = eventually(() => ui.current.screen === 'play' && ui.current.score > 0).within(50, 'seconds');
export const chosen_chapter_is_wrapped = eventually(() => ui.current.wrapped >= 1 && ui.current.final >= 2000).within(80, 'seconds');
export const next_chapter_follows = eventually(() => ui.current.screen === 'play' && ui.current.ch === 5).within(95, 'seconds');
export const progress_can_be_continued = eventually(() => ui.current.screen === 'menu' && ui.current.wrapped >= 1 && ui.current.canContinue).within(115, 'seconds');
export const dialogue_is_covered_in_close_shots = eventually(() => ['close', 'mcu', 'ots', 'ecu'].includes(ui.current.shot)).within(60, 'seconds');
