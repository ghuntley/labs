import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const skate_around = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), u.item || 'Wait', 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait', c.play || 'Wait', c.session || 'Wait', c.shopbtn || 'Wait', c.setbtn || 'Wait', c.helpbtn || 'Wait'];
  if (u.screen === 'cine') return [c.skip || 'Wait', c.skip || 'Wait', key(32), 'Wait'];
  if (u.screen === 'play') return [...[32, 32, 74, 74, 74, 75, 75, 69, 76, 81, 87, 65, 68, 83, 16, 82, 71, 49].map(key), 'Wait', 'Wait', 'Wait', c.mapwrap || 'Wait', key(27)];
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', ...['p-retry', 'p-quitm', 'p-map', 'p-log', 'p-shop', 'p-stuck', 'quit'].map(k => c[k] || 'Wait')];
  return [c.again || 'Wait', c.continue || 'Wait', c.home || 'Wait'];
});
