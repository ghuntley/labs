import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const try_sound_controls = actions(() => [
  ui.current.toggle ?? 'Wait', ui.current.track ?? 'Wait', { PressKey: { code: 77 } }, 'Wait',
]);
