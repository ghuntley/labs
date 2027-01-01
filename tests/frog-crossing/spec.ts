import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const try_hops_and_menus = actions(() => {
  if (!ui.current.ready) return ['Wait'];
  if (ui.current.screen === 'title') return [ui.current.play || 'Wait'];
  if (ui.current.screen === 'result') return [ui.current.again || 'Wait'];
  return ['Wait', { PressKey: { code: 38 } }, { PressKey: { code: 32 } }, { PressKey: { code: 77 } }, ui.current.pause || 'Wait'];
});
