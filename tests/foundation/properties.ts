import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const gal = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'galaxy' || f(ui.current));
const story = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'chronicle' || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u => u.title === (u.screen === 'title') && u.hud === (u.screen === 'galaxy') && u.story === (u.screen === 'chronicle') && u.menu === u.paused);
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const the_middle_of_the_screen_stays_clear = ok(u => u.screen === 'title' || u.middle.length === 0);
export const buttons_are_touch_sized = ok(u => u.small.length === 0);
export const view_panels_match_the_view = ok(u => u.screen === 'title' || (u.rad === (u.view === 'radiant') && u.tools === (u.view === 'map' && !u.piece)));
export const projection_reports_a_future = ok(u => u.screen === 'title' || u.view !== 'radiant' || u.projRuns === 0 || /F\.E\.|Never/.test(u.median));
export const insight_stays_bounded = gal(u => Number.isInteger(u.ins) && u.ins >= 0 && u.ins <= 150 && u.shownIns === u.ins);
export const galaxy_state_is_valid = gal(u => u.found >= 1 && u.found <= 180 && u.year >= 0 && u.speed >= 0 && u.speed <= 4 && u.doc >= 0 && u.doc <= 4 && u.score >= 0 && ['map', 'radiant', 'orbit'].includes(u.view));
export const clock_follows_the_simulation = gal(u => Math.abs(u.shownYear - u.year) <= (u.live ? 80 : 400));
export const seats_match_the_convocation = gal(u => u.seats >= 1 && u.seats <= 9 && u.rows === u.seats);
export const sector_panel_follows_selection = gal(u => u.sector === (u.sel >= 0) && (!u.sector || u.sname.length > 0));
export const a_pending_crisis_is_always_reachable = gal(u => (u.crisis >= 0 && !u.over) === (u.crisisBox || u.crisisBtn) && !(u.crisisBox && u.crisisBtn));
export const landing_belongs_to_a_visit = ok(u => u.ground === '' || (u.screen === 'galaxy' && u.view === 'orbit'));
export const landing_controls_match_the_state = gal(u => u.orbitbar === (u.view === 'orbit') && u.landCam === (u.ground === 'down')
  && u.landLabel === ({ '': 'Land', wait: 'Descending…', down: 'Lift off' } as Record<string, string>)[u.ground]);
export const the_surface_shown_is_the_selected_worlds = gal(u => u.ground !== 'down' || (u.stage === 'site' && (u.siteOf === 0 || u.siteOf === u.sel + 1)));
export const the_surface_camera_stays_in_bounds = ok(u => u.siteCam.every(Number.isFinite) && u.siteCam[1] >= 0 && u.siteCam[1] <= 1.2 && u.siteCam[2] >= 14 && u.siteCam[2] <= 75);
export const ending_only_after_the_age = gal(u => !u.ending || (u.over && u.final >= 0));
export const chronicle_position_is_valid = story(u => u.ch >= 0 && u.ch < 48 && u.beat >= 0 && u.page >= 7 && u.page <= 200 && u.lines > 0 && u.pts >= 0);
export const meters_stay_bounded = story(u => u.meters.length === 3 && u.meters.every(m => m >= 0 && m <= 20));
export const continue_only_when_the_page_is_settled = story(u => u.view !== 'scene' || u.chOver || u.next === u.canGo);
export const excursions_always_offer_a_way_back = story(u => u.taskBox === (u.view !== 'scene'));
export const set_pieces_belong_to_their_page = ok(u => u.field === !!u.piece && (u.view !== 'trial' || !!u.piece)
  && (!u.piece || (u.screen === 'chronicle' && u.taskBox && u.piece === u.pieceDue && u.view === (['balance', 'embargo'].includes(u.piece) ? 'map' : 'trial'))));
export const set_piece_progress_is_bounded = ok(u => !u.piece || (u.fieldLocked && u.prog >= 0 && u.prog <= 1 && u.controls === (u.phase !== 'won')));
export const a_won_set_piece_settles_its_task = ok(u => !u.piece || ((u.phase === 'won') === (u.task === 'done') && (u.taskState !== 'done' || u.phase === 'won')));
// With ?debug the saved journal always matches the open page.
export const every_step_is_saved = story(u => !u.saved || u.saved.split('|').includes(u.sig));
export const chapter_summary_only_at_its_end = story(u => !u.done || u.chOver);
export const voices_fall_silent_on_the_title = ok(u => u.screen !== 'title' || (u.voice === '' && !u.subs));
export const voices_hold_while_paused = ok(u => !u.paused || u.voice === '');
export const only_the_open_chapter_is_spoken = story(u => !/^c\d/.test(u.voice) || Number(u.voice.slice(1, 3)) === u.ch);
export const the_galaxy_speaks_only_its_own_lines = gal(u => u.voice === '' || u.voice.startsWith('galaxy.'));
export const speech_off_the_page_is_subtitled = ok(u => (u.subs ? u.subText.length > 0 && u.voice !== '' : true) && (u.voice === '' || (u.screen === 'chronicle' && (u.view === 'scene' || /\.(t|done)\.\d+$/.test(u.voice))) || u.subs));
export const one_line_is_lit_at_a_time = story(u => u.lit <= 1 && (u.lit === 0 || u.voice !== ''));
