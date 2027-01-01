import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
// the HUD is only refreshed while playing
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || !ui.current.playing || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', shop: 'shop', log: 'log', paused: 'pausemenu', results: 'results' };
const LINES = ['idle', 'charge', 'fly', 'wait', 'bite', 'reel', 'yank'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) &&
  u.hud === ['play', 'paused'].includes(u.screen));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const coins_are_whole_and_display_never_leads = playing(u => Number.isInteger(u.coins) && u.coins >= 0 && u.shownCoins >= 0 && u.shownCoins <= u.coins && u.score >= 0);
export const health_stays_in_bounds_and_is_shown = playing(u => u.hp >= 0 && u.hp <= u.maxhp && u.maxhp >= 100 && u.maxhp <= 250 && u.hpText === u.hp);
export const ammo_stays_within_the_magazine = playing(u => u.ammo >= 0 && u.ammo <= u.mag && u.gun >= 0 && u.gun <= 4 && ['rod', 'gun'].includes(u.held));
export const line_state_matches_its_panels = playing(u => LINES.includes(u.line) && u.reel === (u.line === 'reel') && (!u.cast || u.line === 'charge') && (u.held === 'rod' || u.line === 'idle' || u.line === 'yank'));
export const angler_stays_on_the_island = playing(u => Math.hypot(u.x, u.z) < 60);
export const boss_bar_and_downed_card_follow_state = playing(u => u.bossBar === !!u.boss && u.downed === u.down);
export const company_and_link_are_shown = playing(u => u.allies <= 5 && u.rows === u.allies && u.online === u.net.startsWith('Live'));
export const shop_shows_stock_and_purse = ok(u => u.screen !== 'shop' || (u.shopItems >= 3 && u.shopCoins >= 0 && u.shopShown === u.shopCoins));
export const results_show_final_score_and_rank = ok(u => u.screen !== 'results' || (u.final >= 0 && u.stats === 8 && ['S', 'A', 'B', 'C', 'D'].includes(u.rank)));
