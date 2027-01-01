import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const visit_leapfrog_rally = actions(() => [ui.current.entry || 'Wait']);
export const opens_on_the_title = eventually(() => ui.current.ready && ui.current.screen === 'title' && !!ui.current.play).within(25, 'seconds');
