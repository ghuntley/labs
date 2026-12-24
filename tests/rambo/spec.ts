import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

// Bias exploration towards repeated hot exits and entries as well as menus.
export const drop_in_and_out = actions(() => {
  const u = ui.current;
  if (u.starting) return ['Wait'];
  const id = u.title ? 'play' : u.pause ? 'resume' : u.play ? 'pause' : 'again';
  return [u.clicks[id] ?? 'Wait'];
});
