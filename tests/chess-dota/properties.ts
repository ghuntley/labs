import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const ok = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || f(ui.current));
const battle = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || !ui.current.hud || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const board_renders = always(() => !ui.current.here || ui.current.screen !== 'error');
export const canvas_is_drawn_and_touch_locked = ok((u) => u.drawn && u.locked);
export const one_screen_at_a_time = ok((u) =>
  u.title === (u.screen === 'title') && u.pause === (u.screen === 'pause') && u.results === (u.screen === 'results') &&
  u.lobby === (u.screen === 'lobby') && u.hud === (u.screen === 'play' || u.screen === 'pause'));
export const exactly_one_piece_and_rival_chosen = ok((u) => u.picks === 1 && u.levels === 1);
export const only_unlocked_rivals_can_be_chosen = ok((u) => !u.title || (u.rung >= 0 && u.rung <= 8 && u.sel <= u.rung && u.lockedRungs === Math.max(0, 7 - u.rung)));
export const clocks_stay_in_range = battle((u) => u.ca >= 0 && u.cb >= 0 && u.ca <= u.cap && u.cb <= u.cap && u.banked >= 0 && u.tempo >= 0 && u.tempo <= 2);
export const clocks_read_like_chess_clocks = battle((u) => /^\d:\d\d(\.\d)?$/.test(u.faceA) && /^\d:\d\d(\.\d)?$/.test(u.faceB));
export const solo_matches_are_ladder_matches = battle((u) => u.stage >= -1 && u.stage < 8 && (u.online || u.stage <= u.rung));
export const ladder_results_show_progress = ok((u) => !u.results || ((u.online || u.stage < 0 || u.ladderBlock) && (!u.unlock || u.outcome === 'Victory')));
export const health_and_mana_in_range = battle((u) => u.maxhp > 0 && u.hp >= 0 && u.hp <= u.maxhp + 1 && u.mana >= 0);
export const gold_never_negative = battle((u) => u.gold >= 0 && u.gold < 1e6);
export const level_and_charges_bounded = battle((u) => u.lvl >= 1 && u.lvl <= 12 && u.charges >= 0 && u.charges <= 5 && u.lvlText === String(u.lvl));
export const inventory_matches_slots = battle((u) => u.items >= 0 && u.items <= 6 && u.slots === u.items);
export const hero_stays_on_the_board = battle((u) => u.x >= 0 && u.x <= 39 && u.z >= 0 && u.z <= 53);
export const six_seats_and_one_side = battle((u) => u.chips === 6 && u.humans >= 1 && u.humans <= 6 && (u.online || u.humans === 1) && (u.team === 0 || u.team === 1) && u.hero >= 0 && u.hero <= 4);
export const score_matches_captures = battle((u) => u.scoreSum === u.kills);
export const talents_only_when_earned = battle((u) => (u.lvl >= 4 || u.talents === 0) && (u.lvl >= 8 || u.talents < 4));
export const one_overlay_at_a_time = battle((u) => !(u.shop && u.scores));
export const death_and_finale_follow_state = battle((u) => u.over ? u.finale : u.death === u.dead && !u.finale);
export const interface_text_is_clean = battle((u) => !u.garbage);
export const interface_fits_the_window = battle((u) => u.outside === 0);
export const results_show_an_outcome = ok((u) => !u.results || (['Victory', 'Defeat'].includes(u.outcome) && u.rows === 6 && u.score >= 0 && u.score <= 100000));
