import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&ch=20: ride the cart through Straylight, then leave for the menu.
export const ride_through_straylight = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [c.close || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.mode === 'run') return ['Wait', 'Wait', { PressKey: { code: 65 } }, { PressKey: { code: 68 } }];
  if (u.screen === 'play' && u.sc >= 1) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const cart_runs_on_a_whole_track = eventually(() => ui.current.world === 'run:cart' && ui.current.track === 1).within(25, 'seconds');
export const story_goes_on_after_the_drive = eventually(() => ui.current.ch === 19 && ui.current.sc >= 1 && ui.current.track === 0).within(35, 'seconds');
