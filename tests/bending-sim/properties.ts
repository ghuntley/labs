import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const battle = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.mode === 'none' || f(ui.current));
const TECHS = ['surge', 'frost', 'raise', 'cleave', 'blaze', 'smelt', 'gale', 'vortex'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'unsupported');
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const exactly_one_screen_matches_state = ok(u => {
  const inGame = u.screen === 'play' || u.screen === 'paused';
  return (inGame ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === u.screen) && u.hud === inGame;
});
export const pause_menu_matches_pause = ok(u => u.paused === (u.screen === 'paused'));
export const menus_and_battles_agree = ok(u => (u.mode === 'none') === (u.screen === 'title' || u.screen === 'select'));
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const hud_fits_the_window = ok(u => u.outside === 0);
export const interface_text_is_clean = ok(u => !u.garbage);
export const record_stays_in_bounds = ok(u => u.stars >= 0 && u.stars <= 18 && u.codex >= 0 && u.codex <= 23 && u.wins <= u.runs);
export const valleys_unlock_in_order = ok(u => u.screen !== 'select' || (u.levels === 6 && u.openLevels >= 1 && u.openLevels <= u.wins + 1));
export const field_guide_has_entries = ok(u => u.dialog !== 'helpMenu' || u.entries >= 7);
export const one_technique_is_chosen = battle(u => u.techCount === 8 && TECHS.includes(u.tech) && u.chosen.length === 1 && u.chosen[0] === u.tech);
export const temple_and_chi_stay_bounded = battle(u => u.hp >= 0 && u.hp <= u.maxhp && u.maxhp > 0 && u.chi >= 0 && u.chi <= 100);
export const counters_stay_bounded = battle(u => Number.isInteger(u.score) && u.score >= 0 && u.units >= 0 && u.units <= 110 && u.kills >= 0 && u.seen <= 23 && u.wave >= 0);
export const foundries_match_their_pips = battle(u => u.forges >= 0 && u.forges <= u.pips && u.pips <= 4 && (u.mode === 'sandbox') === (u.pips === 0));
export const controls_match_the_mode = battle(u => u.sandShown === (u.mode === 'sandbox') && u.netShown === (u.mode === 'coop') && u.fastShown === (u.mode !== 'coop') && (!u.guide || u.mode === 'campaign'));
export const company_is_known_and_bounded = battle(u => u.mode === 'coop' ? ['live', 'open', 'joining', 'offline'].includes(u.net) && u.peers >= 0 && u.peers <= 3 && u.rows <= 4 : u.net === 'off' && u.peers === 0);
export const sandbox_has_endless_chi = battle(u => u.mode !== 'sandbox' || u.screen !== 'play' || u.chiText === '∞' || u.chiText === '100');
export const results_tell_the_outcome = ok(u => u.screen !== 'result' || (u.stats === 6 && u.final >= 0 && u.lost === (u.over === 'lost') &&
  (u.mode === 'coop' ? u.resAllies >= 1 && !u.canAgain : u.canAgain && (u.lost ? u.resStars === 0 && !u.canNext : u.resStars >= 1 && u.resStars <= 3))));
