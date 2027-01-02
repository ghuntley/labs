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
export const chapter_select_lists_every_chapter = ok(u => u.screen !== 'select' || (u.chapters === 20 && u.picked === 1 && u.scenes > 0));
export const progress_stays_within_the_book = ok(u => u.cleared >= 0 && u.cleared <= 159);
export const score_and_jumps_stay_bounded = live(u => Number.isInteger(u.shownScore) && u.shownScore >= 0 && u.shownScore <= 50000 && u.jumps >= 0 && u.step >= 0 && u.step < 255);
export const scene_is_named_and_placed = live(u => /^(relay|\d+-\d+)$/.test(u.scene) && u.name.length > 0 && u.set.length > 0);
export const every_task_has_a_goal = live(u => u.mode !== 'play' || (u.task.length > 0 && u.goal.length > 0));
export const dialogue_always_has_words = live(u => !u.talk || u.line.length > 0);
export const choices_come_only_with_a_question = live(u => !u.asking || (u.mode === 'choice' && u.choices >= 2));
export const controls_match_the_moment = live(u => (u.mode === 'play' || (u.prompts === 0 && !u.meter)) && u.talk === (u.mode === 'talk' || u.mode === 'choice') && (!u.sites || u.scene === 'relay'));
export const result_only_after_play_stops = live(u => !u.result || (u.kind === 'chapter' ? u.mode === 'done' && u.won : u.kind === 'lost' ? u.mode === 'lost' && !u.won : u.kind === 'relay' && u.mode === 'over'));
export const at_most_six_jumpers = live(u => u.peers >= 0 && u.peers <= 5);
export const words_keep_to_the_edges = live(u => u.centred === 0);
export const only_the_opening_is_spent_in_bed = live(u => !u.rest || (u.set === 'house' && (u.mode !== 'play' || u.task === 'escape')));
