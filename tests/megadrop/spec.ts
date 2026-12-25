import { actions } from '@antithesishq/bombadil';
import { game } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const manual_inputs = actions(() => {
  const g = game.current;
  if (!g.active || g.menu) return ['Wait'];
  return ['Wait', ...[32, 65, 68, 67, 70, 69, 87, 83, 77, 27].map(code => ({ PressKey: { code } }))];
});
