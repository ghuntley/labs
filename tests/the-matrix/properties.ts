import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => ui.current.screen !== 'play' || ui.current.loading || !ui.current.state || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', result: 'result' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails_to_start = always(() => ui.current.screen !== 'error' && !ui.current.err);
export const exactly_one_screen_matches_state = ok(u => (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]));
export const hud_only_during_play = ok(u => u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const pause_menu_covers_the_hud = ok(u => u.through === 0);
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const chapter_list_holds_the_whole_film = ok(u => u.dialog !== 'dlg-chapters' || u.chapters === 29 || u.scenes > 0);
export const scenes_never_crash = ok(u => u.state !== 'error' && (u.screen !== 'result' || u.kind !== 'error'));
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const health_stays_bounded = playing(u => u.hp === null || (u.hp >= 0 && u.hp <= 100));
export const player_position_is_finite = playing(u => u.finite);
export const hud_text_keeps_to_the_edges = playing(u => u.stray.length === 0);
export const subtitles_have_text = playing(u => !u.sub || u.subText.length > 0);
export const choices_offer_options = playing(u => u.choices !== 0);
export const results_match_outcome = ok(u => u.screen !== 'result' || (u.kind === 'done' ? u.final >= 0 && /complete|Signal lost|The end/.test(u.kicker) : u.final === 0));
export const checkpoint_follows_the_scene = playing(u => !u.saved || u.state !== 'play' || (u.saved.ch === u.saved.i && u.saved.b === Math.min(31, u.beat)));
export const title_offers_the_saved_scene = ok(u => u.screen !== 'title' || !u.savedBeat || (u.resumeLbl === 'Continue' && u.resumeSub.endsWith(`scene ${u.savedBeat + 1}`)));
