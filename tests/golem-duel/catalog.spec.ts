import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

const reveal = registerCustomAction('revealLink', async (d) => {
  d.querySelector('a[href="/games/golem-duel/"]')?.scrollIntoView({ block: 'center' });
});
export const open_golem_duel = actions(() => [ui.current.entry || (ui.current.hasLink ? reveal() : 'Wait')]);
export const lands_on_the_menu = eventually(() => ui.current.ready && ui.current.screen === 'menu' && !!ui.current.clicks.play).within(20, 'seconds');
