import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const duel_around = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.clicks['labs-close'] || 'Wait'];
  if (u.settings) return [u.clicks['close-settings'] || 'Wait'];
  if (u.screen === 'menu') return [u.clicks.play || 'Wait', u.clicks.play || 'Wait', u.clicks['open-settings'] || 'Wait', u.clicks['labs-open'] || 'Wait'];
  if (u.screen === 'play') return [...[32, 32, 74, 74, 70, 87, 65, 68, 81, 69, 82].map(key), 'Wait', 'Wait', 'Wait', key(80)];
  if (u.screen === 'paused') return [u.clicks.resume || 'Wait', u.clicks.resume || 'Wait', u.clicks.restart || 'Wait', u.clicks.quit || 'Wait', u.clicks['pause-settings'] || 'Wait'];
  return [u.clicks.again || 'Wait', u.clicks['to-menu'] || 'Wait'];
});
