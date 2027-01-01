import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';
export const explore_the_shire = actions(() => [
  ui.current.clicks.play || ui.current.breakTool || ui.current.map || ui.current.hrChoice || 'Wait',
  ui.current.clicks.season || 'Wait',
  ui.current.clicks.lease || 'Wait',
  ...[49, 50, 51, 52, 53, 13].map(code => ({ PressKey: { code } })),
  'Wait',
]);
