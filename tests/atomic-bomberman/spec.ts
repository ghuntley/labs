import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const explore_the_arena = actions(() => [
  ui.current.title || ui.current.quick || 'Wait',
  ui.current.settings || 'Wait',
  ui.current.back || 'Wait',
  ...[37, 39, 65, 68, 83, 32, 69].map(code => ({ PressKey: { code } })),
  'Wait',
]);
