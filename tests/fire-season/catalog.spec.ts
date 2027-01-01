import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const visit_the_brigade = actions(() => [ui.current.entry || 'Wait']);
export const opens_on_the_title_sign = eventually(() => ui.current.ready && ui.current.screen === 'title' && !!ui.current.c.play).within(20, 'seconds');
