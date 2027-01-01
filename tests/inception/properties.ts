import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
// the HUD is only refreshed while playing
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || !ui.current.playing || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', results: 'results' };
const STATES = ['move', 'dash', 'strike', 'hurt', 'cast', 'dead'];
const ROLES = ['Extractor', 'Architect', 'Forger', 'Point Man'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) &&
  u.hud === ['play', 'paused'].includes(u.screen));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_role_and_one_open_contract_are_chosen = ok(u => u.screen !== 'title' || (u.roles.length === 1 && u.jobs.length === 1 && !u.jobLocked));
export const score_is_whole_tens_and_display_never_leads = playing(u =>
  Number.isInteger(u.score) && u.score >= 0 && u.score % 10 === 0 && u.shownScore <= u.score);
export const health_is_bounded_and_shown = playing(u =>
  u.hp >= 0 && u.hp <= u.maxhp && u.maxhp >= 95 && u.hpText === (u.lvl === 3 ? '—' : String(u.hp)) && u.roleName === ROLES[u.role]);
export const clock_suspicion_and_whispers_stay_bounded = playing(u =>
  u.sed >= 0 && u.sed <= 200 && u.sus >= 0 && u.sus <= 100 && u.whispers >= 0 && u.whispers <= 3);
export const thief_stays_in_the_world = playing(u => u.x > -60 && u.x < 700 && u.y > -90 && u.y < 120 && STATES.includes(u.state));
export const stack_shows_open_levels_and_the_whole_crew = playing(u =>
  u.rows === 3 && u.front >= 0 && u.front <= 2 && u.open === u.front + 1 && u.marks === 4 &&
  (u.lvl === 3 ? u.at === -1 : u.at === u.lvl && u.lvl <= u.front && u.dil === [1, 3, 9][u.lvl]));
export const gravity_only_turns_in_the_hotel = playing(u => u.g >= 0 && u.g <= 3 && (u.g === 0 || u.lvl === 1));
export const kick_ring_belongs_to_the_kick = playing(u => u.kickUi === (u.phase === 2) && (!u.bossBar || u.lvl === 2) && (u.phase === 0 || u.phase === 4 || u.front === 2));
export const company_and_link_are_shown = playing(u => u.crew >= 1 && u.crew <= 4 && (u.shared || u.crew === 1) && u.online === u.net.startsWith('LIVE'));
export const results_show_final_score_and_rank = ok(u =>
  u.screen !== 'results' || (u.final >= 0 && u.final % 10 === 0 && u.stats === 8 && (u.won ? ['S', 'A', 'B', 'C', 'D'].includes(u.rank) : u.rank === 'F')));
export const quality_tier_is_known = ok(u => ['min', 'low', 'medium', 'high', 'ultra'].includes(u.quality) && (u.dialog !== 'dlg-settings' || u.tiers === 6));
export const scene_matches_the_level_or_is_loading = playing(u => (u.scene === -1 ? u.loading : !u.loading && u.scene === u.lvl));
