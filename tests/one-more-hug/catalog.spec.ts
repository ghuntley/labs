import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const enter_nursery = actions(() => [ui.current.entry ?? 'Wait']);
export const opens_one_more_hug = eventually(() => ui.current.ready && !!ui.current.play).within(15, 'seconds');
