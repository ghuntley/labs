import { actions, always, eventually } from '@antithesishq/bombadil';
import { key, ui } from './cells.ts';
export * from './properties.ts';

// The starting room always has floor to the right. Aim back along the
// step we just took, then wait and leave through Smoko.
export const walk_pause_throw_wait_quit = actions(() => {
  const u = ui.current;
  if (!u.ready || u.panel) return ['Wait'];
  if (u.mode === 'menu') return u.turn ? ['Wait'] : [key(13)];
  if (u.mode === 'paused') {
    if (!u.reduced) return [u.toggle];
    return u.turn === 1 ? [key(80)] : [u.quit];
  }
  if (u.mode !== 'play') return ['Wait'];
  if (u.turn === 0) return [key(39)];
  if (u.turn === 1 && !u.reduced) return [key(80)];
  if (u.turn === 1) return [key(u.aiming ? 37 : 70)];
  return [key(u.turn === 2 ? 32 : 80)];
});
export const only_the_throw_spends_a_boomerang = always(() => {
  const u = ui.current;
  return !u.ready || (u.turn <= 3 && u.rang === (u.turn < 2 ? 1 : 0) && u.tea === 1);
});
export const aiming_costs_no_turn = eventually(() => ui.current.aiming && ui.current.turn === 1).within(15, 'seconds');
export const back_at_menu_after_three_turns = eventually(() => {
  const u = ui.current;
  return u.mode === 'menu' && u.turn === 3 && u.reduced && !u.aiming;
}).within(25, 'seconds');
