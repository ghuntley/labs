import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const enter_hold_the_file = actions(() => [ui.current.entry ?? 'Wait']);
export const opens_hold_the_file = eventually(() => ui.current.ready && !!ui.current.play).within(15, 'seconds');
