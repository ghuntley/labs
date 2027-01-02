import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const ok = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || f(ui.current));
const fight = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || !ui.current.fresh || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_starts = always(() => !ui.current.here || ui.current.screen !== 'error');
export const canvas_is_drawn_and_touch_locked = ok((u) => u.drawn && u.locked);
export const one_screen_at_a_time = ok((u) =>
  u.title === (u.screen === 'title') && u.pause === (u.screen === 'pause') && u.results === (u.screen === 'results') && u.hud === (u.screen === 'play' || u.screen === 'pause'));
export const one_choice_in_each_menu = ok((u) => u.modes === 1 && u.heroes === 1 && u.levels === 1 && u.picked === u.pickName);
export const touch_controls_only_in_play = ok((u) => !u.touch || u.screen === 'play');
export const text_is_clean = ok((u) => !u.garbage);
export const health_in_range = fight((u) => u.maxhp > 0 && u.hp >= 0 && u.hp <= u.maxhp);
export const energy_and_power_in_range = fight((u) => u.ki >= 0 && u.ki <= u.maxki + 1 && u.meter >= 0 && u.meter <= 100);
export const combo_never_exceeds_best = fight((u) => u.combo >= 0 && u.combo <= u.best);
export const score_never_negative = fight((u) => u.score >= 0 && u.kos >= 0 && u.dealt >= 0);
export const crowd_is_bounded = fight((u) => u.foes >= 0 && u.foes <= 31 && u.stage >= 0 && u.stage < 32 && u.state >= 0 && u.state <= 23);
export const fighter_stays_in_arena = fight((u) => u.r <= u.bound + 2);
export const solo_fights_have_one_human = fight((u) => u.humans >= 1 && u.humans <= 4 && (u.mode.startsWith('live-') || (u.humans === 1 && u.net === 'off')));
export const grapples_happen_only_mid_move = fight((u) => u.pair === 0 || (u.pair === 1 && (u.state === 2 || u.state === 15) && u.grabs > 0));
export const beatdowns_are_bounded = fight((u) => u.beat >= 0 && u.beat <= 8 && (u.beat === 0 || u.beats > 0));
export const brawl_tallies_never_negative = fight((u) => u.grabs >= 0 && u.vaults >= 0 && u.beats >= 0 && u.downs >= 0);
export const duels_skip_brawl_moves = fight((u) => (u.mode !== 'duel' && u.mode !== 'live-duel') || (u.grabs === 0 && u.beats === 0));
export const heavy_button_names_its_use = fight((u) => u.heavy === (u.mode === 'duel' || u.mode === 'live-duel' ? 'Heavy' : 'Stun'));
export const brawl_camera_stays_near = fight((u) => u.over || u.fly || u.cam < 0 || !['ginyu', 'juniors', 'survival', 'training'].includes(u.mode) || u.cam <= 20);
export const hud_names_the_fighter = fight((u) => u.name.length > 0);
export const hud_fits_the_window = fight((u) => u.outside === 0);
export const results_show_an_outcome = ok((u) => !u.results || (['Victory', 'Defeat', 'Run over'].includes(u.outcome) && u.total >= 0 && u.total <= 9999999 && u.cells === 9));
