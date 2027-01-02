import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', select: 'select', paused: 'pausemenu', dead: 'dead', debrief: 'debrief' };
const STATES = ['idle', 'load', 'skip', 'wait', 'talk', 'card', 'do', 'task', 'cmd', 'ride', 'transit', 'dead', 'end'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails_to_load = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) &&
  u.hud === ['play', 'paused', 'dead'].includes(u.screen));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = playing(u => !u.dialog);
export const every_chapter_can_be_chosen = ok(u => u.screen !== 'select' || (u.chapters === 27 && u.current === 1));
export const story_layers_leave_with_the_game = ok(u => u.hud || u.layers.length === 0);
export const one_story_layer_at_a_time = playing(u => u.layers.length <= 1 && STATES.includes(u.state));
export const clocks_stay_inside_the_war = playing(u =>
  u.ci >= 0 && u.ci < 27 && u.chname.startsWith(`${u.ci + 1}. `) && u.shownYear === u.year && u.year >= 1997 && u.year <= 3300 && u.age >= 22 && u.age < 40 && u.done <= 27);
export const vitals_stay_bounded = playing(u => !u.hasHp || (u.hp >= 0 && u.hp <= 100 && u.shownHp === u.hp));
export const dialogue_offers_a_way_on = playing(u => !u.layers.includes('talk') || (u.choices > 0 ? !u.talkrow && u.choices <= 4 : u.talkrow && u.line.length > 0));
export const voice_controls_match_the_line = playing(u => !u.layers.includes('talk') || (u.autoOk && (!u.replay || (u.auto && u.line.length > 0))));
export const cards_and_tasks_have_content = playing(u => (!u.layers.includes('card') || u.card.length > 0) && (!u.layers.includes('task') || (u.task.length > 0 && u.taskBody > 0)));
export const transit_clocks_never_cover_the_story = playing(u => !u.transit || u.layers.length === 0);
export const chatter_stays_short = playing(u => u.radio <= 1 && u.feed <= 4);
export const roster_matches_peers = playing(u => u.peers <= 7 && u.rows === u.peers);
export const debrief_follows_a_finished_chapter = ok(u => u.screen !== 'debrief' || (u.final >= 100 && u.final <= 20000 && u.shownFinal <= u.final && u.finalCi === u.ci && u.stats >= 14));
export const text_stays_at_the_edges = playing(u => u.stray === '');
