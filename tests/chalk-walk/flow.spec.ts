import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const paint_three_bands_and_start_fresh = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.screen) return ['Wait'];
  if (u.width !== 390) return [{ SetViewport: { width: 390, height: 844 } }];
  if (u.dialog) return [(u.reduced ? c.restart : c.reduced) || 'Wait'];
  if (u.record) return [u.walkers ? 'Wait' : c.live || 'Wait'];
  if (u.colour !== 'chalk6') return [c.chalk6 || 'Wait'];
  if (u.bricks === 0) return [c.street || 'Wait'];
  if (u.bricks < 15) return [{ PressKey: { code: 32 } }];
  return [c.pause || 'Wait'];
});
export const joins_the_shared_sidewalk = eventually(() => ui.current.live.endsWith(' live')).within(15, 'seconds');
export const first_mark_uses_rainbow = eventually(() => ui.current.colour === 'chalk6' && ui.current.bricks === 1).within(16, 'seconds');
export const three_bands_coloured = eventually(() => ui.current.dialog && ui.current.record.startsWith('15 bricks')).within(32, 'seconds');
export const fresh_walk_resets_counts_not_settings = eventually(() => {
  const u = ui.current;
  return !!u.record && u.walkers && u.colour === 'chalk0' && u.bricks === 0 && u.streak === 0 && u.reduced;
}).within(45, 'seconds');
