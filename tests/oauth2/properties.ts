import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const inRun = (f: (u: U) => boolean) => ok(u => !['play', 'paused', 'results'].includes(u.screen) || f(u));
const PANEL: Record<string, string> = { title: 'title', brief: 'brief', play: '', paused: 'pausemenu', results: 'results' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const exactly_one_screen_shows = ok(u => u.screen in PANEL && u.panels === PANEL[u.screen] && u.pause === (u.screen === 'play'));
export const canvas_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_finger_sized = ok(u => u.small === 0);
export const never_asks_for_credentials = ok(u => u.secrets === 0);
export const progress_in_range = ok(u => u.stars >= 0 && u.stars <= 18 && u.best >= 0);
export const title_has_no_run = ok(u => u.screen !== 'title' || (u.mode === 'attract' && u.phase === ''));
export const briefing_names_a_shift = ok(u => u.screen !== 'brief' || u.title.length > 0);
export const run_state_is_valid = inRun(u =>
  ['idle', 'draft', 'out', 'consent', 'back', 'swap', 'work', 'over'].includes(u.phase) &&
  Number.isInteger(u.score) && u.score >= 0 && u.score <= 200000 && u.left >= 0 && u.left <= 200 &&
  u.x >= 60 && u.x <= 1540 && u.y >= 290 && u.y <= 860);
export const scope_picker_matches_phase = inRun(u => u.phase === 'draft' ? u.offer >= 3 && u.offer <= 4 && u.picked <= u.offer : u.offer === 0 && u.picked === 0);
export const shifts_are_solo_and_bounded = inRun(u => u.mode !== 'shift' || (u.valets === 1 && u.net === 'solo' && u.goal > 0 && u.jobs <= u.goal));
export const rush_plaza_holds_four = inRun(u => u.mode !== 'rush' || (u.valets >= 1 && u.valets <= 4 && u.peers < u.valets && ['live', 'open', 'joining', 'offline', 'solo'].includes(u.net)));
export const results_agree_with_run = ok(u => u.screen !== 'results' || (
  u.phase === 'over' && u.final === u.score && u.cells === 6 &&
  (u.mode === 'rush' ? u.earned === 0 && !u.next : u.lit === u.earned && (u.won ? u.earned >= 1 && u.next && u.stars >= u.earned : u.earned === 0 && !u.next))));
