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
export const quality_and_comfort_stay_in_range = ok(u => ['min', 'low', 'medium', 'high', 'ultra'].includes(u.quality) && u.comfort.every(v => v >= 0 && v <= 1));
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const chapter_select_lists_all_46_chapters = ok(u => u.screen !== 'select' || (u.chapters === 46 && u.picked === 1 && u.scenes > 0));
export const progress_stays_within_the_book = ok(u => u.cleared >= 0 && u.cleared <= 46 && (u.saved === -2 || (u.saved >= 0 && u.saved < 125)));
export const score_display_never_leads = live(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 20000 && u.shownScore <= u.score);
export const progress_and_gauges_stay_sound = live(u => u.progress >= 0 && u.progress <= 100 && !/NaN|undefined|Infinity/.test(u.gauges));
export const scene_is_named_with_a_goal = live(u => ((u.beat >= 0 && u.beat < 125) || u.beat === 200) && u.name.length > 0 && u.goal.length > 0);
export const subtitles_always_have_words = live(u => !u.talk || (u.line.length > 0 && !/[{}]/.test(u.line)));
export const questions_offer_answers = live(u => !u.asking || (u.talk && u.choices >= 2));
export const instruments_only_while_operating = live(u => (!u.rig || (u.mode === 'rig' && u.state === 'live')) && (!u.prompt || u.state === 'live' || u.state === 'wrap'));
export const result_only_after_the_scene = live(u => !u.result || ((u.state === 'done' || u.state === 'failed') && u.won === (u.state === 'done')));
export const text_keeps_to_the_edges = live(u => u.result || u.central === '');
export const at_most_six_explorers = live(u => u.peers >= 0 && u.peers <= 5);
