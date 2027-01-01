import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const drive_around = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-muted'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return [c.solo || 'Wait', c.solo || 'Wait', c.play || 'Wait', c.settings || 'Wait', c.garage || 'Wait', c.help || 'Wait'];
  if (u.screen === 'play') return [...[32, 32, 65, 68, 87, 83, 16, 37, 39, 67].map(key), 'Wait', 'Wait', 'Wait', key(27)];
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', c.restart || 'Wait', c.quit || 'Wait'];
  return [c.again || 'Wait', c.continue || 'Wait', c.home || 'Wait'];
});
