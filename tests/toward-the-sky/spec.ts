import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const fly_with_keys = actions(() => {
  const u = ui.current;
  const codes = u.flight ? [65, 68, 37, 39, 32, 69] : u.water ? [32] : [];
  return ['Wait', ...codes.map(code => ({ PressKey: { code } }))];
});
