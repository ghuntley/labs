import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.playing || !ui.current.hud || ui.current.loading || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', select: 'select', paused: 'pausemenu', ending: 'ending' };
const LEAGUE = 63;

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u => (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => !u.small);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const chapter_select_lists_the_whole_film = ok(u => u.screen !== 'select' || u.chapters === 23);
export const progress_stays_within_the_film = ok(u => u.cleared >= 0 && u.cleared <= 23);
export const score_stays_bounded = live(u => Number.isFinite(u.score) && u.score >= 0 && u.score <= 40000);
export const mellow_stays_in_range = live(u => u.mellow >= 0 && u.mellow <= 1);
export const scene_is_in_the_film_and_named = live(u => ((u.ch >= 0 && u.ch < 23) || u.ch === LEAGUE) && u.scene >= 0 && u.scene < 64 && u.name.length > 0);
export const subtitles_always_have_words = live(u => !u.subs || u.line.length > 0);
export const choices_offer_something = live(u => !u.asking || u.choices > 0);
export const one_prompt_at_a_time = live(u => !(u.asking && u.cue) && !(u.doc && u.asking));
export const result_only_after_play = live(u => !u.result || u.ch === LEAGUE || (u.won ? u.final >= 250 && u.final <= 20000 : true));
export const at_most_five_others = live(u => u.peers >= 0 && u.peers <= 5);
export const camera_stays_finite_with_a_sane_lens = live(u => u.cam === 1 && u.lens >= 5 && u.lens <= 120);
export const words_keep_to_the_edges = live(u => !u.crowded);
