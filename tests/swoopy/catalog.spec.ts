import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const visit_swoopy = actions(() => [ui.current.entry || 'Wait']);
export const opens_on_the_title_screen = eventually(() => ui.current.listed && ui.current.screen === 'title').within(22, 'seconds');
