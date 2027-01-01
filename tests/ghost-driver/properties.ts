import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const driving = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.driving || !ui.current.hud || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', results: 'results' };
const NAMES = ['Malibu', 'Point Mugu', 'Big Sur', 'Cypress Fog', 'The Last Fence'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) &&
  u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_driving = ok(u => u.screen !== 'play' || !u.dialog);
export const score_is_whole_and_display_never_leads = driving(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const presence_and_spirit_stay_bounded = driving(u => u.hp >= 0 && u.hp <= 100 && u.shownHp === u.hp && u.spirit >= 0 && u.spirit <= 100);
export const vanish_pips_match_charges = driving(u => u.charges >= 0 && u.charges <= 2 && u.pips === u.charges);
export const car_stays_on_the_road = driving(u => Math.abs(u.x) <= 9.2 && u.mph >= 0 && u.mph < 800 && u.shownMph === u.mph);
export const chapter_and_phase_are_valid = driving(u =>
  u.chapterName === NAMES[u.chapter % 5] && (u.mode === 'solo' ? ['intro', 'run', 'busted', 'escape'] : ['count', 'run', 'podium']).includes(u.phase));
export const connection_label_matches_mode = driving(u => u.screen !== 'play' ||
  (u.mode === 'solo' ? u.net === 'SOLO' && !u.online && u.pack === 1 && u.rows === 0 : u.online === u.net.startsWith('LIVE') && u.pack >= 1 && u.pack <= 6 && u.rows >= 1));
export const results_show_final_score_and_rank = ok(u =>
  u.screen !== 'results' || (u.final === u.score && u.stats === 8 && ['S', 'A', 'B', 'C', 'D'].includes(u.rank)));
