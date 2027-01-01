import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

const reveal = registerCustomAction('revealLink', async d => {
  d.querySelector('a[href="/games/chrono-fantasy/"]')?.scrollIntoView({ block: 'center' });
});
export const open_aeon_requiem = actions(() => [ui.current.entry || (ui.current.hasLink ? reveal() : 'Wait')]);
export const title_screen_opens = eventually(() => ui.current.screen === 'title' && !!ui.current.b['new-game']).within(20, 'seconds');
