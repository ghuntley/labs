import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.playing || !ui.current.hud || ui.current.loading || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', select: 'select', paused: 'pausemenu', ending: 'ending' };
const TALK = ['say', 'choose', 'debate'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u => (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const chapter_select_lists_the_whole_book = ok(u => u.screen !== 'select' || u.chapters === 33);
export const progress_stays_within_the_book = ok(u => u.cleared >= 0 && u.cleared <= 33);
export const score_stays_bounded = live(u => Number.isInteger(u.score) && u.score >= 0 && (u.scene < 0 || u.score <= 20000));
export const scene_is_in_the_book_and_named = live(u => u.scene >= -1 && u.scene < 92 && u.name.length > 0);
export const dialogue_always_has_words = live(u => !u.talk || (u.line.length > 0 && TALK.includes(u.state)));
export const choices_only_when_asked = live(u => !u.talk || (u.state === 'say' ? u.choices === 0 : u.choices > 0));
export const pages_match_the_state = live(u => u.card === (u.state === 'card') && u.doc === (u.state === 'doc'));
export const result_only_after_play = live(u => !u.result || u.scene < 0 || (u.won ? u.state === 'end' && u.final >= 250 && u.final <= 20000 : u.state === 'fail'));
export const at_most_five_in_company = live(u => u.peers >= 0 && u.peers <= 4);
export const leaflets_never_exceed_the_doors = live(u => u.scene >= 0 || (u.got >= 0 && u.got <= 20));
export const words_keep_to_the_edges = live(u => !u.crowded);
