import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const catalog_lists_paw_pop_once = always(() => ui.current.listed);
export const one_cursor_immutable_clues_and_legal_digits = always(() => !ui.current.play ||
  ui.current.valid && ui.current.chosen === 1 && ui.current.clues === 41 && ui.current.count <= 40);
export const radar_never_shows_digits = always(() => !ui.current.play || ui.current.fog);
export const charge_lights_and_hearts_are_bounded = always(() => !ui.current.play ||
  ui.current.energy === ui.current.lights && ui.current.energy >= 0 && ui.current.energy <= 7 &&
  ui.current.health.every(n => n >= 0 && n <= 7));
export const boards_fit_and_lock_touch = always(() => !ui.current.play || ui.current.fits && ui.current.locked);
