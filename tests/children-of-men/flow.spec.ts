import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: choose chapter 5, finish it, go on
// into chapter 6, then leave for a leaflet round.
export const chapter_then_leaflet_round = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs ? c.run : c.chapters)];
  if (u.screen === 'select') return [or(c.ch5)];
  if (u.screen === 'paused') return [or(c.quit)];
  if (u.result) return u.scene < 0 ? ['Wait'] : [or(c.rgo)];
  if (u.scene === 17) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_live_company = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const chosen_chapter_is_finished = eventually(() => ui.current.result && ui.current.won && ui.current.scene === 16 && ui.current.final >= 500).within(60, 'seconds');
export const next_chapter_follows = eventually(() => ui.current.scene === 17 && ui.current.name.startsWith('6.')).within(75, 'seconds');
export const leaflets_are_posted = eventually(() => ui.current.scene === -1 && ui.current.got >= 3 && ui.current.net.startsWith('Live')).within(100, 'seconds');
export const leaflet_round_is_won = eventually(() => ui.current.scene === -1 && ui.current.result && ui.current.won).within(115, 'seconds');
