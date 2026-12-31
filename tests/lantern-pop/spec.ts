import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';
export const explore_the_river = actions(() => [
  ui.current.bank || 'Wait',
  ui.current.shoot || 'Wait',
  ...[13, 32, 37, 39, 77, 27].map(code => ({ PressKey: { code } })),
  'Wait',
]);
