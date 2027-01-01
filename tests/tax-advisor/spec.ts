import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const work_the_desk = actions(() => {
  const u = ui.current;
  if (u.screen === 'title' && !u.overlay && !u.panel) return [u.clicks.play || 'Wait', u.clicks.play || 'Wait', 'Wait'];
  if (u.screen === 'brief') return [u.clicks.start || 'Wait'];
  if (u.screen === 'pause' && !u.overlay) return [u.clicks.resume || 'Wait', u.clicks.resume || 'Wait', 'Wait'];
  if (u.screen !== 'play') return ['Wait'];
  const best = u.answer === 'file' ? key(39) : u.answer === 'shred' ? key(37) : 'Wait';
  return [best, best, best, key(37), key(39), key(32), key(69), key(9), key(13), key(49), u.table || 'Wait', u.left || 'Wait', u.right || 'Wait', 'Wait', 'Wait'];
});
