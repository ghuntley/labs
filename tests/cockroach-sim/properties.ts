import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const ok = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: typeof ui.current) => boolean) => ok(u => u.screen !== 'play' || f(u));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_starts = always(() => !ui.current.fatal);
export const one_screen_at_a_time = ok(u =>
  u.screen === 'play' ? u.hud && !u.panels.length : u.screen === 'none' ? !u.hud && !u.panels.length : !u.hud && u.panels.length === 1 && u.panels[0] === u.screen);
export const canvas_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const score_is_a_whole_nonnegative_number = ok(u => Number.isInteger(u.score) && u.score >= 0 && u.score < 1e7);
export const shell_matches_plates = playing(u => u.plates >= 4 && u.plates <= 8 && u.shell === u.intact);
export const carry_matches_pips_and_cap = playing(u => u.carry >= 0 && u.carry <= u.pips && u.filled === u.carry);
export const larder_goal_is_positive = playing(u => u.goal > 0 && u.stock >= 0);
export const habitat_and_phase_are_known = playing(u => u.stage >= 0 && u.stage <= 3 && ['forage', 'migrate', 'molt', 'won'].includes(u.phase));
export const roach_stays_in_the_habitat = playing(u => u.inBounds);
export const molt_offers_three_choices = ok(u => u.screen !== 'molt' || u.choices === 3);
export const results_are_complete = ok(u => u.screen !== 'over' || (u.final === u.score && u.stats === 6 && ['won', 'lost', 'quit'].includes(u.result)));
export const no_dialog_over_play = playing(u => !u.dialog);
