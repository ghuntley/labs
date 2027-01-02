import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_house = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...ids: string[]) => ids.map(id => c[id] || 'Wait');
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), ...any('o-hints', 'o-dof', 'row', 'row2', 'tocgo', 'tocgo2', 'tocresume', 'hear'), 'Wait'];
  if (u.screen === 'title') return any('play', 'play', 'solo', 'solo', 'contents', 'journalbtn', 'settings', 'help');
  if (u.screen === 'play') return u.choice ? any('pick') : [...[87, 87, 87, 65, 68, 83, 74, 74, 32, 81, 82, 71, 69, 69, 90, 86].map(key), 'Wait', 'Wait', c.prompt || 'Wait', c.skip || 'Wait', key(27)];
  if (u.screen === 'paused') return any('resume', 'resume', 'restart', 'skipscene', 'skipscene', 'contents2', 'journal2', 'help2', 'settings2', 'quit');
  if (u.screen === 'results') return any('perk', 'next', 'next', 'home');
  return ['Wait'];
});
