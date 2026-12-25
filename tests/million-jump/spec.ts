import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const carve_pop_or_retry = actions(() => {
  const u = ui.current;
  if (!u.ready || u.modal) return ['Wait'];
  if (u.view === 'title') return [u.clicks.play ?? 'Wait'];
  if (u.view === 'result') return [u.clicks.again ?? 'Wait'];
  return ['Wait', ...[32, 37, 39, 65, 68, 87, 83, 82, 27].map(code => ({ PressKey: { code } }))];
});
