import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const racing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.racing || f(ui.current));
const STATES = ['run', 'hop', 'charge', 'fly', 'barge', 'ride', 'stall', 'fumble', 'tumble', 'done'];
const whole = (v: number) => Number.isInteger(v) && v >= 0;

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const exactly_one_screen_matches_state = ok(u => {
  const inRace = ['play', 'paused', 'ending'].includes(u.screen);
  return (inRace ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === u.screen) &&
    u.hud === inRace && u.racing === (u.screen !== 'title') && u.pauseBtn === (u.screen === 'play') && (!u.touch || u.screen === 'play');
});
export const pause_menu_matches_state = ok(u => (u.screen === 'paused') === u.dialogs.includes('d-pause'));
export const no_dialog_over_live_racing = ok(u => u.screen !== 'play' || u.dialogs.length === 0);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const glory_is_whole_and_capped = racing(u => whole(u.score) && u.score <= 200000 && whole(u.shownScore) && u.shownScore <= 200000);
export const vibes_and_combo_stay_bounded = racing(u => u.vibes >= 0 && u.vibes <= 100 && u.mult >= 1 && u.mult <= 4);
export const racer_stays_on_the_course = racing(u => Math.abs(u.x) <= 7 && u.dist >= 0 && u.dist < 3500 && u.leg >= 0 && u.leg <= 3 && STATES.includes(u.state));
export const leg_matches_distance = racing(u => Math.abs(u.dist - u.leg * 820) < 830 || u.leg === 3);
export const field_and_place_are_sane = racing(u => u.field >= 1 && u.field <= 16 && u.place >= 1 && u.place <= 16 && u.rows <= 5 && (u.rows === 0 || u.mine === 1));
export const connection_label_matches_mode = racing(u => u.mode === 'solo'
  ? u.net === 'solo' && u.netText === '' && u.peers === 0 && u.field === 6
  : u.mode === 'live' && (u.screen !== 'play' || (u.net === 'live') === u.netText.startsWith('LIVE')));
export const callouts_never_pile_up = racing(u => u.pops <= 3 && u.feed <= 4 && u.perks <= 8);
export const results_show_the_final_score = ok(u => u.screen !== 'over' ||
  (u.final === u.score && u.tally <= u.final && u.stats === 4 && u.table >= 1 && u.title.length > 0 && u.races >= 1));
export const records_are_sane = ok(u => whole(u.best) && whole(u.races) && /^\d+\/12$/.test(u.medals) && u.chosen >= 0 && u.chosen < 8);
