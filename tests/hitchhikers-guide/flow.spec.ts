import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: fly in, finish the prologue, carry on to Thursday morning,
// then choose the pub from the chapter list, mix a Gargle Blaster and go on to the signal.
export const prologue_morning_pub_and_signal = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(c.pub || c.chapter)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return [or(c.rgo)];
  if (u.scene === 3) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_shared_galaxy = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const flies_in_from_the_stars = eventually(() => ui.current.playing && ui.current.scene === 0 && ui.current.mode === 'fly').within(30, 'seconds');
export const prologue_is_completed = eventually(() => ui.current.result && ui.current.won && ui.current.scene === 2 && ui.current.final >= 2000).within(60, 'seconds');
export const gargle_blaster_is_mixed = eventually(() => ui.current.scene === 6 && ui.current.mode === 'mix' && ui.current.fold && ui.current.filled > 0).within(85, 'seconds');
export const signal_is_aligned = eventually(() => ui.current.scene === 7 && ui.current.mode === 'align' && ui.current.puzzle === 'align' && ui.current.fold).within(115, 'seconds');
