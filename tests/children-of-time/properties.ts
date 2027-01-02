import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', result: 'result' };
const MODES = ['talk', 'cine', 'explore', 'run', 'hunt', 'fight', 'fly', 'puzzle', 'command'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const every_shader_compiles = always(() => !ui.current.shaderError);
export const every_scene_is_lit_by_an_hdri = ok(u => !u.census || u.census.hdri === 1);
export const relief_follows_the_quality_tier = ok(u => !u.census || (['min', 'low'].includes(u.quality) ? u.census.relief === 0 && u.census.silhouette === 0 : u.census.lit > 0) && (u.quality !== 'min' || u.census.lit === 0));
export const clutter_stays_within_budget = ok(u => !u.census || (u.census.clutter <= 3000 && u.census.decals <= 600));
export const every_scene_loads = ok(u => u.rtitle !== 'Scene unavailable');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = playing(u => !u.dialog);
export const chapter_list_is_complete = ok(u => u.dialog !== 'dlg-chapters' || u.chapters === 56);
export const layers_match_the_phase = ok(u => u.screen === 'play'
  ? u.talk === (u.phase === 'talk') && u.card === (u.phase === 'card') && u.puzzle === (u.phase === 'puzzle')
  : !u.talk && !u.card && !u.puzzle && !u.touch);
export const position_in_the_story_is_valid = playing(u => u.ch >= 0 && u.ch < 56 && u.beat >= 0 && u.beat < 16 && MODES.includes(u.mode) && /^\d\.\d+ · /.test(u.where));
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const health_and_progress_stay_bounded = playing(u => u.hp >= 0 && u.hp <= 100 && u.shownHp === u.hp && u.prog >= 0 && u.prog <= 100);
export const dialogue_offers_a_way_on = playing(u => !u.talk || (u.line.length > 0 && (u.choices > 0) !== u.next));
export const action_has_an_objective = playing(u => u.phase !== 'play' || (u.objective.length > 0 && ['play', 'won', 'lost'].includes(u.state)));
export const puzzles_only_in_puzzle_scenes = playing(u => !u.puzzle || u.mode === 'puzzle' || u.mode === 'command');
export const weave_holds_at_most_eight = playing(u => u.peers <= 7 && u.net.length > 0);
export const voices_load_and_stay_in_play = ok(u => u.voice !== 'missing' && (u.screen === 'play' || u.voice !== 'speaking'));
export const finished_chapters_score = ok(u => u.screen !== 'result' || !u.won || u.final < 100000);
export const place_in_the_scene_is_saved = playing(u => u.phase === 'load' || u.phase === 'end' || new RegExp(`^${u.beat}:(open|play|close)$`).test(u.kept));
export const title_offers_to_continue_saved_play = ok(u => u.screen !== 'title' || (u.play.startsWith('Continue') === (u.place.length > 0)));
export const text_stays_at_the_edges = playing(u => u.stray === 0);
