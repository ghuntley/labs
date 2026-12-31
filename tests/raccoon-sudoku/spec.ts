import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const race_or_doodle = actions(() => [ui.current.solo ?? 'Wait', ui.current.notes ?? 'Wait',
  ui.current.next ?? 'Wait', ui.current.fire ?? 'Wait', ui.current.menu ?? 'Wait', ui.current.settings ?? 'Wait',
  ...[82, 78, 39, 52].map(code => ({ PressKey: { code } })), 'Wait']);
