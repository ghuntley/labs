import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '../games-touch-lock/properties.ts';

export const inputs_release_on_every_menu = always(() => {
  const u = ui.current;
  return !u.mode || (u.hud === (u.mode === 'playing') && (u.hud || !u.held) &&
    u.overlay === !['title', 'playing'].includes(u.mode));
});
export const settings_follow_system_and_local_preference = always(() => {
  const u = ui.current;
  return !u.mode || ((!u.system || u.reduced) && (!['paused', 'help'].includes(u.mode) || u.consistent));
});
export const rummage_and_toss_respect_inventory = always(() => {
  const u = ui.current;
  return !u.hud || (u.load >= 0 && u.load <= u.capacity && u.capacity <= 8 &&
    u.cans === u.buttonCans && u.cans >= 0 && u.cans <= 6 && (!u.prying || u.reachable));
});
