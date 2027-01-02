import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: choose chapter 2, finish it, go on into chapter 3, then leave for League Night.
export const chapter_then_league_night = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs ? c.league : c.chapters)];
  if (u.screen === 'select') return [or(c.ch1)];
  if (u.screen === 'paused') return [or(c.quit)];
  if (u.result) return [or(c.rgo)];
  if (u.ch === 2) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_live_company = eventually(() => ui.current.net.startsWith('Live')).within(40, 'seconds');
export const chosen_chapter_starts = eventually(() => ui.current.playing && ui.current.ch === 1 && ui.current.name.startsWith('2.')).within(40, 'seconds');
export const chosen_chapter_is_finished = eventually(() => ui.current.result && ui.current.won && ui.current.ch === 1 && ui.current.final >= 250).within(120, 'seconds');
export const next_chapter_follows = eventually(() => ui.current.ch === 2 && ui.current.name.startsWith('3.')).within(140, 'seconds');
export const league_night_goes_live = eventually(() => ui.current.ch === 63 && ui.current.net.startsWith('Live')).within(170, 'seconds');
