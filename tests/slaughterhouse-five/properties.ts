import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.hud || !ui.current.phase || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', select: 'select', paused: 'pausemenu', ending: 'ending' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u => (PANEL[u.screen] ? u.panels.length === 1 && u.panels[0] === PANEL[u.screen] : u.panels.length === 0) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const chapter_select_lists_ten_chapters = ok(u => u.screen !== 'select' || (u.chapters === 10 && u.picked === 1 && u.moments > 0));
export const progress_stays_within_the_book = ok(u => u.cleared >= 0 && u.cleared <= 144);
export const score_is_a_bounded_whole_number = live(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 200000 && u.shownScore >= 0);
export const every_moment_has_a_time_and_place = live(u => u.moment.length > 0 && u.year.length > 0 && u.place.length > 0);
export const subtitles_always_have_words = live(u => !u.sub || u.line.length > 0);
export const phase_is_known = live(u => ['play', 'ready', 'leaving'].includes(u.phase));
export const result_only_after_leaving = live(u => !u.result || u.coop || u.phase === 'leaving');
export const text_stays_at_the_edges = live(u => u.middle.length === 0);
export const choices_are_few = live(u => u.choices <= 4);
export const at_most_eight_travellers = live(u => u.peers >= 0 && u.peers <= 7);
