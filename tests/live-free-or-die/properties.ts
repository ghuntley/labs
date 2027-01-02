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
export const chapter_select_lists_every_chapter = ok(u => u.screen !== 'select' || (u.chapters === 28 && u.picked === 1 && u.scenes > 0));
export const progress_stays_within_the_book = ok(u => u.cleared >= 0 && u.cleared <= 84);
export const touch_pads_only_during_play = ok(u => !u.touch || u.screen === 'play');
export const mission_progress_stays_bounded = live(u => u.progress >= 0 && u.progress <= 100);
export const scene_is_named_and_missions_have_goals = live(u => u.scene >= 0 && u.scene < 84 && u.name.length > 0 && (!u.inMission || u.goal.length > 0));
export const dialogue_always_has_words = live(u => !u.talk || u.line.length > 0);
export const dialogue_and_missions_never_mix = live(u => !(u.talk && (u.inMission || u.side || u.brief)) && (!u.side || u.inMission) && (!u.brief || u.inMission));
export const one_card_at_a_time = live(u => !(u.brief && u.result));
export const result_only_after_the_outcome = live(u => !u.result || ((u.state === 'won' || u.state === 'lost') && u.won === (u.state === 'won') && u.final >= 0 && u.final <= 1000000));
export const numbers_are_always_readable = live(u => !u.garbled);
export const at_most_six_crews = live(u => u.peers >= 0 && u.peers <= 5);
export const words_keep_to_the_edges = live(u => u.centred === 0);
