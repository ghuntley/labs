import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.live || !ui.current.hud || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', brief: 'brief', paused: 'pausemenu', results: 'results' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (PANEL[u.screen] ? u.panels.length === 1 && u.panels[0] === PANEL[u.screen] : u.panels.length === 0) &&
  u.hud === ['play', 'paused', 'code'].includes(u.screen));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => (u.screen !== 'play' || !u.dialog) && (u.screen !== 'code' || u.dialog === 'dlg-code' || u.dialog === ''));
export const score_is_whole_and_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const health_stays_in_range = playing(u => u.hp >= 0 && u.hp <= 100 && u.shownHp === u.hp);
export const multiplier_is_bounded = playing(u => u.mult >= 1 && u.mult <= 5 && u.shownMult === `×${u.mult}`);
export const rover_stays_on_the_island = playing(u => Math.abs(u.x) <= 17.1 && Math.abs(u.z) <= 12.1);
export const stage_and_phase_are_valid = playing(u => u.stage >= 0 && u.stage < 12 && u.wave >= 0 && u.wave < 3 &&
  ['intro', 'fight', 'clear', 'done', 'fail'].includes(u.phase) && u.stageName.startsWith(`${Math.floor(u.stage / 3) + 1}-${(u.stage % 3) + 1}`));
export const crowd_is_bounded = playing(u => u.foes >= 0 && u.foes <= 40);
export const locked_core_offers_three_distinct_answers = playing(u => !u.lock || (u.target.length > 0 && u.answers.length === 3 && new Set(u.answers).size === 3 && !u.answers.some(a => /NaN|undefined/.test(a))));
export const squad_list_matches_players = playing(u => u.squad >= 1 && u.squad <= 4 && (u.net === 'SOLO' ? u.rows === 0 && u.squad === 1 : u.rows === u.squad));
export const broken_code_cannot_run = ok(u => u.dialog !== 'dlg-code' || (u.codeBad === u.runOff && /^\d+\/\d+ lines$/.test(u.count)));
export const results_add_up = ok(u => u.screen !== 'results' || (u.stats === 4 && u.final >= 0 && u.stars === u.lit && u.stars === u.goalsMet && (u.won ? u.stars >= 1 && u.final === u.score : u.stars === 0)));
