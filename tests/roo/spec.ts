import { actions } from '@antithesishq/bombadil';
import { key, ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const work_the_ring = actions(() => {
  const u = ui.current;
  if (!u.ready || u.modal) return ['Wait'];
  if (u.state === 'menu') return [u.start ?? key(13), 'Wait'];
  if (u.state === 'result') return [u.again ?? 'Wait'];
  if (u.paused) return [u.reduce ?? 'Wait', key(80)];
  return [...[74, 75, 76, 65, 68, 83, 32, 80].map(key), 'Wait'];
});
