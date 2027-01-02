import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || ui.current.loading || !ui.current.ch || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', select: 'select', paused: 'pausemenu', ending: 'ending', result: 'result' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u => u.ch === 'shift' && u.screen === 'result' ? u.hud : (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => !u.small);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const chapter_select_lists_the_whole_film = ok(u => u.screen !== 'select' || u.chapters === 29);
export const progress_stays_within_the_film = ok(u => u.cleared >= 0 && u.cleared <= 29);
export const score_stays_bounded = live(u => Number.isFinite(u.score) && u.score >= 0 && u.score <= 50000);
export const place_is_in_the_film_and_named = live(u => (u.ch === 'shift' || (+u.ch >= 0 && +u.ch < 29)) && u.scene >= 0 && u.scene < 16 && u.where.length > 0);
export const subtitles_always_have_words = live(u => !u.subs || u.line.length > 0);
export const choices_offer_answers = live(u => !u.choice || (u.choices > 0 && u.choices <= 6));
export const result_carries_a_fair_score = ok(u => u.screen !== 'result' || (u.final >= 0 && u.final <= 50000 && (u.ch === 'shift' || u.final >= 300)));
export const at_most_six_strays = live(u => u.peers >= 0 && u.peers <= 5);
export const words_keep_to_the_edges = live(u => !u.crowded);
