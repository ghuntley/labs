import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const ok = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || f(ui.current));
const battle = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || !ui.current.hud || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const battlefield_renders = always(() => !ui.current.here || ui.current.screen !== 'error');
export const canvas_is_drawn_and_touch_locked = ok((u) => u.drawn && u.locked);
export const one_screen_at_a_time = ok((u) =>
  u.title === (u.screen === 'title') && u.pause === (u.screen === 'pause') && u.results === (u.screen === 'results') &&
  u.lobby === (u.screen === 'lobby') && u.hud === (u.screen === 'play' || u.screen === 'pause'));
export const exactly_one_faction_chosen = ok((u) => u.factions === 1);
export const treasury_never_negative = battle((u) => u.gold >= 0 && u.aether >= 0 && u.aether <= 300 && u.queued >= 0);
export const supply_and_buildings_bounded = battle((u) => u.cap >= 40 && u.cap <= 76 && u.supply >= 0 && u.supply <= 100 && u.blds >= 0 && u.blds <= 28 && (u.over || u.blds >= 1));
export const supply_readout_matches = battle((u) => u.supplyText === `${u.supply}/${u.cap}`);
export const dominion_in_range = battle((u) => u.spires >= 0 && u.spires <= 3 && u.dom >= 0 && u.dom <= 1000);
export const progress_counters_bounded = battle((u) => u.docs <= 2 && u.up <= 6 && u.roads <= 6 && u.steward >= 0 && u.steward <= 2);
export const command_mode_is_known = battle((u) => ['', 'build', 'power', 'attack', 'move', 'rally'].includes(u.mode));
export const mode_bar_follows_mode = battle((u) => u.over || u.modebar === (u.mode !== ''));
export const selection_panel_follows_selection = battle((u) => u.over || u.selPanel === (u.sel > 0));
export const interface_text_is_clean = battle((u) => !u.garbage);
export const interface_fits_the_window = battle((u) => u.outside === 0);
export const results_show_an_outcome = ok((u) => !u.results || (['Victory', 'Defeat'].includes(u.outcome) && u.rows >= 6 && u.score >= 0 && u.score <= 100000));
