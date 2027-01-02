import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?auto=1&quick=1&speed=2&ch=finale&scene=1: watch a set piece played from its own camera.
export const watch_the_set_piece = actions(() => [ui.current.screen === 'paused' && ui.current.clicks.pResume || 'Wait']);
export const set_piece_is_framed_on_its_performer = eventually(() => ui.current.shot === 'perform' && ui.current.held === '1').within(40, 'seconds');
