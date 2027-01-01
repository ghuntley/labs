import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const ok = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: typeof ui.current) => boolean) => ok(u => (u.screen !== 'play' && u.screen !== 'paused') || f(u));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const table_never_fails_to_load = always(() => ui.current.screen !== 'error');
export const one_screen_at_a_time = ok(u => u.panel === u.wantPanel);
export const menu_matches_pause_and_shows_one_pane = ok(u =>
  (u.screen !== 'play' || !u.menu) && (u.screen !== 'paused' || u.menu) && u.panes === Number(u.menu));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const score_is_bounded_and_display_never_leads = playing(u =>
  Number.isInteger(u.score) && u.score >= 0 && u.score <= 99999 && u.shownScore <= u.score && (u.mode !== 'free' || u.score === 0));
export const free_play_has_no_goals = playing(u => u.mode !== 'free' || (u.goals === 0 && u.goal === ''));
export const goal_pips_match_progress = playing(u => u.mode === 'free' ||
  (u.mode === 'goals' && u.pips === 8 && u.goals >= 0 && u.goals <= 8 && u.pipsDone === u.goals &&
    (u.goals === 8) === (u.goal === '') && u.title.length > 0));
export const hands_hold_one_known_thing = playing(u =>
  ['', 'pad', 'mug', 'ball'].includes(u.holding) && (!u.isReady || (u.holding !== '' && u.phase === 'hold')) && (u.phase !== 'idle' || u.holding === ''));
export const action_buttons_follow_the_held_object = playing(u => u.actions === u.wantActions);
export const coffee_and_ball_stay_in_range = playing(u =>
  u.coffee >= 0 && u.coffee <= 4 && ['rest', 'held', 'air', 'loose'].includes(u.ball) && (u.ball !== 'air' || u.holding === 'ball'));
export const at_most_two_other_seats_each_tagged = playing(u =>
  u.peers >= 0 && u.peers <= 2 && u.seated <= 2 && u.seated >= u.peers && (u.screen !== 'play' || u.tags === u.seated));
export const slow_motion_button_matches = ok(u => u.screen !== 'play' || u.slow === u.slowPressed);
export const notices_stay_bounded = playing(u => u.toasts <= 3 && u.pops <= 8);
export const results_show_a_finished_evening = ok(u => u.screen !== 'results' || (u.final >= 800 && u.stats === 8));
