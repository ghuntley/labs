import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_cradle = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...ids: string[]) => ids.map(id => c[id] || 'Wait');
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-hints'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return any('play', 'play', 'solo', 'solo', 'settings', 'help');
  if (u.screen === 'cards') return [...any('skip', 'skip'), key(32)];
  if (u.screen === 'play') return [...[87, 87, 87, 87, 65, 68, 83, 32, 32, 74, 74, 74, 76, 81, 69, 70, 82].map(key), 'Wait', 'Wait', key(9), key(27)];
  if (u.screen === 'chart') return any('tab-forge', 'tab-mem', 'tab-map', 'chartclose', 'chartclose');
  if (u.screen === 'talk') return any('talknext');
  if (u.screen === 'paused') return any('resume', 'resume', 'openchart', 'unstuck', 'quit');
  return any('again', 'home');
});
