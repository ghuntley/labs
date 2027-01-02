import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || !ui.current.state || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const no_scene_ever_crashes = ok(u => u.errors === 0 && !u.loadMsg.startsWith('The projector jammed'));
export const exactly_one_screen_matches_state = ok(u => (u.screen === 'play' ? u.panels.length === 0 && u.hud : u.panels.length === 1 && u.panels[0] === u.screen && !u.hud));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const scene_selection_lists_the_whole_film = ok(u => u.screen !== 'scenes' || u.chapters === 30);
export const settings_are_offered = ok(u => u.screen !== 'settings' || u.settings >= 15);
export const results_name_the_chapter_and_rate_it = ok(u => u.screen !== 'results' || (u.title.length > 0 && u.stars.length === 3 && u.final >= 0));
export const spacebucks_never_go_negative = live(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 1_000_000 && u.bucks.startsWith('$'));
export const chapter_and_scene_stay_in_the_film = live(u => u.ch >= 0 && u.ch < 30 && u.si >= 0 && u.si < 64);
export const subtitles_always_have_words = live(u => !u.subs || u.line.length > 0);
export const choices_only_when_asked = live(u => (u.state === 'choice') === (u.choices > 0) || u.state === 'fail' || u.state === 'load');
export const slate_only_after_a_ruined_take = live(u => u.slate === (u.state === 'fail'));
export const audience_holds_at_most_eight = ok(u => u.live >= 0 && u.live <= 8);
export const words_keep_to_the_edges = live(u => !u.crowded);
export const camera_stays_finite_with_a_usable_lens = live(u => !u.lens || (Number(u.lens) >= 5 && Number(u.lens) <= 120));
export const set_piece_shots_keep_their_performer = live(u => u.held !== '0');
