import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const try_shortcuts_and_rest = actions(() => {
  if (!ui.current.ready) return ['Wait'];
  if (ui.current.modal.includes('songs')) return ['Wait', ...ui.current.choose];
  if (ui.current.setlist) return ['Wait', ui.current.setlist];
  return ['Wait', ...[32, 70, 80, 77, 82, 27].map(code => ({ PressKey: { code } }))];
});
