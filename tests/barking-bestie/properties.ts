import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const listed_once_in_catalog = always(() => ui.current.listed);
export const stage_is_touch_locked = always(() => !ui.current.ready || ui.current.locked);
export const one_screen_at_a_time = always(() => { const u = ui.current; return !u.ready || (u.screen === 'play' ? u.hud && !u.title : u.title && !u.hud); });
export const modal_matches_state = always(() => !ui.current.ready || ui.current.modal === ui.current.modalShown);
export const resources_stay_finite_and_nonnegative = always(() => ui.current.sane);
export const no_garbled_numbers = always(() => !ui.current.garbled);
export const progress_in_range = always(() => { const u = ui.current; return u.screen !== 'play' || (u.boss >= 0 && u.boss <= u.best && u.best <= 200 && u.zone >= 0 && u.zone < 12 && u.peers <= 7); });
export const known_arena_mode = always(() => ui.current.screen !== 'play' || ['hunt', 'boss', 'fiend', 'tower', 'raid', 'rest'].includes(ui.current.mode));
export const gear_sits_in_its_own_slot = always(() => ui.current.gearOk);
export const exactly_the_open_tab_is_selected = always(() => ui.current.screen !== 'play' || ui.current.selected === ui.current.tab);
export const only_earned_tabs_show = always(() => ui.current.tabsEarned);
export const open_tab_has_content = always(() => ui.current.screen !== 'play' || ui.current.fill > 0);
