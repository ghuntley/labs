import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const enter_sunset_keys = actions(() => [ui.current.entry || 'Wait']);
export const title_opens = eventually(() => ui.current.ready && ui.current.screen === 'title').within(20, 'seconds');
