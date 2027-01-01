import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const visit_filing_frenzy = actions(() => [ui.current.entry || 'Wait']);
export const opens_on_the_title_screen = eventually(() => ui.current.screen === 'title' && !!ui.current.clicks.play).within(20, 'seconds');
