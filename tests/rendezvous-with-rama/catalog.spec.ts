import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

const reveal = registerCustomAction('revealLink', async d => {
  d.querySelector('a[href="/games/rendezvous-with-rama/"]')?.scrollIntoView({ block: 'center' });
});
export const open_rendezvous_with_rama = actions(() => [ui.current.entry || (ui.current.hasLink ? reveal() : 'Wait')]);
export const lands_on_the_title = eventually(() => ui.current.ready && ui.current.screen === 'title' && !!ui.current.clicks.play).within(25, 'seconds');
