import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
// the HUD is only refreshed while playing
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || !ui.current.playing || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', results: 'results' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const one_weapon_is_chosen = ok(u => u.screen !== 'title' || u.picked === 1);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const health_and_resource_stay_bounded = playing(u => u.maxhp > 0 && u.hp >= 0 && u.hp <= u.maxhp && u.res >= 0 && u.res <= 100 && u.dead === (u.hp === 0));
export const wave_and_level_stay_in_range = playing(u => ['prep', 'fight', 'won', 'lost'].includes(u.phase) && u.wave >= 0 && u.wave < 12 && u.level >= 1 && u.level <= 12 && u.lvl === u.level);
export const gold_and_glory_are_shown_honestly = playing(u => u.gold >= 0 && u.shownGold <= u.gold && u.score >= 0 && u.score % 10 === 0 && u.shownScore === u.score);
export const gladiator_stays_on_the_sand = playing(u => Math.hypot(u.x, u.z) <= 27.1);
export const frames_follow_the_fight = playing(u => u.targetFrame === (u.target > 0) && u.bossBar === !!u.boss && u.fallen === (u.dead && u.phase === 'fight') && u.rows === u.party && u.party <= 4 && u.slots === 10);
export const foes_only_during_a_fight = playing(u => u.phase === 'fight' ? u.foes >= 0 && u.foes < 80 : u.foes === 0);
export const spoils_and_ready_only_between_waves = playing(u => (!u.offer || (u.phase === 'prep' && u.cards === 3 && !u.prep)) && (!u.prep || u.phase === 'prep'));
export const link_state_is_shown = playing(u => u.net.length > 0 && u.live === u.net.startsWith('LIVE'));
export const results_show_final_score = ok(u => u.screen !== 'results' || (u.final >= 0 && u.final % 10 === 0 && u.stats === 8));
