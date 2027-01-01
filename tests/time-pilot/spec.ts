import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const fly_around = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [u.clicks.play || 'Wait', u.clicks.solo || 'Wait', u.clicks['open-settings'] || 'Wait'];
  if (u.screen === 'play') return [...[32, 32, 37, 38, 39, 40, 87, 65, 16, 75].map(key), 'Wait', 'Wait', key(80)];
  if (u.screen === 'paused') return [u.clicks.resume || 'Wait', u.clicks.resume || 'Wait', u.clicks.quit || 'Wait'];
  return [u.clicks.again || 'Wait', u.clicks['to-title'] || 'Wait'];
});
