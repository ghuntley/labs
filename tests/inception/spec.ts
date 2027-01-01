import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_dream = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...ids: string[]) => ids.map(id => c[id] || 'Wait');
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-hints'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return any('play', 'play', 'solo', 'solo', 'settings', 'help', 'role1', 'role2', 'role3', 'job1', 'totempick');
  if (u.screen === 'play') return [...[68, 68, 68, 68, 65, 87, 32, 32, 74, 74, 74, 76, 81, 69, 82, 70, 86].map(key), 'Wait', 'Wait', c.prompt || 'Wait', key(27)];
  if (u.screen === 'paused') return any('resume', 'resume', 'restart', 'help2', 'settings2', 'quit');
  return any('again', 'next', 'home');
});
