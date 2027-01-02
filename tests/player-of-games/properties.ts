import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (kind: string, f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || ui.current.loading || ui.current.kind !== kind || !ui.current.phase || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails = always(() => ui.current.screen !== 'error');
export const one_screen_at_a_time = ok(u => u.loading || (u.screen === 'menu' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'play' ? 'hud' : u.screen)));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const relief_never_exceeds_quality = ok(u => u.tier >= 0 && u.relief >= 0 && u.relief <= u.tier);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const text_keeps_to_the_edges = ok(u => u.middle === 0 && !u.pinned);
export const controls_stay_on_screen = ok(u => u.stray === 0);
export const sheets_fit_the_window = ok(u => u.sheetShown === !!u.sheet && u.fits);
export const title_has_no_leftover_state = ok(u => u.screen !== 'title' || (!u.ch && !u.talk && !u.voice && !u.net));
export const dialogue_always_has_words = ok(u => u.screen !== 'story' || !u.talk || (u.line.length > 0 && (u.talk === 'choice') === u.choices > 0));
export const profile_stays_in_bounds = ok(u => !u.bar || (u.bar[0] >= 0 && u.bar[0] <= 100 && u.bar[1] >= 0 && u.bar[1] <= 100 && u.bar[2] >= 0 && u.days >= 0 && u.days <= 4));
export const azad_state_is_valid = playing('azad', u => u.round >= 1 && u.round <= u.rounds && u.orders >= 0 && u.orders <= 8 && u.pieces > 0 && u.pieces <= 60 && u.score >= 0 && u.players >= 2 && u.players <= 6);
export const azad_hud_matches_state = playing('azad', u => u.rows === u.players && u.cards === u.hand && u.hand <= 6);
export const only_act_on_your_turn = playing('azad', u => (u.phase !== 'play' || u.turn === u.me) && (u.phase !== 'over' || !u.endOn));
export const encounter_state_is_valid = playing('tactics', u => u.turn >= 1 && u.turn < 60 && u.hp >= 0 && (u.phase === 'over' || u.hp > 0 || u.phase === 'busy'));
export const lesser_game_state_is_valid = playing('lesser', u => u.ply >= 0 && u.ply < 2000 && u.turn >= 0 && u.turn < 6);
export const result_only_after_the_game = ok(u => u.sheet !== 'result' || u.screen !== 'play' || u.over);
