import { actions } from '@antithesishq/bombadil';
import { ui, activate } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const explore_online = actions(() => {
  const u = ui.current;
  if (u.panel) return activate(u.board ? 'labs-progress' : 'labs-sync');
  if (u.menu || u.results) return activate(u.menu ? 'labs-open' : 'labs-results');
  return ['Wait'];
});
