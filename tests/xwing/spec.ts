import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const fly_around = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-muted'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait', c.play || 'Wait', c.solo || 'Wait', c.solo || 'Wait', c.settings || 'Wait', c.help || 'Wait'];
  if (u.screen === 'play') {
    if (u.debrief) return [c.dgo || 'Wait', c.dquit || 'Wait'];
    return [...[32, 32, 32, 70, 70, 81, 69, 65, 68, 87, 83, 16, 67, 84, 37, 39].map(key), 'Wait', 'Wait', 'Wait', 'Wait', key(27)];
  }
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', c.restart || 'Wait', c.quit || 'Wait', c.settings2 || 'Wait'];
  return ['Wait'];
});
