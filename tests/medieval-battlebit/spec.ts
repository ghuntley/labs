import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const roam_the_valley = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...ids: string[]) => ids.map(id => c[id] || 'Wait');
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-hints'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return any('play', 'solo', 'solo', 'solo', 'side', 'diff', 'settings', 'help', 'classes-sapper', 'classes-ranger', 'classes-knight');
  if (u.screen === 'play') return [...[87, 87, 87, 65, 68, 83, 32, 74, 74, 74, 74, 75, 86, 82, 88, 69, 70, 71, 72, 81, 90, 66, 67, 37, 39].map(key), 'Wait', 'Wait', key(77), key(9), key(27)];
  if (u.screen === 'deploy') return [...any('go', 'go', 'go', 'classes2-warden'), key(13)];
  if (u.screen === 'paused') return any('resume', 'resume', 'redeploy', 'redeploy', 'quit');
  return any('again', 'home');
});
