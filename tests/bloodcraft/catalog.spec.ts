import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const visit_bloodcraft = actions(() => [ui.current.entry || 'Wait']);
export const opens_on_hearthmere_title = eventually(() => ui.current.screen === 'title' || ui.current.screen === 'play').within(
  20,
  'seconds',
);
