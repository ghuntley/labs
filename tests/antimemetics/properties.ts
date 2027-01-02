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
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const voices_are_credited = ok(u => u.credit.includes('Built with Fish Audio'));
export const chapter_select_lists_every_chapter = ok(u => u.screen !== 'select' || (u.chapters === 18 && u.picked === 1 && u.scenes > 0));
export const progress_stays_within_the_book = ok(u => u.cleared >= 0 && u.cleared <= 71);
export const score_display_never_leads = live(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 50000 && u.shownScore <= u.score);
export const scene_progress_stays_bounded = live(u => u.scene >= 0 && u.scene < 71 && u.progress >= 0 && u.progress <= 100 && u.name.length > 0);
export const objectives_have_words = live(u => !u.objective || u.goal.length > 0);
export const dialogue_always_has_words = live(u => (u.talk ? u.line.length > 0 : true) && u.talk === (u.mode === 'talk'));
export const decisions_offer_answers = live(u => (u.ask ? u.choices > 0 && u.question.length > 0 && u.mode === 'menu' : u.choices === 0));
export const consequence_notices_have_words = live(u => u.toast === null || u.toast.length > 0);
export const words_stay_at_the_edges = live(u => u.centred === '');
export const summary_only_after_the_chapter = live(u => !u.result || (u.mode === 'done' && u.chapter.length > 0 && u.final >= 0));
export const at_most_eight_colleagues = live(u => u.peers >= 0 && u.peers <= 7);
