import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });

export const explore_swoopy = actions(() => {
  const u = ui.current, c = u.clicks;
  if (u.dialog) return [u.close || key(27), 'Wait'];
  if (u.screen === 'play') return [key(32), key(32), key(83), key(69), c.surface || 'Wait', c.drop || 'Wait', 'Wait', 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait', c.play || 'Wait', c.race || 'Wait', c.nest || 'Wait', c.mates || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', c.quit || 'Wait'];
  if (u.screen === 'result') return [c.again || 'Wait', c.home || 'Wait'];
  if (u.screen === 'lobby') return [c.lobbyBack || 'Wait'];
  return ['Wait'];
});
