import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: choose chapter 3, finish it, go on into chapter 4, then leave for a Midnight Shift.
export const chapter_then_midnight_shift = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs ? c.shift : c.chapters)];
  if (u.screen === 'select') return [or(c.ch2)];
  if (u.screen === 'paused') return [or(c.quit)];
  if (u.screen === 'result') return u.ch === 'shift' ? ['Wait'] : [or(c.rgo)];
  if (u.ch === '3' && u.where.startsWith('4.')) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_other_strays = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const chosen_chapter_is_finished = eventually(() => ui.current.screen === 'result' && ui.current.ch === '2' && ui.current.final >= 500).within(60, 'seconds');
export const next_chapter_follows = eventually(() => ui.current.ch === '3' && ui.current.where.startsWith('4.')).within(75, 'seconds');
export const a_building_is_held = eventually(() => ui.current.ch === 'shift' && /Held [1-9]/.test(ui.current.label) && ui.current.net.startsWith('Live')).within(110, 'seconds');
