import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const open_paw_pop = actions(() => [ui.current.entry ?? 'Wait']);
export const reaches_game = eventually(() => ui.current.ready && !!ui.current.solo).within(20, 'seconds');
