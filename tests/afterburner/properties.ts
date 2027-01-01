import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const flying = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.flying || !ui.current.hud || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', results: 'results' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) &&
  u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_flight = ok(u => u.screen !== 'play' || !u.dialog);
export const score_is_whole_tens_and_display_never_leads = flying(u =>
  Number.isInteger(u.score) && u.score >= 0 && u.score % 10 === 0 && u.shownScore <= u.score);
export const armor_and_jets_stay_bounded = flying(u =>
  u.armor >= 0 && u.armor <= 100 && u.shownArmor === u.armor && u.lives >= 0 && u.lives <= 6 &&
  u.icons === (u.armor > 0 ? u.lives - 1 : u.lives));
export const missiles_and_locks_stay_bounded = flying(u =>
  u.missiles >= 0 && u.missiles <= 50 && u.locks >= 0 && u.locks <= 8 && (u.ammo === '∞' || Number(u.ammo) === u.missiles));
export const jet_stays_inside_the_envelope = flying(u => Math.abs(u.x) <= 24 && Math.abs(u.y) <= 12);
export const stage_and_phase_are_valid = flying(u =>
  u.stage >= 0 && u.stage < 50 && ['intro', 'combat', 'clear'].includes(u.phase) && u.stageName.startsWith(`${(u.stage % 5) + 1}. `));
export const squadron_board_matches_pilots = flying(u =>
  u.squad >= 1 && u.squad <= 4 && u.rows === u.squad && (u.screen !== 'play' || u.online === u.net.startsWith('LIVE')));
export const results_show_final_score_and_rank = ok(u =>
  u.screen !== 'results' || (u.final === u.score && u.stats === 8 && ['S', 'A', 'B', 'C', 'D'].includes(u.rank)));
