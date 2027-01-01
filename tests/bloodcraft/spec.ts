import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const explore_the_realm = actions(() => [
  ui.current.play || ui.current.clicks.tab || ui.current.clicks.ab0 || ui.current.clicks.use || 'Wait',
  ...[9, 87, 65, 83, 68, 69, 49, 50, 51, 52, 27].map(code => ({ PressKey: { code } })),
  'Wait',
]);
