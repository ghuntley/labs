import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const visit_atomic_bomberman = actions(() => [ui.current.entry || ui.current.title || 'Wait']);
export const opens_on_a_ready_title = eventually(() => ui.current.screen === 'title' || ui.current.screen === 'play').within(
  20,
  'seconds',
);
