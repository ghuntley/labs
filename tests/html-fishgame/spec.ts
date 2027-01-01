import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const potter_about_the_cove = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...ids: string[]) => ids.map(id => c[id] || 'Wait');
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-hints'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return any('play', 'play', 'solo', 'solo', 'settings', 'help');
  if (u.screen === 'play') return [...[74, 74, 74, 74, 87, 65, 68, 83, 32, 67, 69, 70, 82, 81, 71, 49, 50].map(key), 'Wait', 'Wait', 'Wait', c.prompt || 'Wait', key(9), key(27)];
  if (u.screen === 'log') return any('tab-map', 'tab-stats', 'tab-fish', 'logclose', 'logclose');
  if (u.screen === 'shop') return any('tab-guns', 'tab-tackle', 'buy-bait', 'shopclose');
  if (u.screen === 'paused') return any('resume', 'resume', 'openlog', 'openmap', 'unstuck', 'quit');
  return any('again', 'home');
});
