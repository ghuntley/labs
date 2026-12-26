import { actions, eventually } from '@antithesishq/bombadil';
import { ui, entry } from './cells.ts';
export * from './properties.ts';

// Run once at / and once at /games/. The new link must actually open the game.
export const enter_from_the_index = actions(() => [entry.current ?? 'Wait']);
export const opens_the_four_limb_climb = eventually(() => {
  const u = ui.current;
  return u.view === 'title' && u.rendered && u.limbControls && !!u.clicks.play;
}).within(15, 'seconds');
