import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const fly_around = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-autoFire'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait', c.play || 'Wait', c.solo || 'Wait', c.settings || 'Wait', c.hangar || 'Wait', c.help || 'Wait'];
  if (u.screen === 'play') return [...[32, 32, 32, 75, 75, 70, 81, 69, 65, 68, 87, 83, 16, 37, 39].map(key), 'Wait', 'Wait', 'Wait', key(27)];
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', c.restart || 'Wait', c.quit || 'Wait'];
  return [c.again || 'Wait', c.continue || 'Wait', c.home || 'Wait'];
});
