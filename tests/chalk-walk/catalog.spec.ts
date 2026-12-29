import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const visit_chalk_walk = actions(() => [ui.current.entry || 'Wait']);
export const opens_on_a_playable_sidewalk = eventually(() => ui.current.screen === 'play' && ui.current.ready).within(20, 'seconds');
