import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Play entirely through the rendered board. Find a forced single, fire a
// splash, finish the puzzle, then play another round from the result dialog.
export const solve_and_splash = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (!u.play) return [u.restart ?? u.solo ?? 'Wait'];
  if (!u.attacked && u.energy >= 5) return [u.splash ?? u.fire ?? u.switch ?? 'Wait'];
  return [(u.grid ? u.next : u.back) ?? 'Wait'];
});
export const fires_a_splash = eventually(() => ui.current.attacked).within(40, 'seconds');
export const solves_the_whole_grid = eventually(() => ui.current.screen === 'result' && ui.current.won && ui.current.count === 40).within(105, 'seconds');
