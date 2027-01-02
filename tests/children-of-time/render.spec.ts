import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&q=medium for three minutes: the opening scenes drawn with relief, decals and clutter.
export const play_into_the_opening = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c.solo || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  return ['Wait'];
});
export const surfaces_carry_relief = eventually(() => (ui.current.census?.relief ?? 0) > 0).within(60, 'seconds');
export const silhouettes_are_carved = eventually(() => (ui.current.census?.silhouette ?? 0) > 0).within(60, 'seconds');
export const rooms_are_dressed = eventually(() => (ui.current.census?.decals ?? 0) > 0 && (ui.current.census?.clutter ?? 0) > 0).within(100, 'seconds');
