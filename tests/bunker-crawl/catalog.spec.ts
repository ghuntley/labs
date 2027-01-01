import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

const reveal = registerCustomAction('revealLink', async (d) => {
  d.querySelector('a[href="/games/bunker-crawl/"]')?.scrollIntoView({ block: 'center' });
});
export const visit_trickle_down = actions(() => [ui.current.entry || (ui.current.hasLink && !ui.current.here ? reveal() : 'Wait')]);
export const opens_on_the_title_screen = eventually(() => ui.current.here && ui.current.screen === 'title').within(25, 'seconds');
