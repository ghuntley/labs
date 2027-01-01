import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
// the HUD is only refreshed while playing
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || !ui.current.playing || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', deploy: 'deploy', paused: 'pausemenu', results: 'results' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 && u.hud : u.panels.length === 1 && u.panels[0] === PANEL[u.screen] && (u.screen === 'paused' || !u.hud)) &&
  (!u.board || u.screen === 'play'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_class_is_chosen_in_both_pickers = ok(u => /^[0-4]$/.test(u.pick) && u.pick === u.pick2);
export const deploy_offers_one_chosen_spawn = ok(u => u.screen !== 'deploy' || (u.spawns >= 2 && u.chosen === 1));
export const valor_and_kills_are_whole_and_bounded = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 200000 && Number.isInteger(u.kills) && u.kills >= 0);
export const health_stays_within_its_maximum = playing(u => u.hp >= 0 && u.hp <= u.maxhp && u.maxhp >= 90);
export const tickets_are_bounded_and_shown = playing(u => u.us >= 0 && u.them >= 0 && u.us <= u.max && u.them <= u.max && u.shownUs === u.us && u.shownThem === u.them);
export const banners_match_ownership = playing(u => u.flags === 5 && u.owned >= 0 && u.owned <= 5 && u.ownedShown === u.owned);
export const soldier_stays_in_the_valley = playing(u => Math.abs(u.x) <= 180 && Math.abs(u.z) <= 132);
export const state_class_and_engine_are_known = playing(u =>
  ['alive', 'down', 'dead'].includes(u.state) && ['knight', 'surgeon', 'sapper', 'warden', 'ranger'].includes(u.cls) &&
  ['', 'horse', 'ram', 'mangonel', 'skywing'].includes(u.veh) && (u.state === 'alive' || !u.veh) && u.throws >= 0 && u.throws <= 2);
export const ranks_squad_and_link_are_shown = playing(u => u.men === 96 && u.mates === 5 && u.rows === u.mates && u.humans <= 8 && u.online === u.net.startsWith('LIVE'));
export const results_show_outcome_and_stats = ok(u => u.screen !== 'results' || (u.final >= 0 && u.stats === 6 && ['Victory', 'Defeat', 'Stalemate'].includes(u.title)));
