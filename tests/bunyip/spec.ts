import { actions } from '@antithesishq/bombadil';
import { key, ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const explore_controls = actions(() => {
  const u = ui.current;
  if (!u.ready || u.panel) return ['Wait'];
  if (u.mode !== 'play') return ['Wait', key(u.mode === 'paused' ? 80 : 13)];
  return ['Wait', ...[37, 38, 39, 40, 81, 69, 90, 67, 70, 84, 32, 80].map(key)];
});
