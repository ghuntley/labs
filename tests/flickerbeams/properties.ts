import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
// the HUD is only refreshed while playing
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || !ui.current.playing || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', cards: 'cards', paused: 'pausemenu', chart: 'chart', talk: 'talk', results: 'results' };
const STATES = ['move', 'dash', 'slash', 'shoot', 'hurt', 'heal', 'down', 'dead', 'fall'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) &&
  u.hud === ['play', 'paused', 'chart', 'talk'].includes(u.screen));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const score_is_whole_tens_and_display_never_leads = playing(u =>
  Number.isInteger(u.score) && u.score >= 0 && u.score % 10 === 0 && u.shownScore <= u.score);
export const light_pips_match_health = playing(u => u.hp >= 0 && u.hp <= u.maxhp && u.maxhp >= 5 && u.pips === u.maxhp && u.lit === u.hp);
export const cells_charge_and_filament_stay_bounded = playing(u =>
  u.kits >= 0 && u.kits <= u.maxkits && u.ammo >= 0 && u.ammo <= u.maxammo && u.fil >= 0 && u.shownFil === u.fil);
export const princess_stays_in_the_world = playing(u => u.x >= 0 && u.x <= 300 && u.z >= 0 && u.z <= 264 && u.region >= 0 && u.region <= 4);
export const state_is_known_and_loss_is_shown = playing(u => STATES.includes(u.state) && u.downed === (u.state === 'dead' || u.state === 'down'));
export const warden_bar_follows_the_warden = playing(u => u.bossBar === !!u.boss && u.bosses >= 0 && u.bosses <= 7 && u.enc >= -1 && u.enc < 11);
export const company_and_link_are_shown = playing(u => u.allies <= 3 && u.rows === u.allies && u.online === u.net.startsWith('LIVE'));
export const results_show_final_score_and_rank = ok(u =>
  u.screen !== 'results' || (u.final >= 0 && u.final % 10 === 0 && u.stats === 8 && ['S', 'A', 'B', 'C', 'D'].includes(u.rank)));
