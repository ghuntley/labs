import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.playing || !ui.current.hud || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', select: 'select', paused: 'pausemenu', ending: 'ending' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u => (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog || (u.result && u.dialog === 'dlg-sheet'));
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const chapter_select_lists_every_act = ok(u => u.screen !== 'select' || (u.chapters === 6 && u.picked === 1 && u.scenes >= 10 && u.scenes <= 17));
export const progress_stays_within_the_book = ok(u => u.cleared >= 0 && u.cleared <= 80);
export const score_display_never_leads = live(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 20000 && u.shownScore <= u.score);
export const health_and_progress_stay_bounded = live(u => u.hp >= 0 && u.hp <= 200 && u.shownHp === u.hp && u.progress >= 0 && u.progress <= 100);
export const chapter_is_named_with_a_goal = live(u => ((u.chapter >= 1 && u.chapter <= 80) || u.chapter === 99) && u.step >= 0 && u.step < 20 && u.name.length > 0 && u.goal.length > 0);
export const dialogue_always_has_words = live(u => !u.talk || u.line.length > 0);
export const choices_appear_only_when_asked = live(u => !u.talk || (u.asking ? u.choices >= 2 : u.choices === 0));
export const auto_advance_has_a_state = live(u => u.auto === 'true' || u.auto === 'false');
export const result_only_after_the_chapter = live(u => !u.result || ((u.state === 'done' || u.state === 'failed') && u.won === (u.state === 'done')));
export const at_most_eight_in_a_company = live(u => u.peers >= 0 && u.peers <= 7);
export const resolve_stays_bounded = live(u => u.resolve >= 0 && u.resolve <= 100);
export const boards_belong_to_puzzles = live(u => !u.board || ((u.mode === 'puzzle' || u.mode === 'deduce') && u.cells > 0 && !u.talk));
export const words_keep_to_the_edges = live(u => u.centred === '');
export const talents_never_exceed_rank = ok(u => u.dialog !== 'dlg-sheet' || (u.rank >= 1 && u.rank <= 16 && u.learned <= u.rank - 1 && u.arts === 1));
