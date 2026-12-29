import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const try_the_sidewalk = actions(() => [
  ui.current.clicks.street || 'Wait', { PressKey: { code: 32 } }, { PressKey: { code: 55 } }, 'Wait',
]);
