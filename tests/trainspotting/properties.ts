import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.hud || ui.current.loading || !ui.current.mode || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', chapters: 'chapters', paused: 'pausemenu', opts: 'opts-screen', info: 'info', ending: 'ending' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const no_scene_breaks = always(() => !ui.current.crash);
export const exactly_one_screen_matches_state = ok(u => (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const chapter_select_lists_the_whole_film = ok(u => u.screen !== 'chapters' || u.chapters === 20);
export const progress_stays_within_the_film = ok(u => u.done >= 0 && u.done <= 20 && (u.done === 0 || u.label === 'Continue'));
export const crew_switch_tells_the_truth = ok(u => u.screen !== 'title' || u.crewText === `Crew: ${u.crew === 'true' ? 'on' : 'off'}`);
export const score_stays_bounded = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 20000);
export const chapter_is_in_the_film_and_named = playing(u => u.ch >= 0 && u.ch < 20 && u.scene >= 0 && u.where.length > 0);
export const mode_is_known = playing(u => ['result', 'talk', 'choose', 'game', 'roam', 'play', 'fail', 'end', 'idle'].includes(u.mode));
export const subtitles_have_words = playing(u => u.sub === null || u.sub.trim().length > 0);
export const choices_only_when_asked = playing(u => u.mode === 'result' || (u.choosing === (u.mode === 'choose') && (!u.choosing || u.choices > 0)));
export const result_has_a_reason = playing(u => !u.result || ['end', 'fail'].includes(u.kind));
export const hud_never_shows_broken_values = playing(u => !/\bNaN\b|\bundefined\b|\[object/.test(u.words));
export const crew_is_bounded = playing(u => u.peers >= 0 && u.peers <= 7);
export const match_shows_a_score = playing(u => !u.live || u.mode !== 'game' || /\d+ – \d+/.test(u.board));
export const words_keep_to_the_edges = playing(u => !u.crowded);
