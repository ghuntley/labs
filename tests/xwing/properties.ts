import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const flying = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.flying || !ui.current.hud || f(ui.current));
const NAMES = ['Greywater Sound', 'The Shattered Halo', 'High Orbit'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) &&
  u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_flight = ok(u => u.screen !== 'play' || !u.dialog);
export const one_battle_is_selected = ok(u => u.screen !== 'title' || u.picked === 1);
export const score_display_never_leads = flying(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const hull_and_shields_stay_bounded = flying(u =>
  u.hull >= 0 && u.hull <= 100 && u.shield >= 0 && u.shield <= 100 && u.shownHull === u.hull && u.shownShield === u.shield && u.alive === u.hull > 0);
export const torpedoes_and_reserves_stay_bounded = flying(u => u.torps >= 0 && u.torps <= 3 && u.pips === u.torps && u.lives >= 0 && u.lives <= 12);
export const battle_state_is_valid = flying(u =>
  u.stage >= 0 && u.stage < 30 && u.st >= 0 && u.st <= 4 && u.ph >= 0 && u.ph < 3 && u.foes <= 16 &&
  u.sector === `${NAMES[u.stage % 3]} · ${u.ph + 1}/3` && u.objective.length > 0);
export const never_below_the_sea = flying(u => u.stage % 3 !== 0 || u.y >= 0);
export const squadron_board_matches_pilots = flying(u => u.squad >= 1 && u.squad <= 4 && u.rows === (u.squad > 1 ? u.squad : 0));
export const debrief_only_after_the_battle = flying(u => !u.debrief || ((u.st === 3 || u.st === 4) && u.won === (u.st === 3) && u.stats >= 6));
