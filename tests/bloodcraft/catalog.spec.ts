import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const enter_the_vale = actions(() => [ui.current.entry || 'Wait']);
export const title_screen_opens = eventually(() => ui.current.ready && ui.current.screen === 'title').within(20, 'seconds');
