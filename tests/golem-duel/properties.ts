import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const ok = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || f(ui.current));
const panel: Record<string, string> = { menu: 'menu', paused: 'pause', result: 'result' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails_to_start = always(() => !ui.current.failed);
export const arena_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const one_screen_matches_state = ok(u => u.screen === 'play'
  ? u.panels.length === 0 && u.hud
  : u.panels.length === 1 && u.panels[0] === panel[u.screen] && u.hud === (u.screen === 'paused'));
export const no_overlay_during_play = ok(u => u.screen !== 'play' || (!u.settings && !u.dialog));
export const pips_match_health = ok(u => !u.hud || (u.pips >= 0 && u.pips <= 4 && u.lit === u.pips));
export const warden_health_fits_phase = ok(u => !u.hud || (u.health >= 0 && u.health <= 1500 && u.bar === Math.ceil(u.health / 1500 * 100)
  && (u.phase === 1 ? u.health > 750 : u.phase === 2 && u.health <= 750)));
export const clock_is_well_formed = ok(u => !u.hud || /^\d+:\d\d\.\d$/.test(u.clock));
export const rivals_only_while_live = ok(u => u.rivals <= 5 && (u.live === 'live' || u.rivals === 0));
export const result_explains_the_outcome = ok(u => u.screen !== 'result'
  || (u.outcome === 'won' ? u.title === 'Victory' && /^[SABC]$/.test(u.rank) && !u.lesson : u.outcome === 'lost' && u.title === 'Defeated' && u.lesson.length > 10));
