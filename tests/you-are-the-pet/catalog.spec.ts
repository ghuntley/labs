import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

const reveal = registerCustomAction('revealLink', async (d) => {
  d.querySelector('a[href="/games/you-are-the-pet/"]')?.scrollIntoView({ block: 'center' });
});
export const open_raise_your_human = actions(() => [ui.current.entry || (ui.current.hasLink ? reveal() : 'Wait')]);
export const lands_on_the_title = eventually(() => ui.current.ready && ui.current.screen === 'title' && !!ui.current.c.play).within(20, 'seconds');
