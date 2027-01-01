import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const open_from_catalogue = actions(() => [ui.current.entry || 'Wait']);
export const title_screen_opens = eventually(() => ui.current.screen === 'title' && !!ui.current.b.play).within(20, 'seconds');
