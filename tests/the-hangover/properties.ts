import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => ui.current.screen !== 'play' || f(ui.current));
const PAGES = ['chapters', 'board', 'settings'];
const MENUS: Record<string, string[]> = { title: ['title', 'sides', 'help', 'credits', ...PAGES], play: [''], pause: ['pause', ...PAGES], failed: ['failed'], results: ['results', 'roll'] };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const nothing_breaks = always(() => ui.current.screen !== 'error' && ui.current.screen !== 'broken');
export const one_menu_matches_the_screen = ok(u => (MENUS[u.screen] ?? []).includes(u.menu) && u.panels === (u.screen === 'play' ? 0 : 1));
export const hud_only_over_a_running_game = ok(u => (u.screen === 'play' ? u.hud && !u.loading : u.screen === 'pause' || !u.hud));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => !u.small);
export const one_company_is_chosen = ok(u => u.menu !== 'title' || u.company === 1);
export const every_chapter_and_its_scenes_are_listed = ok(u => u.menu !== 'chapters' || (u.chapters === 23 && u.scenes >= 1 && u.scenes <= 16));
export const progress_stays_within_the_film = ok(u => u.done >= 0 && u.done <= 23 && u.at >= 0 && u.at < 23 && (u.done === 0 || u.menu !== 'title' || u.play.startsWith('Continue')));
export const a_game_exists_only_in_play = ok(u => (u.screen === 'title') === (u.chapter === ''));
export const score_stays_bounded = live(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 20000);
export const scene_index_is_valid = live(u => u.scene >= 0 && u.scene < 16 && u.state === 'play');
export const subtitles_and_prompts_have_words = live(u => (u.sub === null || u.sub.length > 0) && (u.prompt === null || u.prompt.length > 1));
export const choices_are_never_empty = live(u => u.choices !== 0);
export const cutscenes_hide_prompts = live(u => !u.cine || u.prompt === null);
export const at_most_three_friends_online = ok(u => u.peers >= 0 && u.peers <= 3 && u.guests <= 3 && (u.net !== 'solo' || u.peers === 0));
export const results_follow_a_finished_chapter = ok(u => u.menu !== 'results' || (u.state === 'done' && u.final >= 0 && u.final <= 20000));
export const failure_gives_a_reason = ok(u => u.screen !== 'failed' || (u.state === 'failed' && u.why.length > 0));
export const words_keep_to_the_edges = live(u => !u.crowded);
