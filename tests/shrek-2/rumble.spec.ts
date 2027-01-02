import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?auto&quick&solo&save&q=min: win a whole Royal Rumble.
export const enter_the_rumble = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [c.hero || u.close || 'Wait'];
  if (u.screen === 'title') return [c.rumble || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  return ['Wait'];
});
export const rumble_begins = eventually(() => ui.current.ch === 'rumble' && ui.current.mode === 'fight').within(30, 'seconds');
export const rumble_is_won = eventually(() => ui.current.screen === 'result' && ui.current.kind === 'won' && ui.current.final > 5000).within(100, 'seconds');
