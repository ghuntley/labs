import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&ch=38: weigh a choice, pair the clues and win Valka over.
export const deduce_and_persuade = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  return ['Wait'];
});
export const the_clues_are_connected = eventually(() => ui.current.solved === 'deduce').within(60, 'seconds');
export const the_face_of_failure_is_finished = eventually(() => ui.current.result && ui.current.won && ui.current.chapter === 38).within(80, 'seconds');
