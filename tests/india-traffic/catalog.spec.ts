import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const visit_horn_ok_please = actions(() => [ui.current.entry || ui.current.seek || 'Wait']);
export const title_screen_opens = eventually(() => ui.current.ready && ui.current.screen === 'title').within(20, 'seconds');
